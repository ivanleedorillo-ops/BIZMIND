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
    public function update(User $actor, array $settings): void
    {
        DB::transaction(function () use ($actor, $settings) {
            $provider = $this->lock($actor);
            if (OpenAiModels::MODELS[$settings['model']]['reasoning'] === []) {
                $settings['reasoning_effort'] = null;
            } else {
                $settings['reasoning_effort'] ??= 'none';
            }
            $provider->fill($settings);
            if ($provider->isDirty()) {
                $provider->version++;
                $provider->save();
                $this->audit($actor, $provider, 'ai_provider.settings_updated');
            }
        }, 3);
    }

    public function rotate(User $actor, #[\SensitiveParameter] string $secret): void
    {
        DB::transaction(function () use ($actor, $secret) {
            $provider = $this->lock($actor);
            $this->revokeActive($provider);
            $credential = $provider->credentials()->create(['secret' => $secret, 'last_four' => substr($secret, -4)]);
            $this->audit($actor, $provider, 'ai_provider.credential_rotated', $credential);
        }, 3);
    }

    public function revoke(User $actor): void
    {
        DB::transaction(function () use ($actor) {
            $provider = $this->lock($actor);
            if ($this->revokeActive($provider) > 0) {
                $this->audit($actor, $provider, 'ai_provider.credential_revoked');
            }
        }, 3);
    }

    private function revokeActive(AiProvider $provider): int
    {
        return $provider->credentials()->whereNull('revoked_at')->update(['secret' => null, 'revoked_at' => now()]);
    }

    private function lock(User $actor): AiProvider
    {
        abort_unless(User::query()->whereKey($actor->id)->where('is_platform_admin', true)->exists(), 403);

        return AiProvider::query()->whereKey($this->configuration->openAi()->id)->lockForUpdate()->sole();
    }

    private function audit(User $actor, AiProvider $provider, string $action, ?AiCredential $credential = null): void
    {
        AuditLog::query()->create([
            'actor_user_id' => $actor->id, 'action' => $action, 'occurred_at' => now(),
            'safe_metadata' => ['provider' => $provider->adapter_key, 'model' => $provider->model, 'credential_id' => $credential?->id],
        ]);
    }
}
