<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('businesses', function (Blueprint $table) {
            $table->softDeletes()->index();
        });

        Schema::create('business_upload_purges', function (Blueprint $table) {
            $table->unsignedBigInteger('business_id')->primary();
        });

        Schema::create('platform_usage_rollups', function (Blueprint $table) {
            $table->id();
            $table->string('provider', 24);
            $table->timestamp('created_at');
            $table->string('status', 16);
            $table->string('error_code', 32)->nullable();
            $table->unsignedBigInteger('attempts');
            $table->unsignedBigInteger('accounted_microusd');
            $table->index(['provider', 'created_at']);
        });
    }

    public function down(): void
    {
        if (DB::table('businesses')->whereNotNull('deleted_at')->exists()
            || DB::table('business_upload_purges')->exists()
            || DB::table('platform_usage_rollups')->exists()) {
            throw new RuntimeException('Business lifecycle data exists. Restore the matching backup before rolling back this migration.');
        }

        Schema::dropIfExists('platform_usage_rollups');
        Schema::dropIfExists('business_upload_purges');
        Schema::table('businesses', function (Blueprint $table) {
            $table->dropIndex(['deleted_at']);
            $table->dropSoftDeletes();
        });
    }
};
