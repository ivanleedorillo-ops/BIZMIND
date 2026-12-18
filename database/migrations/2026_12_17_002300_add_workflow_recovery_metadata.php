<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_workflows', fn (Blueprint $table) => $table->timestamp('resumed_at')->nullable());
        Schema::table('api_usage_logs', function (Blueprint $table) {
            $table->unsignedSmallInteger('http_status')->nullable();
            $table->string('finish_reason', 32)->nullable();
            $table->unsignedInteger('retry_after_seconds')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('api_usage_logs', fn (Blueprint $table) => $table->dropColumn(['http_status', 'finish_reason', 'retry_after_seconds']));
        Schema::table('ai_workflows', fn (Blueprint $table) => $table->dropColumn('resumed_at'));
    }
};
