<?php

namespace Tests\Feature;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\BusinessMember;
use App\Models\BusinessType;
use App\Models\User;
use Database\Seeders\BusinessTypeSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class BusinessFoundationTest extends TestCase
{
    use RefreshDatabase;

    protected function beforeRefreshingDatabase(): void
    {
        $this->assertSame('sqlite', config('database.default'));
        $this->assertSame(':memory:', config('database.connections.sqlite.database'));
    }

    public function test_verified_user_registers_a_business_as_its_owner(): void
    {
        $this->seed(BusinessTypeSeeder::class);
        $user = User::factory()->create();

        $this->actingAs($user)->post(route('businesses.store'), $this->profileAttributes())
            ->assertSessionHasNoErrors()
            ->assertRedirect();

        $business = Business::query()->sole();
        $this->assertSame(BusinessRole::Owner, $business->roleFor($user));
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'business.created']);
        $this->get(route('dashboard'))->assertRedirect(route('businesses.show', $business));
    }

    public function test_business_creation_requires_verification_and_valid_reference_data(): void
    {
        $this->seed(BusinessTypeSeeder::class);
        $this->actingAs(User::factory()->unverified()->create())
            ->post(route('businesses.store'), $this->profileAttributes())
            ->assertRedirect(route('verification.notice'));

        $this->actingAs(User::factory()->create())
            ->post(route('businesses.store'), [
                ...$this->profileAttributes(),
                'business_type_id' => 900,
                'currency_code' => 'ZZZ',
                'timezone' => 'Not/A_Timezone',
            ])
            ->assertSessionHasErrors(['business_type_id', 'currency_code', 'timezone']);

        $this->assertDatabaseCount('businesses', 0);
        $this->assertDatabaseCount('business_members', 0);
    }

    public function test_owner_can_switch_owned_businesses_and_list_contains_only_memberships(): void
    {
        $user = User::factory()->create();
        $first = $this->membership($user, BusinessRole::Owner)->business;
        $second = $this->membership($user, BusinessRole::Owner)->business;
        $foreign = Business::factory()->create();

        $this->actingAs($user)->get(route('businesses.index'))->assertInertia(
            fn (AssertableInertia $page) => $page->component('businesses/index')->has('businesses.data', 2),
        );
        $this->post(route('businesses.select', $first))->assertSessionHas('active_business_id', $first->id);
        $this->post(route('businesses.select', $second))->assertSessionHas('active_business_id', $second->id);
        $this->post(route('businesses.select', $foreign))->assertNotFound();

        config(['hq.enabled' => true]);
        $this->post(route('businesses.select', ['business' => $first, 'office' => 1]))
            ->assertRedirect(route('businesses.headquarters', $first))
            ->assertSessionHas('active_business_id', $first->id);
        $this->post(route('businesses.select', ['business' => $foreign, 'office' => 1]))->assertNotFound();

        config(['hq.enabled' => false]);
        $this->post(route('businesses.select', ['business' => $first, 'office' => 1]))
            ->assertRedirect(route('businesses.show', $first));
        $this->post(route('businesses.select', $second));
        $this->get(route('dashboard'))->assertRedirect(route('businesses.show', $second));
    }

    public function test_non_member_platform_administrator_cannot_access_business_or_mutate_membership(): void
    {
        $administrator = User::factory()->create(['is_platform_admin' => true]);
        $member = BusinessMember::factory()->create();

        $this->actingAs($administrator)->get(route('businesses.show', $member->business))->assertNotFound();
        $this->get(route('businesses.members.index', $member->business))->assertNotFound();
        $this->patch(route('businesses.members.update', [$member->business, $member]), ['role' => 'owner'])->assertNotFound();
    }

    public function test_staff_and_viewers_can_read_but_cannot_manage_businesses(): void
    {
        foreach ([BusinessRole::Staff, BusinessRole::Viewer] as $role) {
            $user = User::factory()->create();
            $member = $this->membership($user, $role);
            $this->actingAs($user)->get(route('businesses.show', $member->business))->assertOk();
            $this->get(route('businesses.edit', $member->business))->assertForbidden();
            $this->get(route('businesses.members.index', $member->business))->assertForbidden();
            $this->delete(route('businesses.members.destroy', [$member->business, $member]))->assertForbidden();
        }
    }

    public function test_owner_can_update_business_profile(): void
    {
        $owner = User::factory()->create();
        $business = $this->membership($owner, BusinessRole::Owner)->business;

        $this->actingAs($owner)->patch(route('businesses.update', $business), $this->profileAttributes())
            ->assertRedirect(route('businesses.show', $business));

        $this->assertSame('North Pier Retail', $business->fresh()->name);
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'business.updated']);
    }

    public function test_owner_can_manage_only_members_in_the_bound_business_and_revocation_clears_selection(): void
    {
        $owner = User::factory()->create();
        $business = $this->membership($owner, BusinessRole::Owner)->business;
        $member = BusinessMember::factory()->for($business)->create();
        $foreign = BusinessMember::factory()->create();

        $this->actingAs($owner)
            ->patch(route('businesses.members.update', [$business, $foreign]), ['role' => 'staff'])
            ->assertNotFound();
        $this->patch(route('businesses.members.update', [$business, $member]), ['role' => 'superuser'])
            ->assertSessionHasErrors('role');
        $this->patch(route('businesses.members.update', [$business, $member]), ['role' => 'staff'])->assertRedirect();
        $this->assertSame(BusinessRole::Staff, $member->fresh()->role);
        $this->delete(route('businesses.members.destroy', [$business, $member]))->assertRedirect();
        $this->assertModelMissing($member);
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'member.role_changed']);
        $this->assertDatabaseHas('audit_logs', ['business_id' => $business->id, 'action' => 'member.removed']);

        $this->actingAs($member->user)->withSession(['active_business_id' => $business->id]);
        $this->get(route('dashboard'))->assertRedirect(route('businesses.index'))->assertSessionMissing('active_business_id');
        $this->get(route('businesses.show', $business))->assertNotFound();
    }

    public function test_final_owner_cannot_be_demoted_or_removed(): void
    {
        $user = User::factory()->create();
        $member = $this->membership($user, BusinessRole::Owner);
        $route = route('businesses.members.update', [$member->business, $member]);

        $this->actingAs($user)->patch($route, ['role' => 'viewer'])->assertSessionHasErrors('role');
        $this->delete($route)->assertSessionHasErrors('role');
        $this->assertSame(BusinessRole::Owner, $member->fresh()->role);
    }

    public function test_user_with_a_business_membership_cannot_delete_their_account(): void
    {
        $user = User::factory()->create();
        $membership = $this->membership($user, BusinessRole::Owner);

        $this->actingAs($user)->delete(route('profile.destroy'), ['password' => 'password'])
            ->assertSessionHasErrors('password');

        $this->assertAuthenticatedAs($user);
        $this->assertModelExists($user);
        $this->assertSame(BusinessRole::Owner, $membership->fresh()->role);
    }

    private function membership(User $user, BusinessRole $role): BusinessMember
    {
        return BusinessMember::factory()->for($user)->create(['role' => $role]);
    }

    /** @return array<string, int|string> */
    private function profileAttributes(): array
    {
        return [
            'name' => 'North Pier Retail',
            'business_type_id' => BusinessType::query()->firstOrCreate(['code' => 'retail'], ['name' => 'Retail'])->id,
            'currency_code' => 'SGD',
            'timezone' => 'Asia/Singapore',
        ];
    }
}
