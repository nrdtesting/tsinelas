/* The visitor: a worn metal saucer with a shy pilot and a soft pulling light. Everything is made here in code.
   Six drawings: hull, cabin with pilot, glass, small glows, beam, things that float up in the beam.
   Use: const u = await K.Ufo.load(app); app.world.scene.add(u.root); u.set(x,y,z); every frame: u.place(x,y,z); u.beam = 0..1; u.beamTo.set(...); u.update(dt). */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, Q4 = T.Quaternion, { clamp, damp, lerp, smooth, rng } = K, PI = Math.PI, TAU = PI * 2, WATER = -0.46;
  const LAMPS = 36, REP = 4, TEX = 1024, PLAIN = 0.955, MOUTH = -0.62;
  /* ss = smoothstep that may also run backwards; pw = power that never sees a negative number (on thin shapes edge smoothing reads values a little past the edge: 1-y was below 0 there, that gave rows of broken dots); ok = a colour that is always a sane number */
  const SS = 'float ss(float a,float b,float x){ float t=clamp((x-a)/(b-a),0.,1.); return t*t*(3.-2.*t); } float pw(float x,float k){ return pow(max(x,0.),k); } vec3 ok(vec3 c){ return clamp(c,vec3(0.),vec3(40.)); }\n';
  const NOISE = SS + `
    float h21(vec2 p){ p=fract(p*vec2(234.34,435.345)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    float fb(vec2 p){ return .55*vn(p)+.30*vn(p*2.1+vec2(17.1,9.2))+.15*vn(p*4.3+vec2(3.7,5.1)); }`;
  /* How bright each lamp on the rim is: two groups of light that wander around, or all calm, or the two "oops" blinks. */
  const RUN = `uniform float uLT,uOops,uBlink,uCalm; uniform vec3 uCol;
    float run(float p){ float a=.5+.5*cos(6.28318*(p*2.-uLT*.20)), b=.5+.5*cos(6.28318*(p*3.+uLT*.13)+1.7); a*=a; b*=b; float r=.07+1.1*a*a*a+.7*b*b*b*b; r=mix(r,.58+.20*sin(6.28318*p*2.+uLT*1.1),uCalm); return mix(r,uBlink,uOops); }
    vec3 lampC(){ return mix(uCol,vec3(1.,.50,.13),uOops); }`;

  /* ---------- shape helpers ---------- */
  /* Outline of the hull from the glass down to the opening: radius, height, light in the corner (1 open, 0 deep), material of the piece that follows. */
  const deck = (r) => 0.072 + 0.347 * Math.pow(clamp((2.52 - r) / 1.293), 1.16), belly = (r) => -0.118 - 0.292 * Math.pow(clamp((2.56 - r) / 1.12), 0.86);
  const LINE = [
    [0.945, 0.505, 0.35], [0.955, 0.548, 0.9], [1.012, 0.554, 1], [1.036, 0.540, 1], [1.046, 0.468, 0.75], [1.062, 0.450, 0.55], [1.10, 0.442, 0.9], [1.205, 0.425, 1], [1.208, 0.409, 0.35], [1.226, 0.407, 0.35], // collar
    [1.230, deck(1.23), 1], [1.40, deck(1.40), 1], [1.60, deck(1.60), 1], [1.80, deck(1.80), 1], [1.985, deck(1.985), 1], [1.988, deck(1.985) - 0.020, 0.3], [2.012, deck(2.01) - 0.020, 0.35], [2.016, deck(2.016) - 0.008, 0.95], [2.18, deck(2.18) - 0.008, 1], [2.34, deck(2.34) - 0.006, 1], [2.48, deck(2.48) - 0.003, 1], [2.565, 0.056, 1], [2.594, 0.046, 1], [2.600, 0.032, 1], [2.590, 0.020, 0.8], // deck and upper lip
    [2.515, 0.012, 0.35], [2.508, -0.058, 0.3], [2.590, -0.066, 0.75], [2.600, -0.078, 1], [2.592, -0.094, 1], [2.54, -0.112, 1], // lamp channel and lower lip
    [2.36, belly(2.36), 1], [2.16, belly(2.16), 1], [1.965, belly(1.965), 1], [1.955, belly(1.955) + 0.018, 0.35], [1.925, belly(1.94) + 0.018, 0.4], [1.920, belly(1.92) + 0.004, 0.9], [1.74, belly(1.74) + 0.004, 1], [1.56, belly(1.56) + 0.004, 1], [1.445, belly(1.445) + 0.002, 0.9], // belly
    [1.415, -0.418, 0.45], [1.405, -0.492, 0.6], [1.380, -0.512, 0.9], [1.22, -0.546, 1], [1.165, -0.552, 0.7], [1.158, -0.566, 0.5], [1.150, -0.628, 0.8], [1.128, -0.654, 1], [1.03, -0.676, 1], [0.955, -0.680, 1], [0.925, -0.668, 0.9], // vent drum and engine ring
    [0.915, -0.640, 1, 2], [0.800, -0.640, 1, 5], [0.790, -0.668, 1, 5], [0.765, -0.680, 1, 5], [0.690, -0.678, 1, 5], [0.662, -0.655, 1, 5], [0.650, -0.560, 1, 5], [0.622, -0.550, 1, 5], [0.615, -0.470, 1, 4], [0.001, -0.470, 1, 4]]; // glowing ring, throat, shutter
  const LEN = [0]; for (let i = 1; i < LINE.length; i++) LEN.push(LEN[i - 1] + Math.hypot(LINE[i][0] - LINE[i - 1][0], LINE[i][1] - LINE[i - 1][1]));
  const FULL = LEN[LEN.length - 1], vOf = (i) => (LEN[i] / FULL) * PLAIN, lineAt = (r, from) => { for (let i = from; i < LINE.length - 1; i++) { const a = LINE[i], b = LINE[i + 1], lo = Math.min(a[0], b[0]), hi = Math.max(a[0], b[0]); if (r >= lo && r <= hi && hi - lo > 0.03) return vOf(i) + (vOf(i + 1) - vOf(i)) * ((r - a[0]) / (b[0] - a[0])); } return PLAIN; };

  class Shape {
    constructor() { this.p = []; this.n = []; this.uv = []; this.tag = []; this.i = []; this.m = new T.Matrix4(); this.nm = new T.Matrix3(); this.a = new V3(); this.b = new V3(); }
    get count() { return this.p.length / 3; }
    vert(x, y, z, nx, ny, nz, u, v, kind = 0, phase = 0, ao = 1, tint = 0) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, v); this.tag.push(kind, phase, ao, tint); return this.p.length / 3 - 1; }
    /* rows of points joined to a skin; every row has the same number of points */
    grid(first, rows, n) { for (let r = 0; r < rows - 1; r++) for (let k = 0; k < n - 1; k++) { const a = first + r * n + k; this.i.push(a, a + 1, a + n, a + n, a + 1, a + n + 1); } }
    /* part of the hull outline turned around the middle; sharp corners stay sharp */
    hull(from, to, seg) {
      const nor = (i) => { const a = LINE[i], b = LINE[i + 1], x = -(b[1] - a[1]), y = b[0] - a[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
      for (let i = from; i < to; i++) {
        const me = nor(i), mix = (o) => { if (!o || me[0] * o[0] + me[1] * o[1] < 0.80) return me; const x = me[0] + o[0], y = me[1] + o[1], l = Math.hypot(x, y); return [x / l, y / l]; };
        const n0 = mix(i > from ? nor(i - 1) : null), n1 = mix(i < to - 1 ? nor(i + 1) : null), f = this.count, kind = LINE[i][3] || 0;
        for (const [q, n] of [[i, n0], [i + 1, n1]]) for (let k = 0; k <= seg; k++) { const a = (k / seg) * TAU, c = Math.cos(a), s = Math.sin(a), L = LINE[q]; this.vert(L[0] * c, L[1], L[0] * s, n[0] * c, n[1], n[0] * s, (k / seg) * REP, vOf(q), kind, k / seg, L[2]); }
        this.grid(f, 2, seg + 1);
      }
    }
    /* small turned part (profile of [radius, height]) put anywhere with a matrix */
    turn(prof, seg, mat, kind = 0, phase = 0, ao = 1, tint = 0) {
      const nm = this.nm.getNormalMatrix(mat), P = prof.length, f = this.count, e = prof.map((q, i) => { const a = prof[Math.max(0, i - 1)], b = prof[Math.min(P - 1, i + 1)], x = b[1] - a[1], y = -(b[0] - a[0]), l = Math.hypot(x, y) || 1; return [x / l, y / l]; });
      for (let i = 0; i < P; i++) for (let k = 0; k <= seg; k++) { const a = (k / seg) * TAU, c = Math.cos(a), s = Math.sin(a), v = this.a.set(prof[i][0] * c, prof[i][1], prof[i][0] * s).applyMatrix4(mat), n = this.b.set(e[i][0] * c, e[i][1], e[i][0] * s).applyMatrix3(nm).normalize(); this.vert(v.x, v.y, v.z, n.x, n.y, n.z, (k / seg) * 0.4 + phase, 0.968 + 0.02 * (i / P), kind, phase, ao, tint); }
      this.grid(f, P, seg + 1);
    }
    /* round bar along points */
    bar(pts, rad, seg, kind = 0, ao = 1, tint = 0) {
      const f = this.count, d = new V3(), u = new V3(), w = new V3(); pts.forEach((p, i) => { d.subVectors(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)]).normalize(); u.set(0.13, 0.31, 0.94).cross(d).normalize(); w.crossVectors(d, u); const r = typeof rad === 'function' ? rad(i / (pts.length - 1)) : rad; for (let k = 0; k <= seg; k++) { const a = (k / seg) * TAU, c = Math.cos(a), s = Math.sin(a), x = u.x * c + w.x * s, y = u.y * c + w.y * s, z = u.z * c + w.z * s; this.vert(p.x + x * r, p.y + y * r, p.z + z * r, x, y, z, i * 0.03, 0.968 + 0.02 * (k / seg), kind, 0, ao, tint); } }); this.grid(f, pts.length, seg + 1);
    }
    /* a raised plate lying on the deck or the belly */
    plate(a0, a1, r0, r1, h, top, tint, nA = 6, nR = 4) {
      const Y = top ? deck : belly, s = top ? 1 : -1, V = (r) => lineAt(r, top ? 10 : 30), f = this.count, nA1 = nA + 1;
      const row = (r, lift, nx, ny) => { for (let k = 0; k <= nA; k++) { const a = lerp(a0, a1, k / nA), c = Math.cos(a), q = Math.sin(a); this.vert(r * c, Y(r) + s * lift, r * q, nx * c, ny, nx * q, (a / TAU) * REP, V(r), 0, 0, lift > 0 ? 1 : 0.4, tint); } };
      const sl = (Y(r0 + 0.02) - Y(r0)) / 0.02, L = Math.hypot(1, sl), nx = -sl * s / L, ny = s / L; row(r0, -0.004, -0.7, 0.7 * s); row(r0 + 0.004, h, nx, ny); for (let i = 1; i < nR; i++) row(lerp(r0, r1, i / nR), h, nx, ny); row(r1 - 0.004, h, nx, ny); row(r1, -0.004, 0.7, 0.7 * s); this.grid(f, nR + 3, nA1);
      for (const a of [a0, a1]) { const g = this.count, e = a === a0 ? -1 : 1, c = Math.cos(a), q = Math.sin(a); for (const l of [-0.004, h]) for (let i = 0; i <= nR; i++) { const r = lerp(r0, r1, i / nR); this.vert(r * c, Y(r) + s * l, r * q, -q * e, 0, c * e, (a / TAU) * REP, V(r), 0, 0, 0.6, tint); } this.grid(g, 2, nR + 1); }
    }
    /* finished geometry; every triangle is turned so that it faces the way its normals point */
    done(tagName = 'tag') {
      const { p, n, i } = this; for (let t = 0; t < i.length; t += 3) { const a = i[t] * 3, b = i[t + 1] * 3, c = i[t + 2] * 3, ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2]; if ((uy * vz - uz * vy) * (n[a] + n[b] + n[c]) + (uz * vx - ux * vz) * (n[a + 1] + n[b + 1] + n[c + 1]) + (ux * vy - uy * vx) * (n[a + 2] + n[b + 2] + n[c + 2]) < 0) { const q = i[t + 1]; i[t + 1] = i[t + 2]; i[t + 2] = q; } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2)); g.setAttribute(tagName, new T.Float32BufferAttribute(this.tag, 4)); g.setIndex(i); return g;
    }
  }

  /* ---------- the metal: panel lines, rivets, vents, scratches and brushing, drawn once ---------- */
  function metal() {
    const W = TEX, H = TEX, R = rng(41), F = new Float32Array(W * H), id = new Uint8Array(W * H).fill(120), radius = new Float32Array(H);
    for (let y = 0; y < H; y++) { const v = (y / H / PLAIN) * FULL; let i = 0; while (i < LEN.length - 2 && LEN[i + 1] < v) i++; radius[y] = y / H > PLAIN ? 0 : lerp(LINE[i][0], LINE[i + 1][0], clamp((v - LEN[i]) / (LEN[i + 1] - LEN[i]))); }
    const make = (bg) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.fillStyle = bg; x.fillRect(0, 0, W, H); return x; };
    const hi = make('#808080'), ro = make('#6a6a6a'), di = make('#fff'), MY = (H * PLAIN) / FULL, mx = (y) => (W * REP) / (TAU * Math.max(0.5, radius[clamp(Math.round(y), 0, H - 1)])); // pixels per metre
    const Y = (r, from) => lineAt(r, from) * H, both = (f) => { f(0); f(-W); f(W); };
    const seam = (x0, y0, x1, y1, w = 1.7) => both((o) => { for (const [c, col, k] of [[hi, '#1c1c1c', 1], [di, 'rgba(0,0,0,.72)', 1], [di, 'rgba(0,0,0,.10)', 5], [ro, 'rgba(210,210,210,.30)', 4]]) { c.strokeStyle = col; c.lineWidth = w * k; c.beginPath(); c.moveTo(x0 + o, y0); c.lineTo(x1 + o, y1); c.stroke(); } });
    const rivet = (x, y, m = 0.0075) => { const rx = m * mx(y), ry = m * MY; both((o) => { if (x + o < -9 || x + o > W + 9) return; di.fillStyle = 'rgba(0,0,0,.30)'; di.beginPath(); di.ellipse(x + o, y, rx * 1.55, ry * 1.55, 0, 0, TAU); di.fill(); di.fillStyle = 'rgba(255,255,255,.8)'; di.beginPath(); di.ellipse(x + o, y, rx, ry, 0, 0, TAU); di.fill(); hi.fillStyle = '#b4b4b4'; hi.beginPath(); hi.ellipse(x + o, y, rx, ry, 0, 0, TAU); hi.fill(); hi.fillStyle = '#dedede'; hi.beginPath(); hi.ellipse(x + o, y, rx * 0.5, ry * 0.5, 0, 0, TAU); hi.fill(); ro.fillStyle = 'rgba(60,60,60,.6)'; ro.beginPath(); ro.ellipse(x + o, y, rx, ry, 0, 0, TAU); ro.fill(); }); };
    const slot = (x, y, w, h) => both((o) => { hi.fillStyle = '#0c0c0c'; di.fillStyle = 'rgba(0,0,0,.88)'; for (const c of [hi, di]) { c.beginPath(); c.roundRect(x + o, y, w, h, Math.min(w, h) / 2); c.fill(); } hi.strokeStyle = '#a4a4a4'; hi.lineWidth = 1; hi.beginPath(); hi.roundRect(x + o - 1, y - 1, w + 2, h + 2, Math.min(w, h) / 2); hi.stroke(); });
    // bands of sheet metal: [first radius, last radius, search from outline point, panels per quarter, rivets?]
    const bands = [[1.235, 1.60, 10, 3, 1], [1.60, 1.98, 11, 4, 1], [2.02, 2.34, 17, 5, 1], [2.34, 2.56, 18, 3, 0], [2.53, 2.16, 30, 4, 1], [2.16, 1.968, 31, 6, 0], [1.918, 1.56, 36, 5, 1], [1.56, 1.45, 37, 3, 0], [1.378, 1.225, 42, 4, 1], [1.125, 0.96, 47, 5, 1]];
    for (const [r0, r1, from, n, riv] of bands) {
      const y0 = Y(r0, from), y1 = Y(r1, from), w = W / n, sh = R() * w; seam(0, y1, W, y1, 1.5);
      const cuts = Array.from({ length: n }, (_, i) => sh + i * w + (R() - 0.5) * w * 0.34);
      cuts.forEach((x, i) => { const nx = i < n - 1 ? cuts[i + 1] : cuts[0] + W, k = 40 + Math.floor(R() * 200), bulge = (R() - 0.35) * 0.9, split = riv && R() < 0.35 ? lerp(y0, y1, 0.4 + 0.2 * R()) : 0; seam(x, y0, x, y1); if (split) seam(x, split, nx, split, 1.3);
        for (let y = Math.max(0, Math.floor(y0)); y < Math.min(H, y1); y++) for (let q = Math.floor(x); q < nx; q++) { const o = y * W + ((q % W) + W) % W, second = split && y > split; id[o] = second ? (k * 7) % 255 : k; const a = (q - x) / (nx - x), b = (y - y0) / (y1 - y0); F[o] += bulge * 16 * a * (1 - a) * b * (1 - b); }
        if (riv) { const m = mx((y0 + y1) / 2), st = 0.062; for (const e of [y0 + 0.022 * MY, y1 - 0.022 * MY]) { const l = nx - x, c = Math.max(2, Math.round(l / (st * mx(e)))); for (let j = 0; j <= c; j++) rivet(x + 0.022 * m + ((l - 0.044 * m) * j) / c, e); } const hgt = y1 - y0 - 0.044 * MY, c = Math.max(1, Math.round(hgt / (st * MY))); for (let j = 1; j < c; j++) { const yy = y0 + 0.022 * MY + (hgt * j) / c; rivet(x + 0.022 * mx(yy), yy); rivet(nx - 0.022 * mx(yy), yy); } }
        else for (const [a, b] of [[0.06, 0.2], [0.94, 0.2], [0.06, 0.8], [0.94, 0.8]]) rivet(lerp(x, nx, a), lerp(y0, y1, b), 0.009); });
    }
    // vents: collar, drum, and small groups in the sheet metal
    const row = (i0, n, wide, k0, k1) => { const a = vOf(i0) * H, b = vOf(i0 + 1) * H, w = W / n; for (let i = 0; i < n; i++) if (i % 8 !== 7) slot(i * w + w * (0.5 - wide / 2), lerp(a, b, k0), w * wide, (b - a) * (k1 - k0)); };
    row(3, 24, 0.34, 0.22, 0.86); row(40, 40, 0.42, 0.10, 0.92); row(45, 16, 0.55, 0.30, 0.72);
    const group = (r, from, u, n, wm, hm) => { const y = Y(r, from), m = mx(y); for (let i = 0; i < n; i++) slot(u * W, y + i * hm * 2.1 * MY, wm * m, hm * MY); }; group(1.42, 11, 0.62, 6, 0.16, 0.012); group(2.08, 17, 0.17, 4, 0.20, 0.010); group(1.80, 36, 0.40, 6, 0.18, 0.012); group(2.36, 30, 0.78, 3, 0.24, 0.011);
    // round service caps
    for (const [r, from, u, s] of [[1.86, 12, 0.36, 0.055], [2.24, 17, 0.71, 0.040], [1.70, 36, 0.86, 0.060], [2.30, 30, 0.33, 0.045]]) { const y = Y(r, from), m = mx(y), x = u * W; for (const [c, col] of [[hi, '#303030'], [di, 'rgba(0,0,0,.6)']]) { c.strokeStyle = col; c.lineWidth = 1.6; c.beginPath(); c.ellipse(x, y, s * m, s * MY, 0, 0, TAU); c.stroke(); } for (let i = 0; i < 6; i++) rivet(x + Math.cos((i * TAU) / 6) * s * 0.72 * m, y + Math.sin((i * TAU) / 6) * s * 0.72 * MY, 0.006); }
    // scratches, scuffs and worn edges
    for (let i = 0; i < 620; i++) { const x = R() * W, y = R() * H, l = 6 + 60 * R() * R(), a = (R() - 0.5) * (R() < 0.75 ? 0.5 : 2.6), dx = Math.cos(a) * l, dy = Math.sin(a) * l, k = R(); hi.strokeStyle = `rgba(60,60,60,${0.10 + 0.22 * k})`; hi.lineWidth = 0.7 + 0.5 * R(); hi.beginPath(); hi.moveTo(x, y); hi.lineTo(x + dx, y + dy); hi.stroke(); ro.strokeStyle = `rgba(${k > 0.5 ? '40,40,40' : '190,190,190'},${0.15 + 0.35 * R()})`; ro.lineWidth = 0.8 + R(); ro.beginPath(); ro.moveTo(x, y); ro.lineTo(x + dx, y + dy); ro.stroke(); }
    for (let i = 0; i < 90; i++) { const x = R() * W, y = R() * H, s = 10 + 46 * R(), g = ro.createRadialGradient(x, y, 0, x, y, s), c = R() < 0.5 ? '205,205,205' : '60,60,60'; g.addColorStop(0, `rgba(${c},${0.10 + 0.22 * R()})`); g.addColorStop(1, `rgba(${c},0)`); ro.fillStyle = g; ro.fillRect(x - s, y - s, 2 * s, 2 * s); }
    // put together: normal picture and data picture (which panel, roughness, dirt)
    const A = hi.getImageData(0, 0, W, H).data, B = ro.getImageData(0, 0, W, H).data, C = di.getImageData(0, 0, W, H).data, line = new Float32Array(H), long = new Float32Array(W); let q = 0; for (let y = 0; y < H; y++) line[y] = q = q * 0.35 + (R() - 0.5); q = 0; for (let x = 0; x < W; x++) long[x] = q = q * 0.9 + (R() - 0.5) * 0.4;
    for (let i = 0; i < W * H; i++) F[i] += (A[i * 4] - 128) * 0.030;
    const N = new Uint8Array(W * H * 4), D = new Uint8Array(W * H * 4);
    for (let y = 0, i = 0; y < H; y++) { const up = y ? -W : 0, dn = y < H - 1 ? W : 0, br = line[y]; for (let x = 0; x < W; x++, i++) { const l = x ? i - 1 : i + W - 1, r = x < W - 1 ? i + 1 : i - W + 1, gx = (F[l] - F[r]) * 0.42, gy = (F[i + up] - F[i + dn]) * 0.42 + br * 0.045, k = 1 / Math.sqrt(gx * gx + gy * gy + 1), o = i * 4; N[o] = 127.5 + 127.5 * gx * k; N[o + 1] = 127.5 + 127.5 * gy * k; N[o + 2] = 127.5 + 127.5 * k; N[o + 3] = 255; D[o] = id[i]; D[o + 1] = clamp(B[o] + br * 26 + long[(x * 3 + y * 7) % W] * 10, 20, 245); D[o + 2] = C[o]; D[o + 3] = 255; } }
    const tex = (d) => { const t = new T.DataTexture(d, W, H, T.RGBAFormat); t.wrapS = T.RepeatWrapping; t.wrapT = T.ClampToEdgeWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t; };
    return { normal: tex(N), data: tex(D) };
  }

  /* ---------- hull ---------- */
  const domeAt = (e, k = 1) => [0.950 * k * Math.pow(Math.cos(e), 0.94), 0.535 + 0.765 * k * Math.sin(e)]; // glass outline: angle from the floor
  const PODS = [PI / 2, PI / 2 + TAU / 3, PI / 2 - TAU / 3].map((a) => new V3(Math.cos(a) * 1.70, belly(1.70) - 0.030, Math.sin(a) * 1.70));
  function hullShape() {
    const s = new Shape(), m = new T.Matrix4(), X = new V3(), Y = new V3(), Z = new V3(); s.hull(0, 9, 42); s.hull(9, 39, 64); s.hull(39, LINE.length - 1, 42);
    for (let i = 0; i < LAMPS; i++) { // lamps in the rim: a metal frame and a glass lens
      const a = ((i + 0.5) / LAMPS) * TAU; Y.set(Math.cos(a), 0, Math.sin(a)); X.set(-Y.z, 0, Y.x); Z.set(0, 1, 0); m.makeBasis(X.clone().multiplyScalar(1.75), Y, Z).setPosition(Y.x * 2.508, -0.023, Y.z * 2.508);
      s.turn([[0.037, 0.024], [0.036, 0.043], [0.028, 0.040]].reverse(), 9, m, 0, 0, 0.8, 0.5); s.turn([[0.0005, 0.049], [0.018, 0.044], [0.029, 0.032]].reverse(), 9, m, 1, (i + 0.5) / LAMPS);
    }
    for (let i = 0; i < 6; i++) { const a = PI / 2 + ((i + 0.5) * TAU) / 6, pts = []; for (let k = 0; k <= 9; k++) { const [r, y] = domeAt((k / 9) * 1.40, 1.006); pts.push(new V3(Math.cos(a) * r, y, Math.sin(a) * r)); } s.bar(pts, (t) => 0.017 - 0.006 * t, 5, 0, 0.9, 0.4); } // frame of the dome
    m.makeTranslation(0, 1.283, 0); s.turn([[0.155, 0], [0.158, 0.012], [0.140, 0.028], [0.060, 0.042], [0.052, 0.070], [0.030, 0.082], [0.001, 0.085]], 14, m, 0, 0, 1, 0.4);
    for (const p of PODS) { m.makeRotationX(PI).setPosition(p.x, p.y + 0.02, p.z); s.turn([[0.135, 0], [0.130, 0.035], [0.105, 0.062], [0.088, 0.066], [0.082, 0.052]], 16, m, 0, 0, 0.95, 0.3); s.turn([[0.082, 0.052], [0.050, 0.064], [0.001, 0.069]], 12, m, 3); }
    // hatch, repaired places, grab handles and two aerials: what makes one side different from the other
    s.plate(0.62, 0.98, 1.36, 1.82, 0.010, true, 0.55); s.plate(1.86, 2.06, 2.06, 2.30, 0.006, true, -0.9, 4, 3); s.plate(2.42, 2.75, 1.30, 1.56, 0.006, true, 0.9, 4, 3); s.plate(1.18, 1.40, 2.02, 2.38, 0.006, false, -0.8, 4, 4); s.plate(4.2, 4.6, 1.4, 1.8, 0.010, true, -0.5, 5, 3);
    const grab = (a, r0, r1) => { const c = Math.cos(a), q = Math.sin(a), P = (r, h) => new V3(c * r, deck(r) + h, q * r); s.bar([P(r0, -0.01), P(r0, 0.035), P(r0 + 0.02, 0.05), P(r1 - 0.02, 0.05), P(r1, 0.035), P(r1, -0.01)], 0.0085, 5, 0, 0.9, 0.6); }; grab(0.56, 1.45, 1.72); grab(1.04, 1.45, 1.72);
    const mast = (a, r, h, lean) => { const c = Math.cos(a), q = Math.sin(a), y = deck(r); s.bar([0, 0.15, 0.5, 1].map((t) => new V3(c * (r + lean * h * t * t), y + h * t, q * (r + lean * h * t * t))), (t) => 0.013 - 0.009 * t, 5, 0, 1, 0.2); m.makeTranslation(c * r, y - 0.01, q * r); s.turn([[0.050, 0], [0.048, 0.022], [0.026, 0.034], [0.016, 0.060]], 10, m, 0, 0, 0.9, -0.3); m.makeTranslation(c * (r + lean * h), y + h, q * (r + lean * h)); s.turn([[0.001, -0.016], [0.013, -0.009], [0.013, 0.009], [0.001, 0.016]], 7, m, 0, 0, 1, 0.8); }; mast(2.62, 1.42, 0.62, 0.22); mast(2.86, 1.52, 0.36, 0.30);
    return s.done();
  }
  function hullPaint(U, tex) {
    const m = new T.MeshStandardMaterial({ color: 0xffffff, metalness: 0.88, roughness: 1, roughnessMap: tex.data, normalMap: tex.normal, normalScale: new T.Vector2(0.9, 0.9) });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tag; varying vec4 vTag; varying vec3 vO,vON;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTag=tag; vO=position; vON=normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vTag; varying vec3 vO,vON; uniform float uT,uRing,uOpen,uLand,uBeam; ${NOISE} ${RUN}`)
        .replace('#include <color_fragment>', `
          float kind=floor(vTag.x+.5), rr=length(vO.xz), ang=atan(vO.z,vO.x+1e-5)/6.28318, low=step(vO.y,-.02); vec3 D=texture2D(roughnessMap,vRoughnessMapUv).rgb;
          float pid=h21(vec2(floor(D.r*255.+.5),floor(fract(ang)*4.)+low*9.)), hue=fract(pid*7.13), big=fb(vO.xz*1.35+vO.y*2.+3.), fine=fb(vO.xz*vec2(6.,6.)+vO.y*9.);
          float runs=vn(vec2(ang*170.,rr*1.6))*vn(vec2(ang*61.+9.,rr*.9+4.));                                                                                           // dirt that ran down over the years
          vec3 c=vec3(.385,.388,.384)*(1.+.46*(pid-.5))*mix(vec3(1.),mix(vec3(1.05,1.,.92),vec3(.94,.99,1.05),step(.5,hue)),abs(hue-.5)*1.5);
          c*=1.+vTag.w*vec3(.16,.15,.13); c*=mix(vec3(1.),vec3(.66,.62,.57),step(.86,fract(pid*3.71))); c*=mix(1.,1.18,step(.90,fract(pid*5.37))); c=mix(c,c*vec3(.70,.64,.56),ss(.40,.74,big)*.80); c=mix(c,c*vec3(.55,.50,.45),ss(.18,.55,runs)*.80); c*=.90+.2*fine;
          float hot=low*ss(1.55,1.02,rr)*step(kind,.5); c=mix(c,c*mix(vec3(1.12,.92,.66),vec3(.74,.80,1.04),ss(1.32,1.12,rr)+.3*(big-.5)),hot*.55);           // steel that got hot shows straw and blue colours
          float grime=clamp(mix(1.,D.b,.92)*mix(.45,1.,ss(.2,1.,vTag.z)),0.,1.); diffuseColor.rgb=c*mix(.26,1.,grime);
          if(kind==1.||kind==3.) diffuseColor.rgb=vec3(.07,.065,.055); if(kind==4.||kind==5.) diffuseColor.rgb*=.5;`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(.20+D.g*.72+.26*(big-.45)+.22*ss(.2,.6,runs)+.25*(1.-grime)+.10*(pid-.5),.20,1.); if(kind==1.||kind==3.) roughnessFactor=.12;')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=metalness*mix(.55,1.,grime)*(1.-.35*ss(.42,.80,big)); if(kind==1.||kind==3.) metalnessFactor=0.;')
        .replace('#include <emissivemap_fragment>', `
          { vec3 on=normalize(vON), glow=vec3(0.); float ao=vTag.z;
            if(rr>1.55&&kind<.5){ float ce=ang*36.; vec3 L=vec3(0.); for(int j=-1;j<2;j++){ float p=(floor(ce)+float(j)+.5)/36.; vec3 d=vec3(cos(p*6.28318)*2.585,-.023,sin(p*6.28318)*2.585)-vO; float q=dot(d,d); L+=run(p)*(.35+.65*max(0.,dot(on,d)/sqrt(q+.0001)))/(1.+q*70.); } glow+=L*lampC()*1.25; }   // the lamps light the metal next to them
            if(vO.y<-.10&&kind!=2.&&kind!=4.){ vec3 d=vec3(vO.x,0.,vO.z)*(.86/max(rr,.01))+vec3(0.,-.70,0.)-vO; float q=dot(d,d); glow+=uCol*uRing*(.30+.70*max(0.,dot(on,d)/sqrt(q+.0001)))*.42/(1.+q*11.); glow+=uCol*uBeam*.10*max(0.,-on.y); }
            totalEmissiveRadiance=diffuseColor.rgb*glow*ao;
            float nv=max(0.,dot(normalize(vViewPosition),normal));
            if(kind==1.) totalEmissiveRadiance=lampC()*(.02+run(vTag.y)*(2.2+4.2*nv*nv))*mix(vec3(1.),vec3(1.,.93,.82),step(.66,fract(vTag.y*12.)));
            if(kind==2.){ float f=.62+.38*sin(ang*6.28318*3.-uT*1.9)*sin(ang*6.28318*5.+uT*1.1); totalEmissiveRadiance=uCol*uRing*(1.1+3.2*nv)*f; }
            if(kind==3.) totalEmissiveRadiance=vec3(1.,.95,.86)*uLand*(1.2+6.*nv*nv);
            if(kind==5.) totalEmissiveRadiance+=diffuseColor.rgb*uCol*(uRing*.9+uBeam*3.*ss(-.70,-.48,vO.y));
            if(kind==4.){ vec2 p=vO.xz/.615; float M=-9.,I=0.; for(int k=0;k<9;k++){ float t=.69813*float(k)+uOpen*.9; float e=dot(p,vec2(cos(t),sin(t))); if(e>M){ M=e; I=t; } } float a=uOpen*.93, bl=ss(a-.012,a+.012,M), side=dot(p,vec2(-sin(I),cos(I)));
              totalEmissiveRadiance=mix(uCol*(1.2+3.6*uBeam)*step(.01,uOpen),uCol*(uRing*.10+.25*uBeam*ss(.25,0.,M-a))*max(.12,.55+.8*side),bl); diffuseColor.rgb=mix(vec3(0.),vec3(.16)*max(.15,.7+.8*side),bl); } }`)
        .replace('#include <opaque_fragment>', 'outgoingLight=ok(outgoingLight);\n#include <opaque_fragment>')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=vTag.z; reflectedLight.indirectSpecular*=vTag.z*mix(1.,.62,low); reflectedLight.directDiffuse*=mix(.35,1.,vTag.z); reflectedLight.directSpecular*=mix(.2,1.,vTag.z);');
    };
    return m;
  }

  /* ---------- cabin and pilot ---------- */
  const SH = [0.098, 0.752, 0.004], ARM = 0.205, HANG = new V3(0.55, -0.835, 0).normalize(); // shoulder, length of each half of the arm, direction of the arm in the model
  const B = { room: 0, body: 1, head: 2, upL: 3, loL: 4, haL: 5, upR: 6, loR: 7, haR: 8, stL: 9, stR: 10, eyes: 11 };
  function cabinShape() { // tag: material (0 skin, 1 eye, 3 dark furniture, 4 small light, 5 bud), shade, first bone and second bone with weight
    const s = new Shape(), si = [], sw = [], m = new T.Matrix4(), put = (from, f) => { for (let i = from; i < s.count; i++) { const [a, b, w] = f(s.p[i * 3], s.p[i * 3 + 1], s.p[i * 3 + 2], i); si.push(a, b, 0, 0); sw.push(1 - w, w, 0, 0); } };
    let f = s.count;
    m.makeTranslation(0, 0.522, 0); s.turn([[0.935, 0], [0.001, 0.002]], 28, m, 3, 0, 1);
    { const g = s.count, P = [[0.52, 0.52], [0.52, 0.60], [0.56, 0.635], [0.70, 0.655], [0.735, 0.64], [0.75, 0.52]], n = 17; P.forEach((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(5, i + 1)], x = a[1] - b[1], y = b[0] - a[0], l = Math.hypot(x, y); for (let k = 0; k < n; k++) { const t = lerp(0.35, PI - 0.35, k / (n - 1)), c = Math.cos(t), q = Math.sin(t); s.vert(p[0] * c, p[1], p[0] * q, (x / l) * c, y / l, (x / l) * q, 0, 0, 3, 0); } }); s.grid(g, 6, n); } // desk
    const R = rng(12); for (let i = 0; i < 12; i++) { const t = lerp(0.45, PI - 0.45, (i + 0.6 * R()) / 12), r = 0.60 + 0.09 * R(); m.makeTranslation(Math.cos(t) * r, 0.640 + (r - 0.56) * 0.14, Math.sin(t) * r); s.turn([[0.011, 0], [0.008, 0.006], [0.0005, 0.008]], 4, m, 4, R()); }
    { const pts = []; for (let i = 0; i <= 8; i++) { const t = (i / 8) * PI; pts.push(new V3(Math.cos(t) * 0.155, 0.52 + Math.pow(Math.sin(t), 0.6) * 0.235, -0.135)); } s.bar(pts, 0.022, 6, 3); m.makeScale(1, 1, 0.34).setPosition(0, 0.625, -0.140); s.turn([[0.001, -0.135], [0.10, -0.10], [0.135, 0], [0.10, 0.10], [0.001, 0.135]], 12, m, 3); } // seat
    put(f, () => [B.room, 0, 0]);
    // body, neck and head in one skin: height, half width, half depth, how far forward
    f = s.count; const G = [[0.50, 0.112, 0.092, 0], [0.56, 0.124, 0.100, 0], [0.63, 0.118, 0.095, 0], [0.70, 0.108, 0.086, 0], [0.752, 0.094, 0.072, 0], [0.785, 0.062, 0.052, 0], [0.815, 0.043, 0.043, 0.002], [0.845, 0.043, 0.045, 0.008], [0.872, 0.072, 0.072, 0.020], [0.905, 0.122, 0.112, 0.030], [0.945, 0.163, 0.142, 0.034], [0.99, 0.188, 0.160, 0.030], [1.035, 0.195, 0.166, 0.022], [1.08, 0.184, 0.160, 0.012], [1.12, 0.156, 0.138, 0.003], [1.152, 0.112, 0.101, -0.004], [1.173, 0.058, 0.053, -0.008], [1.180, 0.0008, 0.0008, -0.009]];
    const rows = 25, n = 23, cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t), ring = (t) => { const x = clamp(t, 0, 1) * (G.length - 1), i = Math.min(G.length - 2, Math.floor(x)), k = x - i, g = (j) => G[clamp(j, 0, G.length - 1)]; return [0, 1, 2, 3].map((c) => cr(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], k)); };
    const at = (t, a) => { const [y, w, d, z] = ring(t); let x = Math.cos(a) * Math.max(w, 0.0005), q = z + Math.sin(a) * Math.max(d, 0.0005); if (q > 0.05 && y > 0.88) for (const e of [-1, 1]) q -= 0.020 * Math.exp(-(((x - e * 0.088) / 0.055) ** 2) - ((y - 0.998) / 0.055) ** 2); return new V3(x, y, q); };
    for (let r = 0; r < rows; r++) for (let k = 0; k < n; k++) { const t = r / (rows - 1), a = (k / (n - 1)) * TAU, p = at(t, a), u = at(t + 0.004 > 1 ? 1 : t + 0.004, a).sub(at(Math.max(0, t - 0.004), a)), v = at(t, a + 0.02).sub(at(t, a - 0.02)), N = u.cross(v).normalize(); if (r === rows - 1 || !(N.lengthSq() > 0.5)) N.set(0, 1, 0); s.vert(p.x, p.y, p.z, N.x, N.y, N.z, 0, 0, 0, smooth(0.86, 0.95, p.y)); }
    s.grid(f, rows, n); put(f, (x, y) => [B.body, B.head, smooth(0.80, 0.87, y)]);
    f = s.count; m.makeTranslation(0, 0.796, 0.001); s.turn([[0.064, -0.012], [0.074, 0], [0.066, 0.013], [0.052, 0.010]], 14, m, 3, 1); put(f, () => [B.body, 0, 0]); // collar
    // eyes and mouth
    f = s.count; for (const e of [-1, 1]) { m.makeRotationFromEuler(new T.Euler(-0.10, e * 0.42, e * -0.22, 'YXZ')).scale(new V3(0.047, 0.062, 0.030)).setPosition(e * 0.088, 1.000, 0.158); const q = Array.from({ length: 7 }, (_, i) => { const t = (i / 6) * PI; return [Math.max(0.001, Math.sin(t)), -Math.cos(t)]; }); s.turn(q, 12, m, 1, e); } put(f, () => [B.eyes, 0, 0]);
    f = s.count; m.makeRotationX(-0.25).scale(new V3(0.024, 0.0045, 0.006)).setPosition(0, 0.921, 0.151); s.turn([[0.001, -1], [0.8, -0.6], [1, 0], [0.8, 0.6], [0.001, 1]], 9, m, 1, 0); put(f, () => [B.head, 0, 0]);
    for (const e of [-1, 1]) {
      const L = e < 0 ? 'L' : 'R', d = new V3(HANG.x * e, HANG.y, 0), S = new V3(SH[0] * e, SH[1], SH[2]); f = s.count; const pts = []; for (let i = 0; i <= 13; i++) pts.push(S.clone().addScaledVector(d, (i / 13) * ARM * 2 - 0.012));
      s.bar(pts, (t) => 0.034 - 0.012 * smooth(0, 0.35, t) - 0.003 * t, 8, 0, 1); put(f, (x, y, z) => { const t = ((x - S.x) * d.x + (y - S.y) * d.y) / ARM; return t < 0.5 ? [B['up' + L], B.body, 0.75 * smooth(0.30, -0.08, t)] : [B['up' + L], B['lo' + L], smooth(0.80, 1.20, t)]; });
      // hand: palm and four soft fingers, spread in the plane of the arm
      const H = S.clone().addScaledVector(d, ARM * 2), o = new V3(-d.y * e, d.x * e, 0); f = s.count; m.makeBasis(o.clone().multiplyScalar(0.043), d.clone().multiplyScalar(0.047), new V3(0, 0, 0.019)).setPosition(H.clone().addScaledVector(d, 0.036)); s.turn([[0.001, -1], [0.72, -0.7], [1, 0], [0.8, 0.62], [0.001, 1]], 9, m, 0, 1);
      for (const [a, l, w] of [[-0.36, 0.070, 0.0125], [-0.02, 0.080, 0.0130], [0.34, 0.068, 0.0125], [1.10, 0.052, 0.0125]]) { const q = d.clone().multiplyScalar(Math.cos(a)).addScaledVector(o, Math.sin(a) * -e), b = H.clone().addScaledVector(d, a > 1 ? 0.022 : 0.058).addScaledVector(o, Math.sin(a) * (a > 1 ? -0.026 : -0.070) * e); s.bar([0, 0.45, 0.8, 1, 1.12].map((t) => b.clone().addScaledVector(q, l * t)), (t) => w * (t > 1.05 ? 0.1 : t > 0.95 ? 0.86 : t > 0.7 ? 1.14 : 1), 5, 0, 1); }
      put(f, () => [B['ha' + L], 0, 0]);
      // stalk with a bud on the head
      f = s.count; const c = [0, 0.3, 0.6, 1].map((t) => new V3(e * (0.070 + 0.055 * t), 1.130 + 0.105 * t - 0.028 * t * t, -0.012 + 0.020 * t * t)); s.bar(c, (t) => 0.0125 - 0.0055 * t, 6, 0, 1); m.makeTranslation(c[3].x, c[3].y, c[3].z); s.turn([[0.001, -0.026], [0.018, -0.018], [0.026, 0], [0.018, 0.018], [0.001, 0.026]], 9, m, 5, 0); put(f, () => [B['st' + L], 0, 0]);
    }
    const g = s.done(); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); g.deleteAttribute('uv'); return g;
  }
  const cabinPaint = (U) => new T.ShaderMaterial({ uniforms: U,
    vertexShader: `#include <common>\n#include <skinning_pars_vertex>\nattribute vec4 tag; varying vec4 vTag; varying vec3 vN,vV,vO,vB;
      void main(){ vTag=tag; #include <skinbase_vertex>
        #include <beginnormal_vertex>
        #include <skinnormal_vertex>
        #include <begin_vertex>
        #include <skinning_vertex>
        vO=transformed; vN=objectNormal; vec4 v=modelViewMatrix*vec4(transformed,1.); vV=(inverse(modelMatrix)*vec4(cameraPosition,1.)).xyz-transformed; gl_Position=projectionMatrix*v; }`.replace('void main(){ vTag=tag; #include', 'void main(){ vTag=tag; vB=position;\n#include'),
    fragmentShader: `varying vec4 vTag; varying vec3 vN,vV,vO,vB; uniform float uT,uIn; uniform vec3 uCol; ${NOISE}
      void main(){ vec3 n=normalize(vN+vec3(0.,1e-5,0.)),v=normalize(vV); float k=floor(vTag.x+.5), nv=max(0.,dot(n,v)); vec3 warm=vec3(1.,.63,.33)*uIn, c;
        if(k==4.) c=mix(mix(vec3(1.,.55,.18),uCol,step(.45,vTag.y)),vec3(1.,.30,.12),step(.86,vTag.y))*(1.2+.9*step(.35,fract(vTag.y*7.+uT*(.2+.5*vTag.y))))*uIn;
        else { vec3 key=normalize(vec3(.15,-.55,.82)); float below=max(0.,(dot(n,key)+.35)/1.35), top=.5+.5*n.y, rim=pw(1.-nv,2.2)*(.35+.65*max(0.,-n.z*.6+.5)), spec=pw(max(0.,dot(reflect(-v,n),normalize(vec3(.35,.55,.75)))),k==1.?90.:14.);
          vec3 base=k==3.?vec3(.045,.042,.040):k==1.?vec3(.006,.006,.008):mix(vec3(.27,.285,.25),vec3(.125,.170,.160),ss(.25,.95,top))*(.80+.40*fb(vB.xy*24.))*(1.-.42*ss(.62,.74,vn(vB.xy*46.+vB.z*30.))*ss(.45,.9,top));
          float back=.5-.5*n.z; c=base*(warm*(.16+.95*back*back)+uCol*below*below*.50*uIn+vec3(.07,.09,.13)*top); if(k<.5) c+=warm*base*rim*2.1;
          c+=(k==1.?mix(vec3(.9,.95,1.),uCol,.4)*.95:vec3(.05))*spec*uIn; if(k==1.) c+=uCol*pw(1.-nv,3.)*.10*uIn+uCol*.055*ss(-.1,-.9,n.y)*uIn;
          if(k==5.) c=uCol*(.35+.55*nv)*uIn*(.75+.25*sin(uT*2.3+vO.x*20.)); }
        gl_FragColor=vec4(ok(c),1.); }` });

  /* ---------- glass: mist on the inside, reflections on the outside ---------- */
  function glassShape() { // first the far half seen from inside, then the near half seen from outside
    const s = new Shape(), rows = 7, n = 33; for (const side of [-1, 1]) { const f = s.count; for (let r = 0; r < rows; r++) { const e = (r / (rows - 1)) * PI * 0.47, [R, y] = domeAt(e, side < 0 ? 0.985 : 1), [R2, y2] = domeAt(e + 0.01), [R1, y1] = domeAt(Math.max(0, e - 0.01)), l = (Math.hypot(R2 - R1, y2 - y1)) * side; for (let k = 0; k < n; k++) { const a = (k / (n - 1)) * TAU, c = Math.cos(a), q = Math.sin(a), x = (y2 - y1) / l; s.vert(R * c, y, R * q, x * c, -(R2 - R1) / l, x * q, 0, 0, side < 0 ? 1 : 0); } } s.grid(f, rows, n); }
    const g = s.done(); g.deleteAttribute('uv'); return g;
  }
  function glassPaint(U) {
    const m = new T.MeshStandardMaterial({ color: 0x9a9890, metalness: 0, roughness: 0.10, transparent: true, depthWrite: false, premultipliedAlpha: true });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 tag; varying float vIn; varying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position; vIn=tag.x;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vO; varying float vIn; uniform float uIn,uT; uniform vec3 uCol; ${NOISE}`)
        .replace('#include <opaque_fragment>', `{ float y=(vO.y-.535)/.765, a=atan(vO.z,vO.x+1e-5), nv=max(0.,dot(normal,normalize(vViewPosition))), cl=fb(vec2(a*2.6,y*3.)+2.), drops=vn(vec2(a*46.,y*5.+cl*2.))*vn(vec2(a*21.+7.,y*2.));
            float mist=mix(.40,.10,ss(.02,.80,y))+.26*ss(.38,.75,cl)*(1.-.5*y)+.42*pw(1.-nv,2.5); vec2 w=vec2((a-1.5708)*.95+.04,(y-.60)*.80); float wipe=ss(.40,.27,length(w*vec2(1.,1.25))+.05*vn(vec2(a*9.,y*14.))); mist*=mix(1.,.36,wipe); mist*=1.-.55*ss(.36,.60,drops)*(1.-wipe);   // somebody wiped a patch to look out
            if(vIn>.5){ float h=(y-.24)*3.2, m=clamp(.94*exp(-max(y,0.)*1.7)+.30*(cl-.45),.10,.96); vec3 g=vec3(1.,.63,.33)*uIn*(.030+.27*exp(-max(y,0.)*3.6)+.13*exp(-h*h))*(.70+.55*cl); outgoingLight=g*(.25+.75*m)+totalSpecular*.35; diffuseColor.a=m; }   // far side: lamp light caught in the mist
            else { mist=clamp(mist,.03,.86); outgoingLight=totalDiffuse*mist*.40+totalSpecular+vec3(1.,.62,.31)*uIn*mist*(.055+.15*exp(-max(y,0.)*2.6)); diffuseColor.a=mist; } outgoingLight=ok(outgoingLight); }\n#include <opaque_fragment>`)
        .replace('#include <premultiplied_alpha_fragment>', '');
    };
    return m;
  }

  /* ---------- small glows: around lamps, thin landing lights, warm air under the ship ---------- */
  function glows(U) {
    const A = [], C = [], add = (x, y, z, kind, a, b, c, size) => { A.push(x, y, z, kind); C.push(a, b, c, size); };
    for (let i = 0; i < LAMPS; i++) { const a = ((i + 0.5) / LAMPS) * TAU; add(Math.cos(a) * 2.60, -0.023, Math.sin(a) * 2.60, 0, (i + 0.5) / LAMPS, 0, 0, 0.21); }
    PODS.forEach((p, i) => { const l = Math.hypot(p.x, p.z); add(p.x, p.y - 0.055, p.z, 1, (p.x / l) * 0.30, -1, (p.z / l) * 0.30, i); add(p.x, p.y - 0.06, p.z, 3, 0, 0, 0, 0.26); });
    add(0, -0.72, 0, 2, 0, 0, 0, 1.75); add(0, 0.92, 0, 4, 0, 0, 0, 1.35); add(0, 1.36, 0, 5, 0, 0, 0, 0.30);
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('a', new T.InstancedBufferAttribute(new Float32Array(A), 4)); g.setAttribute('b', new T.InstancedBufferAttribute(new Float32Array(C), 4)); g.instanceCount = A.length / 4; g.boundingSphere = new T.Sphere(new V3(0, -1, 0), 4.5);
    const m = new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: `attribute vec4 a,b; varying vec2 u; varying vec3 c; varying float k; uniform float uT,uRing,uLand,uIn,uBeam,uSway; ${SS} ${RUN}
        void main(){ u=position.xy; k=a.w; vec4 w=modelMatrix*vec4(a.xyz,1.); vec3 to=normalize(cameraPosition-w.xyz); c=vec3(0.); float s=b.w;
          if(k<.5){ vec3 n=normalize(mat3(modelMatrix)*vec3(a.x,0.,a.z)); float f=ss(-.05,.75,dot(n,to)); c=lampC()*run(b.x)*f*.55; s*=.75+.35*run(b.x); w.xyz+=to*.12; }
          else if(k<1.5){ vec3 d=b.xyz+vec3(sin(uT*.9+b.w*2.1),0.,cos(uT*.7+b.w*1.7))*.22*uSway; d=normalize(mat3(modelMatrix)*normalize(d)); vec3 x=cross(d,to); x/=max(length(x),.001); float y=position.y*.5+.5; w.xyz+=d*y*3.3+x*position.x*mix(.075,.36,y); u.y=y; c=vec3(1.,.95,.86)*uLand*.16; gl_Position=projectionMatrix*viewMatrix*w; return; }
          else if(k<2.5) c=uCol*uRing*.20; else if(k<3.5){ c=vec3(1.,.95,.86)*uLand*.50*ss(.10,-.30,to.y); w.xyz+=to*.10; } else if(k<4.5) c=vec3(1.,.62,.32)*uIn*.030; else { c=vec3(1.,.50,.18)*(.10+.9*pw(max(0.,sin(uT*1.7)),14.))*.5; }
          vec4 v=viewMatrix*w; v.xy+=position.xy*s; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `varying vec2 u; varying vec3 c; varying float k; uniform float uT; ${NOISE}
        void main(){ float i; if(k>.5&&k<1.5){ float x=1.-u.x*u.x; i=x*x*x*pw(max(0.,1.-u.y),1.7)*ss(0.,.02,u.y); } else { float r=dot(u,u); if(r>1.) discard; float q=1.-r; i=q*q*q*.55+exp(-r*26.)*.9*q; if(k>1.5&&k<2.5) i=q*q*(.65+.7*fb(u*2.6+vec2(0.,uT*.55))); if(k>3.5&&k<4.5) i=q*q; } gl_FragColor=vec4(ok(c*i),1.); }` });
    const o = new T.Mesh(g, m); o.renderOrder = 7; return o;
  }

  /* ---------- the beam: worked out per pixel from how close the line of sight passes to the middle of the beam, so it has no edges ---------- */
  function beamMesh(U) {
    const P = [], I = [], S = 24, R = 4; for (let side = 0; side < 2; side++) { const f = P.length / 4; for (let r = 0; r <= R; r++) for (let k = 0; k <= S; k++) P.push(Math.cos((k / S) * TAU), Math.sin((k / S) * TAU), r / R, side); for (let r = 0; r < R; r++) for (let k = 0; k < S; k++) { const a = f + r * (S + 1) + k, b = a + S + 1; side ? I.push(a, b, a + 1, a + 1, b, b + 1) : I.push(a, a + 1, b, b, a + 1, b + 1); } }
    for (let d = 2; d < 4; d++) { const f = P.length / 4; P.push(0, 0, 0, d); for (let k = 0; k <= 28; k++) P.push(Math.cos((k / 28) * TAU), Math.sin((k / 28) * TAU), 1, d); for (let k = 0; k < 28; k++) I.push(f, f + k + 2, f + k + 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P.filter((_, i) => i % 4 < 3), 3)); g.setAttribute('part', new T.Float32BufferAttribute(P.filter((_, i) => i % 4 === 3), 1)); g.setIndex(I);
    const m = new T.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.FrontSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2,
      vertexShader: `attribute float part; varying vec3 w; varying vec3 q; varying float pa; uniform vec3 uA,uD,uX,uZ; uniform vec4 uCone; uniform vec2 uGround;
        void main(){ pa=part; q=position; if(part<1.5){ float s=position.z*uCone.w, r=mix(uCone.x,uCone.y,s/uCone.z)*1.10+.03; w=uA+uD*s+(uX*position.x+uZ*position.y)*r; }
          else { float y=part<2.5?uGround.x:uGround.y; float s=(y-uA.y)/uD.y, r=mix(uCone.x,uCone.y,s/uCone.z); vec3 c=uA+uD*s; w=vec3(c.x+position.x*r*1.75,y,c.z+position.y*r*1.55); }
          gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
      fragmentShader: `varying vec3 w; varying vec3 q; varying float pa; uniform vec3 uA,uD,uCol; uniform vec4 uCone; uniform float uT,uBeam,uReach; ${NOISE}
        void main(){
          if(pa>1.5){ vec3 d=w-uA; float s=dot(d,uD), r=mix(uCone.x,uCone.y,s/uCone.z), x=length(d-uD*s)/r, on=ss(.86,1.,uReach); if(pa>2.5&&abs(w.z)>.785) discard;
            float soft=ss(1.55,.35,x), hot=ss(1.18,.30,x), i;
            if(pa<2.5){ float ph=x*13.-uT*5.2, n=vn(w.xz*vec2(5.,11.)+vec2(uT*.7,-uT*.9)), m=vn(w.xz*vec2(12.,27.)-vec2(uT*1.3,uT)); i=hot*(.05+1.05*pw(n*.55+m*.60,3.4)+.06*sin(ph)*exp(-x*1.5))+soft*soft*.05; }   // light broken up by small waves
            else i=hot*.075+soft*soft*.035;
            gl_FragColor=vec4(ok(uCol*i*uBeam*on),1.); return; }
          vec3 rd=normalize(w-cameraPosition), o=cameraPosition-uA; float b=dot(rd,uD), d=dot(rd,o), e=dot(uD,o), k=1./max(1.-b*b,.02), t=(b*e-d)*k, s=(e-b*d)*k; vec3 p=o+rd*t-uD*s;
          float L=uCone.w, y=clamp(s/L,0.,1.), r=mix(uCone.x,uCone.y,clamp(s,0.,L)/uCone.z), x=length(p)/r; float c=max(0.,1.-x*x); if(c<=0.) discard;
          float a=uT*.23, a2=-uT*.13; vec2 q1=mat2(cos(a),-sin(a),sin(a),cos(a))*q.xy, q2=mat2(cos(a2),-sin(a2),sin(a2),cos(a2))*q.xy;
          float sh=ss(.42,.80,vn(q1*2.7+q.z*.35+4.))*.75+ss(.45,.85,vn(q2*5.6+11.))*.45, du=fb(vec2(dot(q1,vec2(1.7,.6))+uT*.05,y*5.+uT*.32));   // light sheets that turn, dust clouds that rise
          float i=c*sqrt(c)*.60+pw(c,5.)*.22; i*=.50+.95*sh*(.30+.70*c); i*=.70+.60*du;
          i*=mix(1.25,.52,sqrt(y))*(1.+1.4*exp(-y*13.)); i*=ss(-.10,.12,s)*ss(0.,.05,y+.012)*(1.-.92*ss(.80,1.0,y))*ss(uReach+.02,uReach-.22,y);
          gl_FragColor=vec4(ok(uCol*i*uBeam*mix(.42,.58,pa)*.40),1.); }` });
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 6; return o;
  }

  /* ---------- what floats up: dust, water drops, a few leaves, dust from the planks ---------- */
  function motes(U, leaves) {
    const N = 168, R = rng(19), A = new Float32Array(N * 4), C = new Float32Array(N * 4); for (let i = 0; i < N; i++) { const k = i < 14 ? 2 : i < 58 ? 1 : i < 84 ? 3 : 0; A.set([R(), R(), R(), R()], i * 4); C.set([k, k === 2 ? 0.026 + 0.012 * R() : k === 1 ? 0.0065 + 0.007 * R() * R() : 0.0050 + 0.0055 * R(), Math.floor(R() * 8), 0.6 + 0.8 * R()], i * 4); }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); g.setAttribute('a', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('b', new T.InstancedBufferAttribute(C, 4)); g.instanceCount = N;
    const m = new T.ShaderMaterial({ uniforms: { ...U, map: { value: leaves } }, transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 a,b; varying vec2 u; varying vec4 v1; varying float cell; uniform vec3 uA,uD,uX,uZ; uniform vec4 uCone; uniform float uT,uBeam,uReach,uPx; ${SS}
        void main(){ u=position.xy; cell=b.z; float k=b.x, sp=(k==2.?.085:k==1.?.13:.075)*b.w, f=fract(a.x+uT*sp), up=f*f*.35+f*.65, s=uCone.z*(1.-up*.97)+.03; float r=mix(uCone.x*.55,uCone.y,pw(1.-up,1.2))*(.12+.80*sqrt(a.y)); float an=a.z*6.28318+uT*(.55+.5*a.w)+up*3.2+sin(uT*.9+a.w*9.)*.25;
          vec3 c=uA+uD*s+(uX*cos(an)+uZ*sin(an))*r; c.y+=.02*sin(uT*2.+a.w*20.); float al=ss(0.,.07,f)*ss(1.,.86,f)*uBeam*ss(uReach+.02,uReach-.1,s/uCone.w); vec4 p; vec4 V=viewMatrix*vec4(c,1.); float px=max(-V.z*uPx,.0001), sz=b.y, thin=1.; if(k!=2.){ thin=min(1.,sz/(px*1.1)); sz=max(sz,px*1.1); }
          if(k==2.){ float t1=uT*(1.1+a.w)+a.x*20., t2=uT*(.8+a.y)+a.y*20.; vec3 X=vec3(cos(t1),sin(t1)*sin(t2),sin(t1)*cos(t2)), Y=vec3(0.,cos(t2),-sin(t2)); p=viewMatrix*vec4(c+(X*position.x*.55+Y*position.y)*sz,1.); }
          else { p=V; p.xy+=position.xy*sz*(k==1.?vec2(.80,1.45):vec2(1.,1.)); }
          v1=vec4(k,al*thin*thin,a.w,ss(.0,.9,up)); gl_Position=projectionMatrix*p; }`,
      fragmentShader: `varying vec2 u; varying vec4 v1; varying float cell; uniform sampler2D map; uniform vec3 uCol; ${SS}
        void main(){ float k=v1.x, al=v1.y; if(al<.004) discard; if(k==2.){ vec4 t=texture2D(map,vec2((u.x*.5+.5+cell)*.125,u.y*.5+.5)); if(t.a<.5) discard; gl_FragColor=vec4(t.rgb*mix(vec3(1.,.55,.25),vec3(1.,.80,.40),v1.z)*uCol*1.5*al,al); return; }
          float r=dot(u,u); if(r>1.) discard; float q=1.-r; if(k==1.){ float hi=exp(-dot(u-vec2(-.25,.40),u-vec2(-.25,.40))*9.), ed=ss(.35,.95,r)*q*2.6; gl_FragColor=vec4(uCol*(hi*2.2+ed*.75+.07)*al,.16*al*q); } else if(k==3.) gl_FragColor=vec4(uCol*vec3(.62,.46,.30)*q*q*.85*al,.35*q*al); else gl_FragColor=vec4(uCol*q*q*(.28+.75*v1.z)*al,0.); }` });
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 8; return o;
  }

  /* ---------- the ship ---------- */
  const COLD = new T.Color(0.74, 1.0, 0.86), AMBER = new T.Color(1.0, 0.62, 0.24), WARM = new T.Color(1.0, 0.86, 0.64);
  K.Ufo = class {
    static async load(app) { const t = performance.now(), u = new K.Ufo(app); u.ms = Math.round(performance.now() - t); return u; }
    constructor(app) {
      this.app = app; this.root = new T.Group(); this.root.name = 'ufo'; const n = (v) => ({ value: v }), v3 = () => ({ value: new V3() });
      const U = (this.U = { uT: n(0), uLT: n(0), uOops: n(0), uBlink: n(0), uCalm: n(0), uCol: n(COLD.clone()), uRing: n(0.5), uOpen: n(0), uLand: n(0.6), uIn: n(1), uBeam: n(0), uReach: n(0), uSway: n(1), uPx: n(0.0004), uA: v3(), uD: { value: new V3(0, -1, 0) }, uX: { value: new V3(1, 0, 0) }, uZ: { value: new V3(0, 0, 1) }, uCone: { value: new T.Vector4(0.5, 1.1, 5, 5.4) }, uGround: { value: new T.Vector2(WATER + 0.012, 0.016) } });
      this.hull = new T.Mesh(hullShape(), hullPaint(U, metal())); this.cabin = this.pilot(cabinShape(), cabinPaint(U)); this.glass = new T.Mesh(glassShape(), glassPaint(U)); this.glass.renderOrder = 5; this.glow = glows(U); this.ray = beamMesh(U); this.bits = motes(U, app.world.pic.leaves);
      const anchor = (y) => { const o = new T.Object3D(); o.position.y = y; this.root.add(o); return o; }; this.middle = anchor(0.2); this.inside = anchor(-0.30); this.mouth = anchor(MOUTH); this.hitRadius = 2.3;
      this.light = app.world.lamp || null; this.root.add(this.hull, this.cabin, this.glass, this.glow, this.ray, this.bits); /* the spare lamp of the world, borrowed while hasLamp is true */ if (app.world.noMirror) app.world.noMirror.push(this.bits);
      // state
      this.power = 0; this.b = 0; this.beamTo = new V3(0, 0, 0); this.beamWidth = 2.2; this.mood = 0; this.was = 0; this.mt = 9; this.land = 0.6; this.peek = 0.10; this.alien = { look: null, shy: 0, wave: 0 };
      this.t = 0; this.p = new V3(); this.v = new V3(); this.to = new V3(); this.last = new V3(); this.tv = new V3(); this.lean = new T.Vector2(); this.lv = new T.Vector2(); this.jig = 0; this.fresh = true; this.rt = 0; this.a = new V3(); this.c = new V3(); this.m4 = new T.Matrix4(); this.idle = { t: 0, yaw: 0, pitch: -0.3 }; this.s = { yaw: 0, pitch: 0, shy: 0, wave: 0, blink: 0, next: 2, peek: 0 }; this.R = rng(7); this.set(0, 6, -3); this.update(0);
    }
    get beam() { return this.power; }
    set beam(k) { this.power = k; if (!k && this.pushed) this.reeds(0); }
    /* the reeds under the beam bend apart and tremble */
    reeds(k) { const w = this.app.world; this.pushed = k > 0; if (w.reeds) for (let i = 0; i < 2; i++) { const q = w.reeds[i] && w.reeds[i].material.uniforms.uPush; if (q) q.value.set(this.beamTo.x, 0, k * (0.20 + 0.07 * Math.sin(this.t * 7.1) + 0.05 * Math.sin(this.t * 11.7))); } }
    /* what lies below a point: the walkway or the water */
    ground(x, z) { return z > -0.78 && z < 0.78 ? 0 : WATER; }
    /* highest place at depth z where the whole dome is still in the picture */
    fits(z, air = 0.12) { const c = this.app.cam, P = c.projectionMatrix.elements; return this.app.eye + ((1 + P[9]) * (this.app.D - z)) / P[5] - 1.40 - air; }
    /* there at once */
    set(x, y, z) { this.p.set(x, y, z); this.to.copy(this.p); this.last.copy(this.p); this.v.set(0, 0, 0); this.tv.set(0, 0, 0); this.lean.set(0, 0); this.lv.set(0, 0); this.jig = 0; this.root.position.copy(this.p); }
    /* wants to be there: it flies with weight */
    place(x, y, z) { this.to.set(x, y, z); }

    fly(dt) {
      const { p, v, to, tv, a, last } = this, t = this.t; if (dt <= 0) return;
      a.subVectors(to, last).divideScalar(dt); last.copy(to); if (a.length() > 12) a.copy(tv); tv.lerp(a, 1 - Math.exp(-5 * dt)); // a goal that moves along with the girl is followed without falling behind
      const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n; let ax = 0, az = 0;
      for (let i = 0; i < n; i++) { a.subVectors(to, p).multiplyScalar(2.9).addScaledVector(v, -1.85).addScaledVector(tv, 1.85); const l = a.length(); if (l > 13) a.multiplyScalar(13 / l); v.addScaledVector(a, h); p.addScaledVector(v, h); ax = a.x; az = a.z; // spring that overshoots a little
        const gx = clamp(ax * 0.034 + (v.x - tv.x) * 0.022, -0.42, 0.42), gz = clamp(az * 0.034 + (v.z - tv.z) * 0.022, -0.36, 0.36); this.lv.x += ((gx - this.lean.x) * 30 - this.lv.x * 5.2) * h; this.lv.y += ((gz - this.lean.y) * 30 - this.lv.y * 5.2) * h; this.lean.x += this.lv.x * h; this.lean.y += this.lv.y * h; }
      this.jig = damp(Math.max(this.jig, Math.min(1, Math.hypot(ax, az) / 9)), 0, 0.55, dt); const j = 0.012 + 0.040 * this.jig, w = 2.1 + 1.3 * this.jig; this.jw = (this.jw || 0) + w * dt; // after a hard stop it wobbles like a plate
      this.root.position.set(p.x + 0.035 * Math.sin(t * 0.83), p.y + 0.055 * Math.sin(t * 1.27) + 0.02 * Math.sin(t * 2.9 + 1), p.z + 0.03 * Math.sin(t * 0.67 + 2)); this.root.rotation.set(this.peek + this.lean.y + j * Math.sin(this.jw), 0.05 * Math.sin(t * 0.31), -this.lean.x + j * Math.cos(this.jw));
    }

    lights(dt) {
      const U = this.U, st = Math.round(this.mood); if (st !== this.was) { this.was = st; this.mt = 0; } this.mt += dt; const m = this.mt, oops = st === 1; this.b = damp(this.b, clamp(this.beam), 14, dt); if (this.b < 0.002) this.b = 0;
      U.uT.value = this.t; if (!oops) U.uLT.value += dt * (st === 2 ? 0.6 : 1); U.uOops.value = damp(U.uOops.value, oops ? 1 : 0, oops ? 22 : 3, dt); U.uCalm.value = damp(U.uCalm.value, st === 2 ? 1 : 0, 2, dt);
      const on = (a, b) => smooth(a, a + 0.05, m) * smooth(b + 0.12, b, m), blink = on(0.32, 0.60) + on(0.98, 1.26); U.uBlink.value = oops ? 0.015 + 1.25 * blink + 0.30 * smooth(1.6, 2.2, m) : damp(U.uBlink.value, 0.3, 4, dt);
      U.uCol.value.lerp(oops ? AMBER : st === 2 ? WARM : COLD, 1 - Math.exp(-(oops ? 9 : 2.4) * dt)); const dip = oops ? 0.42 + 0.58 * clamp(blink + 0.7 * smooth(1.6, 2.4, m)) : 1, b = this.b, soft = b * (0.97 + 0.03 * Math.sin(this.t * 11) * Math.sin(this.t * 3.7)) * dip;
      U.uBeam.value = smooth(0, 1, soft) * (st === 2 ? 0.92 : 1); U.uReach.value = smooth(0, 0.62, b) * 1.24; U.uOpen.value = damp(U.uOpen.value, b > 0.01 ? 1 : 0, 5, dt); U.uRing.value = damp(U.uRing.value, (0.42 + 0.10 * Math.sin(this.t * 1.4) + 0.75 * b) * (oops ? dip : 1), 9, dt); U.uLand.value = damp(U.uLand.value, this.land * (1 - 0.55 * b) * (oops ? 0.25 : 1), 5, dt); U.uSway.value = damp(U.uSway.value, st === 0 ? 1 : 0.15, 2, dt);
      U.uIn.value = 1 + 0.03 * Math.sin(this.t * 7.3) * Math.sin(this.t * 2.1); this.ray.visible = this.bits.visible = b > 0; const cam = this.app.cam; if (cam) U.uPx.value = 2 / (cam.projectionMatrix.elements[5] * (this.app.H || 800));
    }

    /* the beam from the opening to beamTo, wherever the ship leans */
    aim(dt) {
      const U = this.U, A = U.uA.value, D = U.uD.value, X = U.uX.value, w = this.app.world; this.mouth.getWorldPosition(A); D.subVectors(this.beamTo, A); let L = D.length(); if (!(D.y < -0.25 * L) || L < 0.3) { D.set(0, -1, 0); L = Math.max(1, A.y); } else D.divideScalar(L); A.addScaledVector(D, 0.02); X.set(1, 0, 0).addScaledVector(D, -D.x).normalize(); U.uZ.value.crossVectors(X, D).normalize();
      const r = Math.max(0.1, this.beamWidth / 2), end = Math.max(L, (WATER + 0.05 - A.y) / D.y); U.uCone.value.set(Math.min(0.56, r * 0.62), r, L, end);
      const l = this.light; if (l && this.hasLamp) { l.distance = 0; l.penumbra = 0.65; l.color.copy(U.uCol.value); l.intensity = 5.2 * U.uBeam.value * smooth(0.7, 1.05, U.uReach.value) * L * L; l.angle = clamp(Math.atan((r * 1.12) / L), 0.05, 1.2); l.position.copy(A); l.target.position.copy(this.beamTo); l.updateMatrixWorld(true); l.target.updateMatrixWorld(true); }
      // the lake, the reeds and the falling leaves notice it
      const on = U.uBeam.value * smooth(0.8, 1.1, U.uReach.value), push = on > 0.02; if (push && w.ripple && !(w.mood && w.mood.ice)) { this.rt -= dt; if (this.rt < 0) { this.rt = 0.34 + 0.25 * Math.random(); const a = Math.random() * TAU, q = r * (0.35 + 0.6 * Math.random()), x = A.x + D.x * end + Math.cos(a) * q, z = A.z + D.z * end + Math.sin(a) * q; if (this.ground(x, z) < 0) w.ripple(x, z, 0.10 * on); } }
      if (push || this.pushed) this.reeds(push ? on : 0);
      if (push && w.leaf && dt > 0) for (const f of w.leaf) { const s = (f.y - A.y) / D.y, cx = A.x + D.x * s - f.x, cz = A.z + D.z * s - f.z, q = lerp(0.5, r, clamp(s / L)), d2 = cx * cx + cz * cz; if (d2 < q * q && s > 0) { f.y += (f.f + 0.75) * on * dt; f.x += (cx * 0.5 - cz * 0.9) * on * dt; f.z += (cz * 0.5 + cx * 0.9) * on * dt; if (s < 0.7) { f.y = WATER - 0.1; f.x += 5; } } }
    }

    /* ---- the pilot ---- */
    pilot(geo, mat) {
      const o = new T.SkinnedMesh(geo, mat), b = (this.bone = Array.from({ length: 12 }, () => new T.Bone())), at = (i, x, y, z) => b[i].position.set(x, y, z); b[B.body].add(b[B.head]); b[B.head].add(b[B.stL], b[B.stR], b[B.eyes]); for (const i of [0, 1, 3, 4, 5, 6, 7, 8]) o.add(b[i]);
      at(B.body, 0, 0.52, 0); at(B.head, 0, 0.325, 0.004); at(B.stL, -0.070, 0.285, -0.016); at(B.stR, 0.070, 0.285, -0.016); at(B.eyes, 0, 0.155, 0.150); for (const e of [-1, 1]) { const k = e < 0 ? B.upL : B.upR; for (let i = 0; i < 3; i++) at(k + i, SH[0] * e + HANG.x * e * ARM * i, SH[1] + HANG.y * ARM * i, SH[2]); }
      o.updateMatrixWorld(true); o.bind(new T.Skeleton(b), new T.Matrix4()); o.boundingSphere = new T.Sphere(new V3(0, 0.9, 0), 1); o.boundingBox = new T.Box3(new V3(-1, 0.4, -1), new V3(1, 1.4, 1));
      this.w = { S: new V3(), G: new V3(), E: new V3(), d: new V3(), o: new V3(), f: new V3(), n: new V3(), x: new V3(), f2: new V3(), n2: new V3(), q: new Q4(), m: new T.Matrix4(), rest: [-1, 1].map((e) => { const d = new V3(HANG.x * e, HANG.y, 0), n = new V3(0, 0, 1); return new Q4().setFromRotationMatrix(new T.Matrix4().makeBasis(new V3().crossVectors(d, n), d, n)).invert(); }) }; return o;
    }
    /* one arm: hand to G, fingers along f, back of the hand towards n */
    arm(e) {
      const w = this.w, k = e < 0 ? B.upL : B.upR, up = this.bone[k], lo = this.bone[k + 1], ha = this.bone[k + 2], hang = w.x.set(HANG.x * e, HANG.y, 0); w.S.set(SH[0] * e, SH[1] - 0.52, SH[2]).applyMatrix4(this.bone[B.body].matrix); w.d.subVectors(w.G, w.S); let l = w.d.length(); w.d.divideScalar(l); if (l > ARM * 1.985) { l = ARM * 1.985; w.G.copy(w.S).addScaledVector(w.d, l); }
      const c = l / 2 / ARM, s = Math.sqrt(1 - c * c); w.o.set(e * 0.9, -0.55, -0.25); w.o.addScaledVector(w.d, -w.o.dot(w.d)).normalize(); w.E.copy(w.S).addScaledVector(w.d, c * ARM).addScaledVector(w.o, s * ARM);
      up.position.copy(w.S); up.quaternion.setFromUnitVectors(hang, w.d.subVectors(w.E, w.S).normalize()); lo.position.copy(w.E); lo.quaternion.setFromUnitVectors(hang, w.d.subVectors(w.G, w.E).normalize()); ha.position.copy(w.G); w.f.normalize(); w.n.addScaledVector(w.f, -w.n.dot(w.f)).normalize(); w.m.makeBasis(w.x.crossVectors(w.f, w.n), w.f, w.n); ha.quaternion.setFromRotationMatrix(w.m).multiply(w.rest[e < 0 ? 0 : 1]);
    }
    act(dt) {
      const s = this.s, A = this.alien, w = this.w, t = this.t, b = this.bone, I = this.idle; s.shy = damp(s.shy, clamp(A.shy || 0), 7, dt); s.wave = damp(s.wave, clamp(A.wave || 0), 6, dt); let yaw, pitch;
      if (A.look) { const p = this.a.copy(A.look).applyMatrix4(this.m4); p.y -= 1.0; yaw = Math.atan2(p.x, Math.max(0.15, p.z)); pitch = Math.atan2(p.y, Math.hypot(p.x, p.z) + 0.7); } else { I.t -= dt; if (I.t < 0) { I.t = 0.9 + 2.6 * this.R(); I.yaw = (this.R() - 0.5) * 1.7; I.pitch = this.R() < 0.6 ? -0.45 * this.R() - 0.1 : 0.15 * this.R(); } yaw = I.yaw; pitch = I.pitch; }
      yaw = clamp(yaw, -1.05, 1.05); pitch = clamp(pitch, -0.62, 0.40); s.yaw = damp(s.yaw, yaw, 7, dt); s.pitch = damp(s.pitch, pitch, 6, dt); const sh = s.shy, wv = s.wave, down = Math.max(0, -s.pitch);
      s.next -= dt; if (s.next < 0) { s.next = 1.4 + 3.2 * this.R(); s.blink = 1; } s.blink = Math.max(0, s.blink - dt * 6.5); const lid = 1 - 0.92 * Math.sin(Math.min(1, s.blink) * PI); s.peek = damp(s.peek, sh > 0.8 && Math.sin(t * 1.15) > 0.55 ? 1 : 0, 9, dt);
      const body = b[B.body], head = b[B.head]; body.rotation.set(0.05 + 0.30 * down - 0.10 * sh, s.yaw * 0.32, 0.03 * Math.sin(t * 0.9) - 0.10 * wv, 'YXZ'); body.scale.set(1, 1 + 0.010 * Math.sin(t * 1.9) - 0.05 * sh, 1); body.position.set(0, 0.52, 0.03 * down); body.updateMatrix();
      head.rotation.set(-s.pitch * 0.72 + 0.30 * sh * (1 - s.peek * 0.6), s.yaw * 0.70 * (1 - 0.6 * sh), 0.10 * Math.sin(t * 0.7) * (1 - sh) + 0.16 * wv + 0.05 * sh * Math.sin(t * 2.6), 'YXZ'); b[B.eyes].scale.set(1, lerp(lid, 0.45 + 0.55 * s.peek, sh), 1); head.updateMatrix(); this.m4b = this.m4b || new T.Matrix4(); const H = this.m4b.multiplyMatrices(body.matrix, head.matrix);
      const sag = 0.55 * sh, fl = 0.07 * Math.sin(t * 3.1) + 0.05 * Math.sin(t * 5.3); b[B.stL].rotation.set(-0.5 * sag + s.pitch * 0.25, 0, 0.10 + sag * 1.5 + fl + s.yaw * 0.12); b[B.stR].rotation.set(-0.5 * sag + s.pitch * 0.25, 0, -0.10 - sag * 1.5 - fl * 0.8 + s.yaw * 0.12);
      for (const e of [-1, 1]) { // hands: on the desk, over the eyes, or waving
        const q = e < 0 ? sh * (1 - wv) : sh, v = e < 0 ? wv : 0; w.G.set(e * (0.215 + 0.012 * Math.sin(t * 1.1 + e)), 0.695 + 0.012 * Math.max(0, Math.sin(t * 2.3 + e * 2)), 0.285); w.f.set(-e * 0.15, -0.12, 1); w.n.set(0, 1, 0.1);
        w.E.set(e * (0.128 + 0.034 * s.peek * (e > 0 ? 1 : 0.2)), 0.092 - 0.040 * s.peek * (e > 0 ? 1 : 0.2), 0.212).applyMatrix4(H); w.d.set(-e * 0.50, 1, -0.16).transformDirection(H); w.o.set(e * 0.25, 0.1, 1).transformDirection(H); w.G.lerp(w.E, q); w.G.z += 0.10 * Math.sin(PI * q); w.f.lerp(w.d, q); w.n.lerp(w.o, q);
        if (v > 0) { const z = Math.sin(t * 8.6); w.G.lerp(w.E.set(e * (0.335 + 0.045 * z), 1.045 - 0.012 * z * z, 0.10), v); w.f.lerp(w.d.set(e * (0.10 + 0.42 * z), 1, 0.05), v); w.n.lerp(w.o.set(0, 0, -1), v); w.G.z += 0.06 * Math.sin(PI * v); } this.arm(e);
      }
    }

    update(dt) { this.t += dt; this.fly(dt); this.root.updateMatrixWorld(); this.lights(dt); this.aim(dt); this.act(dt); }
    dispose() { this.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { o.material.dispose(); } }); this.hull.material.normalMap.dispose(); this.hull.material.roughnessMap.dispose(); }
  };
})((window.Kwento = window.Kwento || {}));
