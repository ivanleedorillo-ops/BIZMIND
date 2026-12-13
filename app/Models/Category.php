<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

/** @property-read bool|null $has_sales */
class Category extends Model
{
    protected $fillable = ['name', 'name_key'];

    public static function keyFor(string $name): string
    {
        return hash('sha256', mb_strtolower(trim($name), 'UTF-8'));
    }

    /** @return HasMany<Product, $this> */
    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }
}
