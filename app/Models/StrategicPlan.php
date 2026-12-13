<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** @property array<string, mixed> $content */
class StrategicPlan extends Model
{
    protected $fillable = ['business_id', 'ai_workflow_id', 'schema_version', 'content'];

    protected function casts(): array
    {
        return ['content' => 'array'];
    }

    /** @return BelongsTo<AiWorkflow, $this> */
    public function workflow(): BelongsTo
    {
        return $this->belongsTo(AiWorkflow::class, 'ai_workflow_id');
    }
}
