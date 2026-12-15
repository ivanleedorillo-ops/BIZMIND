<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SalesSummary extends Model
{
    protected $fillable = [
        'business_id', 'data_import_id', 'source_system', 'dataset_type', 'granularity',
        'period_start', 'period_end', 'product_id', 'product_label', 'category_label',
        'units_sold', 'gross_revenue', 'discount_amount', 'net_revenue', 'total_cost',
        'source_row_number', 'record_fingerprint',
    ];

    /** @return BelongsTo<Business, $this> */
    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class);
    }

    /** @return BelongsTo<DataImport, $this> */
    public function dataImport(): BelongsTo
    {
        return $this->belongsTo(DataImport::class);
    }

    /** @return BelongsTo<Product, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
