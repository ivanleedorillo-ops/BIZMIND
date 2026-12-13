<?php

namespace App\Enums;

enum BusinessRole: string
{
    case Owner = 'owner';
    case Staff = 'staff';
    case Viewer = 'viewer';
}
