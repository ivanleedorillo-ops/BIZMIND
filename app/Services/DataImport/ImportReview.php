<?php

namespace App\Services\DataImport;

use App\Models\Business;
use App\Models\Sale;
use DateTimeImmutable;
use InvalidArgumentException;

/**
 * @phpstan-type Line array{sale_id: string, line_id: string, sale_date: string, sku: string, quantity: string, unit_price: string, line_discount: string, unit_cost: string|null, product_name: string, category: string}
 * @phpstan-type Group array{external_id: string, date: string, first_row: int, lines: array<int, Line>, canonical: array<int|string, list<string|null>>}
 * @phpstan-type CommitGroup array{external_id: string, date: string, fingerprint: string, lines: array<int, Line>}
 * @phpstan-type ProductDeclaration array{sku: string, name: string, category: string}
 * @phpstan-type Summary array{rows: int, new_sales: int, new_lines: int, duplicate_sales: int, duplicate_lines: int, repeated_rows: int, error_count: int, errors: list<array{row: int, message: string}>, sample: list<array{row: int, sale_id: string, sku: string, quantity: string, unit_price: string, line_discount: string, unit_cost: string|null}>}
 */
final class ImportReview
{
    /**
     * The save callbacks run only during commit, within its transaction.
     *
     * @param  (callable(array<int|string, ProductDeclaration>): void)|null  $saveProducts
     * @param  (callable(list<CommitGroup>): void)|null  $saveSales
     * @return Summary
     */
    public function inspect(
        Business $business,
        CsvFile $csv,
        ImportOptions $options,
        ?callable $saveProducts = null,
        ?callable $saveSales = null,
    ): array {
        $buffer = new CsvReviewBuffer($business->id);
        try {
            return $this->review($business, $csv, $options, $buffer, $saveProducts, $saveSales);
        } finally {
            $buffer->close();
        }
    }

    /**
     * @param  (callable(array<int|string, ProductDeclaration>): void)|null  $saveProducts
     * @param  (callable(list<CommitGroup>): void)|null  $saveSales
     * @return Summary
     */
    private function review(
        Business $business,
        CsvFile $csv,
        ImportOptions $options,
        CsvReviewBuffer $buffer,
        ?callable $saveProducts,
        ?callable $saveSales,
    ): array {
        $lines = [];
        $errors = [];
        $rowCount = $errorCount = 0;
        $addError = static function (int $row, string $message) use (&$errors, &$errorCount): void {
            $errorCount++;
            if (count($errors) < 60) {
                $errors[] = ['row' => $row, 'message' => $message];
            }
        };

        foreach ($csv->rows() as $row => $cells) {
            $rowCount++;
            if ($cells === null) {
                $addError($row, 'Check the column count and CSV quoting on this record.');

                continue;
            }
            try {
                $lines[$row] = $this->normalize($cells, $options, $business->currency_code);
            } catch (InvalidArgumentException $error) {
                $addError($row, $error->getMessage());
            }
            if (count($lines) === 200) {
                $buffer->insert($lines);
                $lines = [];
            }
        }
        $buffer->insert($lines);

        foreach ($buffer->batches('sku') as $batch) {
            $products = $this->reviewProducts($business, $batch['lines'], $batch['keys'], $options, $addError);
            if ($errorCount === 0 && $saveProducts !== null) {
                $saveProducts($products);
            }
        }

        $newSales = $newLines = $duplicateSales = $duplicateLines = $repeatedRows = 0;
        $sample = [];
        foreach ($buffer->batches('sale_id') as $batch) {
            [$groups, $repeated] = $this->groupSales($batch['lines'], $addError);
            $repeatedRows += $repeated;
            $existing = $business->sales()->where('source_system', $options->source)
                ->whereIn('external_id', array_column($groups, 'external_id'))
                ->get(['external_id', 'source_fingerprint'])
                ->mapWithKeys(fn (Sale $sale) => [$sale->external_id => $sale->source_fingerprint])->all();

            $pending = [];
            foreach ($groups as $group) {
                $fingerprint = hash('sha256', json_encode([$group['date'], $group['canonical']], JSON_THROW_ON_ERROR));
                $stored = $existing[$group['external_id']] ?? null;
                if ($stored !== null) {
                    if (hash_equals($stored, $fingerprint)) {
                        $duplicateSales++;
                        $duplicateLines += count($group['lines']);
                    } else {
                        $addError($group['first_row'], 'This sale ID already exists for this source with different data. Include the complete sale and check its values.');
                    }

                    continue;
                }

                $newSales++;
                $newLines += count($group['lines']);
                $pending[] = [
                    'external_id' => $group['external_id'], 'date' => $group['date'],
                    'fingerprint' => $fingerprint, 'lines' => $group['lines'],
                ];
                foreach ($group['lines'] as $row => $line) {
                    if (count($sample) === 12 && $row >= max(array_keys($sample))) {
                        continue;
                    }
                    $sample[$row] = [
                        'row' => $row, 'sale_id' => $line['sale_id'], 'sku' => $line['sku'],
                        'quantity' => $line['quantity'], 'unit_price' => $line['unit_price'],
                        'line_discount' => $line['line_discount'], 'unit_cost' => $line['unit_cost'],
                    ];
                    if (count($sample) > 12) {
                        unset($sample[max(array_keys($sample))]);
                    }
                }
            }
            if ($errorCount === 0 && $saveSales !== null) {
                $saveSales($pending);
            }
        }
        ksort($sample, SORT_NUMERIC);
        usort($errors, fn (array $a, array $b) => $a['row'] <=> $b['row']);

        return [
            'rows' => $rowCount, 'new_sales' => $newSales, 'new_lines' => $newLines,
            'duplicate_sales' => $duplicateSales, 'duplicate_lines' => $duplicateLines, 'repeated_rows' => $repeatedRows,
            'error_count' => $errorCount, 'errors' => $errors, 'sample' => array_values($sample),
        ];
    }

    /** @param list<string> $cells
     * @return Line
     */
    private function normalize(array $cells, ImportOptions $options, string $currency): array
    {
        $get = function (string $field) use ($cells, $options): string {
            $column = $options->columns[$field] ?? null;

            return $column === null ? '' : ($cells[$column] ?? '');
        };

        foreach (['sale_id', 'line_id', 'sku'] as $field) {
            if ($field === 'line_id' && $options->oneLinePerSale) {
                continue;
            }
            if (! preg_match(ImportOptions::IDENTIFIER, $get($field))) {
                throw new InvalidArgumentException(ImportOptions::FIELDS[$field].' must contain 1 to 64 letters, digits or supported punctuation.');
            }
        }

        $rawDate = $get('sale_date');
        $format = $options->dateFormat;
        $parsed = DateTimeImmutable::createFromFormat('!'.$format, $rawDate);
        if ($parsed === false || DateTimeImmutable::getLastErrors() !== false
            || $parsed->format('Y-m-d') < '1000-01-01') {
            throw new InvalidArgumentException('The sale date does not match the selected date format or is invalid.');
        }
        $date = $parsed->format('Y-m-d');
        if ($options->coverageStart !== null && $options->coverageEnd !== null
            && ($date < $options->coverageStart || $date > $options->coverageEnd)) {
            throw new InvalidArgumentException('The sale date is outside the confirmed coverage interval.');
        }
        if (($options->columns['currency'] ?? null) !== null && strtoupper($get('currency')) !== $currency) {
            throw new InvalidArgumentException('The row currency must match the business base currency.');
        }

        $quantity = $this->decimal($get('quantity'), 'Quantity', 6, 3, $options->decimalMark);
        $price = $this->decimal($get('unit_price'), 'Unit price', 5, 4, $options->decimalMark);
        $discount = $this->decimal($get('line_discount') === '' ? '0' : $get('line_discount'), 'Line discount', 11, 4, $options->decimalMark);
        $cost = $get('unit_cost') === '' ? null : $this->decimal($get('unit_cost'), 'Unit cost', 5, 4, $options->decimalMark);
        $unitsScaled = (int) str_replace('.', '', $quantity);
        $priceScaled = (int) str_replace('.', '', $price);
        $discountScaled = (int) str_replace('.', '', $discount) * 1000;

        if ($unitsScaled === 0) {
            throw new InvalidArgumentException('Quantity must be greater than zero.');
        }
        if ($discountScaled > $unitsScaled * $priceScaled) {
            throw new InvalidArgumentException('Line discount cannot exceed quantity × unit price.');
        }

        $name = preg_replace('/\s+/u', ' ', $get('product_name')) ?? '';
        $category = preg_replace('/\s+/u', ' ', $get('category')) ?? '';
        if (mb_strlen($name) > 120 || mb_strlen($category) > 120) {
            throw new InvalidArgumentException('Product and category names may contain up to 120 characters.');
        }

        return [
            'sale_id' => strtoupper($get('sale_id')), 'line_id' => $options->oneLinePerSale ? '1' : strtoupper($get('line_id')),
            'sale_date' => $date, 'sku' => strtoupper($get('sku')), 'quantity' => $quantity,
            'unit_price' => $price, 'line_discount' => $discount, 'unit_cost' => $cost,
            'product_name' => $name, 'category' => $category,
        ];
    }

    private function decimal(string $value, string $label, int $wholeDigits, int $scale, string $mark): string
    {
        $group = $mark === '.' ? ',' : '.';
        if (str_contains($value, $group)) {
            $separator = preg_quote($group, '/');
            $fraction = preg_quote($mark, '/');
            if (preg_match('/\A[0-9]{1,3}(?:'.$separator.'[0-9]{3})+(?:'.$fraction.'[0-9]+)?\z/', $value) !== 1) {
                throw new InvalidArgumentException("$label has invalid number separators for the selected decimal mark.");
            }
            $value = str_replace($group, '', $value);
        }
        $value = str_replace($mark, '.', $value);
        if (! preg_match('/\A([0-9]{1,'.$wholeDigits.'})(?:\.([0-9]{1,'.$scale.'}))?\z/', $value, $m)) {
            throw new InvalidArgumentException("$label must be a non-negative decimal with at most $wholeDigits whole digits and $scale decimal places.");
        }

        return (string) (int) $m[1].'.'.str_pad($m[2] ?? '', $scale, '0');
    }

    /**
     * @param  iterable<int, Line>  $lines
     * @param  callable(int, string): void  $addError
     * @param  list<string>  $skus
     * @return array<int|string, ProductDeclaration>
     */
    private function reviewProducts(Business $business, iterable $lines, array $skus, ImportOptions $options, callable $addError): array
    {
        $existing = array_fill_keys($business->products()->whereIn('sku', $skus)->pluck('sku')->all(), true);
        $firstRows = [];
        $products = [];
        foreach ($lines as $row => $line) {
            $sku = $line['sku'];
            if (isset($existing[$sku])) {
                continue;
            }
            if (! $options->createProducts) {
                $addError($row, 'The SKU is missing from the catalog. Add it or enable product creation and map a product name.');

                continue;
            }

            $firstRows[$sku] ??= $row;
            $product = $products[$sku] ?? ['sku' => $sku, 'name' => '', 'category' => ''];
            foreach (['product_name' => 'name', 'category' => 'category'] as $field => $attribute) {
                $incoming = $line[$field];
                if ($incoming === '') {
                    continue;
                }
                if ($product[$attribute] === '') {
                    $product[$attribute] = $incoming;
                } elseif ($product[$attribute] !== $incoming) {
                    $addError($row, 'Use a consistent product name and category for each new SKU.');
                }
            }
            $products[$sku] = $product;
        }

        foreach ($products as $sku => $product) {
            if ($product['name'] === '') {
                $addError($firstRows[$sku], 'Each new SKU needs a product name in the mapped CSV column.');
            }
        }

        return $products;
    }

    /**
     * @param  iterable<int, Line>  $lines
     * @param  callable(int, string): void  $addError
     * @return array{array<int|string, Group>, int}
     */
    private function groupSales(iterable $lines, callable $addError): array
    {
        $groups = [];
        $repeated = 0;

        foreach ($lines as $row => $line) {
            $id = $line['sale_id'];
            $lineId = $line['line_id'];
            $group = $groups[$id] ?? [
                'external_id' => $id, 'date' => $line['sale_date'], 'first_row' => $row, 'lines' => [], 'canonical' => [],
            ];

            if ($group['date'] !== $line['sale_date']) {
                $addError($row, 'Every line of a sale must have the same sale date.');

                continue;
            }

            $canonical = [$line['sku'], $line['quantity'], $line['unit_price'], $line['line_discount'], $line['unit_cost']];
            if (isset($group['canonical'][$lineId])) {
                if ($group['canonical'][$lineId] === $canonical) {
                    $repeated++;
                } else {
                    $addError($row, 'The same sale and line ID appear with different values.');
                }

                continue;
            }

            $group['canonical'][$lineId] = $canonical;
            $group['lines'][$row] = $line;
            $groups[$id] = $group;
        }

        foreach ($groups as &$group) {
            ksort($group['canonical'], SORT_STRING);
        }

        return [$groups, $repeated];
    }
}
