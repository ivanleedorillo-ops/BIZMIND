<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('import_profiles', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->string('name', 120);
            $table->string('source_system', 64);
            $table->char('header_fingerprint', 64);
            $table->string('dataset_type', 32)->default('detailed');
            $table->json('headers');
            $table->json('column_mapping');
            $table->json('format_options')->nullable();
            $table->string('discount_mode', 16)->default('amount');
            $table->unsignedInteger('revision')->default(1);
            $table->timestamp('last_used_at')->nullable();
            $table->timestamps();
            $table->unique(['business_id', 'header_fingerprint'], 'import_profiles_business_fingerprint_unique');
            $table->index(['business_id', 'source_system']);
        });

        Schema::table('data_imports', function (Blueprint $table) {
            $table->string('dataset_type', 32)->default('detailed')->after('status');
            $table->foreignId('import_profile_id')->nullable()->after('dataset_type')
                ->constrained('import_profiles')->nullOnDelete();
            $table->string('processing_stage', 40)->nullable()->after('import_profile_id');
            $table->json('ingestion_metadata')->nullable()->after('format_options');
        });

        Schema::create('product_name_aliases', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('product_id');
            $table->string('normalized_name', 160);
            $table->string('original_name', 120);
            $table->string('source_barcode', 64)->nullable();
            $table->boolean('is_synthetic_sku')->default(false);
            $table->timestamps();
            $table->unique(['business_id', 'normalized_name'], 'product_aliases_business_name_unique');
            $table->index(['business_id', 'source_barcode']);
            $table->foreign(['business_id', 'product_id'], 'product_aliases_product_tenant_fk')
                ->references(['business_id', 'id'])->on('products')->restrictOnDelete();
        });

        Schema::create('sales_summaries', function (Blueprint $table) {
            $table->id();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('data_import_id');
            $table->string('source_system', 64);
            $table->string('dataset_type', 32);
            $table->string('granularity', 16);
            $table->date('period_start');
            $table->date('period_end');
            $table->foreignId('product_id')->nullable();
            $table->string('product_label', 120)->nullable();
            $table->string('category_label', 120)->nullable();
            $table->decimal('units_sold', 14, 3)->nullable();
            $table->decimal('gross_revenue', 18, 4)->nullable();
            $table->decimal('discount_amount', 18, 4)->nullable();
            $table->decimal('net_revenue', 18, 4);
            $table->decimal('total_cost', 18, 4)->nullable();
            $table->unsignedInteger('source_row_number');
            $table->char('record_fingerprint', 64);
            $table->timestamps();
            $table->unique(['business_id', 'source_system', 'record_fingerprint'], 'sales_summaries_dedupe_unique');
            $table->index(['business_id', 'granularity', 'period_start']);
            $table->foreign(['business_id', 'data_import_id'], 'sales_summaries_import_tenant_fk')
                ->references(['business_id', 'id'])->on('data_imports')->restrictOnDelete();
            $table->foreign(['business_id', 'product_id'], 'sales_summaries_product_tenant_fk')
                ->references(['business_id', 'id'])->on('products')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sales_summaries');
        Schema::dropIfExists('product_name_aliases');
        Schema::table('data_imports', function (Blueprint $table) {
            $table->dropConstrainedForeignId('import_profile_id');
            $table->dropColumn(['dataset_type', 'processing_stage', 'ingestion_metadata']);
        });
        Schema::dropIfExists('import_profiles');
    }
};
