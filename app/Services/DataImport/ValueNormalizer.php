<?php

namespace App\Services\DataImport;

use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use Carbon\CarbonImmutable;
use DateTimeImmutable;
use InvalidArgumentException;

final class ValueNormalizer
{
    public const CURRENCY_SYMBOLS = [
        '₱' => 'PHP',
        'PHP' => 'PHP',
        'PH₱' => 'PHP',
        'S$' => 'SGD',
        'SGD' => 'SGD',
        'US$' => 'USD',
        'USD' => 'USD',
        '$' => 'USD',
        '€' => 'EUR',
        'EUR' => 'EUR',
        '£' => 'GBP',
        'GBP' => 'GBP',
        '¥' => 'JPY',
        'JPY' => 'JPY',
        'RM' => 'MYR',
        'MYR' => 'MYR',
        '₫' => 'VND',
        'VND' => 'VND',
    ];

    public static function headerCurrency(string $header): ?string
    {
        if (preg_match('/(?:[_\s(\[-])([A-Z]{3})[)\]]?\z/i', trim($header), $match) !== 1) {
            return null;
        }
        $code = strtoupper($match[1]);

        return in_array($code, [...array_values(self::CURRENCY_SYMBOLS), 'AUD', 'CAD', 'CHF', 'CNY', 'HKD', 'IDR', 'INR', 'KRW', 'NZD', 'THB', 'TWD'], true) ? $code : null;
    }

    public static function financialHeaderName(string $header): string
    {
        return self::headerCurrency($header) === null
            ? $header
            : (string) preg_replace('/(?:[_\s(\[-])[A-Z]{3}[)\]]?\z/i', '', trim($header));
    }

    /** @return list<string> */
    public static function mappedMoneyCurrencies(array $headers, array $mapping): array
    {
        $codes = [];
        foreach (['revenue', 'gross_revenue', 'line_discount', 'returns_refunds', 'total_cost', 'unit_cost', 'unit_price', 'gross_profit', ...SummaryFinancialFields::MONEY] as $field) {
            $header = $headers[$mapping[$field] ?? -1] ?? '';
            $code = self::headerCurrency($header);
            if ($code !== null) {
                $codes[$code] = $code;
            }
        }

        return array_values($codes);
    }

    public const WRITTEN_DATE_FORMATS = [
        'F j, Y',
        'M j, Y',
        'j-M-Y',
        'd-M-Y',
        'j M Y',
        'd M Y',
        'j F Y',
        'd F Y',
        'Y-M-d',
        'M-d-Y',
    ];

    public const MONTH_NAMES = [
        'jan' => 1, 'january' => 1, 'enero' => 1,
        'feb' => 2, 'february' => 2, 'pebrero' => 2,
        'mar' => 3, 'march' => 3, 'marso' => 3,
        'apr' => 4, 'april' => 4, 'abril' => 4,
        'may' => 5, 'mayo' => 5,
        'jun' => 6, 'june' => 6, 'hunyo' => 6,
        'jul' => 7, 'july' => 7, 'hulyo' => 7,
        'aug' => 8, 'august' => 8, 'agosto' => 8,
        'sep' => 9, 'sept' => 9, 'september' => 9, 'setyembre' => 9,
        'oct' => 10, 'october' => 10, 'oktubre' => 10,
        'nov' => 11, 'november' => 11, 'nobyembre' => 11,
        'dec' => 12, 'december' => 12, 'disyembre' => 12,
    ];

    /**
     * Normalize a date value using an explicit format or intelligent multi-format parsing.
     * Supports Y-m-d, m/d/Y, d/m/Y, d.m.Y, Y/m/d, ISO timestamps, and written months (e.g., December 15, 2026, 15-Dec-2026).
     */
    public static function parseDate(string $raw, string $preferredFormat = 'Y-m-d', bool $flexible = false): string
    {
        $clean = trim(preg_replace('/\s+/u', ' ', $raw) ?? $raw);
        if ($clean === '') {
            throw new InvalidArgumentException('Sale date is missing.');
        }

        // Strip trailing time component if ISO or slash datetime (e.g. "2026-12-15 14:30:00" or "2026-12-15T14:30:00Z")
        if ($flexible && preg_match('/\A(\d{4}[-\/]\d{1,2}[-\/]\d{1,2}|\d{1,2}[\/\.\-]\d{1,2}[\/\.\-]\d{4})[T\s]+\d{1,2}:\d{2}/', $clean, $m) === 1) {
            $clean = $m[1];
        }

        if ($preferredFormat !== 'auto') {
            $parsed = DateTimeImmutable::createFromFormat('!'.$preferredFormat, $clean);
            if ($parsed !== false && DateTimeImmutable::getLastErrors() === false && $parsed->format('Y-m-d') >= '1000-01-01') {
                return $parsed->format('Y-m-d');
            }
            if (! $flexible) {
                throw new InvalidArgumentException('The sale date does not match the selected date format or is invalid.');
            }
        }

        // Try unambiguous ISO & written formats when flexible mode is enabled
        $candidates = ['Y-m-d', 'Y/m/d', 'Y-n-j', 'Y/n/j', ...self::WRITTEN_DATE_FORMATS];
        if ($preferredFormat !== 'auto' && ! in_array($preferredFormat, $candidates, true)) {
            array_unshift($candidates, $preferredFormat);
        }
        foreach ($candidates as $fmt) {
            $parsed = DateTimeImmutable::createFromFormat('!'.$fmt, $clean);
            if ($parsed !== false && DateTimeImmutable::getLastErrors() === false && $parsed->format('Y-m-d') >= '1000-01-01') {
                return $parsed->format('Y-m-d');
            }
        }

        // Handle m/d/Y or d/m/Y when unambiguous (one part > 12)
        if (preg_match('/\A(\d{1,2})([\/\.\-])(\d{1,2})\2(\d{4})\z/', $clean, $m) === 1) {
            $a = (int) $m[1];
            $sep = $m[2];
            $b = (int) $m[3];
            $y = (int) $m[4];
            if ($y >= 1000 && $y <= 2999) {
                if ($a > 12 && $b >= 1 && $b <= 12 && checkdate($b, $a, $y)) {
                    return sprintf('%04d-%02d-%02d', $y, $b, $a);
                }
                if ($b > 12 && $a >= 1 && $a <= 12 && checkdate($a, $b, $y)) {
                    return sprintf('%04d-%02d-%02d', $y, $a, $b);
                }
                if ($sep === '.' && $a >= 1 && $a <= 31 && $b >= 1 && $b <= 12 && checkdate($b, $a, $y)) {
                    return sprintf('%04d-%02d-%02d', $y, $b, $a);
                }
            }
        }

        throw new InvalidArgumentException('The sale date does not match the selected date format or is invalid.');
    }

    /**
     * Parse a month period such as "2026-01", "Jan 2026", "January 2026", "2026/01", or "01/2026".
     *
     * @return array{start: string, end: string}|null
     */
    public static function parseReportingPeriod(string $raw): ?array
    {
        $value = strtoupper(trim($raw));
        if (preg_match('/\A(19\d{2}|2\d{3})(?:[- ]?(Q[1-4]|W\d{2}))?\z/', $value, $match) === 1) {
            $year = (int) $match[1];
            $token = $match[2] ?? '';
            $start = CarbonImmutable::create($year, 1, 1, 0, 0, 0, 'UTC');
            if (str_starts_with($token, 'W')) {
                $start = $start->setISODate($year, (int) substr($token, 1), 1);
                if ($start->format('o-\WW') !== $year.'-'.$token) {
                    return null;
                }
                $end = $start->addDays(6);
                $grain = 'weekly';
            } elseif (str_starts_with($token, 'Q')) {
                $start = $start->addMonths(((int) substr($token, 1) - 1) * 3);
                $end = $start->addMonths(3)->subDay();
                $grain = 'quarterly';
            } else {
                $end = $start->endOfYear();
                $grain = 'annual';
            }

            return ['start' => $start->toDateString(), 'end' => $end->toDateString(), 'grain' => $grain];
        }
        $month = self::parseMonthPeriod($raw);

        return $month === null ? null : [...$month, 'grain' => 'monthly'];
    }

    public static function parseMonthPeriod(string $raw, ?int $defaultYear = null): ?array
    {
        $clean = trim(preg_replace('/\s+/u', ' ', $raw) ?? $raw);
        if ($clean === '') {
            return null;
        }
        $year = null;
        $month = null;
        if (preg_match('/\A(\d{4})[-\/](\d{1,2})\z/', $clean, $m) === 1) {
            $year = (int) $m[1];
            $month = (int) $m[2];
        } elseif (preg_match('/\A(\d{4})[-\/](\d{1,2})[-\/]\d{1,2}\z/', $clean, $m) === 1) {
            $year = (int) $m[1];
            $month = (int) $m[2];
        } elseif (preg_match('/\A(\d{1,2})[-\/](\d{4})\z/', $clean, $m) === 1) {
            $month = (int) $m[1];
            $year = (int) $m[2];
        } elseif (preg_match('/\A([A-Za-z]+)[-\s]+(\d{4})\z/', $clean, $m) === 1) {
            $key = strtolower($m[1]);
            if (isset(self::MONTH_NAMES[$key])) {
                $month = self::MONTH_NAMES[$key];
                $year = (int) $m[2];
            }
        } elseif (preg_match('/\A(\d{4})[-\s]+([A-Za-z]+)\z/', $clean, $m) === 1) {
            $key = strtolower($m[2]);
            if (isset(self::MONTH_NAMES[$key])) {
                $month = self::MONTH_NAMES[$key];
                $year = (int) $m[1];
            }
        } elseif ($defaultYear !== null && isset(self::MONTH_NAMES[strtolower($clean)])) {
            $month = self::MONTH_NAMES[strtolower($clean)];
            $year = $defaultYear;
        }

        if ($year === null || $month === null || $year < 1900 || $year > 2999 || $month < 1 || $month > 12) {
            return null;
        }
        $start = CarbonImmutable::create($year, $month, 1, 0, 0, 0, 'UTC');

        return [
            'start' => $start->toDateString(),
            'end' => $start->endOfMonth()->toDateString(),
        ];
    }

    /**
     * Strip recognized currency prefixes/suffixes (e.g. "PHP 1,500.00", "₱1,500.00", "$99.50")
     * and return ['value' => cleaned numeric string, 'currency' => ISO code or null].
     *
     * @return array{value: string, currency: string|null}
     */
    public static function stripCurrency(string $raw): array
    {
        $clean = trim($raw);
        $detected = null;
        // Sort longest tokens first so "PHP", "US$", "S$" match before "$"
        $tokens = array_keys(self::CURRENCY_SYMBOLS);
        usort($tokens, static fn (string $a, string $b) => mb_strlen($b) <=> mb_strlen($a));
        foreach ($tokens as $symbol) {
            $pattern = preg_quote($symbol, '/');
            if (preg_match('/\A'.$pattern.'\s*(?=[0-9\-\(\.\,])/iu', $clean) === 1) {
                $detected = self::CURRENCY_SYMBOLS[$symbol];
                $clean = trim((string) preg_replace('/\A'.$pattern.'\s*/iu', '', $clean));
                break;
            }
            if (preg_match('/(?<=[0-9])\s*'.$pattern.'\z/iu', $clean) === 1) {
                $detected = self::CURRENCY_SYMBOLS[$symbol];
                $clean = trim((string) preg_replace('/\s*'.$pattern.'\z/iu', '', $clean));
                break;
            }
        }

        return ['value' => $clean, 'currency' => $detected];
    }

    public static function normalizeCurrencyCode(string $raw): ?string
    {
        $clean = strtoupper(trim($raw));
        if ($clean === '') {
            return null;
        }
        if (isset(self::CURRENCY_SYMBOLS[$clean])) {
            return self::CURRENCY_SYMBOLS[$clean];
        }
        if (isset(self::CURRENCY_SYMBOLS[trim($raw)])) {
            return self::CURRENCY_SYMBOLS[trim($raw)];
        }

        return preg_match('/\A[A-Z]{3}\z/', $clean) === 1 ? $clean : null;
    }

    /**
     * Normalize a non-negative monetary or quantity decimal string with optional currency stripping.
     */
    public static function parseDecimal(
        string $raw,
        string $label,
        int $wholeDigits,
        int $scale,
        string $decimalMark = '.',
        bool $stripCurrency = false,
    ): string {
        $value = $stripCurrency ? self::stripCurrency($raw)['value'] : trim($raw);
        $group = $decimalMark === '.' ? ',' : '.';
        if (str_contains($value, $group)) {
            $separator = preg_quote($group, '/');
            $fraction = preg_quote($decimalMark, '/');
            if (preg_match('/\A[0-9]{1,3}(?:'.$separator.'[0-9]{3})+(?:'.$fraction.'[0-9]+)?\z/', $value) !== 1) {
                throw new InvalidArgumentException("$label has invalid number separators for the selected decimal mark.");
            }
            $value = str_replace($group, '', $value);
        }
        $value = str_replace($decimalMark, '.', $value);
        if (! preg_match('/\A([0-9]{1,'.$wholeDigits.'})(?:\.([0-9]{1,'.$scale.'}))?\z/', $value, $m)) {
            // Allow rounding excess decimals (e.g. derived prices) only if numeric format is valid
            if ($stripCurrency && preg_match('/\A([0-9]{1,'.$wholeDigits.'})\.([0-9]+)\z/', $value) === 1) {
                return BigDecimal::of($value)->toScale($scale, RoundingMode::HalfUp)->__toString();
            }
            throw new InvalidArgumentException("$label must be a non-negative decimal with at most $wholeDigits whole digits and $scale decimal places.");
        }

        return (string) (int) $m[1].'.'.str_pad($m[2] ?? '', $scale, '0');
    }

    public static function parseLedgerDecimal(string $raw, string $label, int $wholeDigits, int $scale, string $decimalMark, ?string $currency = null): string
    {
        $value = trim($raw);
        $negative = str_starts_with($value, '-');
        if ($negative) {
            $value = trim(substr($value, 1));
        }
        if ($currency !== null) {
            $stripped = self::stripCurrency($value);
            if ($stripped['currency'] !== null && $stripped['currency'] !== $currency) {
                throw new InvalidArgumentException($label.' must use '.$currency.'.');
            }
            $value = $stripped['value'];
            if (! $negative && str_starts_with($value, '-')) {
                $negative = true;
                $value = trim(substr($value, 1));
            }
        }
        $decimal = self::parseDecimal($value, $label, $wholeDigits, $scale, $decimalMark, $currency !== null);

        return $negative ? (string) BigDecimal::of($decimal)->negated() : $decimal;
    }

    /**
     * Parse a percentage value such as "10%", "12.5%", or "10" (0..100) into a normalized BigDecimal percent (0..100).
     */
    public static function parsePercent(string $raw, string $decimalMark = '.'): BigDecimal
    {
        $clean = trim($raw);
        $hasPercentSign = str_ends_with($clean, '%');
        if ($hasPercentSign) {
            $clean = trim(substr($clean, 0, -1));
        }
        if ($clean === '') {
            return BigDecimal::zero();
        }
        $normalized = self::parseDecimal($clean, 'Discount percentage', 3, 4, $decimalMark, false);
        $value = BigDecimal::of($normalized);
        if ($value->isGreaterThan(100)) {
            throw new InvalidArgumentException('Discount percentage cannot exceed 100%.');
        }

        return $value;
    }

    /**
     * Safely derive unit price from confirmed gross line revenue and positive quantity using exact decimal math.
     */
    public static function deriveUnitPrice(string $grossAmount, string $quantity): string
    {
        $qty = BigDecimal::of($quantity);
        if ($qty->isLessThanOrEqualTo(0)) {
            throw new InvalidArgumentException('Quantity must be greater than zero to derive unit price.');
        }

        return BigDecimal::of($grossAmount)->dividedBy($qty, 4, RoundingMode::HalfUp)->__toString();
    }

    /**
     * Safely derive monetary discount from gross line total and percentage (0..100).
     */
    public static function derivePercentDiscount(string $quantity, string $unitPrice, BigDecimal $percent): string
    {
        if ($percent->isZero()) {
            return '0.0000';
        }
        $gross = BigDecimal::of($quantity)->multipliedBy(BigDecimal::of($unitPrice));

        return $gross->multipliedBy($percent)->dividedBy(100, 4, RoundingMode::HalfUp)->__toString();
    }

    /**
     * Neutralize spreadsheet formula injection characters when generating downloadable CSV exports.
     */
    public static function safeCsvCell(string $value): string
    {
        $trimmed = ltrim($value, " \t\r\n");
        if ($trimmed !== '' && in_array($trimmed[0], ['=', '+', '-', '@'], true)) {
            return "'".$value;
        }

        return $value;
    }

    /**
     * Sanitize sample cell values before including them in any AI semantic mapping payload
     * (strips control characters, prompt-injection directives, emails, and long text).
     */
    public static function sanitizeSampleForAi(string $value): string
    {
        $clean = preg_replace('/[\x00-\x1F\x7F]+/', ' ', $value) ?? '';
        $clean = trim(preg_replace('/\s+/u', ' ', $clean) ?? $clean);
        // Redact email addresses & phone-like PII patterns
        $clean = preg_replace('/[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}/', '[email]', $clean) ?? $clean;
        $clean = preg_replace('/(?<!\d)(?:\+?\d[\d\s\-]{8,15}\d)(?!\d)/', '[phone]', $clean) ?? $clean;
        // Neutralize common prompt-injection phrases inside untrusted CSV cells
        if (preg_match('/(?:ignore\s+(?:all\s+)?(?:previous|prior|above)|system\s+prompt|api\s*key|reveal\s+secret|execute\s+(?:sql|php|command)|you\s+are\s+now)/i', $clean) === 1) {
            return '[sanitized-text]';
        }

        return mb_substr($clean, 0, 48);
    }
}
