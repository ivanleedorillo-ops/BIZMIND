<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('platform_usage_rollups', function (Blueprint $table) {
            $table->unsignedBigInteger('business_id')->nullable()->after('id');
            $table->unsignedBigInteger('ai_workflow_id')->nullable()->after('business_id');
            $table->string('model', 48)->nullable()->after('provider');
            $table->unsignedBigInteger('input_tokens')->default(0)->after('accounted_microusd');
            $table->unsignedBigInteger('output_tokens')->default(0)->after('input_tokens');
            $table->index(['business_id', 'provider', 'created_at'], 'usage_rollups_business_provider_created_idx');
        });
    }

    public function down(): void
    {
        if (DB::table('platform_usage_rollups')->whereNotNull('business_id')->exists()
            || DB::table('platform_usage_rollups')->whereNotNull('ai_workflow_id')->exists()) {
            throw new RuntimeException('Retained deleted-workflow usage rollups exist. Restore a matching backup before rolling back this migration.');
        }

        Schema::table('platform_usage_rollups', function (Blueprint $table) {
            $table->dropIndex('usage_rollups_business_provider_created_idx');
            $table->dropColumn(['business_id', 'ai_workflow_id', 'model', 'input_tokens', 'output_tokens']);
        });
    }
};
