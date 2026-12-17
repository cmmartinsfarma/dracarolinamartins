(function () {
  'use strict';

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp01 = function (x) { return x < 0 ? 0 : x > 1 ? 1 : x; };

  /* ------------------------------------------------------------ os vídeos --
     Montados a partir de videos.js, para você trocar e reordenar sem mexer
     no HTML. Edite videos.js e dê F5. */

  function mountVideos() {
    var cfg = window.VIDEOS || {};

    var tag = function (item) {
      var pos = item.pos || '50% 50%';
      var zoom = parseFloat(item.zoom) || 1;
      var style = 'object-fit:cover;object-position:' + pos + ';';
      if (zoom !== 1) {
        style += 'transform:scale(' + zoom + ');transform-origin:' + pos + ';';
      }
      var mobile = item.videoMobile ? ' data-src-mobile="' + item.videoMobile + '"' : '';
      return '<video poster="' + item.poster + '" muted loop playsinline preload="none"' +
        mobile + ' data-src="' + item.video + '" style="' + style + '"></video>';
    };

    var cards = document.querySelectorAll('.area__media[data-video]');
    Array.prototype.forEach.call(cards, function (slot, i) {
      var item = (cfg.frentes || [])[i];
      if (item) {
        slot.innerHTML = tag(item);
        if (item.ratio) slot.style.setProperty('--media-ratio', item.ratio);
        if (item.w) slot.style.width = item.w + 'px';
        if (item.h) slot.style.height = item.h + 'px';
        if (item.w) slot.style.marginInline = 'auto';
      } else {
        slot.style.display = 'none';
      }
    });

    var steps = document.querySelectorAll('.method__media[data-video]');
    Array.prototype.forEach.call(steps, function (slot, i) {
      var item = (cfg.metodo || [])[i];
      if (item) {
        slot.innerHTML = tag(item);
        if (item.ratio) slot.style.setProperty('--media-ratio', item.ratio);
        if (item.w) slot.style.width = item.w + 'px';
        if (item.h) slot.style.height = item.h + 'px';
        if (item.w) slot.style.marginInline = 'auto';
      } else {
        slot.style.display = 'none';
      }
    });
  }

  mountVideos();

  var saveData = !!(navigator.connection && navigator.connection.saveData);
  var mobileMQ = window.matchMedia('(max-width: 860px)');
  var editing = /[?&]edit/.test(location.search);
  var lazyVideos = Array.prototype.slice.call(document.querySelectorAll('video[data-src]'));

  if (editing) {
    /* Com ?edit o editor precisa do vídeo de verdade para posicionar o recorte. */
    lazyVideos.forEach(function (v) {
      v.src = (mobileMQ.matches && v.dataset.srcMobile) || v.dataset.src;
      v.loop = true;
      v.muted = true;
      v.play().catch(function () {});
    });
  } else if (reduce || saveData) {
    /* Só o poster: nenhum .mp4 é baixado. */
    lazyVideos.forEach(function (v) {
      v.removeAttribute('data-src');
      v.removeAttribute('data-src-mobile');
    });
  } else if ('IntersectionObserver' in window) {
    /* O vídeo só é montado quando chega a ~200 px da viewport. */
    var videoIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        if (entry.isIntersecting) {
          if (!v.getAttribute('src')) {
            v.src = (mobileMQ.matches && v.dataset.srcMobile) || v.dataset.src;
          }
          v.play().catch(function () {});
        } else if (v.getAttribute('src')) {
          v.pause();
        }
      });
    }, { rootMargin: '200px 0px', threshold: 0.01 });
    lazyVideos.forEach(function (v) { videoIO.observe(v); });
  } else {
    lazyVideos.forEach(function (v) {
      v.src = (mobileMQ.matches && v.dataset.srcMobile) || v.dataset.src;
      v.play().catch(function () {});
    });
  }

  /* --------------------------------------------------- botão flutuante -- */

  var waBtn = document.querySelector('.wa-float');
  var heroSection = document.getElementById('abertura');
  var contactSection = document.getElementById('contato');

  if (waBtn && heroSection && contactSection && 'IntersectionObserver' in window) {
    var heroOut = false;
    var contactIn = false;
    var updateWa = function () {
      var show = heroOut && !contactIn;
      waBtn.hidden = !show;
      waBtn.setAttribute('aria-hidden', show ? 'false' : 'true');
      waBtn.tabIndex = show ? 0 : -1;
    };
    new IntersectionObserver(function (entries) {
      heroOut = !entries[0].isIntersecting;
      updateWa();
    }, { threshold: 0.15 }).observe(heroSection);
    new IntersectionObserver(function (entries) {
      contactIn = entries[0].isIntersecting;
      updateWa();
    }, { threshold: 0.15 }).observe(contactSection);

    var track = function (event) {
      var body = JSON.stringify({
        event: event,
        path: location.pathname,
        os: /iPhone|iPad|iPod/.test(navigator.userAgent) ? 'ios'
          : /Android/.test(navigator.userAgent) ? 'android' : 'other'
      });
      try {
        if (navigator.sendBeacon && navigator.sendBeacon('/api/track', body)) return;
      } catch (_) { }
      fetch('/api/track', { method: 'POST', body: body, keepalive: true }).catch(function () { });
    };
    waBtn.addEventListener('click', function () { track('whatsapp_float_click'); });
  }

  /* ---------------------------------------------------------- o retrato --
     As três folhas são a assinatura da página. O engine publica --sc-p no
     ato; aqui ele vira três progressos defasados, um por folha. O atributo
     data-sc-verify-state publica o estado visível para o harness. */

  var portrait = document.getElementById('retrato');
  var portraitStage = portrait && portrait.querySelector('[data-sc-stage]');

  if (portrait && portraitStage) {
    if (reduce) {
      portraitStage.style.setProperty('--reveal', '1');
      portraitStage.setAttribute('data-sc-verify-hold', 'true');
    } else {
      var onScreen = true;
      var lastState = '';
      var portraitRaf = 0;
      var io = new IntersectionObserver(function (entries) {
        onScreen = entries[0].isIntersecting;
        queuePortrait();
      }, { rootMargin: '250px 0px' });
      io.observe(portrait);

      var updatePortrait = function () {
        portraitRaf = 0;
        if (!onScreen || document.hidden) return;
        var p = parseFloat(getComputedStyle(portrait).getPropertyValue('--sc-p')) || 0;
        var r1 = clamp01((p - 0.04) / 0.30);
        var r2 = clamp01((p - 0.30) / 0.32);
        var r3 = clamp01((p - 0.58) / 0.34);

        portraitStage.style.setProperty('--r1', r1.toFixed(3));
        portraitStage.style.setProperty('--r2', r2.toFixed(3));
        portraitStage.style.setProperty('--r3', r3.toFixed(3));
        portraitStage.style.setProperty('--reveal', r3.toFixed(3));

        var state = r1.toFixed(2) + '|' + r2.toFixed(2) + '|' + r3.toFixed(2);
        if (state !== lastState) {
          portraitStage.setAttribute('data-sc-verify-state', state);
          lastState = state;
        }
      };

      var queuePortrait = function () {
        if (!portraitRaf) portraitRaf = requestAnimationFrame(updatePortrait);
      };

      window.addEventListener('scroll', queuePortrait, { passive: true });
      window.addEventListener('resize', queuePortrait);
      updatePortrait();
    }
  }

  /* ---------------------------------------------------------- o cuidado --
     A linha do tempo se desenha conforme o capítulo atravessa a viewport.
     É apoio, não o pico: não compete com o retrato. */

  var method = document.getElementById('cuidado');
  var lineRaf = 0;

  function updateLine() {
    lineRaf = 0;
    if (!method) return;
    if (reduce) {
      method.style.setProperty('--line', '1');
      return;
    }
    var rect = method.getBoundingClientRect();
    var vh = window.innerHeight || 1;
    var p = clamp01((vh * 0.86 - rect.top) / Math.max(rect.height, 1));
    method.style.setProperty('--line', p.toFixed(3));
  }

  function queueLine() {
    if (!lineRaf) lineRaf = requestAnimationFrame(updateLine);
  }

  window.addEventListener('scroll', queueLine, { passive: true });
  window.addEventListener('resize', queueLine);
  updateLine();

  var onScroll = function () {
    document.body.classList.toggle('is-scrolled', window.scrollY > 80);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();

  /* ------------------------------------------------------------- o folio --
     O capítulo ativo é o que está na faixa central da tela. O folio é a
     navegação, não uma barra de marketing. */

  var links = Array.prototype.slice.call(document.querySelectorAll('.folio a'));
  var sections = links.map(function (a) {
    return document.querySelector(a.getAttribute('href'));
  }).filter(Boolean);

  function setActive(id) {
    links.forEach(function (a) {
      var active = a.getAttribute('href') === '#' + id;
      a.classList.toggle('is-active', active);
      if (active) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    document.body.classList.toggle('has-pan', id === 'frentes');
  }

  if ('IntersectionObserver' in window && sections.length) {
    var folioIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) setActive(entry.target.id);
      });
    }, { rootMargin: '-45% 0px -50% 0px', threshold: 0 });
    sections.forEach(function (section) { folioIO.observe(section); });
  }

  setActive('abertura');

  /* ------------------------------------------------------- seções escuras --
     Enquanto o hero ou o fecho (escuros) estão na tela, o folio e a barra de
     progresso precisam de cor clara. */

  var darkSections = [document.getElementById('abertura'), document.getElementById('contato')].filter(Boolean);
  if ('IntersectionObserver' in window && darkSections.length) {
    var darkSet = [];
    var darkIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var i = darkSet.indexOf(entry.target);
        if (entry.isIntersecting && i < 0) darkSet.push(entry.target);
        if (!entry.isIntersecting && i >= 0) darkSet.splice(i, 1);
      });
      document.body.classList.toggle('dark-section', darkSet.length > 0);
    }, { threshold: 0.15 });
    darkSections.forEach(function (section) { darkIO.observe(section); });
  }
})();
