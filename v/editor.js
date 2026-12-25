/* Editor visual do envelope — carregado só em /v/?edit=1 autorizado */
(() => {
  if (!window.__vEditMode) return;

  const reveal = document.getElementById("reveal");
  const envelope = document.getElementById("revealOpen");
  if (!reveal || !envelope) return;

  document.documentElement.classList.add("v-edit");

  const DEFAULTS = {
    mode: "closed",
    envMaxW: 430,
    envRatio: 1.7,
    envX: 0,
    envY: 0,
    flapH: 66,
    flapScale: 0.8,
    flapTipX: 50,
    flapTipY: 98,
    flapCurve: 4.5,
    sealSize: 60,
    sealX: 50,
    sealY: 50,
    letterW: 84,
    letterH: 84,
    letterBottom: 8,
    letterDx: 0,
    letterDy: 0,
    letterRot: -1.5,
    pocketSide: 45.8,
    pocketDip: 65.8,
    markBottom: 8
  };

  let state = { ...DEFAULTS };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const round = (value, digits = 1) => Number(value.toFixed(digits));

  const groups = [
    {
      title: "Envelope",
      controls: [
        { key: "envMaxW", label: "Largura", min: 280, max: 560, step: 1, unit: "px" },
        { key: "envRatio", label: "Proporção", min: 1.3, max: 2.2, step: 0.01, unit: "", digits: 2 },
        { key: "envX", label: "Desloc. X", min: -80, max: 80, step: 1, unit: "px" },
        { key: "envY", label: "Desloc. Y", min: -80, max: 80, step: 1, unit: "px" }
      ]
    },
    {
      title: "Aba superior",
      controls: [
        { key: "flapH", label: "Altura fechada", min: 30, max: 90, step: 1, unit: "%" },
        { key: "flapScale", label: "Escala aberta", min: 0.3, max: 1.15, step: 0.01, unit: "x", digits: 2, mode: "open" },
        { key: "flapTipX", label: "Ponta X", min: 25, max: 75, step: 0.5, unit: "%" },
        { key: "flapTipY", label: "Ponta Y", min: 55, max: 100, step: 0.5, unit: "%" },
        { key: "flapCurve", label: "Curvatura", min: 0, max: 10, step: 0.1, unit: "%", digits: 1 }
      ]
    },
    {
      title: "Selo",
      controls: [
        { key: "sealSize", label: "Tamanho", min: 32, max: 96, step: 1, unit: "px", mode: "closed" },
        { key: "sealX", label: "Posição X", min: 5, max: 95, step: 0.5, unit: "%", mode: "closed" },
        { key: "sealY", label: "Posição Y", min: 5, max: 95, step: 0.5, unit: "%", mode: "closed" }
      ]
    },
    {
      title: "Carta-convite",
      controls: [
        { key: "letterW", label: "Largura", min: 55, max: 96, step: 0.5, unit: "%", mode: "open" },
        { key: "letterH", label: "Altura", min: 55, max: 104, step: 0.5, unit: "%", mode: "open" },
        { key: "letterBottom", label: "Base", min: -5, max: 30, step: 0.5, unit: "%", mode: "open" },
        { key: "letterDx", label: "Desloc. X", min: -80, max: 80, step: 1, unit: "px", mode: "open" },
        { key: "letterDy", label: "Desloc. Y", min: -80, max: 80, step: 1, unit: "px", mode: "open" },
        { key: "letterRot", label: "Rotação", min: -12, max: 12, step: 0.5, unit: "°", mode: "open" }
      ]
    },
    {
      title: "Bolso frontal",
      controls: [
        { key: "pocketSide", label: "Laterais Y", min: 28, max: 62, step: 0.5, unit: "%" },
        { key: "pocketDip", label: "Centro Y", min: 35, max: 88, step: 0.5, unit: "%" }
      ]
    },
    {
      title: "Marca",
      controls: [
        { key: "markBottom", label: "Distância do rodapé", min: 2, max: 28, step: 0.5, unit: "%" }
      ]
    }
  ];

  const rows = [];
  const inputs = new Map();
  const outputs = new Map();

  const pocketBackground = (side, dip) => {
    const h = 240;
    const ySide = (side / 100) * h;
    const yDip = (dip / 100) * h;
    const ySide2 = ySide + 12;
    const yDip2 = yDip + 13;
    const svg =
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 240' preserveAspectRatio='none'>` +
      `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'>` +
      `<stop offset='0' stop-color='#F6ECDD'/><stop offset='1' stop-color='#E4D3BA'/>` +
      `</linearGradient></defs>` +
      `<path d='M0 ${ySide.toFixed(1)} L200 ${yDip.toFixed(1)} L400 ${ySide.toFixed(1)} L400 240 L0 240 Z' fill='url(#g)'/>` +
      `<path d='M0 ${ySide.toFixed(1)} L200 ${yDip.toFixed(1)} L400 ${ySide.toFixed(1)} L400 ${ySide2.toFixed(1)} L200 ${yDip2.toFixed(1)} L0 ${ySide2.toFixed(1)} Z' fill='#5C3F22' opacity='.10'/>` +
      `<path d='M0 ${ySide.toFixed(1)} L200 ${yDip.toFixed(1)} L400 ${ySide.toFixed(1)}' fill='none' stroke='#B0946A' stroke-opacity='.62' stroke-width='1.6'/>` +
      `</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  };

  const flapBackground = () => {
    const width = 400;
    const height = 140;
    const cx = (width * state.flapTipX) / 100;
    const tipY = (height * state.flapTipY) / 100;
    const half = (width * state.flapCurve) / 100;
    const shoulderY = Math.max(0, tipY - half * 0.85);
    const left = cx - half;
    const right = cx + half;
    const fillPath = `M0 0 H400 L${right.toFixed(1)} ${shoulderY.toFixed(1)} Q${cx.toFixed(1)} ${tipY.toFixed(1)} ${left.toFixed(1)} ${shoulderY.toFixed(1)} Z`;
    const strokePath = `M0 0 L${left.toFixed(1)} ${shoulderY.toFixed(1)} Q${cx.toFixed(1)} ${tipY.toFixed(1)} ${right.toFixed(1)} ${shoulderY.toFixed(1)} L400 0`;
    const svg =
      `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 400 140' preserveAspectRatio='none'>` +
      `<defs><linearGradient id='g' x1='0' y1='0' x2='0' y2='1'>` +
      `<stop offset='0' stop-color='#FAF2E4'/><stop offset='1' stop-color='#EADBC5'/>` +
      `</linearGradient></defs>` +
      `<path d='${fillPath}' fill='url(#g)'/>` +
      `<path d='${strokePath}' fill='none' stroke='#B0946A' stroke-opacity='.55' stroke-width='1.6'/>` +
      `</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  };

  const applyVars = () => {
    reveal.style.setProperty("--env-max-w", `${state.envMaxW}px`);
    reveal.style.setProperty("--env-ratio", String(state.envRatio));
    reveal.style.setProperty("--env-x", `${state.envX}px`);
    reveal.style.setProperty("--env-y", `${state.envY}px`);
    reveal.style.setProperty("--flap-h", `${state.flapH}%`);
    reveal.style.setProperty("--flap-open-scale", String(-state.flapScale));
    reveal.style.setProperty("--flap-tip-x", `${state.flapTipX}%`);
    reveal.style.setProperty("--flap-tip-y", `${state.flapTipY}%`);
    reveal.style.setProperty("--flap-curve", `${state.flapCurve}%`);
    reveal.style.setProperty("--flap-bg", flapBackground());
    reveal.style.setProperty("--seal-size", `${state.sealSize}px`);
    reveal.style.setProperty("--seal-x", `${state.sealX}%`);
    reveal.style.setProperty("--seal-y", `${state.sealY}%`);
    reveal.style.setProperty("--letter-w", `${state.letterW}%`);
    reveal.style.setProperty("--letter-h", `${state.letterH}%`);
    reveal.style.setProperty("--letter-bottom", `${state.letterBottom}%`);
    reveal.style.setProperty("--letter-dx", `${state.letterDx}px`);
    reveal.style.setProperty("--letter-dy", `${state.letterDy}px`);
    reveal.style.setProperty("--letter-rot", `${state.letterRot}deg`);
    reveal.style.setProperty("--mark-bottom", `${state.markBottom}%`);
    reveal.style.setProperty("--pocket-side", `${state.pocketSide}%`);
    reveal.style.setProperty("--pocket-dip", `${state.pocketDip}%`);
    reveal.style.setProperty("--pocket-bg", pocketBackground(state.pocketSide, state.pocketDip));
    reveal.classList.toggle("is-open", state.mode === "open");
    syncControls();
  };

  const formatValue = (control, value) => {
    const digits = control.digits != null ? control.digits : (Number.isInteger(control.step) ? 0 : 1);
    return `${Number(value).toFixed(digits)}${control.unit}`;
  };

  const syncControls = () => {
    for (const control of rows) {
      const input = inputs.get(control.key);
      const output = outputs.get(control.key);
      if (input) input.value = String(state[control.key]);
      if (output) output.textContent = formatValue(control, state[control.key]);
    }
    document.querySelectorAll("[data-venv-mode]").forEach((button) => {
      const active = button.dataset.venvMode === state.mode;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
    });
  };

  const buildCss = () => {
    const lines = [
      ".reveal {",
      `  --env-max-w: ${state.envMaxW}px;`,
      `  --env-ratio: ${state.envRatio};`,
      `  --env-x: ${state.envX}px;`,
      `  --env-y: ${state.envY}px;`,
      `  --flap-h: ${state.flapH}%;`,
      `  --flap-open-scale: ${-state.flapScale};`,
      `  --flap-tip-x: ${state.flapTipX}%;`,
      `  --flap-tip-y: ${state.flapTipY}%;`,
      `  --flap-curve: ${state.flapCurve}%;`,
      `  --flap-bg: ${flapBackground()};`,
      `  --seal-size: ${state.sealSize}px;`,
      `  --seal-x: ${state.sealX}%;`,
      `  --seal-y: ${state.sealY}%;`,
      `  --letter-w: ${state.letterW}%;`,
      `  --letter-h: ${state.letterH}%;`,
      `  --letter-bottom: ${state.letterBottom}%;`,
      `  --letter-dx: ${state.letterDx}px;`,
      `  --letter-dy: ${state.letterDy}px;`,
      `  --letter-rot: ${state.letterRot}deg;`,
      `  --mark-bottom: ${state.markBottom}%;`,
      `  --pocket-side: ${state.pocketSide}%;`,
      `  --pocket-dip: ${state.pocketDip}%;`,
      `  --pocket-bg: ${pocketBackground(state.pocketSide, state.pocketDip)};`,
      "}"
    ];
    return lines.join("\n");
  };

  const setStatus = (message) => {
    const status = document.querySelector(".venv-status");
    if (!status) return;
    status.textContent = message;
    window.clearTimeout(setStatus.timer);
    setStatus.timer = window.setTimeout(() => {
      status.textContent = "";
    }, 2600);
  };

  const copyCss = async () => {
    const css = buildCss();
    try {
      await navigator.clipboard.writeText(css);
      setStatus("CSS copiado para a área de transferência.");
    } catch (_) {
      const area = document.createElement("textarea");
      area.value = css;
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
        setStatus("CSS copiado para a área de transferência.");
      } catch (_) {
        setStatus("Não foi possível copiar. Selecione o texto manualmente.");
      }
      area.remove();
    }
  };

  const buildPanel = () => {
    const panel = document.createElement("aside");
    panel.className = "venv-panel";
    panel.setAttribute("aria-label", "Editor do envelope");

    const head = document.createElement("div");
    head.className = "venv-head";
    head.innerHTML = `<p class="venv-title">Editor do envelope</p><button class="venv-close" type="button">Ver página</button>`;
    head.querySelector(".venv-close").addEventListener("click", () => {
      window.location.href = "/v/";
    });

    const tools = document.createElement("div");
    tools.className = "venv-tools";
    tools.innerHTML = `
      <button class="venv-btn is-active" type="button" data-venv-mode="closed" aria-pressed="true">Fechado</button>
      <button class="venv-btn" type="button" data-venv-mode="open" aria-pressed="false">Aberto</button>
      <button class="venv-btn" type="button" data-venv-copy>Copiar CSS</button>
      <button class="venv-btn" type="button" data-venv-reset>Restaurar</button>
    `;
    tools.querySelectorAll("[data-venv-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        state.mode = button.dataset.venvMode;
        applyVars();
      });
    });
    tools.querySelector("[data-venv-copy]").addEventListener("click", copyCss);
    tools.querySelector("[data-venv-reset]").addEventListener("click", () => {
      state = { ...DEFAULTS };
      applyVars();
      setStatus("Valores restaurados.");
    });

    const status = document.createElement("div");
    status.className = "venv-status";
    status.setAttribute("role", "status");

    const scroll = document.createElement("div");
    scroll.className = "venv-scroll";

    groups.forEach((group) => {
      const section = document.createElement("section");
      section.className = "venv-group";
      const title = document.createElement("h3");
      title.textContent = group.title;
      section.appendChild(title);

      group.controls.forEach((control) => {
        const row = document.createElement("div");
        row.className = "venv-row";
        const label = document.createElement("label");
        label.textContent = control.label;
        const input = document.createElement("input");
        input.type = "range";
        input.min = String(control.min);
        input.max = String(control.max);
        input.step = String(control.step);
        input.value = String(state[control.key]);
        input.setAttribute("aria-label", `${group.title}: ${control.label}`);
        const output = document.createElement("output");
        output.textContent = formatValue(control, state[control.key]);

        input.addEventListener("input", () => {
          if (control.mode && state.mode !== control.mode) {
            state.mode = control.mode;
          }
          state[control.key] = round(Number(input.value), control.digits != null ? control.digits : 2);
          applyVars();
        });

        row.append(label, input, output);
        section.appendChild(row);
        rows.push(control);
        inputs.set(control.key, input);
        outputs.set(control.key, output);
      });

      scroll.appendChild(section);
    });

    const tip = document.createElement("p");
    tip.className = "venv-tip";
    tip.textContent = "Arraste o envelope, o selo, a aba ou a carta direto na prévia. Controles do selo mostram o envelope fechado; os da carta mostram aberto. Clique em Copiar CSS quando terminar.";
    scroll.appendChild(tip);

    panel.append(head, tools, status, scroll);
    document.body.appendChild(panel);
  };

  const bindDrag = (element, handler) => {
    if (!element) return;
    element.addEventListener("pointerdown", (event) => {
      if (event.button !== undefined && event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const rect = envelope.getBoundingClientRect();
      const start = { x: event.clientX, y: event.clientY, snapshot: { ...state } };
      element.classList.add("is-dragging");
      try {
        element.setPointerCapture(event.pointerId);
      } catch (_) { }

      const onMove = (moveEvent) => {
        const dx = moveEvent.clientX - start.x;
        const dy = moveEvent.clientY - start.y;
        Object.assign(state, handler(start.snapshot, dx, dy, rect));
        applyVars();
      };
      const stop = () => {
        element.classList.remove("is-dragging");
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", stop);
        window.removeEventListener("pointercancel", stop);
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", stop);
      window.addEventListener("pointercancel", stop);
    });
  };

  buildPanel();

  bindDrag(envelope, (start, dx, dy) => ({
    envX: round(clamp(start.envX + dx, -120, 120), 0),
    envY: round(clamp(start.envY + dy, -120, 120), 0)
  }));

  bindDrag(document.querySelector(".reveal__seal"), (start, dx, dy, rect) => ({
    sealX: round(clamp(start.sealX + (dx / rect.width) * 100, 5, 95), 1),
    sealY: round(clamp(start.sealY + (dy / rect.height) * 100, 5, 95), 1)
  }));

  bindDrag(document.querySelector(".reveal__letter"), (start, dx, dy) => ({
    letterDx: round(clamp(start.letterDx + dx, -90, 90), 0),
    letterDy: round(clamp(start.letterDy + dy, -90, 90), 0)
  }));

  bindDrag(document.querySelector(".reveal__flap"), (start, dx, dy, rect) => ({
    flapH: round(clamp(start.flapH + (dy / rect.height) * 100, 30, 90), 1)
  }));

  applyVars();
})();
