/* Who can chase her. Each one comes from its own file and is only loaded when it is needed. */
(function (K) {
  'use strict';
  const T = THREE;
  K.CAST = {
    bird: { files: [] },
    penguin: { files: ['js/data/animals/penguin.js', 'js/animals/penguin.js'] },
    rhino: { files: ['js/data/animals/rhino.js', 'js/animals/rhino.js'] },
    ptero: { files: ['js/data/animals/ptero.js', 'js/animals/ptero.js'] },
    rex: { files: ['js/data/animals/rex.js', 'js/animals/rex.js'] },
  };
  /* The small blue bird, made to work like the others. */
  K.Chasers.bird = class { static async load() { const b = await K.Bird.load(), none = () => {}; return Object.assign(b, { name: 'bird', kind: 'air', view: { laptop: 1, phone: 1 }, size: { laptop: 1.12, phone: 1.35 }, lane: { z: 0.35, y: 1.76 }, chaseY: 1.5, stay: { laptop: 0.95, phone: 0.72 }, hold: b.feet, tow: b.feet, snout: b.root, middle: b.root, catches: true, slip: 0, pace: { pass: 0.75, look: 1.05 }, go: (v) => b.fly(v), gag: none, bonk: none, caught: none }); } };

  /* The special scenes: their files, the animals they need and their mood. They are added here one by one. */
  K.Scenes = {};
  K.SCENES = {
    sunset: { files: ['js/data/moves/sit.js', 'js/scenes/sunset.js'], who: ['rex', 'rhino', 'ptero', 'penguin', 'bird'], mood: 'sunset' },
    budget: { files: ['js/scenes/budget.js'], who: ['rex'], mood: 'taglagas' },
    pixel: { files: ['js/scenes/pixel.js'], who: ['rex'], mood: 'taglagas' },
    revenge: { files: ['js/data/moves/stand.js', 'js/scenes/revenge.js'], who: ['rex', 'rhino', 'ptero', 'penguin', 'bird'], mood: 'taginit' },
    tricycle: { files: ['js/data/moves/sit.js', 'js/trike.js', 'js/scenes/tricycle.js'], who: ['rex', 'penguin'], mood: 'taginit' },
    ufo: { files: ['js/data/moves/stand.js', 'js/ufo.js', 'js/scenes/ufo.js'], who: ['rex'], mood: 'buwan' },
    taho: { files: ['js/scenes/taho.js'], who: ['rhino'], mood: 'eklipse' },
  };
  K.END = 'sunset'; // the ending
  K.ENDS = [4, 6];  // the ending is always the 4th or the 6th scene. Everything before it is random

  /* What she has already seen, so that a new round shows new things first. It is kept on her own phone only. */
  K.memory = { seen: [], told: [], shout: '', get() { try { const m = JSON.parse(localStorage.getItem('tsinelas')); if (m && m.seen) Object.assign(this, { seen: m.seen, told: m.told || [], shout: m.shout || '' }); } catch (e) { /* private window */ } return this; }, keep() { try { localStorage.setItem('tsinelas', JSON.stringify({ seen: this.seen, told: this.told, shout: this.shout })); } catch (e) { /* private window */ } } };

  /* A short rest between two small preparations, so a running scene stays smooth. Behind the opening screen nothing is running yet, so no rest is needed. */
  K.rest = () => new Promise((ok) => setTimeout(ok, K.ready === 'ok' ? 30 : 0));

  K.Cast = class {
    constructor(app) { this.app = app; this.jobs = {}; this.all = []; }
    get(name) { return (this.jobs[name] = this.jobs[name] || this.load(name).catch((e) => { this.jobs[name] = null; throw e; })); }
    async load(name) {
      for (const f of K.CAST[name].files) await K.need(f);
      const c = await K.Chasers[name].load(), a = this.app; c.name = name; c.root.visible = false;
      c.reset(0, 0, 0, 1); c.root.updateMatrixWorld(true); const box = new T.Box3().setFromObject(c.root); c.front = Math.max(0.2, box.max.x - c.root.position.x); c.rear = Math.max(0.2, c.root.position.x - box.min.x);
      // send pictures and programs to the graphics card a bit at a time, so the running scene does not stutter
      a.world.scene.add(c.root); if (K.ready === 'ok') await this.warm(c.root);
      this.all.push(c); return c;
    }
    /* A special scene from js/scenes/<name>.js, loaded together with the animals it needs. */
    scene(name) {
      const k = 'scene ' + name; return (this.jobs[k] = this.jobs[k] || (async () => {
        const c = K.SCENES[name]; for (const f of c.files) await K.need(f); const who = {}; for (const n of c.who || []) who[n] = await this.get(n);
        const sc = new K.Scenes[name](); sc.who = who; sc.app = this.app; sc.mood = c.mood; await sc.load(this.app); if (K.ready === 'ok') { await this.fast(); if (sc.mat) await this.pass(sc.mat); if (sc.rehearse) await sc.rehearse(this); } return sc;
      })().catch((e) => { this.jobs[k] = null; throw e; }));
    }
    /* Prepares new things for the graphics card a bit at a time, so the running scene does not stutter. */
    async warm(root) {
      const a = this.app, r = a.r, rest = K.rest, seen = new Set(), maps = []; root.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u.value)]) if (v && v.isTexture && !v.isRenderTargetTexture && !seen.has(v)) { seen.add(v); maps.push(v); } });
      for (const t of maps) { r.initTexture(t); await rest(); } const old = r.getRenderTarget(); r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace; r.setRenderTarget(a.main); const job = r.compileAsync(root, a.cam, a.world.scene); r.setRenderTarget(old); await Promise.race([job, new Promise((ok) => setTimeout(ok, 6000))]);
      const list = []; root.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) list.push(o); }); await this.once(list);
    }
    /* A hidden rehearsal: draws things one by one into a tiny picture nobody sees, so their first real appearance has no hiccup. */
    async once(list, look = null) {
      const a = this.app, r = a.r, s = a.world.scene, t = (this.tiny = this.tiny || new T.WebGLRenderTarget(32, 32, { type: T.HalfFloatType, samples: a.main.samples })), cam = (this.eye = this.eye || new T.PerspectiveCamera()); for (const l of s.children) if (l.isLight) l.layers.enable(5);
      for (const o of list) {
        const up = []; for (let p = o; p && p !== s; p = p.parent) { up.push([p, p.visible]); p.visible = true; } const cull = o.frustumCulled, old = r.getRenderTarget(), over = s.overrideMaterial, auto = r.shadowMap.autoUpdate; o.frustumCulled = false; o.layers.enable(5); cam.copy(a.cam, false); cam.layers.set(5); if (look) { s.overrideMaterial = look; r.shadowMap.autoUpdate = false; }
        try { r.setRenderTarget(t); r.render(s, cam); } finally { r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; s.overrideMaterial = over; o.layers.disable(5); o.frustumCulled = cull; for (const [p, v] of up) p.visible = v; }
        await K.rest();
      }
    }
    /* The same for a look that covers the whole picture (blur, pixels, broken picture). */
    async pass(mat) {
      const a = this.app, r = a.r, t = (this.flat = this.flat || new T.WebGLRenderTarget(32, 32, { type: T.HalfFloatType, depthBuffer: false })), old = r.getRenderTarget(); a.quad.material = mat; r.setRenderTarget(t); const job = r.compileAsync(a.qs, a.qc); r.setRenderTarget(old);
      await Promise.race([job, new Promise((ok) => setTimeout(ok, 6000))]); const now = r.getRenderTarget(); a.draw(mat, t); r.setRenderTarget(now); await new Promise((ok) => setTimeout(ok, 30));
    }
    fast() { const f = this.app.speed; return (this.jobs.fast = this.jobs.fast || this.pass(f.mat).then(() => this.once([f.lines, f.leaf, f.dust]))); }
    /* The chaser and mood of the first round. If something cannot be loaded, the bird always works. */
    async first(rounds) {
      const r = rounds[0], w = this.app.world; const bird = () => { delete r.scene; r.who = 'bird'; r.mood = 'taglagas'; return this.get('bird'); };
      try { if (r.scene) { const [sc] = await Promise.all([this.scene(r.scene), w.prepareMood(r.mood)]); r.special = sc; return null; } const [c] = await Promise.all([this.get(r.who), w.prepareMood(r.mood)]); return c; } catch (e) { console.warn('first scene skipped', e); return bird(); }
    }
    /* When the very first scene is a special one, it is prepared behind the opening screen. */
    async polish(sc) { for (const c of Object.values(sc.who)) await this.warm(c.root); await this.fast(); if (sc.mat) await this.pass(sc.mat); if (sc.rehearse) await sc.rehearse(this); }
    /* Everything one scene needs from the internet. */
    async fetch(r) { const c = r.scene ? K.SCENES[r.scene] : { files: [], who: [r.who] }; for (const n of c.who || []) for (const f of K.CAST[n].files) await K.need(f); for (const f of c.files) await K.need(f); if (r.mood !== 'taglagas') await K.need('js/data/moods/' + r.mood + '.js'); }
    /* Downloads the whole visit at once, right at the beginning, so a bad signal later does not matter. */
    async fetchAll(rounds) { for (const r of rounds) try { await this.fetch(r); } catch (e) { /* it is asked for again when its turn comes */ } }
    /* Lets the graphics card prepare the weather of the scene after the next one. */
    ahead(r) { if (r && r.mood) this.app.world.prepareMood(r.mood).catch(() => {}); }
    /* The order of the rounds: everything is shuffled, new things come first, and the ending is the 4th or the 6th scene.
       Each round has at least one normal chase, because that is where the messages are. */
    plan(opening, last = {}) {
      const mix = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, M = K.memory.get(), id = (r) => r.scene || r.who, prev = id(last);
      const special = (r) => K.SCENES[r] !== undefined, all = [...Object.keys(K.CAST), ...Object.keys(K.SCENES).filter((n) => n !== K.END)], n = K.ENDS[Math.floor(Math.random() * K.ENDS.length)] - 1;
      const fresh = mix(all.filter((x) => !M.seen.includes(x))), old = mix(all.filter((x) => M.seen.includes(x))), line = [...fresh, ...old]; let pick = line.slice(0, n);
      for (const kind of [(x) => !special(x), special]) if (!pick.some(kind)) pick[n - 1] = line.slice(n).find(kind); // always a chase and always a special scene
      let tries = 0; do pick = mix(pick); while (++tries < 60 && (pick[0] === prev || (opening && pick[0] === 'revenge'))); // the scene with all five animals is too heavy to be the very first thing to download
      const r = pick.map((x) => (special(x) ? { scene: x, mood: K.SCENES[x].mood } : { who: x, mood: null }));
      r.forEach((x, i) => { if (!x.mood) { const near = [i ? r[i - 1].mood : last.mood, r[i + 1] && r[i + 1].mood], l = mix(K.MOODS); x.mood = l.find((m) => !near.includes(m)) || l[0]; } }); // two scenes in a row never look the same because of this
      return [...r, { scene: K.END, mood: K.SCENES[K.END].mood }];
    }
  };
})((window.Kwento = window.Kwento || {}));
