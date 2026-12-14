<?php

namespace App\Http\Controllers;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\User;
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
        $provider = $configuration->openAi();
        $credential = $provider->credentials()->whereNull('revoked_at')->whereNotNull('secret')
            ->latest('id')->first(['last_four', 'created_at']);
        $limits = array_fill_keys(ProviderConfiguration::LIMITS, 0);
        $business = $this->diagnosticBusiness($configuration, $request->user());
        $recent = $budget->platformUsage('openai', now()->subDays(30));

        return Inertia::render('admin/ai-providers', [
            'settings' => [
                'enabled' => $provider->enabled, 'mode_a_default' => $provider->mode_a_default, 'model' => $provider->model,
                'reasoning_effort' => $provider->reasoning_effort, 'max_output_tokens' => $provider->max_output_tokens,
                'timeout_seconds' => $provider->timeout_seconds, 'retry_limit' => $provider->retry_limit,
                'budget' => array_replace($limits, $provider->budget ?? []),
            ],
            'limits' => $configuration->limits($provider),
            'models' => collect(OpenAiModels::MODELS)->map(fn (array $model) => [
                'label' => $model['label'], 'reasoning' => $model['reasoning'],
            ]),
            'credential' => $credential === null ? null : [
                'last_four' => $credential->last_four, 'rotated_at' => $credential->created_at?->toISOString(),
            ],
            'canChangeCredential' => $this->credentialSession($request),
            'liveAllowed' => config('ai-providers.live_enabled') === true,
            'restrictedToSynthetic' => $configuration->restrictedToSynthetic(),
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
                'save' => route('admin.ai.providers.update'), 'credential' => route('admin.ai.providers.credential'),
                'diagnostic' => route('admin.ai.providers.diagnostic'), 'security' => route('security.edit'),
            ],
        ]);
    }

    public function update(Request $request, ProviderSettings $settings): RedirectResponse
    {
        $validated = $request->validate([
            'enabled' => ['required', 'boolean'],
            'mode_a_default' => ['required', 'boolean'],
            'model' => ['required', 'string', Rule::in(array_keys(OpenAiModels::MODELS))],
            'reasoning_effort' => ['nullable', 'string', Rule::in(['none', 'low', 'medium'])],
            'max_output_tokens' => 'required|integer|min:128|max:1000',
            'timeout_seconds' => 'required|integer|min:5|max:18',
            'retry_limit' => 'required|integer|min:0|max:1',
            'budget' => 'required|array:'.implode(',', ProviderConfiguration::LIMITS),
            ...array_fill_keys(array_map(fn (string $limit) => 'budget.'.$limit, ProviderConfiguration::LIMITS), 'required|integer|min:0|max:1000000000'),
        ]);
        $validated['budget'] = array_map(static fn ($amount) => (int) $amount, $validated['budget']);
        if ($validated['mode_a_default'] && ! $validated['enabled']) {
            throw ValidationException::withMessages(['mode_a_default' => 'Enable OpenAI before choosing it as the Mode A default.']);
        }
        $settings->update($request->user(), $validated);

        return to_route('admin.ai.providers.index');
    }

    public function rotate(Request $request, ProviderSettings $settings): RedirectResponse
    {
        $secret = $request->input('api_key');
        $request->offsetUnset('api_key');
        abort_unless($this->credentialSession($request), 403);
        $validated = Validator::make(['api_key' => $secret], [
            'api_key' => ['required', 'string', 'min:20', 'max:512', 'regex:/\Ask-[A-Za-z0-9_-]+\z/'],
        ])->validate();
        $settings->rotate($request->user(), $validated['api_key']);

        return to_route('admin.ai.providers.index');
    }

    public function revoke(Request $request, ProviderSettings $settings): RedirectResponse
    {
        abort_unless($this->credentialSession($request), 403);
        $settings->revoke($request->user());

        return to_route('admin.ai.providers.index');
    }

    public function diagnostic(Request $request, ProviderConfiguration $configuration, Workflows $workflows): RedirectResponse
    {
        abort_unless($this->credentialSession($request), 403);
        $business = $this->diagnosticBusiness($configuration, $request->user());
        if ($business === null) {
            throw ValidationException::withMessages(['workflow' => 'Live diagnostics require an approved synthetic business you own.']);
        }
        $workflow = $workflows->start($business, $request->user(), 'openai', diagnostic: true);

        return to_route('businesses.workflows.show', [$business, $workflow]);
    }

    private function diagnosticBusiness(ProviderConfiguration $configuration, User $actor): ?Business
    {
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
