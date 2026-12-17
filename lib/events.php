<?php
declare(strict_types=1);

/**
 * Medição anônima compartilhada entre o gate (/q) e o endpoint (/api/track).
 * Sem cookie, sem IP e sem referrer: só evento, caminho, SO, UTM e tag.
 */

const EVENTS_DIR = __DIR__ . '/../data';
const EVENTS_UTM_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term'];
const EVENTS_BOT_RE = '/bot|crawler|spider|preview|facebookexternalhit|whatsapp|slack|telegram/i';

function events_os(string $userAgent): string
{
    if (preg_match('/iPhone|iPad|iPod/i', $userAgent)) {
        return 'ios';
    }
    if (preg_match('/Android/i', $userAgent)) {
        return 'android';
    }
    return 'other';
}

function events_tag(mixed $raw): string
{
    $clean = preg_replace('/[^A-Za-z0-9]/', '', is_string($raw) ? $raw : '');
    return substr(strtoupper((string) $clean), 0, 32);
}

/**
 * @param array<string, mixed> $source
 * @return array<string, string>
 */
function events_utm(array $source): array
{
    $out = [];
    foreach (EVENTS_UTM_KEYS as $key) {
        $value = $source[$key] ?? null;
        if (is_string($value) && $value !== '') {
            $out[$key] = substr($value, 0, 80);
        }
    }
    return $out;
}

/**
 * @param array<string, mixed> $record
 */
function events_append(array $record): void
{
    if (!is_dir(EVENTS_DIR) && !@mkdir(EVENTS_DIR, 0750, true) && !is_dir(EVENTS_DIR)) {
        return;
    }

    $file = sprintf('%s/events-%s.jsonl', EVENTS_DIR, gmdate('Y-m'));
    $line = json_encode(
        ['at' => gmdate('c')] + $record,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );

    if ($line !== false) {
        @file_put_contents($file, $line . "\n", FILE_APPEND | LOCK_EX);
    }
}

function events_is_bot(string $userAgent): bool
{
    return $userAgent === '' || preg_match(EVENTS_BOT_RE, $userAgent) === 1;
}
