<?php
declare(strict_types=1);

/**
 * Ponte para o editor visual do envelope (/v/?edit=1).
 * Garante a sessão do painel com cookie válido no domínio todo e redireciona.
 */

require __DIR__ . '/../lib/painel.php';

header('Cache-Control: no-store, max-age=0');
header('X-Robots-Tag: noindex, nofollow');

painel_session_start();

if (empty($_SESSION['painel_ok'])) {
    header('Location: /painel/?next=' . rawurlencode('/painel/envelope.php'));
    exit;
}

$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
    || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

setcookie(session_name(), session_id(), [
    'expires' => 0,
    'path' => '/',
    'secure' => $https,
    'httponly' => true,
    'samesite' => 'Lax',
]);

header('Location: /v/?edit=1');
exit;
