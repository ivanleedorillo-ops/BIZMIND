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
            $prefix = fread($probe, 3);
        } finally {
            fclose($probe);
        }
        $encoding = $options['encoding'] ?? match (true) {
            str_starts_with($prefix ?: '', "\xFF\xFE") => 'UTF-16LE',
            str_starts_with($prefix ?: '', "\xFE\xFF") => 'UTF-16BE',
            default => 'UTF-8',
        };
        $layout = [
            'delimiter' => $options['delimiter'] ?? ',',
            'encoding' => $encoding,
            'skip_rows' => (int) ($options['skip_rows'] ?? 0),
            'has_header' => (bool) ($options['has_header'] ?? true),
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
        } elseif ($records->valid() && ! isset($options['delimiter'])) {
            $layout['delimiter'] = self::detectDelimiter($records->current());
        }

        $first = $records->valid() ? self::cells($records->current(), $layout['delimiter']) : null;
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

    /** @return Generator<int, list<string>|null> */
    public function rows(): Generator
    {
        $records = self::records($this->path, $this->layout['encoding']);
        self::skip($records, $this->layout['skip_rows'] + (int) $this->layout['has_header']);
        while ($records->valid()) {
            $row = $records->key();
            $record = $records->current();
            if (trim($record) !== '') {
                $cells = self::cells($record, $this->layout['delimiter']);
                yield $row => $cells !== null && count($cells) === count($this->headers) ? $cells : null;
            }
            $records->next();
        }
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
