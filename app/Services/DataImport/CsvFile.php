<?php

namespace App\Services\DataImport;

use Generator;
use Illuminate\Validation\ValidationException;

final readonly class CsvFile
{
    public const DELIMITERS = [',', ';', "\t", '|'];

    public const ENCODINGS = ['UTF-8', 'UTF-16LE', 'UTF-16BE', 'Windows-1252'];

    private const MAX_RECORD_BYTES = 1048576;

    private const MAX_COLUMNS = 256;

    /**
     * @param  list<string>  $headers
     * @param  array{delimiter: string, encoding: string, skip_rows: int, has_header: bool}  $layout
     */
    private function __construct(public array $headers, public array $layout, private string $path) {}

    public static function maxUploadKilobytes(): int
    {
        $limit = config()->integer('sales-imports.max_upload_kib');
        $uploadBytes = ini_parse_quantity((string) ini_get('upload_max_filesize'));
        $requestBytes = ini_parse_quantity((string) ini_get('post_max_size'));
        if ($uploadBytes > 0) {
            $limit = min($limit, intdiv($uploadBytes, 1024));
        }
        if ($requestBytes > 0) {
            $limit = min($limit, intdiv($requestBytes, 1024) - 64);
        }

        return max(1, $limit);
    }

    public static function sizeError(): string
    {
        return 'The file exceeds this server\'s '.(self::maxUploadKilobytes() / 1024).' MiB upload limit. Split the export between complete sales and upload each part.';
    }

    /** @param array{delimiter?: string, encoding?: string, skip_rows?: int, has_header?: bool} $options */
    public static function open(string $path, array $options = []): self
    {
        $probe = fopen($path, 'rb');
        if ($probe === false) {
            throw ValidationException::withMessages(['file' => 'The uploaded file could not be opened.']);
        }
        try {
            $encoding = $options['encoding'] ?? self::detectEncoding($probe);
        } finally {
            fclose($probe);
        }
        $layout = [
            'delimiter' => $options['delimiter'] ?? ',',
            'encoding' => $encoding,
            'skip_rows' => (int) ($options['skip_rows'] ?? 0),
            'has_header' => (bool) ($options['has_header'] ?? true),
            'trailing_delimiter' => false,
        ];
        $records = self::records($path, $encoding);
        self::skip($records, $layout['skip_rows']);
        while ($records->valid() && trim($records->current()) === '') {
            $layout['skip_rows']++;
            $records->next();
        }
        if ($records->valid() && preg_match('/\Asep=([,;|\t])\z/i', $records->current(), $hint)) {
            $layout['skip_rows']++;
            $records->next();
            $layout['delimiter'] = $options['delimiter'] ?? $hint[1];
        } else {
            // Auto-detect introductory title/notes lines before the actual header row
            // when the caller did not specify skip_rows explicitly.
            $explicitSkip = isset($options['skip_rows']) && (int) $options['skip_rows'] > 0;
            $explicitDelimiter = isset($options['delimiter']);
            if ($records->valid() && ! $explicitSkip && $layout['has_header']) {
                $buffered = [];
                $probeCount = 0;
                while ($records->valid() && $probeCount < 10) {
                    $buffered[] = $records->current();
                    $records->next();
                    $probeCount++;
                }
                $detectedDelimiter = $explicitDelimiter
                    ? $layout['delimiter']
                    : self::detectDelimiterAcross($buffered);
                $headerOffset = self::detectHeaderOffset($buffered, $detectedDelimiter);
                $layout['delimiter'] = $detectedDelimiter;
                $layout['skip_rows'] += $headerOffset;
                $records = self::records($path, $encoding);
                self::skip($records, $layout['skip_rows']);
            } elseif ($records->valid() && ! $explicitDelimiter) {
                $layout['delimiter'] = self::detectDelimiter($records->current());
            }
        }

        $first = $records->valid() ? self::cells($records->current(), $layout['delimiter']) : null;
        if ($first !== null && count($first) > 1 && end($first) === '') {
            $trimmed = $first;
            while (count($trimmed) > 1 && end($trimmed) === '') {
                array_pop($trimmed);
            }
            if (count($trimmed) < count($first)) {
                $first = $trimmed;
                $layout['trailing_delimiter'] = true;
            }
        }
        $headers = $layout['has_header'] || $first === null ? $first : array_map(
            static fn (int $index) => 'Column '.($index + 1),
            array_keys($first),
        );
        if ($headers === null || count($headers) > self::MAX_COLUMNS
            || in_array('', $headers, true)
            || array_filter($headers, fn (string $header) => mb_strlen($header) > 120) !== []
            || count(array_unique(array_map(mb_strtolower(...), $headers))) !== count($headers)) {
            throw ValidationException::withMessages(['file' => 'Use unique, non-empty column names. For a headerless export, turn off First row contains column names in File format.']);
        }

        return new self($headers, $layout, $path);
    }

    /** @param resource $stream */
    private static function detectEncoding($stream): string
    {
        $prefix = fread($stream, 3) ?: '';
        $explicit = match (true) {
            str_starts_with($prefix, "\xFF\xFE") => 'UTF-16LE',
            str_starts_with($prefix, "\xFE\xFF") => 'UTF-16BE',
            $prefix === "\xEF\xBB\xBF" => 'UTF-8',
            default => null,
        };
        if ($explicit !== null) {
            return $explicit;
        }

        rewind($stream);
        $legacy = false;
        $unicode = false;
        foreach (self::physicalLines($stream) as $line) {
            if (preg_match('/[\x80-\xFF]/', $line) !== 1) {
                continue;
            }
            if (mb_check_encoding($line, 'UTF-8')) {
                $unicode = true;
            } elseif (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F\x81\x8D\x8F\x90\x9D]/', $line) === 1) {
                return 'UTF-8';
            } else {
                $legacy = true;
            }
            if ($unicode && $legacy) {
                return 'UTF-8';
            }
        }

        return $legacy ? 'Windows-1252' : 'UTF-8';
    }

    /** @return Generator<int, list<string>|null> */
    public function rows(): Generator
    {
        $records = self::records($this->path, $this->layout['encoding']);
        self::skip($records, $this->layout['skip_rows'] + (int) $this->layout['has_header']);
        $expected = count($this->headers);
        while ($records->valid()) {
            $row = $records->key();
            $record = $records->current();
            if (trim($record) !== '') {
                $cells = self::cells($record, $this->layout['delimiter']);
                if ($cells !== null) {
                    // Skip rows consisting exclusively of empty cells / delimiters (e.g. ",,,")
                    if (array_filter($cells, static fn (string $v) => $v !== '') === []) {
                        $records->next();

                        continue;
                    }
                    // Trim trailing empty cells caused by trailing delimiter
                    while (count($cells) > $expected && end($cells) === '') {
                        array_pop($cells);
                    }
                }
                yield $row => $cells !== null && count($cells) === $expected ? $cells : null;
            }
            $records->next();
        }
    }

    /** @param list<string> $cells */
    public static function isSummaryRow(array $cells): bool
    {
        $nonEmpty = array_values(array_filter($cells, static fn (string $v) => $v !== ''));
        if ($nonEmpty === []) {
            return false;
        }
        $first = mb_strtolower(trim($nonEmpty[0]));

        return preg_match('/\A(?:grand\s+total|sub\s*-?\s*total|overall\s+total|total(?:\s+sales|\s+revenue|\s+amount)?|summary|kabuuan)\s*:?\z/u', $first) === 1;
    }

    /**
     * @param  list<string>  $cells
     * @param  list<string>  $headers
     */
    public static function isRepeatedHeader(array $cells, array $headers): bool
    {
        if (count($cells) !== count($headers) || $headers === []) {
            return false;
        }
        $matches = 0;
        foreach ($headers as $index => $header) {
            if (mb_strtolower(trim($cells[$index])) === mb_strtolower(trim($header))) {
                $matches++;
            }
        }

        return $matches >= max(2, (int) ceil(count($headers) * 0.8));
    }

    /** @param list<string> $sample */
    private static function detectDelimiterAcross(array $sample): string
    {
        $best = ',';
        $bestScore = -1;
        foreach (self::DELIMITERS as $delimiter) {
            $widths = [];
            foreach ($sample as $line) {
                if (trim($line) === '') {
                    continue;
                }
                $parsed = self::cells($line, $delimiter);
                if ($parsed !== null) {
                    while (count($parsed) > 1 && end($parsed) === '') {
                        array_pop($parsed);
                    }
                    if (count($parsed) >= 2) {
                        $widths[] = count($parsed);
                    }
                }
            }
            if ($widths === []) {
                continue;
            }
            $freq = array_count_values($widths);
            arsort($freq);
            $modeWidth = (int) array_key_first($freq);
            $consistency = $freq[$modeWidth];
            $score = $consistency * 100 + $modeWidth;
            if ($score > $bestScore) {
                $bestScore = $score;
                $best = $delimiter;
            }
        }

        return $best;
    }

    /** @param list<string> $sample */
    private static function detectHeaderOffset(array $sample, string $delimiter): int
    {
        if (count($sample) < 2) {
            return 0;
        }
        $widths = [];
        foreach ($sample as $index => $line) {
            if (trim($line) === '') {
                $widths[$index] = 0;

                continue;
            }
            $parsed = self::cells($line, $delimiter);
            if ($parsed === null) {
                $widths[$index] = 0;

                continue;
            }
            while (count($parsed) > 1 && end($parsed) === '') {
                array_pop($parsed);
            }
            $widths[$index] = count($parsed);
        }
        $firstWidth = $widths[0] ?? 0;
        if ($firstWidth >= 2) {
            return 0;
        }
        $maxWidth = max($widths);
        if ($maxWidth < 2) {
            return 0;
        }
        foreach ($widths as $index => $width) {
            if ($width >= 2 && $width === $maxWidth) {
                return $index;
            }
        }

        return 0;
    }

    private static function skip(Generator $records, int $count): void
    {
        $records->valid();
        for ($index = 0; $index < $count && $records->valid(); $index++) {
            $records->next();
        }
    }

    private static function detectDelimiter(string $record): string
    {
        $best = ',';
        $columns = 0;
        foreach (self::DELIMITERS as $delimiter) {
            $width = count(self::cells($record, $delimiter) ?? []);
            if ($width > $columns) {
                $best = $delimiter;
                $columns = $width;
            }
        }

        return $best;
    }

    /** @return list<string>|null */
    private static function cells(string $record, string $delimiter): ?array
    {
        $separator = preg_quote($delimiter, '/');
        $field = '(?:"(?:[^"]++|"")*+"|[^"'.$separator.']*+)';
        if (preg_match('/\A'.$field.'(?:'.$separator.$field.')*\z/', $record) !== 1) {
            return null;
        }

        return array_map(fn (?string $value) => trim($value ?? ''), str_getcsv($record, $delimiter, '"', ''));
    }

    /** @return Generator<int, string> */
    private static function records(string $path, string $encoding): Generator
    {
        $stream = fopen($path, 'rb');
        if ($stream === false) {
            throw ValidationException::withMessages(['file' => 'The private sales file is unavailable. Upload it again.']);
        }
        try {
            $prefix = fread($stream, 3);
            $bomBytes = match (true) {
                $encoding === 'UTF-8' && $prefix === "\xEF\xBB\xBF" => 3,
                $encoding === 'UTF-16LE' && str_starts_with($prefix ?: '', "\xFF\xFE") => 2,
                $encoding === 'UTF-16BE' && str_starts_with($prefix ?: '', "\xFE\xFF") => 2,
                default => 0,
            };
            fseek($stream, $bomBytes);
            if ($encoding !== 'UTF-8' && stream_filter_append($stream, 'convert.iconv.'.$encoding.'/UTF-8', STREAM_FILTER_READ) === false) {
                throw ValidationException::withMessages(['file' => 'This server could not read the selected text encoding.']);
            }

            $line = $start = 1;
            $record = '';
            $quoted = false;
            foreach (self::physicalLines($stream) as $text) {
                $text = rtrim($text, "\r\n");
                if (! mb_check_encoding($text, 'UTF-8') || preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/', $text)) {
                    throw ValidationException::withMessages(['file' => 'Check the file encoding or export as plain UTF-8. Binary data and control characters cannot be imported.']);
                }
                $record .= ($quoted ? "\n" : '').$text;
                $quoted = $quoted !== (substr_count($text, '"') % 2 === 1);
                if (strlen($record) > self::MAX_RECORD_BYTES) {
                    throw ValidationException::withMessages(['file' => 'A CSV record exceeds 1 MiB. Check the quoting and size of the cells near line '.$start.'.']);
                }
                if (! $quoted) {
                    yield $start => $record;
                    $record = '';
                    $start = $line + 1;
                }
                $line++;
            }
            if ($record !== '') {
                yield $start => $record;
            }
        } finally {
            fclose($stream);
        }
    }

    /** @param resource $stream
     * @return Generator<int, string>
     */
    private static function physicalLines($stream): Generator
    {
        $pending = '';
        try {
            while (! feof($stream)) {
                $chunk = fread($stream, 65536);
                if ($chunk === false) {
                    throw ValidationException::withMessages(['file' => 'Select the correct text encoding in File format and upload again.']);
                }
                $text = $pending.$chunk;
                $length = strlen($text);
                $offset = 0;
                while (preg_match('/\r\n|\n|\r(?!\z)/', $text, $match, PREG_OFFSET_CAPTURE, $offset) === 1) {
                    $end = $match[0][1] + strlen($match[0][0]);
                    yield substr($text, $offset, $end - $offset);
                    $offset = $end;
                    if ($offset === $length) {
                        break;
                    }
                }
                $pending = substr($text, $offset);
                if (strlen($pending) > self::MAX_RECORD_BYTES) {
                    throw ValidationException::withMessages(['file' => 'A line in this CSV is larger than 1 MiB.']);
                }
            }
        } catch (\ErrorException) {
            throw ValidationException::withMessages(['file' => 'Select the correct text encoding in File format and upload again.']);
        }

        if ($pending !== '') {
            yield $pending;
        }
    }
}
