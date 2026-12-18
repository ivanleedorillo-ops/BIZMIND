<?php

namespace App\Services\Workflows;

use App\Models\AiTask;
use App\Models\AiWorkflow;
use App\Services\Providers\GeminiModels;
use App\Services\Providers\OpenAiModels;
use App\Services\Providers\ProviderConfiguration;
use Carbon\CarbonImmutable;
use DateTimeInterface;
use Illuminate\Database\Query\Builder;
use Illuminate\Support\Facades\DB;

final class WorkflowBudget
{
    private const PRICE = 'mock-usd-v1';

    private const MAX_ATTEMPTS = 20;

    public function hasAttemptCapacity(AiWorkflow $workflow): bool
    {
        return DB::table('api_usage_logs')->where('business_id', $workflow->business_id)
            ->where('ai_workflow_id', $workflow->id)->count() < self::MAX_ATTEMPTS;
    }

    public function __construct(private ProviderConfiguration $configuration) {}

    public function lock(): void
    {
        DB::table('ai_budget_lock')->where('id', 1)->lockForUpdate()->sole();
    }

    public function reserve(AiWorkflow $workflow, AiTask $task, int $attempt): bool
    {
        $time = CarbonImmutable::now('UTC');
        $run = DB::table('api_usage_logs')->where('business_id', $workflow->business_id)->where('ai_workflow_id', $workflow->id);
        $platform = $this->platformUsage($workflow->provider, $time->startOfMonth());
        $tenant = $this->tenantUsage($workflow->provider, $workflow->business_id, $time->startOfMonth());
        $maxInput = $workflow->provider === 'gemini' ? GeminiModels::MAX_INPUT : OpenAiModels::MAX_INPUT;
        $isFreeTier = $workflow->provider === 'gemini' && ($workflow->provider_settings['free_tier'] ?? false) === true;
        $reserve = $isFreeTier ? 0 : $this->estimate($workflow, $maxInput, $this->maxOutput($workflow));
        $limits = $this->limits($workflow);
        if ($limits === [] || (! $isFreeTier && $reserve < 1) || ! $this->hasAttemptCapacity($workflow)
            || (! $isFreeTier && (
                $run->sum('accounted_microusd') + $reserve > min($workflow->budget_microusd, $limits['run'])
                || ! $this->withinWindows($tenant, $limits['business_day'], $limits['business_month'], $time, $reserve)
                || ! $this->withinWindows($platform, $limits['platform_day'], $limits['platform_month'], $time, $reserve)
            ))) {
            return false;
        }

        DB::table('api_usage_logs')->insert([
            'business_id' => $workflow->business_id, 'ai_workflow_id' => $workflow->id, 'ai_task_id' => $task->id,
            'attempt_no' => $attempt, 'provider' => $workflow->provider, 'model' => $workflow->model,
            'price_version' => $workflow->provider_settings['price_version'] ?? self::PRICE,
            'status' => 'reserved', 'reserved_microusd' => $reserve, 'accounted_microusd' => $reserve,
            'created_at' => $time,
        ]);

        return true;
    }

    public function platformUsage(string $provider, DateTimeInterface $since): Builder
    {
        $live = DB::table('api_usage_logs')->where('provider', $provider)->where('created_at', '>=', $since)
            ->select('created_at', 'status', 'error_code', 'accounted_microusd')->selectRaw('1 AS attempts');
        $removed = DB::table('platform_usage_rollups')->where('provider', $provider)->where('created_at', '>=', $since)
            ->select('created_at', 'status', 'error_code', 'accounted_microusd', 'attempts');

        return DB::query()->fromSub($live->unionAll($removed), 'platform_usage');
    }

    public function tenantUsage(string $provider, int $businessId, DateTimeInterface $since): Builder
    {
        $live = DB::table('api_usage_logs')->where('provider', $provider)->where('business_id', $businessId)->where('created_at', '>=', $since)
            ->select('created_at', 'status', 'error_code', 'accounted_microusd')->selectRaw('1 AS attempts');
        $removed = DB::table('platform_usage_rollups')->where('provider', $provider)->where('business_id', $businessId)->where('created_at', '>=', $since)
            ->select('created_at', 'status', 'error_code', 'accounted_microusd', 'attempts');

        return DB::query()->fromSub($live->unionAll($removed), 'tenant_usage');
    }

    public function preserveWorkflowUsage(AiWorkflow $workflow): void
    {
        // The caller holds the budget lock through deletion of the detailed records.
        $aggregate = DB::table('api_usage_logs')
            ->where('business_id', $workflow->business_id)
            ->where('ai_workflow_id', $workflow->id)
            ->select('business_id', 'ai_workflow_id', 'provider', 'model', 'created_at', 'status', 'error_code')
            ->selectRaw('COUNT(*) AS attempts, SUM(accounted_microusd) AS accounted_microusd, COALESCE(SUM(input_tokens), 0) AS input_tokens, COALESCE(SUM(output_tokens), 0) AS output_tokens')
            ->groupBy('business_id', 'ai_workflow_id', 'provider', 'model', 'created_at', 'status', 'error_code');

        DB::table('platform_usage_rollups')->insertUsing(
            ['business_id', 'ai_workflow_id', 'provider', 'model', 'created_at', 'status', 'error_code', 'attempts', 'accounted_microusd', 'input_tokens', 'output_tokens'],
            $aggregate,
        );
    }

    public function preservePlatformUsage(int $businessId): void
    {
        // Anonymize any previously preserved per-workflow rollups for this business before
        // rolling up remaining active usage logs so totals are preserved without double counting.
        DB::table('platform_usage_rollups')
            ->where('business_id', $businessId)
            ->update(['business_id' => null, 'ai_workflow_id' => null]);

        // The caller holds the budget lock through deletion of the detailed records.
        $aggregate = DB::table('api_usage_logs')->where('business_id', $businessId)
            ->select('provider', 'model', 'created_at', 'status', 'error_code')
            ->selectRaw('COUNT(*) AS attempts, SUM(accounted_microusd) AS accounted_microusd, COALESCE(SUM(input_tokens), 0) AS input_tokens, COALESCE(SUM(output_tokens), 0) AS output_tokens')
            ->groupBy('provider', 'model', 'created_at', 'status', 'error_code');

        DB::table('platform_usage_rollups')->insertUsing(
            ['provider', 'model', 'created_at', 'status', 'error_code', 'attempts', 'accounted_microusd', 'input_tokens', 'output_tokens'],
            $aggregate,
        );
    }

    /** @return array<string, int> */
    private function limits(AiWorkflow $workflow): array
    {
        if ($workflow->provider === 'mock') {
            return config('workflows.mock_budget');
        }
        $provider = $this->configuration->enabledProvider($workflow);
        if ($provider === null) {
            return [];
        }
        if ($workflow->provider === 'gemini' && ($workflow->provider_settings['free_tier'] ?? false) === true) {
            return array_fill_keys(ProviderConfiguration::LIMITS, 0);
        }

        return $this->configuration->limits($provider);
    }

    private function withinWindows(Builder $ledger, int $day, int $month, CarbonImmutable $time, int $reserve): bool
    {
        return (clone $ledger)->where('created_at', '>=', $time->startOfDay())->sum('accounted_microusd') + $reserve
                <= $day
            && $ledger->where('created_at', '>=', $time->startOfMonth())->sum('accounted_microusd') + $reserve
                <= $month;
    }

    public function withinReservation(AiWorkflow $workflow, WorkflowProviderResult $result): bool
    {
        $maxInput = $workflow->provider === 'gemini' ? GeminiModels::MAX_INPUT : OpenAiModels::MAX_INPUT;

        return $this->hasUsage($result)
            && $result->inputTokens <= $maxInput && $result->outputTokens <= $this->maxOutput($workflow);
    }

    private function hasUsage(WorkflowProviderResult $result): bool
    {
        return $result->inputTokens !== null && $result->inputTokens >= 0 && $result->inputTokens <= 2_000_000
            && $result->outputTokens !== null && $result->outputTokens >= 0 && $result->outputTokens <= 2_000_000;
    }

    public function settle(AiWorkflow $workflow, AiTask $task, WorkflowProviderResult $result, ?string $failure, bool $late = false): void
    {
        $update = ['status' => 'unknown', 'settled_at' => CarbonImmutable::now('UTC'), 'error_code' => $failure, 'provider_request_id' => $result->requestId,
            'http_status' => $result->httpStatus, 'finish_reason' => $result->finishReason, 'retry_after_seconds' => $result->retryAfter];
        if ($this->hasUsage($result)) {
            $update = array_replace($update, [
                'status' => 'settled', 'input_tokens' => $result->inputTokens, 'output_tokens' => $result->outputTokens,
                'accounted_microusd' => $this->estimate($workflow, $result->inputTokens ?? 0, $result->outputTokens ?? 0),
            ]);
        }
        $this->entry($task, $late ? ['reserved', 'unknown'] : ['reserved'])->update($update);
    }

    public function interrupt(AiTask $task): void
    {
        $this->entry($task)->update([
            'status' => 'interrupted', 'accounted_microusd' => 0, 'settled_at' => CarbonImmutable::now('UTC'),
        ]);
    }

    public function abandon(AiTask $task): void
    {
        $this->entry($task)->update([
            'status' => 'unknown', 'error_code' => 'worker_interrupted', 'settled_at' => CarbonImmutable::now('UTC'),
        ]);
    }

    private function entry(AiTask $task, array $statuses = ['reserved']): Builder
    {
        return DB::table('api_usage_logs')->where([
            'business_id' => $task->business_id, 'ai_workflow_id' => $task->ai_workflow_id,
            'ai_task_id' => $task->id, 'attempt_no' => $task->attempts,
        ])->whereIn('status', $statuses);
    }

    private function maxOutput(AiWorkflow $workflow): int
    {
        return $workflow->provider_settings['max_output_tokens'] ?? 1000;
    }

    private function estimate(AiWorkflow $workflow, int $input, int $output): int
    {
        if ($workflow->provider === 'gemini' && ($workflow->provider_settings['free_tier'] ?? false) === true) {
            return 0;
        }
        $inputRate = $workflow->provider_settings['input_nano'] ?? 100;
        $outputRate = $workflow->provider_settings['output_nano'] ?? 500;

        return intdiv($input * $inputRate + $output * $outputRate + 999, 1000);
    }

    /** @return array{attempts: int, simulated_microusd: int, reserved_or_unknown: int, billed_microusd: int|null, estimated_microusd: int, input_tokens?: int, output_tokens?: int} */
    public function totals(AiWorkflow $workflow, bool $includeTokens = false): array
    {
        $totals = DB::table('api_usage_logs')->where('business_id', $workflow->business_id)->where('ai_workflow_id', $workflow->id)
            ->selectRaw('COUNT(*) AS attempts, SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens')
            ->selectRaw('SUM(CASE WHEN status = ? THEN accounted_microusd ELSE 0 END) AS settled', ['settled'])
            ->selectRaw('SUM(CASE WHEN status IN (?, ?) THEN accounted_microusd ELSE 0 END) AS outstanding', ['reserved', 'unknown'])
            ->first();
        $settled = (int) ($totals->settled ?? 0);
        $mock = $workflow->provider === 'mock';

        $usage = [
            'attempts' => (int) ($totals->attempts ?? 0),
            'simulated_microusd' => $mock ? $settled : 0,
            'estimated_microusd' => $mock ? 0 : $settled,
            'reserved_or_unknown' => (int) ($totals->outstanding ?? 0),
            'billed_microusd' => $mock ? 0 : null,
        ];

        return $includeTokens ? $usage + [
            'input_tokens' => (int) ($totals->input_tokens ?? 0),
            'output_tokens' => (int) ($totals->output_tokens ?? 0),
        ] : $usage;
    }
}
