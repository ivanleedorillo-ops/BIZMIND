<?php

namespace App\Http\Controllers;

use App\Enums\BusinessRole;
use App\Http\Requests\BusinessProfileRequest;
use App\Models\Business;
use App\Models\BusinessType;
use App\Models\User;
use App\Services\Analytics\OperatingModel;
use App\Services\BusinessLifecycle;
use DateTimeZone;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class BusinessController extends Controller
{
    public function dashboard(Request $request): RedirectResponse
    {
        $activeBusiness = Business::query()
            ->accessibleBy($this->user($request))
            ->find($request->session()->get('active_business_id'));

        if ($activeBusiness === null) {
            $request->session()->forget('active_business_id');

            return to_route('businesses.index');
        }

        return to_route('businesses.show', $activeBusiness);
    }

    public function index(Request $request): Response
    {
        $user = $this->user($request);
        $archived = $request->query('status') === 'archived';
        $query = Business::query();
        if ($archived) {
            $query->onlyTrashed()->whereHas('members', fn ($member) => $member->whereBelongsTo($user)->where('role', BusinessRole::Owner->value));
        } else {
            $query->accessibleBy($user);
        }

        $businesses = $query
            ->with(['businessType', 'members' => fn ($members) => $members->whereBelongsTo($user)])
            ->orderBy('name')
            ->orderBy('id')
            ->paginate(15)->appends($archived ? ['status' => 'archived'] : []);

        $rows = $businesses->getCollection()
            ->map(fn (Business $business) => [
                'id' => $business->id,
                'name' => $business->name,
                'type' => $business->businessType->name,
                'currency_code' => $business->currency_code,
                'role' => $business->members->first()?->role->value,
                'select_url' => $archived ? null : route('businesses.select', $business),
                'office_url' => $archived || config('hq.enabled') !== true
                    ? null : route('businesses.select', ['business' => $business, 'office' => 1]),
                'restore_url' => $archived ? route('businesses.restore', $business) : null,
                'deletion_url' => $archived ? route('businesses.deletion', $business) : null,
            ])->all();

        return Inertia::render('businesses/index', [
            'businesses' => [
                'data' => $rows,
                'current_page' => $businesses->currentPage(),
                'last_page' => $businesses->lastPage(),
                'prev_page_url' => $businesses->previousPageUrl(),
                'next_page_url' => $businesses->nextPageUrl(),
            ],
            'activeBusinessId' => $request->session()->get('active_business_id'),
            'createUrl' => route('businesses.create'),
            'archived' => $archived,
            'archiveListUrl' => route('businesses.index', ['status' => 'archived']),
            'activeListUrl' => route('businesses.index'),
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('businesses/profile', [
            ...$this->formOptions(),
            'business' => null,
            'submitUrl' => route('businesses.store'),
            'backUrl' => route('businesses.index'),
        ]);
    }

    public function store(BusinessProfileRequest $request): RedirectResponse
    {
        $user = $this->user($request);

        $business = DB::transaction(function () use ($request, $user) {
            $business = Business::query()->create($request->validated());
            $business->members()->create(['user_id' => $user->id, 'role' => BusinessRole::Owner]);
            $business->auditLogs()->create([
                'actor_user_id' => $user->id,
                'action' => 'business.created',
                'occurred_at' => now(),
                'safe_metadata' => [],
            ]);

            return $business;
        });

        $request->session()->put('active_business_id', $business->id);

        return to_route('businesses.show', $business);
    }

    public function show(Request $request, Business $business): Response
    {
        Gate::authorize('view', $business);

        $officeEnabled = config('hq.enabled') === true;

        return Inertia::render('businesses/show', [
            'business' => [
                'id' => $business->id,
                'name' => $business->name,
                'type' => $business->businessType->name,
                'currency_code' => $business->currency_code,
                'timezone' => $business->timezone,
                'role' => $business->roleFor($this->user($request))?->value,
            ],
            'editUrl' => Gate::allows('update', $business) ? route('businesses.edit', $business) : null,
            'membersUrl' => Gate::allows('manageMembers', $business) ? route('businesses.members.index', $business) : null,
            'headquartersUrl' => $officeEnabled ? route('businesses.headquarters', $business) : null,
            'dataLinks' => [
                'analytics' => $officeEnabled ? OfficeLinks::panel($business, 'analytics').'#hq-workspace' : route('businesses.analytics.index', $business),
                'forecasts' => $officeEnabled ? OfficeLinks::panel($business, 'forecast').'#hq-workspace' : route('businesses.forecasts.index', $business),
                'workflows' => $officeEnabled ? OfficeLinks::panel($business, 'runs').'#hq-workspace' : route('businesses.workflows.index', $business),
                'reports' => $officeEnabled ? OfficeLinks::panel($business, 'plan').'#hq-workspace' : route('businesses.reports.index', $business),
                'catalog' => $officeEnabled ? OfficeLinks::panel($business, 'catalog').'#hq-workspace' : route('businesses.catalog', $business),
                'sales' => $officeEnabled ? OfficeLinks::panel($business, 'sales').'#hq-workspace' : route('businesses.sales.index', $business),
                'imports' => $officeEnabled ? OfficeLinks::panel($business, 'data').'#hq-workspace' : route('businesses.imports.index', $business),
            ],
        ]);
    }

    public function select(Request $request, Business $business): RedirectResponse
    {
        Gate::authorize('view', $business);
        $request->session()->put('active_business_id', $business->id);

        return $request->boolean('office') && config('hq.enabled') === true
            ? to_route('businesses.headquarters', $business)
            : to_route('businesses.show', $business);
    }

    public function edit(Business $business): Response
    {
        Gate::authorize('update', $business);

        return Inertia::render('businesses/profile', [
            ...$this->formOptions(),
            'business' => $business->only(['name', 'business_type_id', 'currency_code', 'timezone', 'operating_model']),
            'submitUrl' => route('businesses.update', $business),
            'backUrl' => route('businesses.show', $business),
            'archiveUrl' => route('businesses.archive', $business),
            'deletionUrl' => route('businesses.deletion', $business),
        ]);
    }

    public function update(BusinessProfileRequest $request, Business $business): RedirectResponse
    {
        DB::transaction(function () use ($request, $business) {
            $lockedBusiness = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::authorize('update', $lockedBusiness);

            $lockedBusiness->fill($request->validated());
            $frozenFields = array_intersect_key($lockedBusiness->getDirty(), array_flip(['currency_code', 'timezone']));
            if ($frozenFields !== [] && ($lockedBusiness->sales()->exists() || $lockedBusiness->salesSummaries()->exists())) {
                throw ValidationException::withMessages(array_fill_keys(array_keys($frozenFields), 'Currency and timezone are locked after the first sale import.'));
            }

            if ($lockedBusiness->isDirty()) {
                if ($frozenFields !== [] || $lockedBusiness->isDirty('operating_model')) {
                    $lockedBusiness->data_revision++;
                }
                $lockedBusiness->save();
                $lockedBusiness->auditLogs()->create([
                    'actor_user_id' => $this->user($request)->id,
                    'action' => 'business.updated',
                    'occurred_at' => now(),
                    'safe_metadata' => [],
                ]);
            }
        }, 3);

        Inertia::flash('toast', ['type' => 'success', 'message' => 'Business profile updated.']);

        return to_route('businesses.show', $business);
    }

    public function archive(Request $request, Business $business, BusinessLifecycle $lifecycle): RedirectResponse
    {
        $lifecycle->archive($business, $this->user($request));
        $this->forgetActiveBusiness($request, $business);
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Business archived. You can restore it from Archived businesses.']);

        return to_route('businesses.index', ['status' => 'archived']);
    }

    public function restore(Request $request, Business $business, BusinessLifecycle $lifecycle): RedirectResponse
    {
        $lifecycle->restore($business, $this->user($request));
        Inertia::flash('toast', ['type' => 'success', 'message' => 'Business restored.']);

        return to_route('businesses.show', $business);
    }

    public function deletion(Business $business, BusinessLifecycle $lifecycle): Response
    {
        return Inertia::render('businesses/delete', [
            'businessName' => $business->name,
            'deleteUrl' => route('businesses.destroy', $business),
            'backUrl' => $business->trashed() ? route('businesses.index', ['status' => 'archived']) : route('businesses.edit', $business),
            'workflowsUrl' => $business->trashed() ? null : route('businesses.workflows.index', $business),
            'hasActiveAnalysis' => $lifecycle->hasActiveAnalysis($business),
        ]);
    }

    public function destroy(Request $request, Business $business, BusinessLifecycle $lifecycle): RedirectResponse
    {
        $data = $request->validate(['confirmation' => ['required', 'string', 'max:120']]);
        $archived = $business->trashed();
        $uploadsRemoved = $lifecycle->deletePermanently($business, $this->user($request), $data['confirmation']);
        $this->forgetActiveBusiness($request, $business);
        Inertia::flash('toast', [
            'type' => 'success',
            'message' => $uploadsRemoved ? 'Business permanently deleted.' : 'Business records were deleted. Private upload cleanup will retry automatically.',
        ]);

        return to_route('businesses.index', $archived ? ['status' => 'archived'] : []);
    }

    private function forgetActiveBusiness(Request $request, Business $business): void
    {
        if ((int) $request->session()->get('active_business_id') === $business->id) {
            $request->session()->forget('active_business_id');
        }
    }

    private function user(Request $request): User
    {
        $user = $request->user();
        abort_unless($user instanceof User, 401);

        return $user;
    }

    /** @return array<string, mixed> */
    private function formOptions(): array
    {
        return [
            'businessTypes' => BusinessType::query()->orderBy('name')->get(['id', 'name']),
            'currencies' => BusinessProfileRequest::CURRENCIES,
            'timezones' => DateTimeZone::listIdentifiers(),
            'operatingModels' => OperatingModel::LABELS,
        ];
    }
}
