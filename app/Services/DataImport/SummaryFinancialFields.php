<?php

namespace App\Services\DataImport;

final class SummaryFinancialFields
{
    public const LABELS = [
        'shipping' => 'Shipping and fulfillment',
        'marketing' => 'Marketing expenditure',
        'contribution_profit' => 'Contribution profit amount',
        'contribution_pct' => 'Contribution margin %',
        'reported_gross_pct' => 'Reported gross margin %',
        'reported_average_order' => 'Reported average order value',
        'reported_average_unit' => 'Reported average unit price',
        'store' => 'Store or branch',
        'region' => 'Region',
    ];

    public const ALIASES = [
        'shipping' => ['fulfillmentshipping', 'shippingfulfillment', 'shipping', 'shippingcost', 'shippingcosts', 'fulfillmentcost', 'fulfillmentcosts', 'gastossapagpapadala'],
        'marketing' => ['marketingspend', 'marketingcost', 'marketingexpense', 'marketingexpenditure', 'adspend', 'advertisingexpense'],
        'contribution_profit' => ['contributionprofit', 'contributionmarginamount', 'contributionamount'],
        'contribution_pct' => ['contributionpct', 'contributionmarginpct', 'contributionmarginpercent', 'contributionmarginpercentage'],
        'reported_gross_pct' => ['grossmargin', 'grossmarginpct', 'grossmarginpercent', 'grossmarginpercentage', 'grossprofitmargin'],
        'reported_average_order' => ['avgordervalue', 'averageordervalue', 'aov'],
        'reported_average_unit' => ['avgunitprice', 'averageunitprice'],
        'store' => ['store', 'storeid', 'storename', 'branch', 'branchname', 'branchid', 'location'],
        'region' => ['region', 'salesregion', 'territory'],
    ];

    public const MONEY = ['shipping', 'marketing', 'contribution_profit', 'reported_average_order', 'reported_average_unit'];
}
