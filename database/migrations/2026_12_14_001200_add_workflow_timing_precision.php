<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->unsignedBigInteger('started_at_ms')->nullable()->after('finished_at');
            $table->unsignedBigInteger('finished_at_ms')->nullable()->after('started_at_ms');
        });

        Schema::table('ai_tasks', function (Blueprint $table) {
            $table->unsignedBigInteger('started_at_ms')->nullable()->after('dispatched_at');
            $table->unsignedBigInteger('completed_at_ms')->nullable()->after('started_at_ms');
        });

        Schema::table('ai_workflow_events', function (Blueprint $table) {
            $table->unsignedBigInteger('occurred_at_ms')->nullable()->after('code');
        });
    }

    public function down(): void
    {
        Schema::table('ai_workflow_events', function (Blueprint $table) {
            $table->dropColumn('occurred_at_ms');
        });

        Schema::table('ai_tasks', function (Blueprint $table) {
            $table->dropColumn(['started_at_ms', 'completed_at_ms']);
        });

        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->dropColumn(['started_at_ms', 'finished_at_ms']);
        });
    }
};
