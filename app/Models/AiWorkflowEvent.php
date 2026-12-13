<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AiWorkflowEvent extends Model
{
    public const UPDATED_AT = null;

    protected $fillable = ['business_id', 'ai_task_id', 'sequence_no', 'type', 'status', 'role_code', 'code'];
}
