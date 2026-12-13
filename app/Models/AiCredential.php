<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** @property string|null $secret */
class AiCredential extends Model
{
    protected $fillable = ['secret', 'last_four', 'revoked_at'];

    protected $hidden = ['secret'];

    protected function casts(): array
    {
        return ['secret' => 'encrypted', 'revoked_at' => 'immutable_datetime'];
    }
}
