<?php

namespace App\Services\Providers;

use App\Models\AiProvider;
use App\Models\AiWorkflow;
use App\Models\Business;
use App\Services\Analytics\SalesAnalytics;
use Illuminate\Database\UniqueConstraintViolationException;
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

    public function gemini(bool $create = false): ?AiProvider
    {
        $existing = AiProvider::query()->where('adapter_key', 'gemini')->first();
        if ($existing !== null || ! $create) {
            return $existing;
        }
        $defaultModel = $this->defaultGeminiModel();
        $hasEnvKey = $this->geminiEnvKey() !== null;

        try {
            $provider = new AiProvider;
            $provider->forceFill([
                'adapter_key' => 'gemini',
                'enabled' => $hasEnvKey,
                'mode_a_default' => $hasEnvKey,
                'model' => $defaultModel,
                'reasoning_effort' => GeminiModels::MODELS[$defaultModel]['reasoning'][0] ?? null,
                'max_output_tokens' => 2048,
                'timeout_seconds' => 30,
                'retry_limit' => 2,
                'budget' => array_fill_keys(self::LIMITS, 0),
            ])->save();

            return $provider->refresh();
        } catch (UniqueConstraintViolationException) {
            return AiProvider::query()->where('adapter_key', 'gemini')->first();
        }
    }

    public function defaultGeminiModel(): string
    {
        $configured = (string) config('ai-providers.gemini_model', GeminiModels::DEFAULT_MODEL);

        return isset(GeminiModels::MODELS[$configured]) ? $configured : GeminiModels::DEFAULT_MODEL;
    }

    public function geminiEnvKey(): ?string
    {
        $value = config('ai-providers.gemini_api_key');
        if (! is_string($value)) {
            return null;
        }
        $trimmed = trim($value);

        return strlen($trimmed) >= 20 ? $trimmed : null;
    }

    public function geminiLiveAllowed(): bool
    {
        return config('ai-providers.gemini_live_enabled') === true;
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
        if ($provider->adapter_key === 'gemini') {
            return $this->geminiConfigured($provider);
        }

        return $provider->enabled && isset(OpenAiModels::MODELS[$provider->model])
            && $provider->credentials()->whereNull('revoked_at')->whereNotNull('secret')->exists()
            && min($this->limits($provider)) > 0;
    }

    public function geminiConfigured(?AiProvider $provider = null): bool
    {
        if ($provider === null) {
            return $this->geminiLiveAllowed()
                && $this->geminiEnvKey() !== null
                && isset(GeminiModels::MODELS[$this->defaultGeminiModel()]);
        }
        if (! $provider->enabled || ! isset(GeminiModels::MODELS[$provider->model])) {
            return false;
        }
        $hasKey = $provider->credentials()->whereNull('revoked_at')->whereNotNull('secret')->exists()
            || $this->geminiEnvKey() !== null;
        if (! $hasKey) {
            return false;
        }
        $freeTier = (bool) (GeminiModels::MODELS[$provider->model]['free_tier'] ?? false);

        return $freeTier || min($this->limits($provider)) > 0;
    }

    /** @return array{default: string, live: bool} */
    public function modes(Business $business): array
    {
        $openAi = $this->openAi();
        $openAiLive = $this->allowedBusiness($business->id)
            && $this->configured($openAi)
            && (! $this->restrictedToSynthetic() || $this->syntheticData($business));

        $gemini = $this->gemini(create: false);
        $geminiLive = $this->geminiLiveAllowed() && $this->geminiConfigured($gemini);
        $geminiDefault = $geminiLive && ($gemini === null ? true : $gemini->mode_a_default);

        $default = 'mock';
        if ($openAiLive && $openAi->mode_a_default) {
            $default = 'openai';
        } elseif ($geminiDefault) {
            $default = 'gemini';
        }

        return ['default' => $default, 'live' => $openAiLive || $geminiLive];
    }

    /** @return array<string, mixed> */
    public function status(Business $business): array
    {
        $provider = $this->openAi();
        $liveEnabled = config('ai-providers.live_enabled') === true;
        $restricted = $this->restrictedToSynthetic();
        $hasCredential = $provider->credentials()->whereNull('revoked_at')->whereNotNull('secret')->exists();
        $configured = $this->configured($provider);
        $openAiLive = $this->allowedBusiness($business->id)
            && $configured
            && (! $restricted || $this->syntheticData($business));

        $openAiReason = null;
        if (! $liveEnabled) {
            $openAiReason = 'Live OpenAI inference is disabled in environment config (BIZMIND_OPENAI_LIVE_ENABLED=false).';
        } elseif (! $this->allowedBusiness($business->id)) {
            $openAiReason = 'Live OpenAI inference is restricted to the configured synthetic business ID.';
        } elseif (! $provider->enabled) {
            $openAiReason = 'OpenAI is disabled in Admin → AI configuration.';
        } elseif (! $hasCredential) {
            $openAiReason = 'No active OpenAI API key is stored in Admin → AI configuration.';
        } elseif (! isset(OpenAiModels::MODELS[$provider->model])) {
            $openAiReason = 'The configured OpenAI model is not in the approved model registry.';
        } elseif (min($this->limits($provider)) <= 0) {
            $openAiReason = 'Positive OpenAI spending limits must be set in AI configuration and environment ceilings.';
        } elseif ($restricted && ! $this->syntheticData($business)) {
            $openAiReason = 'Live OpenAI is restricted to packaged synthetic CSV fixtures while BIZMIND_OPENAI_SYNTHETIC_BUSINESS_ID is set.';
        }

        $gemini = $this->gemini(create: false);
        $geminiLiveEnabled = $this->geminiLiveAllowed();
        $geminiDbCred = $gemini?->credentials()->whereNull('revoked_at')->whereNotNull('secret')->exists() ?? false;
        $geminiEnvKey = $this->geminiEnvKey() !== null;
        $geminiModel = $gemini?->model ?? $this->defaultGeminiModel();
        $geminiSpec = GeminiModels::MODELS[$geminiModel] ?? null;
        $geminiFreeTier = (bool) ($geminiSpec['free_tier'] ?? false);
        $geminiLive = $geminiLiveEnabled && $this->geminiConfigured($gemini);

        $geminiReason = null;
        if (! $geminiLiveEnabled) {
            $geminiReason = 'Live Gemini is disabled (set BIZMIND_GEMINI_LIVE_ENABLED=true in .env).';
        } elseif ($gemini !== null && ! $gemini->enabled) {
            $geminiReason = 'Gemini is disabled in Admin → AI configuration.';
        } elseif (! $geminiDbCred && ! $geminiEnvKey) {
            $geminiReason = 'Store a Gemini API key in Admin → AI configuration or set GEMINI_API_KEY in .env.';
        } elseif ($geminiSpec === null) {
            $geminiReason = 'The configured Gemini model is not in the approved model registry.';
        } elseif (! $geminiFreeTier && $gemini !== null && min($this->limits($gemini)) <= 0) {
            $geminiReason = 'Paid Gemini models require positive spending limits; switch to a Free tier Flash model or set spending limits.';
        }

        $modes = $this->modes($business);
        $available = ['mock'];
        if ($geminiLive) {
            $available[] = 'gemini';
        }
        if ($openAiLive) {
            $available[] = 'openai';
        }

        $reason = $modes['live']
            ? null
            : 'No live AI provider is active. Enable Gemini Free Tier (BIZMIND_GEMINI_LIVE_ENABLED=true + GEMINI_API_KEY) or configure OpenAI in Admin → AI configuration.';

        return [
            'live' => $modes['live'],
            'default' => $modes['default'],
            'available' => $available,
            'configured' => $configured || $this->geminiConfigured($gemini),
            'live_enabled' => $liveEnabled || $geminiLiveEnabled,
            'has_credential' => $hasCredential || $geminiDbCred || $geminiEnvKey,
            'restricted_to_synthetic' => $restricted,
            'model' => $modes['default'] === 'gemini' ? $geminiModel : $provider->model,
            'model_label' => $modes['default'] === 'gemini'
                ? ($geminiSpec['label'] ?? $geminiModel)
                : (OpenAiModels::MODELS[$provider->model]['label'] ?? $provider->model),
            'reason' => $reason,
            'openai' => [
                'live' => $openAiLive,
                'model' => $provider->model,
                'model_label' => OpenAiModels::MODELS[$provider->model]['label'] ?? $provider->model,
                'reason' => $openAiReason,
            ],
            'gemini' => [
                'live' => $geminiLive,
                'live_enabled' => $geminiLiveEnabled,
                'has_credential' => $geminiDbCred || $geminiEnvKey,
                'credential_source' => $geminiDbCred ? 'database' : ($geminiEnvKey ? 'env' : null),
                'model' => $geminiModel,
                'model_label' => $geminiSpec['label'] ?? $geminiModel,
                'free_tier' => $geminiFreeTier,
                'reason' => $geminiReason,
            ],
        ];
    }

    /** @return array<string, mixed> */
    public function pin(Business $business, ?string $requested, bool $diagnostic): array
    {
        $mode = $diagnostic ? ($requested ?? 'openai') : ($requested ?? $this->modes($business)['default']);
        if ($mode === 'mock') {
            return [
                'provider' => 'mock', 'model' => self::MOCK_MODEL, 'budget_microusd' => (int) config('workflows.mock_budget.run'),
                'ai_provider_id' => null, 'ai_credential_id' => null, 'provider_settings' => null,
            ];
        }
        if ($mode === 'gemini') {
            return $this->pinGemini();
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

    /** @return array<string, mixed> */
    private function pinGemini(): array
    {
        if (! $this->geminiLiveAllowed()) {
            throw ValidationException::withMessages(['workflow' => 'Live Gemini requests are disabled. Set BIZMIND_GEMINI_LIVE_ENABLED=true in .env first.']);
        }
        $provider = $this->gemini(create: true);
        if ($provider === null) {
            throw ValidationException::withMessages(['workflow' => 'Gemini provider configuration could not be loaded.']);
        }
        $credential = $provider->credentials()->whereNull('revoked_at')->whereNotNull('secret')->latest('id')->first(['id']);
        $envKey = $this->geminiEnvKey();
        if (! $this->geminiConfigured($provider) || ($credential === null && $envKey === null)) {
            throw ValidationException::withMessages(['workflow' => 'Enable Gemini and store a Gemini API key in Admin → AI configuration (or set GEMINI_API_KEY in .env) first.']);
        }
        $modelId = $credential === null ? $this->defaultGeminiModel() : $provider->model;
        $model = GeminiModels::MODELS[$modelId];
        $freeTier = (bool) ($model['free_tier'] ?? false);

        return [
            'provider' => 'gemini',
            'model' => $modelId,
            'budget_microusd' => $freeTier ? 0 : $this->limits($provider)['run'],
            'ai_provider_id' => $provider->id,
            'ai_credential_id' => $credential?->id,
            'provider_settings' => [
                'version' => $provider->version,
                'reasoning_effort' => $model['reasoning'] === [] ? null : $provider->reasoning_effort,
                'max_output_tokens' => $provider->max_output_tokens,
                'timeout_seconds' => $provider->timeout_seconds,
                'retry_limit' => $provider->retry_limit,
                'price_version' => $model['price_version'],
                'input_nano' => $model['input_nano'],
                'output_nano' => $model['output_nano'],
                'free_tier' => $freeTier,
                'credential_source' => $credential !== null ? 'database' : 'env',
                ...($credential === null ? ['credential_fingerprint' => $this->credentialFingerprint($envKey)] : []),
            ],
        ];
    }

    public function enabledProvider(AiWorkflow $workflow): ?AiProvider
    {
        if ($workflow->provider === 'gemini') {
            if (! $this->geminiLiveAllowed() || $workflow->ai_provider_id === null) {
                return null;
            }
            $query = AiProvider::query()
                ->whereKey($workflow->ai_provider_id)
                ->where('adapter_key', 'gemini')
                ->where('enabled', true);

            if ($workflow->ai_credential_id !== null) {
                return $query->whereHas('credentials', fn ($cred) => $cred
                    ->whereKey($workflow->ai_credential_id)
                    ->whereNull('revoked_at')
                    ->whereNotNull('secret'))->first();
            }

            $envKey = $this->geminiEnvKey();
            $fingerprint = $workflow->provider_settings['credential_fingerprint'] ?? null;

            return $envKey !== null && ($fingerprint === null || hash_equals($fingerprint, $this->credentialFingerprint($envKey)))
                ? $query->first() : null;
        }

        if ($workflow->provider !== 'openai' || ! $this->allowedBusiness($workflow->business_id)
            || $workflow->ai_provider_id === null || $workflow->ai_credential_id === null) {
            return null;
        }

        return AiProvider::query()->whereKey($workflow->ai_provider_id)->where('adapter_key', 'openai')->where('enabled', true)
            ->whereHas('credentials', fn ($query) => $query->whereKey($workflow->ai_credential_id)->whereNull('revoked_at')->whereNotNull('secret'))
            ->first();
    }

    private function credentialFingerprint(#[\SensitiveParameter] string $secret): string
    {
        return hash_hmac('sha256', 'gemini-workflow:'.$secret, (string) config('app.key'));
    }
}
