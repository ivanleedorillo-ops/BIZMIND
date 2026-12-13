<?php

return [
    'enabled' => (bool) env('BIZMIND_HQ_ENABLED', true),
    'realtime' => (bool) env('BIZMIND_HQ_REALTIME', false),
    'socket' => [
        'host' => env('BIZMIND_HQ_SOCKET_HOST', env('REVERB_HOST', '127.0.0.1')),
        'port' => (int) env('BIZMIND_HQ_SOCKET_PORT', env('REVERB_PORT', 8080)),
        'scheme' => env('BIZMIND_HQ_SOCKET_SCHEME', env('REVERB_SCHEME', 'http')),
    ],
];
