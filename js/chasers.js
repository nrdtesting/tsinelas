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
    sunset: { files: ['js/scenes/sunset.js'], who: ['rex', 'rhino', 'ptero', 'penguin', 'bird'], mood: 'sunset' },
    budget: { files: ['js/scenes/budget.js'], who: ['rex'], mood: 'taglagas' },
    pixel: { files: ['js/scenes/pixel.js'], who: ['rex'], mood: 'taglagas' },
    revenge: { files: ['js/scenes/revenge.js'], who: ['rex', 'rhino', 'ptero', 'penguin', 'bird'], mood: 'taginit' },
    tricycle: { files: ['js/scenes/tricycle.js'], who: ['rex', 'penguin'], mood: 'taginit' },
    ufo: { files: ['js/scenes/ufo.js'], who: ['rex'], mood: 'buwan' },
    taho: { files: ['js/scenes/taho.js'], who: ['rhino'], mood: 'eklipse' },
  };
  K.ORDER = ['tricycle', 'pixel', 'taho', 'ufo', 'budget', 'revenge', 'sunset']; // the order the visitor sees them in, after the normal chases
  K.CHASES = 3; // normal chases before the special scenes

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
      const a = this.app, r = a.r, rest = () => new Promise((ok) => setTimeout(ok, 30)), seen = new Set(), maps = []; root.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map((u) => u.value)]) if (v && v.isTexture && !v.isRenderTargetTexture && !seen.has(v)) { seen.add(v); maps.push(v); } });
      for (const t of maps) { r.initTexture(t); await rest(); } const old = r.getRenderTarget(); r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace; r.setRenderTarget(a.main); const job = r.compileAsync(root, a.cam, a.world.scene); r.setRenderTarget(old); await Promise.race([job, new Promise((ok) => setTimeout(ok, 6000))]);
      const list = []; root.traverse((o) => { if (o.isMesh || o.isPoints || o.isLine) list.push(o); }); await this.once(list);
    }
    /* A hidden rehearsal: draws things one by one into a tiny picture nobody sees, so their first real appearance has no hiccup. */
    async once(list, look = null) {
      const a = this.app, r = a.r, s = a.world.scene, t = (this.tiny = this.tiny || new T.WebGLRenderTarget(32, 32, { type: T.HalfFloatType, samples: a.main.samples })), cam = (this.eye = this.eye || new T.PerspectiveCamera()); for (const l of s.children) if (l.isLight) l.layers.enable(5);
      for (const o of list) {
        const up = []; for (let p = o; p && p !== s; p = p.parent) { up.push([p, p.visible]); p.visible = true; } const cull = o.frustumCulled, old = r.getRenderTarget(), over = s.overrideMaterial, auto = r.shadowMap.autoUpdate; o.frustumCulled = false; o.layers.enable(5); cam.copy(a.cam, false); cam.layers.set(5); if (look) { s.overrideMaterial = look; r.shadowMap.autoUpdate = false; }
        try { r.setRenderTarget(t); r.render(s, cam); } finally { r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; s.overrideMaterial = over; o.layers.disable(5); o.frustumCulled = cull; for (const [p, v] of up) p.visible = v; }
        await new Promise((ok) => setTimeout(ok, 30));
      }
    }
    /* The same for a look that covers the whole picture (blur, pixels, broken picture). */
    async pass(mat) {
      const a = this.app, r = a.r, t = (this.flat = this.flat || new T.WebGLRenderTarget(32, 32, { type: T.HalfFloatType, depthBuffer: false })), old = r.getRenderTarget(); a.quad.material = mat; r.setRenderTarget(t); const job = r.compileAsync(a.qs, a.qc); r.setRenderTarget(old);
      await Promise.race([job, new Promise((ok) => setTimeout(ok, 6000))]); const now = r.getRenderTarget(); a.draw(mat, t); r.setRenderTarget(now); await new Promise((ok) => setTimeout(ok, 30));
    }
    fast() { const f = this.app.speed; return (this.jobs.fast = this.jobs.fast || this.pass(f.mat).then(() => this.once([f.lines, f.leaf, f.dust]))); }
    /* The chaser and mood of the first round. If something cannot be loaded, the bird always works. */
    async first(rounds) { const r = rounds[0], w = this.app.world; if (r.scene) { r.special = await this.scene(r.scene); if (w.prepareMood) await w.prepareMood(r.mood); return null; } try { const [c] = await Promise.all([this.get(r.who), w.prepareMood ? w.prepareMood(r.mood) : 0]); return c; } catch (e) { r.who = 'bird'; r.mood = 'taglagas'; return this.get('bird'); } }
    /* The order of the rounds. The very first time it starts calm, with the bird in autumn. */
    plan(first, last = {}) {
      const mix = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } return l; }, special = K.ORDER.filter((n) => K.SCENES[n]).map((n) => ({ scene: n, mood: K.SCENES[n].mood }));
      let r; if (first) { const m = mix(['taginit', 'buwan', 'eklipse']); r = [{ who: 'bird', mood: 'taglagas' }, ...mix([{ who: 'penguin', mood: 'taglamig' }, ...['rhino', 'ptero', 'rex'].map((who, i) => ({ who, mood: m[i] }))])]; }
      else { let who, mood; do who = mix(Object.keys(K.CAST)); while (who[0] === last.who || who[0] === 'bird'); do mood = mix(K.MOODS || ['taglagas']); while (K.MOODS && mood[0] === last.mood); r = who.map((w, i) => ({ who: w, mood: mood[i % mood.length] })); }
      return [...(special.length ? r.slice(0, K.CHASES) : r), ...special];
    }
  };
})((window.Kwento = window.Kwento || {}));
