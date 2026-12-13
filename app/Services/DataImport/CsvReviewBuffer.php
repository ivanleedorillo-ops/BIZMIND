<?php

namespace App\Services\DataImport;

use Generator;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use LogicException;

/** Scratch rows are inserted and removed inside the business import transaction. */
final class CsvReviewBuffer
{
    private readonly string $token;

    public function __construct(private readonly int $businessId)
    {
        if (DB::transactionLevel() === 0) {
            throw new LogicException('An import review requires a database transaction.');
        }
        $this->token = bin2hex(random_bytes(16));
    }

    private function query(): Builder
    {
        return DB::table('sales_import_review_rows')->where('business_id', $this->businessId)->where('batch_token', $this->token);
    }

    /** @param array<int, array<string, string|null>> $lines */
    public function insert(array $lines): void
    {
        $rows = [];
        foreach ($lines as $row => $line) {
            $rows[] = [
                'business_id' => $this->businessId, 'batch_token' => $this->token,
                'source_row' => $row, 'sku' => $line['sku'], 'sale_id' => $line['sale_id'],
                'payload' => json_encode($line, JSON_THROW_ON_ERROR),
            ];
        }
        foreach (array_chunk($rows, 125) as $chunk) {
            $this->query()->insert($chunk);
        }
    }

    /**
     * Never split a sale or SKU across batches, even if its rows were interleaved in the export.
     *
     * @param  'sale_id'|'sku'  $key
     * @return Generator<int, array{keys: list<string>, lines: Generator<int, array<string, string|null>>}>
     */
    public function batches(string $key): Generator
    {
        $after = '';
        while (true) {
            $counts = $this->query()->where($key, '>', $after)
                ->select($key)->selectRaw('COUNT(*) AS line_count')->groupBy($key)->orderBy($key)->limit(125)->get();
            if ($counts->isEmpty()) {
                return;
            }
            $keys = [];
            $size = 0;
            foreach ($counts as $group) {
                $size += (int) $group->line_count;
                if ($key === 'sale_id' && (int) $group->line_count > 20000) {
                    if ($keys !== []) {
                        break;
                    }
                    throw ValidationException::withMessages([
                        'file' => 'A single sale contains over 20,000 lines. Confirm the Sale ID mapping before importing.',
                    ]);
                }
                if ($key === 'sale_id' && $keys !== [] && $size > 2000) {
                    break;
                }
                $keys[] = $group->{$key};
            }
            $after = $keys[array_key_last($keys)];
            yield ['keys' => $keys, 'lines' => $this->rows($key, $keys)];
        }
    }

    /** @param list<string> $keys
     * @return Generator<int, array<string, string|null>>
     */
    private function rows(string $key, array $keys): Generator
    {
        foreach ($this->query()->whereIn($key, $keys)->lazyById(500, 'source_row') as $row) {
            yield $row->source_row => json_decode($row->payload, true, flags: JSON_THROW_ON_ERROR);
        }
    }

    public function close(): void
    {
        $this->query()->delete();
    }
}
