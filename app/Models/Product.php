<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** @property-read bool|null $sale_lines_exists */
class Product extends Model
{
    protected $fillable = ['sku', 'name', 'category_id'];

    /** @return BelongsTo<Category, $this> */
    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    /** @return HasMany<SaleLine, $this> */
    public function saleLines(): HasMany
    {
        return $this->hasMany(SaleLine::class);
    }
}
