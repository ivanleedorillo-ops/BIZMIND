<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * @property list<string> $headers
 * @property array<string, int|null> $column_mapping
 * @property array<string, mixed>|null $format_options
 */
class ImportProfile extends Model
{
    protected $fillable = [
        'business_id', 'name', 'source_system', 'header_fingerprint', 'dataset_type',
        'headers', 'column_mapping', 'format_options', 'discount_mode', 'revision', 'last_used_at',
    ];

    protected function casts(): array
    {
        return [
            'headers' => 'array',
            'column_mapping' => 'array',
            'format_options' => 'array',
            'revision' => 'integer',
            'last_used_at' => 'immutable_datetime',
        ];
    }

    /** @return BelongsTo<Business, $this> */
    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class);
    }

    /** @param list<string> $headers */
    public static function fingerprint(array $headers): string
    {
        $normalized = array_map(
            static fn (string $header) => preg_replace('/\s+/u', ' ', mb_strtolower(trim($header))) ?? '',
            $headers,
        );

        return hash('sha256', json_encode($normalized, JSON_THROW_ON_ERROR));
    }
}
