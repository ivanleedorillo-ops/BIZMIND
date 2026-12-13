<?php

$origins = env('REVERB_ALLOWED_ORIGINS', '127.0.0.1,localhost');
$allowedOrigins = is_string($origins) ? array_map('trim', explode(',', $origins)) : [];

return [
    'default' => 'reverb',
    'servers' => [
        'reverb' => [
            'host' => env('REVERB_SERVER_HOST', '127.0.0.1'),
            'port' => (int) env('REVERB_SERVER_PORT', 8080),
            'hostname' => env('REVERB_HOST', '127.0.0.1'),
            'options' => ['tls' => []],
            'max_request_size' => 10000,
            'scaling' => ['enabled' => false],
            'pulse_ingest_interval' => 15,
            'telescope_ingest_interval' => 15,
        ],
    ],
    'apps' => [
        'provider' => 'config',
        'apps' => [
            [
                'key' => env('REVERB_APP_KEY'),
                'secret' => env('REVERB_APP_SECRET'),
                'app_id' => env('REVERB_APP_ID'),
                'allowed_origins' => array_values(array_filter($allowedOrigins, fn (string $host) => $host !== '' && ! str_contains($host, '*'))),
                'ping_interval' => 30,
                'activity_timeout' => 15,
                'max_message_size' => 2048,
                'max_channels_per_connection' => 8,
                'accept_client_events_from' => 'none',
            ],
        ],
    ],
];
