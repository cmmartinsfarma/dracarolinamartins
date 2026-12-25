<?php
declare(strict_types=1);

/**
 * Gate do voucher (/v) — versão PHP.
 * Espelha a lógica de server.js (usada na staging, com Node).
 *
 * Os valores do voucher e a janela de ativação vêm de v/config.json.
 * A variável de ambiente V_ACTIVATION_END (opcional) sobrescreve a data.
 *
 * Regras:
 *  - dentro da janela: serve o voucher e grava o cookie de 60 dias;
 *  - depois da janela: com cookie serve o voucher, sem cookie serve locked.html (403);
 *  - preview (?preview_state=locked|active&key=...) só vale com PREVIEW_KEY definida.
 */

require __DIR__ . '/../lib/events.php';
require __DIR__ . '/../lib/voucher.php';

const PREVIEW_KEY = '';
const COOKIE_NAME = 'v_activated';
const COOKIE_TTL = 5184000; // 60 dias
const COOKIE_PATH = '/';

date_default_timezone_set('America/Sao_Paulo');

function voucher_render(string $html, array $config, bool $editMode = false): string
{
    $whatsapp = preg_replace('/\D+/', '', $config['whatsapp']);
    if (!is_string($whatsapp) || $whatsapp === '') {
        $whatsapp = '5516992133717';
    }

    $waUrl = 'https://wa.me/' . $whatsapp . '?text=' . rawurlencode($config['mensagemWhatsapp']);

    $configForJs = $config;
    $configForJs['whatsapp'] = $whatsapp;
    $json = json_encode(
        $configForJs,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT
    );
    if ($json === false) {
        $json = '{}';
    }

    $esc = static fn (string $value): string => htmlspecialchars($value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');

    return strtr($html, [
        '{{VALOR}}' => $esc($config['valor']),
        '{{APLICACAO}}' => $esc($config['aplicacao']),
        '{{VALIDADE}}' => $esc($config['validade']),
        '{{VALIDADE_CURTA}}' => $esc($config['validadeCurta']),
        '{{EVENTO_FIM}}' => $esc($config['eventoFim']),
        '{{WA_URL}}' => $esc($waUrl),
        '{{CONFIG_JSON}}' => $json,
        '{{EDITOR_BOOT}}' => $editMode ? '<script>window.__vEditMode = true;</script>' : '',
        '{{EDITOR_HEAD}}' => $editMode ? '<link rel="stylesheet" href="editor.css?v=1">' : '',
        '{{EDITOR_SCRIPTS}}' => $editMode ? '<script src="editor.js?v=1"></script>' : '',
    ]);
}

$config = voucher_config();

$endRaw = getenv('V_ACTIVATION_END');
if (!is_string($endRaw) || trim($endRaw) === '') {
    $endRaw = $config['eventoFim'];
}
try {
    $end = new DateTimeImmutable($endRaw);
} catch (Throwable $e) {
    $end = new DateTimeImmutable('2027-01-31T23:59:59-03:00');
}

$previewKey = getenv('V_PREVIEW_KEY');
if (!is_string($previewKey) || $previewKey === '') {
    $previewKey = PREVIEW_KEY;
}

$now = new DateTimeImmutable('now');
$hasCookie = isset($_COOKIE[COOKIE_NAME]) && $_COOKIE[COOKIE_NAME] === '1';

$editRequested = (($_GET['edit'] ?? '') === '1');
$editAuthorized = false;
if ($editRequested) {
    $editKey = is_string($_GET['key'] ?? null) ? $_GET['key'] : '';
    if ($previewKey !== '' && $editKey !== '' && hash_equals($previewKey, $editKey)) {
        $editAuthorized = true;
    }
    if (!$editAuthorized && isset($_COOKIE['qn_painel'])) {
        session_name('qn_painel');
        if (@session_start()) {
            $editAuthorized = !empty($_SESSION['painel_ok']);
            session_write_close();
        }
    }
    if (!$editAuthorized) {
        http_response_code(403);
        header('X-Robots-Tag: noindex, nofollow');
        header('Cache-Control: no-store, max-age=0');
        header('Content-Type: text/html; charset=utf-8');
        echo '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Editor do envelope</title><body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#4C0D16;color:#FFF8F3;font-family:system-ui,sans-serif;text-align:center;padding:24px"><main><h1 style="font-weight:500">Editor do envelope</h1><p>Entre no painel para editar o envelope.</p><p><a style="color:#E4C48B" href="/painel/?next=%2Fv%2F%3Fedit%3D1">Ir para o login do painel</a></p></main></body></html>';
        exit;
    }
}

$preview = null;
if ($previewKey !== '' && isset($_GET['preview_state'])) {
    $state = $_GET['preview_state'];
    $key = is_string($_GET['key'] ?? null) ? $_GET['key'] : '';
    if (($state === 'locked' || $state === 'active') && hash_equals($previewKey, $key)) {
        $preview = $state;
    }
}

$inWindow = $now <= $end;
$allowed = $editAuthorized ? true : ($preview !== null ? $preview === 'active' : ($inWindow || $hasCookie));

if ($editAuthorized) {
    $source = 'edit';
} elseif ($preview !== null) {
    $source = $preview === 'active' ? 'preview-active' : 'preview-locked';
} elseif ($inWindow) {
    $source = 'window';
} elseif ($hasCookie) {
    $source = 'cookie';
} else {
    $source = 'locked';
}

header('X-Robots-Tag: noindex, nofollow');
header('X-V-Access: ' . $source);
header('X-V-Now: ' . $now->format('c'));
header('X-V-End: ' . $end->format('c'));
header('Cache-Control: private, no-store, max-age=0');
header('Vary: Cookie');

if ($allowed && !$hasCookie && $preview === null && !$editAuthorized) {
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
            'path' => '/v',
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
$raw = @file_get_contents($file);
if (!is_string($raw)) {
    http_response_code(500);
    header('Content-Type: text/plain; charset=utf-8');
    echo 'Serviço indisponível.';
    exit;
}

if (!$allowed) {
    http_response_code(403);
    header('X-V-Locked: 1');
}

header('Content-Type: text/html; charset=utf-8');
echo $allowed ? voucher_render($raw, $config, $editAuthorized) : $raw;
