<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales_summaries', function (Blueprint $table) {
            $table->date('period_start')->nullable()->change();
            $table->date('period_end')->nullable()->change();
            $table->string('reporting_period_status', 24)->default('dated')->after('granularity');
            $table->char('currency_code', 3)->nullable()->after('category_label');
            $table->decimal('gross_profit', 18, 4)->nullable()->after('total_cost');
            $table->decimal('gross_margin_pct', 8, 2)->nullable()->after('gross_profit');
            $table->decimal('avg_unit_revenue', 18, 4)->nullable()->after('gross_margin_pct');
            $table->decimal('avg_unit_cost', 18, 4)->nullable()->after('avg_unit_revenue');
        });
    }

    public function down(): void
    {
        Schema::table('sales_summaries', function (Blueprint $table) {
            $table->dropColumn([
                'reporting_period_status',
                'currency_code',
                'gross_profit',
                'gross_margin_pct',
                'avg_unit_revenue',
                'avg_unit_cost',
            ]);
            $table->date('period_start')->nullable(false)->change();
            $table->date('period_end')->nullable(false)->change();
        });
    }
};
