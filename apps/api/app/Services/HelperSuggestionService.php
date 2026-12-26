<?php

namespace App\Services;

use App\Models\AppSetting;
use App\Models\Area;
use App\Models\Skill;
use App\Models\User;
use App\Support\Geo;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;

/**
 * Suggests helpers for a request with a simple, explainable score (no machine learning).
 *
 * The score is out of 100. The admin's Settings page decides how much each part is worth:
 *   - Skill match: full marks if one of their titles shares a word with this skill, half if only
 *     the category is the same.
 *   - Distance: full marks in the same area, falling in a straight line to 0 at the maximum distance.
 *   - Availability: full marks if the helper has set any times they are free.
 *   - Reputation: the helper's trust score out of 100.
 *
 * The same page sets the maximum distance, the minimum score and how many helpers are shown.
 * Only active members who offer a skill in the same category are considered, one entry per helper.
 * Equal scores put the most recently active helper first.
 */
final class HelperSuggestionService
{
    /** Words too general to show that two skills are alike. */
    private const COMMON_WORDS = ['and', 'the', 'for', 'with', 'your', 'help', 'lesson', 'lessons', 'class', 'classes', 'basic', 'simple', 'beginner'];

    /** @return list<array{user: User, score: int, distance_km: ?float, reasons: list<string>}> */
    public function suggest(Skill $skill, User $requester): array
    {
        $settings = AppSetting::matching();
        $wanted = $this->words($skill->title);

        return Skill::query()->listable()
            ->where('skills.category_id', $skill->category_id)
            ->where('skills.user_id', '!=', $requester->id)
            ->with(['user.area', 'user.availabilitySlots:id,user_id'])
            ->get()
            ->groupBy('user_id')
            ->map(fn (Collection $offers) => $this->score($offers, $wanted, $requester->area, $settings))
            // A helper whose distance is unknown is kept: they earn no distance points instead.
            ->filter(fn (array $row) => ($row['distance_km'] === null || $row['distance_km'] <= $settings['max_distance_km'])
                && $row['score'] >= $settings['min_score'])
            ->sort(fn (array $a, array $b) => [$b['score'], $b['user']->last_active_at] <=> [$a['score'], $a['user']->last_active_at])
            ->take($settings['max_results'])
            ->values()
            ->all();
    }

    /**
     * @param  Collection<int, Skill>  $offers  one helper's skills in this category
     * @param  list<string>  $wanted
     * @return array{user: User, score: int, distance_km: ?float, reasons: list<string>}
     */
    private function score(Collection $offers, array $wanted, ?Area $here, array $settings): array
    {
        $helper = $offers->first()->user;
        $weights = $settings['weights'];

        // Skill match.
        $similar = $offers->contains(fn (Skill $offer) => array_intersect($wanted, $this->words($offer->title)) !== []);
        $points = $weights['skill'] * ($similar ? 1 : 0.5);
        $reasons = [$similar ? 'Very similar skill' : 'Same kind of skill'];

        // Distance, only when both areas have a position.
        $km = null;
        $theirs = $helper->area;
        if ($here?->latitude !== null && $theirs?->latitude !== null) {
            $km = Geo::distanceKm((float) $here->latitude, (float) $here->longitude, (float) $theirs->latitude, (float) $theirs->longitude);
            $points += $weights['location'] * max(0, 1 - $km / $settings['max_distance_km']);
            $reasons[] = match (true) {
                $km < 0.2 => 'In your area',
                $km < 10 => sprintf('%.1f km away', $km),
                default => number_format(round($km)).' km away',
            };
        }

        // Availability.
        if ($helper->availabilitySlots->isNotEmpty()) {
            $points += $weights['availability'];
            $reasons[] = 'Has set free times';
        }

        // Reputation.
        $trust = (float) $helper->trust_score;
        $points += $weights['reputation'] * $trust / 100;
        $reasons[] = 'Trust score '.(int) round($trust);

        // Activity gives no points; it only explains and breaks ties.
        $days = $this->daysSince($helper->last_active_at);
        if ($days !== null && $days <= 7) {
            $reasons[] = 'Active this week';
        } elseif ($days !== null && $days <= 30) {
            $reasons[] = 'Active this month';
        }

        return ['user' => $helper, 'score' => (int) min(100, round($points)), 'distance_km' => $km !== null ? round($km, 1) : null, 'reasons' => $reasons];
    }

    /** @return list<string> */
    private function words(string $title): array
    {
        $words = preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($title), -1, PREG_SPLIT_NO_EMPTY) ?: [];

        return array_values(array_filter($words, fn (string $w) => mb_strlen($w) >= 3 && ! in_array($w, self::COMMON_WORDS, true)));
    }

    private function daysSince(?CarbonInterface $when): ?int
    {
        return $when === null ? null : (int) $when->diffInDays(now(), true);
    }
}
