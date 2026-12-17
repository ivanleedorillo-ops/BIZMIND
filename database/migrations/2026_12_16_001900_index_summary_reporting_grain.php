<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales_summaries', function (Blueprint $table) {
            $table->string('grain_fingerprint', 64)->nullable();
            $table->index(['business_id', 'grain_fingerprint'], 'summary_business_grain_idx');
        });
    }

    public function down(): void
    {
        Schema::table('sales_summaries', function (Blueprint $table) {
            $table->dropIndex('summary_business_grain_idx');
            $table->dropColumn('grain_fingerprint');
        });
    }
};
