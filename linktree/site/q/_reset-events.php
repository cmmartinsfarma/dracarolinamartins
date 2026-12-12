<?php
declare(strict_types=1);

/**
 * ARQUIVO TEMPORÁRIO — apagar do repositório logo depois do uso.
 * Arquiva o log do mês para zerar a contagem (o painel recomeça vazio).
 */

const RESET_TOKEN = '86aed2902ceecc4e4a3d17899112a2869857fab7b8c28f19';
const EVENTS_DIR = __DIR__ . '/../../data';

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex, nofollow');
header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'POST only']);
    exit;
}

if (!hash_equals(RESET_TOKEN, (string) ($_POST['token'] ?? ''))) {
    http_response_code(403);
    echo json_encode(['error' => 'forbidden']);
    exit;
}

$out = [];
foreach (glob(EVENTS_DIR . '/events-*.jsonl') ?: [] as $file) {
    $dest = $file . '.bak-' . gmdate('Ymd-His');
    $ok = @rename($file, $dest);
    $out[] = ['de' => basename($file), 'para' => basename($dest), 'ok' => (bool) $ok];
}

echo json_encode(['arquivados' => $out], JSON_UNESCAPED_SLASHES);
@unlink(__FILE__);
