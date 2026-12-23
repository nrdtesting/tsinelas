/* Soft nature sounds. The birds are real recordings, played at random moments; wind, water and crickets are made here from noise and tones.
   Phones only allow sound after the first tap, so it starts then. The small button in the corner turns it off and on. */
(function (K) {
  'use strict';
  const LOUD = 1; // the volume of everything. 0 = silent, 0.5 = softer, 2 = louder
  /* how much of each sound belongs to each mood. every = seconds between two bird songs */
  const MIX = {
    taglagas: { birds: 0.85, every: [1.5, 5], wind: 0.55, tone: 520, water: 0.5, night: 0 },
    taginit: { birds: 1, every: [0.8, 3.6], wind: 0.25, tone: 600, water: 0.7, night: 0 },
    taglamig: { birds: 0.35, every: [7, 14], wind: 0.6, tone: 760, water: 0, night: 0 },
    buwan: { birds: 0, every: [9, 9], wind: 0.25, tone: 420, water: 0.55, night: 0.8 },
    eklipse: { birds: 0, every: [9, 9], wind: 0.75, tone: 360, water: 0.4, night: 0.35 }, // real birds go quiet in an eclipse too
    sunset: { birds: 0.4, every: [4, 9], wind: 0.25, tone: 420, water: 0.75, night: 0.45 },
  };
  const rand = (a, b) => a + Math.random() * (b - a);
  const button = document.getElementById('sound'); let ctx = null, bed = null, songs = null, on = true, last = -1, nextBird = 0, nextChirp = 0, nextLap = 0;
  try { on = localStorage.getItem('tsinelas-tunog') !== 'off'; } catch (e) { /* private window */ }
  const show = () => { const live = on && ctx && ctx.state === 'running'; button.classList.toggle('off', !live); button.classList.toggle('wait', on && !live); button.setAttribute('aria-pressed', String(!!live)); };

  /* ---- what the sounds are made of ---- */
  const noise = (sec, soft) => { const n = Math.round(sec * ctx.sampleRate), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < n; i++) { const w = Math.random() * 2 - 1; l = soft ? l * 0.97 + w * 0.03 : w; d[i] = soft ? l * 6 : w; } const f = Math.round(0.4 * ctx.sampleRate); for (let i = 0; i < f; i++) { const k = i / f; d[i] = d[i] * Math.sqrt(k) + d[n - f + i] * Math.sqrt(1 - k); } return { b, end: (n - f) / ctx.sampleRate }; };
  const loop = (s, ...chain) => { const o = ctx.createBufferSource(); o.buffer = s.b; o.loop = true; o.loopEnd = s.end; let p = o; for (const c of chain) { p.connect(c); p = c; } p.connect(bed.all); o.start(0, Math.random() * s.end); };
  const filter = (type, f, q = 0.7) => { const o = ctx.createBiquadFilter(); o.type = type; o.frequency.value = f; o.Q.value = q; return o; };
  const gain = (v) => { const o = ctx.createGain(); o.gain.value = v; return o; };
  const slow = (param, hz, deep) => { const o = ctx.createOscillator(), g = gain(deep); o.frequency.value = hz; o.connect(g).connect(param); o.start(rand(0, 0.5)); };
  /* one cricket: four quick pulses of a high tone */
  const cricket = (f) => { const r = ctx.sampleRate, n = Math.round(0.17 * r), b = ctx.createBuffer(1, n, r), d = b.getChannelData(0); for (let i = 0; i < n; i++) { const t = i / r, p = (t % 0.042) / 0.026; d[i] = p < 1 ? Math.sin(2 * Math.PI * f * t) * Math.sin(Math.PI * p) ** 2 * (0.55 + 0.45 * Math.min(1, t / 0.06)) : 0; } return b; };
  /* the open air: a short, soft echo */
  const air = () => { const r = ctx.sampleRate, n = Math.round(1.5 * r), b = ctx.createBuffer(2, n, r); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { const t = i / n; l += (Math.random() * 2 - 1 - l) * (0.7 - 0.5 * t); d[i] = i < 0.012 * r ? 0 : l * (1 - t) ** 3.2; } } const o = ctx.createConvolver(); o.buffer = b; return o; };

  const build = () => {
    bed = { all: gain(1), out: gain(0), near: gain(1), echo: gain(0.55), wind: gain(0), water: gain(0), night: gain(0), birds: gain(0) }; const a = air(); bed.all.connect(bed.out).connect(ctx.destination); bed.echo.connect(a).connect(bed.all);
    const soft = noise(7, true), hiss = noise(5, false); bed.tone = filter('bandpass', 500, 0.6); const gust = gain(0.75); slow(gust.gain, 0.09, 0.3); slow(gust.gain, 0.23, 0.15); slow(bed.tone.frequency, 0.13, 130); loop(soft, bed.tone, gust, gain(0.10), bed.wind); // wind
    const leaf = gain(0.5); slow(leaf.gain, 0.17, 0.4); loop(hiss, filter('bandpass', 3600, 0.5), leaf, gain(0.0032), bed.wind); // dry leaves and reeds
    const lap = gain(0.7); slow(lap.gain, 0.31, 0.3); loop(soft, filter('bandpass', 850, 0.8), lap, gain(0.04), bed.water); bed.soft = soft; // the lake
    for (const k of ['wind', 'water', 'night', 'birds']) bed[k].connect(bed.all); bed.crickets = [4250, 4480, 4790].map(cricket);
    K.need('js/data/birds.js').then(() => { const s = atob(DATA.birds.mp3), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); return new Promise((ok, no) => ctx.decodeAudioData(u.buffer, ok, no)); }).then((b) => { songs = b; nextBird = ctx.currentTime + 0.3; }).catch((e) => console.warn('no birds', e));
  };
  /* plays a piece of sound from a random side, near or far */
  const play = (buffer, group, o) => {
    const s = ctx.createBufferSource(), g = gain(o.vol), f = filter('lowpass', o.far ? 11000 - 7000 * o.far : 15000, 0.3); s.buffer = buffer; s.playbackRate.value = o.rate || 1; s.connect(f).connect(g); let end = g; if (ctx.createStereoPanner) { end = ctx.createStereoPanner(); end.pan.value = o.side || 0; g.connect(end); }
    end.connect(group); if (o.echo) { const e = gain(o.echo * o.vol0); end.connect(e); e.connect(bed.echo); } if (o.len) s.start(o.at, o.from || 0, o.len); else s.start(o.at);
  };
  const bird = (t, m) => { let i; do i = Math.floor(Math.random() * DATA.birds.at.length); while (i === last); last = i; const [from, len] = DATA.birds.at[i], far = Math.random(); play(songs, bed.birds, { at: t, from: from - 0.04, len: len + 0.12, vol: 0.8 - 0.46 * far, vol0: m.birds, far, side: rand(-0.8, 0.8), rate: rand(0.95, 1.05), echo: 0.35 + 0.65 * far }); };
  /* one little wave against the wood */
  const lap = (t) => { const s = ctx.createBufferSource(), f = filter('bandpass', rand(450, 1100), 1.4), g = gain(0), v = rand(0.02, 0.06), d = rand(0.35, 0.8); s.buffer = bed.soft.b; s.playbackRate.value = rand(1.2, 2); s.connect(f).connect(g).connect(bed.water); f.frequency.setTargetAtTime(380, t + 0.1, 0.25); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.3); g.gain.linearRampToValueAtTime(0, t + d); s.start(t, rand(0, 4), d * 2 + 0.2); };
  /* the birds of the old pixel game */
  const beep = (t) => { const n = 2 + Math.floor(Math.random() * 3), o = ctx.createOscillator(), g = gain(0); o.type = 'square'; o.connect(g).connect(bed.all); for (let i = 0; i < n; i++) { const a = t + i * 0.11, f = [1319, 1568, 1760, 2093][Math.floor(Math.random() * 4)]; o.frequency.setValueAtTime(f, a); o.frequency.setValueAtTime(f * 1.335, a + 0.035); g.gain.setValueAtTime(0.018, a); g.gain.setValueAtTime(0, a + 0.07); } o.start(t); o.stop(t + n * 0.11 + 0.1); };

  /* looks four times a second at what is happening and sets the volumes */
  const step = () => {
    const a = K.app; if (!ctx || !bed || ctx.state !== 'running' || !a || !a.scene) return; const S = a.scene, t = ctx.currentTime, m = MIX[a.world.mood && a.world.mood.name] || MIX.taglagas, game = !!(S.round && S.round.scene === 'pixel' && S.state === 'special' && S.s > 2), to = (p, v, k = 0.7) => p.setTargetAtTime(v, t, k);
    to(bed.out.gain, on ? (a.paper ? 0 : LOUD) : 0, a.paper || !on ? 0.05 : 0.6); // no budget, no sound
    to(bed.wind.gain, m.wind); to(bed.water.gain, m.water); to(bed.night.gain, m.night); to(bed.birds.gain, game ? 0 : m.birds, 0.4); to(bed.tone.frequency, m.tone);
    if (songs && t > nextBird) { if (game) { beep(t + 0.05); nextBird = t + rand(1.2, 3); } else { if (m.birds) bird(t + 0.05, m); nextBird = t + rand(...m.every); } }
    if (m.night && t > nextChirp) { const n = 3 + Math.floor(Math.random() * 6), c = Math.floor(Math.random() * 3), side = rand(-0.8, 0.8), v = rand(0.03, 0.08); for (let i = 0; i < n; i++) play(bed.crickets[c], bed.night, { at: t + 0.05 + i * 0.34 + rand(0, 0.02), vol: v, side }); nextChirp = t + rand(0.5, 2.2); }
    if (m.water && t > nextLap) { lap(t + 0.05); nextLap = t + rand(0.9, 2.6); }
  };

  const wake = () => { // needs a real tap
    if (!on) return; const C = window.AudioContext || window.webkitAudioContext; if (!C) return; if (!ctx) { try { ctx = new C({ latencyHint: 'playback' }); } catch (e) { return; } ctx.onstatechange = show; build(); setInterval(step, 250); }
    if (ctx.state !== 'running' && !document.hidden) ctx.resume().then(() => { show(); step(); }, () => {});
  };
  if (!(window.AudioContext || window.webkitAudioContext)) button.hidden = true;
  let was = false; const look = () => { was = !!(on && ctx && ctx.state === 'running'); }; button.addEventListener('pointerdown', look); button.addEventListener('keydown', look);
  button.addEventListener('click', () => { on = !was; was = on; try { localStorage.setItem('tsinelas-tunog', on ? 'on' : 'off'); } catch (e) { /* private window */ } if (on) wake(); else setTimeout(() => { if (!on && ctx) ctx.suspend(); }, 400); step(); show(); });
  for (const k of ['pointerup', 'touchend', 'click', 'keydown']) addEventListener(k, (e) => { if (!(e.target && e.target.closest && e.target.closest('#sound'))) wake(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend(); else if (on) ctx.resume().catch(() => {}); });
  show(); K.sound = { get ctx() { return ctx; }, get bed() { return bed; }, get songs() { return songs; }, get on() { return on; }, MIX, step };
})((window.Kwento = window.Kwento || {}));
