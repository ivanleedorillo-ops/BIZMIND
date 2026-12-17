<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SalesSummary extends Model
{
    protected $fillable = [
        'business_id', 'data_import_id', 'source_system', 'dataset_type', 'granularity',
        'reporting_period_status', 'period_start', 'period_end', 'product_id', 'product_label',
        'category_label', 'currency_code', 'units_sold', 'gross_revenue', 'discount_amount',
        'sales_channel', 'reported_orders', 'returns_refunds', 'reported_financials',
        'net_revenue', 'total_cost', 'gross_profit', 'gross_margin_pct', 'avg_unit_revenue',
        'avg_unit_cost', 'source_row_number', 'record_fingerprint',
    ];

    /** @return array<string, string> */
    protected function casts(): array
    {
        return [
            'units_sold' => 'decimal:3',
            'gross_revenue' => 'decimal:4',
            'discount_amount' => 'decimal:4',
            'reported_orders' => 'integer',
            'returns_refunds' => 'decimal:4',
            'reported_financials' => 'array',
            'net_revenue' => 'decimal:4',
            'total_cost' => 'decimal:4',
            'gross_profit' => 'decimal:4',
            'gross_margin_pct' => 'decimal:2',
            'avg_unit_revenue' => 'decimal:4',
            'avg_unit_cost' => 'decimal:4',
        ];
    }

    public function isUndated(): bool
    {
        return $this->period_start === null
            || $this->period_end === null
            || $this->reporting_period_status === 'undated'
            || $this->granularity === 'product';
    }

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
