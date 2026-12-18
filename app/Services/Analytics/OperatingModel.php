<?php

namespace App\Services\Analytics;

final class OperatingModel
{
    public const LABELS = [
        'physical_retail' => 'Physical retail', 'ecommerce' => 'E-commerce', 'wholesale' => 'Wholesale / B2B',
        'hospitality' => 'Hospitality', 'food_service' => 'Food service', 'equipment' => 'Equipment sales',
        'services' => 'Professional or maintenance services', 'hybrid' => 'Hybrid / multichannel',
    ];

    public static function describe(?string $configured, array $channels): array
    {
        $models = [];
        foreach ($channels as $channel) {
            $name = strtolower($channel);
            $model = match (true) {
                preg_match('/\b(online|e-?commerce|dtc|webshop|marketplace)\b/', $name) === 1 => 'ecommerce',
                preg_match('/\b(wholesale|b2b|corporate|distributor)\b/', $name) === 1 => 'wholesale',
                preg_match('/\b(hospitality|hotels?)\b/', $name) === 1 => 'hospitality',
                preg_match('/\b(restaurant|food.?service|catering)\b/', $name) === 1 => 'food_service',
                preg_match('/\b(maintenance|service contracts?|consulting|field services?)\b/', $name) === 1 => 'services',
                preg_match('/\b(equipment|machinery)\b/', $name) === 1 => 'equipment',
                preg_match('/\b(in.?store|physical|walk.?in|storefront|pos)\b/', $name) === 1 => 'physical_retail',
                default => null,
            };
            if ($model !== null) {
                $models[$model] = true;
            }
        }
        if (isset(self::LABELS[$configured ?? '']) && $configured !== 'hybrid') {
            $models[$configured] = true;
        }
        $observed = array_keys($models);
        $type = $configured ?? (count($observed) > 1 ? 'hybrid' : ($observed[0] ?? 'unverified'));

        return ['key' => $type, 'label' => self::LABELS[$type] ?? 'Operating model unverified',
            'basis' => $configured === null ? ($observed === [] ? 'unverified' : 'observed_channels') : 'business_profile',
            'channels' => $observed, 'storefront' => isset($models['physical_retail']),
        ];
    }
}
