<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('sales_import_review_rows', function (Blueprint $table) {
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->char('batch_token', 32);
            $table->unsignedBigInteger('source_row');
            $table->string('sku', 64);
            $table->string('sale_id', 64);
            $table->text('payload');
            $table->primary(['business_id', 'batch_token', 'source_row'], 'review_source_row_pk');
            $table->index(['business_id', 'batch_token', 'sku'], 'review_sku_idx');
            $table->index(['business_id', 'batch_token', 'sale_id'], 'review_sale_idx');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_import_review_rows');
    }
};
