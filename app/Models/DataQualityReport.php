<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** @property array<string, mixed> $validation_summary */
class DataQualityReport extends Model
{
    protected $fillable = ['business_id', 'validation_summary'];

    protected function casts(): array
    {
        return ['validation_summary' => 'array'];
    }
}
