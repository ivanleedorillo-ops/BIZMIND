<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('sales_summaries', function (Blueprint $table) {
            $table->string('sales_channel', 120)->nullable();
            $table->unsignedBigInteger('reported_orders')->nullable();
            $table->decimal('returns_refunds', 18, 4)->nullable();
        });
        Schema::table('data_imports', function (Blueprint $table) {
            $table->unsignedBigInteger('superseded_revision')->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('sales_summaries', fn (Blueprint $table) => $table->dropColumn(['sales_channel', 'reported_orders', 'returns_refunds']));
        Schema::table('data_imports', fn (Blueprint $table) => $table->dropColumn('superseded_revision'));
    }
};
