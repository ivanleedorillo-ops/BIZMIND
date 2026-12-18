<?php

namespace App\Services\DataImport;

use App\Models\Business;
use App\Models\Sale;
use App\Services\Analytics\TransactionAmounts;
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
                $line = $this->normalize($cells, $csv->headers, $options, $business, $resolver);
                $lines[$row] = $line;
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
        $documents = ['completed_sales' => 0, 'credit_notes' => 0, 'completed_net_revenue' => BigDecimal::zero(), 'signed_credit_net' => BigDecimal::zero()];
        $money = array_fill_keys(['gross', 'discount', 'cost', 'shipping', 'units'], BigDecimal::zero());
        $unknownCost = $unknownShipping = false;
        $scale = in_array($business->currency_code, ['JPY', 'VND'], true) ? 0 : 2;
        $sample = [];
        foreach ($buffer->batches('sale_id') as $batch) {
            [$groups, $repeated] = $this->groupSales($batch['lines'], $addError);
            $repeatedRows += $repeated;
            $existing = $business->sales()->where('source_system', $options->source)
                ->whereIn('external_id', array_column($groups, 'external_id'))
                ->get(['external_id', 'source_fingerprint', 'customer_key', 'customer_segment'])
                ->keyBy('external_id');

            $pending = [];
            foreach ($groups as $group) {
                $fingerprintData = [$group['date'], $group['canonical']];
                if (array_filter($group['document'], static fn ($value) => $value !== null && $value !== Sale::SALE) !== []) {
                    $fingerprintData[] = $group['document'];
                }
                $fingerprint = hash('sha256', json_encode($fingerprintData, JSON_THROW_ON_ERROR));
                $isCredit = $group['document']['document_kind'] === Sale::CREDIT_NOTE;
                $documents[$isCredit ? 'credit_notes' : 'completed_sales']++;
                foreach ($group['lines'] as $line) {
                    $amounts = TransactionAmounts::calculate((object) $line, $scale);
                    $totalNetRevenue = $totalNetRevenue->plus($amounts['net']);
                    $netKey = $isCredit ? 'signed_credit_net' : 'completed_net_revenue';
                    $documents[$netKey] = $documents[$netKey]->plus($amounts['net']);
                    $money['gross'] = $money['gross']->plus($amounts['gross']);
                    $money['discount'] = $money['discount']->plus($amounts['discount']);
                    $money['units'] = $money['units']->plus($line['quantity']);
                    $unknownCost = $unknownCost || $amounts['cost'] === null;
                    $unknownShipping = $unknownShipping || $line['shipping'] === null;
                    $money['cost'] = $money['cost']->plus($amounts['cost'] ?? '0');
                    $money['shipping'] = $money['shipping']->plus($line['shipping'] ?? '0');
                }
                $stored = $existing[$group['external_id']] ?? null;
                if ($stored !== null) {
                    $customerConflict = ($stored->customer_key !== null && $group['customer_key'] !== null && $stored->customer_key !== $group['customer_key'])
                        || ($stored->customer_segment !== null && $group['customer_segment'] !== null && $stored->customer_segment !== $group['customer_segment']);
                    if (hash_equals($stored->source_fingerprint, $fingerprint) && ! $customerConflict) {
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
                    'document' => $group['document'],
                    'customer_key' => $group['customer_key'],
                    'customer_segment' => $group['customer_segment'],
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
                        'document_kind' => $line['document_kind'],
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
            'completed_sales' => $documents['completed_sales'],
            'credit_notes' => $documents['credit_notes'],
            'completed_net_revenue' => (string) $documents['completed_net_revenue']->toScale(2),
            'signed_credit_net' => (string) $documents['signed_credit_net']->toScale(2),
            'total_gross_revenue' => (string) $money['gross']->toScale(2),
            'total_discounts' => (string) $money['discount']->toScale(2),
            'total_units' => (string) $money['units']->toScale(3),
            'total_cost' => $unknownCost || $documents['completed_sales'] + $documents['credit_notes'] === 0 ? null : (string) $money['cost']->toScale(2),
            'total_gross_profit' => $unknownCost || $documents['completed_sales'] + $documents['credit_notes'] === 0 ? null : (string) $totalNetRevenue->minus($money['cost'])->toScale(2),
            'total_shipping' => $unknownShipping || $documents['completed_sales'] + $documents['credit_notes'] === 0 ? null : (string) $money['shipping']->toScale(2, RoundingMode::HalfUp),
            'date_min' => $minDate,
            'date_max' => $maxDate,
            'error_count' => $errorCount, 'errors' => $errors, 'sample' => array_values($sample),
        ];
    }

    /** @param list<string> $cells
     * @return Line
     */
    private function normalize(array $cells, array $headers, ImportOptions $options, Business $business, ?IdentifierResolver $resolver): array
    {
        $currency = $business->currency_code;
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

        $status = trim($get('document_status'));
        $statusKey = preg_replace('/[^a-z]/', '', strtolower($status));
        $kind = match ($statusKey) {
            '', 'completed', 'complete', 'paid', 'fulfilled', 'shipped', 'delivered', 'invoice', 'sale' => Sale::SALE,
            'return', 'returned', 'refund', 'refunded', 'credit', 'creditnote', 'creditmemo', 'reversal', 'reversed' => Sale::CREDIT_NOTE,
            default => throw new InvalidArgumentException('Unrecognized document status. Map an invoice or credit-note status with a clear financial meaning.'),
        };
        $credit = $kind === Sale::CREDIT_NOTE;
        $quantity = ValueNormalizer::parseLedgerDecimal($get('quantity'), 'Quantity', 6, 3, $options->decimalMark);
        $qty = BigDecimal::of($quantity);
        if (! $credit && $qty->isZero()) {
            throw new InvalidArgumentException('Quantity must be greater than zero.');
        }
        if ($credit ? ! $qty->isNegative() : ! $qty->isPositive()) {
            throw new InvalidArgumentException($credit
                ? 'A credit note must report a negative quantity.'
                : 'A sale must report a positive quantity. For returns, map the document status and use a signed credit note.');
        }
        if ($credit && preg_match(ImportOptions::IDENTIFIER, $get('sale_id')) !== 1) {
            throw new InvalidArgumentException('A credit note requires its own supplied document ID.');
        }
        $money = function (string $raw, string $label, int $digits = 11) use ($options, $currency): ?string {
            return trim($raw) === '' ? null : ValueNormalizer::parseLedgerDecimal(
                $raw, $label, $digits, 4, $options->decimalMark, $options->smartNormalize ? $currency : null,
            );
        };
        $scale = in_array($currency, ['JPY', 'VND'], true) ? 0 : 2;
        $grossReported = $money($get('gross_revenue'), 'Gross sales');
        $revenueHeader = $headers[$options->columns['revenue'] ?? -1] ?? '';
        $netHeader = preg_replace('/[^a-z]/', '', strtolower(ValueNormalizer::financialHeaderName($revenueHeader)));
        $hasNet = $grossReported !== null || in_array($netHeader, ['netsales', 'netrevenue', 'netamount', 'netsalesamount'], true) || $credit;
        $netReported = $hasNet ? $money($get('revenue'), 'Net sales') : null;
        $rawDiscount = $get('line_discount');
        $rawDiscountPct = $get('discount_percent');
        if (! BigDecimal::of($money($get('returns_refunds'), 'Returns and refunds') ?? '0')->isZero()) {
            throw new InvalidArgumentException('Use separate signed credit notes for transaction refunds. A separate refund amount on a receipt cannot be added to this ledger.');
        }
        if (str_ends_with(trim($rawDiscount), '%') && $options->smartNormalize) {
            $rawDiscountPct = $rawDiscount;
            $rawDiscount = '';
        }
        $discount = $money($rawDiscount, 'Line discount');
        $price = $money($get('unit_price'), 'Unit price', 5);
        if ($price === null && $options->smartNormalize) {
            $priceGross = $grossReported ?? (! $hasNet ? $money($get('revenue'), 'Line revenue') : null);
            if ($priceGross === null && $netReported !== null && $rawDiscountPct === '') {
                $priceGross = (string) BigDecimal::of($netReported)->plus($discount ?? '0');
            }
            if ($priceGross !== null) {
                $price = (string) BigDecimal::of($priceGross)->dividedBy($qty, 4, RoundingMode::HalfUp);
                $price = ValueNormalizer::parseDecimal($price, 'Unit price', 5, 4);
            }
        }
        if ($price === null || BigDecimal::of($price)->isNegative()) {
            throw new InvalidArgumentException('Provide a non-negative unit price or enough signed amounts to derive it.');
        }
        if ($rawDiscountPct !== '' && ($options->discountMode === 'percent' || $options->smartNormalize)) {
            $percent = ValueNormalizer::parsePercent($rawDiscountPct, $options->decimalMark);
            $derived = ValueNormalizer::derivePercentDiscount($quantity, $price, $percent);
            if ($discount !== null && ! BigDecimal::of($discount)->toScale($scale, RoundingMode::HalfUp)->isEqualTo(BigDecimal::of($derived)->toScale($scale, RoundingMode::HalfUp))) {
                throw new InvalidArgumentException('Discount amount and percentage do not reconcile.');
            }
            $discount ??= $derived;
        }
        $discount ??= '0.0000';
        $unitCost = $money($get('unit_cost'), 'Unit cost', 5);
        $cogs = $money($get('total_cost'), 'Total COGS');
        $profit = $money($get('gross_profit'), 'Gross profit');
        $shipping = $money($get('shipping'), 'Shipping and fulfillment');

        $grossCalculated = $qty->multipliedBy($price);
        $gross = $grossReported === null ? $grossCalculated : BigDecimal::of($grossReported);
        $deduction = BigDecimal::of($discount);
        $net = $gross->minus($deduction);
        if (($credit && ($gross->isPositive() || $deduction->isPositive() || $net->isPositive() || BigDecimal::of($cogs ?? '0')->isPositive()))
            || (! $credit && ($gross->isNegative() || $deduction->isNegative() || $net->isNegative() || BigDecimal::of($cogs ?? '0')->isNegative()))) {
            throw new InvalidArgumentException('Gross sales, discounts, net sales and COGS must follow the sign of the mapped sale or credit note.');
        }
        if ($grossReported !== null && ! $grossCalculated->toScale($scale, RoundingMode::HalfUp)->isEqualTo($gross->toScale($scale, RoundingMode::HalfUp))) {
            throw new InvalidArgumentException('Gross sales do not reconcile to quantity × unit price at the currency precision.');
        }
        if ($netReported !== null && ! $net->toScale($scale, RoundingMode::HalfUp)->isEqualTo(BigDecimal::of($netReported)->toScale($scale, RoundingMode::HalfUp))) {
            throw new InvalidArgumentException('Net sales do not reconcile to gross sales less the signed discount.');
        }
        if (BigDecimal::of($unitCost ?? '0')->isNegative() || BigDecimal::of($shipping ?? '0')->isNegative()) {
            throw new InvalidArgumentException('Unit cost and shipping expenses must be non-negative. COGS reverses through the signed quantity or reported total.');
        }
        $calculatedCost = $unitCost === null ? null : $qty->multipliedBy($unitCost)->toScale($scale, RoundingMode::HalfUp);
        if ($cogs !== null && $calculatedCost !== null && ! $calculatedCost->isEqualTo(BigDecimal::of($cogs)->toScale($scale, RoundingMode::HalfUp))) {
            throw new InvalidArgumentException('Total COGS does not reconcile to the signed quantity × unit cost.');
        }
        $cost = $cogs === null ? $calculatedCost : BigDecimal::of($cogs)->toScale($scale, RoundingMode::HalfUp);
        if ($profit !== null && ($cost === null || ! $net->toScale($scale, RoundingMode::HalfUp)->minus($cost)->isEqualTo(BigDecimal::of($profit)->toScale($scale, RoundingMode::HalfUp)))) {
            throw new InvalidArgumentException('Gross profit requires COGS and must reconcile to net sales less COGS.');
        }
        if ($unitCost === null && $cogs !== null) {
            $unitCost = (string) BigDecimal::of($cogs)->dividedBy($qty, 4, RoundingMode::HalfUp);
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
        } elseif ($options->autoGenerateIds && $status !== '' && $suppliedSaleId !== '') {
            $lineId = 'L-'.substr(hash('sha256', json_encode([$sku, $quantity, $price, $discount, $unitCost, $grossReported, $cogs, $shipping], JSON_THROW_ON_ERROR)), 0, 48);
        } elseif ($options->autoGenerateIds && $resolver !== null) {
            $lineId = $resolver->syntheticLineId($saleId);
        } else {
            throw new InvalidArgumentException(ImportOptions::FIELDS['line_id'].' must contain 1 to 64 letters, digits or supported punctuation.');
        }

        $document = ['document_kind' => $kind];
        foreach (['document_status' => 64, 'original_document' => 64, 'period' => 64, 'sales_channel' => 120, 'region' => 120] as $field => $max) {
            $value = trim($get($field));
            if (mb_strlen($value) > $max || preg_match('/[\x00-\x1f\x7f]/u', $value) === 1) {
                throw new InvalidArgumentException('Document metadata must fit the mapped field and cannot contain control characters.');
            }
            $document[$field === 'period' ? 'fiscal_period' : $field] = $value === '' ? null : $value;
        }

        return [
            'sale_id' => $saleId, 'line_id' => $lineId,
            'sale_date' => $date, 'sku' => $sku, 'quantity' => $quantity,
            'unit_price' => $price, 'line_discount' => $discount, 'unit_cost' => $unitCost,
            'reported_gross' => $grossReported, 'reported_cogs' => $cogs, 'shipping' => $shipping,
            'customer_key' => CustomerFields::key($business->id, $options->source, $get('customer_id')),
            'customer_segment' => CustomerFields::segment($get('customer_segment')),
            ...$document,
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
            $document = array_intersect_key($line, array_flip(['document_kind', 'document_status', 'original_document', 'fiscal_period', 'sales_channel', 'region']));
            $group = $groups[$id] ?? [
                'external_id' => $id, 'date' => $line['sale_date'], 'first_row' => $row, 'lines' => [], 'canonical' => [], 'document' => $document,
                'customer_key' => null, 'customer_segment' => null,
            ];

            if ($group['date'] !== $line['sale_date']) {
                $addError($row, 'Every line of a sale must have the same sale date.');

                continue;
            }
            if ($group['document'] !== $document) {
                $addError($row, 'All lines sharing a document ID must have consistent status, fiscal period, channel, region and original invoice reference.');

                continue;
            }
            foreach (['customer_key', 'customer_segment'] as $field) {
                if ($group[$field] !== null && $line[$field] !== null && $group[$field] !== $line[$field]) {
                    $addError($row, 'A document has conflicting customer or segment values across its source lines.');

                    continue 2;
                }
                $group[$field] ??= $line[$field];
            }

            $canonical = [$line['sku'], $line['quantity'], $line['unit_price'], $line['line_discount'], $line['unit_cost']];
            if ($line['reported_gross'] !== null || $line['reported_cogs'] !== null || $line['shipping'] !== null) {
                array_push($canonical, $line['reported_gross'], $line['reported_cogs'], $line['shipping']);
            }
            if (isset($group['canonical'][$lineId])) {
                if ($group['canonical'][$lineId] === $canonical) {
                    $repeated++;
                    $groups[$id] = $group;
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
