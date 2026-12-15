<?php

namespace App\Services\DataImport;

use App\Models\Business;
use App\Models\Product;
use App\Models\ProductNameAlias;

final class IdentifierResolver
{
    /** @var array<string, string> normalized_name => SKU */
    private array $nameToSku = [];

    /** @var array<string, string> barcode => SKU */
    private array $barcodeToSku = [];

    /** @var array<string, bool> SKU => true */
    private array $knownSkus = [];

    /** @var array<string, array{sku: string, original_name: string, normalized_name: string, synthetic: bool}> */
    private array $pendingAliases = [];

    /** @var array<string, int> sale key => occurrence counter */
    private array $saleOccurrences = [];

    /** @var array<string, int> sale_id => line counter */
    private array $lineCounters = [];

    private int $nextSyntheticSkuNumber = 1;

    private int $generatedSaleIds = 0;

    private int $generatedLineIds = 0;

    private int $generatedSkus = 0;

    private int $matchedExistingSkus = 0;

    public function __construct(private Business $business)
    {
        foreach ($business->products()->get(['sku', 'name']) as $product) {
            $sku = strtoupper((string) $product->sku);
            $this->knownSkus[$sku] = true;
            $norm = ProductNameAlias::normalize((string) $product->name);
            if ($norm !== '' && ! isset($this->nameToSku[$norm])) {
                $this->nameToSku[$norm] = $sku;
            }
            if (preg_match('/\ABIZ-SKU-(\d+)\z/', $sku, $m) === 1) {
                $this->nextSyntheticSkuNumber = max($this->nextSyntheticSkuNumber, ((int) $m[1]) + 1);
            }
        }

        foreach ($business->productNameAliases()->with('product:id,sku')->get() as $alias) {
            $sku = $alias->product !== null ? strtoupper((string) $alias->product->sku) : null;
            if ($sku === null) {
                continue;
            }
            $this->nameToSku[$alias->normalized_name] = $sku;
            if ($alias->source_barcode !== null && $alias->source_barcode !== '') {
                $this->barcodeToSku[strtoupper($alias->source_barcode)] = $sku;
            }
        }
    }

    /**
     * Generate a deterministic, collision-safe synthetic Sale ID for line-level files without receipt IDs.
     * Repeated uploads of the same file yield identical IDs (preventing duplicate revenue), while
     * legitimate identical sales lines on the same date receive distinct occurrence indices.
     */
    public function syntheticSaleId(
        string $source,
        string $saleDate,
        string $sku,
        string $quantity,
        string $unitPrice,
        string $discount,
    ): string {
        $baseKey = implode('|', [$this->business->id, strtolower($source), $saleDate, strtoupper($sku), $quantity, $unitPrice, $discount]);
        $occurrence = ($this->saleOccurrences[$baseKey] ?? 0) + 1;
        $this->saleOccurrences[$baseKey] = $occurrence;
        $this->generatedSaleIds++;

        $hash = strtoupper(substr(hash('sha256', $baseKey.'|#'.$occurrence), 0, 12));

        return 'SYN-'.str_replace('-', '', $saleDate).'-'.$hash;
    }

    /**
     * Generate a deterministic sequential Line ID within a transaction.
     */
    public function syntheticLineId(string $saleId): string
    {
        $key = strtoupper($saleId);
        $next = ($this->lineCounters[$key] ?? 0) + 1;
        $this->lineCounters[$key] = $next;
        $this->generatedLineIds++;

        return 'L'.$next;
    }

    /**
     * Resolve an existing catalog SKU from normalized product name or generate a consistent
     * internal SKU (BIZ-SKU-000001...) without merging distinct product variants (e.g. 500ml vs 1.5L).
     */
    public function resolveSku(string $suppliedSku, string $productName): string
    {
        $cleanSku = strtoupper(trim($suppliedSku));
        $normName = ProductNameAlias::normalize($productName);

        if ($cleanSku !== '' && preg_match(ImportOptions::IDENTIFIER, $cleanSku) === 1) {
            if (isset($this->barcodeToSku[$cleanSku])) {
                $this->matchedExistingSkus++;

                return $this->barcodeToSku[$cleanSku];
            }
            if ($normName !== '' && ! isset($this->nameToSku[$normName])) {
                $this->nameToSku[$normName] = $cleanSku;
                $this->pendingAliases[$normName] = [
                    'sku' => $cleanSku,
                    'original_name' => mb_substr(trim($productName), 0, 120),
                    'normalized_name' => $normName,
                    'synthetic' => false,
                ];
            }

            return $cleanSku;
        }

        if ($normName === '') {
            throw new \InvalidArgumentException('Each row without a Product SKU requires a product name so BIZMIND can identify the product.');
        }

        if (isset($this->nameToSku[$normName])) {
            $sku = $this->nameToSku[$normName];
            if (isset($this->knownSkus[$sku])) {
                $this->matchedExistingSkus++;
            }

            return $sku;
        }

        // Allocate next deterministic sequential internal SKU (BIZ-SKU-000001, ...)
        do {
            $candidate = sprintf('BIZ-SKU-%06d', $this->nextSyntheticSkuNumber++);
        } while (isset($this->knownSkus[$candidate]));

        $this->nameToSku[$normName] = $candidate;
        $this->pendingAliases[$normName] = [
            'sku' => $candidate,
            'original_name' => mb_substr(trim($productName), 0, 120),
            'normalized_name' => $normName,
            'synthetic' => true,
        ];
        $this->generatedSkus++;

        return $candidate;
    }

    /**
     * Persist resolved product-name aliases after products have been created inside the commit transaction.
     */
    public function persistAliases(Business $business): void
    {
        if ($this->pendingAliases === []) {
            return;
        }
        $skus = array_values(array_unique(array_column($this->pendingAliases, 'sku')));
        $productIds = $business->products()->whereIn('sku', $skus)->pluck('id', 'sku')->all();

        foreach ($this->pendingAliases as $alias) {
            $productId = $productIds[$alias['sku']] ?? null;
            if ($productId === null) {
                continue;
            }
            $business->productNameAliases()->firstOrCreate(
                ['normalized_name' => $alias['normalized_name']],
                [
                    'product_id' => $productId,
                    'original_name' => $alias['original_name'],
                    'is_synthetic_sku' => $alias['synthetic'],
                ],
            );
        }
    }

    /** @return array{generated_sale_ids: int, generated_line_ids: int, generated_skus: int, matched_existing_skus: int} */
    public function stats(): array
    {
        return [
            'generated_sale_ids' => $this->generatedSaleIds,
            'generated_line_ids' => $this->generatedLineIds,
            'generated_skus' => $this->generatedSkus,
            'matched_existing_skus' => $this->matchedExistingSkus,
        ];
    }
}
