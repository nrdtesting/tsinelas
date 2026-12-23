/* Small toolbox: random numbers and easing. */
(function (K) {
  'use strict';
  K.clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  K.lerp = (a, b, t) => a + (b - a) * t;
  K.smooth = (a, b, x) => { const t = K.clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  K.damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  K.rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  /* Loads one more script file when it is needed (also works when the page is opened by double-click).
     On a weak signal a download can hang for a long time, so after 7 seconds it is asked for once more. Whichever arrives first counts. */
  const got = {}; K.need = (src) => (got[src] = got[src] || new Promise((ok, no) => {
    const ask = (n) => { const e = document.createElement('script'), late = setTimeout(() => { if (n < 3) ask(n + 1); }, 7000 * (n + 1)); e.src = n ? src + '?again=' + n : src; e.onload = () => { clearTimeout(late); ok(); }; e.onerror = () => { clearTimeout(late); if (n < 3) setTimeout(() => ask(n + 1), 500); else { got[src] = null; no(new Error('cannot load ' + src)); } }; document.body.append(e); };
    ask(0);
  }));
  K.Chasers = {};
})((window.Kwento = window.Kwento || {}));
