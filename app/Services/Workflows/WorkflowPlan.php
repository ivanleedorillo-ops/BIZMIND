<?php

namespace App\Services\Workflows;

use App\Models\AiWorkflow;
use LogicException;

final class WorkflowPlan
{
    public const VERSION = 'strategic-plan-v2';

    public function __construct(private WorkflowOutput $output) {}

    /**
     * @param  list<string>  $recommendations
     * @return array<string, mixed>
     */
    public function assemble(AiWorkflow $workflow, array $recommendations): array
    {
        $evidence = $workflow->evidence;
        $quality = $evidence['quality'];
        $missingDays = $quality['days'] - $quality['confirmed_days'];
        $missingCosts = $quality['sale_lines'] - $quality['costed_lines'];
        $needsChecks = $missingDays > 0 || $missingCosts > 0;
        $findings = $this->output->latestFindings($workflow);
        $items = $evidence['items'];
        $coverageAction = 'review_cost_coverage';
        if ($needsChecks && in_array($coverageAction, $recommendations, true)) {
            $recommendations = [$coverageAction, ...array_values(array_diff($recommendations, [$coverageAction]))];
        }

        $actions = [];
        foreach ($recommendations as $position => $id) {
            $action = $this->action($id, $evidence['planning'] ?? [], $missingDays > 0, $missingCosts > 0);
            $references = array_values(array_unique([$findings[$id], ...$action['supporting']]));
            $references = array_values(array_filter($references, fn (string $key) => isset($items[$key])));
            $wait = ($missingDays > 0 && $id !== $coverageAction && $id !== 'track_sales')
                || ($missingCosts > 0 && in_array($id, ['track_gross_profit', 'test_product_visibility', 'compare_product_visibility'], true));
            unset($action['supporting']);
            $actions[] = [
                ...$action, 'id' => $id, 'priority' => $wait ? 'Medium' : ($position === 0 ? 'High' : 'Medium'),
                'stage' => $wait ? 'After data checks' : 'Can start now',
                'evidence_ids' => $references,
            ];
        }

        $checks = [];
        $recordedDays = (int) ($quality['recorded_days'] ?? $quality['confirmed_days']);
        if ($missingDays > 0) {
            if ($recordedDays > 0 && $quality['confirmed_days'] === 0) {
                $checks[] = "Recorded sales exist on {$recordedDays} of {$quality['days']} days, but reporting completeness is unconfirmed ({$missingDays} unconfirmed days). Confirm completeness on the import or Sales Overview to unlock official growth and confirmed forecasts.";
            } else {
                $checks[] = "{$missingDays} days in this reporting window have unconfirmed sales coverage (recorded: {$recordedDays} of {$quality['days']} days). Compare the full export with your register or order ledger and document any missing or zero-sale dates.";
            }
        }
        if ($missingCosts > 0) {
            $checks[] = "{$missingCosts} sales lines are missing unit costs. Retrieve dated costs before making a margin, discount, or purchasing decision.";
        }
        foreach ((array) ($quality['warnings'] ?? []) as $warning) {
            if (is_string($warning) && $warning !== '') {
                $checks[] = $warning;
            }
        }

        return [
            'summary' => match (true) {
                $actions === [] => 'The review found no recommendations ready for publication.',
                $needsChecks => 'Start with the data checks below. Use recorded sales to establish a baseline, then revisit pricing, promotions, or purchasing once the required evidence is available.',
                default => 'Use the saved measurements as your baseline. Assign a lead for each action and review the results before expanding a change.',
            },
            'readiness' => [
                'title' => $needsChecks ? 'Data checks come first' : 'Ready for a measured review',
                'checks' => $checks,
            ],
            'actions' => $actions,
            'evidence' => $evidence,
            'review' => $workflow->disposition,
        ];
    }

    /**
     * @param  array{business_type?: string|null, leading_product?: array{name: string, sku: string|null}|null}  $planning
     * @return array<string, mixed>
     */
    private function action(string $id, array $planning, bool $coverageMissing, bool $costsMissing): array
    {
        $industry = $planning['business_type'] ?? null;
        $product = $planning['leading_product'] ?? null;
        $productName = $product === null ? 'the leading product in Source analytics' : $product['name'];
        if (! empty($product['sku'])) {
            $productName .= ' ('.$product['sku'].')';
        }

        return match ($id) {
            'track_sales' => [
                'action' => 'Track the weekly revenue baseline',
                'objective' => 'Create a repeatable weekly sales review',
                'owner' => $industry === 'e-commerce' ? 'E-commerce operations lead' : 'Owner or operations manager',
                'effort' => 'Low',
                'timeline' => 'Set up this week and review each Monday',
                'steps' => [
                    'Use the same sales source and Monday-to-Sunday window. Log net revenue, transactions and average sale value from Source analytics.',
                    'Mark any week with incomplete coverage. Record promotions, closures, unusual orders or stockouts in the same log.',
                    'Compare the latest complete week with the preceding complete week. If revenue fell, check whether transaction volume, average sale value or both changed.',
                ],
                'kpi' => 'Complete weeks logged, weekly net revenue, transaction count and average sale value',
                'decision' => 'Investigate a change when it persists across two comparable weeks. Resolve incomplete coverage before drawing a sales conclusion.',
                'risk' => 'Changes in operating days, promotions and source exports can distort comparisons.',
                'supporting' => ['sales.transactions', 'sales.average_order', 'data.coverage'],
            ],
            'review_cost_coverage' => [
                'action' => $coverageMissing || $costsMissing ? 'Reconcile sales dates and unit costs' : 'Maintain sales and cost coverage',
                'objective' => 'Give the owner a trustworthy basis for comparing sales and margin',
                'owner' => 'Owner or bookkeeper',
                'effort' => 'Low',
                'timeline' => 'Start in the next two business days and review before the next sales meeting',
                'steps' => [
                    'Open the source import and compare its first and last dates with the original register or order export. Record any missing dates and identify genuine zero-sale days.',
                    'Reconcile transaction counts and net revenue against the source export for the same period. Confirm a period only when it includes its complete sales history.',
                    'For products missing unit costs, collect the dated supplier invoice or costing sheet. Match the SKU, unit of measure and sale period before using those costs.',
                    'Review the next validated import in Headquarters and record which dates and costs are still outstanding.',
                ],
                'kpi' => 'Confirmed sales days, reconciliation discrepancies and sales lines with verified unit costs',
                'decision' => 'Use period comparisons after reconciliation. Use gross margin for pricing decisions only when the period and relevant unit costs are complete.',
                'risk' => 'Backfilling missing dates or costs with guesses can overstate margin or hide missing sales.',
                'supporting' => ['data.coverage', 'sales.transactions'],
            ],
            'track_forecast' => [
                'action' => 'Review actual revenue against the forecast',
                'objective' => 'Decide where the forecast is dependable enough for planning',
                'owner' => 'Owner or finance lead',
                'effort' => 'Low',
                'timeline' => 'Review after each of the next four completed forecast weeks',
                'steps' => [
                    'Save the forecast before the week starts. Record its cutoff, source and projected net revenue for the same Monday-to-Sunday week.',
                    'After the week closes, record confirmed net revenue and calculate the absolute difference from the saved forecast.',
                    'Note any stockouts, closures, promotions or exceptional orders and compare the four-week average error with the saved holdout MAE.',
                ],
                'kpi' => 'Weekly absolute error, forecast bias and four-week average absolute error',
                'decision' => 'If errors stay above the historical benchmark or keep leaning in one direction, review source coverage and changed conditions before relying on the forecast.',
                'risk' => 'An accurate historical comparison does not guarantee future results.',
                'supporting' => ['forecast.holdout_mae', 'data.coverage'],
            ],
            'track_gross_profit' => [
                'action' => 'Review gross profit alongside revenue',
                'objective' => 'Spot periods where higher sales may be yielding less gross profit',
                'owner' => $industry === 'restaurant' ? 'Owner or kitchen cost lead' : 'Owner or bookkeeper',
                'effort' => 'Moderate',
                'timeline' => 'Review the first two comparable complete periods',
                'steps' => [
                    'Reconcile unit costs against dated invoices or costing records. Use the same currency and unit of measure.',
                    'Compare net revenue, gross profit and gross margin for the same products across complete periods. Separate price, cost and product-mix changes.',
                    'Investigate the largest verified cost or mix difference before changing pricing or purchasing.',
                ],
                'kpi' => 'Gross profit and gross margin by comparable period with complete cost data',
                'decision' => 'Investigate a margin decline supported by complete data. Resolve cost or coverage gaps before recommending a price change.',
                'risk' => 'A shift toward lower-margin products can look like a cost increase.',
                'supporting' => ['sales.revenue', 'data.cost_coverage', 'data.coverage'],
            ],
            'test_product_visibility', 'compare_product_visibility' => [
                'action' => 'Run a measured product visibility experiment',
                'objective' => 'Test whether a small change in visibility improves sales of '.$productName,
                'owner' => match ($industry) {
                    'restaurant' => 'Menu or front-of-house lead',
                    'e-commerce' => 'Storefront merchandiser',
                    default => 'Store or merchandising lead',
                },
                'effort' => 'Moderate',
                'timeline' => 'Record a baseline week, run one comparable test week and review the following week',
                'steps' => [
                    'For '.$productName.', record units, revenue and stock availability on comparable weekdays. Choose one similar item to leave unchanged as a comparison.',
                    match ($industry) {
                        'restaurant' => 'Move the item to a more visible menu position for the test. Keep the price, portion and serving schedule consistent.',
                        'e-commerce' => 'Change one category or product listing position for the test. Keep the price, discounts and marketing spend consistent.',
                        default => 'Move the item to one more visible shelf or display position. Keep its price and promotional terms consistent.',
                    },
                    'Compare units and revenue against the baseline and the comparison item. Record stockouts, traffic changes and any difference in gross profit where costs are available.',
                ],
                'kpi' => 'Units, net revenue, stockout days and gross profit for the same item and matched comparison periods',
                'decision' => 'Repeat the test before rolling out. Expand only if an improvement repeats in comparable periods and verified gross profit holds up.',
                'risk' => 'Stockouts, different customer traffic and other changes can explain an apparent improvement.',
                'supporting' => ['product.leading_units', 'data.coverage', 'data.cost_coverage'],
            ],
            'measure_order_baseline' => [
                'action' => 'Record a baseline before changing promotions',
                'objective' => 'Set up a fair comparison for a later promotion test',
                'owner' => 'Owner or sales lead',
                'effort' => 'Low',
                'timeline' => 'Record two comparable complete weeks before testing a change',
                'steps' => [
                    'Record daily order counts and net revenue from the same source. Note closures, discounts and missing exports.',
                    'Choose comparable weekdays and keep a control period or item unchanged during any later test.',
                    'Record promotion costs and changes in order volume, net revenue and gross profit before deciding whether to repeat.',
                ],
                'kpi' => 'Order count, net revenue, promotion spend and gross profit where verified',
                'decision' => 'Start a small promotion test once both baseline weeks reconcile. Review incremental gross profit and promotion costs before repeating it.',
                'risk' => 'Traffic changes and partial exports can create misleading comparisons.',
                'supporting' => ['sales.revenue', 'data.coverage'],
            ],
            default => throw new LogicException('Unexpected validated recommendation.'),
        };
    }
}
