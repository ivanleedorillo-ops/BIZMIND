<?php

namespace App\Models;

use App\Enums\ForecastStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property ForecastStatus $status
 * @property array<string, mixed> $forecast_and_evaluation
 */
class Forecast extends Model
{
    protected $fillable = [
        'analytics_result_id', 'forecast_spec_key', 'status', 'horizon_weeks', 'cutoff_date', 'forecast_and_evaluation',
    ];

    protected function casts(): array
    {
        return ['status' => ForecastStatus::class, 'forecast_and_evaluation' => 'array'];
    }

    /** @return BelongsTo<AnalyticsResult, $this> */
    public function analyticsResult(): BelongsTo
    {
        return $this->belongsTo(AnalyticsResult::class);
    }
}
