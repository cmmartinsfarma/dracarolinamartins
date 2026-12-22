# Presente do Quebra-Nozes 2026 — chaveiro NFC

Documentação do projeto do presente: a página que abre quando o chaveiro é aproximado do
celular, o tutorial do papel, a medição anônima e o painel de leitura. Para o site
institucional e as rotas gerais, ver o `README.md` da raiz; para o painel, ver
`painel/README.md`.

- **Produção:** `https://dracarolinamartins.com.br/q`
- **Tutorial:** `https://dracarolinamartins.com.br/q/como-usar`
- **Painel de medição:** `https://dracarolinamartins.com.br/painel/`
- A raiz do repositório é o **docroot**; a pasta `q/` é publicada em `/q/`.

## Sumário

1. [Resumo em 30 segundos](#1-resumo-em-30-segundos)
2. [Fluxo](#2-fluxo)
3. [Gravar os chaveiros (tags NFC)](#3-gravar-os-chaveiros-tags-nfc)
4. [O que o convidado vê](#4-o-que-o-convidado-vê)
5. [Tutorial de uso (`/q/como-usar`)](#5-tutorial-de-uso-qcomo-usar)
6. [Janela de ativação e gate](#6-janela-de-ativação-e-gate)
7. [Medição sem cookies](#7-medição-sem-cookies)
8. [Painel de leitura (`/painel/`)](#8-painel-de-leitura-painel)
9. [Zerar a contagem (eventos de teste)](#9-zerar-a-contagem-eventos-de-teste)
10. [O que editar na página](#10-o-que-editar-na-página)
11. [Identidade visual e componentes](#11-identidade-visual-e-componentes)
12. [Deploy e prévia](#12-deploy-e-prévia)
13. [Dia do evento — colinha](#13-dia-do-evento--colinha)
14. [Mapa de arquivos](#14-mapa-de-arquivos)

## 1. Resumo em 30 segundos

- O presente é um **chaveiro com abridor de latinha** com uma **etiqueta NFC**.
- **Chip NFC** → `https://dracarolinamartins.com.br/q?utm_source=nfc&t=[UID]` → página do presente.
- **QR do papel (7 × 4 cm)** → `/q/como-usar` (tutorial) → botão “Ver o presente” →
  `/q?utm_source=ajuda&utm_medium=pagina&utm_campaign=quebra-nozes-2026`.
- Janela de ativação: **até 19/12/2026, 23:59:59 (horário de Brasília)**.
- A medição é anônima e fica em `data/events-AAAA-MM.jsonl`; a leitura é pelo **`/painel/`**.
- A página está com `noindex,nofollow` no HTML e recebe `X-Robots-Tag: noindex, nofollow`
  do servidor. Não deve aparecer no Google nem ser compartilhada como link público.

## 2. Fluxo

| Origem | URL | Evento registrado |
| --- | --- | --- |
| Chaveiro (NFC) | `/q?utm_source=nfc&t=[tag-id]` | `gift_open` com `utm_source=nfc` e `tag` |
| QR do papel → tutorial → botão | `/q?utm_source=ajuda&utm_medium=pagina&utm_campaign=…` | `gift_open` com `utm_source=ajuda` |
| Link digitado ou compartilhado | `/q` sem UTM | `gift_open` sem UTM nem tag |

O QR do papel leva ao **tutorial**, não direto ao presente. Quem já sabe usar o chaveiro
vai direto ao NFC. A UTM e o `t` são ignorados pelo gate: o cookie e a janela funcionam igual.

## 3. Gravar os chaveiros (tags NFC)

**URL para gravar em cada chip** (o `[tag-id]` é substituído pelo UID no momento da gravação):

```
https://dracarolinamartins.com.br/q?utm_source=nfc&t=[tag-id]
```

### Passo a passo (NFC Tools, Android ou iPhone)

1. Instale o **NFC Tools** (wakdev). No iPhone, aparelho 7 ou mais novo.
2. Aba **Write** → **Add a record** → **URL / URI**.
3. Digite a URL acima e, no campo, use o menu de variáveis para inserir **`tag-id`** — não
   escreva o UID à mão. O app troca pelo UID do chip no momento da gravação.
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
- `tag-id` é único por chip e **intrínseco**: dá para reler qualquer tag depois e reconhecer
  qual é, sem depender de um mapa gerado na hora da gravação.
- O servidor normaliza o valor: aceita `04:A2:B3:…`, `04 A2 B3 …` ou `04A2B3…` e grava em
  maiúsculas, sem separadores (até 32 caracteres).
- Com UID de 7 bytes (NTAG213) a URL fica em ~64 caracteres — cabe folgado.
- Funciona com ou sem barra no final; o `<base href="/q/">` resolve os assets nos dois casos.
- **Atualizar o site não exige regravar tags**: a URL é a mesma.

### Antes de gravar o lote

Grave **3 chips** e teste:

1. iPhone (tela acesa, sem app) — deve vibrar e abrir.
2. Android com NFC ligado — idem.
3. Abra a URL e confira se o `t=` é o UID daquele chip.

Funcionando os três, o resto é repetição. O `gift_open` grava o `tag`, então dá para cruzar a
lista de tags gravadas com as que realmente abriram o presente.

## 4. O que o convidado vê

### Abertura de cortina

A primeira visita da sessão abre com uma cortina de veludo bordô e o título do festival em
dourado. A cortina se abre sozinha em ~1,8 s (ou com um toque), e o hero entra logo depois.
Se alguém disser que “travou”, é só tocar na tela.

- aparece uma vez por sessão (`sessionStorage["qn:overture"] = "v1"`);
- desligada com `prefers-reduced-motion`;
- `?overture=1` força a abertura e `?overture=0` desliga, para testar;
- roda num script próprio, logo após a cortina, para não depender do restante do JavaScript.

### Depois de abrir

- **Já abriu naquele aparelho:** entra direto; o `gift_open` é registrado **só na primeira
  abertura de cada aparelho** (o cookie de 60 dias faz esse controle).
- **NFC não leu:** `/q/como-usar` tem as abas Android/iPhone, o passo a passo e o bloco
  “Não deu certo?” com lista de soluções e o botão “Ver o presente”.
- **Fora da janela e sem cookie:** tela “Ativação encerrada” (`locked.html`) com o WhatsApp
  da clínica.

### Mobile

O mobile é a superfície principal (toque NFC). A página prioriza:

- Um único CTA no hero, “Ver o presente”; o agendamento fica no cupom e no sticky.
- Sem botões de instalar/compartilhar e sem a seção de atalhos salvos.
- Data e sessões na faixa de programa, logo abaixo, em duas colunas.
- Alvos de toque de 44 px nos links e CTA.
- Sticky de agendamento acessível e com `safe-area`.
- Retrato reduzido para encurtar o primeiro scroll.
- Fluxo enxuto: oferta → finale → rodapé. "O cuidado", a seção de atalhos e o card
  "Guarde esta página" foram removidos.

### Modo app (PWA)

Os botões **“Instalar como app”** e **“Compartilhar página”** foram removidos: a página não
deve ser divulgada como link público. O manifest e o service worker continuam no ar, então
quem quiser ainda pode instalar pelo menu do navegador — a página abre no modo standalone,
exatamente igual ao navegador.

- `manifest.start_url` é a própria página (`./`); não existe mais modo `?app=1`.
- `manifest.shortcuts` (Android, long-press do ícone): **Ver o presente** e **Realização**.
- O PWA (instalar na tela inicial) exige HTTPS. Em `localhost` o service worker também funciona.

A faixa de programa ficou só com data e sessões; o rótulo “Programa de sala” e os marcadores
de ato saíram.

## 5. Tutorial de uso (`/q/como-usar`)

O papel de 7 × 4 cm colado atrás da boca do Quebra-Nozes leva ao tutorial, não direto ao
presente. O fluxo fica: **NFC do chaveiro → `/q`** e **QR do papel → `/q/como-usar` → botão → `/q`**.

- Página: `como-usar.html`, servida em `/q/como-usar` pelo `.html` implícito do servidor.
- **Fora do gate**: abre antes da ativação, não grava cookie e não mostra o cupom.
- `noindex,nofollow` + `canonical` para a URL de produção. O servidor ainda responde
  `X-Robots-Tag: noindex, nofollow` em **todo** o host `staging.` (staging não é indexável).
- A abertura identifica o objeto num selo: **“Chaveiro abridor de latinha · etiqueta NFC”**
  (em telas até 380 px quebra em duas linhas centralizadas).
- **Abas Android/iPhone** com o padrão ARIA de tabs, seleção pelo user agent e setas do
  teclado. Sem JavaScript, os dois blocos ficam visíveis e a CTA é um link comum.
- Ilustrações `assets/nfc-android.webp` e `assets/nfc-iphone.webp` (640 × 360, `lazy`).
- Solução de problemas em `<details>` (funciona sem JS): o botão **“Não deu certo?”** abre a
  lista e, no fim, o link **“Ver o presente”**. A CTA não fica exposta antes disso — quem sabe
  usar o chaveiro vai direto ao NFC.
- Impressão abre o bloco automaticamente (`beforeprint`), mostra os dois painéis e esconde o botão.
- QR do tutorial em `print/qr-tutorial/`: 30 mm, 33 módulos, correção Q, flocos de neve e
  medalhão. Testado em 20–30 mm, 150/300 dpi, desfoque e JPEG.

## 6. Janela de ativação e gate

O `/q` só abre o presente dentro de uma janela de datas. Quem entra depois precisa do cookie
gravado no evento; sem cookie, recebe a tela **“Ativação encerrada”** (`locked.html`), com o
WhatsApp da clínica (`5516992133717`) para validar casos legítimos.

Existem **duas implementações do mesmo gate**, porque os hosts são diferentes:

| Ambiente | Arquivo | Configuração |
| --- | --- | --- |
| Produção (`dracarolinamartins.com.br`) | `q/index.php` (PHP 8.3) | constantes `ACTIVATION_END` e `PREVIEW_KEY` no topo do arquivo |
| Staging (`staging.`) | `server.js` (Node) | variáveis `QN_ACTIVATION_END` e `QN_PREVIEW_KEY` |

- Em produção, `/q` responde **301 → `/q/`** (redirecionamento de diretório do servidor,
  comum em PHP); a query é preservada, então `?utm_source=…&t=…` chega intacta.
- `/q/` executa `index.php`, que decide entre `index.html` (liberado) e `locked.html`
  (bloqueado) e lê os arquivos do disco. `/q/index.html` e `/q/locked.html` respondem **403**
  para acesso direto.
- Janela: `2026-12-19T23:59:59-03:00`.
- Cookie: `qn2026_activated=1`, 60 dias, `HttpOnly`, `SameSite=Lax`, `Secure`. Sem dados pessoais.
  Quem abriu durante a janela continua entrando depois e vê o estado pós-evento da página.
- Resposta bloqueada: status `403`, header `X-QN-Locked: 1` e `Cache-Control: no-store`.
  O cupom não vai no HTML entregue.
- Preview sem esperar a data: `?preview_state=locked&key=CHAVE` e
  `?preview_state=active&key=CHAVE`. No PHP, `PREVIEW_KEY` está **vazio** (preview desligado);
  se definir, o valor fica no repositório — mantenha o repo privado.
- Diagnóstico `/__q-status` existe só na versão Node (staging).
- **Para estender a janela, alinhe os três lugares:** `ACTIVATION_END` em `q/index.php`,
  `CONFIG.eventoFim` em `q/index.html` e a env `QN_ACTIVATION_END` no Node (staging).

## 7. Medição sem cookies

A página envia três eventos anônimos por `navigator.sendBeacon`: `view_instructions`,
`click_cta` e `open_troubleshooting`. O servidor ainda registra `gift_open` na **primeira**
abertura do presente (quando grava o cookie), com a UTM da URL e o chip, se houver.

| Evento | Quando é gravado |
| --- | --- |
| `gift_open` | Primeira abertura do presente em cada aparelho (quando o cookie é gravado) |
| `view_instructions` | Cada visita ao tutorial `/q/como-usar` |
| `click_cta` | Clique em “Ver o presente” dentro de “Não deu certo?” |
| `open_troubleshooting` | Abertura do bloco “Não deu certo?” |

- Endpoint `POST /api/track`: aceita JSON até 4 KB, valida o evento e grava uma linha por
  evento em `data/events-AAAA-MM.jsonl` (arquivo do mês em UTC; bloqueado pelo `.htaccess`,
  no `.gitignore`, fora do docroot lógico).
- Guarda só **evento, caminho, SO (`ios`/`android`/`other`), UTM e `tag`**. Sem cookie de
  convidado, sem IP e sem referrer — a nota “Esta página não coleta dados pessoais” continua válida.
- Em produção o endpoint é PHP (`api/track.php`, biblioteca em `lib/events.php`); no staging é
  o `server.js`. Se o host não executar PHP nem Node, o beacon falha em silêncio e a página
  não quebra.
- Requisições de bots/prévias (`facebookexternalhit`, `whatsapp`, `bot`, …) não entram no
  `gift_open`.

Linha de exemplo:

```json
{"at":"2026-12-13T17:02:00+00:00","event":"gift_open","path":"/q","os":"ios","utm":{"utm_source":"nfc"},"tag":"53E779BF640001"}
```

### Funil

| Origem | URL | Evento |
| --- | --- | --- |
| Chaveiro (NFC) | `/q?utm_source=nfc&t=[tag-id]` | `gift_open` com `utm_source=nfc` e `tag` |
| Ajuda / papel | CTA do tutorial → `/q?utm_source=ajuda&utm_medium=pagina&utm_campaign=…` | `gift_open` com `utm_source=ajuda` |
| Link digitado/compartilhado | `/q` sem UTM | `gift_open` sem UTM nem tag |

Assim dá para comparar quem ativou pelo chip com quem precisou do tutorial
(`view_instructions` e `click_cta`) e quem chegou por fora.

## 8. Painel de leitura (`/painel/`)

- **URL:** `https://dracarolinamartins.com.br/painel/`
- **Senha:** única, combinada à parte com a equipe. O hash fica em `PAINEL_HASH`, no topo de
  `painel/index.php` (a senha em si não está no repositório).
- A sessão é de servidor, com cookie `HttpOnly` restrito a `/painel/`. Sem senha, a página só
  mostra o formulário — nem lê o log. `noindex,nofollow` e `Cache-Control: no-store`.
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
- Para trocar a senha, ver `painel/README.md` (`password_hash` → `PAINEL_HASH` → deploy).
- Pelo Gerenciador de Arquivos do hPanel também dá para abrir `data/` diretamente. O “Access
  Log” do hPanel (Apache) é outra coisa: mostra requisições, IP e status, e **não** contém
  estes eventos.

## 9. Zerar a contagem (eventos de teste)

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

## 10. O que editar na página

Tudo o que muda com frequência está no bloco `CONFIG`, no fim de `index.html`:

```js
const CONFIG = {
  desconto: "10%",
  validade: "31 de janeiro de 2027",
  validadeCurta: "31/01/2027",
  whatsapp: "5516992133717",
  eventoFim: "2026-12-19T23:59:59-03:00"
};
```

- Trocar `10%` por `20%` atualiza a página e a mensagem do WhatsApp.
- A data de `eventoFim` ativa o estado pós-evento ("Obrigada por essa noite") **e** deve ficar
  igual a `ACTIVATION_END`/`QN_ACTIVATION_END` (ver “Janela de ativação”).
- A oferta é apresentada como um presente da Dra. Carolina Martins; o cupom detalha a
  validade e a apresentação do chaveiro.

## 11. Identidade visual e componentes

### Identidade visual

A página segue o cartaz do evento: azul-meia-noite, veludo bordô, dourado e papel pergaminho
(marfim quente, sem o rosado anterior), com serifa clássica, molduras finas e o título
"O Quebra-Nozes" no cabeçalho.

### Retrato

O hero usa o retrato original em `assets/carolina.webp`, sem tratamento de cor. Os acentos da
página (títulos e CTA) usam o bordô profundo do evento, em vez do rosé anterior; o retrato
fica limpo no arco, sem selo sobreposto.

### Mascote

O mascote usa o Quebra-Nozes fotorrealista em `assets/nutcracker-ultra.webp`, gerado a partir
da descrição do personagem e recortado com fundo transparente. `assets/nutcracker.svg` fica
como versão vetorial de reserva.

- mensagem e inclinação mudam por seção (boas-vindas, oferta, finale);
- no desktop, a mensagem aparece como uma nota de papel ao lado do boneco;
- em telas até 1200 px ele aparece por ~3,6 s a cada seção e some; no celular fica só o
  boneco, sem balão, para não cobrir o texto;
- respeita `prefers-reduced-motion` e fica oculto para leitores de tela (`aria-hidden`).

### Snow Fall (Originkit)

O site recebe o componente **Snow Fall** da Originkit, um canvas de neve com o preset
devolvido pelo MCP.

- fonte original em `originkit/snowfall.tsx` (sem alterações); a página usa a variante
  `originkit/snowfall-flakes.tsx`, derivada dela, que desenha flocos de 6 braços em vez de
  pontos e adiciona rotação;
- camada fixa em todo o site, em dourado `#D2AE6C`, porque o branco desapareceria no pergaminho;
- 360 flocos no desktop e 180 no celular, tamanho 2–4,5 e opacidade 20–60%; bundle em
  `assets/snowfall.js`, carregado depois que a página fica ociosa;
- não roda no modo app nem com `prefers-reduced-motion`;
- detalhes de build e atribuição em `originkit/README.md`.

### Placeholders para completar

- **Logo da escola:** já incluído em `assets/liberte-dance-studio.png`, com fundo transparente
  e recorte. Aparece em destaque no cartão do finale.
- **Teatro:** o cartaz atualizado informa **Teatro Pedro II · Ribeirão Preto**. O endereço
  completo ainda não foi informado.
- **Fotos:** não haverá galeria pós-apresentação. O finale traz o crédito da escola, sem
  imagens do espetáculo.
- **Mensagem da Dra.:** a seção biográfica foi removida para enxugar a página. Há espaço para
  um vídeo curto no hero (boas-vindas + oferta), com o retrato atual como capa; falta definir
  o roteiro e receber o arquivo.
- **Oferta:** validar o percentual e as regras com a clínica.

## 12. Deploy e prévia

### Prévia local

A página é publicada em `q/` (domínio `dracarolinamartins.com.br`, na Hostinger). Como a ativação
é controlada pelo servidor, a prévia usa o app Node, não um servidor estático qualquer:

```powershell
# versão Node (mesma do staging)
$env:QN_PREVIEW_KEY="teste"; npm start
# http://localhost:3000/q
# tela bloqueada: http://localhost:3000/q?preview_state=locked&key=teste

# versão PHP, se tiver PHP instalado
php -S localhost:8080 -t .
# http://localhost:8080/q/
```

### Produção e staging

A raiz do repositório é o **docroot** do domínio. O Git deploy da Hostinger publica o
repositório e o site responde de duas formas:

- **Produção:** estático + **PHP 8.3**. Não precisa de app Node.
  - `/q` → 301 → `/q/` → `q/index.php` (gate).
  - `/api/track` → `api/track.php` (via `.htaccess`).
  - `/painel/` → `painel/index.php` (login e leitura do log).
  - `.htaccess` cuida de URL sem extensão, HTTPS/canonical, headers, cache e bloqueios
    (`server.js`, `package.json`, `vercel.json`, `config.js`, `README.md`, `.mjs`, `.tsx`,
    `q/originkit`, `data/`, `print/`, `lib/`, `scrollcraft/`, `reports/`).
- **Staging:** app Node (`server.js`, raiz do repositório, `npm install` / `npm run build`,
  envs `QN_ACTIVATION_END` e `QN_PREVIEW_KEY`). O `.htaccess` não é usado quando o Node atende.

Fluxo de publicação: commit em `staging` → merge fast-forward em `main` → `git push origin main`.
A Hostinger publica `main` automaticamente (~1–2 min).

Conferência pós-deploy (rápida):

- `/q` → 301 → `/q/` → 200, `X-QN-End` com a data certa;
- `/q/index.html` e `/q/locked.html` → 403;
- `/api/track` por GET → 405;
- `/q/como-usar` → 200, com o selo “Chaveiro abridor de latinha · etiqueta NFC”;
- `/painel/` → tela de senha;
- abrir `/q/` no celular em aba anônima e confirmar a cortina + o CTA “Ver o presente”.

## 13. Dia do evento — colinha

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

## 14. Mapa de arquivos

| Caminho | Papel |
| --- | --- |
| `q/index.php` | Gate PHP de produção (janela, cookie, `gift_open`) |
| `q/index.html` | Página do presente (ofertas, `CONFIG`, cortina, neve) |
| `q/locked.html` | Tela “Ativação encerrada” com WhatsApp |
| `q/como-usar.html` | Tutorial do chaveiro NFC (fora do gate) |
| `q/.htaccess` | Regras da pasta `/q` |
| `q/assets/` | Imagens, ilustrações do tutorial, snowfall e ícones |
| `q/originkit/` | Fontes do componente Snow Fall e atribuição |
| `api/track.php`, `lib/events.php` | Endpoint anônimo e gravação dos eventos |
| `painel/index.php` | Login e leitura do log (senha em `PAINEL_HASH`) |
| `data/` | Logs `events-AAAA-MM.jsonl` e `.bak` (fora do Git, bloqueado na web) |
| `print/` | Artes de impressão dos QR codes |
| `server.js` | App Node do staging (gate equivalente) |
| `.htaccess` (raiz) | Rotas, blocos, headers, cache e bloqueios de produção |

## Analytics

Sem script de analytics por ora (o da Vercel foi removido para a Hostinger). A medição do
presente é a descrita em “Medição sem cookies”, lida pelo `/painel/`. Os eventos locais do
linktree continuam registrados em memória, mas não são enviados a nenhum serviço.
