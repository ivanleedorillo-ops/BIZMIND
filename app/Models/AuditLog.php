<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AuditLog extends Model
{
    public $timestamps = false;

    protected $fillable = ['actor_user_id', 'action', 'occurred_at', 'safe_metadata'];

    protected function casts(): array
    {
        return [
            'occurred_at' => 'immutable_datetime',
            'safe_metadata' => 'array',
        ];
    }
}
