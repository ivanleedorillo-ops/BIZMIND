<?php

namespace App\Providers;

use App\Models\User;
use App\Services\Workflows\MockWorkflowProvider;
use App\Services\Workflows\WorkflowProvider;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Console\ServeCommand;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(WorkflowProvider::class, MockWorkflowProvider::class);
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        Gate::define('manageAiProviders', fn (User $user): bool => $user->is_platform_admin === true);

        if (PHP_OS_FAMILY === 'Windows' && $this->app->runningInConsole() && $this->app->isLocal()) {
            // PHP needs the Windows user temp directory to receive multipart uploads.
            ServeCommand::$passthroughVariables = array_unique([...ServeCommand::$passthroughVariables, 'TEMP', 'TMP']);
        }
    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): ?Password => app()->isProduction()
            ? Password::min(12)
                ->mixedCase()
                ->letters()
                ->numbers()
                ->symbols()
                ->uncompromised()
            : null,
        );
    }
}
