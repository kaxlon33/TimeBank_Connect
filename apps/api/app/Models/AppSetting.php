<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Admin-editable key/value settings (value is JSON), e.g.
 *   starter_credit => 3
 *   matching       => { weights: {...}, max_distance_km, min_score, max_results }
 */
class AppSetting extends Model
{
    public const CREATED_AT = null;

    /** Used until the admin saves the Settings page. */
    public const MATCHING_DEFAULTS = [
        'weights' => ['skill' => 40, 'location' => 25, 'availability' => 15, 'reputation' => 20],
        'max_distance_km' => 25, 'min_score' => 30, 'max_results' => 10,
    ];

    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'key',
        'value',
    ];

    protected function casts(): array
    {
        return [
            'value' => 'json',
            'updated_at' => 'datetime',
        ];
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    /** The rules for suggesting helpers, as saved on the admin Settings page. */
    public static function matching(): array
    {
        return static::getValue('matching', self::MATCHING_DEFAULTS);
    }

    /** Uncached read helper. */
    public static function getValue(string $key, mixed $default = null): mixed
    {
        $setting = static::query()->find($key);

        return $setting?->value ?? $default;
    }
}
