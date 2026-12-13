<?php

namespace App\Http\Controllers;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\BusinessInvitation;
use App\Services\BusinessInvitations;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

class BusinessInvitationController extends Controller
{
    public function store(Request $request, Business $business, BusinessInvitations $invitations): JsonResponse
    {
        Gate::authorize('manageMembers', $business);
        $input = $request->validate([
            'email' => ['required', 'string', 'email:rfc', 'max:255'],
            'role' => ['required', Rule::enum(BusinessRole::class)->only([BusinessRole::Staff, BusinessRole::Viewer])],
        ]);
        $created = $invitations->create($business, $request->user(), $input['email'], BusinessRole::from($input['role']));
        $invitation = $created['invitation'];

        return response()->json([
            'url' => route('invitations.show', $invitation->public_id).'#token='.$created['token'],
            'email' => $invitation->email,
        ], 201)->header('Cache-Control', 'no-store, private');
    }

    public function destroy(Request $request, Business $business, BusinessInvitation $invitation, BusinessInvitations $invitations): RedirectResponse
    {
        Gate::authorize('manageMembers', $business);
        $invitations->revoke($business, $request->user(), $invitation);

        return to_route('businesses.members.index', $business);
    }

    public function show(Request $request, string $inviteCode): Response
    {
        $user = $request->user();
        $verified = $user?->hasVerifiedEmail() ?? false;
        $details = null;
        if ($user === null || ! $verified) {
            $request->session()->put('url.intended', route('invitations.show', $inviteCode));
        } else {
            $invitation = BusinessInvitation::query()->pending()->where('public_id', $inviteCode)
                ->where('email', BusinessInvitations::email($user->email))->first(['business_id', 'role']);
            if ($invitation !== null) {
                $business = Business::query()->find($invitation->business_id, ['id', 'name']);
                if ($business !== null) {
                    $details = ['business' => $business->name, 'role' => $invitation->role->value];
                }
            }
        }

        $response = Inertia::render('auth/business-invitation', [
            'code' => $inviteCode, 'signedIn' => $user !== null, 'verified' => $verified,
            'details' => $details, 'acceptUrl' => route('invitations.accept', $inviteCode),
        ])->toResponse($request);
        $response->headers->set('Cache-Control', 'no-store, private');
        $response->headers->set('Referrer-Policy', 'no-referrer');

        return $response;
    }

    public function accept(Request $request, string $inviteCode, BusinessInvitations $invitations): RedirectResponse
    {
        $token = $request->input('invitation_token');
        $request->offsetUnset('invitation_token');
        Validator::make(['invitation_token' => $token], [
            'invitation_token' => ['required', 'string', 'regex:/\A[0-9a-f]{64}\z/'],
        ])->validate();
        $business = $invitations->accept($inviteCode, $token, $request->user());
        $request->session()->forget('url.intended');

        return to_route('businesses.show', $business);
    }
}
