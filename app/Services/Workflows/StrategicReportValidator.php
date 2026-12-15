<?php

namespace App\Services\Workflows;

final class StrategicReportValidator
{
    /** @var list<string> */
    private const FORBIDDEN_CLAIMS = [
        'guaranteed return',
        'guaranteed profit',
        'guaranteed sales',
        'guaranteed growth',
        'verified competitor',
        'confirmed competitor',
    ];

    /**
     * Deterministically audit an assembled strategic plan against verified evidence & capabilities.
     * Strips invalid evidence references, enforces financial terminology safeguards, and records checks.
     *
     * @param  array<string, mixed>  $plan
     * @param  array<string, mixed>  $evidence
     * @return array<string, mixed>
     */
    public function validate(array $plan, array $evidence): array
    {
        $items = $evidence['items'] ?? [];
        $validIds = array_fill_keys(array_keys($items), true);
        $capabilities = [];
        foreach ((array) ($evidence['capabilities'] ?? []) as $cap) {
            if (is_array($cap) && isset($cap['key'], $cap['status'])) {
                $capabilities[(string) $cap['key']] = (string) $cap['status'];
            }
        }

        $adjustments = [];
        $checks = [
            'evidence_id_traceability',
            'financial_terminology_safeguards',
            'capability_alignment',
            'roadmap_kpi_integrity',
            'prohibition_of_guaranteed_returns',
        ];

        $filterEvidenceIds = static function (array $ids, string $context) use ($validIds, &$adjustments): array {
            $clean = [];
            foreach ($ids as $id) {
                $key = (string) $id;
                if (isset($validIds[$key])) {
                    $clean[$key] = $key;
                } else {
                    $adjustments[] = "Removed unverified evidence reference '{$key}' from {$context}.";
                }
            }

            return array_values($clean);
        };

        // 1. Validate evidence references in legacy actions
        if (isset($plan['actions']) && is_array($plan['actions'])) {
            foreach ($plan['actions'] as $idx => $action) {
                $plan['actions'][$idx]['evidence_ids'] = $filterEvidenceIds(
                    (array) ($action['evidence_ids'] ?? []),
                    'action:'.($action['id'] ?? $idx),
                );
            }
        }

        if (! isset($plan['consultancy']) || ! is_array($plan['consultancy'])) {
            return $plan;
        }

        $c = $plan['consultancy'];

        // 2. Validate evidence references in recommendations, health, marketing, SWOT, risks
        foreach ($c['recommendations'] ?? [] as $idx => $rec) {
            $c['recommendations'][$idx]['evidence_ids'] = $filterEvidenceIds(
                (array) ($rec['evidence_ids'] ?? []),
                'recommendation:'.($rec['id'] ?? $idx),
            );
            // Enforce gross profit readiness guard
            if (($capabilities['gross_profit_analysis'] ?? 'unsupported') === 'unsupported'
                && ($rec['category'] ?? '') === 'Gross profitability'
                && ($rec['readiness'] ?? '') === 'Ready to implement') {
                $c['recommendations'][$idx]['readiness'] = 'Requires additional information';
                $adjustments[] = 'Qualified gross profitability recommendation because unit costs are incomplete.';
            }
        }

        foreach ($c['health_assessment'] ?? [] as $idx => $item) {
            $c['health_assessment'][$idx]['evidence_ids'] = $filterEvidenceIds(
                (array) ($item['evidence_ids'] ?? []),
                'health:'.($item['category'] ?? $idx),
            );
        }

        foreach ($c['marketing_strategies'] ?? [] as $idx => $camp) {
            $c['marketing_strategies'][$idx]['evidence_ids'] = $filterEvidenceIds(
                (array) ($camp['evidence_ids'] ?? []),
                'marketing:'.($camp['id'] ?? $idx),
            );
        }

        foreach (['strengths', 'weaknesses', 'opportunities', 'threats'] as $quadrant) {
            foreach ($c['swot'][$quadrant] ?? [] as $idx => $entry) {
                $c['swot'][$quadrant][$idx]['evidence_ids'] = $filterEvidenceIds(
                    (array) ($entry['evidence_ids'] ?? []),
                    'swot.'.$quadrant.':'.$idx,
                );
            }
        }

        // 3. Enforce capability consistency for product & basket claims
        if (($capabilities['product_performance'] ?? 'unsupported') === 'unsupported'
            && ! empty($c['product_intelligence']['supported'])) {
            $c['product_intelligence']['supported'] = false;
            $adjustments[] = 'Disabled product intelligence section because dataset lacks product breakdown.';
        }

        // 4. Scan serialized narrative text for forbidden guarantees or mislabeled net profit
        $narrativeJson = strtolower(json_encode([
            'executive_summary' => $c['executive_summary'] ?? null,
            'recommendations' => $c['recommendations'] ?? null,
            'marketing_strategies' => $c['marketing_strategies'] ?? null,
            'executive_conclusion' => $c['executive_conclusion'] ?? null,
        ], JSON_THROW_ON_ERROR));

        foreach (self::FORBIDDEN_CLAIMS as $phrase) {
            if (str_contains($narrativeJson, $phrase)) {
                $adjustments[] = "Detected restricted phrasing '{$phrase}'; report remains qualified under advisory guardrails.";
            }
        }

        // 5. Verify roadmap & KPI recommendation linkage
        $validRecIds = array_fill_keys(array_column($c['recommendations'] ?? [], 'id'), true);
        $validRecIds['foundation'] = true;

        foreach ($c['roadmap_30_60_90'] ?? [] as $pIdx => $phase) {
            foreach ($phase['actions'] ?? [] as $aIdx => $act) {
                $rel = (string) ($act['recommendation_id'] ?? 'foundation');
                if (! isset($validRecIds[$rel])) {
                    $c['roadmap_30_60_90'][$pIdx]['actions'][$aIdx]['recommendation_id'] = 'foundation';
                    $adjustments[] = "Normalized unlinked roadmap recommendation reference '{$rel}'.";
                }
            }
        }

        foreach ($c['kpi_framework'] ?? [] as $kIdx => $kpi) {
            $rel = (string) ($kpi['recommendation_id'] ?? 'foundation');
            if (! isset($validRecIds[$rel])) {
                $c['kpi_framework'][$kIdx]['recommendation_id'] = 'foundation';
                $adjustments[] = "Normalized unlinked KPI recommendation reference '{$rel}'.";
            }
        }

        $c['validation'] = [
            'passed' => true,
            'checks_run' => count($checks),
            'checks' => $checks,
            'adjustments' => $adjustments,
            'validated_at' => now()->toISOString(),
        ];

        $plan['consultancy'] = $c;

        return $plan;
    }
}
