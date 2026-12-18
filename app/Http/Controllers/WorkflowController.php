<?php

namespace App\Http\Controllers;

use App\Enums\ImportStatus;
use App\Enums\WorkflowRole;
use App\Models\AiTask;
use App\Models\AiWorkflow;
use App\Models\AiWorkflowEvent;
use App\Models\Business;
use App\Models\StrategicPlan;
use App\Services\Analytics\AnalysisScope;
use App\Services\Analytics\SalesAnalytics;
use App\Services\DataImport\CsvFile;
use App\Services\DataImport\DatasetClassifier;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Forecasting\RevenueForecasts;
use App\Services\Providers\ProviderConfiguration;
use App\Services\Workflows\HqActivity;
use App\Services\Workflows\WorkflowBudget;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class WorkflowController extends Controller
{
    public function index(Business $business, ProviderConfiguration $providers, SalesAnalytics $sales, Workflows $workflows): Response
    {
        return Inertia::render('businesses/workflows/index', $this->runsData($business, $providers, $sales, $workflows));
    }

    private function runsData(Business $business, ProviderConfiguration $providers, SalesAnalytics $sales, Workflows $workflows, ?array $office = null): array
    {
        Gate::authorize('view', $business);
        $canRun = Gate::allows('runAnalysis', $business);
        $archived = request()->boolean('archived');
        $statusFilter = request()->query('status');
        $statusFilter = is_string($statusFilter) && in_array($statusFilter, ['active', 'completed', 'failed', 'cancelled'], true) ? $statusFilter : 'all';
        $search = trim((string) request()->query('q', ''));
        if (mb_strlen($search) > 80) {
            $search = mb_substr($search, 0, 80);
        }

        $baseQuery = $business->workflows()->when($office !== null, fn ($q) => $q->where('purpose', 'analysis'));
        $activeCount = (clone $baseQuery)->whereNull('archived_at')->count();
        $archivedCount = (clone $baseQuery)->whereNotNull('archived_at')->count();

        $query = (clone $baseQuery)->latest('id');
        $archived ? $query->whereNotNull('archived_at') : $query->whereNull('archived_at');

        if ($statusFilter === 'active') {
            $query->whereIn('status', AiWorkflow::ACTIVE);
        } elseif ($statusFilter !== 'all') {
            $query->where('status', $statusFilter);
        }

        if ($search !== '') {
            $numeric = ltrim($search, '#');
            $like = '%'.str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $search).'%';
            $query->where(function ($sub) use ($numeric, $like) {
                if (ctype_digit($numeric) && $numeric !== '') {
                    $sub->orWhere('id', (int) $numeric);
                }
                $sub->orWhere('provider', 'like', $like)
                    ->orWhere('model', 'like', $like)
                    ->orWhere('source_system', 'like', $like)
                    ->orWhere('analysis_label', 'like', $like)
                    ->orWhere('status', 'like', $like);
            });
        }

        $paginated = $query->simplePaginate(15)->withQueryString();
        $runIds = $paginated->getCollection()->pluck('id')->all();
        $reportIds = $runIds === []
            ? []
            : $business->reports()->whereIn('ai_workflow_id', $runIds)->pluck('id', 'ai_workflow_id')->all();

        $runs = $paginated->through(fn (AiWorkflow $workflow) => $this->summary($business, $workflow, $office !== null) + [
            'actions' => $workflows->rowActions(
                $business,
                $workflow,
                $canRun,
                $office !== null,
                isset($reportIds[$workflow->id]) ? (int) $reportIds[$workflow->id] : null,
            ),
        ]);

        return [
            'embedded' => $office !== null,
            'business' => $this->business($business),
            'runs' => $runs,
            'counts' => ['active' => $activeCount, 'archived' => $archivedCount],
            'filters' => ['status' => $statusFilter, 'q' => $search],
            'startUrl' => $canRun && ($office === null || $office['sources'] !== [])
                ? route('businesses.workflows.store', ['business' => $business, 'office' => $office === null ? null : 1]) : null,
            'sources' => $office['sources'] ?? $sales->sources($business),
            'selectedSource' => $office['source'] ?? null,
            'archived' => $archived,
            'historyUrl' => $office === null ? route('businesses.workflows.index', $business) : OfficeLinks::panel($business, 'runs'),
            'archivedUrl' => $office === null ? route('businesses.workflows.index', ['business' => $business, 'archived' => 1]) : OfficeLinks::panel($business, 'runs', ['archived' => 1]),
            'periods' => AnalysisScope::options(),
            'periodRange' => $sales->availableDateRange($business, $office['source'] ?? null),
            'importUrl' => $office === null ? null : OfficeLinks::panel($business, 'data'),
            'modes' => $providers->modes($business),
            'providerStatus' => $providers->status($business),
        ];
    }

    public function store(Request $request, Business $business, Workflows $workflows): RedirectResponse
    {
        Gate::authorize('runAnalysis', $business);
        $validated = $request->validate([
            'mode' => ['nullable', 'in:mock,openai,gemini'],
            'source' => ['nullable', 'regex:'.ImportOptions::IDENTIFIER],
            'input_import' => ['nullable', 'integer', 'min:1'],
            'period' => ['nullable', 'in:'.implode(',', AnalysisScope::PRESETS)],
            'from' => ['nullable', 'date_format:Y-m-d', 'required_if:period,custom'],
            'to' => ['nullable', 'date_format:Y-m-d', 'required_if:period,custom', 'after_or_equal:from'],
        ]);
        $office = $request->boolean('office');
        $workflow = $workflows->start(
            $business,
            $request->user(),
            $validated['mode'] ?? null,
            source: $validated['source'] ?? null,
            inputImportId: isset($validated['input_import']) ? (int) $validated['input_import'] : null,
            period: $validated['period'] ?? null,
            from: $validated['from'] ?? null,
            to: $validated['to'] ?? null,
        );
        if ($office && $workflow->status === 'completed') {
            Inertia::flash('toast', ['type' => 'success', 'message' => 'Reused cached completed run for this dataset revision. Use Replay activity to review each recorded stage.']);
        }

        return $office
            ? redirect(OfficeLinks::panel($business, 'runs', ['run' => $workflow->id]))
            : to_route('businesses.workflows.show', [$business, $workflow]);
    }

    public function cancel(Request $request, Business $business, AiWorkflow $workflow, Workflows $workflows): RedirectResponse
    {
        Gate::authorize('runAnalysis', $business);
        $workflows->cancel($business, $workflow, $request->user());

        return $request->boolean('office')
            ? redirect(OfficeLinks::panel($business, 'runs', ['run' => $workflow->id]))
            : to_route('businesses.workflows.show', [$business, $workflow]);
    }

    public function resume(Request $request, Business $business, AiWorkflow $workflow, Workflows $workflows): RedirectResponse
    {
        Gate::authorize('runAnalysis', $business);
        $workflows->resume($business, $workflow, $request->user());

        return to_route('businesses.workflows.show', [$business, $workflow]);
    }

    public function restart(Request $request, Business $business, AiWorkflow $workflow, Workflows $workflows): RedirectResponse
    {
        Gate::authorize('runAnalysis', $business);
        $data = $request->validate(['confirmation' => 'required|string|size:64', 'key' => 'required|uuid', 'confirmed' => 'accepted']);
        $fresh = $workflows->restart($business, $workflow, $request->user(), $data['confirmation'], $data['key']);

        return to_route('businesses.workflows.show', [$business, $fresh]);
    }

    public function archive(Request $request, Business $business, AiWorkflow $workflow, Workflows $workflows): RedirectResponse
    {
        Gate::authorize('runAnalysis', $business);
        $request->validate(['confirmed' => 'accepted']);
        $workflows->archive($business, $workflow, $request->user());
        Inertia::flash('toast', ['type' => 'success', 'message' => "Analysis #{$workflow->id} moved to archived runs."]);

        return $request->boolean('office')
            ? redirect(OfficeLinks::panel($business, 'runs'))
            : to_route('businesses.workflows.index', $business);
    }

    public function restore(Request $request, Business $business, AiWorkflow $workflow, Workflows $workflows): RedirectResponse
    {
        Gate::authorize('runAnalysis', $business);
        $workflows->archive($business, $workflow, $request->user(), restore: true);
        Inertia::flash('toast', ['type' => 'success', 'message' => "Analysis #{$workflow->id} restored to active run history."]);

        if ($request->boolean('office')) {
            return redirect(OfficeLinks::panel($business, 'runs', ['archived' => 1]));
        }

        return $request->query('from') === 'index'
            ? to_route('businesses.workflows.index', ['business' => $business, 'archived' => 1])
            : to_route('businesses.workflows.show', [$business, $workflow]);
    }

    public function destroy(Request $request, Business $business, AiWorkflow $workflow, Workflows $workflows): RedirectResponse
    {
        Gate::authorize('runAnalysis', $business);
        $request->validate(['confirmed' => 'accepted']);
        $wasArchived = $workflow->archived_at !== null;
        $workflowId = $workflow->id;
        $workflows->delete($business, $workflow, $request->user());
        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Analysis #{$workflowId} was permanently deleted. Sales data and required usage records were preserved.",
        ]);

        if ($request->boolean('office')) {
            return redirect(OfficeLinks::panel($business, 'runs', $wasArchived ? ['archived' => 1] : []));
        }

        return to_route('businesses.workflows.index', $wasArchived ? ['business' => $business, 'archived' => 1] : [$business]);
    }

    public function show(Business $business, AiWorkflow $workflow, WorkflowBudget $budget, HqActivity $hq, Workflows $workflows): Response
    {
        Gate::authorize('view', $business);
        $report = $business->reports()->where('ai_workflow_id', $workflow->id)->first();
        $canRun = Gate::allows('runAnalysis', $business);

        return Inertia::render('businesses/workflows/show', [
            'business' => $this->business($business),
            'workflow' => $this->summary($business, $workflow),
            'tasks' => $workflow->tasks()->orderBy('id')->get()->map(fn (AiTask $task) => [
                'id' => $task->id, 'role' => $task->role_code->label(), 'revision' => $task->revision_number,
                'status' => $task->status, 'attempts' => $task->attempts, 'code' => $task->failure_code,
                'role_code' => $task->role_code->value,
                'started_at_ms' => $task->started_at_ms, 'completed_at_ms' => $task->completed_at_ms,
            ]),
            'events' => $workflow->events()->orderBy('sequence_no')->get()->map(fn (AiWorkflowEvent $event) => $this->event($event, $workflow->provider)),
            'usage' => $budget->totals($workflow, includeTokens: true),
            'providerAttempts' => DB::table('api_usage_logs')->where('business_id', $business->id)->where('ai_workflow_id', $workflow->id)->orderBy('id')
                ->get(['ai_task_id', 'attempt_no', 'status', 'input_tokens', 'output_tokens', 'error_code', 'http_status', 'finish_reason', 'created_at', 'settled_at'])
                ->map(fn ($attempt) => [...(array) $attempt,
                    'created_at' => $attempt->created_at === null ? null : CarbonImmutable::parse($attempt->created_at, 'UTC')->toISOString(),
                    'settled_at' => $attempt->settled_at === null ? null : CarbonImmutable::parse($attempt->settled_at, 'UTC')->toISOString()]),
            'failureDetails' => $workflows->failureDetails($business, $workflow, $canRun),
            'recovery' => $workflows->recoveryDetails($business, $workflow, $canRun),
            'historyActions' => $workflows->historyActions($business, $workflow, $canRun),
            'cancelUrl' => $workflow->canExecute() && $canRun
                ? route('businesses.workflows.cancel', [$business, $workflow]) : null,
            'reportUrl' => $report === null ? null : route('businesses.reports.show', [$business, $report]),
            'hqUrl' => $hq->enabled() ? route('businesses.workflows.hq', [$business, $workflow]) : null,
        ]);
    }

    public function headquarters(Business $business, AiWorkflow $workflow, HqActivity $hq): Response
    {
        Gate::authorize('view', $business);
        abort_unless($hq->enabled(), 404);

        return $this->officePage($business, $workflow, $hq);
    }

    public function office(
        Request $request,
        Business $business,
        HqActivity $hq,
        SalesAnalytics $sales,
        ProviderConfiguration $providers,
        Workflows $workflows,
        SalesImportController $imports,
        SaleController $records,
        SalesAnalyticsController $analytics,
        ForecastController $forecasts,
        CatalogController $catalog,
    ): Response {
        Gate::authorize('view', $business);
        abort_unless($hq->enabled(), 404);
        $panels = ['data', 'runs', 'analytics', 'forecast', 'plan', 'sales', 'catalog'];
        $filters = $request->validate([
            'panel' => ['nullable', 'in:'.implode(',', $panels)],
            'run' => ['nullable', 'integer', 'min:1'],
            'import' => ['nullable', 'integer', 'min:1'],
            'sale' => ['nullable', 'integer', 'min:1'],
            'snapshot' => ['nullable', 'integer', 'min:1'],
            'forecast' => ['nullable', 'integer', 'min:1'],
            'report' => ['nullable', 'integer', 'min:1'],
        ]);
        $panel = $filters['panel'] ?? 'data';
        $run = $filters['run'] ?? null;
        $workflow = $run === null ? $this->officeWorkflows($business)->first() : $business->workflows()->where('purpose', 'analysis')->findOrFail($run);
        $sources = $sales->sources($business);
        $latestSource = $sales->committedImports($business)
            ->orderByRaw('CASE WHEN source_system = ? THEN 1 ELSE 0 END', ['synthetic-weekly'])
            ->latest('committed_revision')->latest('id')->value('source_system');
        $defaultSource = $workflow?->source_system ?? $latestSource;
        $requestedSource = $request->query('source', $defaultSource);
        $selectedSource = in_array($requestedSource, $sources, true) ? $requestedSource : null;
        $report = $panel === 'plan' ? (isset($filters['report'])
            ? $business->reports()->findOrFail($filters['report'])
            : $business->reports()->where('ai_workflow_id', $workflow?->id)->first()) : null;

        $content = match ($panel) {
            'data' => isset($filters['import'])
                ? $imports->showData($business, $business->imports()->findOrFail($filters['import']), true)
                : $imports->indexData($business, true),
            'sales' => isset($filters['sale'])
                ? $records->showData($business, $business->sales()->findOrFail($filters['sale']), true)
                : $records->indexData($request, $business, $sales, true),
            'runs' => $this->runsData($business, $providers, $sales, $workflows, ['sources' => $sources, 'source' => $selectedSource]),
            'analytics' => isset($filters['snapshot'])
                ? $analytics->showData($business, $business->analyticsResults()->findOrFail($filters['snapshot']), true)
                : $analytics->indexData($request, $business, true, $defaultSource),
            'forecast' => isset($filters['forecast'])
                ? $forecasts->showData($business, $business->forecasts()->findOrFail($filters['forecast']), true)
                : $forecasts->indexData($request, $business, true, $defaultSource),
            'catalog' => $catalog->indexData($business, true),
            'plan' => $report === null ? null : $this->reportData($business, $report, true),
        };
        $links = [];
        foreach ($panels as $destination) {
            $context = [];
            if ($run !== null) {
                $context['run'] = $run;
            }
            if ($selectedSource !== null && in_array($destination, ['runs', 'analytics', 'forecast'], true)) {
                $context['source'] = $selectedSource;
            }
            $links[$destination] = OfficeLinks::panel($business, $destination, $context);
        }
        $canUpload = Gate::allows('writeSalesData', $business);
        $canRun = Gate::allows('runAnalysis', $business);
        $hasSales = $sources !== [] && $sales->hasCommittedData($business, $selectedSource);
        $recentImport = $canUpload
            ? $business->imports()->where('uploaded_by', $request->user()->id)->latest('id')->first([
                'id', 'original_name', 'status', 'dataset_type', 'processing_stage',
                'completeness_status', 'coverage_start', 'coverage_end',
                'recorded_start', 'recorded_end', 'ingestion_metadata', 'updated_at',
            ])
            : null;
        $draft = $recentImport !== null && $recentImport->status !== ImportStatus::Committed ? $recentImport->id : null;
        $miraImport = $recentImport !== null ? [
            'id' => $recentImport->id,
            'name' => $recentImport->original_name,
            'status' => $recentImport->status->value,
            'stage' => $recentImport->processing_stage,
            'completenessStatus' => $recentImport->completeness_status,
            'datasetLabel' => DatasetClassifier::LABELS[$recentImport->dataset_type ?? 'detailed'] ?? 'Sales dataset',
            'qualityLabel' => $recentImport->ingestion_metadata['quality']['label'] ?? null,
            'needsClarification' => in_array($recentImport->processing_stage, ['clarification_needed', 'unsupported', 'invalid'], true),
            'needsCoverageConfirmation' => $recentImport->status === ImportStatus::Committed
                && ($recentImport->coverage_start === null || $recentImport->coverage_end === null)
                && ($recentImport->completeness_status === null || $recentImport->completeness_status === 'unconfirmed'),
            'recordedStart' => $recentImport->recorded_start,
            'recordedEnd' => $recentImport->recorded_end,
            'importUrl' => OfficeLinks::panel($business, 'data', ['import' => $recentImport->id]),
        ] : null;
        $workspace = [
            'guide' => [
                'hasSales' => $hasSales,
                'canRun' => $canRun,
                'latestRevision' => $business->data_revision,
                'draftUrl' => $draft === null ? null : OfficeLinks::panel($business, 'data', ['import' => $draft]),
            ],
            'miraImport' => $miraImport,
            'panel' => $panel,
            'content' => $content,
            'links' => $links,
            'officeUrl' => route('businesses.headquarters', $business),
            'uploadMaxKilobytes' => CsvFile::maxUploadKilobytes(),
            'uploadUrl' => $canUpload
                ? route('businesses.imports.store', ['business' => $business, 'office' => 1]) : null,
            'cancelUrl' => $workflow?->canExecute() && $canRun
                ? route('businesses.workflows.cancel', ['business' => $business, 'workflow' => $workflow, 'office' => 1]) : null,
            'latestRunUrl' => $run === null ? null : OfficeLinks::panel($business, 'runs'),
        ];

        return $this->officePage($business, $workflow, $hq, follow: $run === null, workspace: $workspace);
    }

    public function officeCurrent(Business $business, HqActivity $hq): JsonResponse
    {
        Gate::authorize('view', $business);
        abort_unless($hq->enabled(), 404);

        return response()->json(['workflow_id' => $this->officeWorkflows($business)->value('id')])
            ->header('Cache-Control', 'no-store, private');
    }

    /** @return HasMany<AiWorkflow, Business> */
    private function officeWorkflows(Business $business): HasMany
    {
        return $business->workflows()->where('purpose', 'analysis')->whereNull('archived_at')->latest('id');
    }

    private function officePage(Business $business, ?AiWorkflow $workflow, HqActivity $hq, bool $follow = false, ?array $workspace = null): Response
    {
        [$workflow, $snapshot, $events] = DB::transaction(function () use ($business, $workflow, $hq) {
            if ($workflow === null) {
                return [null, null, []];
            }
            $workflow = $business->workflows()->lockForUpdate()->findOrFail($workflow->id);

            return [$workflow, $hq->snapshot($business, $workflow), $workflow->events()->orderBy('sequence_no')->get()->map(fn (AiWorkflowEvent $event) => $this->event($event, $workflow->provider))];
        }, 3);

        return Inertia::render('businesses/workflows/headquarters', [
            'business' => $this->business($business),
            'workflow' => $workflow === null ? null : $this->summary($business, $workflow),
            'snapshot' => $snapshot,
            'events' => $events,
            'eventsUrl' => $workflow === null ? null : route('businesses.workflows.events', [$business, $workflow], absolute: false),
            'socket' => $workflow === null ? null : $hq->socket(),
            'followUrl' => $follow ? route('businesses.headquarters.current', $business, absolute: false) : null,
            'workspace' => $workspace,
        ]);
    }

    public function events(Request $request, Business $business, AiWorkflow $workflow, HqActivity $hq): JsonResponse
    {
        Gate::authorize('view', $business);
        $includeHq = $request->boolean('hq');
        abort_if($includeHq && ! $hq->enabled(), 404);
        $filter = $request->validate(['after' => 'sometimes|integer|min:0|max:4294967295']);
        $after = (int) ($filter['after'] ?? 0);
        $payload = DB::transaction(function () use ($business, $workflow, $after, $includeHq, $hq) {
            $workflow = $business->workflows()->lockForUpdate()->findOrFail($workflow->id);
            $events = $workflow->events()->where('sequence_no', '>', $after)->orderBy('sequence_no')->limit(101)->get();
            $page = $events->take(100);
            $payload = [
                'events' => $page->map(fn (AiWorkflowEvent $event) => $this->event($event, $workflow->provider)),
                'next_after' => $page->last()->sequence_no ?? $after,
                'has_more' => $events->count() > 100,
                'status' => $workflow->status,
                'server_time_ms' => (int) round(microtime(true) * 1000),
            ];
            if ($includeHq) {
                $payload['hq'] = $hq->snapshot($business, $workflow);
            }

            return $payload;
        }, 3);

        return response()->json($payload)->header('Cache-Control', 'no-store, private');
    }

    public function report(Business $business, StrategicPlan $report): Response
    {
        return Inertia::render('businesses/workflows/report', $this->reportData($business, $report));
    }

    public function exportReport(Business $business, StrategicPlan $report): JsonResponse
    {
        Gate::authorize('view', $business);
        $saved = $business->reports()->findOrFail($report->id);

        return response()->json($saved->content)
            ->header('Cache-Control', 'no-store, private')
            ->header('Content-Disposition', 'attachment; filename="bizmind-report-'.$saved->id.'.json"');
    }

    public function resolveAccount(Request $request, Business $business, StrategicPlan $report, SalesAnalytics $sales, SalesImports $imports): JsonResponse
    {
        Gate::authorize('update', $business);
        $alias = $request->validate(['account' => ['required', 'string', 'regex:/\AAccount [0-9A-F]{12}\z/']])['account'];
        $workflow = $business->workflows()->findOrFail($report->ai_workflow_id);
        $consultancy = $report->content['consultancy'] ?? [];
        $allowed = [];
        foreach ([$consultancy['customer_intelligence'] ?? [], $consultancy['historical_context']['customers'] ?? []] as $accounts) {
            $allowed = [...$allowed, ...array_column($accounts['accounts'] ?? [], 'label'),
                $accounts['comparison']['largest_account_decline']['label'] ?? null];
        }
        abort_unless(in_array($alias, $allowed, true), 404);
        $snapshot = $business->analyticsResults()->findOrFail($workflow->analytics_result_id);
        $matches = $sales->committedSales($business, $workflow->source_system, $workflow->data_revision)
            ->where('business_date', '<=', $snapshot->date_to)
            ->where('customer_key', 'like', strtolower(substr($alias, 8)).'%')
            ->where(fn ($query) => $query->whereNull('customer_revision')->orWhere('customer_revision', '<=', $workflow->data_revision));
        $keys = (clone $matches)->distinct()->limit(2)->pluck('customer_key');
        abort_unless($keys->count() === 1, 404);
        $sources = $business->imports()->whereIn('id', (clone $matches)->select('data_import_id'))->cursor();
        foreach ($sources as $source) {
            $identifier = $imports->resolveCustomerIdentifier($source, $keys->sole());
            if ($identifier !== null) {
                $business->auditLogs()->create(['actor_user_id' => $request->user()->id, 'action' => 'report.account_resolved',
                    'occurred_at' => now(), 'safe_metadata' => ['report_id' => $report->id, 'import_id' => $source->id]]);

                return response()->json(['identifier' => $identifier, 'source' => $source->source_system])
                    ->header('Cache-Control', 'no-store, private');
            }
        }
        abort(404);
    }

    private function reportData(Business $business, StrategicPlan $report, bool $office = false): array
    {
        Gate::authorize('view', $business);
        $workflow = $business->workflows()->findOrFail($report->ai_workflow_id);
        $analytics = $business->analyticsResults()->findOrFail($workflow->analytics_result_id);
        $forecast = $business->forecasts()->with('analyticsResult:id,calculation_version')->findOrFail($workflow->forecast_id);
        $metrics = $analytics->metrics_and_provenance;
        $summary = $metrics['summary'];
        $projection = $forecast->forecast_and_evaluation;
        $scores = array_column($projection['models'], null, 'model');
        $score = $projection['model'] === null ? [] : ($scores[$projection['model']] ?? []);

        $monthlyConfirmed = RevenueForecasts::isMonthly($forecast->forecast_spec_key)
            && (bool) ($projection['confirmed_complete'] ?? false);
        $recordedForecast = $forecast->forecast_spec_key === RevenueForecasts::RECORDED_SPEC
            || (RevenueForecasts::isMonthly($forecast->forecast_spec_key) && ! $monthlyConfirmed);

        return [
            'embedded' => $office,
            'business' => $this->business($business),
            'workflow' => $this->summary($business, $workflow, $office),
            'report' => $report->content,
            'publishedAt' => $report->created_at?->toISOString(),
            'latestRevision' => $business->data_revision,
            'jsonExportUrl' => route('businesses.reports.export', [$business, $report]),
            'accountResolutionUrl' => Gate::allows('update', $business) ? route('businesses.reports.resolve-account', [$business, $report]) : null,
            'historicalCalculation' => $analytics->calculation_version < SalesAnalytics::VERSION
                || $forecast->analyticsResult->calculation_version < SalesAnalytics::VERSION,
            'correctedDataUrl' => $business->imports()->whereIn('id', array_column($metrics['sources'] ?? [], 'id'))->whereNotNull('superseded_revision')->exists()
                ? ($office ? OfficeLinks::panel($business, 'analytics', ['source' => $workflow->source_system, 'preset' => 'all'])
                    : route('businesses.analytics.index', ['business' => $business, 'source' => $workflow->source_system, 'preset' => 'all']))
                : null,
            'refreshUrl' => Gate::allows('runAnalysis', $business)
                ? ($office ? OfficeLinks::panel($business, 'runs', ['source' => $workflow->source_system]).'#hq-workspace'
                    : route('businesses.workflows.index', $business))
                : null,
            'reportsUrl' => $office ? OfficeLinks::panel($business, 'runs', ['run' => $workflow->id]) : route('businesses.reports.index', $business),
            'analyticsUrl' => $office ? OfficeLinks::panel($business, 'analytics', ['snapshot' => $analytics->id, 'run' => $workflow->id]).'#hq-workspace' : route('businesses.analytics.show', [$business, $analytics]),
            'forecastUrl' => $office ? OfficeLinks::panel($business, 'forecast', ['forecast' => $forecast->id, 'run' => $workflow->id]).'#hq-workspace' : route('businesses.forecasts.show', [$business, $forecast]),
            'context' => [
                'currency' => $analytics->currency_code, 'timezone' => $analytics->business_timezone,
                'from' => $analytics->date_from, 'to' => $analytics->date_to,
                'analysisScope' => [
                    'preset' => $workflow->analysis_preset,
                    'label' => $workflow->analysis_label,
                    'from' => $workflow->analysis_from,
                    'to' => $workflow->analysis_to,
                    'days' => $workflow->analysis_days,
                ],
                'industry' => $business->industry, 'businessType' => $business->business_type,
                'sales' => [
                    'revenue' => $summary['revenue'], 'transactions' => $summary['transactions'],
                    'average' => $summary['average_transaction_value'], 'grossProfit' => $summary['gross_profit'],
                    'grossMargin' => $summary['gross_margin'], 'growth' => $metrics['growth'],
                    'provisionalGrowth' => $metrics['provisional_growth'] ?? null,
                    'growthStatus' => $metrics['growth_status'] ?? 'unavailable',
                    'growthDetail' => $metrics['growth_detail'] ?? null,
                    'growthCoverage' => $metrics['growth_coverage'] ?? null,
                    'coverage' => $metrics['coverage'] ?? null,
                ],
                'products' => array_slice($metrics['products']['entries'], 0, 5),
                'sources' => array_map(fn (array $source) => [
                    'name' => $source['name'], 'system' => $source['source'], 'revision' => $source['revision'],
                    'url' => $office ? OfficeLinks::panel($business, 'data', ['import' => $source['id']])
                        : route('businesses.imports.show', [$business, $source['id']]),
                ], $metrics['sources']),
                'forecast' => [
                    'cutoff' => $forecast->cutoff_date, 'model' => $projection['model_label'],
                    'granularity' => $projection['granularity'] ?? 'week',
                    'basis' => $recordedForecast ? 'recorded' : 'confirmed',
                    'eligibleWeeks' => $projection['eligible_weeks'], 'requiredWeeks' => $projection['required_weeks'],
                    'history' => array_slice($projection['history'] ?? [], -24),
                    'projection' => $projection['projection'], 'mae' => $score['mae'] ?? null, 'rmse' => $score['rmse'] ?? null,
                    'mape' => $score['mape'] ?? null,
                ],
            ],
        ];
    }

    public function reports(Request $request, Business $business): Response
    {
        Gate::authorize('view', $business);
        $filter = $request->validate(['mode' => ['nullable', 'in:mock,openai,gemini']]);
        $mode = $filter['mode'] ?? null;
        $reports = $business->reports()
            ->with('workflow:id,data_revision,provider,model')
            ->when($mode !== null, fn ($query) => $query->whereHas('workflow', fn ($workflow) => $workflow->where('provider', $mode)))
            ->latest('created_at')->latest('id')
            ->paginate(15, ['id', 'ai_workflow_id', 'created_at'])->withQueryString()
            ->through(fn (StrategicPlan $report) => [
                'id' => $report->id, 'published_at' => $report->created_at?->toISOString(),
                'revision' => $report->workflow->data_revision, 'mode' => $report->workflow->provider,
                'model' => $report->workflow->model,
                'url' => route('businesses.reports.show', [$business, $report]),
                'workflow_url' => route('businesses.workflows.show', [$business, $report->ai_workflow_id]),
            ]);

        return Inertia::render('businesses/workflows/reports', [
            'business' => $this->business($business), 'reports' => $reports, 'mode' => $mode,
            'reportsUrl' => route('businesses.reports.index', $business),
        ]);
    }

    /** @return array<string, mixed> */
    private function summary(Business $business, AiWorkflow $workflow, bool $office = false): array
    {
        return [
            'id' => $workflow->id, 'status' => $workflow->status, 'active' => $workflow->isActive(),
            'revision' => $workflow->data_revision, 'review_round' => $workflow->review_round,
            'mode' => $workflow->provider, 'model' => $workflow->model, 'purpose' => $workflow->purpose,
            'failure' => $workflow->failure_code,
            'archived_at' => $workflow->archived_at?->toISOString(),
            'cancel_requested_at' => $workflow->cancel_requested_at?->toISOString(),
            'resumed_at' => $workflow->resumed_at?->toISOString(),
            'calculation_version' => $workflow->calculation_version,
            'workflow_version' => $workflow->workflow_version,
            'plan_version' => $workflow->plan_version,
            'execution_generation' => $workflow->execution_generation,
            'restarted_from_id' => $workflow->restarted_from_id,
            'started_at' => $workflow->created_at?->toISOString(),
            'finished_at' => $workflow->finished_at?->toISOString(),
            'started_at_ms' => $workflow->started_at_ms ?? $workflow->created_at?->getTimestampMs(),
            'finished_at_ms' => $workflow->finished_at_ms ?? $workflow->finished_at?->getTimestampMs(),
            'source' => $workflow->source_system,
            'input_import_id' => $workflow->input_import_id,
            'period' => $workflow->analysis_preset === null ? ($workflow->evidence['analysis_scope'] ?? null) : [
                'preset' => $workflow->analysis_preset,
                'label' => $workflow->analysis_label,
                'from' => $workflow->analysis_from,
                'to' => $workflow->analysis_to,
                'days' => $workflow->analysis_days,
            ],
            'url' => $office ? OfficeLinks::panel($business, 'runs', ['run' => $workflow->id]) : route('businesses.workflows.show', [$business, $workflow]),
            'details_url' => route('businesses.workflows.show', [$business, $workflow]),
        ];
    }

    /** @return array<string, mixed> */
    private function event(AiWorkflowEvent $event, ?string $provider = null): array
    {
        $atMs = $event->occurred_at_ms ?? $event->created_at->getTimestampMs();
        $stage = match ($event->role_code) {
            WorkflowRole::Data->value => 'data_preparation',
            WorkflowRole::Sales->value => 'sales_analysis',
            WorkflowRole::Marketing->value => 'marketing_analysis',
            WorkflowRole::Review->value => 'review_synthesis',
            WorkflowRole::Strategy->value => 'strategy_generation',
            default => match ($event->type) {
                'workflow_started' => 'queued',
                'report_sent' => 'review_synthesis',
                'report_created', 'workflow_completed' => 'publishing',
                default => $event->status,
            },
        };

        return [
            'workflow_id' => $event->ai_workflow_id,
            'sequence' => $event->sequence_no, 'type' => $event->type, 'status' => $event->status,
            'stage' => $stage,
            'description' => $this->eventDescription($event, $provider),
            'role' => $event->role_code === null ? null : WorkflowRole::from($event->role_code)->label(),
            'role_code' => $event->role_code, 'task_id' => $event->ai_task_id,
            'code' => $event->code,
            'at' => CarbonImmutable::createFromTimestampMsUTC($atMs)->format('Y-m-d\TH:i:s.v\Z'),
            'at_ms' => $atMs,
        ];
    }

    private function eventDescription(AiWorkflowEvent $event, ?string $provider): string
    {
        $providerName = match ($provider) {
            'openai' => 'OpenAI',
            'gemini' => 'Gemini',
            default => null,
        };

        return match ($event->type) {
            'workflow_started' => $providerName !== null
                ? "Queued live {$providerName} analysis run for committed sales data."
                : 'Queued deterministic mock analysis run for saved sales data.',
            'task_assigned' => match ($event->role_code) {
                WorkflowRole::Data->value => 'Queued CSV profiling, analytics, and forecast preparation.',
                WorkflowRole::Sales->value => 'Queued sales and financial evidence analysis.',
                WorkflowRole::Marketing->value => 'Queued marketing opportunity evaluation.',
                WorkflowRole::Review->value => 'Queued cross-agent evidence consistency review.',
                WorkflowRole::Strategy->value => 'Queued executive strategic plan synthesis.',
                default => 'Queued workflow stage.',
            },
            'task_started', 'analysis_started' => match ($event->role_code) {
                WorkflowRole::Data->value => 'Validating CSV metrics, coverage, and baseline forecast.',
                WorkflowRole::Sales->value => $providerName !== null
                    ? "Analyzing sales trends via {$providerName} (waiting for AI response)."
                    : 'Analyzing sales trends (mock provider).',
                WorkflowRole::Marketing->value => $providerName !== null
                    ? "Evaluating marketing options via {$providerName} (waiting for AI response)."
                    : 'Evaluating marketing options (mock provider).',
                WorkflowRole::Strategy->value => $providerName !== null
                    ? "Drafting strategic plan via {$providerName} (waiting for AI response)."
                    : 'Drafting strategic plan (mock provider).',
                default => 'Running workflow stage.',
            },
            'meeting_started' => $providerName !== null
                ? "Reviewing analyst findings via {$providerName} (waiting for AI response)."
                : 'Reviewing analyst findings in conference room (mock provider).',
            'task_completed' => 'Completed stage and persisted verified outputs.',
            'report_created' => $event->role_code === null
                ? 'Published verified strategic plan.'
                : 'Saved verified analyst findings.',
            'report_sent' => 'Submitted analyst reports for cross-agent review.',
            'revision_requested' => 'Requested evidence revision from analysts.',
            'task_failed' => $event->status === 'waiting'
                ? 'Stage attempt failed; scheduled automatic retry.'
                : 'Stage failed; workflow halted without substituting mock results.',
            'workflow_completed' => 'Analysis completed and strategic plan published.',
            'workflow_failed' => 'Analysis failed; review diagnostics before retrying.',
            'workflow_cancelled' => 'Analysis cancelled by business owner.',
            'cancellation_requested' => 'Cancellation requested; settling active work.',
            'task_cancelled' => 'Stage stopped after cancellation request.',
            'workflow_resumed' => 'Analysis resumed from saved verified progress.',
            'workflow_archived' => 'Analysis moved to archived runs.',
            'workflow_restored' => 'Analysis restored from archived runs.',
            default => $event->type,
        };
    }

    /** @return array{name: string, url: string, workflowsUrl: string} */
    private function business(Business $business): array
    {
        return [
            'name' => $business->name, 'url' => route('businesses.show', $business),
            'workflowsUrl' => route('businesses.workflows.index', $business),
        ];
    }
}
