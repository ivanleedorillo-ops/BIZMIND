<?php

namespace App\Services\Providers;

use Illuminate\Http\Client\Response;

final class ProviderRetryAdvice
{
    public static function seconds(Response $response): ?int
    {
        $delays = [];
        $header = trim($response->header('Retry-After'));
        if (preg_match('/\A\d{1,10}\z/', $header) === 1) {
            $delays[] = (int) $header;
        } elseif ($header !== '' && preg_match('/GMT\z/i', $header) === 1 && ($timestamp = strtotime($header)) !== false) {
            $delays[] = max(0, $timestamp - now()->timestamp);
        }
        foreach ((array) $response->json('error.details', []) as $detail) {
            $delay = $detail['retryDelay'] ?? null;
            if (($detail['@type'] ?? null) === 'type.googleapis.com/google.rpc.RetryInfo'
                && is_string($delay) && preg_match('/\A\d{1,10}(?:\.\d{1,9})?s\z/', $delay) === 1) {
                $delays[] = (int) ceil((float) rtrim($delay, 's'));
            }
        }

        return $delays === [] ? null : min(2_147_483_647, max($delays));
    }
}
