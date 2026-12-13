<?php

namespace App\Services\Analytics;

use App\Enums\ImportStatus;
use App\Models\Business;
use App\Models\DataImport;
use App\Models\Sale;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * @phpstan-type RankingGroup array{id: int, name: string, sku: string|null, totals: SalesTotals}
 * @phpstan-type TrendBucket array{from: string, to: string, days: int, confirmed: int, totals: SalesTotals}
 */
final class SalesAnalytics
{
    public const VERSION = 1;

    public function __construct(private SalesCoverage $coverage) {}

    /** @return Builder<DataImport> */
    public function committedImports(Business $business, ?string $source = null, ?int $revision = null): Builder
    {
        return $business->imports()->getQuery()
            ->where('status', ImportStatus::Committed->value)
            ->where('committed_revision', '<=', $revision ?? $business->data_revision)
            ->when($source !== null, fn (Builder $imports) => $imports->where('source_system', $source));
    }

    /** @return Builder<Sale> */
    public function committedSales(Business $business, ?string $source = null, ?int $revision = null): Builder
    {
        return $business->sales()->getQuery()->whereIn('data_import_id', $this->committedImports($business, $source, $revision)->select('id'));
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
        $queryStart = max($previousDate, SalesWindow::FIRST_DATE);
        $sales = $this->committedSales($business, $window->source)->whereBetween('business_date', [$queryStart, $window->to]);

        $coverage = $this->committedImports($business, $window->source)
            ->where('coverage_start', '<=', $window->to)->where('coverage_end', '>=', $queryStart)
            ->get(['id', 'source_system', 'coverage_start', 'coverage_end']);
        $confirmed = $this->coverage->confirmedDays($window, count($sources), $coverage);
        $sourceIds = array_fill_keys($coverage->modelKeys(), true);
        $daily = [];

        $saleCounts = (clone $sales)->toBase()->selectRaw('business_date, data_import_id, COUNT(*) AS sale_count')
            ->groupBy('business_date', 'data_import_id')->cursor();
        foreach ($saleCounts as $saleCount) {
            $date = (string) $saleCount->business_date;
            $day = $daily[$date] ??= new SalesTotals;
            $day->transactions += (int) $saleCount->sale_count;
            $sourceIds[(int) $saleCount->data_import_id] = true;
        }

        $products = $categories = [];
        $lines = DB::table('transaction_items as item')
            ->joinSub((clone $sales)->select(['id', 'business_date'])->toBase(), 'selected_sale', 'selected_sale.id', '=', 'item.transaction_id')
            ->join('products as product', function ($join) {
                $join->on('product.id', '=', 'item.product_id')->on('product.business_id', '=', 'item.business_id');
            })
            ->leftJoin('categories as category', function ($join) {
                $join->on('category.id', '=', 'product.category_id')->on('category.business_id', '=', 'product.business_id');
            })
            ->where('item.business_id', $business->id)
            ->select([
                'item.id as item_id', 'selected_sale.business_date', 'item.quantity', 'item.unit_price', 'item.line_discount', 'item.unit_cost',
                'product.id as product_id', 'product.sku', 'product.name as product_name', 'category.id as category_id', 'category.name as category_name',
            ])->lazyById(500, 'item.id', 'item_id');

        foreach ($lines as $line) {
            $date = (string) $line->business_date;
            $quantity = $this->decimal($line->quantity, 3);
            $revenue = $quantity->multipliedBy($this->decimal($line->unit_price, 4))
                ->minus($this->decimal($line->line_discount, 4))->toScale($scale, RoundingMode::HalfUp);
            $cost = $line->unit_cost === null ? null : $quantity->multipliedBy($this->decimal($line->unit_cost, 4))
                ->toScale($scale, RoundingMode::HalfUp);
            ($daily[$date] ??= new SalesTotals)->record($revenue, $cost, $quantity);

            if ($date < $window->from) {
                continue;
            }

            $productId = (int) $line->product_id;
            $categoryId = (int) ($line->category_id ?? 0);
            $products[$productId] ??= ['id' => $productId, 'sku' => (string) $line->sku, 'name' => (string) $line->product_name, 'totals' => new SalesTotals];
            $categories[$categoryId] ??= ['id' => $categoryId, 'sku' => null, 'name' => (string) ($line->category_name ?? 'Uncategorized'), 'totals' => new SalesTotals];
            $products[$productId]['totals']->record($revenue, $cost, $quantity);
            $categories[$categoryId]['totals']->record($revenue, $cost, $quantity);
        }

        $current = new SalesTotals;
        $previous = new SalesTotals;
        $groups = $weekdays = [];
        $currentCovered = $previousCovered = 0;

        for ($number = $window->previousFirstDay; $number <= $window->lastDay; $number++) {
            $date = SalesWindow::date($number);
            $iso = $date->toDateString();
            $day = $daily[$iso] ?? null;
            $covered = isset($confirmed[$number]);
            if ($number < $window->firstDay) {
                $previousCovered += (int) $covered;
                if ($day !== null) {
                    $previous->add($day);
                }

                continue;
            }

            $key = $window->bucket($date);
            $groups[$key] ??= ['from' => $iso, 'to' => $iso, 'days' => 0, 'confirmed' => 0, 'totals' => new SalesTotals];
            $groups[$key]['to'] = $iso;
            $groups[$key]['days']++;
            $groups[$key]['confirmed'] += (int) $covered;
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
        $previousComplete = $previousCovered === $window->days;
        [$growth, $growthReason] = $this->growth($current, $previous, $currentComplete && $previousComplete);
        $provenance = [];

        foreach (array_chunk(array_keys($sourceIds), 250) as $ids) {
            $usedImports = $this->committedImports($business, $window->source)->whereKey($ids)
                ->get(['id', 'original_name', 'source_system', 'file_hash', 'committed_revision', 'coverage_start', 'coverage_end']);
            foreach ($usedImports as $import) {
                $provenance[$import->id] = [
                    'id' => $import->id, 'name' => $import->original_name, 'source' => $import->source_system,
                    'file_hash' => $import->file_hash, 'revision' => $import->committed_revision,
                    'coverage_start' => $import->coverage_start, 'coverage_end' => $import->coverage_end,
                ];
            }
        }
        ksort($provenance, SORT_NUMERIC);

        return [
            'summary' => $current->metrics($scale, $currentComplete),
            'current_coverage' => $currentCovered,
            'previous' => [
                'from' => $previousDate, 'to' => SalesWindow::date($window->firstDay - 1)->toDateString(),
                'confirmed_days' => $previousCovered, 'revenue' => $previous->metrics($scale, $previousComplete)['revenue'],
            ],
            'days' => $window->days,
            'growth' => $growth,
            'growth_reason' => $growthReason,
            'trend' => $this->trend($groups, $scale),
            'products' => $this->rank($products, $scale),
            'categories' => $this->rank($categories, $scale),
            'weekday_profile' => $this->weekdayProfile($weekdays, $scale),
            'sources' => array_values($provenance),
            'selected_sources' => $sources,
        ];
    }

    private function decimal(mixed $value, int $scale): BigDecimal
    {
        return BigDecimal::of(is_float($value) ? number_format($value, $scale, '.', '') : (string) $value);
    }

    /** @return array{string|null, string|null} */
    private function growth(SalesTotals $current, SalesTotals $previous, bool $covered): array
    {
        if (! $covered) {
            return [null, 'coverage'];
        }
        if (! $previous->revenue()->isPositive()) {
            return [null, 'baseline'];
        }

        return [(string) $current->revenue()->minus($previous->revenue())->multipliedBy(100)
            ->dividedBy($previous->revenue(), 2, RoundingMode::HalfUp), null];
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
                'from' => $group['from'], 'to' => $group['to'], 'days' => $group['days'], 'confirmed_days' => $group['confirmed'],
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
