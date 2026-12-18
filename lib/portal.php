<?php
declare(strict_types=1);

/**
 * Portal do paciente (/acompanhamento).
 *
 * O site NÃO armazena dados clínicos: apenas repassa o token da tag ao
 * gerenciador e devolve o resumo mínimo. A sessão é de servidor: o cookie é
 * um id aleatório HttpOnly, restrito a /acompanhamento/, válido por 30 dias;
 * o token fica em data/portal-sessions/ (fora do Git e bloqueado na web).
 *
 * Este arquivo fica em lib/ (bloqueado pelo .htaccess e pelo server.js).
 */

// Configuração por ambiente (sem segredos no repositório, que é público).
// O endpoint do gerenciador é protegido pelo token da paciente (144 bits),
// pela confirmação dos 4 dígitos do telefone e pelo bloqueio após erros.
define('PORTAL_API_URL', getenv('ACOMPANHAMENTO_API_URL') ?: 'https://gerenciadoria.vercel.app/api/acompanhamento');
define('PORTAL_API_SECRET', getenv('ACOMPANHAMENTO_SECRET') ?: '');
const PORTAL_COOKIE_NAME = 'qn_acompanhamento';
const PORTAL_COOKIE_PATH = '/acompanhamento/';
const PORTAL_COOKIE_TTL = 2592000; // 30 dias
const PORTAL_SESSION_DIR = __DIR__ . '/../data/portal-sessions';
const PORTAL_TOKEN_RE = '/^[A-Za-z0-9_-]{16,64}$/';
const PORTAL_WHATSAPP = '5516992133717';

function portal_clean_token(mixed $raw): ?string
{
    if (!is_string($raw)) {
        return null;
    }
    return preg_match(PORTAL_TOKEN_RE, $raw) === 1 ? $raw : null;
}

function portal_is_https(): bool
{
    $https = $_SERVER['HTTPS'] ?? '';
    if (is_string($https) && $https !== '' && strtolower($https) !== 'off') {
        return true;
    }
    $proto = strtolower(trim(explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? ''))[0]));
    return $proto === 'https';
}

function portal_session_id(): ?string
{
    $value = $_COOKIE[PORTAL_COOKIE_NAME] ?? null;
    return is_string($value) && preg_match('/^[a-f0-9]{64}$/', $value) === 1 ? $value : null;
}

function portal_session_file(string $sid): string
{
    return PORTAL_SESSION_DIR . '/' . $sid . '.json';
}

/**
 * Sessão de servidor: o cookie é só um id aleatório; o token da tag fica em
 * data/portal-sessions/ (fora do docroot lógico, bloqueado na web).
 */
function portal_session_token(): ?string
{
    $sid = portal_session_id();
    if ($sid === null) {
        return null;
    }
    $file = portal_session_file($sid);
    $raw = @file_get_contents($file);
    if ($raw === false) {
        return null;
    }
    $data = json_decode($raw, true);
    $token = is_array($data) ? portal_clean_token($data['t'] ?? null) : null;
    $expires = is_array($data) && is_int($data['exp'] ?? null) ? $data['exp'] : 0;
    if ($token === null || $expires <= time()) {
        @unlink($file);
        return null;
    }
    return $token;
}

function portal_set_cookie(string $token): void
{
    $expires = time() + PORTAL_COOKIE_TTL;
    $sid = bin2hex(random_bytes(32));
    if (!is_dir(PORTAL_SESSION_DIR) && !@mkdir(PORTAL_SESSION_DIR, 0750, true) && !is_dir(PORTAL_SESSION_DIR)) {
        error_log('[acompanhamento] não foi possível criar a pasta de sessões');
        return;
    }
    $payload = json_encode(['t' => $token, 'exp' => $expires], JSON_UNESCAPED_SLASHES);
    $file = portal_session_file($sid);
    if ($payload === false || @file_put_contents($file, $payload, LOCK_EX) === false) {
        error_log('[acompanhamento] não foi possível gravar a sessão');
        return;
    }
    @chmod($file, 0600);

    if (PHP_VERSION_ID >= 70300) {
        setcookie(PORTAL_COOKIE_NAME, $sid, [
            'expires' => $expires,
            'path' => PORTAL_COOKIE_PATH,
            'secure' => portal_is_https(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
    } else {
        setcookie(PORTAL_COOKIE_NAME, $sid, $expires, PORTAL_COOKIE_PATH . '; samesite=Lax', '', portal_is_https(), true);
    }
    $_COOKIE[PORTAL_COOKIE_NAME] = $sid;
}

function portal_clear_cookie(): void
{
    $sid = portal_session_id();
    if ($sid !== null) {
        @unlink(portal_session_file($sid));
    }
    setcookie(PORTAL_COOKIE_NAME, '', [
        'expires' => time() - 3600,
        'path' => PORTAL_COOKIE_PATH,
        'secure' => portal_is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    unset($_COOKIE[PORTAL_COOKIE_NAME]);
}

/**
 * Chama a API do gerenciador. Nunca registra o token em log.
 *
 * @param array<string, mixed> $payload
 * @return array{ok:bool, status:int, data:array<string, mixed>|null, error:string}
 */
function portal_api(string $action, array $payload): array
{
    $body = json_encode(
        ['action' => $action] + $payload,
        JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
    );
    if ($body === false) {
        return ['ok' => false, 'status' => 0, 'data' => null, 'error' => 'encode'];
    }

    $headers = [
        'Content-Type: application/json',
        'Accept: application/json',
    ];
    if (PORTAL_API_SECRET !== '') {
        $headers[] = 'X-Acompanhamento-Key: ' . PORTAL_API_SECRET;
    }

    $raw = false;
    $status = 0;
    $transportError = '';

    if (function_exists('curl_init')) {
        $ch = curl_init(PORTAL_API_URL);
        if ($ch !== false) {
            curl_setopt_array($ch, [
                CURLOPT_POST => true,
                CURLOPT_POSTFIELDS => $body,
                CURLOPT_HTTPHEADER => $headers,
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT => 4,
                CURLOPT_TIMEOUT => 8,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_FOLLOWLOCATION => false,
            ]);
            $raw = curl_exec($ch);
            $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
            if ($raw === false) {
                $transportError = curl_error($ch);
            }
            curl_close($ch);
        } else {
            $transportError = 'curl_init';
        }
    } else {
        $context = stream_context_create([
            'http' => [
                'method' => 'POST',
                'header' => implode("\r\n", $headers),
                'content' => $body,
                'timeout' => 8,
                'ignore_errors' => true,
            ],
        ]);
        $raw = @file_get_contents(PORTAL_API_URL, false, $context);
        if (isset($http_response_header) && is_array($http_response_header)) {
            foreach ($http_response_header as $line) {
                if (preg_match('#^HTTP/\S+\s+(\d{3})#', $line, $m) === 1) {
                    $status = (int) $m[1];
                }
            }
        }
        if ($raw === false) {
            $transportError = 'stream';
        }
    }

    if ($raw === false) {
        error_log('[acompanhamento] API indisponível: ' . ($transportError !== '' ? $transportError : 'sem resposta'));
        return ['ok' => false, 'status' => $status, 'data' => null, 'error' => 'upstream'];
    }

    $data = json_decode((string) $raw, true);
    if (!is_array($data)) {
        error_log('[acompanhamento] resposta inválida da API (HTTP ' . $status . ')');
        return ['ok' => false, 'status' => $status, 'data' => null, 'error' => 'upstream'];
    }

    return [
        'ok' => ($data['ok'] ?? false) === true,
        'status' => $status,
        'data' => $data,
        'error' => is_string($data['error'] ?? null) ? $data['error'] : '',
    ];
}

/**
 * @param array<string, mixed> $body
 */
function portal_respond(array $body, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store, max-age=0');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

/**
 * Devolve o resumo para a sessão atual, tratando sessão expirada/tag revogada.
 */
function portal_emit_session_summary(): void
{
    $token = portal_session_token();
    if ($token === null) {
        portal_respond(['state' => 'need_tag']);
    }

    $res = portal_api('summary', ['token' => $token]);
    if ($res['ok'] && is_array($res['data']['summary'] ?? null)) {
        portal_respond(['state' => 'summary', 'summary' => $res['data']['summary']]);
    }

    if ($res['status'] === 404 || $res['error'] === 'invalid' || $res['error'] === 'unauthorized') {
        portal_clear_cookie();
        portal_respond(['state' => 'invalid']);
    }

    portal_respond(['state' => 'error', 'error' => 'upstream']);
}
