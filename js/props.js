/* Loose things: the banner the bird pulls, the leaves that sweep the screen, and a few feathers. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, rng } = K;

  /* A strip of cloth with words on it. It waves more towards its free end. */
  K.Banner = class {
    constructor() {
      const L = (this.L = 1.55), H = 0.29, gap = 0.20, nx = 40, P = [], U = [], A = [], I = [];
      for (let i = 0; i <= nx; i++) for (const s of [0, 1]) { const u = i / nx; P.push(gap + u * L, (s - 0.5) * H, 0); U.push(u, s); A.push(0); if (i && s) { const q = i * 2; I.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
      for (const s of [-1, 1]) { const b = P.length / 3, y = s * H * 0.47; for (const [x, yy] of [[0, 0.0022], [0, -0.0022], [gap + 0.01, y + 0.0022], [gap + 0.01, y - 0.0022]]) { P.push(x, yy, 0); U.push(0.5, 0.5); A.push(1); } I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('cord', new T.Float32BufferAttribute(A, 1)); g.setIndex(I);
      this.cv = document.createElement('canvas'); this.cv.width = 1024; this.cv.height = 192; this.tex = new T.CanvasTexture(this.cv); this.tex.colorSpace = T.SRGBColorSpace; this.tex.anisotropy = 8;
      const m = (this.mat = new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, uniforms: { map: { value: this.tex }, uT: { value: 0 }, uDir: { value: 1 }, uA: { value: 1 }, uLoose: { value: 0 } },
        vertexShader: `attribute float cord; uniform float uT,uDir,uLoose; varying vec2 vUv; varying float vC,vS; void main(){ vec3 p=position; float d=max(0.,p.x-.2), k=min(1.,d*1.1+.12+uLoose); float a=d*7.5-uT*9.; vS=cos(a)*k;
          p.z+=sin(a)*.060*k; p.y+=sin(a*.8+.6)*.020*k-d*d*.035; p.x*=uDir; vUv=vec2(uDir>0.?uv.x:1.-uv.x,uv.y); vC=cord; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
        fragmentShader: `uniform sampler2D map; uniform float uA; varying vec2 vUv; varying float vC,vS; void main(){ vec3 c=vC>.5?vec3(.10,.05,.03):texture2D(map,vUv).rgb*(.86+.30*vS)*vec3(1.,.90,.76); gl_FragColor=vec4(c,uA); }` }));
      this.root = new T.Mesh(g, m); this.root.frustumCulled = false; this.root.visible = false; this.root.renderOrder = 5; this.v = new V3(); this.up = 0;
      this.cord = new T.Mesh(new T.CylinderGeometry(0.0035, 0.0035, 1, 5).translate(0, 0.5, 0), new T.MeshBasicMaterial({ color: 0x1a0d08 })); this.cord.frustumCulled = false; this.cord.visible = false; this.w = new V3(); this.y = new V3(0, 1, 0);
    }
    say(text) {
      const c = this.cv.getContext('2d'), W = 1024, H = 192; c.fillStyle = '#f1e2c4'; c.fillRect(0, 0, W, H);
      const R = rng(3); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(120,80,40,${0.04 * R()})`; c.fillRect(R() * W, R() * H, 40 + 90 * R(), 1.5); } // threads
      c.strokeStyle = '#b8472c'; c.lineWidth = 9; c.strokeRect(13, 13, W - 26, H - 26);
      let s = 104; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#4a1f16'; do { c.font = `700 ${s}px ${K.FONT}`; s -= 3; } while (c.measureText(text).width > W - 100); c.fillText(text, W / 2, H / 2 + 5); this.tex.needsUpdate = true;
    }
    /* true when a point on the screen (pixels) is on the cloth */
    hit(app, x, y) { if (!this.root.visible || this.loose) return false; const s = this.root.scale.x, d = this.mat.uniforms.uDir.value, p = this.w.copy(this.root.position); p.x += d * (0.2 + this.L / 2) * s; const [cx, cy, m] = app.toScreen(p); return Math.abs(x - cx) < (this.L / 2) * s * m + 12 && Math.abs(y - cy) < 0.16 * s * m + 14; }
    tie(text) { this.say(text); this.root.visible = true; this.loose = false; this.a = 1; this.v.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.up = 0; }
    drop(v) { if (!this.root.visible || this.loose) return; this.loose = true; this.cord.visible = false; this.v.copy(v); }
    /* lift: animals on the ground pull it on a longer rope, so it flies above their back */
    update(dt, bird, dir, lift = 0) {
      if (!this.root.visible) return; const u = this.mat.uniforms; u.uT.value += dt; u.uLoose.value = this.loose ? 1 : 0;
      if (!this.loose) { const t = bird.tow.getWorldPosition(this.root.position); u.uDir.value = -dir;
        if (lift > 0) { const c = this.cord; c.position.copy(t); t.y = Math.max(t.y, lift) + 0.03 * Math.sin(u.uT.value * 2.3); t.x = bird.middle.getWorldPosition(this.w).x + dir * 0.10; this.w.copy(t).sub(c.position); c.scale.y = this.w.length() || 0.01; c.quaternion.setFromUnitVectors(this.y, this.w.normalize()); c.visible = c.scale.y > 0.03; } this.root.rotation.z = K.damp(this.root.rotation.z, clamp(bird.velocity.y * 0.10 * dir, -0.25, 0.25), 4, dt); }
      else { this.v.x = K.damp(this.v.x, -0.7, 1.6, dt); this.v.y = K.damp(this.v.y, -0.75, 1.8, dt); this.root.position.addScaledVector(this.v, dt); this.root.rotation.z += 0.5 * dt; this.root.rotation.x += 0.7 * dt; this.a -= dt * 0.7; if (this.a <= 0) this.root.visible = false; }
      u.uA.value = clamp(this.a * 1.6);
    }
  };

  /* A wall of leaves that blows across the glass. k goes 0 → 1; at 0.5 everything is covered. */
  K.Storm = class {
    constructor(leafTexture) {
      const nx = 24, ny = 14, N = nx * ny, g = new T.InstancedBufferGeometry(), R = rng(12), A = new Float32Array(N * 4), B = new Float32Array(N * 4), C = new Float32Array(N * 3), order = Array.from({ length: N }, (_, i) => i).sort(() => R() - 0.5);
      g.setAttribute('position', new T.Float32BufferAttribute([-0.42, -0.84, 0, 0.42, -0.84, 0, -0.42, 0.84, 0, 0.42, 0.84, 0], 3)); g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]);
      const cols = [0xe8843a, 0xc44a26, 0xeaa83a, 0xb05a2c, 0xe8c25a, 0xd2682e], c = new T.Color();
      order.forEach((o, i) => { const x = ((o % nx) + 0.5 + (R() - 0.5) * 0.9) / nx, y = (Math.floor(o / nx) + 0.5 + (R() - 0.5) * 0.9) / ny; A.set([x * 2.3 - 1.15, y * 2.3 - 1.15, 0.30 + 0.20 * R(), R() * 6.28], i * 4); B.set([R(), R(), R(), i / N], i * 4); c.set(cols[Math.floor(R() * 6)]).multiplyScalar(0.55 + 0.5 * (i / N)); C.set([c.r, c.g, c.b], i * 3); });
      g.setAttribute('a', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('b', new T.InstancedBufferAttribute(B, 4)); g.setAttribute('col', new T.InstancedBufferAttribute(C, 3)); g.instanceCount = N;
      this.mat = new T.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, uniforms: { map: { value: leafTexture }, uK: { value: 0 }, uT: { value: 0 }, uAsp: { value: 1 } },
        vertexShader: `attribute vec4 a,b; attribute vec3 col; uniform float uK,uT,uAsp; varying vec2 vUv; varying vec3 vC; varying float vB; void main(){ vUv=vec2((clamp(uv.x,.004,.996)+floor(b.z*7.99))*.125,uv.y); vB=1.2+1.6*b.w+2.*smoothstep(.0,.5,abs(uK-.5))*b.y;
          float k=(uK-.5)*2.; float s=sign(k), t=abs(k); float late=.22*b.x; float m=max(0.,t-.10-late*.6)/(1.-.10-.22*.6); float go=s*m*m*(2.9+1.2*b.y); 
          float r=a.w+uT*(1.2+2.*b.z)*(b.y>.5?1.:-1.)*(.25+t)+go*1.4; vec2 q=position.xy*a.z*2.; q.x*=.62+.38*cos(uT*(1.+2.*b.x)*(.3+t*1.6)+b.y*9.); q=mat2(cos(r),sin(r),-sin(r),cos(r))*q; if(uAsp<1.) q*=1./max(uAsp,.45)*.62; q.x/=uAsp;
          vec2 c=a.xy+vec2(go, sin(uT*2.+b.x*8.)*.03+go*go*.05*(b.z-.5)); vC=col*(.80+.45*sin(r*2.+b.z*5.)*.5+.1); gl_Position=vec4(c+q,0.,1.); }`,
        fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying vec3 vC; varying float vB; void main(){ vec4 t=texture2D(map,vUv,vB); if(t.a<.03) discard; vec3 l=t.rgb*t.rgb*3.2; gl_FragColor=vec4(l*vC*(.55+.75*vUv.y),smoothstep(.03,.75,t.a)); }` });
      this.root = new T.Mesh(g, this.mat); this.root.frustumCulled = false; this.root.renderOrder = 100; this.root.visible = false;
    }
    set(k, dt, asp) { this.root.visible = k > 0 && k < 1; const u = this.mat.uniforms; u.uK.value = k; u.uT.value += dt; u.uAsp.value = asp; }
  };

  /* A handful of small feathers that float down. */
  K.Feathers = class {
    constructor() {
      const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d'); x.translate(32, 0); const gr = x.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#7fa6d8'); gr.addColorStop(1, '#f2e8d8'); x.fillStyle = gr; x.beginPath(); x.moveTo(0, 4); x.bezierCurveTo(30, 24, 24, 84, 3, 112); x.lineTo(1, 127); x.lineTo(-1, 127); x.lineTo(-3, 112); x.bezierCurveTo(-24, 84, -30, 24, 0, 4); x.fill(); x.strokeStyle = 'rgba(40,50,80,.5)'; x.lineWidth = 1.6; x.beginPath(); x.moveTo(0, 10); x.lineTo(0, 126); x.stroke();
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; const g = new T.PlaneGeometry(0.5, 1, 2, 4), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -0.5 * p.getY(i) ** 2); g.computeVertexNormals();
      this.N = 22; this.root = new T.InstancedMesh(g, new T.MeshStandardMaterial({ map: tex, alphaTest: 0.4, side: T.DoubleSide, roughness: 0.9 }), this.N); this.root.frustumCulled = false; this.root.visible = false; this.f = Array.from({ length: this.N }, () => ({ life: 0, p: new V3(), v: new V3(), a: 0, b: 0, s: 0 })); this.i = 0; this.m = new T.Matrix4(); this.q = new T.Quaternion(); this.e = new T.Euler(); this.s = new V3();
    }
    burst(p, n, push = 1, vx = 0) { for (let k = 0; k < n; k++) { const f = this.f[this.i++ % this.N]; f.life = 2.4; f.p.copy(p); f.v.set(vx + (Math.random() - 0.5) * 2.2 * push, (Math.random() - 0.1) * 1.6 * push, (Math.random() - 0.3) * 1.2 * push); f.a = Math.random() * 6; f.b = Math.random() * 6; f.s = 0.028 + 0.026 * Math.random(); } }
    update(dt, wind) { let on = false; this.f.forEach((f, i) => { if (f.life > 0) { on = true; f.life -= dt; const k = Math.exp(-2.6 * dt); f.v.x = wind * 0.5 + (f.v.x - wind * 0.5) * k; f.v.y = -0.32 + (f.v.y + 0.32) * k; f.v.z *= k; f.a += 2.4 * dt; f.p.addScaledVector(f.v, dt); f.p.x += Math.sin(f.a) * 0.25 * dt; } const s = f.s * clamp(f.life * 2); this.m.compose(f.p, this.q.setFromEuler(this.e.set(1.1 + 0.6 * Math.sin(f.a), f.b, f.a * 0.5)), this.s.set(s, s, s)); this.root.setMatrixAt(i, this.m); }); this.root.visible = on; this.root.instanceMatrix.needsUpdate = true; }
  };
})((window.Kwento = window.Kwento || {}));
