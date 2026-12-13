<?php

use App\Models\AuditLog;
use App\Models\User;
use App\Services\BusinessUploadPurge;
use App\Services\Workflows\Workflows;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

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
