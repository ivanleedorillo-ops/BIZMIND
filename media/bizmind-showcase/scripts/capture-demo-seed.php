<?php

declare(strict_types=1);

use App\Enums\BusinessRole;
use App\Jobs\RunWorkflowTask;
use App\Models\Business;
use App\Models\BusinessType;
use App\Models\User;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\DataCoverageIntelligence;
use App\Services\Analytics\SalesAnalytics;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\SalesImports;
use App\Services\Forecasting\RevenueForecasts;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;

$root = dirname(__DIR__, 3);
require $root.'/vendor/autoload.php';
$app = require $root.'/bootstrap/app.php';
$app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();

// Pin to December 15, 2026 so the 12-month HarvestMart synthetic fixture (2025-12-01..2026-11-30) has clean closed weeks.
CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-12-15 10:00:00', 'Asia/Manila'));

$type = BusinessType::query()->firstOrCreate(['code' => 'retail'], ['name' => 'Retail']);
$owner = User::factory()->create([
    'name' => 'Demo Owner',
    'email' => 'showcase-demo@bizmind.local',
    'password' => 'ShowcaseDemo2026!',
    'email_verified_at' => now(),
]);

$business = Business::factory()->for($type)->create([
    'name' => 'HarvestMart Demo',
    'currency_code' => 'PHP',
    'timezone' => 'Asia/Manila',
]);
$business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
Auth::login($owner);

$fixtureCsv = $root.'/tests/Fixtures/HarvestMart_12_Month_Strategic_Business_Test.csv';
$tmpCsv = tempnam(sys_get_temp_dir(), 'bm_showcase_');
copy($fixtureCsv, $tmpCsv);

$uploaded = new UploadedFile(
    $tmpCsv,
    'HarvestMart_12_Month_Strategic_Business_Test.csv',
    'text/csv',
    null,
    true,
);

$imports = app(SalesImports::class);
$result = $imports->smartImport($business, $owner, $uploaded, ['simulated_data' => true], allowAi: false);
$import = $result['import']->fresh();

// Mark coverage confirmed on the synthetic 12-month fixture so analytics & forecasts show full confirmed coverage
app(DataCoverageIntelligence::class)->confirmCoverage(
    $business,
    $import,
    $owner,
    'complete',
    '2025-12-01',
    '2026-11-30',
);
$import->refresh();
$business->refresh();

// Run full deterministic mock 5-agent workflow (no external AI API calls)
$workflows = app(Workflows::class);
$workflow = $workflows->start(
    $business,
    $owner,
    mode: 'mock',
    source: $import->source_system,
    inputImportId: $import->id,
);

for ($i = 0; $i < 30; $i++) {
    $task = $workflow->tasks()
        ->whereIn('status', ['queued', 'waiting'])
        ->orderBy('id')
        ->first();
    if ($task === null) {
        break;
    }
    (new RunWorkflowTask($workflow->business_id, $workflow->id, $task->id))->handle($workflows);
}

$workflow->refresh();
$plan = $business->reports()->where('ai_workflow_id', $workflow->id)->latest('id')->firstOrFail();

// Extract deterministic analytics & forecast numbers directly from the published report + snapshot
$analytics = app(SalesAnalytics::class);
$snapshots = app(AnalyticsSnapshots::class);
$forecasts = app(RevenueForecasts::class);
$sources = $analytics->sources($business);
$window = new SalesWindow('2025-12-01', '2026-11-30', 'month', $import->source_system);
$snapshot = $snapshots->load($business, $window, $sources);
$forecast = $forecasts->load($business, '2026-11-29', $import->source_system, $sources);

$metrics = $snapshot->metrics_and_provenance;
$consultancy = $plan->content['consultancy'] ?? [];
$monthlySeries = $consultancy['sales_intelligence']['monthly_series'] ?? [];
$topProducts = array_slice($consultancy['product_intelligence']['top_by_revenue'] ?? [], 0, 5);
$forecastData = $forecast->forecast_and_evaluation;

echo json_encode([
    'email' => $owner->email,
    'password' => 'ShowcaseDemo2026!',
    'businessId' => $business->id,
    'urls' => [
        'overview' => "/businesses/{$business->id}",
        'headquarters' => "/businesses/{$business->id}/headquarters?run={$workflow->id}",
        'import' => "/businesses/{$business->id}/imports/{$import->id}",
        'analytics' => "/businesses/{$business->id}/analytics?from=2025-12-01&to=2026-11-30&group=month",
        'forecasts' => "/businesses/{$business->id}/forecasts?through=2026-11-29&source={$import->source_system}",
        'report' => "/businesses/{$business->id}/reports/{$plan->id}",
    ],
    'demoMetrics' => [
        'businessName' => 'HarvestMart Demo',
        'currency' => 'PHP',
        'datasetLabel' => 'Synthetic 12-Month Retail Demo',
        'period' => '2025-12-01 to 2026-11-30',
        'receipts' => $metrics['summary']['transactions'] ?? null,
        'lineCount' => $metrics['summary']['line_count'] ?? null,
        'netRevenue' => $metrics['summary']['revenue'] ?? null,
        'grossProfit' => $metrics['summary']['gross_profit'] ?? null,
        'grossMargin' => $metrics['summary']['gross_margin'] ?? null,
        'confirmedDays' => $metrics['current_coverage'] ?? null,
        'totalDays' => $metrics['days'] ?? null,
        'monthlySeries' => array_map(static fn (array $m) => [
            'month' => $m['month'] ?? '',
            'revenue' => (float) ($m['revenue'] ?? 0),
            'grossProfit' => (float) ($m['gross_profit'] ?? 0),
        ], $monthlySeries),
        'topProducts' => array_map(static fn (array $p) => [
            'name' => $p['name'] ?? '',
            'revenue' => (float) ($p['revenue'] ?? 0),
            'grossProfit' => (float) ($p['gross_profit'] ?? 0),
            'marginPct' => (float) ($p['gross_margin_pct'] ?? 0),
        ], $topProducts),
        'forecast' => [
            'status' => $forecast->status->value,
            'modelLabel' => $forecastData['model_label'] ?? null,
            'eligibleWeeks' => $forecastData['eligible_weeks'] ?? 0,
            'recentHistory' => array_map(static fn (array $w) => [
                'label' => $w['to'] ?? '',
                'value' => (float) ($w['revenue'] ?? 0),
            ], array_slice($forecastData['history'] ?? [], -8)),
            'projection' => array_map(static fn (array $p) => [
                'label' => $p['to'] ?? '',
                'value' => (float) ($p['value'] ?? 0),
                'lower' => isset($p['lower']) ? (float) $p['lower'] : null,
                'upper' => isset($p['upper']) ? (float) $p['upper'] : null,
            ], $forecastData['projection'] ?? []),
        ],
    ],
], JSON_THROW_ON_ERROR);
