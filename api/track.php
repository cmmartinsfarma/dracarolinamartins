<?php
declare(strict_types=1);

/**
 * POST /api/track — medição anônima do tutorial.
 * Aceita JSON até 4 KB e grava {evento, caminho, SO, UTM} em data/.
 */

require __DIR__ . '/../lib/events.php';

header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    exit;
}

$raw = file_get_contents('php://input');
if ($raw === false || strlen($raw) > 4096) {
    http_response_code(413);
    exit;
}

$payload = json_decode($raw, true);
if (!is_array($payload)) {
    http_response_code(400);
    exit;
}

$event = $payload['event'] ?? '';
if (!is_string($event) || preg_match('/^[a-z_]{1,40}$/', $event) !== 1) {
    http_response_code(400);
    exit;
}

$os = $payload['os'] ?? '';
$os = in_array($os, ['ios', 'android', 'other'], true) ? $os : 'other';
$path = is_string($payload['path'] ?? null) ? substr($payload['path'], 0, 120) : '';
$utm = events_utm(is_array($payload['utm'] ?? null) ? $payload['utm'] : []);

events_append([
    'event' => $event,
    'path' => $path,
    'os' => $os,
    'utm' => $utm,
]);

http_response_code(204);
exit;
