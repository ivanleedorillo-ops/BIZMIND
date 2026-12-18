<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Sale extends Model
{
    public const SALE = 'sale';

    public const CREDIT_NOTE = 'credit_note';

    protected $table = 'transactions';

    public $timestamps = false;

    protected $fillable = [
        'data_import_id', 'source_system', 'external_id', 'source_fingerprint', 'business_date',
        'document_kind', 'document_status', 'original_document', 'fiscal_period', 'sales_channel', 'region',
        'customer_key', 'customer_segment', 'customer_revision',
    ];

    /** @return HasMany<SaleLine, $this> */
    public function lines(): HasMany
    {
        return $this->hasMany(SaleLine::class, 'transaction_id');
    }

    /** @return BelongsTo<DataImport, $this> */
    public function dataImport(): BelongsTo
    {
        return $this->belongsTo(DataImport::class);
    }
}
