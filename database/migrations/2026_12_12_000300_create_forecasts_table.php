<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('forecasts', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('analytics_result_id');
            $table->string('forecast_spec_key', 64);
            $table->string('status', 32);
            $table->unsignedTinyInteger('horizon_weeks');
            $table->date('cutoff_date');
            $table->json('forecast_and_evaluation');
            $table->timestamps();
            $table->unique(['business_id', 'id']);
            $table->unique(['business_id', 'analytics_result_id', 'forecast_spec_key'], 'forecast_business_input_spec_unique');
            $table->foreign(['business_id', 'analytics_result_id'], 'forecast_snapshot_tenant_fk')
                ->references(['business_id', 'id'])->on('analytics_results')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('forecasts');
    }
};
