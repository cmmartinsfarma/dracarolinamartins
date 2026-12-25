<?php
declare(strict_types=1);

/**
 * Painel de leitura da medição anônima do presente.
 *
 * Lê os arquivos `data/events-AAAA-MM.jsonl` (bloqueados pelo .htaccess) e mostra
 * contagens por evento, origem, dia, chip e sistema. Não grava nada, não lê IP
 * nem cookie de convidado: é só leitura do log que o /q e o /api/track escrevem.
 *
 * Acesso por senha (hash abaixo), sessão de servidor e noindex.
 */

require __DIR__ . '/../lib/painel.php';

const EVENTS_DIR   = __DIR__ . '/../data';
const TZ_NAME      = 'America/Sao_Paulo';

header('Cache-Control: no-store, max-age=0');
header('X-Robots-Tag: noindex, nofollow');

painel_session_start();

if (isset($_GET['sair'])) {
    painel_logout();
    header('Location: /painel/');
    exit;
}

$next = (string) ($_POST['next'] ?? $_GET['next'] ?? '');
if ($next === '' || preg_match('#^/(?!/)[A-Za-z0-9/_?=&%.\-]*$#', $next) !== 1) {
    $next = '';
}

$erro = '';
if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && isset($_POST['senha'])) {
    if (password_verify((string) $_POST['senha'], PAINEL_HASH)) {
        session_regenerate_id(true);
        $_SESSION['painel_ok'] = true;
        header('Location: ' . ($next !== '' ? $next : '/painel/'));
        exit;
    }
    $erro = 'Senha incorreta.';
    usleep(600000);
}

$logado = !empty($_SESSION['painel_ok']);

function h(?string $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES, 'UTF-8');
}

function n(int $value): string
{
    return number_format($value, 0, ',', '.');
}

function pct(int $part, int $whole): string
{
    if ($whole <= 0) {
        return '0%';
    }
    return number_format(($part / $whole) * 100, 0, ',', '') . '%';
}

$meses = [
    1 => 'janeiro', 2 => 'fevereiro', 3 => 'março', 4 => 'abril',
    5 => 'maio', 6 => 'junho', 7 => 'julho', 8 => 'agosto',
    9 => 'setembro', 10 => 'outubro', 11 => 'novembro', 12 => 'dezembro',
];

$arquivos = [];
foreach (glob(EVENTS_DIR . '/events-*.jsonl') ?: [] as $caminho) {
    if (preg_match('/events-(\d{4}-\d{2})\.jsonl$/', $caminho, $achado) === 1) {
        $arquivos[$achado[1]] = $caminho;
    }
}
krsort($arquivos);

$mesSel = (string) ($_GET['mes'] ?? '');
if (!isset($arquivos[$mesSel])) {
    $mesSel = (string) (array_key_first($arquivos) ?? gmdate('Y-m'));
}
$arquivo = $arquivos[$mesSel] ?? null;

if ($logado && isset($_GET['baixar']) && $arquivo !== null) {
    header('Content-Type: application/x-ndjson; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . basename($arquivo) . '"');
    header('Content-Length: ' . (string) filesize($arquivo));
    readfile($arquivo);
    exit;
}

$total = ['gift_open' => 0, 'view_instructions' => 0, 'click_cta' => 0, 'open_troubleshooting' => 0];
$dias = [];
$tags = [];
$sistemas = [];
$origens = [];
$eventos = 0;
$ultimo = null;
$ultimos = [];
$rotulosEvento = [
    'gift_open' => 'Abertura do presente',
    'view_instructions' => 'Viu o tutorial',
    'click_cta' => 'Clicou “Ver o presente”',
    'open_troubleshooting' => 'Abriu “Não deu certo?”',
];

if ($logado && $arquivo !== null) {
    $fuso = new DateTimeZone(TZ_NAME);
    $handle = @fopen($arquivo, 'rb');
    if ($handle !== false) {
        while (($linha = fgets($handle)) !== false) {
            $row = json_decode($linha, true);
            if (!is_array($row)) {
                continue;
            }
            $ev = (string) ($row['event'] ?? '');
            if (!isset($total[$ev])) {
                continue;
            }
            $eventos++;
            $total[$ev]++;

            try {
                $quando = (new DateTimeImmutable((string) ($row['at'] ?? 'now')))
                    ->setTimezone($fuso);
            } catch (Exception $e) {
                continue;
            }
            if ($ultimo === null || $quando > $ultimo) {
                $ultimo = $quando;
            }

            $osLinha = (string) ($row['os'] ?? 'other');
            $origemBruta = (string) ($row['utm']['utm_source'] ?? '');
            $tagLinha = (string) ($row['tag'] ?? '');

            $ultimos[] = [
                'quando' => $quando,
                'evento' => $ev,
                'os' => $osLinha,
                'origem' => $origemBruta,
                'tag' => $tagLinha,
                'path' => (string) ($row['path'] ?? ''),
            ];
            if (count($ultimos) > 12) {
                array_shift($ultimos);
            }

            if ($ev !== 'gift_open') {
                continue;
            }

            $dia = $quando->format('Y-m-d');
            $dias[$dia] = ($dias[$dia] ?? 0) + 1;

            $sistemas[$osLinha] = ($sistemas[$osLinha] ?? 0) + 1;

            $origem = $origemBruta === '' ? 'direto' : $origemBruta;
            $origens[$origem] = ($origens[$origem] ?? 0) + 1;

            if ($tagLinha !== '') {
                if (!isset($tags[$tagLinha])) {
                    $tags[$tagLinha] = ['n' => 0, 'ultimo' => $quando];
                }
                $tags[$tagLinha]['n']++;
                if ($quando > $tags[$tagLinha]['ultimo']) {
                    $tags[$tagLinha]['ultimo'] = $quando;
                }
            }
        }
        fclose($handle);
    }
}

ksort($dias);
arsort($origens);
arsort($sistemas);
uasort($tags, static fn (array $a, array $b): int => $b['n'] <=> $a['n']);

$maxDia = $dias === [] ? 1 : max($dias);
$abreviado = [
    'nfc' => 'Chaveiro (NFC)',
    'ajuda' => 'Tutorial (ajuda)',
    'direto' => 'Direto, sem UTM',
];
$nomeMes = static function (string $ym) use ($meses): string {
    [$ano, $mes] = array_map('intval', explode('-', $ym . '-1'));
    return ($meses[$mes] ?? $mes) . ' de ' . $ano;
};
?>
<!DOCTYPE html>
<html lang="pt-BR">

<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="robots" content="noindex,nofollow">
  <meta name="theme-color" content="#5C101C">
  <title>Painel · Presente do Quebra-Nozes</title>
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

    .wrap { width: min(880px, 100%); margin-inline: auto; }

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

    select.tool { padding-right: 30px; appearance: none; background-image: none; }

    .cards {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
      gap: 10px;
      margin: 20px 0 12px;
    }

    .card {
      padding: 14px 14px 16px;
      border: 1px solid var(--line);
      background: var(--cream);
    }

    .card__label {
      min-height: 2.9em;
      margin: 0 0 8px;
      font-size: .55rem;
      letter-spacing: .16em;
      text-transform: uppercase;
      color: var(--ink-soft);
    }

    .card__value {
      margin: 0;
      font-family: var(--serif);
      font-size: 2rem;
      line-height: 1;
      font-variant-numeric: tabular-nums lining-nums;
      color: var(--oxblood);
    }

    .card__note {
      margin: 6px 0 0;
      font-size: .66rem;
      color: var(--ink-soft);
    }

    .panel {
      margin-top: 12px;
      padding: 16px 16px 18px;
      border: 1px solid var(--line);
      background: rgba(255, 255, 255, .55);
    }

    .panel h2 {
      margin: 0 0 12px;
      font-family: var(--serif);
      font-size: 1.3rem;
      font-weight: 500;
    }

    .panel h2 span {
      font-family: var(--sans);
      font-size: .6rem;
      letter-spacing: .14em;
      text-transform: uppercase;
      color: var(--ink-soft);
      margin-left: 8px;
    }

    .bars { display: grid; gap: 8px; }

    .bar {
      display: grid;
      grid-template-columns: 62px 1fr 48px;
      align-items: center;
      gap: 10px;
      font-size: .72rem;
    }

    .bar__label { color: var(--ink-soft); font-variant-numeric: tabular-nums; }

    .bar__track {
      display: block;
      height: 10px;
      background: var(--paper-2);
      border: 1px solid var(--line);
    }

    .bar__fill {
      display: block;
      height: 100%;
      background: linear-gradient(180deg, #7C2029, var(--oxblood-deep));
      min-width: 2px;
    }

    .bar__value { text-align: right; font-variant-numeric: tabular-nums; }

    .split {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
      gap: 12px;
      margin-top: 12px;
    }

    .split .panel { margin-top: 0; }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: .74rem;
    }

    th, td {
      padding: 7px 6px;
      text-align: left;
      border-bottom: 1px solid var(--line);
    }

    th {
      font-size: .56rem;
      font-weight: 600;
      letter-spacing: .14em;
      text-transform: uppercase;
      color: var(--ink-soft);
    }

    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }

    .mono { font-family: ui-monospace, "SFMono-Regular", Consolas, monospace; font-size: .72rem; }

    .empty {
      margin: 0;
      font-size: .8rem;
      line-height: 1.6;
      color: var(--ink-soft);
    }

    .feed {
      display: grid;
      gap: 0;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .feed__row {
      display: grid;
      grid-template-columns: 76px 1fr;
      gap: 10px;
      padding: 9px 0;
      border-bottom: 1px solid var(--line);
    }

    .feed__row:last-child { border-bottom: 0; }

    .feed__time {
      padding-top: 2px;
      font-size: .66rem;
      font-variant-numeric: tabular-nums;
      color: var(--ink-soft);
    }

    .feed__event {
      display: block;
      font-size: .78rem;
      font-weight: 600;
    }

    .feed__meta {
      display: block;
      margin-top: 3px;
      font-size: .66rem;
      color: var(--ink-soft);
    }

    .foot {
      display: flex;
      flex-wrap: wrap;
      gap: 10px 18px;
      align-items: center;
      justify-content: space-between;
      margin-top: 18px;
      padding-top: 16px;
      border-top: 1px solid var(--line);
      font-size: .66rem;
      line-height: 1.6;
      color: var(--ink-soft);
    }

    .foot p { margin: 0; max-width: 52ch; }

    .download {
      display: inline-flex;
      align-items: center;
      min-height: 42px;
      padding: 0 16px;
      border: 1px solid var(--oxblood);
      background: var(--oxblood);
      color: var(--cream);
      font-size: .68rem;
      font-weight: 600;
      letter-spacing: .1em;
      text-transform: uppercase;
      text-decoration: none;
    }

    /* Login */
    .login {
      display: grid;
      place-items: center;
      min-height: 78svh;
    }

    .login__box {
      width: min(360px, 100%);
      padding: 28px 24px 26px;
      border: 1px solid var(--line);
      background: var(--cream);
      box-shadow: 0 30px 70px -50px rgba(76, 13, 22, .55);
    }

    .login__box h1 { font-size: 1.7rem; text-align: center; }
    .login__box .kicker { text-align: center; }
    .login__box .sub { text-align: center; margin-bottom: 18px; }

    label {
      display: block;
      margin-bottom: 6px;
      font-size: .58rem;
      letter-spacing: .16em;
      text-transform: uppercase;
      color: var(--ink-soft);
    }

    input[type=password] {
      width: 100%;
      min-height: 46px;
      padding: 0 12px;
      border: 1px solid var(--line);
      background: #fff;
      font-family: var(--sans);
      font-size: .95rem;
      color: var(--ink);
    }

    .btn {
      width: 100%;
      min-height: 48px;
      margin-top: 12px;
      border: 1px solid var(--oxblood);
      background: var(--oxblood);
      color: var(--cream);
      font-family: var(--sans);
      font-size: .72rem;
      font-weight: 600;
      letter-spacing: .1em;
      text-transform: uppercase;
      cursor: pointer;
    }

    .erro {
      margin: 10px 0 0;
      font-size: .74rem;
      color: #8C1D24;
    }

    :where(a, button, select):focus-visible {
      outline: 2px solid var(--ink);
      outline-offset: 3px;
    }

    input:focus-visible {
      outline: 2px solid var(--oxblood);
      outline-offset: 1px;
    }

    @media (max-width: 480px) {
      .bar { grid-template-columns: 52px 1fr 40px; }
      .top { align-items: flex-start; }
    }
  </style>
</head>

<body>
  <div class="wrap">
    <?php if (!$logado): ?>
      <main class="login">
        <div class="login__box">
          <p class="kicker">Presente do Quebra-Nozes</p>
          <h1>Painel</h1>
          <p class="sub">Leitura da medição anônima do presente.</p>
          <form method="post" action="/painel/" autocomplete="off">
            <label for="senha">Senha</label>
            <input id="senha" name="senha" type="password" required autofocus>
            <input type="hidden" name="next" value="<?= h($next) ?>">
            <button class="btn" type="submit">Entrar</button>
            <?php if ($erro !== ''): ?>
              <p class="erro"><?= h($erro) ?></p>
            <?php endif; ?>
          </form>
        </div>
      </main>
    <?php else: ?>
      <header class="top">
        <div>
          <p class="kicker">Presente do Quebra-Nozes</p>
          <h1>Painel de medição</h1>
          <p class="sub">Eventos gravados pelo servidor. Sem cookies de convidado, sem IP e sem referrer.</p>
        </div>
        <div class="tools">
          <?php if (count($arquivos) > 1): ?>
            <form method="get" action="/painel/">
              <select class="tool" name="mes" onchange="this.form.submit()" aria-label="Mês">
                <?php foreach (array_keys($arquivos) as $mes): ?>
                  <option value="<?= h($mes) ?>" <?= $mes === $mesSel ? 'selected' : '' ?>>
                    <?= h($nomeMes($mes)) ?>
                  </option>
                <?php endforeach; ?>
              </select>
              <noscript><button class="tool" type="submit">Ver</button></noscript>
            </form>
          <?php endif; ?>
          <a class="tool" href="/painel/voucher.php">Editar voucher-presente</a>
          <a class="tool" href="/painel/envelope.php" target="_blank" rel="noopener">Editar envelope</a>
          <a class="tool" href="/painel/?sair=1">Sair</a>
        </div>
      </header>

      <section class="cards" aria-label="Resumo do mês">
        <div class="card">
          <p class="card__label">Aberturas do presente</p>
          <p class="card__value"><?= n($total['gift_open']) ?></p>
          <p class="card__note">primeira abertura de cada aparelho</p>
        </div>
        <div class="card">
          <p class="card__label">Viram o tutorial</p>
          <p class="card__value"><?= n($total['view_instructions']) ?></p>
          <p class="card__note">/q/como-usar</p>
        </div>
        <div class="card">
          <p class="card__label">Precisaram da ajuda</p>
          <p class="card__value"><?= n($total['click_cta']) ?></p>
          <p class="card__note"><?= pct($total['click_cta'], $total['view_instructions']) ?> de quem viu o tutorial</p>
        </div>
        <div class="card">
          <p class="card__label">Abriram “Não deu certo?”</p>
          <p class="card__value"><?= n($total['open_troubleshooting']) ?></p>
          <p class="card__note">lista de soluções</p>
        </div>
      </section>

      <section class="panel">
        <h2>De onde vieram as aberturas</h2>
        <?php if ($origens === []): ?>
          <p class="empty">Nenhuma abertura registrada neste mês.</p>
        <?php else: ?>
          <div class="bars">
            <?php foreach ($origens as $chave => $qtd): ?>
              <div class="bar">
                <span class="bar__label"><?= h($abreviado[$chave] ?? $chave) ?></span>
                <span class="bar__track">
                  <span class="bar__fill" style="width: <?= max(2, (int) round(($qtd / max(1, $total['gift_open'])) * 100)) ?>%"></span>
                </span>
                <span class="bar__value"><?= n($qtd) ?></span>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </section>

      <section class="panel">
        <h2>Aberturas por dia <span>horário de Brasília</span></h2>
        <?php if ($dias === []): ?>
          <p class="empty">Nenhuma abertura registrada neste mês.</p>
        <?php else: ?>
          <div class="bars">
            <?php foreach ($dias as $dia => $qtd): ?>
              <div class="bar">
                <span class="bar__label"><?= h(substr($dia, 8, 2) . '/' . substr($dia, 5, 2)) ?></span>
                <span class="bar__track">
                  <span class="bar__fill" style="width: <?= max(2, (int) round(($qtd / $maxDia) * 100)) ?>%"></span>
                </span>
                <span class="bar__value"><?= n($qtd) ?></span>
              </div>
            <?php endforeach; ?>
          </div>
        <?php endif; ?>
      </section>

      <div class="split">
        <section class="panel">
          <h2>Chips que abriram</h2>
          <?php if ($tags === []): ?>
            <p class="empty">Nenhuma abertura veio com identificação de chip.</p>
          <?php else: ?>
            <table>
              <thead>
                <tr>
                  <th scope="col">UID</th>
                  <th scope="col" class="num">Aberturas</th>
                  <th scope="col" class="num">Última</th>
                </tr>
              </thead>
              <tbody>
                <?php foreach ($tags as $uid => $info): ?>
                  <tr>
                    <td class="mono"><?= h($uid) ?></td>
                    <td class="num"><?= n($info['n']) ?></td>
                    <td class="num"><?= h($info['ultimo']->format('d/m H\hi')) ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
            <p class="empty" style="margin-top:10px">Só o UID do chip — sem nome, sem telefone.</p>
          <?php endif; ?>
        </section>

        <section class="panel">
          <h2>Sistema</h2>
          <?php if ($sistemas === []): ?>
            <p class="empty">Sem dados ainda.</p>
          <?php else: ?>
            <table>
              <thead>
                <tr>
                  <th scope="col">Aparelho</th>
                  <th scope="col" class="num">Aberturas</th>
                </tr>
              </thead>
              <tbody>
                <?php foreach ($sistemas as $os => $qtd): ?>
                  <tr>
                    <td><?= h($os === 'ios' ? 'iPhone' : ($os === 'android' ? 'Android' : 'Outro')) ?></td>
                    <td class="num"><?= n($qtd) ?></td>
                  </tr>
                <?php endforeach; ?>
              </tbody>
            </table>
          <?php endif; ?>
        </section>
      </div>

      <section class="panel">
        <h2>Últimos eventos <span>mais recente primeiro</span></h2>
        <?php if ($ultimos === []): ?>
          <p class="empty">Nada registrado neste mês.</p>
        <?php else: ?>
          <ul class="feed">
            <?php foreach (array_reverse($ultimos) as $item): ?>
              <?php
                $meta = [];
                if ($item['evento'] === 'gift_open') {
                    $meta[] = $abreviado[$item['origem'] === '' ? 'direto' : $item['origem']] ?? $item['origem'];
                } elseif ($item['origem'] !== '') {
                    $meta[] = $item['origem'];
                }
                if ($item['tag'] !== '') {
                    $meta[] = $item['tag'];
                }
                $meta[] = $item['os'] === 'ios' ? 'iPhone' : ($item['os'] === 'android' ? 'Android' : 'Outro');
              ?>
              <li class="feed__row">
                <time class="feed__time" datetime="<?= h($item['quando']->format('c')) ?>">
                  <?= h($item['quando']->format('d/m H\hi')) ?>
                </time>
                <span class="feed__body">
                  <span class="feed__event"><?= h($rotulosEvento[$item['evento']] ?? $item['evento']) ?></span>
                  <span class="feed__meta"><?= h(implode(' · ', $meta)) ?></span>
                </span>
              </li>
            <?php endforeach; ?>
          </ul>
        <?php endif; ?>
      </section>

      <footer class="foot">
        <p>
          <?= h($nomeMes($mesSel)) ?> · <?= n($eventos) ?> evento<?= $eventos === 1 ? '' : 's' ?>
          <?php if ($ultimo !== null): ?>
            · último em <?= h($ultimo->format('d/m \à\s H\hi')) ?>
          <?php endif; ?>
          <br>
          Abertura do presente é contada uma vez por aparelho (cookie de 60 dias). O arquivo
          fica em <span class="mono">data/events-<?= h($mesSel) ?>.jsonl</span>, bloqueado pelo .htaccess.
        </p>
        <?php if ($arquivo !== null): ?>
          <a class="download" href="/painel/?mes=<?= h($mesSel) ?>&amp;baixar=1">Baixar .jsonl</a>
        <?php endif; ?>
      </footer>
    <?php endif; ?>
  </div>
</body>

</html>
