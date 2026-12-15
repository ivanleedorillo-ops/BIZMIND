<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ProductNameAlias extends Model
{
    protected $fillable = [
        'business_id', 'product_id', 'normalized_name', 'original_name', 'source_barcode', 'is_synthetic_sku',
    ];

    protected function casts(): array
    {
        return [
            'is_synthetic_sku' => 'boolean',
        ];
    }

    /** @return BelongsTo<Business, $this> */
    public function business(): BelongsTo
    {
        return $this->belongsTo(Business::class);
    }

    /** @return BelongsTo<Product, $this> */
    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public static function normalize(string $name): string
    {
        $clean = preg_replace('/\s+/u', ' ', mb_strtolower(trim($name))) ?? '';

        return mb_substr($clean, 0, 160);
    }
}
