<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('ai_providers', function (Blueprint $table) {
            $table->id();
            $table->string('adapter_key', 24)->unique();
            $table->boolean('enabled')->default(false);
            $table->boolean('mode_a_default')->default(false);
            $table->string('model', 48);
            $table->string('reasoning_effort', 16)->nullable();
            $table->unsignedSmallInteger('max_output_tokens');
            $table->unsignedTinyInteger('timeout_seconds');
            $table->unsignedTinyInteger('retry_limit');
            $table->unsignedBigInteger('version')->default(1);
            $table->json('budget')->nullable();
            $table->timestamps();
        });

        Schema::create('ai_credentials', function (Blueprint $table) {
            $table->id();
            $table->foreignId('ai_provider_id')->constrained()->restrictOnDelete();
            $table->text('secret')->nullable();
            $table->string('last_four', 4);
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();
            $table->unique(['ai_provider_id', 'id']);
            $table->index(['ai_provider_id', 'revoked_at']);
        });

        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->foreignId('ai_provider_id')->nullable()->constrained()->restrictOnDelete();
            $table->foreignId('ai_credential_id')->nullable();
            $table->json('provider_settings')->nullable();
            $table->string('purpose', 16)->default('analysis');
            $table->foreign(['ai_provider_id', 'ai_credential_id'], 'workflow_provider_credential_fk')
                ->references(['ai_provider_id', 'id'])->on('ai_credentials')->restrictOnDelete();
        });

        Schema::table('api_usage_logs', function (Blueprint $table) {
            $table->string('model', 48)->default('mock-deterministic-v1');
            $table->string('provider_request_id', 96)->nullable();
            $table->string('error_code', 32)->nullable();
            $table->index(['provider', 'created_at']);
        });

        DB::table('ai_providers')->insert([
            'adapter_key' => 'openai', 'model' => 'gpt-6-luna', 'reasoning_effort' => 'none',
            'max_output_tokens' => 600, 'timeout_seconds' => 15, 'retry_limit' => 0,
            'created_at' => now(), 'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        Schema::table('api_usage_logs', function (Blueprint $table) {
            $table->dropIndex(['provider', 'created_at']);
            $table->dropColumn(['model', 'provider_request_id', 'error_code']);
        });
        Schema::table('ai_workflows', function (Blueprint $table) {
            $table->dropForeign('workflow_provider_credential_fk');
            $table->dropConstrainedForeignId('ai_provider_id');
            $table->dropColumn(['ai_credential_id', 'provider_settings', 'purpose']);
        });
        Schema::dropIfExists('ai_credentials');
        Schema::dropIfExists('ai_providers');
    }
};
