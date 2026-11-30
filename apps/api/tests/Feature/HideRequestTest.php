<?php

namespace Tests\Feature;

use Tests\HelpRequestTestCase;

/** A cancelled request can be removed from one person's list without affecting the other person. */
class HideRequestTest extends HelpRequestTestCase
{
    public function test_a_cancelled_request_is_removed_from_my_list_only(): void
    {
        $id = $this->ask();
        $this->as($this->alice)->postJson("/api/help-requests/{$id}/cancel")->assertOk();

        $this->as($this->alice)->postJson("/api/help-requests/{$id}/hide")->assertOk();

        $this->as($this->alice)->getJson('/api/help-requests?box=sent')->assertOk()->assertJsonCount(0, 'data');
        $this->as($this->bob)->getJson('/api/help-requests?box=received')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_a_request_cancelled_by_the_requester_is_hidden_from_the_helper(): void
    {
        $id = $this->ask();
        $this->as($this->alice)->postJson("/api/help-requests/{$id}/cancel")->assertOk();

        $this->as($this->bob)->getJson('/api/help-requests?box=received')->assertOk()->assertJsonCount(0, 'data');
        $this->as($this->alice)->getJson('/api/help-requests?box=sent')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_only_a_cancelled_request_can_be_removed(): void
    {
        $id = $this->ask();

        $this->as($this->alice)->postJson("/api/help-requests/{$id}/hide")->assertStatus(409);
        $this->as($this->alice)->getJson('/api/help-requests?box=sent')->assertJsonCount(1, 'data');
    }

    public function test_a_stranger_cannot_remove_someone_elses_request(): void
    {
        $id = $this->ask();
        $this->as($this->alice)->postJson("/api/help-requests/{$id}/cancel")->assertOk();

        $this->as($this->member('Stranger', 0))->postJson("/api/help-requests/{$id}/hide")->assertNotFound();
    }
}
