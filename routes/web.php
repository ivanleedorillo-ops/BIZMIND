<?php

use App\Http\Controllers\BusinessInvitationController;
use App\Http\Controllers\HqBroadcastController;
use Illuminate\Support\Facades\Route;

Route::inertia('/', 'landing')->name('home');
Route::get('invitations/{inviteCode}', [BusinessInvitationController::class, 'show'])->whereUuid('inviteCode')->name('invitations.show');
Route::post('invitations/{inviteCode}', [BusinessInvitationController::class, 'accept'])->whereUuid('inviteCode')
    ->middleware(['auth', 'verified', 'throttle:12,1'])->name('invitations.accept');
Route::post('hq/broadcast/auth', HqBroadcastController::class)
    ->middleware(['auth', 'verified', 'throttle:40,1'])->name('hq.broadcast.auth');

require __DIR__.'/businesses.php';
require __DIR__.'/admin.php';
require __DIR__.'/settings.php';
