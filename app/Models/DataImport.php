<?php

namespace App\Models;

use App\Enums\ImportStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * @property ImportStatus $status
 * @property list<string> $headers
 * @property array<string, int|null>|null $column_mapping
 */
class DataImport extends Model
{
    protected $fillable = [
        'uploaded_by', 'original_name', 'private_storage_key', 'file_hash', 'headers', 'format_options', 'status',
        'source_system', 'currency_code', 'column_mapping', 'create_products', 'coverage_start', 'coverage_end',
        'preview_revision', 'preview_token', 'committed_revision', 'committed_at',
    ];

    protected $hidden = ['private_storage_key'];

    protected function casts(): array
    {
        return [
            'status' => ImportStatus::class,
            'headers' => 'array',
            'format_options' => 'array',
            'column_mapping' => 'array',
            'create_products' => 'boolean',
            'committed_at' => 'immutable_datetime',
        ];
    }

    /** @return HasOne<DataQualityReport, $this> */
    public function qualityReport(): HasOne
    {
        return $this->hasOne(DataQualityReport::class);
    }
}
