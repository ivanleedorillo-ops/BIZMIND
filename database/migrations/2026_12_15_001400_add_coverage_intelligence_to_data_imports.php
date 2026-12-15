<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('data_imports', function (Blueprint $table) {
            $table->string('completeness_status', 24)->default('unconfirmed')->after('coverage_end');
            $table->string('reporting_frequency', 24)->nullable()->after('completeness_status');
            $table->date('recorded_start')->nullable()->after('reporting_frequency');
            $table->date('recorded_end')->nullable()->after('recorded_start');
            $table->unsignedInteger('recorded_periods')->nullable()->after('recorded_end');
            $table->json('confirmed_zero_dates')->nullable()->after('recorded_periods');
            $table->timestamp('coverage_confirmed_at')->nullable()->after('confirmed_zero_dates');
            $table->foreignId('coverage_confirmed_by')->nullable()->after('coverage_confirmed_at')
                ->constrained('users')->nullOnDelete();
            $table->string('coverage_confirmation_method', 32)->nullable()->after('coverage_confirmed_by');
            $table->index(['business_id', 'source_system', 'completeness_status'], 'data_imports_coverage_lookup_idx');
        });
    }

    public function down(): void
    {
        Schema::table('data_imports', function (Blueprint $table) {
            $table->dropIndex('data_imports_coverage_lookup_idx');
            $table->dropConstrainedForeignId('coverage_confirmed_by');
            $table->dropColumn([
                'completeness_status',
                'reporting_frequency',
                'recorded_start',
                'recorded_end',
                'recorded_periods',
                'confirmed_zero_dates',
                'coverage_confirmed_at',
                'coverage_confirmation_method',
            ]);
        });
    }
};
