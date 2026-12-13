<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\BusinessInvitation;
use App\Models\User;
use Illuminate\Auth\Notifications\VerifyEmail;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Notification;
use Illuminate\Support\Facades\URL;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class BusinessInvitationTest extends TestCase
{
    use RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
    }

    public function test_invitation_creates_a_single_use_viewer_membership_and_keeps_only_a_digest(): void
    {
        [$business] = $this->owner();
        $viewer = User::factory()->create(['email' => 'viewer@example.test']);
        [$invitation, $token] = $this->issue($business, 'Viewer@Example.Test', 'viewer');
        $this->assertSame('viewer@example.test', $invitation->email);
        $this->assertSame(hash('sha256', $token), $invitation->token_hash);
        $this->assertArrayNotHasKey('token_hash', $invitation->toArray());
        $this->get(route('businesses.members.index', $business))->assertInertia(fn (AssertableInertia $page) => $page
            ->where('invitations.data.0.email', $invitation->email)->missing('invitations.data.0.token_hash'));

        $accept = route('invitations.accept', $invitation->public_id);
        $this->actingAs($viewer)->get(route('invitations.show', $invitation->public_id))
            ->assertInertia(fn (AssertableInertia $page) => $page->component('auth/business-invitation')->where('details.business', $business->name))
            ->assertHeader('Referrer-Policy', 'no-referrer');
        $this->post($accept, ['invitation_token' => $token])->assertRedirect(route('businesses.show', $business));
        $this->assertSame(BusinessRole::Viewer, $business->roleFor($viewer));
        $this->assertSame($viewer->id, $invitation->refresh()->accepted_by);
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'invitation.accepted', 'actor_user_id' => $viewer->id]);
        $this->postJson($accept, ['invitation_token' => $token])->assertUnprocessable();
        $this->assertSame(2, $business->members()->count());
        $this->get(route('businesses.reports.index', $business))->assertOk();
        $this->get(route('businesses.members.index', $business))->assertForbidden();
        $this->post(route('businesses.workflows.store', $business), ['mode' => 'mock'])->assertForbidden();
    }

    public function test_invite_creation_and_revocation_require_owner_membership_and_tenant_binding(): void
    {
        [$business, $owner] = $this->owner();
        [$invitation] = $this->issue($business, 'member@example.test', 'staff');
        $admin = User::factory()->create(['is_platform_admin' => true]);
        $this->actingAs($admin)->postJson(route('businesses.invitations.store', $business), ['email' => 'someone@example.test', 'role' => 'staff'])->assertNotFound();
        $staff = User::factory()->create();
        $business->members()->create(['user_id' => $staff->id, 'role' => BusinessRole::Staff]);
        $this->actingAs($staff)->delete(route('businesses.invitations.destroy', [$business, $invitation]))->assertForbidden();
        [$other] = $this->owner();
        $this->delete(route('businesses.invitations.destroy', [$other, $invitation]))->assertNotFound();
        $this->actingAs($owner)->postJson(route('businesses.invitations.store', $business), ['email' => 'someone@example.test', 'role' => 'owner'])
            ->assertUnprocessable()->assertJsonValidationErrors('role');
        $this->postJson(route('businesses.invitations.store', $business), ['email' => strtoupper($staff->email), 'role' => 'viewer'])
            ->assertUnprocessable()->assertJsonValidationErrors('email');
        $this->assertNull($invitation->refresh()->revoked_at);
    }

    public function test_reissue_revocation_and_expiration_invalidate_prior_links(): void
    {
        [$business, $owner] = $this->owner();
        $recipient = User::factory()->create();
        [$first, $oldToken] = $this->issue($business, $recipient->email, 'staff');
        [$second, $secondToken] = $this->issue($business, strtoupper($recipient->email), 'viewer');
        $this->assertNotNull($first->refresh()->revoked_at);
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'invitation.reissued']);
        $this->actingAs($recipient)->postJson(route('invitations.accept', $first->public_id), ['invitation_token' => $oldToken])->assertUnprocessable();
        $this->actingAs($owner)->delete(route('businesses.invitations.destroy', [$business, $second]))->assertRedirect();
        $this->actingAs($recipient)->postJson(route('invitations.accept', $second->public_id), ['invitation_token' => $secondToken])->assertUnprocessable();
        $this->actingAs($owner);
        [$third, $thirdToken] = $this->issue($business, $recipient->email, 'staff');
        $this->travel(7)->days();
        $this->actingAs($recipient)->postJson(route('invitations.accept', $third->public_id), ['invitation_token' => $thirdToken])->assertUnprocessable();
        $this->assertNull($business->roleFor($recipient));
    }

    public function test_wrong_email_and_token_cannot_accept_and_existing_roles_are_preserved(): void
    {
        [$business] = $this->owner();
        $recipient = User::factory()->create();
        [$invitation, $token] = $this->issue($business, $recipient->email, 'viewer');
        $accept = route('invitations.accept', $invitation->public_id);
        $this->actingAs(User::factory()->create())->get(route('invitations.show', $invitation->public_id))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('details', null));
        $this->postJson($accept, ['invitation_token' => $token])->assertUnprocessable();
        $this->actingAs($recipient)->from(route('invitations.show', $invitation->public_id))
            ->post($accept, ['invitation_token' => str_repeat('e', 64)])
            ->assertSessionHasErrors('invitation_token')->assertSessionMissing('_old_input.invitation_token');
        $business->members()->create(['user_id' => $recipient->id, 'role' => BusinessRole::Staff]);
        $this->postJson($accept, ['invitation_token' => $token])->assertUnprocessable();
        $this->assertSame(BusinessRole::Staff, $business->roleFor($recipient));
        $this->assertNull($invitation->refresh()->accepted_at);
    }

    public function test_new_account_can_register_verify_and_accept_the_invited_staff_role(): void
    {
        Notification::fake();
        [$business] = $this->owner();
        $email = 'new-staff@example.test';
        [$invitation, $token] = $this->issue($business, $email, 'staff');
        $landing = route('invitations.show', $invitation->public_id);
        $accept = route('invitations.accept', $invitation->public_id);
        $this->post(route('logout'))->assertRedirect();
        $this->get($landing)->assertOk()->assertInertia(fn (AssertableInertia $page) => $page
            ->where('signedIn', false)->where('details', null))->assertSessionHas('url.intended', $landing);
        $this->post(route('register'), [
            'name' => 'New Staff', 'email' => $email, 'password' => 'safe-test-password', 'password_confirmation' => 'safe-test-password',
        ])->assertRedirect($landing);
        $staff = User::query()->where('email', $email)->sole();
        Notification::assertSentTo($staff, VerifyEmail::class);
        $this->post($accept, ['invitation_token' => $token])->assertRedirect(route('verification.notice'));
        $this->get($landing)->assertInertia(fn (AssertableInertia $page) => $page
            ->where('signedIn', true)->where('verified', false)->where('details', null));
        $verification = URL::temporarySignedRoute('verification.verify', now()->addMinutes(15), [
            'id' => $staff->id, 'hash' => sha1($staff->email),
        ]);
        $this->get($verification)->assertRedirect($landing);
        $this->post($accept, ['invitation_token' => $token])->assertRedirect(route('businesses.show', $business));
        $this->assertSame(BusinessRole::Staff, $business->roleFor($staff));
    }

    /** @return array{Business, User} */
    private function owner(): array
    {
        $business = Business::factory()->create();
        $owner = User::factory()->create();
        $business->members()->create(['user_id' => $owner->id, 'role' => BusinessRole::Owner]);
        $this->actingAs($owner);

        return [$business, $owner];
    }

    /** @return array{BusinessInvitation, string} */
    private function issue(Business $business, string $email, string $role): array
    {
        $url = $this->postJson(route('businesses.invitations.store', $business), ['email' => $email, 'role' => $role])
            ->assertCreated()->assertHeader('Cache-Control', 'no-store, private')->json('url');
        $invitation = $business->invitations()->latest('id')->firstOrFail();
        $this->assertStringStartsWith(route('invitations.show', $invitation->public_id).'#token=', $url);

        return [$invitation, substr($url, -64)];
    }
}
