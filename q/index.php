<?php
declare(strict_types=1);

/**
 * Gate do presente do Quebra-Nozes — versão PHP.
 * Espelha a lógica de server.js (usada na staging, com Node).
 *
 * Regras:
 *  - dentro da janela: serve o presente e grava o cookie de 60 dias;
 *  - depois da janela: com cookie serve o presente, sem cookie serve locked.html (403);
 *  - preview (?preview_state=locked|active&key=...) só vale com PREVIEW_KEY definida.
 */

require __DIR__ . '/../lib/events.php';

const ACTIVATION_END = '2026-12-19T23:59:59-03:00';
const PREVIEW_KEY = '';
const COOKIE_NAME = 'qn2026_activated';
const COOKIE_TTL = 5184000; // 60 dias
const COOKIE_PATH = '/';

date_default_timezone_set('America/Sao_Paulo');

$end = new DateTimeImmutable(ACTIVATION_END);
$now = new DateTimeImmutable('now');
$hasCookie = isset($_COOKIE[COOKIE_NAME]) && $_COOKIE[COOKIE_NAME] === '1';

$preview = null;
if (PREVIEW_KEY !== '' && isset($_GET['preview_state'])) {
    $state = $_GET['preview_state'];
    $key = is_string($_GET['key'] ?? null) ? $_GET['key'] : '';
    if (($state === 'locked' || $state === 'active') && hash_equals(PREVIEW_KEY, $key)) {
        $preview = $state;
    }
}

$inWindow = $now <= $end;
$allowed = $preview !== null ? $preview === 'active' : ($inWindow || $hasCookie);

if ($preview !== null) {
    $source = $preview === 'active' ? 'preview-active' : 'preview-locked';
} elseif ($inWindow) {
    $source = 'window';
} elseif ($hasCookie) {
    $source = 'cookie';
} else {
    $source = 'locked';
}

header('X-Robots-Tag: noindex, nofollow');
header('X-QN-Access: ' . $source);
header('X-QN-Now: ' . $now->format('c'));
header('X-QN-End: ' . $end->format('c'));
header('Cache-Control: private, no-store, max-age=0');
header('Vary: Cookie');

if ($allowed && !$hasCookie && $preview === null) {
    setcookie(COOKIE_NAME, '1', [
        'expires' => time() + COOKIE_TTL,
        'path' => COOKIE_PATH,
        'secure' => true,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);

    $userAgent = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
    if (!events_is_bot($userAgent)) {
        $tag = events_tag($_GET['t'] ?? null);
        $record = [
            'event' => 'gift_open',
            'path' => '/q',
            'os' => events_os($userAgent),
            'utm' => events_utm($_GET),
        ];
        if ($tag !== '') {
            $record['tag'] = $tag;
        }
        events_append($record);
    }
}

$file = __DIR__ . ($allowed ? '/index.html' : '/locked.html');

if (!is_file($file)) {
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Serviço indisponível.';
    exit;
}

if (!$allowed) {
    http_response_code(403);
    header('X-QN-Locked: 1');
}

header('Content-Type: text/html; charset=utf-8');
readfile($file);
