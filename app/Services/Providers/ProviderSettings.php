<?php

namespace App\Services\Providers;

use App\Models\AiCredential;
use App\Models\AiProvider;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Support\Facades\DB;

final class ProviderSettings
{
    public function __construct(private ProviderConfiguration $configuration) {}

    /** @param array<string, mixed> $settings */
    public function update(User $actor, array $settings, string $adapter = 'openai'): void
    {
        DB::transaction(function () use ($actor, $settings, $adapter) {
            $provider = $this->lock($actor, $adapter);
            $models = $adapter === 'gemini' ? GeminiModels::MODELS : OpenAiModels::MODELS;
            if ($models[$settings['model']]['reasoning'] === []) {
                $settings['reasoning_effort'] = null;
            } else {
                $settings['reasoning_effort'] ??= $models[$settings['model']]['reasoning'][0] ?? 'none';
            }
            $provider->fill($settings);
            if ($provider->isDirty()) {
                $provider->version++;
                $provider->save();
                if ($provider->mode_a_default) {
                    AiProvider::query()
                        ->whereKeyNot($provider->id)
                        ->where('mode_a_default', true)
                        ->update(['mode_a_default' => false]);
                }
                $this->audit($actor, $provider, 'ai_provider.settings_updated');
            }
        }, 3);
    }

    public function rotate(User $actor, #[\SensitiveParameter] string $secret, string $adapter = 'openai'): void
    {
        DB::transaction(function () use ($actor, $secret, $adapter) {
            $provider = $this->lock($actor, $adapter);
            $this->revokeActive($provider);
            $credential = $provider->credentials()->create(['secret' => $secret, 'last_four' => substr($secret, -4)]);
            $this->audit($actor, $provider, 'ai_provider.credential_rotated', $credential);
        }, 3);
    }

    public function revoke(User $actor, string $adapter = 'openai'): void
    {
        DB::transaction(function () use ($actor, $adapter) {
            $provider = $this->lock($actor, $adapter);
            if ($this->revokeActive($provider) > 0) {
                $this->audit($actor, $provider, 'ai_provider.credential_revoked');
            }
        }, 3);
    }

    private function revokeActive(AiProvider $provider): int
    {
        return $provider->credentials()->whereNull('revoked_at')->update(['secret' => null, 'revoked_at' => now()]);
    }

    private function lock(User $actor, string $adapter = 'openai'): AiProvider
    {
        abort_unless(User::query()->whereKey($actor->id)->where('is_platform_admin', true)->exists(), 403);
        $target = $adapter === 'gemini'
            ? $this->configuration->gemini(create: true)
            : $this->configuration->openAi();
        abort_if($target === null, 404);

        return AiProvider::query()->whereKey($target->id)->lockForUpdate()->sole();
    }

    private function audit(User $actor, AiProvider $provider, string $action, ?AiCredential $credential = null): void
    {
        AuditLog::query()->create([
            'actor_user_id' => $actor->id, 'action' => $action, 'occurred_at' => now(),
            'safe_metadata' => ['provider' => $provider->adapter_key, 'model' => $provider->model, 'credential_id' => $credential?->id],
        ]);
    }
}
