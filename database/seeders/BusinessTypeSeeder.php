<?php

namespace Database\Seeders;

use App\Models\BusinessType;
use Illuminate\Database\Seeder;

class BusinessTypeSeeder extends Seeder
{
    public function run(): void
    {
        foreach (BusinessType::INITIAL_TYPES as $code => $name) {
            BusinessType::query()->updateOrCreate(['code' => $code], ['name' => $name]);
        }
    }
}
