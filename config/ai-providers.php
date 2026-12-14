<?php

return [
    'live_enabled' => env('BIZMIND_OPENAI_LIVE_ENABLED', false),
    'synthetic_business_id' => (int) env('BIZMIND_OPENAI_SYNTHETIC_BUSINESS_ID', 0),
    'live_ceiling' => [
        'run' => (int) env('BIZMIND_LIVE_RUN_MICROUSD', 0),
        'business_day' => (int) env('BIZMIND_LIVE_BUSINESS_DAY_MICROUSD', 0),
        'business_month' => (int) env('BIZMIND_LIVE_BUSINESS_MONTH_MICROUSD', 0),
        'platform_day' => (int) env('BIZMIND_LIVE_PLATFORM_DAY_MICROUSD', 0),
        'platform_month' => (int) env('BIZMIND_LIVE_PLATFORM_MONTH_MICROUSD', 0),
    ],
    'gemini_live_enabled' => env('BIZMIND_GEMINI_LIVE_ENABLED', false),
    'gemini_api_key' => env('GEMINI_API_KEY'),
    'gemini_model' => env('BIZMIND_GEMINI_MODEL', 'gemini-3.5-flash-lite'),
];
