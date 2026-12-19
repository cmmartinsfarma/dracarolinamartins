/* Acompanhamento — Dra. Carolina Martins
   Lê o token do fragmento (#t=...), troca pelo resumo mínimo na API do site e
   renderiza sessões, próximos atendimentos e cuidados. Nada de dado clínico é
   guardado aqui; o único armazenamento local é o checklist dos cuidados de hoje. */
(function () {
  'use strict';

  const API_URL = 'api';
  const WHATSAPP = '5516992133717';
  const TZ = 'America/Sao_Paulo';
  const STORAGE_PREFIX = 'qnAcomp:';
  const DEFAULT_WA_MESSAGE = 'Olá! Estou vendo meu acompanhamento no site e gostaria de falar com a clínica.';
  const PREVIEW_DRAFTS =
    /^(localhost|127\.0\.0\.1)$/.test(location.hostname) &&
    new URLSearchParams(location.search).get('preview') === 'guias';

  const $ = (id) => document.getElementById(id);
  const views = {
    loading: $('view-loading'),
    need: $('view-need'),
    invalid: $('view-invalid'),
    confirm: $('view-confirm'),
    error: $('view-error'),
    summary: $('view-summary'),
    previewInvalid: $('view-preview-invalid'),
  };

  const state = {
    token: null,
    consentVersion: '',
    summary: null,
    confirmActive: false,
    preview: false,
    previewToken: null,
  };

  const GuideStore = { list: [], alias: new Map(), loaded: false };

  /* ---------- utils ---------- */

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [key, value] of Object.entries(attrs)) {
        if (value === null || value === undefined || value === false) continue;
        if (key === 'class') node.className = value;
        else if (key === 'text') node.textContent = value;
        else if (key === 'dataset') Object.assign(node.dataset, value);
        else if (key === 'on') {
          for (const [event, handler] of Object.entries(value)) node.addEventListener(event, handler);
        } else if (key === 'style') node.style.cssText = value;
        else if (key === 'checked' || key === 'disabled' || key === 'readOnly') node[key] = Boolean(value);
        else if (value === true) node.setAttribute(key, '');
        else node.setAttribute(key, String(value));
      }
    }
    append(node, children);
    return node;
  }

  function append(node, children) {
    if (children === null || children === undefined || children === false) return;
    if (Array.isArray(children)) {
      for (const child of children) append(node, child);
      return;
    }
    if (children instanceof Node) {
      node.appendChild(children);
      return;
    }
    node.appendChild(document.createTextNode(String(children)));
  }

  function waLink(message) {
    return `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(message || DEFAULT_WA_MESSAGE)}`;
  }

  function cap(value) {
    const text = String(value || '');
    return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
  }

  function parseDate(iso) {
    if (!iso) return null;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  const fmtLongDate = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TZ,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  const fmtTime = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TZ,
    hour: '2-digit',
    minute: '2-digit',
  });
  const fmtFull = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
  const fmtDay = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, day: '2-digit' });
  const fmtMonth = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, month: 'short' });
  const fmtYear = new Intl.DateTimeFormat('pt-BR', { timeZone: TZ, year: 'numeric' });

  function formatLong(iso) {
    const date = parseDate(iso);
    if (!date) return '';
    return `${cap(fmtLongDate.format(date))} · ${fmtTime.format(date)}`;
  }

  function formatFull(iso) {
    const date = parseDate(iso);
    return date ? fmtFull.format(date) : '';
  }

  function formatUpdated(iso) {
    const date = parseDate(iso);
    if (!date) return '';
    return `${fmtFull.format(date)} às ${fmtTime.format(date)}`;
  }

  function dateParts(iso) {
    const date = parseDate(iso);
    if (!date) return { day: '--', month: '', year: '' };
    return {
      day: fmtDay.format(date),
      month: fmtMonth.format(date).replace('.', ''),
      year: fmtYear.format(date),
    };
  }

  /* ---------- guides ---------- */

  function normalize(value) {
    return String(value || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function loadGuides() {
    if (GuideStore.loaded) return;
    try {
      // A API devolve só guias revisados; rascunhos só em pré-visualização local.
      const data = await api('guides', { preview: PREVIEW_DRAFTS });
      const list = Array.isArray(data.guias) ? data.guias : [];
      GuideStore.list = list;
      GuideStore.alias = new Map();
      for (const guide of list) {
        if (!guide || !guide.slug) continue;
        const names = [guide.titulo, ...(Array.isArray(guide.aliases) ? guide.aliases : [])];
        for (const name of names) {
          if (name) GuideStore.alias.set(normalize(name), guide);
        }
      }
    } catch (_) {
      /* sem guias: a página ainda mostra sessões e histórico */
    } finally {
      GuideStore.loaded = true;
    }
  }

  function isGuidePublic(guide) {
    return Boolean(guide) && (guide.revisado === true || PREVIEW_DRAFTS);
  }

  function findGuide(name) {
    const key = normalize(name);
    if (!key) return null;
    const guide = GuideStore.alias.get(key) || null;
    return isGuidePublic(guide) ? guide : null;
  }

  function resolvePhase(guide, dateIso) {
    if (!guide || !Array.isArray(guide.fases) || !guide.fases.length) return null;
    const date = parseDate(dateIso);
    const hours = date ? Math.max(0, (Date.now() - date.getTime()) / 3600000) : 0;
    for (const phase of guide.fases) {
      const start = typeof phase.deHoras === 'number' ? phase.deHoras : 0;
      const end =
        phase.ateHoras === null || phase.ateHoras === undefined ? Infinity : Number(phase.ateHoras);
      if (hours >= start && hours < end) return phase;
    }
    return guide.fases[guide.fases.length - 1];
  }

  /* ---------- API ---------- */

  async function api(action, payload) {
    const res = await fetch(API_URL, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(Object.assign({ action }, payload || {})),
    });
    let data = null;
    try {
      data = await res.json();
    } catch (_) {
      /* resposta inválida */
    }
    if (!res.ok || !data) throw new Error('api');
    return data;
  }

  /* ---------- views ---------- */

  function showView(name) {
    for (const [key, node] of Object.entries(views)) {
      if (node) node.hidden = key !== name;
    }
    const main = $('conteudo');
    if (main) main.dataset.state = name;
  }

  // Fragments aceitos:
  //   #t=<token da tag>            → acesso normal da paciente
  //   #preview=<token assinado>    → pré-visualização gerada no gerenciador (15 min)
  function readHashRoute() {
    const raw = location.hash || '';
    if (!raw) return null;
    const preview = raw.match(/^#preview=([A-Za-z0-9_.-]+)/);
    if (preview) return { kind: 'preview', value: preview[1] };
    const tag = raw.match(/^#t=([^&]+)/);
    if (!tag) return null;
    try {
      return { kind: 'tag', value: decodeURIComponent(tag[1]) };
    } catch (_) {
      return { kind: 'tag', value: tag[1] };
    }
  }

  function stripHash() {
    if (location.hash) {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  function resetConfirmForm() {
    const form = $('confirm-form');
    if (form) form.reset();
    setConfirmError('');
  }

  function setConfirmError(message) {
    const box = $('confirm-error');
    if (!box) return;
    if (!message) {
      box.hidden = true;
      box.textContent = '';
      return;
    }
    box.hidden = false;
    box.textContent = message;
  }

  function confirmErrorMessage(code, retryAfterSeconds) {
    switch (code) {
      case 'invalid_phone':
        return 'Não encontramos esse final de telefone. Confira os 4 dígitos ou fale com a clínica.';
      case 'consent':
        return 'Para continuar, leia e marque o aceite do Aviso de Privacidade.';
      case 'locked': {
        const minutes = Math.max(1, Math.ceil((Number(retryAfterSeconds) || 900) / 60));
        return `Muitas tentativas seguidas. Aguarde cerca de ${minutes} ${minutes > 1 ? 'minutos' : 'minuto'} e tente novamente.`;
      }
      case 'consent_outdated':
        return 'O Aviso de Privacidade foi atualizado. Recarregue a página e leia novamente antes de confirmar.';
      case 'phone_unavailable':
        return 'Não conseguimos confirmar por telefone agora. Fale com a clínica para atualizar seu cadastro.';
      default:
        return 'Não foi possível confirmar agora. Tente novamente.';
    }
  }

  function handleState(res) {
    if (!res || typeof res !== 'object') {
      showView('error');
      return;
    }

    switch (res.state) {
      case 'summary':
        state.preview = false;
        state.previewToken = null;
        state.summary = res.summary;
        state.token = null;
        state.confirmActive = false;
        renderSummary(res.summary, { preview: false });
        showView('summary');
        window.scrollTo(0, 0);
        break;

      case 'preview':
        state.preview = true;
        state.summary = res.summary;
        state.token = null;
        state.confirmActive = false;
        renderSummary(res.summary, { preview: true });
        showView('summary');
        window.scrollTo(0, 0);
        break;

      case 'preview_invalid':
        state.preview = false;
        state.previewToken = null;
        state.summary = null;
        showView('previewInvalid');
        break;

      case 'confirm':
        state.preview = false;
        state.previewToken = null;
        if (typeof res.consentVersion === 'string' && res.consentVersion) {
          state.consentVersion = res.consentVersion;
        }
        state.summary = null;
        if (!state.confirmActive) {
          resetConfirmForm();
          state.confirmActive = true;
        }
        if (res.error) {
          setConfirmError(confirmErrorMessage(res.error, res.retryAfterSeconds));
          if (res.error === 'invalid_phone') {
            const input = $('last4');
            if (input) {
              input.value = '';
              input.focus();
            }
          }
        } else {
          setConfirmError('');
        }
        showView('confirm');
        break;

      case 'invalid':
        state.token = null;
        state.preview = false;
        state.previewToken = null;
        state.confirmActive = false;
        showView('invalid');
        break;

      case 'need_tag':
        state.token = null;
        state.preview = false;
        state.previewToken = null;
        state.confirmActive = false;
        showView('need');
        break;

      default:
        showView('error');
    }
  }

  /* ---------- summary rendering ---------- */

  function renderSummary(summary, options) {
    const root = $('summary-root');
    if (!root) return;
    root.replaceChildren();

    const preview = Boolean(options && options.preview);
    state.preview = preview;

    if (!summary || typeof summary !== 'object') {
      append(root, el('p', { class: 'empty', text: 'Não encontramos dados do seu acompanhamento agora.' }));
      return;
    }

    state.summary = summary;
    state.token = null;

    const firstName = cap(summary.patient && summary.patient.firstName ? summary.patient.firstName : 'Paciente');

    if (preview) {
      root.appendChild(
        el('div', { class: 'preview-bar', role: 'status' }, [
          el('strong', { text: 'Pré-visualização' }),
          ' — é assim que a paciente vê o acompanhamento ao abrir a tag. Nada foi registrado (sem aceite, sem último acesso) e o checklist não fica salvo.',
        ])
      );
    }

    root.appendChild(
      el('header', { class: 'summary__head' }, [
        el('p', { class: 'kicker', text: 'Seu acompanhamento' }),
        el('h1', { class: 'display' }, ['Olá, ', el('em', { text: firstName }), '.']),
        el('p', { class: 'lede', text: 'Aqui está o resumo do seu cuidado.' }),
        el('p', {
          class: 'summary__stamp',
          text: summary.generatedAt ? `Atualizado em ${formatUpdated(summary.generatedAt)}` : 'Resumo atualizado agora',
        }),
      ])
    );

    root.appendChild(renderNext(summary.nextAppointment));
    root.appendChild(renderPlans(summary));
    root.appendChild(renderCare(summary));
    root.appendChild(renderHistory(summary));
    root.appendChild(renderClosing());
  }

  function renderNext(item) {
    if (!item) {
      return el('section', { class: 'next next--empty', 'aria-label': 'Próximo atendimento' }, [
        el('p', { class: 'next__label', text: 'Próximo atendimento' }),
        el('h2', { class: 'next__title', text: 'Sem retorno agendado no momento.' }),
        el('p', {
          class: 'next__meta',
          text: 'Quando a clínica marcar sua próxima sessão ou retorno, ele aparece aqui.',
        }),
        el('div', { class: 'actions' }, [
          el(
            'a',
            {
              class: 'btn',
              href: waLink('Olá! Estou vendo meu acompanhamento no site e gostaria de agendar meu retorno.'),
              target: '_blank',
              rel: 'noopener',
              text: 'Agendar retorno',
            }
          ),
        ]),
      ]);
    }

    const metaParts = [];
    if (Array.isArray(item.services) && item.services.length) metaParts.push(item.services.join(', '));
    if (item.location) metaParts.push(item.location);
    if (!metaParts.length) {
      metaParts.push(item.kind === 'session' ? 'Sessão do seu tratamento' : 'Atendimento na clínica');
    }

    const calendar = googleCalendarTarget(item);

    return el('section', { class: 'next', 'aria-label': 'Próximo atendimento' }, [
      el('p', { class: 'next__label', text: 'Próximo atendimento' }),
      el('p', { class: 'next__date', text: formatLong(item.at) }),
      el('p', { class: 'next__title', text: item.title || 'Atendimento' }),
      el('p', { class: 'next__meta', text: metaParts.join(' · ') }),
      el('div', { class: 'actions' }, [
        calendar
          ? el('a', {
              class: 'btn btn--light',
              href: calendar.href,
              ...(calendar.newTab ? { target: '_blank', rel: 'noopener' } : {}),
              text: 'Abrir no Google Agenda',
            })
          : null,
        el('a', {
          class: 'btn btn--outline-light',
          href: waLink(),
          target: '_blank',
          rel: 'noopener',
          text: 'Falar no WhatsApp',
        }),
      ]),
    ]);
  }

  function renderPlanCard(plan, compact) {
    const total = Number(plan.totalSessions) || 0;
    const done = Number(plan.doneSessions) || 0;
    const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
    const count = total > 0
      ? [el('strong', { text: `${done} de ${total}` }), ' sessões realizadas']
      : [el('strong', { text: `${done}` }), done === 1 ? ' sessão realizada' : ' sessões realizadas'];

    const children = [
      el('div', { class: 'plan__head' }, [
        el('h3', { class: 'plan__title', text: plan.title || 'Tratamento' }),
        plan.status === 'active' ? el('span', { class: 'pill', text: 'Em andamento' }) : null,
      ]),
      el('p', { class: 'plan__count' }, count),
    ];

    if (!compact) {
      if (plan.lastDoneAt) {
        children.push(el('p', { class: 'plan__count', text: `Última sessão em ${formatFull(plan.lastDoneAt)}.` }));
      }
      children.push(
        el('div', {
          class: 'progress',
          role: 'progressbar',
          'aria-label': `Progresso de ${plan.title || 'tratamento'}`,
          'aria-valuemin': '0',
          'aria-valuemax': String(Math.max(total, 1)),
          'aria-valuenow': String(done),
        }, [el('span', { style: `width:${pct}%` })])
      );
      if (plan.nextSession && plan.nextSession.at) {
        const extra = Array.isArray(plan.nextSession.services) && plan.nextSession.services.length
          ? ` · ${plan.nextSession.services.join(', ')}`
          : '';
        children.push(
          el('p', { class: 'plan__next' }, [
            'Próxima sessão',
            extra,
            ': ',
            el('strong', { text: formatLong(plan.nextSession.at) }),
          ])
        );
      }
      if (Array.isArray(plan.services) && plan.services.length) {
        children.push(
          el('div', { class: 'tags' }, plan.services.map((name) => el('span', { class: 'tag', text: name })))
        );
      }
    }

    return el('article', { class: 'plan' }, children);
  }

  function renderPlans(summary) {
    const active = Array.isArray(summary.activePlans) ? summary.activePlans : [];
    const completed = Array.isArray(summary.completedPlans) ? summary.completedPlans : [];

    const section = el('section', { class: 'section', 'aria-labelledby': 'titulo-tratamentos' }, [
      el('div', { class: 'section__head' }, [
        el('h2', { class: 'section__title', id: 'titulo-tratamentos', text: 'Seus tratamentos' }),
        el('p', {
          class: 'section__hint',
          text: active.length
            ? `${active.length} em andamento`
            : '',
        }),
      ]),
    ]);

    if (active.length) {
      const grid = el('div', { class: 'plans' });
      for (const plan of active) grid.appendChild(renderPlanCard(plan, false));
      section.appendChild(grid);
    } else {
      section.appendChild(el('p', { class: 'empty', text: 'Nenhum tratamento em andamento no momento.' }));
    }

    if (completed.length) {
      const body = el('div', { class: 'guide__body' });
      for (const plan of completed) body.appendChild(renderPlanCard(plan, true));
      section.appendChild(
        el('details', { class: 'guide' }, [
          el('summary', { text: `Tratamentos concluídos (${completed.length})` }),
          body,
        ])
      );
    }

    return section;
  }

  function simpleList(items, variant) {
    return el(
      'ul',
      { class: `list list--${variant}` },
      (Array.isArray(items) ? items : []).map((text) => el('li', { text }))
    );
  }

  function buildChecklist(items, storageKey) {
    let checked = [];
    if (!state.preview) {
      try {
        const stored = JSON.parse(localStorage.getItem(storageKey) || '[]');
        if (Array.isArray(stored)) checked = stored.filter((n) => Number.isInteger(n));
      } catch (_) {
        checked = [];
      }
    }

    const list = el('ul', { class: 'checklist' });
    (Array.isArray(items) ? items : []).forEach((text, index) => {
      const id = `${storageKey}:${index}`.replace(/[^a-zA-Z0-9:_-]/g, '_');
      const input = el('input', { type: 'checkbox', id, checked: checked.includes(index) });
      input.addEventListener('change', () => {
        if (state.preview) return; // pré-visualização não guarda checklist
        const set = new Set(checked);
        if (input.checked) set.add(index);
        else set.delete(index);
        checked = Array.from(set);
        try {
          localStorage.setItem(storageKey, JSON.stringify(checked));
        } catch (_) {
          /* sem armazenamento local: o checklist só não é lembrado */
        }
      });
      list.appendChild(el('li', null, [el('label', { for: id }, [input, el('span', { text })])]));
    });
    return list;
  }

  function draftBadge(guide) {
    if (guide.revisado === true) return null;
    return el('span', { class: 'draft', text: 'Rascunho' });
  }

  function phaseBlocks(phase, checklistKey) {
    const blocks = [];
    const doItems = Array.isArray(phase.fazer) ? phase.fazer : [];
    const avoidItems = Array.isArray(phase.evitar) ? phase.evitar : [];

    if (doItems.length) {
      blocks.push(
        el('div', { class: 'care__block' }, [
          el('h4', { text: 'Faça agora' }),
          checklistKey ? buildChecklist(doItems, checklistKey) : simpleList(doItems, 'do'),
        ])
      );
    }
    if (avoidItems.length) {
      blocks.push(
        el('div', { class: 'care__block' }, [
          el('h4', { text: 'Evite agora' }),
          simpleList(avoidItems, 'avoid'),
        ])
      );
    }
    return blocks;
  }

  function alertBox(items, title) {
    if (!Array.isArray(items) || !items.length) return null;
    return el('div', { class: 'guide__warn' }, [
      el('h4', { text: title }),
      simpleList(items, 'alert'),
    ]);
  }

  function collectGuideNames(plans) {
    const names = [];
    for (const plan of Array.isArray(plans) ? plans : []) {
      if (plan.title) names.push(plan.title);
      if (Array.isArray(plan.services)) names.push(...plan.services);
    }
    return names;
  }

  function renderGuideDetails(guide) {
    const body = el('div', { class: 'guide__body' });
    if (guide.resumo) body.appendChild(el('p', { class: 'care__resumo', text: guide.resumo }));

    for (const phase of Array.isArray(guide.fases) ? guide.fases : []) {
      body.appendChild(
        el('div', { class: 'guide__phase' }, [
          el('h5', { text: phase.rotulo || 'Cuidados' }),
          el('div', { class: 'care__grid' }, phaseBlocks(phase, null)),
        ])
      );
    }

    if (Array.isArray(guide.contraindicacoes) && guide.contraindicacoes.length) {
      body.appendChild(
        el('div', { class: 'guide__warn' }, [
          el('h4', { text: 'Contraindicações e quando evitar' }),
          simpleList(guide.contraindicacoes, 'avoid'),
        ])
      );
    }

    const alerts = alertBox(guide.sinaisDeAlerta, 'Sinais de alerta');
    if (alerts) body.appendChild(alerts);

    if (guide.retorno) {
      body.appendChild(
        el('p', { class: 'guide__return' }, [el('strong', { text: 'Retorno: ' }), guide.retorno])
      );
    }

    if (guide.revisadoEm) {
      body.appendChild(
        el('p', { class: 'care__note', text: `Revisado pela Dra. Carolina Martins em ${formatFull(guide.revisadoEm)}.` })
      );
    } else if (guide.revisado !== true) {
      body.appendChild(
        el('p', { class: 'care__note', text: 'Rascunho local — aguardando revisão da Dra. Carolina antes de publicar.' })
      );
    }

    return el('details', { class: 'guide' }, [
      el('summary', null, [guide.titulo || 'Cuidados', draftBadge(guide)]),
      body,
    ]);
  }

  function renderCare(summary) {
    const active = Array.isArray(summary.activePlans) ? summary.activePlans : [];
    const history = Array.isArray(summary.history) ? summary.history : [];
    const lastSession = history.find((item) => item && item.kind === 'session') || null;

    const guideNames = collectGuideNames(active);
    const activeGuides = [];
    const seen = new Set();
    for (const name of guideNames) {
      const guide = findGuide(name);
      if (guide && !seen.has(guide.slug)) {
        seen.add(guide.slug);
        activeGuides.push(guide);
      }
    }

    const lastGuide = lastSession
      ? findGuide((lastSession.services && lastSession.services[0]) || lastSession.title)
      : null;

    const section = el('section', { class: 'section', 'aria-labelledby': 'titulo-cuidados' }, [
      el('div', { class: 'section__head' }, [
        el('h2', {
          class: 'section__title',
          id: 'titulo-cuidados',
          text: lastSession ? 'Cuidados de hoje' : 'Cuidados do seu tratamento',
        }),
        el('p', {
          class: 'section__hint',
          text: lastSession && lastSession.date ? `Último atendimento em ${formatFull(lastSession.date)}` : '',
        }),
      ]),
    ]);

    if (PREVIEW_DRAFTS) {
      section.appendChild(
        el('p', {
          class: 'alert alert--warn',
          style: 'margin-bottom:14px',
          text: 'Pré-visualização local: os guias em rascunho abaixo não aparecem no site em produção.',
        })
      );
    }

    let showedCare = false;

    if (lastSession && lastGuide) {
      showedCare = true;
      const phase = resolvePhase(lastGuide, lastSession.date);
      const dateKey = String(lastSession.date || '').slice(0, 10);
      const storageKey = `${STORAGE_PREFIX}${lastGuide.slug}:${dateKey}:${phase ? phase.id : 'fase'}`;
      const sessionLabel = [lastSession.title, ...(Array.isArray(lastSession.services) ? lastSession.services : [])]
        .filter(Boolean)
        .filter((value, index, arr) => arr.indexOf(value) === index)
        .join(' · ');

      const card = el('article', { class: 'care__card' }, [
        el('div', { class: 'care__head' }, [
          el('h3', { class: 'care__title' }, [lastGuide.titulo || 'Cuidados', draftBadge(lastGuide)]),
          phase && phase.rotulo ? el('span', { class: 'care__phase', text: phase.rotulo }) : null,
        ]),
        el('p', {
          class: 'care__meta',
          text: `Último atendimento: ${formatFull(lastSession.date)}${sessionLabel ? ` · ${sessionLabel}` : ''}`,
        }),
        lastGuide.resumo ? el('p', { class: 'care__resumo', text: lastGuide.resumo }) : null,
        phase ? el('div', { class: 'care__grid' }, phaseBlocks(phase, storageKey)) : null,
        alertBox(lastGuide.sinaisDeAlerta, 'Sinais de alerta'),
        el('p', {
          class: 'care__note',
          text: state.preview
            ? 'Pré-visualização: o checklist não é salvo. Na página da paciente, marcar fica salvo só no aparelho dela e some quando a fase muda.'
            : 'Marque o que já fez — o checklist fica salvo só neste aparelho e some quando a fase muda.',
        }),
      ]);
      section.appendChild(el('div', { class: 'care' }, [card]));
    } else if (lastSession && !lastGuide) {
      showedCare = true;
      const label = (Array.isArray(lastSession.services) && lastSession.services[0]) || lastSession.title || '';
      section.appendChild(
        el('div', { class: 'care' }, [
          el('article', { class: 'care__card' }, [
            el('h3', { class: 'care__title', text: 'Orientações do seu último atendimento' }),
            el('p', {
              class: 'care__meta',
              text: `${formatFull(lastSession.date)}${label ? ` · ${label}` : ''}`,
            }),
            el('div', {
              class: 'placeholder',
              text: 'As orientações de cuidados do seu último atendimento estão em revisão pela Dra. Carolina. Se tiver alguma dúvida sobre o pós-atendimento, fale com a clínica.',
            }),
            el('div', { class: 'actions' }, [
              el('a', {
                class: 'btn btn--ghost btn--sm',
                href: waLink(),
                target: '_blank',
                rel: 'noopener',
                text: 'Falar com a clínica',
              }),
            ]),
          ]),
        ])
      );
    }

    if (activeGuides.length) {
      const wrap = el('div', { class: 'guides' });
      for (const guide of activeGuides) wrap.appendChild(renderGuideDetails(guide));
      const title = el('p', {
        class: 'care__meta',
        style: 'margin-top:22px',
        text: 'Cuidados do seu tratamento — toque para abrir cada guia.',
      });
      section.appendChild(title);
      section.appendChild(wrap);
    } else if (!showedCare) {
      section.appendChild(
        el('div', { class: 'care' }, [
          el('article', { class: 'care__card' }, [
            el('div', {
              class: 'placeholder',
              style: 'margin-top:0',
              text: 'Os cuidados do seu tratamento serão exibidos aqui conforme a sua evolução. Se tiver alguma dúvida, fale com a clínica.',
            }),
          ]),
        ])
      );
    }

    return section;
  }

  function renderHistory(summary) {
    const items = Array.isArray(summary.history) ? summary.history : [];
    const total = Number(summary.historyTotal) || items.length;

    const hint = items.length
      ? total > items.length
        ? `Últimos ${items.length} de ${total}`
        : `${total} ${total === 1 ? 'atendimento' : 'atendimentos'}`
      : '';

    const section = el('section', { class: 'section', 'aria-labelledby': 'titulo-historico' }, [
      el('div', { class: 'section__head' }, [
        el('h2', { class: 'section__title', id: 'titulo-historico', text: 'Histórico' }),
        el('p', { class: 'section__hint', text: hint }),
      ]),
    ]);

    if (!items.length) {
      section.appendChild(el('p', { class: 'empty', text: 'Nenhum atendimento concluído ainda.' }));
      return section;
    }

    const list = el('ol', { class: 'timeline' });
    for (const item of items) {
      const parts = dateParts(item.date);
      const meta = [];
      if (Array.isArray(item.services) && item.services.length) meta.push(item.services.join(', '));
      if (item.kind === 'session' && item.sessionNumber) {
        meta.push(
          item.totalSessions
            ? `Sessão ${item.sessionNumber} de ${item.totalSessions}`
            : `Sessão ${item.sessionNumber}`
        );
      } else if (item.kind === 'appointment') {
        meta.push('Atendimento');
      }

      list.appendChild(
        el('li', { class: 'timeline__item' }, [
          el('div', { class: 'timeline__date' }, [
            `${parts.day} ${parts.month}`.trim(),
            el('span', { class: 'timeline__year', text: parts.year }),
          ]),
          el('div', null, [
            el('p', { class: 'timeline__title', text: item.title || 'Atendimento' }),
            meta.length ? el('p', { class: 'timeline__meta', text: meta.join(' · ') }) : null,
          ]),
        ])
      );
    }
    section.appendChild(list);
    return section;
  }

  function renderClosing() {
    const button = state.preview
      ? null
      : el('button', {
          class: 'logout',
          type: 'button',
          text: 'Sair deste aparelho',
          on: { click: logout },
        });
    return el('section', { class: 'closing' }, [
      el('p', {
        class: 'disclaimer',
        text: 'Este resumo é um apoio ao seu acompanhamento e não substitui a avaliação da Dra. Carolina Martins. Se algum sinal estiver diferente do esperado ou se tiver dúvidas sobre os cuidados, fale com a clínica.',
      }),
      el('div', { class: 'actions' }, [
        el('a', {
          class: 'btn',
          href: waLink(),
          target: '_blank',
          rel: 'noopener',
          text: 'Falar com a clínica',
        }),
        el('a', {
          class: 'btn btn--ghost',
          href: './privacidade',
          target: '_blank',
          rel: 'noopener',
          text: 'Aviso de Privacidade',
        }),
      ]),
      button ? el('p', null, [button]) : null,
    ]);
  }

  /* ---------- Google Agenda (link direto, tenta abrir o app no celular) ---------- */

  function gcalDate(date) {
    return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  }

  function googleCalendarQuery(item) {
    const start = parseDate(item.at);
    if (!start) return null;
    const duration = Math.max(5, Number(item.durationMinutes) || 60);
    const end = new Date(start.getTime() + duration * 60000);
    const title = `${item.title || 'Atendimento'}${Array.isArray(item.services) && item.services.length ? ` · ${item.services.join(', ')}` : ''}`;
    const params = new URLSearchParams({
      text: title,
      dates: `${gcalDate(start)}/${gcalDate(end)}`,
      details: 'Dra. Carolina Martins · Acompanhamento',
      ctz: 'America/Sao_Paulo',
    });
    if (item.location) params.set('location', item.location);
    return params.toString();
  }

  function googleCalendarTarget(item) {
    const query = googleCalendarQuery(item);
    if (!query) return null;

    const ua = navigator.userAgent || '';
    const isAndroid = /Android/i.test(ua);
    const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1);

    const web = `https://calendar.google.com/calendar/render?action=TEMPLATE&${query}`;
    const edit = `https://calendar.google.com/calendar/r/eventedit?${query}`;

    if (isAndroid) {
      // Chrome no Android: tenta abrir o Google Agenda pelo package do app;
      // se o app não estiver instalado (ou não aceitar o link), abre a versão web.
      const intent =
        `intent://calendar.google.com/calendar/r/eventedit?${query}` +
        `#Intent;scheme=https;package=com.google.android.calendar;` +
        `S.browser_fallback_url=${encodeURIComponent(edit)};end`;
      return { href: intent, newTab: false, web, edit };
    }

    if (isIOS) {
      // iOS: link universal do formulário de evento; o app assume se estiver
      // instalado e associado ao domínio, senão abre o editor no Safari.
      return { href: edit, newTab: true, web, edit };
    }

    // Desktop: não existe app; abre o formulário no navegador.
    return { href: web, newTab: true, web, edit };
  }

  /* ---------- events ---------- */

  async function logout() {
    try {
      await api('logout', {});
    } catch (_) {
      /* mesmo sem rede, limpa a tela */
    }
    state.token = null;
    state.summary = null;
    state.confirmActive = false;
    state.preview = false;
    state.previewToken = null;
    const root = $('summary-root');
    if (root) root.replaceChildren();
    showView('need');
    window.scrollTo(0, 0);
  }

  async function boot() {
    const route = readHashRoute();
    // Na tag da paciente o fragmento é apagado logo após a leitura. Na
    // pré-visualização ele fica para permitir recarregar dentro dos 15 min.
    if (route && route.kind === 'tag') stripHash();
    showView('loading');
    const guidesPromise = loadGuides();
    try {
      let res;
      if (route && route.kind === 'preview') {
        state.preview = true;
        state.previewToken = route.value;
        state.token = null;
        res = await api('preview', { p: route.value });
      } else if (route && route.kind === 'tag') {
        state.preview = false;
        state.previewToken = null;
        state.token = route.value;
        res = await api('identify', { t: route.value });
      } else {
        state.preview = false;
        state.previewToken = null;
        res = await api('session', {});
      }
      await guidesPromise;
      handleState(res);
    } catch (_) {
      await guidesPromise;
      showView('error');
    }
  }

  async function retry() {
    showView('loading');
    try {
      await loadGuides();
      let res;
      if (state.previewToken) res = await api('preview', { p: state.previewToken });
      else if (state.token) res = await api('identify', { t: state.token });
      else res = await api('session', {});
      handleState(res);
    } catch (_) {
      showView('error');
    }
  }

  // Nova tag ou pré-visualização com a página já aberta (hashchange).
  async function loadFromHash() {
    const route = readHashRoute();
    if (!route) return;
    showView('loading');
    try {
      await loadGuides();
      if (route.kind === 'preview') {
        state.preview = true;
        state.previewToken = route.value;
        state.token = null;
        state.confirmActive = false;
        const res = await api('preview', { p: route.value });
        handleState(res);
        return;
      }
      stripHash();
      state.preview = false;
      state.previewToken = null;
      state.token = route.value;
      state.confirmActive = false;
      const res = await api('identify', { t: route.value });
      handleState(res);
    } catch (_) {
      showView('error');
    }
  }

  function wireEvents() {
    for (const id of ['need-wa', 'invalid-wa', 'confirm-wa']) {
      const link = $(id);
      if (link) link.href = waLink();
    }

    const input = $('last4');
    if (input) {
      input.addEventListener('input', () => {
        input.value = input.value.replace(/\D/g, '').slice(0, 4);
      });
    }

    const form = $('confirm-form');
    if (form) {
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const last4 = ($('last4').value || '').replace(/\D/g, '');
        const consent = $('consent').checked;

        if (last4.length !== 4) {
          setConfirmError('Informe os 4 últimos dígitos do telefone.');
          $('last4').focus();
          return;
        }
        if (!consent) {
          setConfirmError('Para continuar, leia e marque o aceite do Aviso de Privacidade.');
          return;
        }
        if (!state.token) {
          showView('need');
          return;
        }

        setConfirmError('');
        const button = $('confirm-submit');
        const label = button ? button.textContent : '';
        if (button) {
          button.disabled = true;
          button.textContent = 'Confirmando…';
        }

        try {
          const res = await api('verify', {
            t: state.token,
            last4,
            consent: true,
            consentVersion: state.consentVersion || '',
          });
          handleState(res);
        } catch (_) {
          setConfirmError('Não foi possível confirmar agora. Verifique sua conexão e tente novamente.');
        } finally {
          if (button) {
            button.disabled = false;
            button.textContent = label;
          }
        }
      });
    }

    const retryButton = $('retry-button');
    if (retryButton) retryButton.addEventListener('click', retry);

    window.addEventListener('hashchange', loadFromHash);
  }

  wireEvents();
  boot();
})();
