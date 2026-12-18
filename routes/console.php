<?php

use App\Models\AuditLog;
use App\Models\Business;
use App\Models\User;
use App\Services\BusinessUploadPurge;
use App\Services\DataImport\SalesImports;
use App\Services\Workflows\Workflows;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;
use Illuminate\Validation\ValidationException;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('workflows:recover', function (Workflows $workflows) {
    $workflows->recover();
})->purpose('Recover expired workflow leases and redispatch due tasks');

Schedule::command('workflows:recover')->everyMinute()->withoutOverlapping();

Artisan::command('businesses:purge-uploads', function (BusinessUploadPurge $uploads) {
    $failures = $uploads->retryPending();
    if ($failures > 0) {
        $this->error('Some private uploads could not be removed. Cleanup will retry.');

        return 1;
    }

    return 0;
})->purpose('Retry removal of uploads belonging to permanently deleted businesses');

Schedule::command('businesses:purge-uploads')->everyMinute()->withoutOverlapping();

Artisan::command('summary-imports:repair {business} {import} {owner} {--apply}', function (SalesImports $imports) {
    $business = Business::query()->findOrFail($this->argument('business'));
    $owner = User::query()->findOrFail($this->argument('owner'));
    Auth::setUser($owner);
    try {
        $result = $imports->repairSummary($business, (int) $this->argument('import'), $owner, $this->option('apply'));
    } catch (ValidationException $error) {
        $this->error($error->validator->errors()->first());

        return 1;
    }
    $review = $result['review'];
    $this->table(['Rows', 'Net revenue', 'COGS', 'Gross profit', 'Currency'], [
        [$review['new_sales'], $review['total_net_revenue'], $review['total_cost'], $review['total_gross_profit'], $business->currency_code],
    ]);
    $this->info($result['replacement_id'] === null ? 'Preview only.' : 'Committed corrected import #'.$result['replacement_id'].'.');

    return 0;
})->purpose('Preview or apply the verified gross-versus-net correction for a committed monthly summary');

Artisan::command('sales-imports:refresh-document-preview {business} {import} {owner}', function (SalesImports $imports) {
    $business = Business::query()->findOrFail($this->argument('business'));
    $owner = User::query()->findOrFail($this->argument('owner'));
    Auth::setUser($owner);
    try {
        $import = $imports->refreshDocumentPreview($business, (int) $this->argument('import'), $owner);
    } catch (ValidationException $error) {
        $this->error($error->validator->errors()->first());

        return 1;
    }
    $review = $import->qualityReport->validation_summary;
    $this->table(['Rows', 'Sales', 'Credit notes', 'Issues', 'Net revenue'], [
        [$review['rows'], $review['completed_sales'], $review['credit_notes'], $review['error_count'], $review['total_net_revenue']],
    ]);

    return $review['error_count'] === 0 ? 0 : 1;
})->purpose('Refresh an uncommitted detailed invoice preview without re-uploading or committing sales');

Artisan::command('sales-imports:enrich-customers {business} {import} {owner}', function (SalesImports $imports) {
    $business = Business::query()->findOrFail($this->argument('business'));
    $owner = User::query()->findOrFail($this->argument('owner'));
    try {
        $count = $imports->backfillCustomerIdentity($business, (int) $this->argument('import'), $owner);
    } catch (ValidationException $error) {
        $this->error($error->validator->errors()->first());

        return 1;
    }
    $this->info('Customer fields enriched for '.$count.' existing documents.');

    return 0;
})->purpose('Add scoped customer references from an existing private invoice CSV');

Artisan::command('platform:role {userId} {action}', function () {
    $id = filter_var($this->argument('userId'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1]]);
    $action = $this->argument('action');
    if ($id === false || ! in_array($action, ['grant', 'revoke'], true)) {
        $this->error('Enter an existing user ID and grant or revoke.');

        return 1;
    }

    return DB::transaction(function () use ($id, $action) {
        $user = User::query()->lockForUpdate()->find($id);
        if ($user === null || ($action === 'grant' && ! $user->hasVerifiedEmail())) {
            $this->error('Use an existing, verified account to grant platform access.');

            return 1;
        }
        $enabled = $action === 'grant';
        if ($user->is_platform_admin !== $enabled) {
            $user->forceFill(['is_platform_admin' => $enabled])->save();
            AuditLog::query()->create([
                'action' => $enabled ? 'platform.admin_granted' : 'platform.admin_revoked',
                'occurred_at' => now(), 'safe_metadata' => ['user_id' => $id, 'source' => 'local_console'],
            ]);
        }
        $this->info('Platform administrator '.($enabled ? 'enabled' : 'disabled').' for user '.$id.'.');

        return 0;
    }, 3);
})->purpose('Grant or revoke platform administration for an existing account');
