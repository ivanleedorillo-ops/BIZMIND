<?php

namespace App\Http\Controllers;

use App\Models\AnalyticsResult;
use App\Models\Business;
use App\Services\Analytics\AnalysisScope;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SalesAnalyticsController extends Controller
{
    public function __construct(private SalesAnalytics $analytics, private AnalyticsSnapshots $snapshots, private AnalysisScope $scope) {}

    public function index(Request $request, Business $business): Response
    {
        return Inertia::render('businesses/analytics', $this->indexData($request, $business));
    }

    public function indexData(Request $request, Business $business, bool $office = false, ?string $defaultSource = null): array
    {
        Gate::authorize('view', $business);
        $sources = $this->analytics->sources($business);
        $filters = $request->validate([
            'from' => ['nullable', 'required_with:to', 'date_format:Y-m-d', 'after_or_equal:'.SalesWindow::FIRST_DATE],
            'to' => ['nullable', 'required_with:from', 'date_format:Y-m-d', 'after_or_equal:from'],
            'group' => ['nullable', 'string', Rule::in(SalesWindow::GROUPS)],
            'source' => ['nullable', 'string', Rule::in($sources)],
            'preset' => ['nullable', 'string', Rule::in(AnalysisScope::PRESETS)],
        ]);

        $group = $filters['group'] ?? null;
        $source = $request->has('source') ? ($filters['source'] ?? null) : $defaultSource;
        $minimum = $this->analytics->minimumSummaryGroup($business, $source);
        if ($minimum !== null && ($group === null || array_search($group, SalesWindow::GROUPS, true) < array_search($minimum, SalesWindow::GROUPS, true))) {
            $group = $minimum;
        }
        $preset = $filters['preset'] ?? null;
        $resolved = $preset === null ? null : $this->scope->resolve($business, $preset, $filters['from'] ?? null, $filters['to'] ?? null, $source);
        $window = isset($resolved['from'], $resolved['to'])
            ? $this->scope->window($business, $resolved['from'], $resolved['to'], $group ?? $resolved['group'] ?? 'day', $source, $preset)
            : (isset($filters['from'], $filters['to'])
            ? new SalesWindow($filters['from'], $filters['to'], $group ?? 'day', $source)
            : $this->snapshots->defaultWindow($business, $group, $source));

        return $this->data($business, $this->snapshots->load($business, $window, $sources), $sources, $office);
    }

    public function show(Business $business, AnalyticsResult $analyticsResult): Response
    {
        return Inertia::render('businesses/analytics', $this->showData($business, $analyticsResult));
    }

    public function showData(Business $business, AnalyticsResult $analyticsResult, bool $office = false): array
    {
        Gate::authorize('view', $business);

        return $this->data($business, $analyticsResult, $this->analytics->sources($business), $office);
    }

    /** @param list<string> $sources */
    private function data(Business $business, AnalyticsResult $snapshot, array $sources, bool $office): array
    {
        $salesFilters = [
            'from' => $snapshot->date_from, 'to' => $snapshot->date_to,
            'source' => $snapshot->source_system, 'revision' => $snapshot->data_revision,
        ];

        return [
            'embedded' => $office,
            'business' => ['name' => $business->name, 'url' => route('businesses.show', $business)],
            'snapshot' => [
                'id' => $snapshot->id, 'revision' => $snapshot->data_revision, 'latest_revision' => $business->data_revision,
                'currency' => $snapshot->currency_code, 'timezone' => $snapshot->business_timezone,
                'from' => $snapshot->date_from, 'to' => $snapshot->date_to,
                'group' => $snapshot->granularity, 'source' => $snapshot->source_system,
                'calculation_version' => $snapshot->calculation_version,
                'data' => $snapshot->metrics_and_provenance,
            ],
            'availableRange' => $this->analytics->availableDateRange($business, $snapshot->source_system),
            'minimumGroup' => $this->analytics->minimumSummaryGroup($business, $snapshot->source_system),
            'canConfirmCoverage' => Gate::allows('update', $business),
            'latestCalculation' => SalesAnalytics::VERSION,
            'availableSources' => $sources,
            'analyticsUrl' => $office ? route('businesses.headquarters', $business) : route('businesses.analytics.index', $business),
            'snapshotUrl' => $office ? OfficeLinks::panel($business, 'analytics', ['snapshot' => $snapshot->id]) : route('businesses.analytics.show', [$business, $snapshot]),
            'importsUrl' => $office ? OfficeLinks::panel($business, 'data') : route('businesses.imports.index', $business),
            'salesUrl' => $office ? OfficeLinks::panel($business, 'sales', $salesFilters)
                : route('businesses.sales.index', ['business' => $business, ...$salesFilters]),
        ];
    }
}
