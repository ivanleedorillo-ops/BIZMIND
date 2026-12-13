<?php

namespace Tests\Performance;

use App\Enums\BusinessRole;
use App\Enums\ForecastStatus;
use App\Enums\ImportStatus;
use App\Models\BusinessMember;
use App\Services\Analytics\AnalyticsSnapshots;
use App\Services\Analytics\SalesWindow;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Forecasting\RevenueForecasts;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class Phase09Benchmark extends TestCase
{
    private const FIXTURE_SALES = 1000;

    private const SAMPLES = 10;

    /** @var array<string, list<array{milliseconds: float, queries: int}>> */
    private array $measurements = [];

    public function test_maximum_row_import_and_mock_workflow_on_mariadb(): void
    {
        $this->assertSame('mariadb', config('database.default'));
        $this->assertSame('bizmind_test', DB::selectOne('SELECT DATABASE() AS name')->name);
        config(['ai-providers.live_enabled' => false, 'hq.enabled' => true]);
        Queue::fake();
        Storage::fake('sales_imports');
        $this->travelTo(CarbonImmutable::parse('2026-12-12 12:00:00', 'Asia/Singapore'));

        for ($sample = 0; $sample <= self::SAMPLES; $sample++) {
            DB::beginTransaction();
            try {
                $this->runScenario();
            } finally {
                DB::rollBack();
            }
            if ($sample === 0) {
                $this->measurements = [];
            }
        }

        $summary = [];
        foreach ($this->measurements as $phase => $samples) {
            $durations = array_column($samples, 'milliseconds');
            sort($durations);
            $summary[$phase] = [
                'median_ms' => round(collect($durations)->median(), 2),
                'p95_ms' => round($durations[(int) ceil(count($durations) * 0.95) - 1], 2),
                'min_queries' => min(array_column($samples, 'queries')),
                'max_queries' => max(array_column($samples, 'queries')),
            ];
        }
        fwrite(STDOUT, json_encode(['samples' => self::SAMPLES, 'results' => $summary], JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR).PHP_EOL);
    }

    private function runScenario(): void
    {
        $member = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
        $business = $member->business;
        $owner = $member->user;
        $this->actingAs($owner);
        $from = '2025-12-08';
        $to = '2026-12-06';
        $source = 'synthetic-benchmark';
        $mapping = array_flip(array_keys(ImportOptions::FIELDS));
        $options = new ImportOptions($source, $mapping, true, $from, $to);
        $csv = UploadedFile::fake()->createWithContent('synthetic-benchmark.csv', $this->csv());
        $imports = app(SalesImports::class);

        $import = $this->measure('stage', fn () => $imports->stage($business, $owner, $csv));
        try {
            $this->measure('preview', fn () => $imports->preview($business, $import, $options));
            $import->refresh();
            $this->assertSame(ImportStatus::Ready, $import->status);
            $this->assertSame(self::FIXTURE_SALES, $import->qualityReport->validation_summary['new_sales']);
            $this->measure('commit', fn () => $imports->commit($business, $import, $owner, $import->preview_token));
        } finally {
            Storage::disk('sales_imports')->delete($import->private_storage_key);
        }

        $business->refresh();
        $snapshots = app(AnalyticsSnapshots::class);
        $window = new SalesWindow($from, $to, 'week', $source);
        $analytics = $this->measure('analytics', fn () => $snapshots->load($business, $window, [$source]));
        $this->assertSame('1230.00', $analytics->metrics_and_provenance['summary']['revenue']);
        $this->assertSame(self::FIXTURE_SALES, $analytics->metrics_and_provenance['summary']['transactions']);

        $forecasts = app(RevenueForecasts::class);
        $forecast = $this->measure('forecast', fn () => $forecasts->load($business, $to, $source, [$source]));
        $this->assertSame(ForecastStatus::Ready, $forecast->status);
        $this->assertSame(52, $forecast->forecast_and_evaluation['eligible_weeks']);
        $this->assertSame(4, count($forecast->forecast_and_evaluation['projection']));

        $workflow = $this->measure('mock_workflow', function () use ($business, $owner) {
            $engine = app(Workflows::class);
            $run = $engine->start($business, $owner, 'mock');
            for ($step = 0; $step < 7; $step++) {
                $task = $run->tasks()->where('status', 'queued')->orderBy('id')->firstOrFail();
                $engine->run($business->id, $run->id, $task->id);
            }

            return $run->refresh();
        });
        $this->assertSame('completed', $workflow->status);
        $this->assertSame(1, $business->reports()->count());
        $cursor = $workflow->events()->max('sequence_no');
        $response = $this->measure('hq_poll', fn () => $this->getJson(route('businesses.workflows.events', [
            $business, $workflow, 'hq' => 1, 'after' => $cursor,
        ])));
        $response->assertOk()->assertJsonCount(0, 'events')->assertJsonPath('hq.usage.attempts', 6);
    }

    private function csv(): string
    {
        $firstDay = CarbonImmutable::parse('2025-12-08');
        $rows = [implode(',', array_keys(ImportOptions::FIELDS))];
        for ($sale = 0; $sale < self::FIXTURE_SALES; $sale++) {
            $date = $firstDay->addWeeks($sale % 52)->toDateString();
            $rows[] = "SYNTHETIC-$sale,1,$date,SAMPLE,1,1.23,0,0.50,SGD,Sample product,Pantry";
        }

        return implode("\n", $rows)."\n";
    }

    /**
     * @template T
     *
     * @param  callable(): T  $operation
     * @return T
     */
    private function measure(string $phase, callable $operation): mixed
    {
        DB::flushQueryLog();
        DB::enableQueryLog();
        $start = hrtime(true);
        try {
            $result = $operation();
            $this->measurements[$phase][] = [
                'milliseconds' => (hrtime(true) - $start) / 1_000_000,
                'queries' => count(DB::getQueryLog()),
            ];

            return $result;
        } finally {
            DB::disableQueryLog();
            DB::flushQueryLog();
        }
    }
}
