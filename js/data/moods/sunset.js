/* The sunset of the last scene. Loaded only when world.prepareMood('sunset') is called.
   Every value below is a row of five numbers (or colours): at k = 0, .3, .52, .72 and 1. In between they are mixed along a smooth curve.
   world.sunset(k) only copies numbers. The sun goes down behind the same ridge line in every screen shape. */
(function (K) {
  'use strict';
  const T = THREE, { clamp, lerp, smooth } = K, STOPS = [0, 0.3, 0.52, 0.72, 1];
  const RISE = 0.29, FALL = 0.58; // the sun: this high above the ridge at k 0, and how far it travels (half screens)

  const ROWS = {
    // sky: at the horizon, in the middle, on top, around the sun, bright and dark side of the clouds, the sun itself
    low: [[1.12, 0.62, 0.25], [1.16, 0.48, 0.15], [1.10, 0.33, 0.095], [0.80, 0.215, 0.080], [0.40, 0.135, 0.075]],
    mid: [[0.64, 0.50, 0.40], [0.74, 0.41, 0.25], [0.74, 0.27, 0.165], [0.35, 0.135, 0.150], [0.066, 0.058, 0.118]],
    top: [[0.165, 0.240, 0.365], [0.160, 0.175, 0.280], [0.140, 0.102, 0.190], [0.064, 0.058, 0.135], [0.013, 0.025, 0.064]],
    glow: [[0.85, 0.46, 0.17], [0.95, 0.40, 0.11], [0.95, 0.27, 0.065], [0.42, 0.105, 0.040], [0.075, 0.026, 0.018]],
    lit: [[1.30, 0.92, 0.56], [1.45, 0.74, 0.32], [1.55, 0.47, 0.17], [0.95, 0.225, 0.150], [0.115, 0.070, 0.110]],
    dim: [[0.44, 0.35, 0.35], [0.38, 0.23, 0.25], [0.25, 0.115, 0.155], [0.090, 0.058, 0.110], [0.019, 0.022, 0.048]],
    sun1: [[6.4, 3.0, 0.82], [5.2, 1.55, 0.22], [4.0, 0.72, 0.060], [3.0, 0.42, 0.035], [2.4, 0.30, 0.03]],
    // far ridge, haze at its foot, near hills
    mHi: [[0.300, 0.190, 0.190], [0.240, 0.130, 0.150], [0.150, 0.070, 0.105], [0.062, 0.038, 0.078], [0.017, 0.020, 0.046]],
    mLo: [[0.86, 0.50, 0.25], [0.80, 0.37, 0.17], [0.62, 0.22, 0.115], [0.30, 0.115, 0.095], [0.085, 0.052, 0.072]],
    mSnow: [[0.200, 0.110, 0.080], [0.150, 0.070, 0.065], [0.080, 0.036, 0.050], [0.030, 0.019, 0.036], [0.008, 0.010, 0.022]],
    haze: [[0.80, 0.49, 0.27], [0.74, 0.37, 0.19], [0.54, 0.22, 0.145], [0.235, 0.115, 0.125], [0.052, 0.046, 0.082]],
    // trees keep their own autumn leaves (own), then turn into dark shapes with a thin bright edge
    own: [[0.62, 0.56, 0.48], [0.46, 0.37, 0.31], [0.225, 0.155, 0.150], [0.075, 0.053, 0.072], [0.021, 0.021, 0.034]],
    tLo: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0.003, 0.003, 0.006], [0.004, 0.005, 0.010]],
    tHi: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0.004, 0.005, 0.010]],
    tHi2: [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0.004, 0.005, 0.010]],
    tBark: [[0.62, 0.45, 0.32], [0.44, 0.29, 0.21], [0.22, 0.135, 0.125], [0.080, 0.058, 0.078], [0.026, 0.027, 0.042]],
    tRim: [[0.85, 0.46, 0.17], [0.85, 0.35, 0.10], [0.62, 0.19, 0.060], [0.17, 0.060, 0.045], [0.030, 0.022, 0.030]],
    gLo: [[0.050, 0.028, 0.011], [0.038, 0.020, 0.009], [0.020, 0.010, 0.008], [0.009, 0.007, 0.010], [0.004, 0.005, 0.009]],
    gHi: [[0.36, 0.205, 0.066], [0.27, 0.135, 0.046], [0.140, 0.063, 0.036], [0.050, 0.030, 0.034], [0.015, 0.016, 0.026]],
    gSpot: [[0.50, 0.17, 0.045], [0.38, 0.115, 0.034], [0.190, 0.056, 0.030], [0.060, 0.028, 0.030], [0.016, 0.014, 0.022]],
    rLo: [[0.030, 0.017, 0.007], [0.022, 0.012, 0.006], [0.012, 0.007, 0.006], [0.006, 0.005, 0.007], [0.003, 0.004, 0.007]],
    rLo2: [[0.075, 0.042, 0.015], [0.055, 0.028, 0.012], [0.028, 0.014, 0.010], [0.012, 0.009, 0.012], [0.006, 0.007, 0.012]],
    rHi: [[0.24, 0.140, 0.046], [0.19, 0.095, 0.034], [0.095, 0.044, 0.026], [0.036, 0.023, 0.028], [0.016, 0.017, 0.026]],
    rHi2: [[0.66, 0.40, 0.145], [0.56, 0.28, 0.095], [0.29, 0.125, 0.062], [0.090, 0.050, 0.055], [0.034, 0.035, 0.052]],
    rTip: [[0.80, 0.46, 0.17], [0.80, 0.36, 0.11], [0.55, 0.19, 0.07], [0.16, 0.070, 0.055], [0.046, 0.038, 0.052]],
    // water: its own dark colour, light inside, the path of the sun
    deep: [[0.016, 0.017, 0.017], [0.013, 0.012, 0.015], [0.009, 0.009, 0.015], [0.005, 0.007, 0.014], [0.003, 0.006, 0.013]],
    scat: [[0.050, 0.038, 0.026], [0.038, 0.025, 0.023], [0.022, 0.015, 0.022], [0.011, 0.011, 0.022], [0.006, 0.010, 0.021]],
    glit: [[1.0, 0.66, 0.30], [1.0, 0.50, 0.17], [1.0, 0.34, 0.09], [0.9, 0.25, 0.07], [0.8, 0.22, 0.07]],
    gliA: [2.4, 2.7, 1.5, 0, 0], mist: [[0.85, 0.50, 0.26], [0.78, 0.37, 0.18], [0.55, 0.21, 0.14], [0.22, 0.115, 0.130], [0.066, 0.062, 0.105]], mistA: [0.10, 0.12, 0.18, 0.30, 0.42], calm: [0.52, 0.48, 0.42, 0.36, 0.30],
    // lamps: off, then on. The light on wood and people near them follows
    lamp: [[0.95, 0.70, 0.42], [1.15, 0.72, 0.36], [2.70, 1.35, 0.46], [4.20, 1.95, 0.64], [4.60, 2.10, 0.68]], lampE: [[0, 0, 0], [0.10, 0.05, 0.02], [1.30, 0.62, 0.21], [3.10, 1.45, 0.48], [4.20, 1.95, 0.66]], lampFill: [0, 0.03, 0.30, 0.80, 1],
    // light on people and wood: the sun from behind, soft light from the front, light from the sky
    sun: [[1.0, 0.70, 0.39], [1.0, 0.53, 0.22], [1.0, 0.37, 0.135], [1.0, 0.37, 0.24], [0.72, 0.50, 0.62]], sunI: [4.6, 4.3, 3.1, 1.15, 0.65], shadow: [1, 1, 0.80, 0.22, 0],
    fill: [[1.0, 0.86, 0.76], [1.0, 0.80, 0.70], [0.98, 0.72, 0.70], [0.70, 0.63, 0.86], [0.48, 0.57, 0.93]], fillI: [1.35, 1.30, 1.15, 0.98, 0.90], envI: [0.46, 0.42, 0.36, 0.30, 0.25], keyY: [0.300, 0.215, 0.165, 0.180, 0.240],
    // film
    expo: [0.88, 0.90, 0.98, 1.14, 1.42], bloom: [[0.10, 0.15, 0.24], [0.10, 0.16, 0.24], [0.11, 0.18, 0.15], [0.14, 0.24, 0.03], [0.18, 0.30, 0]], rays: [[1.0, 0.70, 0.40], [1.0, 0.56, 0.26], [1.0, 0.44, 0.18], [1.0, 0.40, 0.18], [1.0, 0.40, 0.18]],
    sat: [1.05, 1.06, 1.06, 1.04, 1.02], con: [0.20, 0.20, 0.19, 0.16, 0.13], vig: [0.46, 0.46, 0.48, 0.50, 0.50], lift: [[0.008, 0.005, 0.014], [0.009, 0.005, 0.017], [0.009, 0.006, 0.021], [0.007, 0.007, 0.022], [0.005, 0.008, 0.021]], gain: [[1, 1, 0.99], [1, 0.995, 1], [1, 0.99, 1.02], [0.995, 0.995, 1.03], [0.985, 1, 1.03]],
    bright: [[1.10, 2.6], [1.10, 2.6], [1.0, 2.3], [0.80, 1.9], [0.62, 1.5]], stars: [0, 0, 0, 0.10, 0.85], thin: [1.7, 1.8, 1.9, 1.8, 1.5], night: [0, 0.05, 0.25, 0.6, 0.85], air: [0.92, 0.92, 0.90, 0.88, 0.86],
  };
  const KEEP = { sunAt: [0.30, 0.44, 0.12, 0.44], key: [0.3, 0.3, -0.9], snow: 0, warm: 1, leaves: 14, sink: 0.62, sway: 0.42, cum: 0, disc: 1, rimD: [0.010, 0.010], gSnow: [1, 1, 1], gShade: [1, 1, 1], gK: 0, mLine: 9, rFrost: [1, 1, 1], frost: 0, keep: 1, bend: 1, gliK: 420, spark: 0, reflect: [1, 1, 1], dusk: 0, starCut: [0.36, 0.42], streak: 1, shadowOff: 0.045 };

  // the ridge: height above the horizon, q = sideways distance from the sun, both in half screens. The same words in both languages, because the sun has to know how high the ridge is
  const RIDGE = `float ridge(float q){ return .085+.34*exp(-1.75*sqrt((q+1.12)*(q+1.12)+.0025))+.075*exp(-pow((q+.52)*3.4,2.))+.10*exp(-pow((q-.80)*1.9,2.))+.0075*sin(q*9.1+1.2)+.0055*sin(q*21.7+.4)+.0035*sin(q*47.+2.)+.0018*sin(q*113.)+.0010*sin(q*231.+1.); }`;
  const ridge0 = 0.085 + 0.34 * Math.exp(-1.75 * Math.sqrt(1.12 * 1.12 + 0.0025)) + 0.075 * Math.exp(-((0.52 * 3.4) ** 2)) + 0.10 * Math.exp(-((0.80 * 1.9) ** 2)) + 0.0075 * Math.sin(1.2) + 0.0055 * Math.sin(0.4) + 0.0035 * Math.sin(2) + 0.0010 * Math.sin(1);

  const SKY = (help) => `uniform sampler2D map; uniform float uT,uX,uAsp,uH,uThin,uShift,uDisc; uniform vec2 uSun; uniform vec3 sLow,sMid,sTop,sGlow,sLit,sDim,sDisc,mLo,mHi,mSnow; varying vec2 vP; ${K.NOISE} ${help} ${RIDGE}
    void main(){ float y=(vP.y-uH)*.5, up=clamp(y,0.,1.), h=vP.y-uH; vec2 d=(vP-uSun)*vec2(uAsp,1.); float r=length(d), q=d.x, side=exp(-q*q*.45);
      vec3 c=mix(sLow,sMid,smoothstep(0.,.19,up)); c=mix(c,sTop,smoothstep(.08,.45,up)); c*=mix(vec3(.74,.82,1.06),vec3(1.),side);
      float k=thin(y), near=exp(-r*.95); c=mix(c,sLit*(.34+1.05*near),smoothstep(.02,.44,k)*.72); c=mix(c,sDim*(1.+.8*near),smoothstep(.02,.40,-k)*.52);
      c+=sGlow*(exp(-r*1.7)*.36+exp(-r*5.)*.50+exp(-r*15.)*.45);
      float R=length(d*vec2(1.,1.06))/mix(.060,.078,step(.8,uAsp)); c=mix(c,sDisc*(.66+.34*sqrt(max(1.-R*R,0.))),smoothstep(1.025,.975,R)*uDisc*(1.-.30*smoothstep(.05,.45,k)));
      // far ridge and near hills, with the light of the sun running over their edge
      float z=q*mix(1.45,1.,step(.8,uAsp)), a=h-ridge(z), e=clamp(fwidth(a),.0008,.02); vec3 veil=sGlow*(exp(-r*7.)*.42+exp(-r*2.2)*.10);
      vec3 m=mix(mLo,mHi,smoothstep(.0,.20,h))*(.90+.20*vn(vec2(z*13.,h*34.))); c=mix(c,m+veil,smoothstep(e*.7,-e*.7,a));
      float b=h-(.052+.026*sin(z*2.3+.8)+.011*sin(z*6.1)+.0045*sin(z*17.+1.)+.0045*vn(vec2(z*150.,3.))), f=clamp(fwidth(b),.0008,.02); c=mix(c,mix(mLo*.92,mSnow,smoothstep(-.01,.085,h))+veil*.7,smoothstep(f*.7,-f*.7,b));
      gl_FragColor=vec4(c,1.); }`;

  // light of the whole sky at three moments; in between two of them are mixed on the graphics card
  const s7 = (y) => smooth(0, 0.7, y), ENV = [
    { env: (y, g) => [lerp(1.10, 0.36, s7(y)) + 2.0 * g, lerp(0.70, 0.37, s7(y)) + 1.2 * g, lerp(0.44, 0.47, s7(y)) + 0.50 * g], ground: [0.20, 0.135, 0.085] },
    { env: (y, g) => [lerp(1.00, 0.24, s7(y)) + 1.7 * g, lerp(0.44, 0.19, s7(y)) + 0.68 * g, lerp(0.28, 0.32, s7(y)) + 0.26 * g], ground: [0.115, 0.070, 0.062] },
    { env: (y, g) => [lerp(0.36, 0.060, s7(y)) + 0.30 * g, lerp(0.20, 0.090, s7(y)) + 0.13 * g, lerp(0.21, 0.215, s7(y)) + 0.10 * g], ground: [0.032, 0.036, 0.056] }];

  // smooth curves through the five values that never swing past them
  const list = []; const L = { ...KEEP };
  for (const n in ROWS) { const rows = ROWS[n], many = Array.isArray(rows[0]); if (many) L[n] = rows[0].slice(); else L[n] = rows[0]; for (let c = 0; c < (many ? rows[0].length : 1); c++) { const v = rows.map((r) => (many ? r[c] : r)), s = [], g = []; for (let i = 0; i < 4; i++) s.push((v[i + 1] - v[i]) / (STOPS[i + 1] - STOPS[i])); for (let i = 0; i < 5; i++) { const a = s[i - 1], b = s[i]; g.push(i === 0 || i === 4 || a * b <= 0 ? 0 : (2 * a * b) / (a + b)); } list.push({ n, c: many ? c : -1, v, g }); } }
  K.LOOKS.sunset = L;

  K.sunset = {
    /* everything that has to exist before the scene: sky, three lights of the sky, a small picture to mix them in */
    async make(M, vertex, help) {
      M.sky.sunset = M.coatOf(vertex, SKY(help), { depthWrite: false, depthTest: false }, 'map uT uX uAsp uH uThin uShift uDisc uSun sLow sMid sTop sGlow sLit sDim sDisc mLo mHi mSnow');
      for (let i = 0; i < 3; i++) await M.light('sunset' + i, { ...ENV[i], key: [0.30, 0.16, -0.90] });
      // the mixed light: a cube picture of the same kind as the three it is mixed from (six sides, a few sizes), or the animals would get no sky light
      const src = M.env.sunset0, t = (this.mixed = new T.WebGLCubeRenderTarget(src.mipmaps[0].width, { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, colorSpace: src.colorSpace })); for (const m of src.mipmaps) t.texture.mipmaps.push({ width: m.width, height: m.height }); t.texture.mapping = src.mapping; t.texture.isPMREMTexture = true; M.env.sunset = t.texture;
      this.mixer = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { a: { value: null }, b: { value: null }, k: { value: 0 }, face: { value: 0 }, lod: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform samplerCube a,b; uniform float k,face,lod; varying vec2 u; void main(){ float s=u.x,t=u.y; vec3 d=face<.5?vec3(1.,-t,-s):face<1.5?vec3(-1.,-t,s):face<2.5?vec3(s,1.,t):face<3.5?vec3(s,-1.,-t):face<4.5?vec3(s,-t,1.):vec3(-s,-t,-1.); gl_FragColor=vec4(mix(textureLod(a,d,lod).rgb,textureLod(b,d,lod).rgb,k),1.); }' });
      const q = new T.Mesh(new T.PlaneGeometry(2, 2), this.mixer); q.frustumCulled = false; this.stage = new T.Scene(); this.stage.add(q); this.eye = new T.Camera(); this.kEnv = -1; this.at(M, 0, true);
    },
    /* setMood('sunset') begins at k 0 with new places for the trees */
    start(M) { this.far = null; this.values(0); this.light(M, 0); this.k = 0; return L; },
    values(k) { let i = 0; while (i < 3 && k > STOPS[i + 1]) i++; const a = STOPS[i], w = STOPS[i + 1] - a, t = clamp((k - a) / w), t2 = t * t, t3 = t2 * t, A = 2 * t3 - 3 * t2 + 1, B = (t3 - 2 * t2 + t) * w, C = 3 * t2 - 2 * t3, D = (t3 - t2) * w; for (const o of list) { const x = A * o.v[i] + B * o.g[i] + C * o.v[i + 1] + D * o.g[i + 1]; if (o.c < 0) L[o.n] = x; else L[o.n][o.c] = x; } },
    /* the light of the sky follows in steps too small to see */
    light(M, k) { if (Math.abs(k - this.kEnv) < 0.006 && this.kEnv >= 0 && k > 0 && k < 1) return; if (k === this.kEnv) return; this.kEnv = k; const u = this.mixer.uniforms, late = k > 0.52, r = M.r, old = r.getRenderTarget(); u.a.value = M.env['sunset' + (late ? 1 : 0)]; u.b.value = M.env['sunset' + (late ? 2 : 1)]; u.k.value = late ? smooth(0.52, 1, k) : smooth(0, 0.52, k); const X = this.mixed, N = X.texture.mipmaps.length; for (let l = 0; l < N; l++) for (let f = 0; f < 6; f++) { u.face.value = f; u.lod.value = l; X.viewport.set(0, 0, X.width >> l, X.width >> l); r.setRenderTarget(X, f, l); r.render(this.stage, this.eye); } X.viewport.set(0, 0, X.width, X.width); r.setRenderTarget(old); },
    at(M, k, quiet) { k = clamp(k); this.light(M, k); if (quiet) return; if (k !== this.k) { this.k = k; this.values(k); M.numbers(L); } M.w.mood.k = k; },
    /* after the world has moved: where the horizon and the sun are for this camera, an open view between the trees, the direction of the light */
    tick(M, cam, app) {
      const w = M.w, U = M.U, P = cam.projectionMatrix.elements, V = cam.matrixWorldInverse.elements, C = cam.matrixWorld.elements, asp = U.uAsp.value, at = w.mood.sunAt, phone = asp < 0.8;
      let fx = -C[8], fz = -C[10]; const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n; const vy = V[1] * fx + V[9] * fz, vz = V[2] * fx + V[10] * fz; U.uH.value = (P[5] * vy + P[9] * vz) / -vz; // the horizon, also when the camera looks up or down
      const sx = at[phone ? 2 : 0]; U.uSun.value.set(sx, U.uH.value + ridge0 + RISE - FALL * (this.k || 0));
      const X = cam.position.x; if (this.far == null || Math.abs(this.far - X) > 4) { this.far = X; const gap = phone ? 0.17 : 0.43; M.w.trees.forEach((t) => { const f = P[5] / (cam.position.z - t.position.z), q = (t.position.x - X) * f - sx * asp; t.userData.open = Math.abs(q) < gap + t.scale.x * 0.40 * f; }); }
      for (const t of w.trees) if (t.userData.open) t.visible = false;
      K.SUN.set((sx / P[0]) * 0.5 + 0.55, L.keyY, -0.80).normalize(); // a little more from the side than the disc, so that edges catch the light
      const S = K.SUN; w.sun.position.set(w.focus.x + S.x * 7, 0.7 + S.y * 9, S.z * 7); // at once, not one picture later
    },
  };
})((window.Kwento = window.Kwento || {}));
