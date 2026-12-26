<?php

namespace Tests\Feature;

use App\Models\AppSetting;
use App\Models\Area;
use App\Models\Country;
use App\Models\Skill;
use App\Models\SkillCategory;
use Database\Seeders\CountrySeeder;
use Tests\HelpRequestTestCase;

class SuggestedHelperTest extends HelpRequestTestCase
{
    private function offer(\App\Models\User $user, SkillCategory $category, string $title): Skill
    {
        $skill = new Skill(['category_id' => $category->id, 'title' => $title, 'description' => 'Help with '.$title]);
        $skill->user_id = $user->id;
        $skill->save();

        return $skill;
    }

    /** Save matching settings the way the admin Settings page does. Anything not given lets everybody through. */
    private function matching(array $weights = [], int $maxKm = 200, int $minScore = 0, int $maxResults = 50): void
    {
        $weights += ['skill' => 0, 'location' => 0, 'availability' => 0, 'reputation' => 0];

        AppSetting::updateOrCreate(['key' => 'matching'], ['value' => [
            'weights' => $weights, 'max_distance_km' => $maxKm, 'min_score' => $minScore, 'max_results' => $maxResults,
        ]]);
    }

    /** Puts the base skill in "repairs" and returns another repairs helper. */
    private function helper(string $name, string $title = 'Wheel truing', array $attributes = []): \App\Models\User
    {
        $repairs = SkillCategory::query()->where('slug', 'repairs')->firstOrFail();
        $this->skill->forceFill(['category_id' => $repairs->id])->save();

        $user = $this->member($name, 0);
        $user->forceFill($attributes)->save();
        $this->offer($user, $repairs, $title);

        return $user;
    }

    private function suggestedIds(): array
    {
        return array_column($this->as($this->alice)->getJson("/api/skills/{$this->skill->id}/helpers")->assertOk()->json('data'), 'id');
    }

    public function test_helpers_beyond_the_maximum_distance_are_left_out(): void
    {
        $this->seed(CountrySeeder::class);
        $gb = Country::query()->where('code', 'GB')->firstOrFail();
        $here = Area::query()->create(['country_id' => $gb->id, 'name' => 'Here', 'latitude' => 51.5, 'longitude' => -0.1]);
        $far = Area::query()->create(['country_id' => $gb->id, 'name' => 'Far', 'latitude' => 51.7, 'longitude' => -0.1]); // about 22 km
        $this->alice->forceFill(['area_id' => $here->id])->save();
        $distant = $this->helper('Dee Far', attributes: ['area_id' => $far->id]);

        $this->matching(['location' => 100], maxKm: 10);
        $this->assertNotContains($distant->id, $this->suggestedIds());

        $this->matching(['location' => 100], maxKm: 30);
        $this->assertContains($distant->id, $this->suggestedIds());
    }

    public function test_helpers_below_the_minimum_score_are_left_out(): void
    {
        $strong = $this->helper('Sam Strong', attributes: ['trust_score' => 90]);
        $weak = $this->helper('Wes Weak', attributes: ['trust_score' => 20]);

        $this->matching(['reputation' => 100], minScore: 50);
        $ids = $this->suggestedIds();

        $this->assertContains($strong->id, $ids);
        $this->assertNotContains($weak->id, $ids);
    }

    public function test_only_the_chosen_number_of_helpers_is_shown(): void
    {
        $this->helper('One Helper');
        $this->helper('Two Helper');

        $this->matching(['reputation' => 100], maxResults: 2);

        $this->assertCount(2, $this->suggestedIds()); // Bob is a third candidate
    }

    public function test_the_weights_decide_who_comes_first(): void
    {
        $trusted = $this->helper('Tia Trusted', attributes: ['trust_score' => 90]);
        $free = $this->helper('Fay Free', attributes: ['trust_score' => 10]);
        $free->availabilitySlots()->create(['weekday' => 1, 'start_time' => '09:00', 'end_time' => '12:00']);

        $this->matching(['reputation' => 100]);
        $this->assertSame($trusted->id, $this->suggestedIds()[0]);

        $this->matching(['availability' => 100]);
        $this->assertSame($free->id, $this->suggestedIds()[0]);
    }

    public function test_a_closer_skill_title_scores_higher_on_skill_match(): void
    {
        $other = $this->helper('Ola Other', 'Wheel truing', ['trust_score' => 90]);
        $similar = $this->helper('Sid Similar', 'Bike tune-up', ['trust_score' => 10]);

        $this->matching(['skill' => 100]);
        $rows = collect($this->as($this->alice)->getJson("/api/skills/{$this->skill->id}/helpers")->assertOk()->json('data'))->keyBy('id');

        $this->assertSame(100, $rows[$similar->id]['score']);
        $this->assertSame(50, $rows[$other->id]['score']);
    }

    public function test_the_closest_most_trusted_and_available_helper_comes_first(): void
    {
        $this->seed(CountrySeeder::class);
        $gb = Country::query()->where('code', 'GB')->firstOrFail();
        $hackney = Area::query()->create(['country_id' => $gb->id, 'name' => 'Hackney', 'latitude' => 51.5, 'longitude' => -0.1]);
        $this->alice->forceFill(['area_id' => $hackney->id])->save();

        $category = SkillCategory::query()->where('slug', 'repairs')->firstOrFail();
        $this->skill->forceFill(['category_id' => $category->id])->save();

        // Carol: same area, trusted, has set free times, active today.
        $carol = $this->member('Carol Close', 0);
        $carol->forceFill(['area_id' => $hackney->id, 'trust_score' => 90, 'last_active_at' => now()])->save();
        $carol->availabilitySlots()->create(['weekday' => 1, 'start_time' => '09:00', 'end_time' => '12:00']);
        $this->offer($carol, $category, 'Bike tune-up');

        // Dan: no area, low trust, nothing set, inactive for months.
        $dan = $this->member('Dan Distant', 0);
        $dan->forceFill(['trust_score' => 20, 'last_active_at' => now()->subMonths(4)])->save();
        $this->offer($dan, $category, 'Wheel truing');

        // Let weak matches through, so Dan can be compared with Carol.
        $this->matching(['skill' => 40, 'location' => 25, 'availability' => 15, 'reputation' => 20]);

        $ranked = $this->as($this->alice)->getJson("/api/skills/{$this->skill->id}/helpers")->assertOk()->json('data');

        $this->assertSame($carol->id, $ranked[0]['id']);
        $this->assertGreaterThan($ranked[1]['score'], $ranked[0]['score']);
        $this->assertContains('In your area', $ranked[0]['reasons']);
        $this->assertContains('Has set free times', $ranked[0]['reasons']);
        $this->assertNull(collect($ranked)->firstWhere('id', $dan->id)['distance_km']);
    }

    public function test_the_list_leaves_out_me_suspended_members_and_other_categories(): void
    {
        $category = SkillCategory::query()->create(['name' => 'Gardening', 'slug' => 'gardening']);
        $repairs = SkillCategory::query()->where('slug', 'repairs')->firstOrFail();
        $this->skill->forceFill(['category_id' => $repairs->id])->save();

        // Alice offers the same thing herself: she should not be suggested to herself.
        $this->offer($this->alice, $repairs, 'Shelf fitting');

        $suspended = $this->member('Eve Suspended', 0);
        $suspended->forceFill(['status' => 'suspended'])->save();
        $this->offer($suspended, $repairs, 'Painting');

        $gardener = $this->member('Frank Gardener', 0);
        $this->offer($gardener, $category, 'Hedge trimming');

        $ids = collect($this->as($this->alice)->getJson("/api/skills/{$this->skill->id}/helpers")->assertOk()->json('data'))->pluck('id');

        $this->assertNotContains($this->alice->id, $ids);
        $this->assertNotContains($suspended->id, $ids);
        $this->assertNotContains($gardener->id, $ids);
        $this->assertContains($this->bob->id, $ids); // Bob offers the base skill, so he is a helper too
    }

    public function test_a_helper_who_offers_two_skills_is_listed_once(): void
    {
        $repairs = SkillCategory::query()->where('slug', 'repairs')->firstOrFail();
        $this->skill->forceFill(['category_id' => $repairs->id])->save();

        $this->offer($this->bob, $repairs, 'Second Bob skill');

        $ids = collect($this->as($this->alice)->getJson("/api/skills/{$this->skill->id}/helpers")->assertOk()->json('data'))->pluck('id');

        $this->assertSame(1, $ids->filter(fn ($id) => $id === $this->bob->id)->count());
    }

    public function test_guests_cannot_ask_for_suggestions(): void
    {
        $this->getJson("/api/skills/{$this->skill->id}/helpers")->assertUnauthorized();
    }
}
