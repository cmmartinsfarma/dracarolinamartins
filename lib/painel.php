<?php
declare(strict_types=1);

/**
 * Autenticação compartilhada do painel (/painel/ e /painel/voucher.php).
 * Senha única verificada contra o hash; sessão de servidor restrita a /painel/.
 */

const PAINEL_HASH = '$2y$10$.fKKGa87250lMU7oW089fOcrUtknSal6W/z..WAxzqQ55dId4z/fG';

function painel_session_start(): void
{
    $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    session_name('qn_painel');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/painel/',
        'secure'   => $https,
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    session_start();
}

function painel_logout(): void
{
    $_SESSION = [];
    session_destroy();
}
