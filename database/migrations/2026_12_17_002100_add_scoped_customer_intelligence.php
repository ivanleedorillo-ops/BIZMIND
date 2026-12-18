<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->char('customer_key', 64)->nullable();
            $table->string('customer_segment', 80)->nullable();
            $table->unsignedBigInteger('customer_revision')->nullable();
        });
        Schema::table('businesses', fn (Blueprint $table) => $table->string('operating_model', 24)->nullable());
    }

    public function down(): void
    {
        Schema::table('transactions', fn (Blueprint $table) => $table->dropColumn(['customer_key', 'customer_segment', 'customer_revision']));
        Schema::table('businesses', fn (Blueprint $table) => $table->dropColumn('operating_model'));
    }
};
