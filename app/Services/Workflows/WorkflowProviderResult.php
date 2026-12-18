<?php

namespace App\Services\Workflows;

final readonly class WorkflowProviderResult
{
    /** @param array<string, mixed>|null $output */
    public function __construct(
        public ?array $output,
        public ?int $inputTokens,
        public ?int $outputTokens,
        public ?string $code = null,
        public ?string $requestId = null,
        public ?int $httpStatus = null,
        public ?string $finishReason = null,
        public ?int $retryAfter = null,
    ) {}
}
