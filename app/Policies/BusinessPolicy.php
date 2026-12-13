<?php

namespace App\Policies;

use App\Enums\BusinessRole;
use App\Models\Business;
use App\Models\User;
use Illuminate\Auth\Access\Response;

class BusinessPolicy
{
    public function view(User $user, Business $business): Response
    {
        return $business->roleFor($user) === null ? Response::denyAsNotFound() : Response::allow();
    }

    public function update(User $user, Business $business): Response
    {
        return match ($business->roleFor($user)) {
            BusinessRole::Owner => Response::allow(),
            null => Response::denyAsNotFound(),
            default => Response::deny(),
        };
    }

    public function manageMembers(User $user, Business $business): Response
    {
        return $this->update($user, $business);
    }

    public function archive(User $user, Business $business): Response
    {
        return $this->update($user, $business);
    }

    public function restore(User $user, Business $business): Response
    {
        return $this->update($user, $business);
    }

    public function forceDelete(User $user, Business $business): Response
    {
        return $this->update($user, $business);
    }

    public function runAnalysis(User $user, Business $business): Response
    {
        return $this->update($user, $business);
    }

    public function writeSalesData(User $user, Business $business): Response
    {
        return match ($business->roleFor($user)) {
            BusinessRole::Owner, BusinessRole::Staff => Response::allow(),
            BusinessRole::Viewer => Response::deny(),
            null => Response::denyAsNotFound(),
        };
    }
}
