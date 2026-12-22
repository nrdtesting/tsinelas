/* Small toolbox: random numbers and easing. */
(function (K) {
  'use strict';
  K.clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  K.lerp = (a, b, t) => a + (b - a) * t;
  K.smooth = (a, b, x) => { const t = K.clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  K.damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
  K.rng = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  /* Loads one more script file when it is needed (also works when the page is opened by double-click). */
  const got = {}; K.need = (src) => (got[src] = got[src] || new Promise((ok, no) => { const e = document.createElement('script'); e.src = src; e.onload = () => ok(); e.onerror = () => { got[src] = null; no(new Error('cannot load ' + src)); }; document.body.append(e); }));
  K.Chasers = {};
})((window.Kwento = window.Kwento || {}));
