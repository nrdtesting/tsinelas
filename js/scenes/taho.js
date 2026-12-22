/* Special scene: the power-up. A glowing cup of taho floats by. She takes it, grows huge and gets very fast, and so does the animal. No words here. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, damp, smooth, lerp, rng } = K;
  /* the cup: clear plastic, soft white tofu, brown syrup and little sago pearls */
  const makeCup = () => {
    const o = new T.Group(), side = (p) => p.map(([x, y]) => new T.Vector2(x, y)), c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d'), R = rng(5);
    const g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#6e3008'); g.addColorStop(0.13, '#8a4210'); g.addColorStop(0.21, '#d9a565'); g.addColorStop(0.29, '#f6e8cf'); g.addColorStop(1, '#fbf3e2'); x.fillStyle = g; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) { const px = R() * 256, l = 30 + R() * 130, gg = x.createLinearGradient(0, 40, 0, 40 + l); gg.addColorStop(0, 'rgba(122,58,14,.8)'); gg.addColorStop(1, 'rgba(160,90,30,0)'); x.fillStyle = gg; x.fillRect(px, 40, 3 + R() * 12, l); } for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(190,160,115,${0.12 + 0.2 * R()})`; x.lineWidth = 1 + R() * 2; const px = R() * 256, py = 110 + R() * 140; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + 20, py + (R() - 0.5) * 20, px + 30 + R() * 30, py + (R() - 0.5) * 16); x.stroke(); }
    for (let i = 0; i < 34; i++) { const px = R() * 256, py = 14 + R() * 62; x.fillStyle = 'rgba(255,226,180,.30)'; x.beginPath(); x.arc(px, py, 7, 0, 7); x.fill(); x.fillStyle = 'rgba(255,250,235,.65)'; x.beginPath(); x.arc(px - 2, py - 2.5, 2, 0, 7); x.fill(); }
    const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.wrapS = T.RepeatWrapping;
    const inside = new T.Mesh(new T.LatheGeometry(side([[0, 0.004], [0.0285, 0.004], [0.0375, 0.088]]), 32), new T.MeshPhysicalMaterial({ map: tex, roughness: 0.35, clearcoat: 0.5, emissive: 0xffa040, emissiveIntensity: 0.05 })), top = new T.Mesh(new T.CircleGeometry(0.0375, 32), new T.MeshPhysicalMaterial({ color: 0x7a3a0c, roughness: 0.12, clearcoat: 1, emissive: 0xff8a20, emissiveIntensity: 0.12 })); top.rotation.x = -Math.PI / 2; top.position.y = 0.088;
    const uv = inside.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, Math.max(0, uv.getY(i) * 2 - 1)); // the picture goes around the side only
    const cup = new T.Mesh(new T.LatheGeometry(side([[0, 0], [0.030, 0], [0.0415, 0.104], [0.0445, 0.106], [0.0445, 0.109], [0.041, 0.109]]), 36), new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, roughness: 0.06, clearcoat: 1, side: T.DoubleSide, depthWrite: false }));
    const pearl = new T.InstancedMesh(new T.SphereGeometry(0.0048, 10, 8), new T.MeshPhysicalMaterial({ color: 0xe8b878, roughness: 0.12, clearcoat: 1 }), 26), m = new T.Matrix4(); for (let i = 0; i < 26; i++) { const r = Math.sqrt(R()) * 0.031, a = R() * 6.28; pearl.setMatrixAt(i, m.makeTranslation(Math.cos(a) * r, 0.0885 + R() * 0.004, Math.sin(a) * r)); }
    const spoon = new T.Mesh(new T.CapsuleGeometry(0.0032, 0.11, 4, 8), new T.MeshPhysicalMaterial({ color: 0xf8f4ee, roughness: 0.3 })); spoon.position.set(0.018, 0.125, 0); spoon.rotation.z = -0.42; o.add(inside, top, cup, pearl, spoon); o.traverse((k) => { if (k.isMesh) k.castShadow = true; }); cup.castShadow = false; return o;
  };

  K.Scenes.taho = class {
    async load(app) {
      const w = app.world; this.root = new T.Group(); this.cup = makeCup(); this.cup.scale.setScalar(2.1); this.root.add(this.cup); this.at = new V3(); this.v = new V3(); this.h = new V3(); this.t1 = new V3(); this.el = new V3(-0.25, -1, 0.45); this.palm = new V3(); this.animal = Object.values(this.who)[0];
      // the glow behind it, with slow rays, and sparks
      this.haloMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 1 } }, vertexShader: 'varying vec2 u; void main(){ u=position.xy*2.; vec4 v=modelViewMatrix*vec4(0.,0.,0.,1.); v.xy+=position.xy*length(modelMatrix[0].xyz); gl_Position=projectionMatrix*v; }',
        fragmentShader: 'varying vec2 u; uniform float t,k; void main(){ float r=length(u), a=atan(u.y,u.x); float ray=.5+.5*sin(a*9.+t*1.1)*sin(a*5.-t*.7); float g=exp(-r*5.5)*.85+exp(-r*2.6)*.46*(.55+.75*ray); gl_FragColor=vec4(vec3(1.,.72,.30)*g*smoothstep(1.,.55,r)*k,1.); }' }); this.halo = new T.Mesh(new T.PlaneGeometry(1, 1), this.haloMat); this.halo.scale.setScalar(2.1); this.halo.position.y = 0.1; this.root.add(this.halo);
      const N = 60, R = rng(3), A = new Float32Array(N * 4), g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); for (let i = 0; i < N; i++) A.set([R(), R(), R(), R()], i * 4); g.setAttribute('a', new T.InstancedBufferAttribute(A, 4)); g.instanceCount = N;
      this.sparkMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 1 }, burst: { value: 0 }, size: { value: 1 } }, vertexShader: `attribute vec4 a; uniform float t,burst,size; varying vec2 u; varying float al; void main(){ u=position.xy*2.; float f=fract(a.x+t*(.35+.3*a.y)); float an=a.z*6.28+t*.8, r=mix(.10+.22*a.w,.3+2.4*a.w,burst)*mix(1.,f*1.6,burst); vec3 p=vec3(cos(an)*r,mix(-.05+f*.42,(a.y-.15)*2.2*f,burst),sin(an)*r)*size; al=sin(3.14*f)*(.5+.5*sin(t*9.+a.w*40.)); vec4 v=viewMatrix*vec4(modelMatrix[3].xyz+p,1.); v.xy+=position.xy*(.018+.03*a.w)*mix(1.,2.,burst)*size; gl_Position=projectionMatrix*v; }`,
        fragmentShader: 'varying vec2 u; varying float al; uniform float k; void main(){ float r=length(u); float c=exp(-r*r*7.)+.5*exp(-abs(u.x)*14.)*exp(-abs(u.y)*3.)+.5*exp(-abs(u.y)*14.)*exp(-abs(u.x)*3.); gl_FragColor=vec4(vec3(1.,.80,.42)*c*al*k*smoothstep(1.,.7,r)*1.6,1.); }' }); this.spark = new T.Mesh(g, this.sparkMat); this.spark.frustumCulled = false; this.root.add(this.spark);
      this.light = w.lamp; /* the spare lamp of the world */ this.root.visible = false; w.scene.add(this.root); w.noMirror.push(this.halo, this.spark); await app.cast.warm(this.root);
    }
    start(st) {
      const a = st.app, c = this.animal, P = a.portrait; this.t = 0; this.st = 'run'; this.s = 0; this.F = 0; this.did = {}; this.reach = 0; this.got = false; this.root.visible = false; this.steps = 0;
      const v = c.view; this.view = P ? v.phone : v.laptop; a.zoom = this.view; st.drive.zoom = this.view; st.gx = a.halfW * 0.5 * 0.35; a.girl.w = { run: 0, sprint: 1, look: 0 }; st.speed = 3.7; a.camV = 3.7; a.lens();
      this.target = new V3(a.camX + st.gx, 0, 0); this.offset = new V3(-(P ? c.stay.phone : c.stay.laptop) - 0.35, c.kind === 'air' ? c.lane.y : 0, 0); const ice = a.world.mood && a.world.mood.ice; c.slip = 0; c.scared = 0; c.reset(this.target.x + this.offset.x, c.kind === 'land' && ice && c.lane.z < -0.8 ? K.WATER : c.lane.y, c.lane.z, 1); c.go(3.7); c.chase(this.target, this.offset); c.root.visible = true; c.onStep = (x, y, z, k) => { st.who = c; st.stepped(x + this.F0, y, z, Math.min(1, k * (1 + 0.6 * this.power))); this.kick(x + this.F0, y, z, k); };
      this.power = 0; this.mad = 0; a.girl.extra = (g) => this.arm(g); st.who = c; this.fov = 0; a.speed.stop();
    }
    kick(x, y, z, k) { const sp = this.app.speed; if (this.mad > 0.2) for (let i = 0; i < 2; i++) sp.puff(x - 0.2 - Math.random() * 0.4, Math.max(y, -0.44) + 0.05, z + 0.25 + Math.random() * 0.3, 0.55 + 0.7 * k, y < -0.3 ? 1 : 0, this.app.camV * 0.55); }
    go(s) { this.st = s; this.s = 0; }
    once(k) { if (this.did[k]) return false; this.did[k] = true; return true; }
    tap(x, y) { if (this.st !== 'float') return; const [cx, cy] = this.app.toScreen(this.root.position); if (Math.hypot(x - cx, y - cy) < 130) this.take(); }
    take() { if (this.st === 'float') this.go('take'); }
    /* her right arm: reaches for the cup, then brings it to her mouth */
    arm(g) {
      if (this.reach < 0.002) return; g.bone.head.getWorldPosition(this.h); g.bone.upperarm_r.getWorldPosition(this.t1); const drink = this.sip || 0; this.v.copy(this.root.position).setY(this.root.position.y - 0.02); this.v.x -= 0.06; if (this.got) this.v.set(this.t1.x + 0.40, this.t1.y + 0.10, 0.16);
      this.v.lerp(this.h.set(this.h.x + 0.145, this.h.y - 0.02, this.h.z + 0.07), drink); K.Moves.arm(g, 'r', this.v, this.reach, this.el); K.Moves.grip(g, 'r', 0.75 * this.reach); K.Moves.palm(g, 'r', this.palm);
    }
    update(dt, st) {
      const a = st.app, g = a.girl, c = this.animal, D = st.drive, W = a.halfW, P = a.portrait; this.t += dt; this.s += dt; const s = this.s, sp = a.speed; D.sprint = 1; D.look = 0;
      switch (this.st) {
        case 'run': D.speed = 3.7; if (this.once('cup')) { this.root.visible = true; this.root.position.set(a.camX + W + 0.8, 1.55, 0.35); this.v2 = 0; } if (s > 0.9) this.go('float'); break;
        case 'float': D.speed = 3.7; if (s > 3.6) this.take(); break;
        case 'take': // she reaches, takes it and drinks: time slows down a little
          D.speed = 3.7; st.slowTo = s > 0.25 ? 0.5 : 1; this.reach = damp(this.reach, 1, 9, dt); this.root.position.lerp(this.v.set(g.root.position.x + 0.52, 1.46, 0.2), 1 - Math.exp(-9 * dt)); if (s > 0.42 && !this.got) { this.got = true; sp.puff(this.root.position.x, 1.4, 0.3, 0.3); }
          this.sip = smooth(0.55, 0.85, s); if (s > 1.35) { this.go('grow'); a.shake = 0.03; }
          break;
        case 'grow': { // three jumps in size, each with a flash
          D.speed = 5; st.slowTo = 0.55; this.sip = 1 - smooth(0.0, 0.25, s); this.reach = 1 - smooth(0.1, 0.5, s); const f = [0, 0.26, 0.52, 0.80], b = [1, 1.35, 1.75, 2.15]; let i = 0; while (i < 3 && s > f[i]) i++; const u = clamp((s - f[Math.max(0, i - 1)]) / 0.12), from = b[Math.max(0, i - 1)], to = b[i]; st.big = lerp(from, to, u) + 0.16 * Math.sin(u * Math.PI); if (i > this.steps) { this.steps = i; a.shake = 0.03 + 0.012 * i; this.flash = 1; }
          D.zoom = Math.max(this.view, 1.62); if (s > 0.35) this.root.children.forEach((o) => (o.visible = o === this.spark)); if (s > 1.0) this.go('boom'); break; }
        case 'boom': // off she goes; the animal can't believe it, gets angry and follows
          D.speed = lerp(5, 13.5, smooth(0, 0.7, s)); D.zoom = Math.max(this.view, 1.70); if (this.once('gone')) { a.shake = 0.07; for (let i = 0; i < 9; i++) sp.puff(g.root.position.x - 0.3 - Math.random(), 0.1, 0.1 + Math.random() * 0.5, 0.8, 0, 4); } if (s > 0.35 && this.once('mad')) { c.bonk(); a.shake = 0.05; }
          if (s > 2.6) this.go('beside'); break;
        case 'beside': // the animal catches up: side by side, time nearly stops
          D.speed = 13; D.zoom = Math.max(this.view, 1.62); if (s > 0.75 && s < 1.15) st.slowTo = 0.09; if (s > 0.75) this.eye = damp(this.eye || 0, s < 1.3 ? 1 : 0, 20, dt / st.slow); if (s > 1.5) this.go('last'); break;
        case 'last': D.speed = 14.5; D.zoom = Math.max(this.view, 1.70); if (s > 1.9) this.go('empty'); break;
        case 'empty': { // the taho is used up: she shrinks in little jumps
          D.speed = lerp(8, 2.2, smooth(0, 0.9, s)); D.zoom = lerp(1.62, this.view, smooth(0.2, 1.2, s)); const f = [0.0, 0.28, 0.56], b = [2.15, 1.65, 1.3, 1]; let i = 0; while (i < 3 && s > f[i]) i++; const u = clamp((s - f[Math.max(0, i - 1)]) / 0.13); st.big = Math.max(0.9, lerp(b[Math.max(0, i - 1)], b[i], u) - 0.10 * Math.sin(u * Math.PI)); if (s > 0.75) { st.big = 1; D.sprint = 0; D.look = s < 1.7 ? 1 : 0; if (this.once('lk')) g.time.look = 0.16; } if (s > 2.0) return true; break; }
      }
      // how fast it feels
      const v = a.camV, fast = clamp((v - 5) / 8); this.mad = damp(this.mad, this.st === 'boom' && s > 0.5 || this.st === 'beside' || this.st === 'last' ? 1 : 0, 3, dt); this.power = st.big > 1.05 ? 1 : 0; sp.set(fast); if (this.flash > 0) this.flash -= dt * 4;
      // the camera tries to keep up, too late and too much, then finds them again
      const want = { run: 0.14, float: 0.10, take: 0.02, grow: -0.02, boom: 0.06, beside: 0.10, last: 0.12, empty: 0.12 }[this.st] * W, off = st.gx - want; this.lag = damp(this.lag || 0, off, this.st === 'boom' ? 2.2 : 4, dt); D.cam = Math.max(0, st.speed + this.lag * (this.st === 'boom' ? 2.4 : 2.0) + fast * 0.9 * Math.sin(this.t * 3.1)); st.gx = clamp(st.gx + (st.speed - a.camV) * dt, -W * 0.7, W * 0.74); a.shake = Math.max(a.shake, fast * (0.010 + 0.006 * Math.sin(this.t * 9)) * st.slow);
      // the cup floats in and bobs in front of her
      if (this.st === 'run' || this.st === 'float') { const x = lerp(W + 0.8, Math.min(W * 0.62, st.gx + 1.25), smooth(0, 1.5, this.t)); this.root.position.set(a.camX + x, 1.50 + 0.07 * Math.sin(this.t * 2.6), 0.34); this.root.rotation.y = this.t * 1.1; } else if (this.got) { this.root.position.copy(this.palm).applyMatrix4(st.giant.matrixWorld); this.root.position.y -= 0.10; this.root.rotation.set(0, 0, -0.75 * (this.sip || 0)); }
      const on = this.root.visible; this.lit = 0; if (on) { this.haloMat.uniforms.t.value = this.sparkMat.uniforms.t.value = this.t; this.haloMat.uniforms.k.value = 0.9 + 0.2 * Math.sin(this.t * 4); this.sparkMat.uniforms.burst.value = this.st === 'grow' || this.st === 'boom' ? 1 : 0; this.sparkMat.uniforms.size.value = st.big; this.lit = 2.2 + 0.5 * Math.sin(this.t * 5) + 20 * Math.max(0, this.flash || 0); if (this.steps) this.root.position.set(g.root.position.x, st.big * 0.9, 0.3); if (this.st === 'boom' && s > 0.5) this.root.visible = false; }
      { const l = this.light, R = this.root.position, B = st.big; if (l) { l.intensity = this.lit; if (this.lit) { l.color.setHex(0xffb050); l.distance = 7; l.angle = 1.3; l.penumbra = 1; l.position.set(R.x + 0.3 * B, R.y + 0.15 * B, R.z + 0.75 * B); l.target.position.set(R.x - 0.6 * B, R.y - 0.45 * B, R.z - 0.4 * B); l.updateMatrixWorld(true); l.target.updateMatrixWorld(true); } } } // the cup shines on her
      // the animal: it runs in its own frame that moves along, so any speed is possible
      const extra = Math.max(0, a.camV - 4.6); this.F += extra * dt; const back = (P ? c.stay.phone : c.stay.laptop) + 0.35 + (st.big - 1) * 0.5, side = c.front - 0.55, // its face next to her
        far = this.st === 'boom' ? lerp(back, back + 3.2, smooth(0, 0.7, s) * (1 - smooth(1.2, 2.6, s))) : this.st === 'beside' ? lerp(back, side, smooth(0, 0.8, s)) : this.st === 'last' ? lerp(side, back + 0.6, smooth(0.1, 1.6, s)) : this.st === 'empty' ? back + 0.5 : back;
      const F = this.F + back - far; this.target.set(g.root.position.x - this.F, 0, 0); this.offset.x = -back; // catching up is added on top, so it arrives exactly on time
      c.root.position.x -= this.F0 || 0; st.air.set(st.wind - fast * 5, 0, 0); c.update(dt, st.air); c.root.position.x += F; this.F0 = F; c.root.updateMatrixWorld(true);
      // her feet, the leaves behind both, and what stays sharp
      const S = st.big; if (fast > 0.1) { this.dt = (this.dt || 0) - dt; if (this.dt < 0) { this.dt = 0.07; sp.puff(g.root.position.x - 0.5 * S - 0.3 * Math.random(), 0.06, 0.25 * S * Math.random(), 0.42 * S, 0, v * 0.5); } }
      c.middle.getWorldPosition(this.h); this.from = this.from || [{}, {}]; Object.assign(this.from[0], { x: g.root.position.x - 0.1, y: 0.95 * S, z: 0, size: S * 0.75 }); Object.assign(this.from[1], { x: this.h.x - c.rear * 0.5, y: this.h.y, z: this.h.z, size: 1.3 }); sp.update(dt, v, this.from); this.v.set(g.root.position.x, 0.85 * S, 0); sp.sharp(0, this.v, 0.78 * S, 1.02 * S); sp.sharp(1, this.h, c.hitRadius * 1.5, c.hitRadius * 1.05);
      g.gaze[0] = damp(g.gaze[0], this.eye > 0.3 ? -0.5 : 0, 12, dt); if (this.st === 'beside' || this.st === 'last') { g.face.smile = 0.9; }
      a.world.windK.value = 1 + fast * 1.6; return false;
    }
    stop(st) { const a = st.app; this.root.visible = false; this.root.children.forEach((o) => (o.visible = true)); this.root.rotation.set(0, 0, 0); this.F = this.F0 = 0; this.sip = 0; this.eye = 0; if (this.light) { this.light.intensity = 0; this.light.distance = 0; } a.speed.stop(); a.girl.extra = null; a.girl.gaze[0] = 0; this.animal.root.visible = false; }
  };
})((window.Kwento = window.Kwento || {}));
