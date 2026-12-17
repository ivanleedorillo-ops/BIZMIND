<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SaleLine extends Model
{
    protected $table = 'transaction_items';

    public $timestamps = false;

    protected $fillable = [
        'business_id', 'product_id', 'external_line_id', 'source_row_number',
        'quantity', 'unit_price', 'line_discount', 'unit_cost',
        'reported_gross', 'reported_cogs', 'shipping',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:3',
            'unit_price' => 'decimal:4',
            'line_discount' => 'decimal:4',
            'unit_cost' => 'decimal:4',
            'reported_gross' => 'decimal:4',
            'reported_cogs' => 'decimal:4',
            'shipping' => 'decimal:4',
        ];
    }

    /** @return BelongsTo<Product, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }
}
