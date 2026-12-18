<?php

namespace App\Services\DataImport;

use Illuminate\Support\Str;

final class CustomerFields
{
    public const ALIASES = [
        'customer_id' => ['customerid', 'accountid', 'clientid', 'buyerid', 'customeraccount', 'customeraccountid', 'accountnumber', 'customernumber', 'clientnumber', 'customerkey', 'customerreference', 'customerref'],
        'customer_segment' => ['customersegment', 'accountsegment', 'clientsegment', 'buyersector', 'customertype', 'customergroup', 'customerclass'],
    ];

    public static function column(string $header): ?string
    {
        $key = (string) preg_replace('/[^a-z0-9]/', '', strtolower($header));
        foreach (self::ALIASES as $field => $aliases) {
            if (in_array($key, $aliases, true)) {
                return $field;
            }
        }

        return null;
    }

    public static function personalColumn(string $header): bool
    {
        $words = preg_replace('/(?<=[a-z])(?=[A-Z])|[_-]+/', ' ', $header);

        return self::column($header) !== null
            || preg_match('/\b(customer|buyer|client|recipient|contact|email|phone|telephone|address|postcode|zip)\b/i', (string) $words) === 1;
    }

    public static function key(int $businessId, string $source, string $identifier): ?string
    {
        $identifier = trim($identifier);
        if ($identifier === '') {
            return null;
        }

        return hash_hmac('sha256', json_encode(['customer:v1', $businessId, $source, $identifier], JSON_THROW_ON_ERROR), (string) config('app.key'));
    }

    public static function label(string $key): string
    {
        return 'Account '.strtoupper(substr($key, 0, 12));
    }

    public static function segment(string $value): ?string
    {
        $value = Str::squish($value);

        return $value !== '' && preg_match('/\A[\p{L}\p{N} &\/().,_-]{1,80}\z/u', $value) === 1 ? $value : null;
    }
}
