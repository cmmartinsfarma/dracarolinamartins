// Snow Fall — implementação leve em Canvas 2D (~3 KB), substitui o bundle React
// de 143 KB. Mantém a mesma interface pública:
//   window.OriginkitSnowfall.mount(host)  /  window.OriginkitSnowfall.unmount()
// Flocos dourados de 6 pontas (três eixos a 60°), com rotação e balanço.
var OriginkitSnowfall = (function () {
  'use strict';

  var raf = 0;
  var host = null;
  var canvas = null;
  var ctx = null;
  var flakes = [];
  var resizeObs = null;
  var W = 0;
  var H = 0;
  var dpr = 1;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function makeFlake() {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      r: rand(2, 4.5),
      vy: rand(0.8, 2.7),
      phase: Math.random() * Math.PI * 2,
      sway: rand(0.2, 0.9),
      alpha: rand(0.2, 0.6),
      rotation: Math.random() * Math.PI,
      spin: rand(-0.006, 0.006)
    };
  }

  function resize() {
    W = host.clientWidth || window.innerWidth;
    H = host.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(W * dpr);
    canvas.height = Math.floor(H * dpr);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function draw(color) {
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      ctx.globalAlpha = f.alpha;
      ctx.lineWidth = Math.max(0.5, Math.min(1.4, f.r * 0.28));
      ctx.beginPath();
      for (var arm = 0; arm < 3; arm++) {
        var a = f.rotation + (Math.PI / 3) * arm;
        var dx = Math.cos(a) * f.r;
        var dy = Math.sin(a) * f.r;
        ctx.moveTo(f.x - dx, f.y - dy);
        ctx.lineTo(f.x + dx, f.y + dy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function step(now) {
    var wind = -1;
    for (var i = 0; i < flakes.length; i++) {
      var f = flakes[i];
      f.rotation += f.spin;
      f.y += f.vy;
      f.x += wind + Math.sin(now * 0.0012 + f.phase) * f.sway;
      if (f.y - f.r > H) { f.y = -f.r; f.x = Math.random() * W; }
      if (f.x < -f.r) f.x = W + f.r;
      else if (f.x > W + f.r) f.x = -f.r;
    }
  }

  function frame(now) {
    if (!host) return;
    step(now);
    draw(host.dataset.color || '#ffffff');
    raf = requestAnimationFrame(frame);
  }

  function mount(el) {
    if (!el || host) return;
    host = el;

    var count = window.matchMedia('(max-width: 720px)').matches ? 180 : 360;
    canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:absolute;inset:0;display:block;';
    canvas.setAttribute('aria-hidden', 'true');
    host.appendChild(canvas);
    ctx = canvas.getContext('2d');
    if (!ctx) {
      host.removeChild(canvas);
      canvas = null;
      host = null;
      return;
    }

    resize();
    flakes = [];
    for (var i = 0; i < count; i++) flakes.push(makeFlake());

    if ('ResizeObserver' in window) {
      resizeObs = new ResizeObserver(function () { resize(); });
      resizeObs.observe(host);
    } else {
      window.addEventListener('resize', resize);
    }

    raf = requestAnimationFrame(frame);
  }

  function unmount() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
    else { window.removeEventListener('resize', resize); }
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
    ctx = null;
    flakes = [];
    host = null;
  }

  return { mount: mount, unmount: unmount };
})();
