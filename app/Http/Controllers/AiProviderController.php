<?php

namespace App\Http\Controllers;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\User;
use App\Services\Providers\GeminiModels;
use App\Services\Providers\OpenAiModels;
use App\Services\Providers\ProviderConfiguration;
use App\Services\Providers\ProviderSettings;
use App\Services\Workflows\WorkflowBudget;
use App\Services\Workflows\Workflows;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class AiProviderController extends Controller
{
    public function index(Request $request, ProviderConfiguration $configuration, WorkflowBudget $budget): Response
    {
        $adapter = $request->query('provider') === 'gemini' ? 'gemini' : 'openai';
        $provider = $adapter === 'gemini'
            ? $configuration->gemini(create: true)
            : $configuration->openAi();
        abort_if($provider === null, 404);

        $credential = $provider->credentials()->whereNull('revoked_at')->whereNotNull('secret')
            ->latest('id')->first(['last_four', 'created_at']);
        $envKey = $adapter === 'gemini' ? $configuration->geminiEnvKey() : null;
        $limits = array_fill_keys(ProviderConfiguration::LIMITS, 0);
        $business = $this->diagnosticBusiness($configuration, $request->user(), $adapter);
        $recent = $budget->platformUsage($adapter, now()->subDays(30));
        $registry = $adapter === 'gemini' ? GeminiModels::MODELS : OpenAiModels::MODELS;
        $liveAllowed = $adapter === 'gemini'
            ? $configuration->geminiLiveAllowed()
            : config('ai-providers.live_enabled') === true;

        return Inertia::render('admin/ai-providers', [
            'adapter' => $adapter,
            'settings' => [
                'enabled' => $provider->enabled, 'mode_a_default' => $provider->mode_a_default, 'model' => $provider->model,
                'reasoning_effort' => $provider->reasoning_effort, 'max_output_tokens' => $provider->max_output_tokens,
                'timeout_seconds' => $provider->timeout_seconds, 'retry_limit' => $provider->retry_limit,
                'budget' => array_replace($limits, $provider->budget ?? []),
            ],
            'limits' => $configuration->limits($provider),
            'models' => collect($registry)->map(fn (array $model) => [
                'label' => $model['label'],
                'reasoning' => $model['reasoning'],
                'free_tier' => (bool) ($model['free_tier'] ?? false),
            ]),
            'credential' => $credential === null ? null : [
                'last_four' => $credential->last_four, 'rotated_at' => $credential->created_at?->toISOString(),
            ],
            'envCredentialLastFour' => $envKey === null ? null : substr($envKey, -4),
            'canChangeCredential' => $this->credentialSession($request),
            'liveAllowed' => $liveAllowed,
            'restrictedToSynthetic' => $adapter === 'openai' && $configuration->restrictedToSynthetic(),
            'canDiagnose' => $business !== null && $configuration->configured($provider) && $this->credentialSession($request),
            'usage' => [
                'attempts' => (int) (clone $recent)->sum('attempts'),
                'estimated_microusd' => (int) (clone $recent)->where('status', 'settled')->sum('accounted_microusd'),
                'reserved_or_unknown' => (int) (clone $recent)->whereIn('status', ['unknown', 'reserved'])->sum('accounted_microusd'),
                'errors' => (clone $recent)->whereNotNull('error_code')->groupBy('error_code')
                    ->selectRaw('error_code, SUM(attempts) AS attempts')->orderByDesc('attempts')->get()
                    ->map(fn ($row) => ['error_code' => $row->error_code, 'attempts' => (int) $row->attempts]),
            ],
            'urls' => [
                'save' => route('admin.ai.providers.update', $adapter === 'gemini' ? ['provider' => 'gemini'] : []),
                'credential' => route('admin.ai.providers.credential', $adapter === 'gemini' ? ['provider' => 'gemini'] : []),
                'diagnostic' => route('admin.ai.providers.diagnostic', $adapter === 'gemini' ? ['provider' => 'gemini'] : []),
                'security' => route('security.edit'),
                'openai' => route('admin.ai.providers.index'),
                'gemini' => route('admin.ai.providers.index', ['provider' => 'gemini']),
            ],
        ]);
    }

    public function update(Request $request, ProviderSettings $settings): RedirectResponse
    {
        $adapter = $request->input('provider', $request->query('provider')) === 'gemini' ? 'gemini' : 'openai';
        $registry = $adapter === 'gemini' ? GeminiModels::MODELS : OpenAiModels::MODELS;
        $maxOutput = $adapter === 'gemini' ? 2048 : 1000;
        $maxTimeout = $adapter === 'gemini' ? 45 : 18;
        $maxRetry = $adapter === 'gemini' ? 2 : 1;

        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'mode_a_default' => ['required', 'boolean'],
            'model' => ['required', 'string', Rule::in(array_keys($registry))],
            'reasoning_effort' => ['nullable', 'string', Rule::in(['none', 'low', 'medium'])],
            'max_output_tokens' => 'required|integer|min:128|max:'.$maxOutput,
            'timeout_seconds' => 'required|integer|min:5|max:'.$maxTimeout,
            'retry_limit' => 'required|integer|min:0|max:'.$maxRetry,
            'budget' => 'required|array:'.implode(',', ProviderConfiguration::LIMITS),
            ...array_fill_keys(array_map(fn (string $limit) => 'budget.'.$limit, ProviderConfiguration::LIMITS), 'required|integer|min:0|max:1000000000'),
        ]);
        $validated['budget'] = array_map(static fn ($amount) => (int) $amount, $validated['budget']);
        if ($validated['mode_a_default'] && ! $validated['enabled']) {
            $label = $adapter === 'gemini' ? 'Gemini' : 'OpenAI';
            throw ValidationException::withMessages(['mode_a_default' => "Enable {$label} before choosing it as the Mode A default."]);
        }
        $settings->update($request->user(), $validated, $adapter);

        return to_route('admin.ai.providers.index', $adapter === 'gemini' ? ['provider' => 'gemini'] : []);
    }

    public function rotate(Request $request, ProviderSettings $settings): RedirectResponse
    {
        $adapter = $request->input('provider', $request->query('provider')) === 'gemini' ? 'gemini' : 'openai';
        $secret = $request->input('api_key');
        $request->offsetUnset('api_key');
        abort_unless($this->credentialSession($request), 403);
        $pattern = $adapter === 'gemini'
            ? '/\AAIza[A-Za-z0-9_-]{20,256}\z/'
            : '/\Ask-[A-Za-z0-9_-]+\z/';
        $validated = Validator::make(['api_key' => $secret], [
            'api_key' => ['required', 'string', 'min:20', 'max:512', 'regex:'.$pattern],
        ])->validate();
        $settings->rotate($request->user(), $validated['api_key'], $adapter);

        return to_route('admin.ai.providers.index', $adapter === 'gemini' ? ['provider' => 'gemini'] : []);
    }

    public function revoke(Request $request, ProviderSettings $settings): RedirectResponse
    {
        $adapter = $request->input('provider', $request->query('provider')) === 'gemini' ? 'gemini' : 'openai';
        abort_unless($this->credentialSession($request), 403);
        $settings->revoke($request->user(), $adapter);

        return to_route('admin.ai.providers.index', $adapter === 'gemini' ? ['provider' => 'gemini'] : []);
    }

    public function diagnostic(Request $request, ProviderConfiguration $configuration, Workflows $workflows): RedirectResponse
    {
        $adapter = $request->input('provider', $request->query('provider')) === 'gemini' ? 'gemini' : 'openai';
        abort_unless($this->credentialSession($request), 403);
        $business = $this->diagnosticBusiness($configuration, $request->user(), $adapter);
        if ($business === null) {
            throw ValidationException::withMessages([
                'workflow' => $adapter === 'gemini'
                    ? 'Live Gemini diagnostics require BIZMIND_GEMINI_LIVE_ENABLED=true and a business you own.'
                    : 'Live diagnostics require an approved synthetic business you own.',
            ]);
        }
        $workflow = $workflows->start($business, $request->user(), $adapter, diagnostic: true);

        return to_route('businesses.workflows.show', [$business, $workflow]);
    }

    private function diagnosticBusiness(ProviderConfiguration $configuration, User $actor, string $adapter = 'openai'): ?Business
    {
        if ($adapter === 'gemini') {
            if (! $configuration->geminiLiveAllowed()) {
                return null;
            }

            return Business::query()
                ->whereHas('members', fn ($query) => $query->where('user_id', $actor->id)->where('role', BusinessRole::Owner->value))
                ->orderBy('id')
                ->first();
        }

        if (config('ai-providers.live_enabled') !== true) {
            return null;
        }
        $id = (int) config('ai-providers.synthetic_business_id');
        if ($id > 0) {
            if (! $configuration->allowedBusiness($id)) {
                return null;
            }
            $business = Business::query()->find($id);

            return $business?->roleFor($actor) === BusinessRole::Owner ? $business : null;
        }

        return Business::query()
            ->whereHas('members', fn ($query) => $query->where('user_id', $actor->id)->where('role', BusinessRole::Owner->value))
            ->orderBy('id')
            ->first();
    }

    private function credentialSession(Request $request): bool
    {
        $user = $request->user();
        $loopback = app()->environment('local', 'testing') && in_array($request->ip(), ['127.0.0.1', '::1'], true)
            && in_array($request->getHost(), ['127.0.0.1', 'localhost', '[::1]'], true);

        return $user?->two_factor_confirmed_at !== null && $user->two_factor_secret !== null
            && ($request->isSecure() || $loopback);
    }
}
