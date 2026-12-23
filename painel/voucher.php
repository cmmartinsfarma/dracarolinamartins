<?php
declare(strict_types=1);

/**
 * Editor do voucher (/v) dentro do painel protegido por senha.
 *
 * Lê os valores atuais (v/config.json + data/voucher-config.json) e grava as
 * alterações em data/voucher-config.json, fora do Git e bloqueado pelo .htaccess.
 */

require __DIR__ . '/../lib/painel.php';
require __DIR__ . '/../lib/voucher.php';

header('Cache-Control: no-store, max-age=0');
header('X-Robots-Tag: noindex, nofollow');

painel_session_start();

if (isset($_GET['sair'])) {
    painel_logout();
    header('Location: /painel/');
    exit;
}

$erroLogin = '';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && isset($_POST['senha'])) {
    if (password_verify((string) $_POST['senha'], PAINEL_HASH)) {
        session_regenerate_id(true);
        $_SESSION['painel_ok'] = true;
        $_SESSION['painel_csrf'] = bin2hex(random_bytes(16));
        header('Location: /painel/voucher.php');
        exit;
    }
    $erroLogin = 'Senha incorreta.';
    usleep(600000);
}

$logado = !empty($_SESSION['painel_ok']);
$csrf = (string) ($_SESSION['painel_csrf'] ?? '');
if ($logado && $csrf === '') {
    $csrf = bin2hex(random_bytes(16));
    $_SESSION['painel_csrf'] = $csrf;
}

$erro = '';
$ok = '';

if ($logado && ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && isset($_POST['acao'])) {
    $acao = (string) $_POST['acao'];
    $token = (string) ($_POST['csrf'] ?? '');

    if ($csrf === '' || !hash_equals($csrf, $token)) {
        $erro = 'Sessão expirada. Recarregue a página e tente novamente.';
    } elseif ($acao === 'restaurar') {
        $path = voucher_override_path();
        if (is_file($path) && !@unlink($path)) {
            $erro = 'Não foi possível restaurar os valores padrão.';
        } else {
            $ok = 'Valores padrão do repositório restaurados.';
        }
    } elseif ($acao === 'salvar') {
        $valor = trim((string) ($_POST['valor'] ?? ''));
        $aplicacao = trim((string) ($_POST['aplicacao'] ?? ''));
        $validade = trim((string) ($_POST['validade'] ?? ''));
        $validadeCurta = trim((string) ($_POST['validadeCurta'] ?? ''));
        $eventoInput = trim((string) ($_POST['eventoFim'] ?? ''));
        $whatsappRaw = trim((string) ($_POST['whatsapp'] ?? ''));
        $mensagemWhatsapp = trim((string) ($_POST['mensagemWhatsapp'] ?? ''));

        $whatsapp = preg_replace('/\D+/', '', $whatsappRaw);
        $whatsapp = is_string($whatsapp) ? $whatsapp : '';

        $eventoFim = '';
        if (preg_match('/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/', $eventoInput) === 1) {
            $withSeconds = strlen($eventoInput) === 16 ? $eventoInput . ':00' : $eventoInput;
            $eventoFim = $withSeconds . '-03:00';
            try {
                new DateTimeImmutable($eventoFim);
            } catch (Throwable $e) {
                $eventoFim = '';
            }
        }

        if ($valor === '' || strlen($valor) > 60) {
            $erro = 'Informe um valor curto (até 60 caracteres).';
        } elseif ($aplicacao === '' || strlen($aplicacao) > 180) {
            $erro = 'Informe a aplicação (até 180 caracteres).';
        } elseif ($validade === '' || strlen($validade) > 120) {
            $erro = 'Informe a validade exibida (até 120 caracteres).';
        } elseif ($validadeCurta === '' || strlen($validadeCurta) > 40) {
            $erro = 'Informe a validade curta (até 40 caracteres).';
        } elseif ($eventoFim === '') {
            $erro = 'Informe a data e hora final da ativação.';
        } elseif (strlen($whatsapp) < 10 || strlen($whatsapp) > 15) {
            $erro = 'Informe o WhatsApp com DDI e DDD (só números, 10 a 15 dígitos).';
        } elseif ($mensagemWhatsapp === '' || strlen($mensagemWhatsapp) > 800) {
            $erro = 'Informe a mensagem do WhatsApp (até 800 caracteres).';
        }

        if ($erro === '') {
            $novo = [
                'valor' => $valor,
                'aplicacao' => $aplicacao,
                'validade' => $validade,
                'validadeCurta' => $validadeCurta,
                'eventoFim' => $eventoFim,
                'whatsapp' => $whatsapp,
                'mensagemWhatsapp' => $mensagemWhatsapp,
            ];
            $json = json_encode($novo, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
            $path = voucher_override_path();
            $dir = dirname($path);

            if ($json === false || (!is_dir($dir) && !@mkdir($dir, 0750, true) && !is_dir($dir))) {
                $erro = 'Não foi possível preparar o arquivo de configuração.';
            } else {
                $tmp = @tempnam($dir, 'voucher-');
                $written = $tmp !== false && @file_put_contents($tmp, $json . "\n", LOCK_EX) !== false;
                if ($written) {
                    @chmod($tmp, 0640);
                    if (!@rename($tmp, $path)) {
                        @unlink($tmp);
                        $written = false;
                    }
                } elseif ($tmp !== false) {
                    @unlink($tmp);
                }
                if (!$written) {
                    $written = @file_put_contents($path, $json . "\n", LOCK_EX) !== false;
                    if ($written) {
                        @chmod($path, 0640);
                    }
                }

                if ($written) {
                    $ok = 'Voucher-presente atualizado. A página /v já está usando os novos valores.';
                } else {
                    $erro = 'Não foi possível gravar a configuração. Verifique a permissão da pasta data/.';
                }
            }
        }
    }
}

$config = voucher_config();
$eventoLocal = preg_replace('/-03:00$/', '', $config['eventoFim']);
$eventoLocal = is_string($eventoLocal) ? $eventoLocal : $config['eventoFim'];
$temOverride = is_file(voucher_override_path());

function h(?string $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
}
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex,nofollow">
  <meta name="theme-color" content="#5C101C">
  <title>Editar voucher-presente · Painel</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link
    href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600&family=Manrope:wght@300;400;500;600&display=swap"
    rel="stylesheet">
  <style>
    :root {
      --paper: #F2EDE1;
      --paper-2: #E9E2D2;
      --ink: #211B18;
      --ink-soft: #61564E;
      --oxblood: #6A1A23;
      --oxblood-deep: #4C0D16;
      --gold: #B08A4F;
      --cream: #FFF8F3;
      --line: rgba(33, 27, 24, .14);
      --line-strong: rgba(33, 27, 24, .3);
      --serif: "Cormorant Garamond", Georgia, serif;
      --sans: "Manrope", system-ui, sans-serif;
    }

    *, *::before, *::after { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; }

    body {
      min-height: 100svh;
      padding: clamp(20px, 4vw, 48px) clamp(16px, 4vw, 32px) 56px;
      background: radial-gradient(120% 90% at 50% -10%, #FBF7EE 0%, var(--paper) 55%, var(--paper-2) 100%);
      color: var(--ink);
      font-family: var(--sans);
      -webkit-font-smoothing: antialiased;
    }

    .wrap { width: min(780px, 100%); margin-inline: auto; }
    a { color: inherit; }

    .top {
      display: flex;
      flex-wrap: wrap;
      align-items: flex-end;
      justify-content: space-between;
      gap: 14px;
      padding-bottom: 18px;
      border-bottom: 1px solid var(--line);
    }

    .kicker {
      margin: 0 0 6px;
      font-size: .56rem;
      letter-spacing: .24em;
      text-transform: uppercase;
      color: var(--gold);
    }

    h1 {
      margin: 0;
      font-family: var(--serif);
      font-size: clamp(1.7rem, 5vw, 2.3rem);
      font-weight: 500;
      line-height: 1.05;
      color: var(--oxblood-deep);
    }

    .sub {
      margin: 6px 0 0;
      font-size: .78rem;
      line-height: 1.5;
      color: var(--ink-soft);
    }

    .tools {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .tool {
      display: inline-flex;
      align-items: center;
      min-height: 38px;
      padding: 0 12px;
      border: 1px solid var(--line);
      background: var(--cream);
      color: var(--ink);
      font-family: var(--sans);
      font-size: .7rem;
      letter-spacing: .06em;
      text-transform: uppercase;
      text-decoration: none;
    }

    .panel {
      margin-top: 20px;
      padding: clamp(18px, 4vw, 28px);
      border: 1px solid var(--line);
      background: var(--cream);
    }

    .panel h2 {
      margin: 0 0 6px;
      font-family: var(--serif);
      font-size: 1.55rem;
      font-weight: 500;
      color: var(--ink);
    }

    .panel .hint {
      margin: 0 0 18px;
      font-size: .78rem;
      line-height: 1.55;
      color: var(--ink-soft);
    }

    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 14px 16px;
    }

    .field { display: grid; gap: 6px; }
    .field--full { grid-column: 1 / -1; }

    label {
      font-size: .6rem;
      font-weight: 600;
      letter-spacing: .14em;
      text-transform: uppercase;
      color: var(--ink-soft);
    }

    input, textarea {
      width: 100%;
      min-height: 42px;
      padding: 10px 12px;
      border: 1px solid var(--line-strong);
      border-radius: 2px;
      background: #fff;
      color: var(--ink);
      font-family: var(--sans);
      font-size: .86rem;
      line-height: 1.45;
    }

    textarea { min-height: 92px; resize: vertical; }

    input:focus-visible, textarea:focus-visible {
      outline: 2px solid var(--oxblood);
      outline-offset: 1px;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin-top: 20px;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-height: 44px;
      padding: 0 18px;
      border: 1px solid var(--oxblood);
      border-radius: 2px;
      background: var(--oxblood);
      color: var(--cream);
      font-family: var(--sans);
      font-size: .68rem;
      font-weight: 600;
      letter-spacing: .1em;
      text-transform: uppercase;
      cursor: pointer;
    }

    .btn--ghost {
      border-color: var(--line-strong);
      background: transparent;
      color: var(--ink);
    }

    .notice {
      margin: 0 0 16px;
      padding: 12px 14px;
      border: 1px solid var(--line-strong);
      font-size: .8rem;
      line-height: 1.5;
    }

    .notice--ok {
      border-color: #6B7D4E;
      background: #F1F5E8;
      color: #34421F;
    }

    .notice--erro {
      border-color: #9B3A2E;
      background: #FBEDEA;
      color: #6D1E15;
    }

    .meta {
      margin: 16px 0 0;
      padding-top: 14px;
      border-top: 1px solid var(--line);
      font-size: .72rem;
      line-height: 1.6;
      color: var(--ink-soft);
    }

    .mono { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }

    .login { display: grid; place-items: center; min-height: 70svh; }
    .login__box {
      width: min(390px, 100%);
      padding: 28px;
      border: 1px solid var(--line);
      background: var(--cream);
      box-shadow: 0 30px 70px -50px rgba(76, 13, 22, .55);
    }
    .login__box h1 { font-size: 1.7rem; text-align: center; }
    .login__box .kicker { text-align: center; }
    .login__box .sub { text-align: center; margin-bottom: 18px; }
    .login__box label { display: block; margin-bottom: 6px; }
    .login__box .btn { width: 100%; margin-top: 12px; }
    .login__box .erro { margin: 12px 0 0; font-size: .75rem; color: #9B3A2E; }
    .login__back { display: block; margin-top: 14px; text-align: center; font-size: .7rem; color: var(--ink-soft); }

    @media (max-width: 620px) {
      .grid { grid-template-columns: 1fr; }
      .top { align-items: flex-start; }
    }
  </style>
</head>

<body>
  <div class="wrap">
    <?php if (!$logado): ?>
      <main class="login">
        <div class="login__box">
          <p class="kicker">Painel · Voucher-presente</p>
          <h1>Editar voucher-presente</h1>
          <p class="sub">Acesso restrito à clínica.</p>
          <form method="post" action="/painel/voucher.php" autocomplete="off">
            <label for="senha">Senha</label>
            <input id="senha" name="senha" type="password" required autofocus>
            <button class="btn" type="submit">Entrar</button>
            <?php if ($erroLogin !== ''): ?>
              <p class="erro"><?= h($erroLogin) ?></p>
            <?php endif; ?>
          </form>
          <a class="login__back" href="/painel/">Voltar ao painel</a>
        </div>
      </main>
    <?php else: ?>
      <header class="top">
        <div>
          <p class="kicker">Painel · Voucher-presente</p>
          <h1>Editar voucher-presente</h1>
          <p class="sub">Valores exibidos em <span class="mono">/v</span> e usados pelo botão de WhatsApp.</p>
        </div>
        <div class="tools">
          <a class="tool" href="/v/" target="_blank" rel="noopener">Ver /v</a>
          <a class="tool" href="/painel/">Painel de medição</a>
          <a class="tool" href="/painel/?sair=1">Sair</a>
        </div>
      </header>

      <section class="panel">
        <h2>Configuração atual</h2>
        <p class="hint">
          As alterações valem imediatamente e ficam em <span class="mono">data/voucher-config.json</span>,
          fora do Git — não são sobrescritas no próximo deploy.
        </p>

        <?php if ($ok !== ''): ?>
          <p class="notice notice--ok"><?= h($ok) ?></p>
        <?php endif; ?>
        <?php if ($erro !== ''): ?>
          <p class="notice notice--erro"><?= h($erro) ?></p>
        <?php endif; ?>

        <form method="post" action="/painel/voucher.php" autocomplete="off">
          <input type="hidden" name="acao" value="salvar">
          <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
          <div class="grid">
            <div class="field">
              <label for="valor">Valor do voucher-presente</label>
              <input id="valor" name="valor" type="text" maxlength="60" required value="<?= h($config['valor']) ?>"
                placeholder="R$ 100">
            </div>
            <div class="field">
              <label for="whatsapp">WhatsApp (só números, com DDI e DDD)</label>
              <input id="whatsapp" name="whatsapp" type="text" maxlength="20" required
                value="<?= h($config['whatsapp']) ?>" placeholder="5516992133717">
            </div>
            <div class="field field--full">
              <label for="aplicacao">Aplicação</label>
              <input id="aplicacao" name="aplicacao" type="text" maxlength="180" required
                value="<?= h($config['aplicacao']) ?>" placeholder="em qualquer procedimento">
            </div>
            <div class="field">
              <label for="validade">Validade exibida (texto longo)</label>
              <input id="validade" name="validade" type="text" maxlength="120" required
                value="<?= h($config['validade']) ?>" placeholder="31 de janeiro de 2027">
            </div>
            <div class="field">
              <label for="validadeCurta">Validade curta</label>
              <input id="validadeCurta" name="validadeCurta" type="text" maxlength="40" required
                value="<?= h($config['validadeCurta']) ?>" placeholder="31/01/2027">
            </div>
            <div class="field field--full">
              <label for="eventoFim">Fim da ativação (horário de Brasília)</label>
              <input id="eventoFim" name="eventoFim" type="datetime-local" step="1" required
                value="<?= h($eventoLocal) ?>">
            </div>
            <div class="field field--full">
              <label for="mensagemWhatsapp">Mensagem pré-preenchida do WhatsApp</label>
              <textarea id="mensagemWhatsapp" name="mensagemWhatsapp" maxlength="800" required><?= h($config['mensagemWhatsapp']) ?></textarea>
            </div>
          </div>

          <div class="actions">
            <button class="btn" type="submit">Salvar voucher-presente</button>
          </div>
        </form>

        <?php if ($temOverride): ?>
          <form method="post" action="/painel/voucher.php"
            onsubmit="return confirm('Restaurar os valores padrão do repositório? As alterações do painel serão descartadas.');">
            <input type="hidden" name="acao" value="restaurar">
            <input type="hidden" name="csrf" value="<?= h($csrf) ?>">
            <div class="actions">
              <button class="btn btn--ghost" type="submit">Restaurar padrão do repositório</button>
            </div>
          </form>
        <?php endif; ?>

        <p class="meta">
          Origem atual: <?= $temOverride ? 'valores editados pelo painel (data/voucher-config.json)' : 'padrão do repositório (v/config.json)' ?>.<br>
          A página <span class="mono">/v</span> é privada e não aparece no Google.
        </p>
      </section>
    <?php endif; ?>
  </div>
</body>

</html>
