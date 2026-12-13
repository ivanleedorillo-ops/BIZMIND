<?php

namespace App\Services\Providers;

final class OpenAiModels
{
    public const MAX_INPUT = 4000;

    public const MODELS = [
        'gpt-6-luna' => [
            'label' => 'GPT-6 Luna',
            'reasoning' => ['none', 'low', 'medium'],
            'price_version' => 'luna-standard-2026-12-12',
            'input_nano' => 125,
            'output_nano' => 500,
        ],
        'gpt-4.1-mini-2025-04-14' => [
            'label' => 'GPT-4.1 mini (2025-04-14)',
            'reasoning' => [],
            'price_version' => '41-mini-2026-12-12',
            'input_nano' => 400,
            'output_nano' => 1600,
        ],
    ];
}
