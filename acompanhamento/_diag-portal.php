<?php
declare(strict_types=1);
// Diagnóstico temporário do portal (remover após o teste).
if (($_GET['k'] ?? '') !== 'diag-7f3a9c1e') {
    http_response_code(404);
    exit;
}
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$out = [
    'php' => PHP_VERSION,
    'curl' => function_exists('curl_init'),
    'allow_url_fopen' => ini_get('allow_url_fopen'),
    'openssl' => extension_loaded('openssl'),
    'sapi' => PHP_SAPI,
];

$url = 'https://gerenciadoria.vercel.app/api/acompanhamento';
$body = json_encode(['action' => 'identify', 'token' => 'TESTTOKEN1234567890AB']);
$headers = ['Content-Type: application/json', 'Accept: application/json'];

if (function_exists('curl_init')) {
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => $headers,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_FOLLOWLOCATION => false,
    ]);
    $raw = curl_exec($ch);
    $out['curl_status'] = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $out['curl_errno'] = curl_errno($ch);
    $out['curl_error'] = curl_error($ch);
    $out['curl_body'] = is_string($raw) ? substr($raw, 0, 200) : null;
    curl_close($ch);
}

$ctx = stream_context_create([
    'http' => [
        'method' => 'POST',
        'header' => implode("\r\n", $headers),
        'content' => $body,
        'timeout' => 8,
        'ignore_errors' => true,
    ],
]);
$http_response_header = null;
$raw2 = @file_get_contents($url, false, $ctx);
$out['stream_body'] = is_string($raw2) ? substr($raw2, 0, 200) : null;
$out['stream_status'] = $http_response_header[0] ?? null;
$out['stream_error'] = error_get_last()['message'] ?? null;

echo json_encode($out);
