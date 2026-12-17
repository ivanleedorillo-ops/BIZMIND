<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->string('document_kind', 16)->default('sale');
            $table->string('document_status', 64)->nullable();
            $table->string('original_document', 64)->nullable();
            $table->string('fiscal_period', 64)->nullable();
            $table->string('sales_channel', 120)->nullable();
            $table->string('region', 120)->nullable();
        });
        Schema::table('transaction_items', function (Blueprint $table) {
            $table->decimal('reported_gross', 18, 4)->nullable();
            $table->decimal('reported_cogs', 18, 4)->nullable();
            $table->decimal('shipping', 18, 4)->nullable();
        });
    }

    public function down(): void
    {
        Schema::table('transaction_items', fn (Blueprint $table) => $table->dropColumn(['reported_gross', 'reported_cogs', 'shipping']));
        Schema::table('transactions', fn (Blueprint $table) => $table->dropColumn(['document_kind', 'document_status', 'original_document', 'fiscal_period', 'sales_channel', 'region']));
    }
};
