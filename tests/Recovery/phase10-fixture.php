<?php

use App\Enums\BusinessRole;
use App\Enums\ImportStatus;
use App\Models\AiProvider;
use App\Models\BusinessMember;
use App\Services\DataImport\ImportOptions;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\Workflows;
use Carbon\CarbonImmutable;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;

require dirname(__DIR__, 2).'/vendor/autoload.php';
$app = require dirname(__DIR__, 2).'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$mode = $argv[1] ?? null;
$expected = match ($mode) {
    'seed' => 'bizmind_phase10_source',
    'verify' => 'bizmind_phase10_restore',
    default => throw new RuntimeException('Use seed or verify for the isolated recovery drill.'),
};
$drillStorage = str_replace('\\', '/', storage_path());
$scratchRoot = str_replace('\\', '/', base_path('.tooling/phase10-restore-'));
if (config('database.default') !== 'mariadb' || config('database.connections.mariadb.host') !== '127.0.0.1'
    || ! str_starts_with($drillStorage, $scratchRoot) || config('ai-providers.live_enabled') !== false) {
    throw new RuntimeException('The recovery drill requires loopback MariaDB, isolated storage and live AI disabled.');
}
$target = DB::selectOne('SELECT DATABASE() AS name, @@port AS port');
if ($target->name !== $expected || (int) $target->port !== 3317) {
    throw new RuntimeException('The recovery drill can only run against its dedicated schema on port 3317.');
}

$sampleSecret = 'synthetic-recovery-probe-only';
$from = '2025-12-08';
$to = '2026-12-06';
$mapping = array_flip(array_keys(ImportOptions::FIELDS));
$imports = app(SalesImports::class);
$forecastOptions = new ImportOptions('synthetic-weekly', $mapping, true, $from, $to);
$disk = Storage::disk('sales_imports');

if ($mode === 'seed') {
    Queue::fake();
    CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-12-12 12:00:00', 'Asia/Singapore'));
    $member = BusinessMember::factory()->create(['role' => BusinessRole::Owner]);
    $business = $member->business;
    $owner = $member->user;
    Auth::setUser($owner);

    $weekly = 'synthetic-weekly-forecast.csv';
    $file = new UploadedFile(base_path('tests/Fixtures/Sales/'.$weekly), $weekly, 'text/csv', null, true);
    $import = $imports->stage($business, $owner, $file);
    $imports->preview($business, $import, $forecastOptions);
    $imports->commit($business, $import, $owner, $import->refresh()->preview_token);

    $engine = app(Workflows::class);
    $workflow = $engine->start($business, $owner, 'mock');
    for ($step = 0; $step < 7; $step++) {
        $task = $workflow->tasks()->where('status', 'queued')->orderBy('id')->firstOrFail();
        $engine->run($business->id, $workflow->id, $task->id);
    }

    $retail = 'synthetic-retail.csv';
    $file = new UploadedFile(base_path('tests/Fixtures/Sales/'.$retail), $retail, 'text/csv', null, true);
    $pending = $imports->stage($business, $owner, $file);
    $imports->preview($business, $pending, new ImportOptions('synthetic-retail', $mapping, true, null, null));

    $provider = AiProvider::query()->where('adapter_key', 'openai')->sole();
    $provider->credentials()->create(['secret' => $sampleSecret, 'last_four' => substr($sampleSecret, -4)]);
    echo 'Prepared one synthetic business with a report, a ready import and an encrypted placeholder.', PHP_EOL;

    return;
}

$member = BusinessMember::query()->sole();
$business = $member->business;
$workflow = $business->workflows()->sole();
$report = $business->reports()->sole();
$pending = $business->imports()->where('status', ImportStatus::Ready->value)->sole();
$committed = $business->imports()->where('status', ImportStatus::Committed->value)->sole();
$credential = AiProvider::query()->where('adapter_key', 'openai')->sole()->credentials()->sole();
if ($member->role !== BusinessRole::Owner || $business->sales()->count() !== 52 || $business->data_revision !== 1
    || $committed->committed_revision !== 1 || $workflow->status !== 'completed' || $workflow->tasks()->count() !== 7
    || $report->ai_workflow_id !== $workflow->id || $workflow->events()->count() < 21
    || $business->forecasts()->sole()->forecast_and_evaluation['eligible_weeks'] !== 52
    || $credential->secret !== $sampleSecret || $credential->getRawOriginal('secret') === $sampleSecret) {
    throw new RuntimeException('The restored report, evidence, workflow, sales or encrypted credential did not match the source.');
}

foreach ([$committed, $pending] as $import) {
    if (! hash_equals($import->file_hash, hash('sha256', $disk->get($import->private_storage_key)))) {
        throw new RuntimeException('A restored private upload did not match its stored SHA-256.');
    }
}

Auth::setUser($member->user);
$imports->commit($business, $pending, $member->user, $pending->preview_token);
if ($business->sales()->count() !== 54 || $business->refresh()->data_revision !== 2
    || $business->reports()->sole()->ai_workflow_id !== $workflow->id || $workflow->data_revision !== 1) {
    throw new RuntimeException('The restored ready import did not commit or the original report lost its revision.');
}

echo 'Restored 52 sales, two matching CSV files, the forecast, seven tasks, the report, and the encrypted placeholder.', PHP_EOL;
echo 'Committed the restored pending import. Sales are now 54 and the original report remains at revision 1.', PHP_EOL;
