# Presente do Quebra-Nozes 2026 — guia operacional

Documento de operação do presente: como as tags são gravadas, o que o convidado vê,
como a medição funciona, como ler o painel, como zerar testes e como publicar.
Para detalhes de layout e histórico, ver `q/README.md` (página do presente) e
`painel/README.md` (painel). Este arquivo é bloqueado na web pela regra de `README.md`
do `.htaccess`.

## Resumo em 30 segundos

- O presente é um **chaveiro com abridor de latinha** com uma **etiqueta NFC**.
- **Chip NFC** → `https://dracarolinamartins.com/q?utm_source=nfc&t=[UID]` → página do presente.
- **QR do papel (7 × 4 cm)** → `/q/como-usar` (tutorial) → botão “Ver o presente” →
  `/q?utm_source=ajuda&utm_medium=pagina&utm_campaign=quebra-nozes-2026`.
- Janela de ativação: **até 19/12/2026, 23:59:59 (horário de Brasília)**.
- A medição é anônima e fica em `data/events-AAAA-MM.jsonl`; a leitura é pelo **`/painel/`**.
- **Trocar a data exige editar os três lugares listados em “Publicar”**.

## 1. Fluxo

| Origem | URL | Evento registrado |
| --- | --- | --- |
| Chaveiro (NFC) | `/q?utm_source=nfc&t=[tag-id]` | `gift_open` com `utm_source=nfc` e `tag` |
| QR do papel → tutorial → botão | `/q?utm_source=ajuda&utm_medium=pagina&utm_campaign=…` | `gift_open` com `utm_source=ajuda` |
| Link digitado ou compartilhado | `/q` sem UTM | `gift_open` sem UTM nem tag |

O QR do papel leva ao **tutorial**, não direto ao presente. Quem já sabe usar o chaveiro
vai direto ao NFC.

## 2. Janela de ativação e gate

- Em produção o gate é **PHP** (`q/index.php`, PHP 8.3); no staging é o `server.js` (Node).
- Dentro da janela: serve `q/index.html` e grava o cookie `qn2026_activated` por **60 dias**
  (`HttpOnly`, `SameSite=Lax`, `Secure`).
- Fora da janela, **sem cookie**: responde `403` com `q/locked.html`, que contém o WhatsApp
  da clínica (`5516992133717`) para validar casos legítimos.
- Quem abriu o presente durante a janela **continua entrando depois** (tem o cookie) e vê o
  estado pós-evento da página.
- `q/index.html` e `q/locked.html` bloqueados (`403`) para acesso direto; `/q` sem barra
  responde `301` → `/q/`.
- Preview de estados: só funciona com `PREVIEW_KEY` definida em `q/index.php` (hoje vazia):
  `?preview_state=locked&key=CHAVE` ou `?preview_state=active&key=CHAVE`. No Node (staging),
  a env equivalente é `QN_PREVIEW_KEY`.
- A UTM e o `t` são ignorados pelo gate: o cookie e a janela funcionam igual.

## 3. Gravar os chaveiros (tags NFC)

**URL para gravar em cada chip** (o `[tag-id]` é substituído pelo UID no momento da gravação):

```
https://dracarolinamartins.com/q?utm_source=nfc&t=[tag-id]
```

### Passo a passo (NFC Tools, Android ou iPhone)

1. Instale o **NFC Tools** (wakdev). No iPhone, aparelho 7 ou mais novo.
2. Aba **Write** → **Add a record** → **URL / URI**.
3. Digite a URL acima e, no campo, use o menu de variáveis para inserir **`tag-id`** — não
   escreva o UID à mão. O app troca pela UID do chip no momento da gravação.
4. **Write** → encoste o chip.
5. Confira na hora com **Other → Read**: a URL deve mostrar o UID preenchido
   (ex.: `...&t=04A2B3C4D5E6F7`).

### Cuidados

- **Não travar o chip** (“Lock tag” / “Read-only”) antes de testar o lote; depois de travado
  não dá para corrigir a URL.
- Use registro **URI/URL**, não “Text” — é o que abre o navegador sozinho ao encostar.
- **Não use** `Datetime`, `Date`, `Hour` nem `Generate a UUID`: não são únicos por tag ou não
  podem ser relidos depois.
- **Não use** `tag name` com nome de pessoa: viraria dado pessoal na URL e no log.
- UIDs são normalizados pelo servidor: aceita `04:A2:B3:…`, `04 A2 B3 …` ou `04A2B3…` e grava
  em maiúsculas, sem separadores (até 32 caracteres).
- Com UID de 7 bytes (NTAG213) a URL fica em ~64 caracteres — cabe folgado.
- **Atualizar o site não exige regravar tags**: a URL é a mesma.

### Antes de gravar o lote

Grave **3 chips** e teste:

1. iPhone (tela acesa, sem app) — deve vibrar e abrir.
2. Android com NFC ligado — idem.
3. Abra a URL e confira se o `t=` é o UID daquele chip.

Funcionando os três, o resto é repetição.

## 4. O que o convidado vê

- **Primeira visita ao `/q`:** a página abre com uma **cortina fechada** (abertura teatral).
  Ela sobe com **um toque**. Se alguém disser que “travou”, é só tocar na tela.
- **Já abriu naquele aparelho:** entra direto; o `gift_open` é registrado **só na primeira
  abertura de cada aparelho** (o cookie de 60 dias faz esse controle).
- **NFC não leu:** `/q/como-usar` tem as abas Android/iPhone, o passo a passo e o bloco
  “Não deu certo?” com lista de soluções e o botão “Ver o presente”.
- **Fora da janela e sem cookie:** tela “Ativação encerrada” com o WhatsApp da clínica.

## 5. Medição anônima

Os eventos são escritos em `data/events-AAAA-MM.jsonl` (um JSON por linha; arquivo do mês
em UTC; pasta fora do Git e bloqueada na web). Só guarda **evento, caminho, SO (`ios`,
`android`, `other`), UTM e o UID do chip quando houver** — sem cookie de convidado, sem IP
e sem referrer. Requisições de bots/prévias conhecidos não entram no `gift_open`.

| Evento | Quando é gravado |
| --- | --- |
| `gift_open` | Primeira abertura do presente em cada aparelho (quando o cookie é gravado) |
| `view_instructions` | Cada visita ao tutorial `/q/como-usar` |
| `click_cta` | Clique em “Ver o presente” dentro de “Não deu certo?” |
| `open_troubleshooting` | Abertura do bloco “Não deu certo?” |

Linha de exemplo:

```json
{"at":"2026-12-13T17:02:00+00:00","event":"gift_open","path":"/q","os":"ios","utm":{"utm_source":"nfc"},"tag":"53E779BF640001"}
```

Em produção o endpoint é `api/track.php` (rota `/api/track` via `.htaccess`, biblioteca em
`lib/events.php`); no staging é o `server.js`.

## 6. Painel de leitura (`/painel/`)

- **URL:** https://dracarolinamartins.com/painel/
- **Senha:** única, combinada à parte com a equipe. O hash fica em `PAINEL_HASH`, no topo de
  `painel/index.php` (a senha em si não está no repositório).
- A sessão é de servidor, com cookie `HttpOnly` restrito a `/painel/`. Sem senha, a página só
  mostra o formulário — nem lê o log.
- `noindex,nofollow` por meta e por `X-Robots-Tag`, `Cache-Control: no-store`.
- O que a tela mostra:
  - **Cartões:** aberturas do presente (`gift_open`), quem viu o tutorial
    (`view_instructions`), quem clicou em “Ver o presente” (`click_cta`, com % de quem viu o
    tutorial) e quem abriu “Não deu certo?” (`open_troubleshooting`).
  - **De onde vieram as aberturas:** Chaveiro (NFC), Tutorial (ajuda) e Direto, sem UTM.
  - **Aberturas por dia** (horário de Brasília).
  - **Chips que abriram:** UID, número de aberturas e última abertura.
  - **Sistema:** iPhone, Android, Outro.
  - **Últimos eventos:** as 12 linhas mais recentes com hora, evento, origem, chip e sistema —
    é onde se confere na hora se uma tag nova abriu.
  - **Baixar .jsonl:** exige sessão e baixa o arquivo do mês selecionado.

### Trocar a senha

```powershell
php -r "echo password_hash('NOVA-SENHA', PASSWORD_DEFAULT), PHP_EOL;"
```

Cole o resultado em `PAINEL_HASH` (`painel/index.php`) e faça deploy. Sessões já abertas
continuam válidas até expirarem; para derrubar todas, apague os arquivos de sessão do PHP no
servidor.

### Ver os arquivos sem o painel

Pelo **hPanel → Gerenciador de Arquivos** (ou FTP/SSH), em `data/`:

- `events-AAAA-MM.jsonl` — log do mês corrente;
- `events-AAAA-MM.jsonl.bak-AAAAMMDD-HHMMSS` — arquivos arquivados quando a contagem foi
  zerada.

> O “Access Log” do hPanel (Apache) é outra coisa: mostra requisições, IP e status, e **não**
> contém estes eventos.

## 7. Zerar a contagem (eventos de teste)

Testar chip **não gasta** a tag e não impede a leitura por um convidado. Os únicos efeitos de
um teste são: o aparelho usado ganha o cookie de 60 dias (vai continuar abrindo depois da
janela) e, se aquele aparelho ainda não tinha aberto o presente, entra **1 `gift_open`** no
log — com o UID do chip, se o teste passou pelo chip. Testar de novo no mesmo aparelho não
gera novo `gift_open`.

Para começar a contagem do zero:

1. No Gerenciador de Arquivos, vá em `data/`.
2. Renomeie `events-AAAA-MM.jsonl` para `events-AAAA-MM.jsonl.bak-AAAAMMDD-HHMMSS`.
3. Abra o painel: os cartões voltam a zero e o próximo evento cria um arquivo novo. O `.bak`
   fica preservado com o histórico anterior.

Os UIDs que aparecem nos `.bak` são os únicos chips que abriram até ali — dá para cruzar com
a lista de tags gravadas.

## 8. Publicar

- A **raiz deste repositório é o docroot** e a raiz do app Node. Em produção o site é
  estático + PHP 8.3 (`.htaccess`); o staging é Node (`server.js`).
- Fluxo: commit em `staging` → merge fast-forward em `main` → `git push origin main`. A
  Hostinger publica `main` automaticamente (~1–2 min).
- A Vercel só redireciona `dracarolinamartins.vercel.app` para o domínio (308).
- **Mudar a data da janela** exige alinhar os três lugares:
  1. `ACTIVATION_END` em `q/index.php`;
  2. `CONFIG.eventoFim` em `q/index.html`;
  3. env `QN_ACTIVATION_END` no staging (Node) — padrão `2026-12-19T23:59:59-03:00`.
- Conferência pós-deploy (rápida):
  - `/q` → 301 → `/q/` → 200, `X-QN-End` com a data certa;
  - `/q/index.html` e `/q/locked.html` → 403;
  - `/api/track` por GET → 405;
  - `/q/como-usar` → 200, com o selo “Chaveiro abridor de latinha · etiqueta NFC”;
  - `/painel/` → tela de senha;
  - abrir `/q/` no celular em aba anônima e confirmar a cortina + o CTA “Ver o presente”.

## 9. Dia do evento — colinha

**Antes:**

- [ ] chips gravados e 3 testados em iPhone e Android;
- [ ] QR do papel impresso e testado (aponta para `/q/como-usar`);
- [ ] `/q` com a janela aberta e sem erro no console;
- [ ] senha do painel conferida e WhatsApp da clínica acessível;
- [ ] contagem zerada (se já tiver terminado os testes).

**Durante:**

- Abrir `/painel/` nos últimos eventos para ver a primeira tag real de cada aparelho.
- Se um convidado disser que não abriu: conferir NFC ligado, tela acesa e desbloqueada, tirar
  a capa (principalmente se grossa ou com metal), mover o chaveiro devagar pelas costas do
  celular e, por fim, mandar abrir `/q/como-usar`.
- Lembrar que a cortina do `/q` precisa de um toque para subir.
- Ordem de leitura varia por modelo: o tutorial ilustra Android (centro) e iPhone (topo).

**Depois da janela (19/12/2026 23:59:59):**

- Quem já abriu continua entrando pelo cookie.
- Quem não abriu vê a tela “Ativação encerrada”; nesses casos, validar pelo WhatsApp da
  clínica (`5516992133717`).

## 10. Mapa de arquivos

| Caminho | Papel |
| --- | --- |
| `q/index.php` | Gate PHP de produção (janela, cookie, `gift_open`) |
| `q/index.html` | Página do presente (ofertas, `CONFIG`, cortina, neve) |
| `q/locked.html` | Tela “Ativação encerrada” com WhatsApp |
| `q/como-usar.html` | Tutorial do chaveiro NFC (fora do gate) |
| `q/.htaccess` | Regras da pasta `/q` |
| `api/track.php`, `lib/events.php` | Endpoint anônimo e gravação dos eventos |
| `painel/index.php` | Login e leitura do log (senha em `PAINEL_HASH`) |
| `data/` | Logs `events-AAAA-MM.jsonl` e `.bak` (fora do Git, bloqueado na web) |
| `print/` | Artes de impressão dos QR codes |
| `server.js` | App Node do staging (gate equivalente) |
| `.htaccess` (raiz) | Rotas, blocos, headers, cache e bloqueios de produção |

## 11. Documentos relacionados

- `q/README.md` — decisões da página do presente, cortina, neve, tutorial, medição e gate.
- `painel/README.md` — painel de leitura, troca de senha e download.
- `README.md` (raiz) — site institucional, rotas, como rodar localmente e deploy.
