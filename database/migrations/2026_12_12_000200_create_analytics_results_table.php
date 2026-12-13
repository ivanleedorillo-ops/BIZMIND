<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('analytics_results', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->unsignedBigInteger('data_revision');
            $table->char('snapshot_key', 64);
            $table->unsignedSmallInteger('calculation_version');
            $table->char('currency_code', 3);
            $table->string('business_timezone', 64);
            $table->date('date_from');
            $table->date('date_to');
            $table->string('granularity', 8);
            $table->string('source_system', 64)->nullable();
            $table->json('metrics_and_provenance');
            $table->timestamps();
            $table->unique(['business_id', 'id']);
            $table->unique(['business_id', 'snapshot_key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('analytics_results');
    }
};
