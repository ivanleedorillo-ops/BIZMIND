<?php

namespace App\Services\DataImport;

final readonly class ImportOptions
{
    public const FIELDS = [
        'sale_id' => 'Sale ID',
        'line_id' => 'Line ID',
        'sale_date' => 'Sale date',
        'sku' => 'Product SKU',
        'quantity' => 'Quantity',
        'unit_price' => 'Unit price',
        'line_discount' => 'Line discount',
        'unit_cost' => 'Unit cost',
        'currency' => 'Currency',
        'product_name' => 'Product name',
        'category' => 'Category',
    ];

    public const EXTENDED_FIELDS = [
        ...self::FIELDS,
        'revenue' => 'Line / Total Revenue',
        'gross_revenue' => 'Gross revenue before deductions',
        'returns_refunds' => 'Returns and refunds',
        'sales_channel' => 'Sales channel',
        'reported_orders' => 'Reported order count',
        'total_cost' => 'Total Cost / COGS',
        'gross_profit' => 'Gross Profit',
        'discount_percent' => 'Discount %',
        'period' => 'Period / Month',
        'document_status' => 'Document type / order status',
        'original_document' => 'Original invoice reference (if supplied)',
        'customer_id' => 'Customer or account identifier (private)',
        'customer_segment' => 'Customer segment',
        ...SummaryFinancialFields::LABELS,
    ];

    public const DATE_FORMATS = ['Y-m-d', 'm/d/Y', 'd/m/Y', 'd.m.Y', 'Y/m/d', 'auto'];

    public const FIELD_ALIASES = [
        'sale_id' => ['order', 'orderid', 'ordernumber', 'transactionid', 'invoicenumber', 'invoiceid', 'receiptid', 'receiptnumber', 'ornumber', 'orno', 'referencenumber', 'receipt', 'transactionno'],
        'line_id' => ['orderlineid', 'transactionlineid', 'line', 'lineitemid', 'linenumber', 'itemlineid', 'rowid'],
        'sale_date' => ['date', 'orderdate', 'transactiondate', 'invoicedate', 'receiptdate', 'salesdate', 'dateofsale', 'petsa', 'petsangbenta'],
        'sku' => ['productsku', 'itemsku', 'itemcode', 'productcode', 'stockcode', 'barcode', 'inventorycode'],
        'quantity' => ['qty', 'qtysold', 'units', 'unitssold', 'quantitysold', 'soldquantity', 'numberofitems', 'dami'],
        'unit_price' => ['price', 'itemprice', 'sellingprice', 'retailprice', 'unitrate', 'priceperunit', 'presyo'],
        'line_discount' => ['discount', 'discountamount', 'linediscountamount', 'promodiscount', 'bawas', 'diskwento'],
        'unit_cost' => ['costperunit', 'costeach', 'itemunitcost', 'costprice', 'purchaseprice', 'acquisitioncost', 'costperitem', 'puhunan'],
        'currency' => ['currencycode', 'isocurrency', 'paymentcurrency'],
        'product_name' => ['product', 'item', 'itemname', 'producttitle', 'itemdescription', 'productdescription', 'merchandise', 'description', 'pangalanngprodukto'],
        'category' => ['productcategory', 'itemcategory', 'department', 'classification', 'producttype', 'kategorya'],
    ];

    public const REQUIRED = ['sale_id', 'line_id', 'sale_date', 'sku', 'quantity', 'unit_price'];

    public const IDENTIFIER = '/\A[A-Za-z0-9][A-Za-z0-9._:-]{0,63}\z/';

    /** @param array<string, int|null> $columns */
    public function __construct(
        public string $source,
        public array $columns,
        public bool $createProducts,
        public ?string $coverageStart,
        public ?string $coverageEnd,
        public string $dateFormat = 'Y-m-d',
        public string $decimalMark = '.',
        public bool $oneLinePerSale = false,
        public bool $smartNormalize = false,
        public bool $autoGenerateIds = false,
        public bool $autoGenerateSkus = false,
        public bool $skipSummaryRows = false,
        public string $discountMode = 'amount',
        public string $datasetType = 'detailed',
        public ?string $optionalPeriodStart = null,
        public ?string $optionalPeriodEnd = null,
    ) {}

    /** @param list<string> $headers
     * @return array<string, int|null>
     */
    public static function suggestMapping(array $headers): array
    {
        $keys = array_map(
            static fn (string $header) => preg_replace('/[^a-z0-9]/', '', strtolower($header)),
            $headers,
        );
        $mapping = [];
        foreach (self::FIELD_ALIASES as $field => $aliases) {
            $canonical = str_replace('_', '', $field);
            $exact = array_keys($keys, $canonical, true);
            $matches = $exact !== [] ? $exact : array_keys(array_intersect($keys, $aliases));
            $mapping[$field] = count($matches) === 1 ? $matches[0] : null;
        }

        return $mapping;
    }
}
