<?php

namespace App\Http\Controllers;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\BusinessInvitation;
use App\Models\BusinessMember;
use App\Models\User;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class BusinessMemberController extends Controller
{
    public function index(Request $request, Business $business): Response
    {
        Gate::authorize('manageMembers', $business);

        $members = $business->members()->with('user:id,name,email')->orderBy('id')->paginate(20);
        $invitations = $business->invitations()->pending()->latest('id')
            ->paginate(10, ['id', 'business_id', 'email', 'role', 'expires_at'], 'invites_page')
            ->withQueryString()->through(fn (BusinessInvitation $invitation) => [
                'id' => $invitation->id, 'email' => $invitation->email, 'role' => $invitation->role->value,
                'expires_at' => $invitation->expires_at->toISOString(),
                'revoke_url' => route('businesses.invitations.destroy', [$business, $invitation]),
            ]);

        $rows = $members->getCollection()
            ->map(fn (BusinessMember $member) => [
                'id' => $member->id,
                'name' => $member->user->name,
                'email' => $member->user->email,
                'role' => $member->role->value,
                'is_self' => $member->user_id === $request->user()?->id,
                'update_url' => route('businesses.members.update', [$business, $member]),
            ])->all();

        return Inertia::render('businesses/members', [
            'business' => $business->only(['id', 'name']),
            'members' => [
                'data' => $rows,
                'current_page' => $members->currentPage(),
                'last_page' => $members->lastPage(),
                'prev_page_url' => $members->previousPageUrl(),
                'next_page_url' => $members->nextPageUrl(),
            ],
            'businessUrl' => route('businesses.show', $business),
            'inviteUrl' => route('businesses.invitations.store', $business),
            'invitations' => $invitations,
            'roles' => array_map(fn (BusinessRole $role) => $role->value, BusinessRole::cases()),
        ]);
    }

    public function update(Request $request, Business $business, BusinessMember $member): RedirectResponse
    {
        Gate::authorize('manageMembers', $business);

        $request->validate(['role' => ['required', Rule::enum(BusinessRole::class)]]);
        $role = $request->enum('role', BusinessRole::class);
        abort_unless($role instanceof BusinessRole, 422);

        return $this->changeMembership($request, $business, $member, $role);
    }

    public function destroy(Request $request, Business $business, BusinessMember $member): RedirectResponse
    {
        return $this->changeMembership($request, $business, $member, null);
    }

    private function changeMembership(Request $request, Business $business, BusinessMember $member, ?BusinessRole $newRole): RedirectResponse
    {
        $user = $request->user();
        abort_unless($user instanceof User, 401);

        $changed = DB::transaction(function () use ($user, $business, $member, $newRole) {
            $lockedBusiness = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::authorize('manageMembers', $lockedBusiness);
            $currentMember = $lockedBusiness->members()->findOrFail($member->id);
            $oldRole = $currentMember->role;

            if ($oldRole === $newRole) {
                return false;
            }

            if ($oldRole === BusinessRole::Owner && $lockedBusiness->members()->where('role', BusinessRole::Owner->value)->count() === 1) {
                throw ValidationException::withMessages(['role' => 'At least one owner must remain.']);
            }

            if ($newRole === null) {
                $currentMember->delete();
            } else {
                $currentMember->update(['role' => $newRole]);
            }

            $lockedBusiness->auditLogs()->create([
                'actor_user_id' => $user->id,
                'action' => $newRole === null ? 'member.removed' : 'member.role_changed',
                'occurred_at' => now(),
                'safe_metadata' => [
                    'member_user_id' => $currentMember->user_id,
                    'previous_role' => $oldRole->value,
                    'new_role' => $newRole?->value,
                ],
            ]);

            return true;
        }, 3);

        if ($changed) {
            Inertia::flash('toast', [
                'type' => 'success',
                'message' => $newRole === null ? 'Member removed.' : 'Member role updated.',
            ]);
        }

        if ($member->user_id === $user->id && $newRole !== BusinessRole::Owner) {
            if ($newRole === null) {
                if ($request->session()->get('active_business_id') === $business->id) {
                    $request->session()->forget('active_business_id');
                }

                return to_route('businesses.index');
            }

            return to_route('businesses.show', $business);
        }

        return to_route('businesses.members.index', $business);
    }
}
