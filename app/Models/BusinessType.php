<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class BusinessType extends Model
{
    public const INITIAL_TYPES = [
        'retail' => 'Retail',
        'restaurant' => 'Restaurant',
        'e-commerce' => 'E-commerce',
    ];

    protected $fillable = ['code', 'name'];

    /** @return HasMany<Business, $this> */
    public function businesses(): HasMany
    {
        return $this->hasMany(Business::class);
    }
}
