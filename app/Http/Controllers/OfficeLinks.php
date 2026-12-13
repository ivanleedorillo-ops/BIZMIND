<?php

namespace App\Http\Controllers;

use App\Models\Business;

final class OfficeLinks
{
    /** @param array<string, int|string|null> $filters */
    public static function panel(Business $business, string $panel, array $filters = []): string
    {
        return route('businesses.headquarters', ['business' => $business, 'panel' => $panel, ...$filters]);
    }
}
