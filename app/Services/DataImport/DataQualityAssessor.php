<?php

namespace App\Services\DataImport;

final class DataQualityAssessor
{
    public const STATUS_READY = 'ready_for_automatic_analysis';

    public const STATUS_READY_LIMITED = 'ready_with_limitations';

    public const STATUS_CLARIFICATION = 'requires_clarification';

    public const STATUS_INVALID = 'contains_invalid_records';

    public const STATUS_UNSUPPORTED = 'unsupported_data_structure';

    public const LABELS = [
        self::STATUS_READY => 'Ready for automatic analysis',
        self::STATUS_READY_LIMITED => 'Ready with limitations',
        self::STATUS_CLARIFICATION => 'Requires clarification',
        self::STATUS_INVALID => 'Contains invalid records',
        self::STATUS_UNSUPPORTED => 'Unsupported data structure',
    ];

    /**
     * Compute a transparent, deterministic data quality assessment (0..100) from verified profiling,
     * mapping, and validation metrics. Never fabricates scores via AI.
     *
     * @param  array<string, mixed>  $profile  CsvFileInspector output
     * @param  array<string, mixed>  $semantic  MiraSemanticMapper output
     * @param  array<string, mixed>|null  $validationSummary  ImportReview or SummaryDatasetImporter summary
     * @return array{
     *   status: string,
     *   label: string,
     *   score: int,
     *   criteria: array{structural: int, completeness: int, mapping: int, consistency: int, readiness: int},
     *   capabilities: list<string>,
     *   limitations: list<string>,
     * }
     */
    public function assess(array $profile, array $semantic, ?array $validationSummary = null): array
    {
        $dataset = $semantic['dataset'];
        $clarifications = $semantic['clarifications'] ?? [];
        $hasBlockingClarification = count(array_filter($clarifications, static fn (array $c) => ($c['severity'] ?? '') === 'blocking')) > 0;
        $capabilities = $dataset['capabilities'] ?? [];
        $limitations = $dataset['limitations'] ?? [];

        if (! ($dataset['supported'] ?? false)) {
            return [
                'status' => self::STATUS_UNSUPPORTED,
                'label' => self::LABELS[self::STATUS_UNSUPPORTED],
                'score' => 0,
                'criteria' => ['structural' => 0, 'completeness' => 0, 'mapping' => 0, 'consistency' => 0, 'readiness' => 0],
                'capabilities' => [],
                'limitations' => $limitations,
            ];
        }

        $totalRows = max(1, (int) ($validationSummary['rows'] ?? $profile['row_count'] ?? 1));
        $malformed = (int) ($profile['malformed_rows'] ?? 0);
        $errorCount = (int) ($validationSummary['error_count'] ?? 0);
        $confidence = (float) ($semantic['confidence'] ?? 0.0);

        // 1. Structural validity (0..20)
        $structural = max(0, (int) round(20 * max(0, 1 - ($malformed / $totalRows) * 5)));

        // 2. Completeness of mapped core fields (0..20)
        $mapping = $semantic['mapping'] ?? [];
        $mappedRequired = 0;
        $requiredChecks = ['sale_date', 'quantity', 'unit_price', 'sku'];
        foreach ($requiredChecks as $req) {
            if (($mapping[$req] ?? null) !== null) {
                $mappedRequired++;
            }
        }
        if (($mapping['unit_price'] ?? null) === null && ($mapping['revenue'] ?? null) !== null) {
            $mappedRequired++;
        }
        if (($mapping['sku'] ?? null) === null && ($mapping['product_name'] ?? null) !== null) {
            $mappedRequired++;
        }
        if (($mapping['sale_date'] ?? null) === null && (($mapping['period'] ?? null) !== null || count($profile['wide_month_columns'] ?? []) >= 2)) {
            $mappedRequired++;
        }
        $completeness = min(20, (int) round(($mappedRequired / 4) * 20));
        if (($mapping['unit_cost'] ?? null) === null) {
            $completeness = max(0, $completeness - 2);
        }

        // 3. Mapping reliability (0..20)
        $mappingScore = (int) round(min(1.0, max(0.0, $confidence)) * 20);
        if ($hasBlockingClarification) {
            $mappingScore = min($mappingScore, 10);
        }

        // 4. Date & numeric validation consistency (0..20)
        $consistency = $errorCount === 0
            ? (($profile['date_detection']['ambiguous'] ?? false) ? 12 : 20)
            : max(0, (int) round(20 * max(0, 1 - ($errorCount / $totalRows) * 4)));

        // 5. Analytical & forecasting readiness (0..20)
        $readiness = 12;
        if (in_array('product_performance', $capabilities, true)) {
            $readiness += 3;
        }
        if (in_array('gross_profit_and_margin', $capabilities, true)) {
            $readiness += 3;
        }
        if (in_array('transaction_analysis', $capabilities, true)) {
            $readiness += 2;
        }
        if ($totalRows < 14 && in_array($dataset['type'], [DatasetClassifier::TYPE_DETAILED, DatasetClassifier::TYPE_LINES_NO_ID, DatasetClassifier::TYPE_DAILY_SUMMARY], true)) {
            $limitations[] = 'Limited historical span ('.$totalRows.' rows) — time-series forecasting requires more historical periods.';
            $readiness = max(6, $readiness - 4);
        }
        $readiness = min(20, $readiness);

        $score = min(100, $structural + $completeness + $mappingScore + $consistency + $readiness);
        $limitations = array_values(array_unique($limitations));

        $status = match (true) {
            $hasBlockingClarification => self::STATUS_CLARIFICATION,
            $errorCount > 0 || $malformed > 0 => self::STATUS_INVALID,
            $limitations !== [] => self::STATUS_READY_LIMITED,
            default => self::STATUS_READY,
        };

        return [
            'status' => $status,
            'label' => self::LABELS[$status],
            'score' => $score,
            'criteria' => [
                'structural' => $structural,
                'completeness' => $completeness,
                'mapping' => $mappingScore,
                'consistency' => $consistency,
                'readiness' => $readiness,
            ],
            'capabilities' => array_values(array_unique($capabilities)),
            'limitations' => $limitations,
        ];
    }
}
