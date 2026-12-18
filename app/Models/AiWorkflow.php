<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Scope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/**
 * @property array<string, mixed>|null $evidence
 * @property array<string, mixed>|null $disposition
 * @property array<string, mixed>|null $provider_settings
 */
class AiWorkflow extends Model
{
    public const ACTIVE = ['queued', 'running', 'waiting', 'reviewing', 'cancelling'];

    protected $fillable = [
        'requested_by', 'analytics_result_id', 'forecast_id', 'data_revision', 'calculation_version', 'currency_code', 'business_timezone',
        'forecast_cutoff', 'fingerprint', 'workflow_version', 'provider', 'model', 'budget_microusd', 'status',
        'review_round', 'evidence', 'disposition', 'failure_code', 'finished_at', 'started_at_ms', 'finished_at_ms', 'resumed_at',
        'ai_provider_id', 'ai_credential_id', 'provider_settings', 'purpose', 'source_system', 'input_import_id',
        'analysis_preset', 'analysis_label', 'analysis_from', 'analysis_to', 'analysis_group', 'analysis_days',
        'cancel_requested_at', 'archived_at', 'execution_generation', 'plan_version', 'restarted_from_id', 'restart_key',
    ];

    protected function casts(): array
    {
        return [
            'evidence' => 'array',
            'disposition' => 'array',
            'provider_settings' => 'array',
            'calculation_version' => 'integer',
            'finished_at' => 'immutable_datetime',
            'resumed_at' => 'immutable_datetime',
            'cancel_requested_at' => 'immutable_datetime',
            'archived_at' => 'immutable_datetime',
            'execution_generation' => 'integer',
            'started_at_ms' => 'integer',
            'finished_at_ms' => 'integer',
        ];
    }

    public function isActive(): bool
    {
        return in_array($this->status, self::ACTIVE, true);
    }

    public function canExecute(): bool
    {
        return $this->isActive() && $this->status !== 'cancelling' && $this->archived_at === null;
    }

    public function analyticsResult(): BelongsTo
    {
        return $this->belongsTo(AnalyticsResult::class);
    }

    public function forecast(): BelongsTo
    {
        return $this->belongsTo(Forecast::class);
    }

    #[Scope]
    protected function withEvidenceCalculation(Builder $query, int $version): Builder
    {
        return $query->whereRelation('analyticsResult', 'calculation_version', $version)
            ->whereRelation('forecast.analyticsResult', 'calculation_version', $version);
    }

    /** @return HasMany<AiTask, $this> */
    public function tasks(): HasMany
    {
        return $this->hasMany(AiTask::class)->where('business_id', $this->business_id);
    }

    /** @return HasMany<AiWorkflowEvent, $this> */
    public function events(): HasMany
    {
        return $this->hasMany(AiWorkflowEvent::class)->where('business_id', $this->business_id);
    }
}
