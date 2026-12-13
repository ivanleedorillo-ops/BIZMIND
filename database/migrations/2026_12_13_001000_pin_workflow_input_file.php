<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->unsignedBigInteger('input_import_id')->nullable();
            $table->foreign(['business_id', 'input_import_id'], 'workflow_input_import_tenant_fk')
                ->references(['business_id', 'id'])->on('data_imports')->restrictOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->dropForeign('workflow_input_import_tenant_fk');
            $table->dropColumn('input_import_id');
        });
    }
};
