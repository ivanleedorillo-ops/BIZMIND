<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_workflows', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('requested_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('analytics_result_id')->nullable();
            $table->foreignId('forecast_id')->nullable();
            $table->unsignedBigInteger('data_revision');
            $table->string('currency_code', 3);
            $table->string('business_timezone', 64);
            $table->date('forecast_cutoff');
            $table->string('fingerprint', 64);
            $table->string('workflow_version', 24);
            $table->string('provider', 24);
            $table->string('model', 48);
            $table->unsignedBigInteger('budget_microusd');
            $table->string('status', 16);
            $table->unsignedTinyInteger('review_round')->default(0);
            $table->json('evidence')->nullable();
            $table->json('disposition')->nullable();
            $table->string('failure_code', 32)->nullable();
            $table->timestamp('finished_at')->nullable();
            $table->timestamps();
            $table->unique(['business_id', 'id']);
            $table->index(['business_id', 'status', 'id']);
            $table->index(['business_id', 'fingerprint', 'status']);
            $table->foreign(['business_id', 'analytics_result_id'], 'ai_workflow_analytics_tenant_fk')
                ->references(['business_id', 'id'])->on('analytics_results')->restrictOnDelete();
            $table->foreign(['business_id', 'forecast_id'], 'ai_workflow_forecast_tenant_fk')
                ->references(['business_id', 'id'])->on('forecasts')->restrictOnDelete();
        });

        Schema::create('ai_tasks', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('business_id');
            $table->unsignedBigInteger('ai_workflow_id');
            $table->string('role_code', 3);
            $table->unsignedTinyInteger('revision_number');
            $table->string('status', 16);
            $table->unsignedTinyInteger('attempts')->default(0);
            $table->uuid('lease_token')->nullable();
            $table->timestamp('lease_until')->nullable();
            $table->timestamp('available_at');
            $table->timestamp('dispatched_at')->nullable();
            $table->json('output')->nullable();
            $table->string('failure_code', 32)->nullable();
            $table->timestamps();
            $table->unique(['business_id', 'ai_workflow_id', 'id'], 'ai_task_scoped_id_unique');
            $table->unique(['business_id', 'ai_workflow_id', 'role_code', 'revision_number'], 'ai_task_revision_unique');
            $table->index(['status', 'available_at', 'dispatched_at']);
            $table->index(['status', 'lease_until']);
            $table->foreign(['business_id', 'ai_workflow_id'], 'ai_task_workflow_tenant_fk')
                ->references(['business_id', 'id'])->on('ai_workflows')->restrictOnDelete();
        });

        Schema::create('ai_workflow_events', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('business_id');
            $table->unsignedBigInteger('ai_workflow_id');
            $table->unsignedBigInteger('ai_task_id')->nullable();
            $table->unsignedInteger('sequence_no');
            $table->string('type', 24);
            $table->string('status', 16);
            $table->string('role_code', 3)->nullable();
            $table->string('code', 32)->nullable();
            $table->timestamp('created_at');
            $table->unique(['business_id', 'ai_workflow_id', 'sequence_no'], 'ai_event_sequence_unique');
            $table->foreign(['business_id', 'ai_workflow_id'], 'ai_event_workflow_tenant_fk')
                ->references(['business_id', 'id'])->on('ai_workflows')->restrictOnDelete();
            $table->foreign(['business_id', 'ai_workflow_id', 'ai_task_id'], 'ai_event_task_workflow_fk')
                ->references(['business_id', 'ai_workflow_id', 'id'])->on('ai_tasks')->restrictOnDelete();
        });

        Schema::create('strategic_plans', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('business_id');
            $table->unsignedBigInteger('ai_workflow_id');
            $table->string('schema_version', 24);
            $table->json('content');
            $table->timestamps();
            $table->unique(['business_id', 'ai_workflow_id'], 'strategic_plan_workflow_unique');
            $table->foreign(['business_id', 'ai_workflow_id'], 'strategic_plan_workflow_tenant_fk')
                ->references(['business_id', 'id'])->on('ai_workflows')->restrictOnDelete();
        });

        Schema::create('api_usage_logs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('business_id');
            $table->unsignedBigInteger('ai_workflow_id');
            $table->unsignedBigInteger('ai_task_id');
            $table->unsignedTinyInteger('attempt_no');
            $table->string('provider', 24);
            $table->string('price_version', 24);
            $table->string('status', 16);
            $table->unsignedBigInteger('reserved_microusd');
            $table->unsignedBigInteger('accounted_microusd');
            $table->unsignedInteger('input_tokens')->nullable();
            $table->unsignedInteger('output_tokens')->nullable();
            $table->timestamp('created_at');
            $table->timestamp('settled_at')->nullable();
            $table->unique(['business_id', 'ai_workflow_id', 'ai_task_id', 'attempt_no'], 'api_usage_attempt_unique');
            $table->index('created_at');
            $table->index(['business_id', 'created_at']);
            $table->foreign(['business_id', 'ai_workflow_id', 'ai_task_id'], 'api_usage_task_workflow_fk')
                ->references(['business_id', 'ai_workflow_id', 'id'])->on('ai_tasks')->restrictOnDelete();
        });

        Schema::create('ai_budget_lock', function (Blueprint $table) {
            $table->unsignedTinyInteger('id')->primary();
        });
        DB::table('ai_budget_lock')->insert(['id' => 1]);
    }

    public function down(): void
    {
        Schema::dropIfExists('ai_budget_lock');
        Schema::dropIfExists('api_usage_logs');
        Schema::dropIfExists('strategic_plans');
        Schema::dropIfExists('ai_workflow_events');
        Schema::dropIfExists('ai_tasks');
        Schema::dropIfExists('ai_workflows');
    }
};
