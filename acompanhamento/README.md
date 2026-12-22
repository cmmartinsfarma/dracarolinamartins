# Acompanhamento pós-atendimento (`/acompanhamento`)

Portal privado da paciente da Dra. Carolina Martins. Cada paciente recebe uma **tag NFC**
(ou link) com um código único gerado no gerenciador da clínica. Ao encostar a tag, ela vê o
resumo do seu cuidado: tratamentos em andamento, sessões realizadas, próximos atendimentos e
orientações pós-atendimento.

- **URL:** `https://dracarolinamartins.com.br/acompanhamento/`
- **Aviso de Privacidade:** `https://dracarolinamartins.com.br/acompanhamento/privacidade`
- **Fonte dos dados:** sistema de gestão da clínica (`~/Documents/repos/gerenciador`, Supabase)
- **Página pública?** Não. É só acesso privado por tag; `noindex, nofollow` e `no-store`.

## Como funciona

```
Tag NFC  →  /acompanhamento/#t=<token>
              │  (o JS lê o fragmento, manda por POST e limpa a barra de endereço)
              ▼
        POST /acompanhamento/api  (api/acompanhamento.php ou server.js no staging)
              │  sessão de servidor: cookie HttpOnly aleatório, 30 dias
              │  token da tag guardado em data/portal-sessions/ (fora do Git)
              ▼
        POST https://gerenciadoria.vercel.app/api/acompanhamento
              │  identify / verify / summary (chave de serviço só no servidor)
              ▼
        Supabase (clients, treatment_plans, plan_sessions, appointments, services, locations)
```

- **O site não guarda dado clínico.** A API do gerenciador devolve só o resumo mínimo da
  paciente naquele momento; o histórico completo continua no gerenciador.
- **A tag é um token aleatório de 24 caracteres** (144 bits), gerado no botão
  **Acompanhamento → Gerar tag** do cadastro da paciente. Não usa o UID do chip: o UID não é
  necessário e a clínica pode gerar uma tag nova (invalidando a anterior) ou revogar.
- **URL para gravar no chip:**
  `https://dracarolinamartins.com.br/acompanhamento/#t=<CODIGO>`
  (no gerenciador, a aba **Acompanhamento** mostra a URL pronta com botão **Copiar URL**).
- **Fragmento (`#`):** o código viaja depois do `#`, não aparece em log de acesso do
  servidor. O JS envia por POST e imediatamente limpa o endereço com `history.replaceState`.
- **Um aparelho, uma tag:** se outra tag for lida no mesmo navegador, a página abre a
  confirmação daquela tag; ao confirmar, a sessão anterior do aparelho é substituída.

## Primeiro acesso

1. A paciente encosta a tag (ou abre o link).
2. Se o aparelho ainda não tem sessão para aquela tag, aparece a tela de confirmação.
3. Ela informa os **4 últimos dígitos do telefone** cadastrado na clínica, lê e marca o
   aceite do Aviso de Privacidade e toca em **Ver meu acompanhamento**.
4. A API do gerenciador confere os dígitos, grava `portal_consent_at` e
   `portal_consent_version` (versão atual: `2026-12-17`), zera as tentativas e devolve o resumo.
5. O site cria a sessão de servidor (30 dias) e a paciente entra direto nas próximas
   aberturas naquele aparelho.
6. **Sair deste aparelho** apaga a sessão no servidor e o cookie.

**Proteção contra tentativas:** 5 erros consecutivos de telefone bloqueiam a confirmação
daquela paciente por 15 minutos (`portal_verify_failures`, `portal_verify_locked_until`).
Pacientes sem telefone cadastrado não conseguem confirmar: o gerenciador recusa gerar a tag
nesse caso.

## Pré-visualização pelo gerenciador

No cadastro da paciente, aba **Acompanhamento**, o botão **Pré-visualizar como a paciente**
abre a página real do portal em nova aba com os dados daquela paciente, **sem pedir telefone**
e **sem registrar aceite ou último acesso**:

- URL: `https://dracarolinamartins.com.br/acompanhamento/#preview=<token-assinado>`;
- o token é HMAC-SHA256 gerado pela server action `createPortalPreview` (15 min), com o
  segredo `ACOMPANHAMENTO_PREVIEW_SECRET` ou `SUPABASE_SERVICE_ROLE_KEY` só no servidor do
  gerenciador; o site apenas repassa o token à API do gerenciador (`action:"preview"`);
- a página mostra o aviso **Pré-visualização**, oculta **Sair deste aparelho**, não cria
  cookie de sessão e não grava o checklist no `localStorage`;
- o fragmento `#preview=` fica no endereço para permitir recarregar dentro dos 15 minutos
  (não vai para log de acesso do servidor). Expirado, aparece “Esta pré-visualização expirou”;
- usa os mesmos guias publicados (`guides`) que a paciente veria; guia em rascunho continua
  oculto.

## O que a API devolve

Só o necessário para a tela:

- primeiro nome da paciente;
- planos ativos/concluídos: procedimento, total de sessões, sessões feitas, última sessão,
  próxima sessão agendada e nomes dos serviços feitos no plano;
- próximo atendimento (sessão de plano agendada ou consulta/retorno avulso confirmado):
  procedimento/serviço, data/hora, duração e nome da unidade;
- histórico recente (até 24 itens): data, procedimento/serviço, número da sessão;
- data de atualização do resumo.

**Nunca sai da API:** nome completo, telefone, data de nascimento, CPF, RG, endereço,
anotações clínicas, áreas, fototipo, ponteira, fluência, valores, formas de pagamento,
respostas de anamnese/TCLE, PDFs de termos, fotos ou alertas internos.

## Cuidados pós-atendimento (guias no gerenciador)

- **Fonte de verdade:** o gerenciador (`care_guides`, migration `037_care_guides.sql`). A
  Dra. Carolina revisa e publica cada guia no dashboard em **Atendimento → Guias de
  cuidados** (`https://gerenciadoria.vercel.app/dashboard/guides`).
- O site consome a ação `guides` de `/acompanhamento/api`, que chama
  `POST /api/acompanhamento` (`{"action":"guides"}`) no gerenciador. A API do gerenciador
  devolve **somente** guias com `revisado = true` do perfil da clínica; o site não guarda
  nem edita conteúdo clínico.
- Cada guia no formato público tem `slug`, `titulo`, `aliases` (nomes como aparecem no
  gerenciador), `revisado`, `revisadoEm`, `resumo`, `fases` (`id`, `rotulo`,
  `deHoras`/`ateHoras`, `fazer`, `evitar`), `contraindicacoes`, `sinaisDeAlerta` e `retorno`.
- Enquanto o guia do procedimento não estiver publicado no gerenciador, a paciente vê apenas
  o card do último atendimento com o aviso de que as orientações estão em revisão e o botão
  de WhatsApp. Ao publicar, aparecem o nome da Dra. e a data de revisão no rodapé do guia.
- A fase exibida em “Cuidados de hoje” é calculada pelas horas desde a última sessão
  concluída (`done_at`), comparando com `deHoras`/`ateHoras` do guia do serviço realizado.
  O checklist de “Faça agora” fica salvo só no aparelho (`localStorage`), por guia/data/fase.
- `lib/guias.json` (bloqueado na web) guarda os 16 rascunhos originais **apenas para
  pré-visualização local**. No Node local, `?preview=guias` em `localhost`/`127.0.0.1` faz a
  ação `guides` ler esse arquivo e mostrar todos os rascunhos com o selo “Rascunho”; em
  produção/staging o parâmetro é ignorado e só o gerenciador é consultado.
  Exemplo: `http://127.0.0.1:4173/acompanhamento/?preview=guias#t=<CODIGO>`.
- Guias publicados hoje: `laser` (“Laser Day e epilação a laser”). Os demais seguem como
  rascunho no gerenciador, aguardando revisão da Dra.
- Pendências de revisão no gerenciador: confirmar o significado/orientações do **PEIM**,
  prazos de retorno e contraindicações específicas de cada procedimento.

## Arquivos

| Caminho | Papel |
| --- | --- |
| `acompanhamento/index.html` | Casca estática da página (sem dados clínicos) |
| `acompanhamento/app.css` | Visual institucional (papel, oxblood, Cormorant + Manrope) |
| `acompanhamento/app.js` | Lê `#t=`/`#preview=`, chama a API, renderiza resumo, guias, link do Google Agenda e checklist |
| `lib/guias.json` | Rascunhos locais dos guias para pré-visualização (`?preview=guias` em localhost); em produção a fonte é o gerenciador |
| `acompanhamento/privacidade.html` | Aviso de Privacidade (público, `noindex`) |
| `acompanhamento/.htaccess` | `noindex`, `no-store`, `Referrer-Policy: no-referrer` |
| `api/acompanhamento.php` | Porta de entrada POST (identify/verify/session/summary/logout) |
| `lib/portal.php` | Cliente da API do gerenciador, sessão de servidor e constantes |
| `server.js` | Espelho Node do endpoint para o staging (`POST /acompanhamento/api`) |
| `data/portal-sessions/` | Sessões do servidor PHP (fora do Git, bloqueado na web) |
| `.htaccess` (raiz) | Rota `/acompanhamento/api` → `api/acompanhamento.php` |

## API do site (contrato)

`POST /acompanhamento/api` — JSON, `Content-Type: application/json`, corpo até 8 KB.
Respostas são sempre JSON com `state`:

| Ação | Corpo | Resposta |
| --- | --- | --- |
| `session` | `{action:"session"}` | `need_tag` ou `summary` (pelo cookie) |
| `identify` | `{action:"identify", t:"<token>"}` | `confirm` (+ `consentVersion`), `summary` (mesmo aparelho/tag), `invalid` ou `error` |
| `verify` | `{action:"verify", t, last4, consent:true, consentVersion}` | `summary`, `invalid`, `confirm` com `error` (`invalid_phone`, `consent`, `locked`, `consent_outdated`, `phone_unavailable`) ou `error` |
| `summary` | `{action:"summary"}` | `summary` (pelo cookie), `invalid`, `need_tag` ou `error` |
| `logout` | `{action:"logout"}` | `need_tag` (apaga a sessão e o cookie) |
| `guides` | `{action:"guides", preview?:true}` | `{guias:[...]}` com os guias publicados (`revisado: true`) vindos do gerenciador; `preview` só vale em localhost no Node e lê `lib/guias.json` |
| `preview` | `{action:"preview", p:"<token assinado>"}` | `{state:"preview", summary}` ou `preview_invalid` (expirado/inválido) ou `error`; não cria sessão nem grava nada |

Erros de transporte ou da API do gerenciador viram `state: "error"` e a tela “Não
conseguimos carregar agora” com botão **Tentar de novo**. Nenhum token é gravado em log;
`error_log`/`console.error` registram só o tipo de falha.

## Segurança e privacidade

- **Acesso:** token aleatório de 144 bits (impossível de adivinhar), confirmação de telefone,
  bloqueio de 5 erros/15 min, sessão de 30 dias, logout.
- **Sessão:** cookie aleatório de 32 bytes em hex, `HttpOnly`, `Secure` (em HTTPS),
  `SameSite=Lax`, `Path=/acompanhamento/`. No PHP o id aponta para um arquivo em
  `data/portal-sessions/` com o token e a validade; no staging Node as sessões ficam em
  memória. Nenhum segredo no repositório (o repositório do site é público).
- **API do gerenciador:** `app/api/acompanhamento/route.ts`; usa a chave de serviço só no
  servidor; restrita ao perfil da clínica (`ACOMPANHAMENTO_PROFILE_ID` ou o padrão
  `c3f8fad7-…`). Se a env `ACOMPANHAMENTO_SECRET` estiver definida na Vercel, a rota exige o
  header `x-acompanhamento-key`; nesse caso defina a mesma env no servidor do site. Por
  padrão não é necessária: o token + a confirmação + o bloqueio já protegem a rota.
- **Headers:** `noindex, nofollow` (meta + `X-Robots-Tag`), `Cache-Control: no-store`,
  `Referrer-Policy: no-referrer` nos arquivos do portal e na API do site; CSP da raiz
  restringe scripts/estilos/conexões a `'self'`.
- **LGPD:** o Aviso de Privacidade está em `privacidade.html` e a versão aceita é
  `2026-12-17` (a mesma constante `CONSENT_VERSION` em `route.ts` e o valor enviado pelo
  site via `identify`). Se o texto mudar, atualize a data no aviso e a constante nos dois
  lados; o próximo acesso pede aceite novo.
- **Retenção:** o aviso ainda descreve a guarda “conforme o termo de consentimento assinado
  e obrigações legais”, porque o termo de LGPD da clínica ainda vai ser conferido/providenciado.
  Quando o prazo for definido, atualize a seção 8 do Aviso de Privacidade (e a versão).

### Rascunho de termo de consentimento (LGPD)

A clínica ainda vai localizar/revisar o termo de LGPD que usa. O aceite digital no primeiro
acesso já registra consentimento (data, hora e versão do aviso), mas se quiser um termo em
papel para a Dra. arquivar com o prontuário, este é um rascunho para revisão jurídica:

> **Termo de consentimento — Acompanhamento pós-atendimento**
>
> Eu, ______________________________________, declaro que sou paciente da Dra. Carolina Martins
> (farmacêutica esteta, CRF 125.459) e que recebi e compreendi o Aviso de Privacidade do
> acompanhamento pós-atendimento.
>
> Autorizo o tratamento dos meus dados pessoais e de saúde (primeiro nome, procedimentos,
> datas de sessões, próximas datas e orientações de cuidado) para a finalidade exclusiva de
> acompanhar o meu tratamento pelo endereço `dracarolinamartins.com.br/acompanhamento/`, acessado
> por tag NFC entregue pela clínica.
>
> Estou ciente de que:
> 1. meus dados ficam no sistema de gestão da clínica, que é a fonte das informações exibidas;
> 2. o acesso exige confirmação dos 4 últimos dígitos do meu telefone no primeiro acesso de
>    cada aparelho e fica autorizado por 30 dias, podendo ser encerrado por mim ou pela clínica;
> 3. posso solicitar a qualquer momento o acesso, a correção, a eliminação dos meus dados ou a
>    revogação deste consentimento pelo WhatsApp (16) 99213-3717;
> 4. os dados ficam guardados pelo prazo de **[PREENCHER — conforme o termo de LGPD e as
>    obrigações legais aplicáveis]**, contados do meu último atendimento.
>
> Local e data: ____________________, ____ / ____ / ______.
>
> Assinatura da paciente: ______________________________________
>
> Assinatura da responsável: Dra. Carolina Martins — CRF 125.459

*Revisar com advogado antes de usar: a cláusula de retenção (item 4) e eventual prazo legal
de guarda de prontuário precisam ser confirmados pela Dra. Carolina.*

## Configuração e deploy

### Gerenciador (`~/Documents/repos/gerenciador`)

1. Aplicar a migration `migrations/036_client_portal.sql` no SQL Editor do Supabase
   (cria as colunas `portal_*` em `clients` e o índice único de `portal_token`).
2. Publicar o gerenciador (`git push` para a Vercel ou deploy pelo CLI). Não é obrigatório
   configurar envs: o perfil padrão é o da clínica. Opcionalmente:
   - `ACOMPANHAMENTO_PROFILE_ID` — id do perfil da clínica (padrão `c3f8fad7-…`);
   - `ACOMPANHAMENTO_SECRET` — se quiser exigir segredo compartilhado (defina o mesmo no site);
   - `PORTAL_PUBLIC_URL` — base das URLs (padrão `https://dracarolinamartins.com.br`).
3. Na aba **Acompanhamento** do cliente, tocar em **Gerar tag**, copiar a URL e gravar no
   chip com o NFC Tools. **Revogar tag** desativa o acesso na hora; **Gerar nova tag**
   substitui o código (o chip antigo deixa de abrir).

### Site

- Produção (PHP/LiteSpeed): o deploy é o fluxo padrão (`staging` → `main` → `git push origin main`).
  Nada de configuração extra é necessário; a rota `/acompanhamento/api` está no `.htaccess`.
- Staging (Node): `server.js` já atende `/acompanhamento/api`. As sessões do portal no
  staging ficam em memória (reiniciar o app desloga o portal; o `/q` não é afetado).
- Envs opcionais (site): `ACOMPANHAMENTO_API_URL`, `ACOMPANHAMENTO_SECRET`.

### Publicar e conferir

1. `git push` em `staging` e depois em `main` (Hostinger publica em ~1–2 min).
2. Conferir:
   - `/acompanhamento/` → 200, com `noindex` e `no-store`; sem tag mostra “Encoste sua tag”;
   - `/acompanhamento/privacidade` → 200;
   - `/acompanhamento/api` por GET → 405;
   - `/acompanhamento/api` com `{"action":"session"}` → `{"state":"need_tag"}`;
   - tag de teste (paciente de teste) no iPhone e no Android: confirmação → resumo → sair;
   - no gerenciador, a paciente de teste passa a mostrar `portal_consent_at` e
     `portal_last_access_at`.
3. Só entregar tags depois de testar 1 chip em iPhone e 1 em Android.

## Checklist do dia a dia da Dra.

1. Abrir a paciente no gerenciador → aba **Acompanhamento** → **Gerar tag**.
2. **Copiar URL** e gravar no chip NFC (NFC Tools → Write → Add a record → URL/URI → colar
   → Write → encostar o chip). Conferir em Read.
3. Entregar o chaveiro e explicar: “é só encostar o celular que abre o seu acompanhamento;
   na primeira vez ele pede os 4 últimos dígitos do seu telefone”.
4. Perdeu o chaveiro? Gerar nova tag e entregar outro chip (o antigo para de abrir).
5. A paciente mudou de número? Atualize o telefone em Informações; o próximo acesso
   (após a sessão expirar ou em outro aparelho) usará os novos 4 dígitos.

## Pendências e próximos passos

- [x] Aplicar a migration `036_client_portal.sql` no Supabase e publicar o gerenciador.
- [x] Integrar os guias do gerenciador (`care_guides`) ao site pela ação `guides`.
- [ ] Revisar e publicar os guias no gerenciador (`/dashboard/guides`) — só o `laser` está
      publicado; PEIM, prazos e contraindicações ainda precisam da revisão da Dra.
- [ ] Localizar/revisar o termo de LGPD da clínica e fechar a cláusula de retenção do
      Aviso de Privacidade (e a versão do consentimento, se mudar).
- [ ] Testar uma tag real em iPhone e Android antes do lote.
