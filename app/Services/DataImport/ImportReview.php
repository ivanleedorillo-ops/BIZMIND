<?php

namespace App\Services\DataImport;

use App\Models\Business;
use App\Models\Sale;
use Brick\Math\BigDecimal;
use Brick\Math\RoundingMode;
use DateTimeImmutable;
use InvalidArgumentException;

/**
 * @phpstan-type Line array{sale_id: string, line_id: string, sale_date: string, sku: string, quantity: string, unit_price: string, line_discount: string, unit_cost: string|null, product_name: string, category: string}
 * @phpstan-type Group array{external_id: string, date: string, first_row: int, lines: array<int, Line>, canonical: array<int|string, list<string|null>>}
 * @phpstan-type CommitGroup array{external_id: string, date: string, fingerprint: string, lines: array<int, Line>}
 * @phpstan-type ProductDeclaration array{sku: string, name: string, category: string}
 * @phpstan-type Summary array<string, mixed>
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
        $resolver = ($options->autoGenerateIds || $options->autoGenerateSkus)
            ? new IdentifierResolver($business)
            : null;

        $lines = [];
        $errors = [];
        $rowCount = $errorCount = $skippedSummaryRows = 0;
        $totalNetRevenue = BigDecimal::zero();
        $minDate = null;
        $maxDate = null;
        $createdProductsCount = 0;

        $addError = static function (int $row, string $message) use (&$errors, &$errorCount): void {
            $errorCount++;
            if (count($errors) < 60) {
                $errors[] = ['row' => $row, 'message' => $message];
            }
        };

        foreach ($csv->rows() as $row => $cells) {
            if ($cells === null) {
                $rowCount++;
                $addError($row, 'Check the column count and CSV quoting on this record.');

                continue;
            }
            if ($options->skipSummaryRows && CsvFile::isRepeatedHeader($cells, $csv->headers)) {
                continue;
            }
            if ($options->skipSummaryRows && CsvFile::isSummaryRow($cells)) {
                $skippedSummaryRows++;

                continue;
            }
            $rowCount++;
            try {
                $line = $this->normalize($cells, $options, $business->currency_code, $resolver);
                $lines[$row] = $line;
                $lineNet = BigDecimal::of($line['quantity'])
                    ->multipliedBy(BigDecimal::of($line['unit_price']))
                    ->minus(BigDecimal::of($line['line_discount']));
                $totalNetRevenue = $totalNetRevenue->plus($lineNet);
                $minDate = $minDate === null || $line['sale_date'] < $minDate ? $line['sale_date'] : $minDate;
                $maxDate = $maxDate === null || $line['sale_date'] > $maxDate ? $line['sale_date'] : $maxDate;
            } catch (InvalidArgumentException $error) {
                $addError($row, $error->getMessage());
            }
            if (count($lines) === 200) {
                $buffer->insert($lines);
                $lines = [];
            }
        }
        $buffer->insert($lines);

        $seenSkus = [];
        foreach ($buffer->batches('sku') as $batch) {
            foreach ($batch['keys'] as $k) {
                $seenSkus[$k] = true;
            }
            $products = $this->reviewProducts($business, $batch['lines'], $batch['keys'], $options, $addError);
            $createdProductsCount += count($products);
            if ($errorCount === 0 && $saveProducts !== null) {
                $saveProducts($products);
            }
        }
        if ($errorCount === 0 && $saveProducts !== null && $resolver !== null) {
            $resolver->persistAliases($business);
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
            'skipped_summary_rows' => $skippedSummaryRows,
            'products_identified' => count($seenSkus),
            'products_created' => $createdProductsCount,
            'generated_identifiers' => $resolver?->stats() ?? [
                'generated_sale_ids' => 0, 'generated_line_ids' => 0, 'generated_skus' => 0, 'matched_existing_skus' => 0,
            ],
            'total_net_revenue' => $totalNetRevenue->toScale(2, RoundingMode::HalfUp)->__toString(),
            'date_min' => $minDate,
            'date_max' => $maxDate,
            'error_count' => $errorCount, 'errors' => $errors, 'sample' => array_values($sample),
        ];
    }

    /** @param list<string> $cells
     * @return Line
     */
    private function normalize(array $cells, ImportOptions $options, string $currency, ?IdentifierResolver $resolver): array
    {
        $get = function (string $field) use ($cells, $options): string {
            $column = $options->columns[$field] ?? null;

            return $column === null ? '' : ($cells[$column] ?? '');
        };

        $name = preg_replace('/\s+/u', ' ', $get('product_name')) ?? '';
        $category = preg_replace('/\s+/u', ' ', $get('category')) ?? '';
        if (mb_strlen($name) > 120 || mb_strlen($category) > 120) {
            throw new InvalidArgumentException('Product and category names may contain up to 120 characters.');
        }

        // Date parsing (strict legacy when smartNormalize is false; flexible multi-format when true)
        $rawDate = $get('sale_date');
        if ($options->smartNormalize || $options->dateFormat === 'auto') {
            $date = ValueNormalizer::parseDate($rawDate, $options->dateFormat, true);
        } else {
            $format = $options->dateFormat;
            $parsed = DateTimeImmutable::createFromFormat('!'.$format, $rawDate);
            if ($parsed === false || DateTimeImmutable::getLastErrors() !== false
                || $parsed->format('Y-m-d') < '1000-01-01') {
                throw new InvalidArgumentException('The sale date does not match the selected date format or is invalid.');
            }
            $date = $parsed->format('Y-m-d');
        }
        if ($options->coverageStart !== null && $options->coverageEnd !== null
            && ($date < $options->coverageStart || $date > $options->coverageEnd)) {
            throw new InvalidArgumentException('The sale date is outside the confirmed coverage interval.');
        }

        // Currency check (recognizes currency symbols in smartNormalize mode)
        if (($options->columns['currency'] ?? null) !== null && $get('currency') !== '') {
            $rowCurrency = $options->smartNormalize
                ? (ValueNormalizer::normalizeCurrencyCode($get('currency')) ?? strtoupper($get('currency')))
                : strtoupper($get('currency'));
            if ($rowCurrency !== $currency) {
                throw new InvalidArgumentException('The row currency must match the business base currency.');
            }
        } elseif (($options->columns['currency'] ?? null) !== null && ! $options->smartNormalize) {
            if (strtoupper($get('currency')) !== $currency) {
                throw new InvalidArgumentException('The row currency must match the business base currency.');
            }
        }

        // Numeric normalization (supports currency prefixes/suffixes, derived unit_price, & % discounts when enabled)
        $stripCurrency = $options->smartNormalize;
        $quantity = ValueNormalizer::parseDecimal($get('quantity'), 'Quantity', 6, 3, $options->decimalMark, false);
        if (BigDecimal::of($quantity)->isZero()) {
            throw new InvalidArgumentException('Quantity must be greater than zero.');
        }

        $rawPrice = $get('unit_price');
        $rawRevenue = $get('revenue');
        $rawDiscount = $get('line_discount');
        $rawDiscountPct = $get('discount_percent');

        if ($rawPrice !== '') {
            $price = ValueNormalizer::parseDecimal($rawPrice, 'Unit price', 5, 4, $options->decimalMark, $stripCurrency);
        } elseif ($options->smartNormalize && $rawRevenue !== '') {
            $grossAmount = ValueNormalizer::parseDecimal($rawRevenue, 'Line revenue', 11, 4, $options->decimalMark, true);
            $price = ValueNormalizer::deriveUnitPrice($grossAmount, $quantity);
            // Validate derived price fits within schema precision
            ValueNormalizer::parseDecimal($price, 'Unit price', 5, 4, '.', false);
        } else {
            throw new InvalidArgumentException('Unit price is missing on this row.');
        }

        if ($rawDiscountPct !== '' && ($options->discountMode === 'percent' || $options->smartNormalize)) {
            $percent = ValueNormalizer::parsePercent($rawDiscountPct, $options->decimalMark);
            $discount = ValueNormalizer::derivePercentDiscount($quantity, $price, $percent);
        } elseif ($rawDiscount !== '' && str_ends_with(trim($rawDiscount), '%') && $options->smartNormalize) {
            $percent = ValueNormalizer::parsePercent($rawDiscount, $options->decimalMark);
            $discount = ValueNormalizer::derivePercentDiscount($quantity, $price, $percent);
        } else {
            $discount = ValueNormalizer::parseDecimal($rawDiscount === '' ? '0' : $rawDiscount, 'Line discount', 11, 4, $options->decimalMark, $stripCurrency);
        }

        if ($get('unit_cost') !== '') {
            $cost = ValueNormalizer::parseDecimal($get('unit_cost'), 'Unit cost', 5, 4, $options->decimalMark, $stripCurrency);
        } elseif ($get('total_cost') !== '' && $options->smartNormalize) {
            // Aggregate line COGS divided by quantity gives exact unit cost (never multiply aggregate COGS by qty!)
            $lineTotalCost = ValueNormalizer::parseDecimal($get('total_cost'), 'Total cost / COGS', 11, 4, $options->decimalMark, true);
            $cost = BigDecimal::of($lineTotalCost)->dividedBy(BigDecimal::of($quantity), 4, RoundingMode::HalfUp)->__toString();
            ValueNormalizer::parseDecimal($cost, 'Unit cost', 5, 4, '.', false);
        } else {
            $cost = null;
        }

        $grossDecimal = BigDecimal::of($quantity)->multipliedBy(BigDecimal::of($price));
        if (BigDecimal::of($discount)->isGreaterThan($grossDecimal)) {
            throw new InvalidArgumentException('Line discount cannot exceed quantity × unit price.');
        }

        // Resolve SKU (existing, supplied, or deterministic internal SKU)
        $suppliedSku = $get('sku');
        if ($suppliedSku !== '' && preg_match(ImportOptions::IDENTIFIER, $suppliedSku) === 1) {
            $sku = $resolver !== null ? $resolver->resolveSku($suppliedSku, $name) : strtoupper($suppliedSku);
        } elseif ($options->autoGenerateSkus && $resolver !== null) {
            $sku = $resolver->resolveSku('', $name);
        } else {
            throw new InvalidArgumentException(ImportOptions::FIELDS['sku'].' must contain 1 to 64 letters, digits or supported punctuation.');
        }

        // Resolve Sale ID (supplied or deterministic synthetic ID)
        $suppliedSaleId = $get('sale_id');
        if ($suppliedSaleId !== '' && preg_match(ImportOptions::IDENTIFIER, $suppliedSaleId) === 1) {
            $saleId = strtoupper($suppliedSaleId);
        } elseif ($options->autoGenerateIds && $resolver !== null) {
            $saleId = $resolver->syntheticSaleId($options->source, $date, $sku, $quantity, $price, $discount);
        } else {
            throw new InvalidArgumentException(ImportOptions::FIELDS['sale_id'].' must contain 1 to 64 letters, digits or supported punctuation.');
        }

        // Resolve Line ID (supplied, oneLinePerSale, or deterministic sequential Line ID)
        $suppliedLineId = $get('line_id');
        if ($options->oneLinePerSale) {
            $lineId = '1';
        } elseif ($suppliedLineId !== '' && preg_match(ImportOptions::IDENTIFIER, $suppliedLineId) === 1) {
            $lineId = strtoupper($suppliedLineId);
        } elseif ($options->autoGenerateIds && $resolver !== null) {
            $lineId = $resolver->syntheticLineId($saleId);
        } else {
            throw new InvalidArgumentException(ImportOptions::FIELDS['line_id'].' must contain 1 to 64 letters, digits or supported punctuation.');
        }

        return [
            'sale_id' => $saleId, 'line_id' => $lineId,
            'sale_date' => $date, 'sku' => $sku, 'quantity' => $quantity,
            'unit_price' => $price, 'line_discount' => $discount, 'unit_cost' => $cost,
            'product_name' => $name, 'category' => $category,
        ];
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
                    $addError($row, 'This sale repeats a line ID with different values.');
                }

                continue;
            }

            $group['lines'][$row] = $line;
            $group['canonical'][$lineId] = $canonical;
            $groups[$id] = $group;
        }

        foreach ($groups as &$group) {
            ksort($group['canonical'], SORT_STRING);
        }

        return [$groups, $repeated];
    }
}
