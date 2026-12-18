<?php

namespace App\Services\Analytics;

use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\DataImport;
use App\Models\Sale;
use App\Models\SalesSummary;
use App\Services\DataImport\CustomerFields;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * @phpstan-type RankingGroup array{id: int, name: string, sku: string|null, totals: SalesTotals}
 * @phpstan-type TrendBucket array{from: string, to: string, days: int, confirmed: int, recorded: int, totals: SalesTotals}
 */
final class SalesAnalytics
{
    public const VERSION = 11;

    public function __construct(
        private SalesCoverage $coverage,
        private DataCoverageIntelligence $intelligence,
        private GrowthComparison $growthComparison,
    ) {}

    /** @return Builder<DataImport> */
    public function committedImports(Business $business, ?string $source = null, ?int $revision = null): Builder
    {
        $revision ??= $business->data_revision;

        return $business->imports()->getQuery()
            ->where('status', ImportStatus::Committed->value)
            ->where('committed_revision', '<=', $revision)
            ->where(fn (Builder $imports) => $imports->whereNull('superseded_revision')->orWhere('superseded_revision', '>', $revision))
            ->when($source !== null, fn (Builder $imports) => $imports->where('source_system', $source));
    }

    /** @return Builder<Sale> */
    public function committedSales(Business $business, ?string $source = null, ?int $revision = null): Builder
    {
        return $business->sales()->getQuery()->whereIn('data_import_id', $this->committedImports($business, $source, $revision)->select('id'));
    }

    /** @return Builder<SalesSummary> */
    public function committedSummaries(Business $business, ?string $source = null, ?int $revision = null): Builder
    {
        return $business->salesSummaries()->getQuery()->whereIn('data_import_id', $this->committedImports($business, $source, $revision)->select('id'));
    }

    public function hasCommittedData(Business $business, ?string $source = null, ?int $revision = null): bool
    {
        return $this->committedSales($business, $source, $revision)->exists()
            || $this->committedSummaries($business, $source, $revision)->exists();
    }

    public function hasUndatedSummaries(Business $business, ?string $source = null, ?int $revision = null): bool
    {
        return $this->committedSummaries($business, $source, $revision)
            ->whereNull('period_start')
            ->exists();
    }

    public function isUndatedProductSummaryOnly(Business $business, ?string $source = null, ?int $revision = null): bool
    {
        if ($this->committedSales($business, $source, $revision)->exists()) {
            return false;
        }
        $hasDatedSummary = $this->committedSummaries($business, $source, $revision)
            ->whereNotNull('period_start')
            ->exists();
        if ($hasDatedSummary) {
            return false;
        }

        return $this->hasUndatedSummaries($business, $source, $revision);
    }

    public function isMonthlySummaryOnly(Business $business, ?string $source = null, ?int $revision = null): bool
    {
        if ($this->committedSales($business, $source, $revision)->exists()) {
            return false;
        }
        $granularities = $this->committedSummaries($business, $source, $revision)
            ->select('granularity')->distinct()->pluck('granularity')->all();

        return $granularities === ['monthly'];
    }

    public function minimumSummaryGroup(Business $business, ?string $source): ?string
    {
        $grains = $this->committedSummaries($business, $source)->whereNotNull('period_start')->distinct()->pluck('granularity')->all();
        foreach (['annual' => 'year', 'quarterly' => 'quarter', 'monthly' => 'month', 'weekly' => 'week'] as $grain => $group) {
            if (in_array($grain, $grains, true)) {
                return $group;
            }
        }

        return null;
    }

    /** @return array{min: string|null, max: string|null} */
    public function availableDateRange(Business $business, ?string $source = null, ?int $revision = null): array
    {
        $sales = $this->committedSales($business, $source, $revision)
            ->selectRaw('MIN(business_date) AS min_date, MAX(business_date) AS max_date')->first();
        $summaries = $this->committedSummaries($business, $source, $revision)
            ->selectRaw('MIN(period_start) AS min_date, MAX(period_end) AS max_date')->first();
        $imports = $this->committedImports($business, $source, $revision)
            ->selectRaw('MIN(coverage_start) AS min_cov, MAX(coverage_end) AS max_cov, MIN(recorded_start) AS min_rec, MAX(recorded_end) AS max_rec')->first();

        $mins = array_filter([
            $sales?->min_date, $summaries?->min_date, $imports?->min_cov, $imports?->min_rec,
        ], static fn ($v) => is_string($v) && $v !== '');
        $maxs = array_filter([
            $sales?->max_date, $summaries?->max_date, $imports?->max_cov, $imports?->max_rec,
        ], static fn ($v) => is_string($v) && $v !== '');

        return [
            'min' => $mins !== [] ? min($mins) : null,
            'max' => $maxs !== [] ? max($maxs) : null,
        ];
    }

    public function latestRecordedDate(Business $business, ?string $source = null): ?string
    {
        $sale = $this->committedSales($business, $source)->max('business_date');
        $summary = $this->committedSummaries($business, $source)->max('period_end');

        return max($sale, $summary);
    }

    /** @return list<string> */
    public function sources(Business $business): array
    {
        return array_values($this->committedImports($business)->whereNotNull('source_system')
            ->select('source_system')->distinct()->orderBy('source_system')->pluck('source_system')
            ->map(static fn ($source) => (string) $source)->all());
    }

    /**
     * @param  list<string>  $sources
     * @return array<string, mixed>
     */
    public function build(Business $business, SalesWindow $window, array $sources): array
    {
        $scale = in_array($business->currency_code, ['JPY', 'VND'], true) ? 0 : 2;
        $previousDate = SalesWindow::date($window->previousFirstDay)->toDateString();
        $previousEnd = SalesWindow::date($window->previousLastDay)->toDateString();
        $queryStart = max($previousDate, SalesWindow::FIRST_DATE);
        $sales = $this->committedSales($business, $window->source)->whereBetween('business_date', [$queryStart, $window->to]);

        $allImports = $this->committedImports($business, $window->source)->get([
            'id', 'original_name', 'source_system', 'file_hash', 'committed_revision',
            'coverage_start', 'coverage_end', 'recorded_start', 'recorded_end', 'recorded_periods',
            'dataset_type', 'completeness_status', 'reporting_frequency', 'confirmed_zero_dates', 'ingestion_metadata', 'column_mapping', 'headers',
        ]);
        $coverageImports = $allImports->filter(static fn (DataImport $import): bool => (
            $import->coverage_start !== null
            && $import->coverage_end !== null
            && $import->coverage_start <= $window->to
            && $import->coverage_end >= $queryStart
        ) || ! empty($import->confirmed_zero_dates));

        $confirmed = $this->coverage->confirmedDays($window, count($sources), $coverageImports);
        $sourceIds = array_fill_keys($coverageImports->modelKeys(), true);
        $daily = [];
        $detailedDates = [];
        $recordedDates = [];
        $conflictingDates = [];

        $saleCounts = (clone $sales)->toBase()->selectRaw(
            'business_date, data_import_id, source_system, COUNT(*) AS document_count, SUM(CASE WHEN document_kind = ? THEN 1 ELSE 0 END) AS credit_count',
            [Sale::CREDIT_NOTE],
        )
            ->groupBy('business_date', 'data_import_id', 'source_system')->cursor();
        foreach ($saleCounts as $saleCount) {
            $date = (string) $saleCount->business_date;
            $day = $daily[$date] ??= new SalesTotals;
            $day->transactions += (int) $saleCount->document_count - (int) $saleCount->credit_count;
            $day->creditNotes += (int) $saleCount->credit_count;
            $sourceIds[(int) $saleCount->data_import_id] = true;
            $detailedDates[$date][(string) $saleCount->source_system] = true;
            $recordedDates[$date] = true;
        }

        $products = $categories = $customerImports = [];
        $documentDimensions = ['channel' => [], 'region' => []];
        $customerIntelligence = new CustomerIntelligence($scale);
        $lines = DB::table('transaction_items as item')
            ->joinSub((clone $sales)->select(['id', 'data_import_id', 'business_date', 'document_kind', 'sales_channel', 'region', 'customer_key', 'customer_segment', 'customer_revision'])->toBase(), 'selected_sale', 'selected_sale.id', '=', 'item.transaction_id')
            ->join('products as product', function ($join) {
                $join->on('product.id', '=', 'item.product_id')->on('product.business_id', '=', 'item.business_id');
            })
            ->leftJoin('categories as category', function ($join) {
                $join->on('category.id', '=', 'product.category_id')->on('category.business_id', '=', 'product.business_id');
            })
            ->where('item.business_id', $business->id)
            ->select([
                'item.id as item_id', 'item.transaction_id', 'selected_sale.business_date', 'item.quantity', 'item.unit_price', 'item.line_discount', 'item.unit_cost',
                'item.reported_gross', 'item.reported_cogs', 'item.shipping', 'selected_sale.document_kind', 'selected_sale.sales_channel', 'selected_sale.region',
                'selected_sale.data_import_id', 'selected_sale.customer_key', 'selected_sale.customer_segment', 'selected_sale.customer_revision',
                'product.id as product_id', 'product.sku', 'product.name as product_name', 'category.id as category_id', 'category.name as category_name',
            ])->lazyById(500, 'item.id', 'item_id');

        foreach ($lines as $line) {
            $date = (string) $line->business_date;
            $quantity = $this->decimal($line->quantity, 3);
            $amounts = TransactionAmounts::calculate($line, $scale);
            ['net' => $revenue, 'cost' => $cost] = $amounts;
            $shipping = $line->shipping === null ? null : $this->decimal($line->shipping, 4);
            $credit = $line->document_kind === Sale::CREDIT_NOTE;
            ($daily[$date] ??= new SalesTotals)->record($revenue, $cost, $quantity, $credit, $shipping);
            $recordedDates[$date] = true;

            if ($date < $window->from) {
                continue;
            }
            if ($line->customer_revision !== null && $line->customer_revision > $business->data_revision) {
                $line->customer_key = $line->customer_segment = null;
            }
            if ($line->customer_key !== null) {
                $customerImports[(int) $line->data_import_id] = true;
            }
            $customerIntelligence->record($line, $amounts);
            foreach (['channel' => $line->sales_channel, 'region' => $line->region] as $dimension => $label) {
                if ($label !== null) {
                    ($documentDimensions[$dimension][$label] ??= new SalesTotals)->record($revenue, $cost, $quantity, $credit, $shipping);
                }
            }

            $productId = (int) $line->product_id;
            $categoryId = (int) ($line->category_id ?? 0);
            $products[$productId] ??= ['id' => $productId, 'sku' => (string) $line->sku, 'name' => (string) $line->product_name, 'totals' => new SalesTotals];
            $categories[$categoryId] ??= ['id' => $categoryId, 'sku' => null, 'name' => (string) ($line->category_name ?? 'Uncategorized'), 'totals' => new SalesTotals];
            $products[$productId]['totals']->record($revenue, $cost, $quantity);
            $categories[$categoryId]['totals']->record($revenue, $cost, $quantity);
        }

        // Handle undated Product Sales Summaries (Type E without reporting dates):
        // Never invent dates, never include undated rows in dated windows of mixed businesses,
        // and compute complete product revenue, units, COGS, gross profit, and margin rankings!
        $undatedOnly = $this->isUndatedProductSummaryOnly($business, $window->source);
        if ($undatedOnly) {
            return $this->buildUndatedProductSummary($business, $window, $sources, $allImports, $scale);
        }

        // Unified ingestion layer: incorporate DATED aggregated sales_summaries (Types C, D, E, F)
        // without double-counting dates that already have detailed transactions and without fabricating transactions.
        $summaryProducts = [];
        $summaryCategories = [];
        $partialSummary = false;
        $partialMonths = [];
        $summaryPerformance = new SummaryPerformance;
        $hasAggregatedPeriods = false;
        $summaries = $this->committedSummaries($business, $window->source)
            ->whereNotNull('period_start')
            ->whereNotNull('period_end')
            ->where('period_end', '>=', $queryStart)
            ->where('period_start', '<=', $window->to)
            ->orderBy('id')
            ->cursor();

        $declaredSources = $this->declaredSources($allImports);
        foreach ($summaries as $summary) {
            $pStart = (string) $summary->period_start;
            $pEnd = (string) $summary->period_end;
            $clampedStart = max($queryStart, $pStart);
            $clampedEnd = min($window->to, $pEnd);
            if ($clampedStart > $clampedEnd) {
                continue;
            }
            $fitsCurrent = $pStart >= $window->from && $pEnd <= $window->to;
            $fitsPrior = $pStart >= $previousDate && $pEnd <= $previousEnd;
            if (! $fitsCurrent && ! $fitsPrior) {
                // An aggregate cannot establish the value or zero-sales status of a slice.
                $partialSummary = true;
                for ($day = SalesWindow::dayNumber($clampedStart); $day <= SalesWindow::dayNumber($clampedEnd); $day++) {
                    unset($confirmed[$day]);
                }

                continue;
            }

            $overlapsDetailed = false;
            $startNum = SalesWindow::dayNumber($clampedStart);
            $endNum = SalesWindow::dayNumber($clampedEnd);
            for ($d = $startNum; $d <= $endNum; $d++) {
                $iso = SalesWindow::date($d)->toDateString();
                if ($this->hasSummaryOverlap((string) $summary->source_system, $detailedDates[$iso] ?? [], $declaredSources)) {
                    $conflictingDates[$iso] = true;
                    $overlapsDetailed = true;
                }
            }

            $sourceIds[(int) $summary->data_import_id] = true;
            if ($overlapsDetailed) {
                continue;
            }
            $hasAggregatedPeriods = $hasAggregatedPeriods || $pStart !== $pEnd;
            if ($fitsCurrent) {
                $summaryPerformance->record($summary);
            }

            for ($d = $startNum; $d <= $endNum; $d++) {
                if ($summary->reporting_period_status === 'partial') {
                    $partialMonths[substr($pStart, 0, 7)] = true;
                    unset($confirmed[$d]);
                } else {
                    $recordedDates[SalesWindow::date($d)->toDateString()] = true;
                }
            }

            // Anchor summary totals once without artificially splitting monthly sums into fake daily figures.
            if ($pStart >= $window->from && $pStart <= $window->to) {
                $anchorDate = $pStart;
            } elseif ($pEnd >= $window->from && $pEnd <= $window->to) {
                $anchorDate = $pEnd;
            } elseif ($pEnd < $window->from && $pEnd >= $queryStart) {
                $anchorDate = $pEnd;
            } else {
                $anchorDate = $clampedStart;
            }

            $revenue = $this->decimal($summary->net_revenue, 4)->toScale($scale, RoundingMode::HalfUp);
            $cost = $summary->total_cost === null ? null : $this->decimal($summary->total_cost, 4)->toScale($scale, RoundingMode::HalfUp);
            $quantity = $summary->units_sold === null ? null : $this->decimal($summary->units_sold, 3);
            ($daily[$anchorDate] ??= new SalesTotals)->recordSummary($revenue, $cost, $quantity);

            if ($anchorDate >= $window->from && $anchorDate <= $window->to) {
                if (is_string($summary->product_label) && trim($summary->product_label) !== '') {
                    $label = trim($summary->product_label);
                    $key = mb_strtolower($label);
                    $summaryProducts[$key] ??= ['name' => $label, 'totals' => new SalesTotals];
                    $summaryProducts[$key]['totals']->recordSummary($revenue, $cost, $quantity);
                }
                if (is_string($summary->category_label) && trim($summary->category_label) !== '') {
                    $catLabel = trim($summary->category_label);
                    $catKey = mb_strtolower($catLabel);
                    $summaryCategories[$catKey] ??= ['name' => $catLabel, 'totals' => new SalesTotals];
                    $summaryCategories[$catKey]['totals']->recordSummary($revenue, $cost, $quantity);
                }
            }
        }

        if ($summaryProducts !== []) {
            ksort($summaryProducts);
            $syntheticId = -1;
            foreach ($summaryProducts as $entry) {
                $products[$syntheticId] = ['id' => $syntheticId, 'sku' => null, 'name' => $entry['name'], 'totals' => $entry['totals']];
                $syntheticId--;
            }
        }
        if ($summaryCategories !== []) {
            ksort($summaryCategories);
            $syntheticCatId = -1;
            foreach ($summaryCategories as $entry) {
                $categories[$syntheticCatId] = ['id' => $syntheticCatId, 'sku' => null, 'name' => $entry['name'], 'totals' => $entry['totals']];
                $syntheticCatId--;
            }
        }

        $current = new SalesTotals;
        $previous = new SalesTotals;
        $groups = $weekdays = [];
        $currentCovered = $previousCovered = 0;
        $currentRecorded = $previousRecorded = 0;
        $currentEligible = $previousEligible = 0;

        for ($number = $window->previousFirstDay; $number <= $window->lastDay; $number++) {
            $date = SalesWindow::date($number);
            $iso = $date->toDateString();
            $day = $daily[$iso] ?? null;
            $covered = isset($confirmed[$number]);
            $recorded = isset($recordedDates[$iso]) || ($day !== null && $day->hasActivity());

            if ($number < $window->firstDay) {
                if ($number > $window->previousLastDay) {
                    continue;
                }
                $previousEligible += (int) ($recorded || $covered);
                $previousCovered += (int) $covered;
                $previousRecorded += (int) $recorded;
                if ($day !== null) {
                    $previous->add($day);
                }

                continue;
            }

            $key = $window->bucket($date);
            $groups[$key] ??= ['from' => $iso, 'to' => $iso, 'days' => 0, 'confirmed' => 0, 'recorded' => 0, 'totals' => new SalesTotals];
            $groups[$key]['to'] = $iso;
            $groups[$key]['days']++;
            $groups[$key]['confirmed'] += (int) $covered;
            $groups[$key]['recorded'] += (int) $recorded;
            $currentRecorded += (int) $recorded;
            $currentEligible += (int) ($recorded || $covered);
            if ($day !== null) {
                $current->add($day);
                $groups[$key]['totals']->add($day);
            }

            if ($covered) {
                $currentCovered++;
                $weekday = $date->dayOfWeekIso;
                $weekdays[$weekday] ??= ['total' => BigDecimal::zero(), 'count' => 0];
                $weekdays[$weekday]['count']++;
                if ($day !== null) {
                    $weekdays[$weekday]['total'] = $weekdays[$weekday]['total']->plus($day->revenue());
                }
            }
        }

        $currentComplete = $currentCovered === $window->days;
        $previousComplete = $previousCovered === $window->previousDays;
        $comparison = $this->growthComparison->evaluate(
            $current->revenue(),
            $previous->revenue(),
            $window->days,
            $window->previousDays,
            $currentEligible,
            $previousEligible,
            $currentComplete,
            $previousComplete,
            $window->comparisonBasis === 'prior_year_to_date',
        );
        if ($partialMonths !== []) {
            $comparison = ['status' => 'incomparable', 'growth_pct' => null, 'reason' => 'comparability', 'note' => 'Growth is withheld because a comparison period includes an incomplete monthly summary.'];
        }
        $provisional = $comparison['status'] === 'provisional';
        $growthCoverage = [
            'current_recorded_days' => $currentRecorded,
            'previous_recorded_days' => $previousRecorded,
            'window_days' => $window->days,
            'previous_window_days' => $window->previousDays,
            'current_covered_days' => $currentEligible,
            'previous_covered_days' => $previousEligible,
            'current_recorded_pct' => $window->days > 0 ? round(($currentRecorded / $window->days) * 100, 1) : 0.0,
            'previous_recorded_pct' => $window->previousDays > 0 ? round(($previousRecorded / $window->previousDays) * 100, 1) : 0.0,
            'equal_calendar_length' => $window->days === $window->previousDays,
            'calendar_day_difference' => $window->days - $window->previousDays,
            'comparable' => ! in_array($comparison['status'], ['incomparable', 'insufficient', 'unavailable'], true),
        ];

        $coverageIntelligence = $this->intelligence->assessWindow(
            $business,
            $window,
            $daily,
            $confirmed,
            $conflictingDates,
            $allImports,
            $recordedDates,
        );
        if ($partialSummary) {
            $coverageIntelligence['warnings'][] = 'Some aggregate rows cross a comparison boundary. Choose complete reporting periods to include those totals.';
        }
        if ($partialMonths !== []) {
            $coverageIntelligence['warnings'][] = 'Incomplete monthly summaries contribute their reported amounts. Those months are not treated as confirmed full months.';
        }

        $previousMetrics = $previous->metrics($scale, $previousComplete);

        $provenance = [];
        foreach ($allImports as $import) {
            if (! isset($sourceIds[$import->id])) {
                continue;
            }
            $provenance[$import->id] = [
                'id' => $import->id,
                'name' => $import->original_name,
                'source' => $import->source_system,
                'file_hash' => $import->file_hash,
                'simulated' => $import->isSimulated(),
                'customer_state' => isset($customerImports[$import->id]) ? 'available' : $this->customerState($import),
                'invoice_export_without_line_ids' => isset($import->column_mapping['document_status'], $import->column_mapping['sale_id'])
                    && ! isset($import->column_mapping['line_id']),
                'revision' => $import->committed_revision,
                'coverage_start' => $import->coverage_start,
                'coverage_end' => $import->coverage_end,
                'recorded_start' => $import->recorded_start,
                'recorded_end' => $import->recorded_end,
                'dataset_type' => $import->dataset_type,
                'completeness_status' => $import->completeness_status,
                'reporting_frequency' => $import->reporting_frequency,
            ];
        }
        ksort($provenance, SORT_NUMERIC);
        $coverageIntelligence['simulated_data'] = in_array(true, array_column($provenance, 'simulated'), true);
        $coverageIntelligence['invoice_export_without_line_ids'] = in_array(true, array_column($provenance, 'invoice_export_without_line_ids'), true);
        $summaryMetrics = $summaryPerformance->result($scale);

        return [
            'summary' => $current->metrics($scale, $currentComplete),
            'current_coverage' => $currentCovered,
            'coverage' => $coverageIntelligence,
            'previous' => [
                'from' => $previousDate,
                'to' => $previousEnd,
                'days' => $window->previousDays,
                'basis' => $window->comparisonBasis,
                'confirmed_days' => $previousCovered,
                'recorded_days' => $previousRecorded,
                'revenue' => $previousMetrics['revenue'],
                'quantity' => $previousMetrics['quantity'],
                'gross_profit' => $previousMetrics['gross_profit'],
                'gross_margin' => $previousMetrics['gross_margin'],
            ],
            'days' => $window->days,
            'growth' => $provisional ? null : $comparison['growth_pct'],
            'growth_reason' => $comparison['reason'],
            'provisional_growth' => $provisional ? $comparison['growth_pct'] : null,
            'growth_status' => $comparison['status'],
            'growth_detail' => $comparison['note'],
            'growth_coverage' => $growthCoverage,
            'trend' => $this->trend($groups, $scale),
            'partial_summary_months' => array_keys($partialMonths),
            'products' => $this->rank($products, $scale),
            'categories' => $this->rank($categories, $scale),
            'weekday_profile' => $this->weekdayProfile($hasAggregatedPeriods ? [] : $weekdays, $scale),
            'summary_performance' => $summaryMetrics,
            'transaction_dimensions' => array_map(static function (array $groups) use ($scale) {
                ksort($groups, SORT_NATURAL | SORT_FLAG_CASE);
                $rows = [];
                foreach ($groups as $label => $totals) {
                    $rows[] = ['name' => (string) $label, ...$totals->metrics($scale, false)];
                }

                return $rows;
            }, $documentDimensions),
            'customer_intelligence' => $customerIntelligence->describe($window->from, $window->to, $confirmed, $provenance, $summaryMetrics !== null, now($business->timezone)->toDateString()),
            'aggregate_periods_present' => $hasAggregatedPeriods,
            'sources' => array_values($provenance),
            'selected_sources' => $sources,
            'undated_summary' => false,
            'has_undated_summaries' => $this->hasUndatedSummaries($business, $window->source),
        ];
    }

    private function customerState(DataImport $import): string
    {
        if (isset($import->column_mapping['customer_id'])) {
            return 'mapped_without_observations';
        }
        $headers = $import->headers ?? [];
        $customerHeaders = array_count_values(array_filter(array_map(CustomerFields::column(...), $headers)));
        if (($customerHeaders['customer_id'] ?? 0) > 1) {
            return 'present_unmapped';
        }
        if (isset($customerHeaders['customer_id'])) {
            return array_key_exists('customer_id', $import->column_mapping ?? []) ? 'present_excluded' : 'present_unprocessed';
        }
        foreach ($headers as $header) {
            if (CustomerFields::personalColumn($header) && CustomerFields::column($header) === null) {
                return 'present_unsupported';
            }
        }

        return 'absent';
    }

    /**
     * Build complete dataset-wide product performance & financial analytics for undated Product Sales Summaries
     * without fabricating dates, trends, growth, or transactions.
     *
     * @param  list<string>  $sources
     * @param  iterable<DataImport>  $allImports
     * @param  non-negative-int  $scale
     * @return array<string, mixed>
     */
    private function buildUndatedProductSummary(
        Business $business,
        SalesWindow $window,
        array $sources,
        iterable $allImports,
        int $scale,
    ): array {
        $current = new SalesTotals;
        $summaryProducts = [];
        $summaryCategories = [];
        $sourceIds = [];

        $summaries = $this->committedSummaries($business, $window->source)
            ->whereNull('period_start')
            ->orderBy('id')
            ->cursor();

        foreach ($summaries as $summary) {
            $sourceIds[(int) $summary->data_import_id] = true;
            $revenue = $this->decimal($summary->net_revenue, 4)->toScale($scale, RoundingMode::HalfUp);
            $cost = $summary->total_cost === null ? null : $this->decimal($summary->total_cost, 4)->toScale($scale, RoundingMode::HalfUp);
            $quantity = $summary->units_sold === null ? null : $this->decimal($summary->units_sold, 3);

            $current->recordSummary($revenue, $cost, $quantity);

            if (is_string($summary->product_label) && trim($summary->product_label) !== '') {
                $label = trim($summary->product_label);
                $key = mb_strtolower($label);
                $summaryProducts[$key] ??= ['name' => $label, 'totals' => new SalesTotals];
                $summaryProducts[$key]['totals']->recordSummary($revenue, $cost, $quantity);
            }
            if (is_string($summary->category_label) && trim($summary->category_label) !== '') {
                $catLabel = trim($summary->category_label);
                $catKey = mb_strtolower($catLabel);
                $summaryCategories[$catKey] ??= ['name' => $catLabel, 'totals' => new SalesTotals];
                $summaryCategories[$catKey]['totals']->recordSummary($revenue, $cost, $quantity);
            }
        }

        $products = [];
        ksort($summaryProducts);
        $syntheticId = -1;
        foreach ($summaryProducts as $entry) {
            $products[$syntheticId] = ['id' => $syntheticId, 'sku' => null, 'name' => $entry['name'], 'totals' => $entry['totals']];
            $syntheticId--;
        }

        $categories = [];
        ksort($summaryCategories);
        $syntheticCatId = -1;
        foreach ($summaryCategories as $entry) {
            $categories[$syntheticCatId] = ['id' => $syntheticCatId, 'sku' => null, 'name' => $entry['name'], 'totals' => $entry['totals']];
            $syntheticCatId--;
        }

        $coverageIntelligence = $this->intelligence->assessWindow(
            $business,
            $window,
            [],
            [],
            [],
            $allImports,
            [],
            isUndatedOnly: true,
        );

        $provenance = [];
        foreach ($allImports as $import) {
            if (! isset($sourceIds[$import->id])) {
                continue;
            }
            $provenance[$import->id] = [
                'id' => $import->id,
                'name' => $import->original_name,
                'source' => $import->source_system,
                'file_hash' => $import->file_hash,
                'simulated' => $import->isSimulated(),
                'revision' => $import->committed_revision,
                'coverage_start' => null,
                'coverage_end' => null,
                'recorded_start' => null,
                'recorded_end' => null,
                'dataset_type' => $import->dataset_type,
                'completeness_status' => $import->completeness_status,
                'reporting_frequency' => 'undated',
            ];
        }
        ksort($provenance, SORT_NUMERIC);
        $coverageIntelligence['simulated_data'] = in_array(true, array_column($provenance, 'simulated'), true);

        return [
            'summary' => $current->metrics($scale, false),
            'current_coverage' => 0,
            'coverage' => $coverageIntelligence,
            'previous' => [
                'from' => null,
                'to' => null,
                'confirmed_days' => 0,
                'recorded_days' => 0,
                'revenue' => null,
            ],
            'days' => 0,
            'growth' => null,
            'growth_reason' => 'undated',
            'provisional_growth' => null,
            'growth_status' => 'unavailable',
            'growth_detail' => 'Chronological reporting dates are not included in this product summary; revenue growth over time is unavailable.',
            'growth_coverage' => null,
            'trend' => [],
            'products' => $this->rank($products, $scale),
            'categories' => $this->rank($categories, $scale),
            'weekday_profile' => $this->weekdayProfile([], $scale),
            'sources' => array_values($provenance),
            'selected_sources' => $sources,
            'undated_summary' => true,
            'has_undated_summaries' => true,
        ];
    }

    /** @param iterable<DataImport> $imports @return array<string, bool> */
    public function declaredSources(iterable $imports): array
    {
        $declared = [];
        foreach ($imports as $import) {
            $source = $import->source_system;
            $suggested = $import->ingestion_metadata['semantic']['suggested_source'] ?? null;
            if ($source !== null) {
                $declared[$source] = ($declared[$source] ?? true) && is_string($suggested) && $source !== $suggested;
            }
        }

        return $declared;
    }

    /** @param array<string, bool> $detailedSources @param array<string, bool> $declaredSources */
    public function hasSummaryOverlap(string $source, array $detailedSources, array $declaredSources): bool
    {
        foreach ($detailedSources as $detailed => $_) {
            if ($source === (string) $detailed || ! ($declaredSources[$source] ?? false) || ! ($declaredSources[$detailed] ?? false)) {
                return true;
            }
        }

        return false;
    }

    private function decimal(mixed $value, int $scale): BigDecimal
    {
        return BigDecimal::of(is_float($value) ? number_format($value, $scale, '.', '') : (string) $value);
    }

    /**
     * @param  array<string, TrendBucket>  $groups
     * @param  non-negative-int  $scale
     * @return list<array<string, int|string|null>>
     */
    private function trend(array $groups, int $scale): array
    {
        return array_map(static function (array $group) use ($scale) {
            return [
                'from' => $group['from'],
                'to' => $group['to'],
                'days' => $group['days'],
                'confirmed_days' => $group['confirmed'],
                'recorded_days' => $group['recorded'],
                ...$group['totals']->metrics($scale, $group['confirmed'] === $group['days']),
            ];
        }, array_values($groups));
    }

    /**
     * @param  array<int, RankingGroup>  $groups
     * @param  non-negative-int  $scale
     * @return array{total: int, entries: list<array{id: int, name: string, sku: string|null, revenue: string|null, quantity: string|null, gross_profit: string|null, line_count: int, costed_lines: int}>}
     */
    private function rank(array $groups, int $scale): array
    {
        usort($groups, static fn (array $a, array $b) => $b['totals']->revenue()->compareTo($a['totals']->revenue()) ?: $a['id'] <=> $b['id']);

        return [
            'total' => count($groups),
            'entries' => array_map(static function (array $group) use ($scale) {
                $metrics = $group['totals']->metrics($scale, false);

                return [
                    'id' => $group['id'], 'name' => $group['name'], 'sku' => $group['sku'],
                    'revenue' => $metrics['revenue'], 'quantity' => $metrics['quantity'], 'gross_profit' => $metrics['gross_profit'],
                    'line_count' => $metrics['line_count'], 'costed_lines' => $metrics['costed_lines'],
                ];
            }, array_slice($groups, 0, 10)),
        ];
    }

    /**
     * @param  array<int, array{total: BigDecimal, count: int}>  $weekdays
     * @param  non-negative-int  $scale
     * @return list<array{weekday: string, days: int, average_revenue: string|null}>
     */
    private function weekdayProfile(array $weekdays, int $scale): array
    {
        $profile = [];
        foreach ([1 => 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as $index => $label) {
            $weekday = $weekdays[$index] ?? null;
            $profile[] = [
                'weekday' => $label, 'days' => $weekday['count'] ?? 0,
                'average_revenue' => $weekday !== null && $weekday['count'] >= 4
                    ? (string) $weekday['total']->dividedBy($weekday['count'], $scale, RoundingMode::HalfUp) : null,
            ];
        }

        return $profile;
    }
}
