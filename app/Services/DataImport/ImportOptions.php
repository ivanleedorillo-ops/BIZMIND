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

    public const DATE_FORMATS = ['Y-m-d', 'm/d/Y', 'd/m/Y', 'd.m.Y', 'Y/m/d'];

    public const FIELD_ALIASES = [
        'sale_id' => ['order', 'orderid', 'ordernumber', 'transactionid', 'invoicenumber', 'invoiceid', 'receiptid', 'receiptnumber'],
        'line_id' => ['orderlineid', 'transactionlineid', 'line', 'lineitemid', 'linenumber'],
        'sale_date' => ['date', 'orderdate', 'transactiondate', 'invoicedate', 'receiptdate'],
        'sku' => ['productsku', 'itemsku', 'itemcode', 'productcode', 'stockcode'],
        'quantity' => ['qty', 'units', 'unitssold', 'quantitysold'],
        'unit_price' => ['price', 'itemprice', 'sellingprice', 'unitrate', 'priceperunit'],
        'line_discount' => ['discountamount', 'linediscountamount'],
        'unit_cost' => ['costperunit', 'itemunitcost'],
        'currency' => ['currencycode', 'isocurrency'],
        'product_name' => ['itemname', 'producttitle', 'itemdescription', 'productdescription'],
        'category' => ['productcategory', 'itemcategory'],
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
