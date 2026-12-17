<?php

namespace App\Http\Controllers;

use App\Enums\ForecastStatus;
use App\Models\Business;
use App\Models\Forecast;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\Forecasting\ForecastReviewCalendar;
use App\Services\Forecasting\RevenueForecasts;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class ForecastController extends Controller
{
    public function __construct(private SalesAnalytics $analytics, private RevenueForecasts $forecasts, private ForecastReviewCalendar $calendar) {}

    public function index(Request $request, Business $business): Response
    {
        return Inertia::render('businesses/forecasts', $this->indexData($request, $business));
    }

    public function indexData(Request $request, Business $business, bool $office = false, ?string $defaultSource = null): array
    {
        Gate::authorize('view', $business);
        $sources = $this->analytics->sources($business);
        $latestCutoff = $this->forecasts->latestClosedWeek($business);
        $filters = $request->validate([
            'through' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:'.SalesWindow::FIRST_DATE, 'before_or_equal:'.$latestCutoff],
            'source' => ['nullable', 'string', Rule::in($sources)],
            'basis' => ['nullable', Rule::in(['auto', 'confirmed', 'recorded'])],
        ]);

        $source = $request->has('source') ? ($filters['source'] ?? null) : $defaultSource;
        $suggested = $this->forecasts->suggestedCutoffs($business, $sources);
        $basis = $filters['basis'] ?? 'auto';
        $through = $filters['through'] ?? ($basis === 'recorded' ? $latestCutoff : ($suggested[$source ?? ''] ?? $latestCutoff));
        if (! CarbonImmutable::parse($through, 'UTC')->isSunday()) {
            throw ValidationException::withMessages(['through' => 'Choose a Sunday at the end of a completed week.']);
        }
        $recordedSource = $source ?? (count($sources) === 1 ? $sources[0] : null);
        $undatedOnly = $this->analytics->isUndatedProductSummaryOnly($business, $source);
        $monthlyOnly = $this->analytics->isMonthlySummaryOnly($business, $source);
        if ($undatedOnly) {
            $forecast = $this->forecasts->loadUnavailable($business, $source, $sources);
        } elseif ($monthlyOnly) {
            $forecast = $this->forecasts->loadMonthlySummary($business, $source, $sources);
        } elseif (in_array($this->analytics->minimumSummaryGroup($business, $source), ['month', 'quarter', 'year'], true)) {
            $forecast = $this->forecasts->loadUnavailable($business, $source, $sources, undated: false);
        } elseif ($basis === 'recorded') {
            if ($recordedSource === null) {
                throw ValidationException::withMessages(['source' => 'Choose one sales source for a recorded-sales estimate.']);
            }
            $forecast = $this->forecasts->loadRecorded($business, $through, $recordedSource, $sources);
        } else {
            $forecast = $basis === 'auto'
                ? $this->forecasts->loadLatestConfirmed($business, $through, $source, $sources)
                : $this->forecasts->load($business, $through, $source, $sources);
            if ($basis === 'auto' && $recordedSource !== null && $forecast->status === ForecastStatus::InsufficientHistory) {
                $recorded = $this->forecasts->loadRecorded($business, $filters['through'] ?? $latestCutoff, $recordedSource, $sources);
                if ($recorded->status === ForecastStatus::Ready) {
                    $forecast = $recorded;
                }
            }
        }

        return $this->data($business, $forecast, $sources, $suggested, $office, $basis);
    }

    public function show(Business $business, Forecast $forecast): Response
    {
        return Inertia::render('businesses/forecasts', $this->showData($business, $forecast));
    }

    public function showData(Business $business, Forecast $forecast, bool $office = false): array
    {
        Gate::authorize('view', $business);

        $sources = $this->analytics->sources($business);

        return $this->data($business, $forecast, $sources, $this->forecasts->suggestedCutoffs($business, $sources), $office);
    }

    /** @param list<string> $sources */
    private function data(Business $business, Forecast $forecast, array $sources, array $suggested, bool $office, ?string $basis = null): array
    {
        $snapshot = $forecast->analyticsResult()->firstOrFail();
        $forecast->setRelation('analyticsResult', $snapshot);
        $coverage = null;
        if ($forecast->status === ForecastStatus::InsufficientHistory && ($snapshot->source_system !== null || count($sources) === 1)) {
            $source = $snapshot->source_system;
            $revision = $snapshot->data_revision;
            $range = $this->analytics->availableDateRange($business, $source, $revision);
            $confirmed = $this->analytics->committedImports($business, $source, $revision)
                ->whereNotNull('coverage_start')->whereNotNull('coverage_end')->max('coverage_end');
            $coverage = [
                'firstSale' => $range['min'],
                'lastSale' => $range['max'],
                'confirmedThrough' => $confirmed,
                'suggestedSunday' => $source !== null ? ($suggested[$source] ?? null) : ($suggested[''] ?? null),
            ];
        }

        $monthlyConfirmed = RevenueForecasts::isMonthly($forecast->forecast_spec_key)
            && (bool) ($forecast->forecast_and_evaluation['confirmed_complete'] ?? false);
        $recorded = $forecast->forecast_spec_key === RevenueForecasts::RECORDED_SPEC
            || (RevenueForecasts::isMonthly($forecast->forecast_spec_key) && ! $monthlyConfirmed);
        $filters = ['source' => $snapshot->source_system, 'basis' => 'recorded'];
        $recordedUrl = $snapshot->source_system !== null || count($sources) === 1
            ? ($office ? OfficeLinks::panel($business, 'forecast', $filters)
                : route('businesses.forecasts.index', ['business' => $business, ...$filters]))
            : null;

        return [
            'basis' => $basis ?? ($recorded ? 'recorded' : 'confirmed'),
            'recordedUrl' => $recordedUrl,
            'coverage' => $coverage,
            'embedded' => $office,
            'business' => ['name' => $business->name, 'url' => route('businesses.show', $business)],
            'forecast' => [
                'id' => $forecast->id, 'status' => $forecast->status->value,
                'revision' => $snapshot->data_revision, 'latest_revision' => $business->data_revision,
                'currency' => $snapshot->currency_code, 'timezone' => $snapshot->business_timezone,
                'cutoff' => $forecast->cutoff_date, 'horizon' => $forecast->horizon_weeks,
                'source' => $snapshot->source_system,
                'simulatedData' => (bool) ($snapshot->metrics_and_provenance['coverage']['simulated_data'] ?? false),
                'basis' => $recorded ? 'recorded' : 'confirmed',
                'data' => $forecast->forecast_and_evaluation,
                'review' => $this->calendar->describe($business, $forecast),
            ],
            'availableSources' => $sources,
            'latestCutoff' => $this->forecasts->latestClosedWeek($business),
            'suggestedCutoffs' => (object) $suggested,
            'forecastsUrl' => $office ? route('businesses.headquarters', $business) : route('businesses.forecasts.index', $business),
            'savedForecastUrl' => $office ? OfficeLinks::panel($business, 'forecast', ['forecast' => $forecast->id]) : route('businesses.forecasts.show', [$business, $forecast]),
            'analyticsUrl' => $office ? OfficeLinks::panel($business, 'analytics', ['snapshot' => $snapshot->id]) : route('businesses.analytics.show', [$business, $snapshot]),
            'importsUrl' => $office ? OfficeLinks::panel($business, 'data') : route('businesses.imports.index', $business),
        ];
    }
}
