/* Everything that makes a chase FEEL fast: motion blur, wind lines, leaves pulled along, dust and spray.
   A scene switches it on with set(0-1) and says who has to stay sharp. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, damp, rng } = K;
  K.Speed = class {
    constructor(app) {
      this.app = app; this.k = 0; this.on = false; this.keep = [new T.Vector4(0.5, 0.5, 0.01, 0.01), new T.Vector4(0.5, 0.5, 0.01, 0.01)];
      this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });
      this.mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { m: { value: null }, amt: { value: 0 }, hz: { value: 0.5 }, a: { value: this.keep[0] }, b: { value: this.keep[1] }, t: { value: 0 } },
        vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
        fragmentShader: `varying vec2 u; uniform sampler2D m; uniform float amt,hz,t; uniform vec4 a,b;
          float out1(vec2 p,vec4 e){ vec2 d=(p-e.xy)/e.zw; return smoothstep(.62,1.25,length(d)); }
          vec3 good(vec2 p){ vec3 c=texture2D(m,p).rgb; if(c.r>=-.01&&c.r<900.&&c.g>=-.01&&c.g<900.&&c.b>=-.01&&c.b<900.) return c; c=texture2D(m,p+vec2(.004,0.)).rgb; return c.r>=-.01&&c.r<900.&&c.g>=-.01&&c.g<900.&&c.b>=-.01&&c.b<900.?c:vec3(0.); }
          void main(){ float edge=min(out1(u,a),out1(u,b)); vec3 c=good(u); float near=1.-smoothstep(hz-.18,hz+.10,u.y); float k=amt*edge*mix(.34,1.,near); if(k<.0008){ gl_FragColor=vec4(c,1.); return; }
            float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2))+t)*43758.5); vec3 s=vec3(0.); float w=0.; for(int i=0;i<11;i++){ vec2 p=u+vec2(((float(i)+j)/11.-.35)*k,0.); float g=.06+min(out1(p,a),out1(p,b)); vec3 q=min(good(p),vec3(6.)); s+=q*g; w+=g; } gl_FragColor=vec4(mix(c,s/w,smoothstep(0.,.012,k)),1.); }` });
      // wind lines: long thin streaks that rush past
      const N = 44, R = rng(8), A = new Float32Array(N * 4), g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, -0.5, 0, 1, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); for (let i = 0; i < N; i++) A.set([R(), R(), R(), R()], i * 4); g.setAttribute('a', new T.InstancedBufferAttribute(A, 4)); g.instanceCount = N;
      this.lineMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { run: { value: 0 }, x: { value: 0 }, k: { value: 0 }, W: { value: 5 }, H: { value: 4 }, col: { value: new T.Color(1, 0.86, 0.68) } },
        vertexShader: `attribute vec4 a; uniform float run,x,k,W,H; varying float f,al; void main(){ float z=mix(-3.4,3.2,a.z), S=W*2.+9.; float px=mod(a.x*S-run*(1.15+.5*a.w),S)-S*.5; float L=(1.2+3.6*a.w)*k; f=position.x; al=(.35+.65*a.w)*k; vec3 p=vec3(x+px+position.x*L, .08+a.y*a.y*H+position.y*(.006+.012*a.w), z); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
        fragmentShader: 'uniform vec3 col; varying float f,al; void main(){ gl_FragColor=vec4(col*al*.55*smoothstep(0.,.12,f)*pow(max(0.,1.-f),1.6),1.); }' });
      this.lines = new T.Mesh(g, this.lineMat); this.lines.frustumCulled = false; this.lines.visible = false; this.lines.renderOrder = 6;
      // leaves that are sucked along behind the runners
      const w = app.world, L = (this.nL = 96); this.leaf = new T.InstancedMesh(w.leafMesh.geometry, w.leafMesh.material, L); this.leaf.frustumCulled = false; this.leaf.visible = false; const col = new T.Color(), tones = [0xf08a3a, 0xd8502a, 0xf4b83c, 0xc8662a, 0xf6d468]; this.lf = []; for (let i = 0; i < L; i++) { this.leaf.setColorAt(i, col.set(tones[i % 5])); this.lf.push({ u: R(), v: 0.6 + 0.7 * R(), r: R() * 6.28, h: R(), s: 0.036 + 0.034 * R(), a: R() * 6, w: i % 3 === 0 ? 1 : 0, sp: 0.75 + 0.5 * R() }); }
      // dust and spray: soft round clouds
      const D = (this.nD = 54), dg = new T.InstancedBufferGeometry(); dg.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3)); dg.setIndex([0, 1, 2, 2, 1, 3]); this.dp = new Float32Array(D * 4); this.dq = new Float32Array(D * 4); this.dAt = new T.InstancedBufferAttribute(this.dp, 4).setUsage(T.DynamicDrawUsage); this.dBt = new T.InstancedBufferAttribute(this.dq, 4).setUsage(T.DynamicDrawUsage); dg.setAttribute('c', this.dAt); dg.setAttribute('d', this.dBt); dg.instanceCount = D;
      this.dustMat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { dust: { value: new T.Color(0.62, 0.40, 0.24) }, spray: { value: new T.Color(0.95, 0.80, 0.68) } },
        vertexShader: 'attribute vec4 c,d; varying vec2 u; varying vec4 q; void main(){ u=position.xy*2.; q=d; vec4 v=viewMatrix*vec4(c.xyz,1.); v.xy+=position.xy*c.w*vec2(1.5,1.); gl_Position=projectionMatrix*v; }',
        fragmentShader: `uniform vec3 dust,spray; varying vec2 u; varying vec4 q; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y); }
          void main(){ float r=length(u); if(r>1.) discard; float c=n(u*2.2+q.z*17.)*.6+n(u*5.+q.z*31.)*.4; float al=smoothstep(1.,.15,r+c*.55-.18)*q.x; vec3 k=mix(dust,spray,q.y)*(.72+.45*u.y*.6+.4*c); gl_FragColor=vec4(k,al*mix(.42,.55,q.y)); }` });
      this.dust = new T.Mesh(dg, this.dustMat); this.dust.frustumCulled = false; this.dust.visible = false; this.dust.renderOrder = 4; this.ds = Array.from({ length: D }, () => ({ life: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, s: 0, wet: 0, sd: Math.random() })); this.di = 0;
      w.scene.add(this.lines, this.leaf, this.dust); w.noMirror.push(this.lines, this.dust, this.leaf); this.m = new T.Matrix4(); this.e = new T.Euler(); this.q = new T.Quaternion(); this.p = new V3(); this.s = new V3(); this.run = 0;
    }
    resize(w, h) { this.rt.setSize(w, h); }
    /* who stays sharp: a point in the world and its size in metres */
    sharp(i, at, w, h) { const a = this.app, [x, y, m] = a.toScreen(at); this.keep[i].set(x / innerWidth, 1 - y / innerHeight, (w * m) / innerWidth, (h * m) / innerHeight); }
    /* a cloud behind a foot. wet 1 = spray */
    puff(x, y, z, size, wet = 0, vx = 0) { const d = this.ds[this.di++ % this.nD]; d.life = d.max = 0.55 + 0.4 * Math.random(); d.x = x; d.y = y; d.z = z; d.vx = vx; d.vy = (0.5 + 0.9 * Math.random()) * (1 + wet); d.s = size * (0.7 + 0.6 * Math.random()); d.wet = wet; d.sd = Math.random(); }
    set(k) { this.k = k; if (k > 0.002) this.on = true; }
    stop() { this.k = 0; this.on = false; this.lines.visible = this.leaf.visible = this.dust.visible = false; for (const d of this.ds) d.life = 0; }
    /* from = the points the leaves trail behind (world), v = speed in m/s */
    update(dt, v, from) {
      if (!this.on) return; const a = this.app, u = this.lineMat.uniforms, M = this.mat.uniforms; this.run += v * dt; u.run.value = this.run; u.x.value = a.camX; u.k.value = this.k; u.W.value = a.halfW; u.H.value = a.viewH * 0.72; this.lines.visible = this.k > 0.03;
      M.amt.value = Math.min(0.13, (this.k * v * 0.0105) / (a.halfW * 2) * 1.6) * (a.portrait ? 1.35 : 1); M.hz.value = a.horizon * 0.5 + 0.5; M.t.value = (this.run * 7) % 50;
      this.leaf.visible = this.k > 0.05; if (this.leaf.visible) { this.lf.forEach((l, i) => { l.u += dt * l.sp * (0.25 + v * 0.075); if (l.u > 1) { l.u -= 1; l.h = Math.random(); l.r = Math.random() * 6.28; } const f = from[Math.min(from.length - 1, l.w)], d = 0.25 + l.u * (3.2 + v * 0.34), r = (0.18 + l.u * 0.85) * f.size, t = l.r + l.u * 9 * l.v; l.a += dt * (4 + v); this.e.set(l.a, l.a * 0.7 + l.r, l.a * 1.3); const s = l.s * (1 + 0.5 * f.size) * clamp(l.u * 8) * clamp((1 - l.u) * 4) * clamp(this.k * 2); this.m.compose(this.p.set(f.x - d, f.y + (l.h * 0.9 - 0.2) * f.size + Math.sin(t) * r * 0.6 + l.u * 0.25, f.z + Math.cos(t) * r), this.q.setFromEuler(this.e), this.s.setScalar(s)); this.leaf.setMatrixAt(i, this.m); }); this.leaf.instanceMatrix.needsUpdate = true; }
      let any = false; this.ds.forEach((d, i) => { const o = i * 4; if (d.life > 0) { any = true; d.life -= dt; d.x += d.vx * dt; d.vx = damp(d.vx, 0, 3, dt); d.y += d.vy * dt; d.vy -= (d.wet ? 5 : 0.6) * dt; const t = 1 - Math.max(0, d.life) / d.max; this.dp[o] = d.x; this.dp[o + 1] = d.y; this.dp[o + 2] = d.z; this.dp[o + 3] = d.s * (0.5 + 1.6 * Math.sqrt(t)); this.dq[o] = Math.min(1, t * 9) * (1 - t) * (1 - t * 0.4); this.dq[o + 1] = d.wet; this.dq[o + 2] = d.sd; } else { this.dp[o + 3] = 0; this.dq[o] = 0; } }); this.dust.visible = any; if (any) this.dAt.needsUpdate = this.dBt.needsUpdate = true;
      if (this.k < 0.002 && !any) this.stop();
    }
    /* the blurred picture. Only used while something is fast */
    blur(a) { const M = this.mat.uniforms; if (M.amt.value < 0.0008) return a.main.texture; M.m.value = a.main.texture; a.draw(this.mat, this.rt); return this.rt.texture; }
  };
})((window.Kwento = window.Kwento || {}));
