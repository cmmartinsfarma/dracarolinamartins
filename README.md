# Dra. Carolina Martins — site

Site institucional e página do presente do Quebra-Nozes 2026 da **Dra. Carolina Martins**, farmacêutica esteta (CRF 125.459), em Ribeirão Preto e São Joaquim da Barra.

- Produção: https://dracarolinamartins.com.br
- A raiz deste repositório é o **docroot** e a raiz do app Node.

## Rotas principais

| Rota | Conteúdo |
| --- | --- |
| `/` | Landing institucional (bio, procedimentos, resultados, contato) |
| `/procedimentos/...` | Páginas de cada frente de atendimento |
| `/linktree/` | Página de links e canais de atendimento |
| `/laser/` | Landing page do Laser Day (Ribeirão Preto) |
| `/laser-sjb/` | Landing page do Laser Day (São Joaquim da Barra) |
| `/q/` | Presente do Quebra-Nozes 2026 (gate por data/cookie — ver `q/README.md`) |
| `/q/como-usar` | Tutorial do chaveiro NFC do Quebra-Nozes (fora do gate) |
| `/v/` | Voucher-presente em crédito, mesmo fluxo NFC (gate por data/cookie — ver `v/README.md`) |
| `/v/como-usar` | Tutorial do chaveiro NFC do voucher (fora do gate) |
| `/acompanhamento/` | Portal privado da paciente por tag NFC (ver `acompanhamento/README.md`) |
| `/acompanhamento/privacidade` | Aviso de Privacidade do acompanhamento |
| `/painel/` | Leitura da medição anônima + edição do voucher (`/painel/voucher.php`), protegidos por senha (ver `painel/README.md`) |
| `/api/track` | Endpoint anônimo de eventos do tutorial |

## Estrutura

```
.
├── index.html, page.css, page.js, ...   # landing principal e assets em assets/
├── procedimentos/                        # páginas das frentes de atendimento
├── linktree/                             # página de links (/linktree/)
├── q/                                    # presente do Quebra-Nozes 2026 (/q/)
├── v/                                    # voucher-presente em crédito (/v/, config em v/config.json)
├── acompanhamento/                       # portal do paciente por tag NFC (/acompanhamento/)
├── painel/                               # painel de leitura da medição (/painel/)
├── api/, lib/                            # endpoints e biblioteca PHP (lib/ bloqueada via web)
├── server.js                             # servidor Node (staging/Hostinger) + build dos configs
├── .htaccess                             # regras de produção (Apache/LiteSpeed + PHP 8.3)
├── vercel.json                           # redirect do domínio antigo *.vercel.app
├── data/                                 # eventos anônimos (fora do Git; bloqueado via web)
├── print/                                # artes de impressão dos QR codes (fora do site)
├── laser/, laser-sjb/                    # landing pages de campanha (Laser Day, servidas na raiz do domínio)
├── scrollcraft/                          # registro de builds do scroll-craft
└── reports/                              # auditorias locais (fora do Git)
```

## Rodar localmente

Requer Node.js 18+ (sem dependências externas).

```powershell
npm start        # http://localhost:3000
npm run build    # gera/atualiza config.js, linktree/config.js e configs das campanhas e sai
```

Variáveis de ambiente opcionais:

- `SHEET_ID`, `SHEET_LINKS`, `SHEET_CONFIG`, `RANGE_LINKS`, `RANGE_CONFIG` — planilha do linktree
- `QN_ACTIVATION_END` — fim da janela do presente (padrão `2026-12-19T23:59:59-03:00`)
- `QN_PREVIEW_KEY` — libera `?preview_state=locked|active&key=...` e `/__q-status`
- `V_ACTIVATION_END` — sobrescreve `eventoFim` do voucher (`v/config.json`)
- `V_PREVIEW_KEY` — libera `?preview_state=locked|active&key=...` e `/__v-status` no voucher
- `QN_DATA_DIR` — pasta do log de eventos (padrão `./data`)
- `ACOMPANHAMENTO_API_URL` — API do portal no gerenciador (padrão `https://gerenciadoria.vercel.app/api/acompanhamento`)
- `ACOMPANHAMENTO_SECRET` — segredo compartilhado opcional com o gerenciador (precisa existir nos dois lados)
- `PORT`, `HOST`, `SITE_ROOT`

## Deploy

- **Hostinger (produção/staging):** diretório raiz do app = raiz do repositório; inicialização `server.js`; instalação `npm install`; build `npm run build`. Em produção o site também roda estático + PHP 8.3 usando o `.htaccess` da raiz.
- **Vercel:** o projeto deve usar a raiz do repositório (`vercel.json` com `outputDirectory: "."`), responsável pelo redirect de `dracarolinamartins.vercel.app` para `dracarolinamartins.com.br`.
- **Landing pages de campanha:** `laser/` e `laser-sjb/` são servidas em `dracarolinamartins.com.br/laser/` e `dracarolinamartins.com.br/laser-sjb/`; também têm `package.json` e `vercel.json` próprios e podem ser publicadas como projetos separados na Vercel, com raiz na respectiva pasta. A URL antiga `/sao-joaquim/` redireciona (301) para `/laser-sjb/`.

O `.htaccess` e o `server.js` bloqueiam acesso público a `data/`, `print/`, `lib/`, `scrollcraft/`, `reports/`, `server.js`, `config.js` (raiz), `package*.json`, `vercel.json`, `build-config.js`, `template/` das campanhas, READMEs, `PLANILHA.md`, fontes do originkit e às pastas de desenvolvimento `.agents/` e `.opencode/`.

## Legado: Naturalmente Pronta

A antiga landing page do **Protocolo Naturalmente Pronta** (e a estrutura anterior do repositório, com o linktree antigo) está preservada na branch `naturalmente-pronta`. Ela não faz parte do site atual; existe apenas como registro histórico.
