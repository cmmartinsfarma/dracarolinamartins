# Voucher-presente — Dra. Carolina Martins (`/v`)

Página do voucher-presente com o mesmo fluxo do presente do Quebra-Nozes: chaveiro com
etiqueta NFC, tutorial em `/v/como-usar`, gate por data/cookie e tela de ativação encerrada.
A narrativa é de presente: um cliente compra o voucher na clínica e entrega o chaveiro de
presente para outra pessoa. A base visual é a mesma do `/q/`, sem o tema do Quebra-Nozes.

- **Página do voucher:** `https://dracarolinamartins.com.br/v`
- **Tutorial:** `https://dracarolinamartins.com.br/v/como-usar`
- **Configuração:** `v/config.json`
- **Medição:** mesmo `data/events-AAAA-MM.jsonl` e `/painel/` (evento `gift_open` com `path: "/v"`).

## Fluxo

| Origem | URL | Evento registrado |
| --- | --- | --- |
| Chaveiro (NFC) | `/v?utm_source=nfc&t=[tag-id]` | `gift_open` com `utm_source=nfc`, `path: "/v"` e `tag` |
| QR do papel → tutorial → botão | `/v?utm_source=ajuda&utm_medium=pagina&utm_campaign=voucher` | `gift_open` com `utm_source=ajuda` |
| Link digitado ou compartilhado | `/v` sem UTM | `gift_open` sem UTM nem tag |

## Gravar os chaveiros (tags NFC)

Use a mesma URL do `/q`, trocando a rota por `/v`:

```
https://dracarolinamartins.com.br/v?utm_source=nfc&t=[tag-id]
```

O `[tag-id]` é substituído pelo UID do chip no NFC Tools (menu de variáveis → `tag-id`).
O servidor normaliza o valor (maiúsculas, sem separadores, até 32 caracteres).

## Configuração (`v/config.json`)

Tudo que muda de campanha fica neste arquivo; o PHP e o Node leem o mesmo arquivo:

```json
{
  "valor": "R$ 100",
  "aplicacao": "em qualquer procedimento",
  "validade": "31 de janeiro de 2027",
  "validadeCurta": "31/01/2027",
  "eventoFim": "2027-01-31T23:59:59-03:00",
  "whatsapp": "5516992133717",
  "mensagemWhatsapp": "Olá! Ganhei um voucher-presente da Dra. Carolina Martins e quero agendar um procedimento."
}
```

- `valor`: aparece em destaque no voucher (ex.: `R$ 100`, `R$ 150`).
- `aplicacao`: texto abaixo do valor (ex.: `em qualquer procedimento`).
- `validade` / `validadeCurta`: datas exibidas no voucher.
- `eventoFim`: fim da janela de ativação (ISO-8601 com fuso de Brasília).
- `whatsapp`: número com DDI + DDD, só dígitos.
- `mensagemWhatsapp`: mensagem pré-preenchida do botão de WhatsApp.

> Os valores acima são um exemplo inicial. Ajuste antes de publicar.

### Editor visual do envelope

Com a sessão do painel aberta, acesse: `https://dracarolinamartins.com.br/v/?edit=1`
(também disponível pelo botão **Editar envelope** no `/painel/`, que passa por
`/painel/envelope.php`). Fora do painel, também é possível liberar com `&key=CHAVE`
quando `V_PREVIEW_KEY` estiver definida.

O editor aparece por cima da tela de abertura e permite:

- alternar entre **Fechado** e **Aberto**
- arrastar envelope, selo, aba ou carta direto na prévia
- ajustar envelope, aba, selo, carta, bolso e marca por sliders (controles do selo
  mudam para o estado fechado e os da carta para o estado aberto automaticamente)
- clicar em **Copiar CSS** para copiar o bloco `.reveal { ... }` com as variáveis

O editor **não grava no servidor**: ele gera o CSS com as variáveis. Para aplicar,
cole o bloco copiado no lugar das variáveis `.reveal` no `<style>` de `v/index.html`.
Os arquivos `v/editor.css` e `v/editor.js` só são carregados quando o editor está
autorizado.

## Edição pelo painel (recomendado)

Entre em `https://dracarolinamartins.com.br/painel/` com a senha do painel e abra
**Editar voucher-presente** (ou acesse `/painel/voucher.php`). O formulário altera valor, aplicação,
validade, fim da ativação, WhatsApp e mensagem.

As alterações são gravadas em `data/voucher-config.json`, que tem prioridade sobre
`v/config.json`, fica fora do Git e é bloqueado pelo `.htaccess`. Assim o valor editado
não é perdido no próximo deploy. O botão **Restaurar padrão do repositório** apaga esse
override e volta aos valores de `v/config.json`.

### Overrides opcionais por ambiente

- `V_ACTIVATION_END`: sobrescreve `eventoFim` (ISO-8601) no PHP e no Node.
- `V_PREVIEW_KEY`: chave para testar `?preview_state=locked|active&key=...` e `/__v-status?key=...` no Node.
- No PHP, a chave de preview fica na constante `PREVIEW_KEY` no topo de `v/index.php` (vazia por padrão).

## Abertura do envelope

A primeira visita da sessão abre com um envelope lacrado em vinho e dourado:
“Alguém especial deixou algo pra você”. Um toque (ou Enter/Espaço/Esc) abre o
envelope, revela o cartão “Para você” e dá lugar à página do voucher.

- aparece uma vez por sessão (`sessionStorage["v:envelope"] = "v1"`);
- desligada com `prefers-reduced-motion`;
- `?abertura=1` força a abertura e `?abertura=0` desliga, para testar;
- sem JavaScript o envelope nem é exibido: a página abre direto no voucher.

## Gate

- **Produção (Hostinger/LiteSpeed + PHP 8.3):** `/v/` executa `v/index.php`, que decide entre
  `index.html` (liberado) e `locked.html` (bloqueado). `v/.htaccess` define o `DirectoryIndex`.
- **Staging/Node:** `server.js` aplica a mesma lógica e renderiza os valores de `config.json`
  no HTML (placeholders `{{VALOR}}`, `{{APLICACAO}}`, etc.).
- Cookie `v_activated=1`, 60 dias, `HttpOnly`, `SameSite=Lax`, `Secure`.
- Sem cookie e fora da janela: status `403`, header `X-V-Locked: 1`, `Cache-Control: no-store`.
- Headers de diagnóstico: `X-V-Access`, `X-V-Now`, `X-V-End`.
- Preview no Node: `/v?preview_state=locked&key=CHAVE` e `/v?preview_state=active&key=CHAVE`.

## Deploy e teste local

```powershell
npm start
# http://localhost:3000/v
# forçar o envelope: http://localhost:3000/v?abertura=1
# pular o envelope: http://localhost:3000/v?abertura=0
# http://localhost:3000/v/como-usar
# tela bloqueada (com V_PREVIEW_KEY=teste): http://localhost:3000/v?preview_state=locked&key=teste
```

O `.htaccess` da raiz bloqueia acesso direto a `v/index.html`, `v/locked.html` e
`v/config.json`; o `server.js` também bloqueia `v/config.json` e `v/index.php`.

## Mapa de arquivos

| Arquivo | Função |
| --- | --- |
| `v/index.html` | Template da página do voucher (valores substituídos pelo gate) |
| `v/editor.css`, `v/editor.js` | Editor visual do envelope (carregado só com `/v/?edit=1` autorizado) |
| `v/index.php` | Gate em PHP (produção) |
| `v/locked.html` | Tela “Ativação do voucher encerrada” |
| `v/config.json` | Valor, aplicação, validade, WhatsApp e fim da janela (padrão do repositório) |
| `painel/voucher.php` | Editor protegido por senha; grava em `data/voucher-config.json` |
| `lib/voucher.php` | Carrega `v/config.json` + override `data/voucher-config.json` |
| `v/como-usar.html` | Tutorial do chaveiro NFC (fora do gate) |
| `v/manifest.webmanifest` | Manifest PWA do voucher |
| `v/sw.js` | Service worker (cache mínimo, ignora `X-V-Locked`) |
| `v/.htaccess` | `DirectoryIndex index.php index.html` |
| `v/assets/` | Foto, logos, ícones e ilustrações NFC |
