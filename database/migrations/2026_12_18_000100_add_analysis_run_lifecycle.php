<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->timestamp('cancel_requested_at')->nullable();
            $table->timestamp('archived_at')->nullable();
            $table->unsignedInteger('execution_generation')->default(1);
            $table->string('plan_version', 24)->nullable();
            $table->unsignedBigInteger('restarted_from_id')->nullable();
            $table->uuid('restart_key')->nullable();
            $table->unique(['business_id', 'restart_key']);
            $table->index(['business_id', 'archived_at', 'id']);
        });
    }

    public function down(): void
    {
        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->dropUnique(['business_id', 'restart_key']);
            $table->dropIndex(['business_id', 'archived_at', 'id']);
            $table->dropColumn(['cancel_requested_at', 'archived_at', 'execution_generation', 'plan_version', 'restarted_from_id', 'restart_key']);
        });
    }
};
