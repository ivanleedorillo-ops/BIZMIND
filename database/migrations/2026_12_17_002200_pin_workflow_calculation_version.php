<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_workflows', fn (Blueprint $table) => $table->unsignedInteger('calculation_version')->nullable());
    }

    public function down(): void
    {
        Schema::table('ai_workflows', fn (Blueprint $table) => $table->dropColumn('calculation_version'));
    }
};
