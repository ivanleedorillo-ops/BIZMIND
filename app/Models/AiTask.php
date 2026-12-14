<?php

namespace App\Models;

use App\Enums\WorkflowRole;
use Carbon\CarbonImmutable;
use Illuminate\Database\Eloquent\Model;

/**
 * @property WorkflowRole $role_code
 * @property array<string, mixed>|null $output
 * @property CarbonImmutable $available_at
 * @property CarbonImmutable|null $lease_until
 * @property CarbonImmutable|null $dispatched_at
 */
class AiTask extends Model
{
    protected $fillable = [
        'business_id', 'role_code', 'revision_number', 'status', 'attempts', 'lease_token', 'lease_until',
        'available_at', 'dispatched_at', 'started_at_ms', 'completed_at_ms', 'output', 'failure_code',
    ];

    protected function casts(): array
    {
        return [
            'role_code' => WorkflowRole::class,
            'output' => 'array',
            'lease_until' => 'immutable_datetime',
            'available_at' => 'immutable_datetime',
            'dispatched_at' => 'immutable_datetime',
            'started_at_ms' => 'integer',
            'completed_at_ms' => 'integer',
        ];
    }
}
