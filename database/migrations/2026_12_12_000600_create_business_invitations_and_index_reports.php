<?php

use App\Enums\BusinessRole;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('business_invitations', function (Blueprint $table) {
            $table->id();
            $table->uuid('public_id')->unique();
            $table->foreignId('business_id')->constrained()->restrictOnDelete();
            $table->foreignId('invited_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('accepted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('email');
            $table->enum('role', [BusinessRole::Staff->value, BusinessRole::Viewer->value]);
            $table->char('token_hash', 64)->unique();
            $table->timestamp('expires_at');
            $table->timestamp('accepted_at')->nullable();
            $table->timestamp('revoked_at')->nullable();
            $table->timestamps();
            $table->index(['business_id', 'email', 'id']);
            $table->index(['business_id', 'accepted_at', 'revoked_at', 'expires_at'], 'business_invitations_pending_index');
        });

        Schema::table('strategic_plans', function (Blueprint $table) {
            $table->index(['business_id', 'created_at', 'id'], 'strategic_plans_history_index');
        });
    }

    public function down(): void
    {
        Schema::table('strategic_plans', function (Blueprint $table) {
            $table->dropIndex('strategic_plans_history_index');
        });
        Schema::dropIfExists('business_invitations');
    }
};
