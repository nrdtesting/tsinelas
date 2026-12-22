/* Starts everything: size, camera, drawing and the clock. */
(function (K) {
  'use strict';
  const T = THREE, { clamp, damp } = K;

  class App {
    async start() {
      const T0 = performance.now(), mark = (k) => (K.times = { ...K.times, [k]: Math.round(performance.now() - T0) });
      const canvas = document.getElementById('stage');
      const r = (this.r = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }));
      r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.autoClear = true; r.setClearColor(0x000000, 1); r.localClippingEnabled = false;
      this.phone = matchMedia('(pointer: coarse)').matches; this.quality = 1;
      const [world, girl] = await Promise.all([K.World.load(r).then((x) => (mark('world'), x)), K.Girl.load().then((x) => (mark('girl'), x))]);
      this.world = world; this.girl = girl; { const l = (world.lamp = new T.SpotLight(0xffffff, 0, 0, 0.5, 0.65, 2)); world.scene.add(l, l.target); } /* one spare lamp for the special scenes. It is always there, because a new lamp makes the graphics card rebuild every surface */
      this.ui = new K.UI(); world.scene.add(girl.root, girl.hairRoot); world.focus = girl.root.position; world.noMirror = [girl.flyMesh];
      this.cam = new T.PerspectiveCamera(24, 1, 0.5, 400); this.camX = 0; this.speed = new K.Speed(this); this.shake = 0; this.zoom = 1;
      const half = { type: T.HalfFloatType, depthBuffer: false }; this.main = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }); this.a = new T.WebGLRenderTarget(4, 4, half); this.b = new T.WebGLRenderTarget(4, 4, half); this.c = new T.WebGLRenderTarget(4, 4, half); this.d = new T.WebGLRenderTarget(4, 4, half);
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.qs = new T.Scene(); this.qs.add(this.quad); this.qc = new T.Camera();
      Object.assign(this, K.makeFilm()); // the camera look: glow, sun rays, colours, grain
      this.level = 2; this.setLevel(this.level); addEventListener('resize', () => this.resize());
      let first = true; try { first = !localStorage.getItem('tsinelas'); } catch (e) { /* private window */ }
      this.cast = new K.Cast(this); const rounds = this.cast.plan(first), chaser = await this.cast.first(rounds); if (K.Weather) this.weather = new K.Weather(world); this.scene = new K.Story(this, rounds, chaser); mark('scene');
      // a click or tap near the chaser counts too
      canvas.addEventListener('pointerdown', (e) => { const s = this.scene; s.tap(e.clientX, e.clientY); if (!s.on) return; const [x, y, k] = this.toScreen(s.who.middle.getWorldPosition(new T.Vector3())); if (Math.hypot(e.clientX - x, e.clientY - y) < Math.max(80, s.who.hitRadius * k * 1.3) || s.banner.hit(this, e.clientX, e.clientY)) s.click(); });
      this.ui.onBird = () => this.scene.click();
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); location.reload(); });
      this.tick(1 / 60); await this.warm(); mark('warm');
    }
    /* Show everything once behind the loading dot, so nothing has to be prepared in the middle of the story. */
    async warm() {
      const s = this.scene, b = s.who, all = [b.root, s.banner.root, s.banner.cord, s.feathers.root, s.shoe], was = all.map((o) => o.visible); s.banner.say(' ');
      all.forEach((o) => (o.visible = true)); if (s.sweeps.warm) s.sweeps.warm(); if (this.weather && this.weather.warm) this.weather.warm(); const p = b.root.position.clone(); b.root.position.set(this.camX, p.y, b.lane.z); b.root.updateMatrixWorld(true);
      const r = this.r; r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace; r.setRenderTarget(this.main); const job = r.compileAsync(this.world.scene, this.cam); r.setRenderTarget(null); await Promise.race([job, new Promise((ok) => setTimeout(ok, 9000))]); this.render(); const px = new Uint8Array(4), gl = this.r.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
      all.forEach((o, i) => (o.visible = was[i])); if (s.sweeps.cool) s.sweeps.cool(); if (this.weather && this.weather.cool) this.weather.cool(); b.root.position.copy(p); this.render();
    }
    /* One short hiccup must not leave the picture blurry for the whole visit: between two scenes, after ten smooth seconds, try one step sharper. A step that was too slow is not tried again. */
    rise() { const n = this.level - 1; if (n < 2 || n <= (this.tooSharp || 0) || performance.now() - (this.dropped || 0) < 10000) return; this.tried = n; this.setLevel(n); }
    /* Quality steps: sharpness and edge smoothing. The page goes one step down when the device can't keep up. */
    setLevel(n) {
      const L = [[1, 4], [1, 2], [0.86, 2], [0.8, 0], [0.66, 0], [0.54, 0]]; this.level = clamp(n, 0, L.length - 1); this.quality = L[this.level][0];
      if (this.main.samples !== L[this.level][1]) { this.main.dispose(); this.main.samples = L[this.level][1]; } this.resize();
    }
    pace(ms) { // looks at half a second at a time, ignores single hiccups
      if (ms > 120 || this.paper || this.after) return; const p = (this.pc = this.pc || { n: 0, slow: 0, sum: 0 }); p.n++; p.sum += Math.min(ms, 50);
      if (p.sum > 450) { const slow = p.sum / p.n > 17.9; this.bad = slow ? (this.bad || 0) + 1 : 0; if (this.bad > 1) { this.dropped = performance.now(); if (this.tried === this.level) this.tooSharp = this.level; this.setLevel(this.level + (p.sum / p.n > 28 ? 2 : 1)); this.bad = 0; } p.n = p.sum = 0; }
    }
    resize() {
      const w = innerWidth, h = innerHeight, asp = w / h, max = this.phone ? 1.6 : 1.5; this.portrait = asp < 0.8;
      const dpr = Math.min(devicePixelRatio || 1, max) * this.quality; this.r.setPixelRatio(1); const W = Math.round(w * dpr), H = Math.round(h * dpr); this.r.setSize(W, H, false);
      this.W = W; this.H = H; this.lens(); this.speed.resize(W, H);
      this.main.setSize(W, H); const q = (t, k) => t.setSize(Math.max(2, Math.round(W / k)), Math.max(2, Math.round(H / k))); q(this.a, 4); q(this.b, 4); q(this.c, 12); q(this.d, 12); this.world.waterMat.uniforms.uRes.value.set(W, H);
    }
    /* What the camera sees. zoom 1 = close to the girl, 1.5 = further back, so a big animal fits. */
    lens() {
      const asp = innerWidth / innerHeight, Z = this.zoom, viewH = (this.portrait ? Math.min(6.2, 3.05 / asp) : 3.3) * Z, D = 9 * Z, c = this.cam; c.aspect = asp; c.fov = (2 * Math.atan(viewH / 2 / D) * 180) / Math.PI; c.updateProjectionMatrix(); this.viewH = viewH; this.halfW = (viewH * asp) / 2; this.D = D;
      const path = this.portrait ? 0.36 : 0.235, eye = (this.eye = (this.portrait ? 1.25 : 1.12) * (1 + 0.55 * (Z - 1))); c.position.y = eye; // the walkway sits at this height of the screen
      const horizon = path * 2 - 1 + eye / (viewH / 2); c.projectionMatrix.elements[9] = -horizon; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); this.horizon = horizon;
      const u = this.world.sky.material.uniforms; u.uAsp.value = asp; u.uH.value = horizon; const at = (this.world.mood && this.world.mood.sunAt) || [0.46, 0.27, 0.34, 0.17]; u.uSun.value.set(at[this.portrait ? 2 : 0], horizon + at[this.portrait ? 3 : 1]); this.sunY = u.uSun.value.y;
    }
    toScreen(v) { const p = v.clone().project(this.cam); return [((p.x + 1) / 2) * innerWidth, ((1 - p.y) / 2) * innerHeight, (innerHeight / this.viewH)]; }
    tick(dt) {
      const z = this.zoom; this.scene.update(dt); if (this.zoom !== z) this.lens(); this.shake = damp(this.shake, 0, 7, dt); const c = this.cam, t = this.world.t;
      c.position.x = this.camX + Math.sin(t * 0.7) * 0.012 + Math.sin(t * 31) * this.shake; c.position.z = this.D; c.position.y = this.eye + Math.sin(t * 0.9) * 0.010 + Math.sin(t * 37) * this.shake; c.updateMatrixWorld(true);
      const su = this.world.sky.material.uniforms; su.uX.value = this.camX; su.uSun.value.y = this.sunY - this.scene.dusk * 0.62; this.world.update(dt, c, this.scene.wind);
    }
    draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
    render() {
      if (this.paper || this.hold) return; // a drawn world covers everything: the 3D picture can rest
      const r = this.r, w = this.world, { bright, blur, rays, film, a, b, c, d } = this; r.toneMapping = T.NoToneMapping; r.outputColorSpace = T.LinearSRGBColorSpace;
      w.renderMirror(r, this.cam, Math.round(this.W / 3), Math.round(this.H / 3)); r.setRenderTarget(this.main); r.clear(); r.render(w.scene, this.cam);
      let pic = this.speed.on ? this.speed.blur(this) : this.main.texture; if (this.before) pic = this.before(pic); // fast scenes get motion blur; special scenes can add their own step
      bright.uniforms.m.value = pic; bright.uniforms.px.value.set(1.2 / this.W, 1.2 / this.H); this.draw(bright, a);
      const bl = (s, t, x, y) => { blur.uniforms.m.value = s.texture; blur.uniforms.px.value.set(x / t.width, y / t.height); this.draw(blur, t); };
      const su = w.sky.material.uniforms.uSun.value; rays.uniforms.m.value = a.texture; rays.uniforms.sun.value.set(su.x * 0.5 + 0.5, su.y * 0.5 + 0.5); 
      bl(a, b, 1, 0); bl(b, a, 0, 1); bl(a, c, 1, 0); bl(c, d, 0, 1); bl(d, c, 1.6, 0); bl(c, d, 0, 1.6); this.draw(rays, b);
      const f = film.uniforms; f.m.value = pic; f.b1.value = a.texture; f.b2.value = d.texture; f.ry.value = b.texture; f.uT.value = w.t; f.fade.value = this.scene.fade; f.asp.value = this.cam.aspect; f.dusk.value = this.scene.dusk; f.aa.value = this.main.samples ? 0 : 1; f.px.value.set(1 / this.W, 1 / this.H); this.draw(film, this.after ? this.after.target : null); if (this.after) this.after.draw(this);
    }
  }
  const app = (K.app = new App());
  K.skip = (sec) => { K.paused = true; for (let i = 0; i < sec * 60; i++) app.tick(1 / 60); app.render(); return app.scene.state; };
  app.start().then(() => {
    document.title = MENSAHE.tab; K.ready = 'ok'; document.body.classList.add('ready'); setTimeout(() => document.body.classList.add('begun'), 1900); /* the title stays a moment over the lake */ let last = performance.now();
    const loop = (now) => { requestAnimationFrame(loop); const ms = now - last; last = now; if (K.paused || document.hidden) return; app.pace(ms); app.tick(Math.min(ms / 1000, 1 / 20)); app.render(); };
    requestAnimationFrame(loop);
  }).catch((e) => { K.ready = String((e && e.stack) || e); console.error(e); document.getElementById('plain').textContent = MENSAHE.taglagas.mensahe.join('\n'); document.body.classList.add('plain'); });
})((window.Kwento = window.Kwento || {}));
