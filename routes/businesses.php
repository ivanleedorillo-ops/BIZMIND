<?php

use App\Http\Controllers\BusinessController;
use App\Http\Controllers\BusinessInvitationController;
use App\Http\Controllers\BusinessMemberController;
use App\Http\Controllers\CatalogController;
use App\Http\Controllers\ForecastController;
use App\Http\Controllers\SaleController;
use App\Http\Controllers\SalesAnalyticsController;
use App\Http\Controllers\SalesImportController;
use App\Http\Controllers\WorkflowController;
use Illuminate\Auth\Middleware\RequirePassword;
use Illuminate\Support\Facades\Route;

Route::middleware(['auth', 'verified'])->scopeBindings()->group(function () {
    Route::get('dashboard', [BusinessController::class, 'dashboard'])->name('dashboard');
    Route::resource('businesses', BusinessController::class)->except('destroy');
    Route::post('businesses/{business}/archive', [BusinessController::class, 'archive'])->name('businesses.archive');
    Route::post('businesses/{business}/restore', [BusinessController::class, 'restore'])->withTrashed()->name('businesses.restore');
    Route::middleware(['can:forceDelete,business', RequirePassword::using('password.confirm', 900)])->group(function () {
        Route::get('businesses/{business}/delete', [BusinessController::class, 'deletion'])->withTrashed()->name('businesses.deletion');
        Route::delete('businesses/{business}/delete', [BusinessController::class, 'destroy'])->withTrashed()
            ->middleware('throttle:6,1')->name('businesses.destroy');
    });
    Route::post('businesses/{business}/select', [BusinessController::class, 'select'])->name('businesses.select');
    Route::resource('businesses.members', BusinessMemberController::class)->only('index', 'update', 'destroy');
    Route::middleware('throttle:20,1')->group(function () {
        Route::post('businesses/{business}/invitations', [BusinessInvitationController::class, 'store'])->name('businesses.invitations.store');
        Route::delete('businesses/{business}/invitations/{invitation}', [BusinessInvitationController::class, 'destroy'])->name('businesses.invitations.destroy');
    });

    Route::prefix('businesses/{business}')->name('businesses.')->group(function () {
        Route::get('headquarters', [WorkflowController::class, 'office'])->name('headquarters');
        Route::get('headquarters/current', [WorkflowController::class, 'officeCurrent'])->name('headquarters.current');
        Route::get('analytics', [SalesAnalyticsController::class, 'index'])->name('analytics.index');
        Route::get('analytics/snapshots/{analyticsResult}', [SalesAnalyticsController::class, 'show'])->name('analytics.show');
        Route::get('forecasts', [ForecastController::class, 'index'])->name('forecasts.index');
        Route::get('forecasts/{forecast}', [ForecastController::class, 'show'])->name('forecasts.show');
        Route::get('workflows', [WorkflowController::class, 'index'])->name('workflows.index');
        Route::get('workflows/{workflow}', [WorkflowController::class, 'show'])->name('workflows.show');
        Route::get('workflows/{workflow}/hq', [WorkflowController::class, 'headquarters'])->name('workflows.hq');
        Route::get('workflows/{workflow}/events', [WorkflowController::class, 'events'])->name('workflows.events');
        Route::get('reports', [WorkflowController::class, 'reports'])->name('reports.index');
        Route::get('reports/{report}', [WorkflowController::class, 'report'])->name('reports.show');
        Route::get('reports/{report}/export', [WorkflowController::class, 'exportReport'])->name('reports.export');
        Route::post('reports/{report}/account-identity', [WorkflowController::class, 'resolveAccount'])
            ->middleware('throttle:12,1')->name('reports.resolve-account');
        Route::middleware('throttle:15,1')->group(function () {
            Route::post('workflows', [WorkflowController::class, 'store'])->name('workflows.store');
            Route::post('workflows/{workflow}/cancel', [WorkflowController::class, 'cancel'])->name('workflows.cancel');
            Route::post('workflows/{workflow}/resume', [WorkflowController::class, 'resume'])->name('workflows.resume');
            Route::post('workflows/{workflow}/restart', [WorkflowController::class, 'restart'])->name('workflows.restart');
            Route::post('workflows/{workflow}/archive', [WorkflowController::class, 'archive'])->name('workflows.archive');
            Route::post('workflows/{workflow}/restore', [WorkflowController::class, 'restore'])->name('workflows.restore');
            Route::delete('workflows/{workflow}', [WorkflowController::class, 'destroy'])->name('workflows.destroy');
        });
        Route::get('catalog', [CatalogController::class, 'index'])->name('catalog');
        Route::post('products', [CatalogController::class, 'saveProduct'])->name('products.store');
        Route::patch('products/{product}', [CatalogController::class, 'saveProduct'])->name('products.update');
        Route::post('categories', [CatalogController::class, 'saveCategory'])->name('categories.store');
        Route::patch('categories/{category}', [CatalogController::class, 'saveCategory'])->name('categories.update');
        Route::get('sales', [SaleController::class, 'index'])->name('sales.index');
        Route::get('sales/summaries/export', [SaleController::class, 'exportSummaries'])->name('sales.summaries.export');
        Route::get('sales/documents/export', [SaleController::class, 'exportDocuments'])->name('sales.documents.export');
        Route::get('sales/{sale}', [SaleController::class, 'show'])->name('sales.show');

        Route::get('imports', [SalesImportController::class, 'index'])->name('imports.index');
        Route::get('imports/template', [SalesImportController::class, 'template'])->name('imports.template');
        Route::get('imports/sample', [SalesImportController::class, 'sample'])->name('imports.sample');
        Route::get('imports/{import}', [SalesImportController::class, 'show'])->name('imports.show');
        Route::get('imports/{import}/rejected', [SalesImportController::class, 'rejected'])->name('imports.rejected');
        Route::middleware('throttle:30,1')->group(function () {
            Route::post('imports', [SalesImportController::class, 'store'])->name('imports.store');
            Route::post('imports/{import}/preview', [SalesImportController::class, 'preview'])->name('imports.preview');
            Route::post('imports/{import}/commit', [SalesImportController::class, 'commit'])->name('imports.commit');
            Route::post('imports/{import}/coverage', [SalesImportController::class, 'confirmCoverage'])->name('imports.coverage');
        });
    });
});
