<?php

namespace App\Services;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\BusinessInvitation;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class BusinessInvitations
{
    public static function email(string $address): string
    {
        return Str::lower(trim($address));
    }

    /** @return array{invitation: BusinessInvitation, token: string} */
    public function create(Business $business, User $actor, string $email, BusinessRole $role): array
    {
        return DB::transaction(function () use ($business, $actor, $email, $role) {
            $business = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::forUser($actor)->authorize('manageMembers', $business);
            if (! in_array($role, [BusinessRole::Staff, BusinessRole::Viewer], true)) {
                throw ValidationException::withMessages(['role' => 'Choose Staff or Viewer.']);
            }
            $email = self::email($email);
            if ($business->members()->whereHas('user', fn ($query) => $query->whereRaw('LOWER(email) = ?', [$email]))->exists()) {
                throw ValidationException::withMessages(['email' => 'This account is already a member of the business.']);
            }
            $replaced = $business->invitations()->pending()->where('email', $email)->update(['revoked_at' => now()]);
            $token = bin2hex(random_bytes(32));
            $invitation = $business->invitations()->create([
                'public_id' => (string) Str::uuid(), 'invited_by' => $actor->id, 'email' => $email, 'role' => $role,
                'token_hash' => hash('sha256', $token), 'expires_at' => now()->addDays(7),
            ]);
            $this->audit($business, $actor, $invitation, $replaced > 0 ? 'invitation.reissued' : 'invitation.created');

            return ['invitation' => $invitation, 'token' => $token];
        }, 3);
    }

    public function revoke(Business $business, User $actor, BusinessInvitation $invitation): void
    {
        DB::transaction(function () use ($business, $actor, $invitation) {
            $business = Business::query()->lockForUpdate()->findOrFail($business->id);
            Gate::forUser($actor)->authorize('manageMembers', $business);
            $current = $business->invitations()->pending()->find($invitation->id);
            if ($current !== null) {
                $current->update(['revoked_at' => now()]);
                $this->audit($business, $actor, $current, 'invitation.revoked');
            }
        }, 3);
    }

    public function accept(string $publicId, #[\SensitiveParameter] string $token, User $actor): Business
    {
        $hash = hash('sha256', $token);
        $id = BusinessInvitation::query()->where('public_id', $publicId)->value('business_id');
        if ($id === null) {
            throw $this->unavailable();
        }

        return DB::transaction(function () use ($id, $publicId, $hash, $actor) {
            $business = Business::query()->whereKey($id)->lockForUpdate()->first();
            if ($business === null) {
                throw $this->unavailable();
            }
            $invitation = $business->invitations()->pending()->where('public_id', $publicId)->lockForUpdate()->first();
            $user = User::query()->lockForUpdate()->findOrFail($actor->id);
            if ($invitation === null || ! hash_equals($invitation->token_hash, $hash)
                || ! $user->hasVerifiedEmail() || self::email($user->email) !== $invitation->email
                || $business->members()->where('user_id', $user->id)->exists()) {
                throw $this->unavailable();
            }

            $business->members()->create(['user_id' => $user->id, 'role' => $invitation->role]);
            $invitation->update(['accepted_by' => $user->id, 'accepted_at' => now()]);
            $this->audit($business, $user, $invitation, 'invitation.accepted');

            return $business;
        }, 3);
    }

    private function unavailable(): ValidationException
    {
        return ValidationException::withMessages([
            'invitation_token' => 'This invitation is unavailable. Check that you are using the latest link and the invited email address.',
        ]);
    }

    private function audit(Business $business, User $actor, BusinessInvitation $invitation, string $action): void
    {
        $business->auditLogs()->create([
            'actor_user_id' => $actor->id, 'action' => $action, 'occurred_at' => now(),
            'safe_metadata' => ['invitation_id' => $invitation->id, 'role' => $invitation->role->value],
        ]);
    }
}
