<?php

namespace App\Services\Providers;

final class GeminiModels
{
    public const MAX_INPUT = 8000;

    public const DEFAULT_MODEL = 'gemini-3.5-flash-lite';

    public const MODELS = [
        'gemini-3.5-flash-lite' => [
            'label' => 'Gemini 3.5 Flash Lite (Free tier)',
            'reasoning' => [],
            'thinking_zero' => false,
            'free_tier' => true,
            'price_version' => 'gemini-free-2026-12',
            'input_nano' => 0,
            'output_nano' => 0,
        ],
        'gemini-3.5-flash' => [
            'label' => 'Gemini 3.5 Flash (Free tier)',
            'reasoning' => [],
            'thinking_zero' => false,
            'free_tier' => true,
            'price_version' => 'gemini-free-2026-12',
            'input_nano' => 0,
            'output_nano' => 0,
        ],
        'gemini-flash-lite-latest' => [
            'label' => 'Gemini Flash-Lite Latest (Free tier)',
            'reasoning' => [],
            'thinking_zero' => false,
            'free_tier' => true,
            'price_version' => 'gemini-free-2026-12',
            'input_nano' => 0,
            'output_nano' => 0,
        ],
        'gemini-flash-latest' => [
            'label' => 'Gemini Flash Latest (Free tier)',
            'reasoning' => [],
            'thinking_zero' => false,
            'free_tier' => true,
            'price_version' => 'gemini-free-2026-12',
            'input_nano' => 0,
            'output_nano' => 0,
        ],
        'gemini-2.5-flash' => [
            'label' => 'Gemini 2.5 Flash (Legacy)',
            'reasoning' => ['none', 'low', 'medium'],
            'thinking_zero' => true,
            'free_tier' => true,
            'price_version' => 'gemini-free-2026-12',
            'input_nano' => 0,
            'output_nano' => 0,
        ],
        'gemini-2.5-flash-lite' => [
            'label' => 'Gemini 2.5 Flash-Lite (Legacy)',
            'reasoning' => ['none', 'low', 'medium'],
            'thinking_zero' => true,
            'free_tier' => true,
            'price_version' => 'gemini-free-2026-12',
            'input_nano' => 0,
            'output_nano' => 0,
        ],
        'gemini-2.5-pro' => [
            'label' => 'Gemini 2.5 Pro',
            'reasoning' => ['low', 'medium'],
            'thinking_zero' => false,
            'free_tier' => false,
            'price_version' => 'gemini-pro-2026-12',
            'input_nano' => 1250,
            'output_nano' => 10000,
        ],
    ];
}
