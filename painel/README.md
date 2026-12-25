# /painel — medição e edição do voucher

Painel protegido por senha com duas telas:

- `/painel/` — leitura **somente leitura** dos eventos anônimos do presente e do voucher.
- `/painel/voucher.php` — editor do voucher-presente (`/v`): valor, aplicação, validade,
  fim da ativação, WhatsApp e mensagem. Grava em `data/voucher-config.json` (fora do Git e
  bloqueado pelo `.htaccess`), com prioridade sobre `v/config.json`.

- **Login:** senha única, verificada contra o hash em `lib/painel.php` (`PAINEL_HASH`).
  A sessão é de servidor, com cookie `HttpOnly` restrito ao domínio (`/`) — o mesmo login vale
  para a medição, para o editor do voucher e para o editor visual do envelope (`/v/?edit=1`).
- **Editar envelope:** botão no cabeçalho do painel abre `/v/?edit=1` com o editor visual;
  o resultado é um bloco de CSS para copiar e aplicar no template.
- **Sem senha não há dado:** as páginas entregam só o formulário; o log não é lido nem citado.
- **`noindex,nofollow`** por meta tag e por `X-Robots-Tag`, com `Cache-Control: no-store`.

## De onde vêm os números

Lê `data/events-AAAA-MM.jsonl` (o mesmo arquivo que o `/q` e o `/api/track`
escrevem). Nunca escreve nada e não tem acesso a IP, cookie de convidado ou referrer.

| Card | Evento |
| --- | --- |
| Aberturas do presente | `gift_open` (primeira abertura de cada aparelho) |
| Viram o tutorial | `view_instructions` |
| Precisaram da ajuda | `click_cta` |
| Abriram “Não deu certo?” | `open_troubleshooting` |

“Chaveiro (NFC)” e “Tutorial (ajuda)” saem do `utm_source` gravado no `gift_open`.
Sem UTM entra como “Direto, sem UTM”.

## Trocar a senha

```powershell
php -r "echo password_hash('NOVA-SENHA', PASSWORD_DEFAULT), PHP_EOL;"
```

Cole o resultado em `PAINEL_HASH` (em `lib/painel.php`) e faça deploy. Sessões já abertas
continuam válidas até expirarem; para derrubar todas, apague os arquivos de sessão do PHP no servidor.

## Baixar o log

O botão **Baixar .jsonl** exige sessão e serve o arquivo do mês selecionado com
`Content-Disposition: attachment`. A pasta `data/` é bloqueada pelo `.htaccess` (e pelo
`server.js`), então não existe URL pública para o arquivo.

## Estrutura

- `index.php` — login, leitura e renderização (sem dependências, sem JavaScript).
- `voucher.php` — editor do voucher, grava `../data/voucher-config.json` via `lib/voucher.php`.
- `envelope.php` — ponte protegida que renova o cookie da sessão para `/` e redireciona para `/v/?edit=1`.
- `../lib/painel.php` — hash da senha e sessão compartilhada entre as telas.
- `.htaccess` — `DirectoryIndex index.php` (o global aponta para `index.html`).
