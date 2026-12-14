<?php

namespace App\Services\Providers;

use App\Models\AiProvider;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Services\Analytics\SalesAnalytics;
use Illuminate\Validation\ValidationException;

final class ProviderConfiguration
{
    public const MOCK_MODEL = 'mock-deterministic-v1';

    public const LIMITS = ['run', 'business_day', 'business_month', 'platform_day', 'platform_month'];

    public function __construct(private SalesAnalytics $analytics) {}

    public function openAi(): AiProvider
    {
        return AiProvider::query()->where('adapter_key', 'openai')->sole();
    }

    /** @return non-empty-array<string, int> */
    public function limits(AiProvider $provider): array
    {
        $limits = [];
        foreach (self::LIMITS as $name) {
            $limits[$name] = min((int) config('ai-providers.live_ceiling.'.$name), (int) ($provider->budget[$name] ?? 0));
        }

        return $limits;
    }

    public function restrictedToSynthetic(): bool
    {
        return (int) config('ai-providers.synthetic_business_id') > 0;
    }

    public function allowedBusiness(int $businessId): bool
    {
        if (config('ai-providers.live_enabled') !== true) {
            return false;
        }

        return ! $this->restrictedToSynthetic()
            || $businessId === (int) config('ai-providers.synthetic_business_id');
    }

    public function syntheticData(Business $business): bool
    {
        $fixtureHashes = array_map(
            static fn (string $name) => hash_file('sha256', base_path('tests/Fixtures/Sales/'.$name)),
            ['synthetic-retail.csv', 'synthetic-restaurant.csv', 'synthetic-ecommerce.csv', 'synthetic-weekly-forecast.csv'],
        );
        $imports = $this->analytics->committedImports($business)->pluck('file_hash');

        return $imports->isNotEmpty() && $imports->every(fn (string $hash) => in_array($hash, $fixtureHashes, true));
    }

    public function configured(AiProvider $provider): bool
    {
        return $provider->enabled && isset(OpenAiModels::MODELS[$provider->model])
            && $provider->credentials()->whereNull('revoked_at')->whereNotNull('secret')->exists()
            && min($this->limits($provider)) > 0;
    }

    /** @return array{default: string, live: bool} */
    public function modes(Business $business): array
    {
        if (! $this->allowedBusiness($business->id)) {
            return ['default' => 'mock', 'live' => false];
        }
        $provider = $this->openAi();
        $live = $this->configured($provider)
            && (! $this->restrictedToSynthetic() || $this->syntheticData($business));

        return ['default' => $live && $provider->mode_a_default ? 'openai' : 'mock', 'live' => $live];
    }

    /** @return array{live: bool, default: string, configured: bool, live_enabled: bool, has_credential: bool, restricted_to_synthetic: bool, model: string, model_label: string, reason: ?string} */
    public function status(Business $business): array
    {
        $provider = $this->openAi();
        $liveEnabled = config('ai-providers.live_enabled') === true;
        $restricted = $this->restrictedToSynthetic();
        $hasCredential = $provider->credentials()->whereNull('revoked_at')->whereNotNull('secret')->exists();
        $configured = $this->configured($provider);
        $modes = $this->modes($business);

        $reason = null;
        if (! $liveEnabled) {
            $reason = 'Live OpenAI inference is disabled in environment config (BIZMIND_OPENAI_LIVE_ENABLED=false).';
        } elseif (! $this->allowedBusiness($business->id)) {
            $reason = 'Live OpenAI inference is restricted to the configured synthetic business ID.';
        } elseif (! $provider->enabled) {
            $reason = 'OpenAI is disabled in Admin → AI configuration.';
        } elseif (! $hasCredential) {
            $reason = 'No active OpenAI API key is stored in Admin → AI configuration.';
        } elseif (! isset(OpenAiModels::MODELS[$provider->model])) {
            $reason = 'The configured OpenAI model is not in the approved model registry.';
        } elseif (min($this->limits($provider)) <= 0) {
            $reason = 'Positive OpenAI spending limits must be set in AI configuration and environment ceilings.';
        } elseif ($restricted && ! $this->syntheticData($business)) {
            $reason = 'Live OpenAI is restricted to packaged synthetic CSV fixtures while BIZMIND_OPENAI_SYNTHETIC_BUSINESS_ID is set.';
        }

        return [
            'live' => $modes['live'],
            'default' => $modes['default'],
            'configured' => $configured,
            'live_enabled' => $liveEnabled,
            'has_credential' => $hasCredential,
            'restricted_to_synthetic' => $restricted,
            'model' => $provider->model,
            'model_label' => OpenAiModels::MODELS[$provider->model]['label'] ?? $provider->model,
            'reason' => $reason,
        ];
    }

    /** @return array<string, mixed> */
    public function pin(Business $business, ?string $requested, bool $diagnostic): array
    {
        $mode = $diagnostic ? 'openai' : ($requested ?? $this->modes($business)['default']);
        if ($mode === 'mock') {
            return [
                'provider' => 'mock', 'model' => self::MOCK_MODEL, 'budget_microusd' => (int) config('workflows.mock_budget.run'),
                'ai_provider_id' => null, 'ai_credential_id' => null, 'provider_settings' => null,
            ];
        }
        if ($mode !== 'openai' || ! $this->allowedBusiness($business->id)) {
            throw ValidationException::withMessages(['workflow' => 'Live requests are disabled for this business.']);
        }
        $provider = $this->openAi();
        $credential = $provider->credentials()->whereNull('revoked_at')->whereNotNull('secret')->latest('id')->first(['id']);
        if (! $this->configured($provider) || $credential === null) {
            throw ValidationException::withMessages(['workflow' => 'Enable OpenAI, store a credential and set positive approved budget limits first.']);
        }
        if (! $diagnostic && $this->restrictedToSynthetic() && ! $this->syntheticData($business)) {
            throw ValidationException::withMessages(['workflow' => 'Live analysis requires only the packaged synthetic sales fixtures while BIZMIND_OPENAI_SYNTHETIC_BUSINESS_ID is set.']);
        }
        $model = OpenAiModels::MODELS[$provider->model];

        return [
            'provider' => 'openai', 'model' => $provider->model, 'budget_microusd' => $this->limits($provider)['run'],
            'ai_provider_id' => $provider->id, 'ai_credential_id' => $credential->id,
            'provider_settings' => [
                'version' => $provider->version, 'reasoning_effort' => $provider->reasoning_effort,
                'max_output_tokens' => $provider->max_output_tokens, 'timeout_seconds' => $provider->timeout_seconds,
                'retry_limit' => $provider->retry_limit, 'price_version' => $model['price_version'],
                'input_nano' => $model['input_nano'], 'output_nano' => $model['output_nano'],
            ],
        ];
    }

    public function enabledProvider(AiWorkflow $workflow): ?AiProvider
    {
        if ($workflow->provider !== 'openai' || ! $this->allowedBusiness($workflow->business_id)
            || $workflow->ai_provider_id === null || $workflow->ai_credential_id === null) {
            return null;
        }

        return AiProvider::query()->whereKey($workflow->ai_provider_id)->where('adapter_key', 'openai')->where('enabled', true)
            ->whereHas('credentials', fn ($query) => $query->whereKey($workflow->ai_credential_id)->whereNull('revoked_at')->whereNotNull('secret'))
            ->first();
    }
}
