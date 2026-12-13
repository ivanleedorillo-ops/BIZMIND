<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** @property array<string, mixed> $metrics_and_provenance */
class AnalyticsResult extends Model
{
    protected $fillable = [
        'data_revision', 'snapshot_key', 'calculation_version', 'currency_code', 'business_timezone',
        'date_from', 'date_to', 'granularity', 'source_system', 'metrics_and_provenance',
    ];

    protected function casts(): array
    {
        return ['metrics_and_provenance' => 'array'];
    }
}
