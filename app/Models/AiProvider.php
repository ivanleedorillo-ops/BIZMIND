<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** @property array<string, int>|null $budget */
class AiProvider extends Model
{
    protected $fillable = [
        'enabled', 'mode_a_default', 'model', 'reasoning_effort', 'max_output_tokens',
        'timeout_seconds', 'retry_limit', 'budget', 'version',
    ];

    protected function casts(): array
    {
        return ['enabled' => 'boolean', 'mode_a_default' => 'boolean', 'budget' => 'array'];
    }

    /** @return HasMany<AiCredential, $this> */
    public function credentials(): HasMany
    {
        return $this->hasMany(AiCredential::class);
    }
}
