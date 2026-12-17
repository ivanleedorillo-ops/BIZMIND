<?php

namespace App\Models;

use App\Enums\ImportStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

/**
 * @property ImportStatus $status
 * @property list<string> $headers
 * @property array<string, int|null>|null $column_mapping
 * @property array<string, mixed>|null $format_options
 * @property array<string, mixed>|null $ingestion_metadata
 * @property list<string>|null $confirmed_zero_dates
 */
class DataImport extends Model
{
    public function isSimulated(): bool
    {
        return ($this->ingestion_metadata['simulated'] ?? false) === true;
    }

    protected $fillable = [
        'uploaded_by', 'original_name', 'private_storage_key', 'file_hash', 'headers', 'format_options',
        'ingestion_metadata', 'status', 'dataset_type', 'import_profile_id', 'processing_stage',
        'source_system', 'currency_code', 'column_mapping', 'create_products', 'coverage_start', 'coverage_end',
        'completeness_status', 'reporting_frequency', 'recorded_start', 'recorded_end', 'recorded_periods',
        'confirmed_zero_dates', 'coverage_confirmed_at', 'coverage_confirmed_by', 'coverage_confirmation_method',
        'preview_revision', 'preview_token', 'committed_revision', 'committed_at',
        'superseded_revision',
    ];

    protected $hidden = ['private_storage_key'];

    protected function casts(): array
    {
        return [
            'status' => ImportStatus::class,
            'headers' => 'array',
            'format_options' => 'array',
            'ingestion_metadata' => 'array',
            'column_mapping' => 'array',
            'confirmed_zero_dates' => 'array',
            'create_products' => 'boolean',
            'recorded_periods' => 'integer',
            'coverage_confirmed_at' => 'immutable_datetime',
            'committed_at' => 'immutable_datetime',
        ];
    }

    /** @return HasOne<DataQualityReport, $this> */
    public function qualityReport(): HasOne
    {
        return $this->hasOne(DataQualityReport::class);
    }

    /** @return BelongsTo<ImportProfile, $this> */
    public function importProfile(): BelongsTo
    {
        return $this->belongsTo(ImportProfile::class);
    }

    /** @return HasMany<SalesSummary, $this> */
    public function salesSummaries(): HasMany
    {
        return $this->hasMany(SalesSummary::class);
    }
}
