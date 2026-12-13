<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('categories', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->string('name', 120);
            $table->char('name_key', 64);
            $table->timestamps();
            $table->unique(['business_id', 'id']);
            $table->unique(['business_id', 'name_key']);
        });

        Schema::create('products', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('category_id')->nullable();
            $table->string('sku', 64);
            $table->string('name', 120);
            $table->timestamps();
            $table->unique(['business_id', 'id']);
            $table->unique(['business_id', 'sku']);
            $table->foreign(['business_id', 'category_id'], 'products_category_tenant_fk')
                ->references(['business_id', 'id'])->on('categories')->restrictOnDelete();
        });

        Schema::create('data_imports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('uploaded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('original_name');
            $table->string('private_storage_key');
            $table->char('file_hash', 64);
            $table->json('headers');
            $table->string('status', 16);
            $table->string('source_system', 64)->nullable();
            $table->char('currency_code', 3)->nullable();
            $table->json('column_mapping')->nullable();
            $table->boolean('create_products')->default(false);
            $table->date('coverage_start')->nullable();
            $table->date('coverage_end')->nullable();
            $table->unsignedBigInteger('preview_revision')->nullable();
            $table->uuid('preview_token')->nullable();
            $table->unsignedBigInteger('committed_revision')->nullable();
            $table->timestamp('committed_at')->nullable();
            $table->timestamps();
            $table->unique(['business_id', 'id']);
            $table->unique(['business_id', 'committed_revision']);
            $table->index(['business_id', 'status', 'id']);
        });

        Schema::create('data_quality_reports', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('data_import_id')->unique();
            $table->json('validation_summary');
            $table->timestamps();
            $table->foreign(['business_id', 'data_import_id'], 'quality_import_tenant_fk')
                ->references(['business_id', 'id'])->on('data_imports')->restrictOnDelete();
        });

        Schema::create('transactions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('data_import_id');
            $table->string('source_system', 64);
            $table->string('external_id', 64);
            $table->char('source_fingerprint', 64);
            $table->date('business_date');
            $table->unique(['business_id', 'id']);
            $table->unique(['business_id', 'source_system', 'external_id']);
            $table->index(['business_id', 'business_date', 'id']);
            $table->foreign(['business_id', 'data_import_id'], 'transactions_import_tenant_fk')
                ->references(['business_id', 'id'])->on('data_imports')->restrictOnDelete();
        });

        Schema::create('transaction_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('transaction_id');
            $table->foreignId('product_id');
            $table->string('external_line_id', 64);
            $table->unsignedInteger('source_row_number');
            $table->decimal('quantity', 14, 3);
            $table->decimal('unit_price', 18, 4);
            $table->decimal('line_discount', 18, 4);
            $table->decimal('unit_cost', 18, 4)->nullable();
            $table->unique(['business_id', 'transaction_id', 'external_line_id'], 'items_transaction_line_unique');
            $table->foreign(['business_id', 'transaction_id'], 'items_transaction_tenant_fk')
                ->references(['business_id', 'id'])->on('transactions')->restrictOnDelete();
            $table->foreign(['business_id', 'product_id'], 'items_product_tenant_fk')
                ->references(['business_id', 'id'])->on('products')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('transaction_items');
        Schema::dropIfExists('transactions');
        Schema::dropIfExists('data_quality_reports');
        Schema::dropIfExists('data_imports');
        Schema::dropIfExists('products');
        Schema::dropIfExists('categories');
    }
};
