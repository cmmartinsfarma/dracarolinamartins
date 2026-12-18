<?php
declare(strict_types=1);

/**
 * POST /acompanhamento/api — porta de entrada do portal do paciente.
 *
 * Ações: session | identify | verify | summary | logout | guides
 * O token da tag nunca é gravado em log. A API do gerenciador é a única fonte
 * de dados; este endpoint só valida a sessão e repassa o resumo mínimo.
 */

require __DIR__ . '/../lib/portal.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['state' => 'error', 'error' => 'method_not_allowed']);
    exit;
}

$raw = file_get_contents('php://input');
if ($raw === false || strlen($raw) > 8192) {
    http_response_code(400);
    echo json_encode(['state' => 'error', 'error' => 'bad_request']);
    exit;
}

$payload = json_decode($raw, true);
if (!is_array($payload)) {
    http_response_code(400);
    echo json_encode(['state' => 'error', 'error' => 'bad_request']);
    exit;
}

$action = is_string($payload['action'] ?? null) ? $payload['action'] : '';

switch ($action) {
    case 'guides':
        // O JSON bruto fica em lib/ (bloqueado na web). Em produção só saem
        // os guias marcados com "revisado": true; rascunhos apenas localmente.
        $rawGuias = @file_get_contents(__DIR__ . '/../lib/guias.json');
        $dataGuias = is_string($rawGuias) ? json_decode($rawGuias, true) : null;
        $guias = [];
        foreach (is_array($dataGuias['guias'] ?? null) ? $dataGuias['guias'] : [] as $guia) {
            if (is_array($guia) && ($guia['revisado'] ?? false) === true) {
                $guias[] = $guia;
            }
        }
        portal_respond(['guias' => $guias]);
        break;

    case 'session':
        portal_emit_session_summary();
        break;

    case 'identify':
        $token = portal_clean_token($payload['t'] ?? null);
        if ($token === null) {
            portal_respond(['state' => 'invalid']);
        }

        // Mesmo aparelho, mesma tag: entra direto.
        $session = portal_session_token();
        if ($session !== null && hash_equals($session, $token)) {
            portal_emit_session_summary();
        }

        $res = portal_api('identify', ['token' => $token]);
        if (!$res['ok']) {
            portal_respond(['state' => 'error', 'error' => 'upstream']);
        }
        if (($res['data']['status'] ?? '') === 'confirm') {
            portal_respond([
                'state' => 'confirm',
                'consentVersion' => is_string($res['data']['consentVersion'] ?? null)
                    ? $res['data']['consentVersion']
                    : '',
            ]);
        }
        portal_respond(['state' => 'invalid']);
        break;

    case 'verify':
        $token = portal_clean_token($payload['t'] ?? null);
        if ($token === null) {
            portal_respond(['state' => 'invalid']);
        }

        $last4 = preg_replace('/\D/', '', is_string($payload['last4'] ?? null) ? $payload['last4'] : '');
        if (!is_string($last4) || strlen($last4) !== 4) {
            portal_respond(['state' => 'confirm', 'error' => 'invalid_phone']);
        }

        $consent = ($payload['consent'] ?? false) === true;
        if (!$consent) {
            portal_respond(['state' => 'confirm', 'error' => 'consent']);
        }

        $version = is_string($payload['consentVersion'] ?? null)
            ? substr($payload['consentVersion'], 0, 40)
            : '';

        $res = portal_api('verify', [
            'token' => $token,
            'phoneLast4' => $last4,
            'consent' => true,
            'consentVersion' => $version,
        ]);

        if ($res['ok'] && is_array($res['data']['summary'] ?? null)) {
            portal_set_cookie($token);
            portal_respond(['state' => 'summary', 'summary' => $res['data']['summary']]);
        }

        $error = $res['error'];
        if ($error === 'invalid') {
            portal_respond(['state' => 'invalid']);
        }
        if ($error === 'invalid_phone') {
            portal_respond(['state' => 'confirm', 'error' => 'invalid_phone']);
        }
        if ($error === 'locked') {
            portal_respond([
                'state' => 'confirm',
                'error' => 'locked',
                'retryAfterSeconds' => is_int($res['data']['retryAfterSeconds'] ?? null)
                    ? $res['data']['retryAfterSeconds']
                    : 900,
            ]);
        }
        if ($error === 'consent_outdated' || $error === 'consent_required') {
            portal_respond(['state' => 'confirm', 'error' => 'consent_outdated']);
        }
        if ($error === 'phone_unavailable') {
            portal_respond(['state' => 'confirm', 'error' => 'phone_unavailable']);
        }
        if ($res['status'] === 401) {
            error_log('[acompanhamento] segredo da API recusado pelo gerenciador');
        }
        portal_respond(['state' => 'error', 'error' => 'upstream']);
        break;

    case 'summary':
        portal_emit_session_summary();
        break;

    case 'logout':
        portal_clear_cookie();
        portal_respond(['state' => 'need_tag']);
        break;

    default:
        portal_respond(['state' => 'error', 'error' => 'bad_action'], 400);
        break;
}
