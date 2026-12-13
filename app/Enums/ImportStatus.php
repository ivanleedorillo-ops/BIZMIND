<?php

namespace App\Enums;

enum ImportStatus: string
{
    case Staged = 'staged';
    case Invalid = 'invalid';
    case Ready = 'ready';
    case Committed = 'committed';
}
