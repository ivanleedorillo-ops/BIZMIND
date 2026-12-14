<?php

namespace App\Http\Middleware;

use App\Models\Business;
use App\Models\User;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $user = $request->user();
        $officeEnabled = config('hq.enabled') === true;

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'auth' => [
                'user' => $user,
                'canManageAiProviders' => $user?->can('manageAiProviders') ?? false,
            ],
            'headquartersEnabled' => $officeEnabled,
            'activeBusinessId' => $request->session()->get('active_business_id'),
            'navBusinesses' => function () use ($user, $officeEnabled): array {
                if (! $user instanceof User || ! $user->hasVerifiedEmail()) {
                    return [];
                }

                return Business::query()
                    ->accessibleBy($user)
                    ->orderBy('name')
                    ->orderBy('id')
                    ->limit(30)
                    ->get(['id', 'name', 'currency_code'])
                    ->map(fn (Business $business): array => [
                        'id' => $business->id,
                        'name' => $business->name,
                        'currency_code' => $business->currency_code,
                        'select_url' => route('businesses.select', $business),
                        'office_url' => $officeEnabled
                            ? route('businesses.select', ['business' => $business, 'office' => 1])
                            : null,
                    ])
                    ->all();
            },
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
