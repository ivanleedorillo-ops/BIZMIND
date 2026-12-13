<?php

use App\Http\Controllers\AiProviderController;
use Illuminate\Auth\Middleware\RequirePassword;
use Illuminate\Support\Facades\Route;

Route::prefix('admin/ai/providers')->name('admin.ai.providers.')
    ->middleware(['auth', 'verified', 'can:manageAiProviders', RequirePassword::using('password.confirm', 900)])
    ->group(function () {
        Route::get('/', [AiProviderController::class, 'index'])->name('index');
        Route::middleware('throttle:6,1')->group(function () {
            Route::patch('/', [AiProviderController::class, 'update'])->name('update');
            Route::put('/credential', [AiProviderController::class, 'rotate'])->name('credential');
            Route::delete('/credential', [AiProviderController::class, 'revoke'])->name('revoke');
            Route::post('/diagnostic', [AiProviderController::class, 'diagnostic'])->name('diagnostic');
        });
    });
