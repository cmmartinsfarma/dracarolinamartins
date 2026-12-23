<?php
declare(strict_types=1);

/**
 * Configuração compartilhada do voucher (/v e editor do painel).
 *
 * Prioridade:
 *  1. data/voucher-config.json (editado pelo painel, fora do Git e bloqueado na web)
 *  2. v/config.json (valores padrão versionados no repositório)
 */

function voucher_defaults(): array
{
    return [
        'valor' => 'R$ 100',
        'aplicacao' => 'em qualquer procedimento',
        'validade' => '31 de janeiro de 2027',
        'validadeCurta' => '31/01/2027',
        'eventoFim' => '2027-01-31T23:59:59-03:00',
        'whatsapp' => '5516992133717',
        'mensagemWhatsapp' => 'Olá! Estou com meu voucher da Dra. Carolina Martins e quero usar o crédito em um procedimento.',
    ];
}

function voucher_read_json(string $path): ?array
{
    $raw = @file_get_contents($path);
    if (!is_string($raw)) {
        return null;
    }
    $raw = preg_replace('/^\xEF\xBB\xBF/', '', $raw);
    $data = json_decode((string) $raw, true);
    return is_array($data) ? $data : null;
}

function voucher_override_path(): string
{
    return __DIR__ . '/../data/voucher-config.json';
}

function voucher_config(): array
{
    $config = voucher_defaults();

    $sources = [
        __DIR__ . '/../v/config.json',
        voucher_override_path(),
    ];

    foreach ($sources as $path) {
        $data = voucher_read_json($path);
        if ($data === null) {
            continue;
        }
        foreach ($config as $key => $fallback) {
            if (isset($data[$key]) && is_string($data[$key]) && trim($data[$key]) !== '') {
                $config[$key] = trim($data[$key]);
            }
        }
    }

    return $config;
}
