<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /** Lets each person remove a cancelled request from their own list. The other person keeps it. */
    public function up(): void
    {
        Schema::table('help_requests', function (Blueprint $table) {
            $table->timestamp('hidden_by_requester_at')->nullable()->after('status');
            $table->timestamp('hidden_by_provider_at')->nullable()->after('hidden_by_requester_at');
        });
    }

    public function down(): void
    {
        Schema::table('help_requests', function (Blueprint $table) {
            $table->dropColumn(['hidden_by_requester_at', 'hidden_by_provider_at']);
        });
    }
};
