<?php

namespace Database\Factories;

use App\Models\Business;
use App\Models\BusinessType;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Business> */
class BusinessFactory extends Factory
{
    public function definition(): array
    {
        return [
            'business_type_id' => fn () => BusinessType::query()->firstOrCreate(['code' => 'retail'], ['name' => 'Retail'])->id,
            'name' => fake()->company(),
            'currency_code' => 'SGD',
            'timezone' => 'Asia/Singapore',
        ];
    }
}
