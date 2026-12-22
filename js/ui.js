/* Everything that is a normal web page part: message box, shout, buttons. */
(function (K) {
  'use strict';
  const $ = (id) => document.getElementById(id);
  K.FONT = '"Baloo 2","Nunito",ui-rounded,"SF Pro Rounded","Segoe UI Variable Display","Segoe UI",Roboto,"Noto Sans",system-ui,sans-serif';
  class UI {
    constructor() {
      this.card = $('card'); this.end = $('end'); this.shout = $('shout'); this.hit = $('bird'); this.open = false;
      $('card-close').addEventListener('click', () => { const f = this.onClose; if (f && this.open) { this.onClose = null; f(); } });
      $('again').addEventListener('click', () => { const f = this.onAgain; if (f) { this.onAgain = null; f(); } });
      this.hit.addEventListener('click', (e) => { e.stopPropagation(); if (this.onBird) this.onBird(); });
    }
    lines(box, lines) { box.textContent = ''; lines.forEach((t, i) => { const p = document.createElement('p'); p.textContent = t; p.style.setProperty('--i', i); box.append(p); }); }
    say(lines, button, onClose) { this.lines($('card-text'), lines); $('card-close').textContent = button; this.onClose = onClose; this.open = true; this.card.hidden = false; this.card.classList.remove('bye', 'in'); void this.card.offsetWidth; this.card.classList.add('in'); this.card.style.setProperty('--n', lines.length); }
    hide() { this.open = false; this.card.classList.remove('in'); this.card.classList.add('bye'); setTimeout(() => { if (!this.open) this.card.hidden = true; }, 750); }
    ending(lines, button, onAgain) { this.lines($('end-text'), lines); $('again').textContent = button; this.onAgain = onAgain; this.end.hidden = false; }
    /* The very last words, in the sky. Empty = a clear blank box that shows where they will be, but only on the maker's own computer, never online. */
    last(lines, button, onAgain) { const b = $('end-text'); if (lines.length) this.lines(b, lines); else if (location.protocol !== 'file:' && !/^(localhost|127\.)/.test(location.hostname)) b.textContent = ''; else { b.textContent = ''; const p = document.createElement('p'); p.className = 'blank'; p.textContent = 'Dito lalabas ang huling mensahe mo. Isulat sa messages.js'; b.append(p); } this.end.classList.add('soft'); $('again').textContent = button; this.onAgain = onAgain; this.end.hidden = false; }
    reset() { this.end.classList.remove('soft'); this.open = false; this.onClose = this.onAgain = null; this.card.hidden = this.end.hidden = this.shout.hidden = this.hit.hidden = true; this.bubble(null); }
    yell(text) { this.shout.hidden = !text; if (text) { this.shout.textContent = text; this.shout.classList.remove('go'); void this.shout.offsetWidth; this.shout.classList.add('go'); } }
    /* A speech bubble over somebody's head. text = null hides it. Call it every frame with the new place (pixels). */
    bubble(text, x = 0, y = 0, kind = '') {
      const b = (this.talk = this.talk || $('talk')); if (!text) { if (this.said) { this.said = null; b.hidden = true; } return; }
      if (this.said !== text) { this.said = text; b.textContent = text; b.className = 'talk ' + kind; b.hidden = false; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); this.tw = b.offsetWidth; this.th = b.offsetHeight; }
      const m = 10, X = Math.min(innerWidth - this.tw - m, Math.max(m, x - this.tw / 2)), Y = Math.max(m, y - this.th - 14); b.style.transform = `translate(${X.toFixed(1)}px,${Y.toFixed(1)}px)`; b.style.setProperty('--tip', Math.min(this.tw - 22, Math.max(22, x - X)).toFixed(1) + 'px');
    }
    placeBird(x, y, r, on) { if (this.hit.hidden === on) this.hit.hidden = !on; if (on) { this.hit.style.width = this.hit.style.height = r * 2 + 'px'; this.hit.style.transform = `translate(${(x - r).toFixed(1)}px,${(y - r).toFixed(1)}px)`; } }
  }
  K.UI = UI;
})((window.Kwento = window.Kwento || {}));
