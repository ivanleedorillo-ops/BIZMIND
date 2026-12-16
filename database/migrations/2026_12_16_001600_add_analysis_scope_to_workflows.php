<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->string('analysis_preset', 16)->nullable();
            $table->string('analysis_label', 160)->nullable();
            $table->date('analysis_from')->nullable();
            $table->date('analysis_to')->nullable();
            $table->string('analysis_group', 8)->nullable();
            $table->unsignedSmallInteger('analysis_days')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->dropColumn([
                'analysis_preset',
                'analysis_label',
                'analysis_from',
                'analysis_to',
                'analysis_group',
                'analysis_days',
            ]);
        });
    }
};
