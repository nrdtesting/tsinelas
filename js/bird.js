/* The bird: a small blue songbird. Body, feathers, colours and movement are all made here.
   Its own space: +X is forward (beak), +Y is up, +Z is its right wing. Metres. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, Q = T.Quaternion, PI = Math.PI, RAD = PI / 180;
  const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
  const HASH = new Float32Array(4096); for (let i = 0; i < 4096; i++) { const s = Math.sin(i * 127.1 + 11.7) * 43758.5453; HASH[i] = s - Math.floor(s); }
  const hash = (n) => HASH[(n * 7) & 4095];
  const wave = (t, s) => 0.5 * Math.sin(t * 1.0 + s * 5.1) + 0.32 * Math.sin(t * 2.33 + s * 9.7) + 0.18 * Math.sin(t * 5.1 + s * 3.3); // calm, never repeating wobble
  /* A spring that never overshoots or explodes, whatever the frame time is. */
  const spring = (o, to, w, dt) => { const y = o.x - to, c = o.v + w * y, e = Math.exp(-w * dt); o.x = to + (y + c * dt) * e; o.v = (o.v - c * w * dt) * e; return o.x; };
  const lin = (r, g, b) => { const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }; return [f(r), f(g), f(b)]; };

  /* ---- outline of the body: x, back, belly, half width ---- */
  const OUTLINE = [
    [0.1140, 0.0222, 0.0142, 0.0046], [0.1105, 0.0272, 0.0098, 0.0092], [0.1050, 0.0338, 0.0050, 0.0145], [0.0970, 0.0402, 0.0000, 0.0196], [0.0870, 0.0447, -0.0046, 0.0232],
    [0.0750, 0.0466, -0.0092, 0.0250], [0.0620, 0.0456, -0.0146, 0.0256], [0.0480, 0.0432, -0.0215, 0.0270], [0.0320, 0.0412, -0.0302, 0.0308], [0.0120, 0.0398, -0.0378, 0.0352],
    [-0.0100, 0.0382, -0.0414, 0.0374], [-0.0320, 0.0352, -0.0402, 0.0362], [-0.0540, 0.0306, -0.0342, 0.0312], [-0.0760, 0.0250, -0.0246, 0.0240], [-0.0960, 0.0200, -0.0142, 0.0168], [-0.1160, 0.0162, -0.0050, 0.0108], [-0.1400, 0.0132, 0.0032, 0.0070]];
  const X0 = OUTLINE[0][0], X1 = OUTLINE[OUTLINE.length - 1][0];
  function outline(x, c) {
    const n = OUTLINE.length; let i = 0; while (i < n - 2 && x < OUTLINE[i + 1][0]) i++;
    const a = OUTLINE[i], b = OUTLINE[i + 1], p = OUTLINE[Math.max(0, i - 1)], q = OUTLINE[Math.min(n - 1, i + 2)], h = b[0] - a[0], t = clamp((x - a[0]) / h);
    const ma = ((b[c] - p[c]) / (b[0] - p[0])) * h, mb = ((q[c] - a[c]) / (q[0] - a[0])) * h, t2 = t * t, t3 = t2 * t;
    return a[c] * (2 * t3 - 3 * t2 + 1) + ma * (t3 - 2 * t2 + t) + b[c] * (3 * t2 - 2 * t3) + mb * (t3 - t2);
  }
  /* Point on the body. th: 0 = belly, PI/2 = right side, PI = back. */
  function skin(x, th, out) {
    const top = outline(x, 1), low = outline(x, 2), w = outline(x, 3), mid = lerp(low, top, 0.47), c = Math.cos(th), s = Math.sin(th);
    return out.set(x, c > 0 ? mid - (mid - low) * c : mid - (top - mid) * c, w * s * (1 + 0.05 * c));
  }
  function skinNormal(x, th, out) {
    const a = new V3(), b = new V3(), e = 0.0012; skin(Math.min(X0, x + e), th, a); skin(Math.max(X1, x - e), th, b); a.sub(b); // forward
    const c = new V3(), d = new V3(); skin(x, th + 0.03, c); skin(x, th - 0.03, d); c.sub(d);
    return out.crossVectors(a, c).normalize();
  }
  const ARC = (() => { const n = 80, a = new Float32Array(n + 1); let px = X0, pt = outline(X0, 1), pl = outline(X0, 2), pw = outline(X0, 3); for (let i = 1; i <= n; i++) { const x = lerp(X0, X1, i / n), t = outline(x, 1), l = outline(x, 2), w = outline(x, 3), d = x - px; a[i] = a[i - 1] + (Math.hypot(d, t - pt) + Math.hypot(d, l - pl) + 2 * Math.hypot(d, w - pw)) / 4; px = x; pt = t; pl = l; pw = w; } return a; })();
  const LEN = ARC[ARC.length - 1];
  const arcAt = (x) => { const f = clamp((X0 - x) / (X0 - X1)) * (ARC.length - 1), i = Math.min(ARC.length - 2, Math.floor(f)); return lerp(ARC[i], ARC[i + 1], f - i); };
  const xAt = (arc) => { let i = 0; while (i < ARC.length - 2 && ARC[i + 1] < arc) i++; return lerp(X0, X1, (i + clamp((arc - ARC[i]) / (ARC[i + 1] - ARC[i] || 1))) / (ARC.length - 1)); };
  const around = (x) => { const a = (outline(x, 1) - outline(x, 2)) / 2, b = outline(x, 3); return PI * (3 * (a + b) - Math.sqrt((3 * a + b) * (a + 3 * b))); };
  const EYE = { x: 0.0885, th: 0.565 * PI, r: 0.0058 };

  /* ---- plumage picture: every small feather is painted one by one, from tail to head ---- */
  const PW = 640, PH = 640, BODY = 488, PAD = 6, ARM0 = 506, ARMH = 130, HALF = PW / 2;
  const BLUE = [12, 106, 172], DEEP = [10, 74, 134], ORANGE = [188, 98, 50], CREAM = [234, 222, 202];
  function plumage() {
    const R = K.rng(11), body = { w: PW, h: BODY, wrap: true, c: new Float32Array(PW * BODY * 3), z: new Float32Array(PW * BODY) }, arm = { w: PW, h: ARMH, wrap: false, c: new Float32Array(PW * ARMH * 3), z: new Float32Array(PW * ARMH) };
    const feather = (B, x0, y0, ang, len, wid, col, tip, loose, soft = 0.3, dim = 0.26, rise = 0.6) => {
      const ca = Math.cos(ang), sa = Math.sin(ang), hw = wid / 2, reach = len * 1.12 + 3, cx = x0 + ca * len * 0.5, cy = y0 + sa * len * 0.5, ex = Math.abs(ca) * reach * 0.56 + Math.abs(sa) * hw + 3, ey = Math.abs(sa) * reach * 0.56 + Math.abs(ca) * hw + 3, id = R() * 999, tone = 1 + (R() - 0.5) * 0.20;
      const xa = Math.max(0, Math.floor(cx - ex)), xb = Math.min(B.w - 1, Math.ceil(cx + ex)), ya = Math.floor(cy - ey), yb = Math.ceil(cy + ey);
      const BC = B.c, BZ = B.z, c0 = col[0], c1 = col[1], c2 = col[2], t0 = tip[0] - c0, t1 = tip[1] - c1, t2 = tip[2] - c2, seed = Math.floor(id);
      for (let y = ya; y <= yb; y++) {
        let row = y; if (B.wrap) row = ((y % B.h) + B.h) % B.h; else if (y < 0 || y >= B.h) continue;
        const dy = y - y0; let a = ((xa - x0) * ca + dy * sa) / len, b = (dy * ca - (xa - x0) * sa) / hw; const da = ca / len, db = -sa / hw;
        for (let x = xa; x <= xb; x++, a += da, b += db) {
          const ab = b < 0 ? -b : b; if (a < 0 || a > 1.12 || ab > 1.05) continue;
          const u = a * 2 - 1, wide = a < 0.5 ? 1 - 0.38 * u * u : a < 1 ? Math.sqrt(1 - u * u * Math.sqrt(u)) : 0;
          const barb = HASH[(((a * len - ab * hw * 0.75) / 1.7 + 64 + (b > 0 ? 500 : 0) + seed) | 0) & 4095]; let e = (wide - ab - barb * loose) / soft; const m = e <= 0 ? 0 : e >= 1 ? 1 : e * e * (3 - 2 * e), i = row * PW + x, o = i * 3;
          const u2 = u - 0.2, back = u2 < 0 ? 1 : u2 < 1 ? Math.sqrt(1 - u2 * u2 * Math.sqrt(u2)) : 0; e = (back - ab * 0.95) / 0.35; const keep = (1 - m) * (1 - (1 - m) * (e <= 0 ? 0 : e >= 1 ? 1 : e) * dim);
          if (m > 0) {
            const g = a > 0.8 ? 1 : a * 1.25, l = m * tone * (0.86 + 0.16 * g * g * (3 - 2 * g) - 0.05 * ab * ab + 0.24 * (barb - 0.5)), f = a > 0.62 ? (a - 0.62) * 1.45 : 0;
            BC[o] = BC[o] * keep + (c0 + t0 * f) * l; BC[o + 1] = BC[o + 1] * keep + (c1 + t1 * f) * l; BC[o + 2] = BC[o + 2] * keep + (c2 + t2 * f) * l; BZ[i] = BZ[i] * (1 - m) + (a * rise + 0.12 * (1 - ab * ab) + 0.26 * barb) * m;
          } else { BC[o] *= keep; BC[o + 1] *= keep; BC[o + 2] *= keep; }
        }
      }
    };
    const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
    const colour = (x, s, n) => { // s: 0 belly .. 1 back
      const line = x > 0.092 ? 0.22 : x > 0.060 ? lerp(0.44, 0.22, smooth(0.060, 0.092, x)) : x > 0.01 ? lerp(0.53, 0.44, smooth(0.01, 0.060, x)) : lerp(0.36, 0.53, smooth(-0.09, 0.01, x)); // where blue meets orange
      const pale = smooth(0.020, -0.070, x) * 0.50; let c = mix(ORANGE, [222, 146, 84], smooth(0.42, 0.10, s) * 0.5 + n * 0.3);
      c = mix(c, CREAM, smooth(pale + 0.07, pale - 0.05, s + n * 0.10) * smooth(0.016, -0.012, x));
      let b = mix(BLUE, DEEP, smooth(0.80, 1.0, s) * 0.30 + n * 0.35); b = mix(b, [52, 126, 172], smooth(0.05, 0.0, x) * smooth(-0.04, 0.02, x) * 0.22); if (x > 0.085) b = mix(b, [10, 56, 104], smooth(0.095, 0.110, x) * 0.7);
      return mix(c, b, smooth(line - 0.045, line + 0.045, s + (n - 0.5) * 0.09));
    };
    for (let y = 0; y < BODY; y += 8) for (let x = 0; x < PW; x += 8) { const c = colour(xAt(((x + 4) / PW) * LEN), 1 - Math.abs(((y + 4) / BODY) * 2 - 1), 0.5); for (let j = y; j < y + 8; j++) for (let i = x, o = (j * PW + x) * 3; i < x + 8; i++) { body.c[o++] = c[0] * 0.62; body.c[o++] = c[1] * 0.62; body.c[o++] = c[2] * 0.62; } }
    const px = PW / LEN; let arc = LEN * 1.0, odd = 0;
    while (arc > -0.004) {
      const x = xAt(Math.max(0, arc)), big = smooth(0.100, 0.035, x), len = lerp(0.0060, 0.0190, big), wid = lerp(0.0032, 0.0115, big), ring = Math.max(0.03, around(x)), n = Math.max(7, Math.round(ring / (wid * 0.60))); odd = 0.5 - odd;
      for (let k = 0; k < n; k++) {
        const v = (k + odd + (R() - 0.5) * 0.45) / n, s = 1 - Math.abs(v * 2 - 1), low = smooth(0.55, 0.25, s) * big, c = colour(x - len * 0.6, s, R()), tip = s > 0.5 ? mix(c, [74, 146, 184], 0.35) : mix(c, [240, 212, 176], 0.42);
        feather(body, arc * px + (R() - 0.5) * len * px * 0.5, v * BODY, (R() - 0.5) * 0.35, len * px * (0.9 + 0.3 * R()) * (1 + low * 0.3), Math.min(BODY / 5, (wid / ring) * BODY * (0.9 + 0.25 * R()) * (1 + low * 0.15)), c, tip, lerp(0.75, 0.42, big) + low * 0.35, 0.55, lerp(0.05, 0.13, big) * (1 - low * 0.5), lerp(0.12, 0.30, big));
      }
      arc -= len * 0.34;
    }
    // skin round the eye: a dark rim, a thin pale ring, a dark line to the beak
    const ex = (arcAt(EYE.x) / LEN) * PW, ering = around(EYE.x);
    for (const side of [1, -1]) {
      const ey = (side > 0 ? EYE.th / (2 * PI) : 1 - EYE.th / (2 * PI)) * BODY;
      for (let y = Math.floor(ey - 38); y < ey + 38; y++) for (let x = Math.floor(ex - 56); x < ex + 38; x++) {
        if (x < 0) continue; const dx = ((x - ex) / PW) * LEN, dy = ((y - ey) / BODY) * ering, d = Math.hypot(dx, dy) * 1000, i = (y * PW + x) * 3, an = Math.atan2(dy, dx);
        const ring = smooth(5.1, 5.6, d) * smooth(6.9, 6.0, d) * (0.40 + 0.35 * Math.sin(an * 2 + 0.6)), rim = smooth(5.5, 5.0, d), line = smooth(1.9, 0.6, Math.abs(dy * 1000 * side + dx * 140)) * smooth(-4, -6, dx * 1000) * 0.55, soft = smooth(9.5, 6, d) * 0.22, dark = Math.max(rim, line, soft);
        for (let k = 0; k < 3; k++) { body.c[i + k] = lerp(body.c[i + k], [16, 13, 15][k], dark); body.c[i + k] = lerp(body.c[i + k], [206, 196, 186][k], ring); }
      }
    }
    // small coverts on the arm: left half of the strip is the top, right half the underside
    for (let half = 0; half < 2; half++) {
      const x0 = half * HALF; let row = ARMH * 0.98, o2 = 0; const base = half ? [190, 176, 166] : BLUE;
      for (let y = 0; y < ARMH; y++) for (let x = x0; x < x0 + HALF; x++) for (let k = 0; k < 3; k++) arm.c[(y * PW + x) * 3 + k] = base[k] * 0.6;
      while (row > -21) { o2 = 0.5 - o2; const n = 15; for (let k = -1; k <= n; k++) { const X = x0 + ((k + o2 + (R() - 0.5) * 0.3) / n) * HALF, near = smooth(38, 0, row), n1 = R(); const c = half ? mix(mix(base, [222, 210, 196], n1), [206, 150, 104], near * 0.5) : mix(mix(BLUE, DEEP, n1 * 0.5), [52, 128, 200], near * 0.45); if (X < x0 + 13 && half) continue; if (X > HALF - 13 && !half) continue; feather(arm, X, row, PI / 2 + (R() - 0.5) * 0.3, 37 * (0.9 + 0.3 * R()), 27, c, half ? [226, 214, 200] : mix(c, [70, 148, 200], 0.35), 0.45, 0.5, 0.14, 0.4); } row -= 11; }
    }
    // join both parts and turn the heights into a normal map
    const rgba = new Uint8Array(PW * PH * 4), nrm = new Uint8Array(PW * PH * 4);
    const line = (B, y) => (B.wrap ? ((y % B.h) + B.h) % B.h : clamp(y, 0, B.h - 1)) * PW;
    for (let y = 0; y < PH; y++) {
      const isBody = y < PAD * 2 + BODY, B = isBody ? body : arm, yy = isBody ? y - PAD : y - ARM0, C = B.c, Z = B.z, r0 = line(B, yy), r1 = line(B, yy + 1), r2 = line(B, yy - 1);
      for (let x = 0, o = y * PW * 4; x < PW; x++, o += 4) {
        const s = (r0 + x) * 3, nx = clamp((Z[r0 + (x ? x - 1 : 0)] - Z[r0 + (x < PW - 1 ? x + 1 : x)]) * 1.5, -0.75, 0.75), ny = clamp((Z[r2 + x] - Z[r1 + x]) * 1.5, -0.75, 0.75), l = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
        rgba[o] = Math.min(255, C[s]); rgba[o + 1] = Math.min(255, C[s + 1]); rgba[o + 2] = Math.min(255, C[s + 2]); nrm[o] = nx * l + 127.5; nrm[o + 1] = ny * l + 127.5; nrm[o + 2] = l + 127.5; rgba[o + 3] = nrm[o + 3] = 255;
      }
    }
    return { map: picture(rgba, PW, PH, true), nrm: picture(nrm, PW, PH, false) };
  }
  function picture(data, w, h, colour) {
    const t = new T.DataTexture(data, w, h, T.RGBAFormat, T.UnsignedByteType); t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }

  /* ---- four kinds of single feathers next to each other: long wing, short wing, tail, small body feather.
     red = fine barbs, green = how blue, blue = shaft, alpha = shape ---- */
  function vanes() {
    const C = 96, H = 384, W = C * 4, d = new Uint8Array(W * H * 4);
    const KIND = [
      { shaft: -0.34, len: 120, l: (a) => (0.36 - 0.13 * smooth(0.45, 0.75, a)), r: (a) => 0.92 - 0.42 * smooth(0.55, 1, a), tip: 0.90, pw: 1.7, cut: 0.86 },
      { shaft: -0.18, len: 90, l: () => 0.62, r: () => 1.0, tip: 0.86, pw: 2.6, cut: 0.90 },
      { shaft: -0.22, len: 110, l: (a) => 0.42 + 0.12 * a, r: (a) => 0.70 + 0.34 * a, tip: 0.93, pw: 2.4, cut: 0.90 },
      { shaft: 0, len: 46, l: () => 0.92, r: () => 0.92, tip: 0.55, pw: 2.2, cut: 0.55 }];
    KIND.forEach((q, n) => {
      for (let y = 0; y < H; y++) for (let x = 0; x < C; x++) {
        const a = (y + 0.5) / H, X = ((x + 0.5) / C) * 2 - 1, s = X - q.shaft * (1 - 0.35 * a * a), side = s < 0 ? 0 : 1, as = Math.abs(s), o = (y * W + n * C + x) * 4;
        const run = a * q.len - as * (side ? 9 : 6) * (n === 3 ? 0.8 : 1), id = Math.floor(run), barb = hash(id + side * 300 + n * 77), clump = hash(Math.floor(run / (n === 3 ? 2 : 5)) * 3.7 + side * 91 + n * 13), fr = run - id;
        let wide = side ? q.r(a) : q.l(a); const over = Math.max(0, (a - as * 0.05 - q.tip) / (1.0 - q.tip)); wide *= over > 0 ? Math.pow(Math.max(0, 1 - Math.pow(over, q.pw)), 0.6) : 1; wide *= smooth(n === 3 ? -0.15 : 0.015, n === 3 ? 0.30 : 0.13, a);
        wide -= (n === 3 ? 0.20 * barb + 0.10 * clump : 0.05 * barb); let edge = wide - as; if (clump > q.cut) edge -= smooth(0.55, 1.0, as / Math.max(0.05, wide)) * 0.22 * (0.5 + 0.5 * Math.cos((run / (n === 3 ? 2 : 5) - Math.floor(run / (n === 3 ? 2 : 5)) - 0.5) * PI * 2)); // a few places where the vane has split
        const sr = lerp(n === 3 ? 0.020 : 0.050, 0.010, a), shaft = smooth(sr * 1.3, sr * 0.6, as) * (n === 3 ? 0.4 : 1), quill = a < 0.985 && a > 0.0 ? smooth(sr * 1.2, sr * 0.7, as) : 0;
        d[o] = 255 * clamp(0.56 + 0.17 * (barb - 0.5) + 0.16 * (clump - 0.5) + 0.10 * Math.cos((fr - 0.5) * 6.28) - 0.18 * as + (n === 3 ? 0.18 * (a - 0.4) : 0));
        d[o + 1] = 255 * clamp(n === 3 ? 0.55 + 0.5 * smooth(0.15, 0.6, a) : (side ? 0.62 - 0.55 * as : 1.0) * (n === 0 ? 1 - 0.72 * smooth(0.62, 0.95, a) : 1) + 0.05);
        d[o + 2] = 255 * shaft; d[o + 3] = 255 * Math.max(clamp(edge * 26 / (n === 3 ? 3.2 : 1) + 0.5), n === 3 ? 0 : quill * smooth(1.0, 0.97, a));
      }
    });
    return picture(d, W, H, false);
  }

  /* ---- materials ---- */
  const LIGHT = 'reflectedLight.directDiffuse += irradiance * diffuseBRDF * ( 1.0 - F );';
  function light(code) { // changes only the matte light
    const c = T.ShaderChunk.lights_physical_pars_fragment; if (c.indexOf(LIGHT) < 0) { console.warn('bird: light code not found'); return c; } return c.replace(LIGHT, code);
  }
  function plumageMaterial(tex) {
    const m = new T.MeshStandardMaterial({ map: tex.map, normalMap: tex.nrm, normalScale: new T.Vector2(0.85, 0.85), roughness: 0.74, vertexColors: true });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aux; varying vec2 vAux;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAux = aux;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vAux;') // aux.x: 0 feathers, 1 beak, 2 eye, 3 legs. aux.y: how open to the sky
        .replace('#include <map_fragment>', 'float bare = step( 0.5, vAux.x ), eye = step( 1.5, vAux.x ) * step( vAux.x, 2.5 );\ndiffuseColor.rgb *= mix( texture2D( map, vMapUv ).rgb, vec3( 1.0 ), bare );')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( roughness, mix( 0.42, 0.06, eye ), bare );')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( mix( normal, nonPerturbedNormal, bare ) );')
        .replace('#include <lights_physical_pars_fragment>', light(`float ndl = dot( geometryNormal, directLight.direction ), nv = saturate( dot( geometryNormal, geometryViewDir ) ), fluff = 1.0 - step( 0.5, vAux.x );
          vec3 soft = mix( vec3( dotNL ), vec3( smoothstep( -0.34, 1.0, ndl ), smoothstep( -0.24, 1.0, ndl ), smoothstep( -0.18, 1.0, ndl ) ), fluff ) * directLight.color;
          reflectedLight.directDiffuse += soft * diffuseBRDF;
          float behind = saturate( dot( - directLight.direction, geometryViewDir ) * 0.75 + 0.25 );
          reflectedLight.directDiffuse += fluff * directLight.color * behind * pow( 1.0 - nv, 3.5 ) * smoothstep( -0.55, 0.45, ndl ) * ( material.diffuseColor * 0.5 + vec3( 0.20, 0.105, 0.045 ) ) * 0.85;`))
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vAux.y; reflectedLight.indirectSpecular *= mix( vAux.y * 0.35, 1.0, bare );')
        .replace('#include <opaque_fragment>', 'outgoingLight += eye * ( smoothstep( 0.945, 0.972, dot( normal, normalize( vec3( 0.36, 0.52, 0.78 ) ) ) ) * vec3( 2.2, 1.9, 1.6 ) + smoothstep( 0.55, 1.0, dot( normal, normalize( vec3( -0.35, -0.5, 0.75 ) ) ) ) * vec3( 0.045, 0.022, 0.010 ) );\n#include <opaque_fragment>');
    };
    return m;
  }
  const BEND = `attribute vec4 fa; attribute float fbend;
    vec3 bent( vec3 p ) { float e = p.y * p.y; return vec3( p.x + fa.z * fa.y * e, p.y * ( 1.0 - 0.55 * fbend * fbend * e ), p.z + fbend * e - fa.w * p.x * p.x ); }`;
  const VANE = 'vMapUv = vec2( ( fa.x + 0.5 + 0.492 * position.x * fa.y ) * 0.25, position.y );';
  function featherMaterial(map) {
    const m = new T.MeshStandardMaterial({ map, roughness: 0.62, side: T.DoubleSide, alphaTest: 0.36, alphaToCoverage: true });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND + '\nattribute vec4 fb; varying vec4 vTint; varying vec3 vAcross; varying vec2 vCard; varying float vSide;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n' + VANE + '\nvTint = fb; vCard = vec2( fa.x, position.y ); vSide = position.x * fa.y; vAcross = normalize( normalMatrix * ( mat3( instanceMatrix ) * vec3( 1.0, 0.0, 0.0 ) ) ) * position.x;')
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize( vec3( 2.0 * fa.w * position.x, - 2.0 * fbend * position.y, 1.0 ) );').replace('#include <begin_vertex>', 'vec3 transformed = bent( position );');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vTint; varying vec3 vAcross; varying vec2 vCard; varying float vSide; vec4 vane;')
        .replace('#include <map_fragment>', `vane = texture2D( map, vMapUv ); diffuseColor.a = vane.a; float small = step( 2.5, vCard.x );
          vec3 above = vTint.rgb * mix( vec3( 0.26, 0.27, 0.34 ), vec3( 1.0 ), vane.g ) * ( 0.42 + 1.05 * vane.r ); above = mix( above, vec3( 0.020, 0.018, 0.022 ), vane.b * 0.72 );
          vec3 below = mix( vec3( 0.235, 0.205, 0.200 ), vTint.rgb, mix( 0.16, 0.7, small ) ) * ( 0.50 + 0.85 * vane.r ) * mix( 0.82, 1.0, vane.g ); below = mix( below, vec3( 0.46, 0.38, 0.30 ), vane.b * 0.55 );
          diffuseColor.rgb = gl_FrontFacing ? above : below;`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize( normal + vAcross * 0.22 );')
        .replace('#include <lights_physical_pars_fragment>', light(`float ndl = dot( geometryNormal, directLight.direction );
          reflectedLight.directDiffuse += smoothstep( -0.12, 1.0, ndl ) * directLight.color * diffuseBRDF;
          float inner = smoothstep( 0.05, 0.55, vSide ), big = step( vCard.x, 2.5 ), under = gl_FrontFacing ? 0.30 : 1.0; // where two feathers overlap less light comes through
          float thin = mix( 0.40, 1.20, vane.r ) * ( 1.0 - 0.8 * vane.b ) * under * mix( 0.6, mix( 1.35, 0.50, inner * smoothstep( 1.0, 0.86, vCard.y ) ) * mix( 0.35, 1.0, smoothstep( 0.25, 0.60, vCard.y ) ), big );
          reflectedLight.directDiffuse += directLight.color * pow( saturate( - ndl ), 0.8 ) * thin * mix( vec3( 0.235, 0.125, 0.058 ), vTint.rgb * vec3( 1.0, 0.72, 0.5 ), 0.30 ) * RECIPROCAL_PI * 1.7;
          float behind = saturate( dot( - directLight.direction, geometryViewDir ) ), nv = saturate( dot( geometryNormal, geometryViewDir ) );
          reflectedLight.directDiffuse += directLight.color * behind * pow( 1.0 - nv, 3.0 ) * vec3( 0.10, 0.052, 0.022 );`))
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vTint.a; reflectedLight.indirectSpecular *= vTint.a * 0.4;');
    };
    const depth = new T.MeshDepthMaterial({ map, alphaTest: 0.5, side: T.DoubleSide });
    depth.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + BEND).replace('#include <uv_vertex>', '#include <uv_vertex>\n' + VANE).replace('#include <begin_vertex>', 'vec3 transformed = bent( position );'); };
    return { m, depth };
  }

  /* ---- one wingbeat, in degrees. 0 = top, first half goes down, second half comes up.
     raise, forward, nose-down twist, elbow bend, wrist bend, hand up/down, hand twist ---- */
  const BEAT = [
    [64, 42, 6, -27, -42, -26, 10, 46], [-8, 2, 10, 18, 21, 8, -7, -13], [-4, 9, 11, 6, -2, -11, -13, -8],
    [18, 5, 0, 2, 12, 44, 62, 46], [22, 6, 0, 2, 15, 58, 90, 62], [-2, 11, 13, 9, 1, -17, -25, -15], [0, 11, 13, 7, -4, -13, -15, -6]];
  const MEAN = [10, 4, -2, 8, 10, -4, 0], GLIDE = [21, 4, 1, 9, 12, 6, 1], LUTN = 64;
  const LUT = BEAT.map((k) => { const o = new Float32Array(LUTN + 1); for (let i = 0; i <= LUTN; i++) { const f = ((i % LUTN) / LUTN) * 8, a = Math.floor(f), t = f - a, p0 = k[(a + 7) % 8], p1 = k[a], p2 = k[(a + 1) % 8], p3 = k[(a + 2) % 8]; o[i] = 0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t * t * t); } return o; });
  const beat = (c, p) => { p = (p - Math.floor(p)) * LUTN; const i = Math.floor(p); return lerp(LUT[c][i], LUT[c][i + 1], p - i); };

  /* arm: shoulder 0-5 elbow 5-10 wrist 10-14 fingertip */
  const J = 15, RING = 12, CH = [1, 0.75, 0.5, 0.28, 0.1, 0, 0, 0.1, 0.3, 0.55, 0.8, 1], SHOULDER = [0.030, 0.0200, 0.0190], HUM = 0.044, FORE = 0.060, HAND = 0.046;
  const UP = 0, FWD = 1, TWIST = 2, ELBOW = 3, WRIST = 4, DROOP = 5, HTWIST = 6;

  class Bird {
    static async load() { const b = new Bird(); b.build(); return b; }

    build() {
      this.root = new T.Group(); this.model = new T.Group(); this.root.add(this.model); this.model.rotation.order = 'YZX';
      this.velocity = new V3(-1.8, 0, 0); this.forward = new V3(-1, 0, 0); this.state = 'fly'; this.heading = -1; this.hitRadius = 0.34; this.cruiseY = 2; this.cruise = 1.8; this.turnToCamera = true;
      this.tex = plumage(); this.mat = plumageMaterial(this.tex); this.buildBody(); this.buildArms(); this.buildFeathers();
      this.acc = new V3(); this.felt = new V3(); this.old = new V3(); this.targetV = new V3(); this.targetOld = new V3(); this.offset = new V3(-0.6, 1.6, 0); this.want = new V3(); this.noWind = new V3(); this.v = new V3(); this.q = new Q(); this.e = new T.Euler(0, 0, 0, 'YZX');
      this.angL = new Float32Array(7); this.angR = new Float32Array(7);
      this.reset(0, 2, 0, -1);
    }

    /* ---- body, beak, eyes and legs in one mesh ---- */
    buildBody() {
      const P = [], N = [], C = [], A = [], U = [], SI = [], SW = [], I = [], v = new V3(), n = new V3();
      const B = { body: 0, neck: 1, head: 2, tail: 3, legR: 4, footR: 5, legL: 6, footL: 7 };
      const add = (p, nn, c, kind, ao, u, w, si, sw) => { P.push(p.x, p.y, p.z); N.push(nn.x, nn.y, nn.z); C.push(...c); A.push(kind, ao); U.push(u, w); SI.push(...si); SW.push(...sw); return P.length / 3 - 1; };
      const NX = 44, NA = 32, white = [1, 1, 1];
      for (let i = 0; i <= NX; i++) {
        const x = lerp(X0, X1, Math.pow(i / NX, 1.22)), u = arcAt(x) / LEN, h = smooth(0.046, 0.078, x), k = smooth(0.020, 0.052, x) - h, t = smooth(-0.075, -0.115, x);
        for (let j = 0; j <= NA; j++) {
          const th = (j / NA) * 2 * PI; skin(x, th, v); skinNormal(x, th, n); const s = 1 - Math.abs((j / NA) * 2 - 1), wingShade = Math.exp(-Math.pow((s - 0.62) / 0.16, 2)) * smooth(0.055, 0.02, x) * smooth(-0.08, -0.03, x);
          add(v, n, white, 0, clamp(0.62 + 0.42 * smooth(0, 0.8, s) - 0.40 * wingShade, 0.2, 1), u, (PAD + (j / NA) * BODY) / PH, [B.body, B.neck, B.head, B.tail], [1 - h - k - t, k, h, t]);
        }
      }
      for (let i = 0; i < NX; i++) for (let j = 0; j < NA; j++) { const a = i * (NA + 1) + j, b = a + NA + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
      // rings joined into a tube; used for the beak, eyes, legs and toes
      const tube = (rings, seg, c, kind, ao, bone, uv = [0, 0]) => {
        const s0 = P.length / 3; rings.forEach((r) => { for (let j = 0; j < seg; j++) { r((j / seg) * 2 * PI, v); add(v, n.set(0, 0, 0), typeof c === 'function' ? c(v) : c, kind, ao, uv[0], uv[1], [bone, 0, 0, 0], [1, 0, 0, 0]); } });
        for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < seg; j++) { const a = s0 + i * seg + j, b = s0 + i * seg + ((j + 1) % seg); I.push(a, a + seg, b, b, a + seg, b + seg); }
        const e1 = new V3(), e2 = new V3(), f = new V3(), g = (k, o) => o.fromArray(P, k * 3); // soft normals
        for (let i = 0; i < rings.length; i++) for (let j = 0; j < seg; j++) { const k = s0 + i * seg + j, a = s0 + Math.min(rings.length - 1, i + 1) * seg + j, b = s0 + Math.max(0, i - 1) * seg + j, c2 = s0 + i * seg + ((j + 1) % seg), d = s0 + i * seg + ((j + seg - 1) % seg); g(a, e1).sub(g(b, f)); g(c2, e2).sub(g(d, f)); f.crossVectors(e1, e2); if (f.lengthSq() < 1e-16) f.copy(e1); f.normalize().toArray(N, k * 3); }
        return s0;
      };
      // beak: two slim halves that meet in a line, the upper one slightly longer and bent down at the tip
      const beak = (up) => { const L = up ? 0.0268 : 0.0246, r = []; for (let i = 0; i <= 7; i++) { const t = i / 7, x = 0.1085 + L * t, yl = 0.0184 - 0.0006 * t - 0.0022 * t * t * t, w = 0.0051 * Math.pow(1 - t, 0.85) + 0.00018, h = (up ? 0.0052 : 0.0030) * Math.pow(1 - t * t, 0.75) * (1 - 0.35 * t) + 0.0002; r.push((a, o) => { const s = Math.sin(a), y = up ? Math.max(-0.12, s) : Math.min(0.10, s); o.set(x, yl + (up ? 0.00012 : -0.00022) + y * h, Math.cos(a) * w * (up ? 1 : 0.9)); }); } return r; };
      tube(beak(true), 10, (p) => { const k = smooth(0.112, 0.120, p.x); return [lerp(0.030, 0.014, k), lerp(0.025, 0.013, k), lerp(0.024, 0.015, k)]; }, 1, 0.9, B.head); tube(beak(false), 8, (p) => { const k = smooth(0.110, 0.124, p.x); return [lerp(0.075, 0.020, k), lerp(0.050, 0.017, k), lerp(0.032, 0.017, k)]; }, 1, 0.7, B.head);
      for (const s of [1, -1]) { // eyes
        const c = new V3(), m = new V3(); skin(EYE.x, s * EYE.th, c); skinNormal(EYE.x, s * EYE.th, m); c.addScaledVector(m, -EYE.r * 0.50); const s0 = P.length / 3, ny = 8, na = 12;
        for (let i = 0; i <= ny; i++) for (let j = 0; j <= na; j++) { const a = (i / ny) * PI, b = (j / na) * 2 * PI; n.set(Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)); v.copy(c).addScaledVector(n, EYE.r); add(v, n, [0.011, 0.007, 0.005], 2, 1, 0, 0, [B.head, 0, 0, 0], [1, 0, 0, 0]); }
        for (let i = 0; i < ny; i++) for (let j = 0; j < na; j++) { const a = s0 + i * (na + 1) + j, b = a + na + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
      }
      const hip = (this.hip = new V3(-0.034, -0.0265, 0.0140)), SHIN = (this.shin = 0.036), horn = [0.034, 0.024, 0.020], creamUV = [arcAt(-0.07) / LEN, (PAD + BODY * 0.02) / PH];
      for (const s of [1, -1]) { // legs hang straight down here; the bones tuck them in
        const L = s > 0 ? B.legR : B.legL, F = s > 0 ? B.footR : B.footL, hx = hip.x, hy = hip.y, hz = hip.z * s;
        tube([[0.004, 0.0095], [-0.006, 0.0080], [-0.013, 0.0048], [-0.018, 0.0022]].map(([y, r]) => (a, o) => o.set(hx + Math.cos(a) * r * 1.25, hy + y, hz - Math.sin(a) * r)), 8, white, 0, 0.6, L, creamUV);
        tube([[-0.012, 0.0014], [-0.024, 0.0011], [-SHIN, 0.0013]].map(([y, r]) => (a, o) => o.set(hx + Math.cos(a) * r, hy + y, hz - Math.sin(a) * r)), 5, horn, 3, 0.7, L);
        for (const [an, len] of [[0, 0.0165], [0.52, 0.0135], [-0.52, 0.0135], [PI, 0.0115]]) { const dx = Math.cos(an), dz = Math.sin(an), pt = [[0, 0, 0.0012], [0.45, -0.0012, 0.0010], [0.8, -0.0050, 0.0009], [1.0, -0.0100, 0.0002]]; tube(pt.map(([f, y, r]) => (a, o) => o.set(hx + dx * len * f - dz * Math.cos(a) * r, hy - SHIN + y + Math.sin(a) * r, hz + dz * len * f + dx * Math.cos(a) * r)), 5, horn, 3, 0.7, F); }
      }
      const g = new T.BufferGeometry(); const f = (k, a, c) => g.setAttribute(k, new T.Float32BufferAttribute(a, c)); f('position', P, 3); f('normal', N, 3); f('color', C, 3); f('aux', A, 2); f('uv', U, 2); f('skinWeight', SW, 4); g.setAttribute('skinIndex', new T.Uint16BufferAttribute(SI, 4)); g.setIndex(I);
      const pivot = [[0, 0, 0], [0.040, 0.010, 0], [0.050, 0.013, 0], [-0.092, 0.010, 0], [hip.x, hip.y, hip.z], [hip.x, hip.y - SHIN, hip.z], [hip.x, hip.y, -hip.z], [hip.x, hip.y - SHIN, -hip.z]];
      const bones = (this.bones = pivot.map((p) => { const b = new T.Bone(); b.position.fromArray(p); b.userData.p = new V3().fromArray(p); this.model.add(b); return b; }));
      const m = (this.body = new T.SkinnedMesh(g, this.mat)); this.model.add(m); m.bind(new T.Skeleton(bones, pivot.map((p) => new T.Matrix4().makeTranslation(-p[0], -p[1], -p[2]))), new T.Matrix4());
      m.boundingSphere = new T.Sphere(new V3(), 0.42); m.castShadow = m.receiveShadow = true;
      this.feet = new T.Object3D(); this.model.add(this.feet);
    }

    /* ---- the fleshy part of both wings: reshaped every frame from the arm bones ---- */
    buildArms() {
      const n = J * RING * 2, g = new T.BufferGeometry(), uv = new Float32Array(n * 2), aux = new Float32Array(n * 2), I = [];
      for (let s = 0; s < 2; s++) for (let j = 0; j < J; j++) for (let i = 0; i < RING; i++) {
        const o = (s * J * RING + j * RING + i) * 2, under = i > 5; uv[o] = (under ? HALF + 5 + (j / (J - 1)) * (HALF - 11) : 5 + (j / (J - 1)) * (HALF - 21)) / PW; uv[o + 1] = (ARM0 + 2 + CH[i] * (ARMH - 5)) / PH; aux[o + 1] = under ? 0.55 + 0.25 * (j / J) : 0.7 + 0.3 * smooth(0, 5, j);
        if (j < J - 1 && i < RING - 1 && i !== 5) { const a = s * J * RING + j * RING + i, b = a + 1, c = a + RING, d = c + 1; s ? I.push(a, b, c, c, b, d) : I.push(a, c, b, b, c, d); }
      }
      for (const [k, c] of [['position', 3], ['normal', 3]]) { const a = new T.BufferAttribute(new Float32Array(n * c), c); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); }
      g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setAttribute('aux', new T.BufferAttribute(aux, 2)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3).fill(1), 3)); g.setIndex(I); g.boundingSphere = new T.Sphere(new V3(), 0.42);
      const m = (this.arms = new T.Mesh(g, this.mat)); m.castShadow = m.receiveShadow = true; this.model.add(m);
      const f = () => new Float32Array(J * 3); this.W = { M: f(), LE: f(), TE: f(), N: f(), T: new Float32Array(J), P: new Float32Array(J * RING * 3), x: new V3(), y: new V3(), z: new V3(), yf: new V3(), xm: new V3(), ym: new V3(), zm: new V3(), dE: new V3(), dW: new V3(), dT: new V3(), qs: new Q(), q: new Q(), q2: new Q(), e: new T.Euler(), E: new V3(), Wr: new V3(), H: new V3(), d: new V3(), n: new V3() };
      for (let j = 0; j < J; j++) this.W.T[j] = j < 5 ? lerp(0.0100, 0.0078, j / 5) : j < 10 ? lerp(0.0078, 0.0056, (j - 5) / 5) : lerp(0.0056, 0.0012, (j - 10) / 4);
    }

    /* ---- every larger feather is one small bent card ---- */
    buildFeathers() {
      const R = K.rng(29), F = [], blue = lin(8, 108, 174), deep = lin(8, 80, 142), bright = lin(20, 126, 190), cream = lin(222, 208, 190), grey = lin(176, 164, 158), orange = lin(190, 106, 56);
      const vary = (c, k = 0.16) => { const t = 1 + (R() - 0.5) * 2 * k, h = (R() - 0.5) * 0.08; return [c[0] * t * (1 + h), c[1] * t, c[2] * t * (1 - h)]; };
      const add = (o) => { F.push(Object.assign({ kind: 3, side: 1, group: 0, s: 0, c: 0.6, lift: 0, end: 0, g: 0, roll: 0, sign: 1, give: 0, curve: -0.05, sweep: 0, camber: 0.03, ao: 1, flip: 1, L: 0, W: 0, a: 0, k: 0, up: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, dz: 0, seed: 0, tint: null }, o)); }; // always the same fields in the same order: faster every frame
      for (const side of [1, -1]) {
        const start = F.length, w = (o) => add({ side, flip: side * (o.sign || 1), group: 1, ...o });
        const PL = [0.096, 0.103, 0.111, 0.121, 0.132, 0.142, 0.149, 0.150, 0.138]; // long hand feathers, inside to outside
        for (let i = 0; i < 9; i++) { const k = i / 8; w({ kind: 0, s: lerp(10.2, 13.9, k), g: lerp(0.53, 1, k), L: PL[i] * (0.985 + 0.03 * R()), W: lerp(0.0290, 0.0215, k), roll: 0.16, give: lerp(0.55, 1.15, k), sweep: lerp(0.35, 0.9, k), camber: 0.022, tint: vary(blue, 0.10), ao: 0.95, lift: -0.0004 * i }); }
        for (let i = 0; i < 6; i++) { const k = i / 5; w({ kind: 1, s: lerp(9.7, 5.4, k), g: lerp(0.49, 0.20, k), L: lerp(0.092, 0.086, k) * (0.98 + 0.04 * R()), W: 0.0300, roll: 0.13, give: 0.42, sweep: 0.25, camber: 0.028, tint: vary(blue, 0.10), ao: 0.95, lift: 0.0004 * i }); }
        for (let i = 0; i < 6; i++) { const k = i / 5; w({ kind: 1, s: lerp(4.7, 0.4, k), g: lerp(0.17, 0.0, k), L: lerp(0.083, 0.058, k), W: 0.0300, roll: 0.10, give: 0.25, sweep: 0.2, camber: 0.03, tint: vary(deep, 0.12), ao: 0.85, lift: 0.002 + 0.0004 * i }); }
        for (let i = 0; i < 9; i++) { const k = i / 8; w({ kind: 1, s: lerp(10.2, 13.6, k), c: 0.55, g: lerp(0.54, 0.99, k), L: lerp(0.047, 0.040, k), W: lerp(0.0180, 0.0110, k), roll: 0.14, give: 0.2, lift: 0.9, end: 0.0022, sweep: 0.3, tint: vary(deep, 0.12) }); }
        for (let i = 0; i < 10; i++) { const k = i / 9; w({ kind: 1, s: lerp(9.8, 0.8, k), c: 0.58, g: lerp(0.50, 0.04, k), L: lerp(0.043, 0.047, k), W: 0.0245, roll: 0.12, give: 0.15, lift: 0.95, end: 0.0030, sweep: 0.2, tint: vary(bright, 0.10) }); }
        for (let i = 0; i < 10; i++) { const k = i / 9; w({ kind: 3, s: lerp(10.0, 0.6, k), c: 0.34, g: lerp(0.50, 0.04, k), L: 0.031, W: 0.0220, roll: 0.10, lift: 1.05, end: 0.0050, tint: vary(blue, 0.14) }); }
        for (let i = 0; i < 3; i++) w({ kind: 0, s: 10.1 + i * 0.35, c: 0.10 + i * 0.05, g: 0.93 - i * 0.04, L: 0.036 - i * 0.007, W: 0.0105, roll: 0.1, lift: 1.0, end: 0.003 + i * 0.0006, sweep: 0.4, tint: vary(deep, 0.1), group: 2 });
        for (let i = 0; i < 8; i++) { const k = i / 7; w({ kind: 3, sign: -1, s: lerp(10.2, 13.4, k), c: 0.40, g: lerp(0.54, 0.98, k), L: lerp(0.050, 0.038, k), W: lerp(0.017, 0.010, k), roll: 0.15, lift: 0.5, end: 0.0034, tint: vary(grey, 0.10), ao: 0.8 }); }
        for (let i = 0; i < 9; i++) { const k = i / 8; w({ kind: 3, sign: -1, s: lerp(9.8, 0.5, k), c: 0.36, g: lerp(0.50, 0.03, k), L: lerp(0.048, 0.054, k), W: 0.024, roll: 0.10, lift: 0.5, end: 0.0032, tint: vary(k > 0.6 ? cream : grey, 0.10), ao: 0.72 }); }
        this[side > 0 ? 'wingR' : 'wingL'] = [start, F.length];
      }
      this.tailRange = [F.length];
      for (let i = 0; i < 12; i++) { const a = (i - 5.5) / 5.5, k = Math.abs(a); add({ kind: 2, a, k, flip: a > 0 ? 1 : -1, L: 0.116 + 0.004 * k, W: 0.0235, camber: 0.020, sweep: 0.20, tint: vary(k > 0.9 ? deep : blue, 0.09), ao: 0.95, group: 3 }); }
      for (let i = 0; i < 9; i++) { const a = (i - 4) / 4, k = Math.abs(a); add({ kind: 3, a: a * 0.9, k, up: 1, L: 0.050 - 0.010 * k, W: 0.021, tint: vary(blue, 0.12), group: 4 }); }
      for (let i = 0; i < 7; i++) { const a = (i - 3) / 3, k = Math.abs(a); add({ kind: 3, a: a * 0.8, k, up: -1, L: 0.056 - 0.012 * k, W: 0.025, tint: vary(cream, 0.06), ao: 0.7, group: 4 }); }
      this.tailRange.push(F.length);
      // shoulder feathers that cover the joint, and loose feathers on the sides
      const p = new V3(), n = new V3(); this.scapRange = [F.length];
      for (const side of [1, -1]) for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { const x = 0.036 - i * 0.0125 - r * 0.006, th = PI - (0.66 + r * 0.32) - i * 0.015; skin(x, side * th, p); skinNormal(x, side * th, n); add({ group: 5, side, flip: side, x: p.x, y: p.y + 0.0004, z: p.z, nx: n.x, ny: n.y, nz: n.z, dz: 0.22 * side + (R() - 0.5) * 0.1, L: 0.034 + 0.004 * i * 0.6, W: 0.022, tint: vary(r ? blue : deep, 0.14), camber: 0.08, k: 0.18 + r * 0.30 }); }
      this.scapRange.push(F.length); this.flankRange = [F.length];
      for (const side of [1, -1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 6; i++) { const x = 0.018 - i * 0.0155 - r * 0.005, th = 0.60 + r * 0.30 + (R() - 0.5) * 0.12; skin(x, side * th, p); skinNormal(x, side * th, n); const pale = smooth(0.000, -0.045, x) * smooth(1.35, 0.75, th); add({ group: 6, side, flip: side, x: p.x, y: p.y, z: p.z, nx: n.x, ny: n.y, nz: n.z, dz: 0.05 * side + (R() - 0.5) * 0.25, L: 0.030 + 0.006 * R(), W: 0.021, tint: vary(orange.map((c, q) => lerp(c, cream[q], pale)), 0.12), camber: 0.08, ao: 0.62, k: 0 }); }
      this.flankRange.push(F.length);

      const g = new T.InstancedBufferGeometry(), SEG = 6, P = [], I = []; for (let i = 0; i <= SEG; i++) for (let j = -1; j <= 1; j++) P.push(j, i / SEG, 0); for (let i = 0; i < SEG; i++) for (let j = 0; j < 2; j++) { const a = i * 3 + j; I.push(a, a + 1, a + 3, a + 3, a + 1, a + 4); }
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(P.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Array((P.length / 3) * 2).fill(0), 2)); g.setIndex(I);
      const n2 = F.length, fa = new Float32Array(n2 * 4), fb = new Float32Array(n2 * 4); F.forEach((f, i) => { const sway = f.sweep * (f.L / f.W) * 0.055; fa.set([f.kind, f.flip, sway, f.camber], i * 4); fb.set([f.tint[0], f.tint[1], f.tint[2], f.ao], i * 4); f.seed = R() * 9; });
      g.setAttribute('fa', new T.InstancedBufferAttribute(fa, 4)); g.setAttribute('fb', new T.InstancedBufferAttribute(fb, 4)); this.bend = new T.InstancedBufferAttribute(new Float32Array(n2), 1); this.bend.setUsage(T.DynamicDrawUsage); g.setAttribute('fbend', this.bend);
      const { m, depth } = featherMaterial((this.vaneMap = vanes())), o = (this.feathers = new T.InstancedMesh(g, m, n2)); g.instanceCount = n2; o.customDepthMaterial = depth; o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.boundingSphere = new T.Sphere(new V3(), 0.42); o.castShadow = o.receiveShadow = true; this.model.add(o); this.F = F;
      const tmp = new V3(); for (let i = this.flankRange[0]; i < this.flankRange[1]; i++) { const f = F[i]; tmp.set(-1, 0, f.dz); this.put(i, f.x, f.y, f.z, tmp.x, tmp.y, tmp.z, f.nx, f.ny, f.nz, f.W, f.L, 0.10); this.bend.array[i] = -0.10; }
    }
    /* Places one feather: base point, direction, upper side. tilt lifts the tip off the surface. */
    put(i, x, y, z, dx, dy, dz, nx, ny, nz, W, L, tilt) {
      let k = dx * nx + dy * ny + dz * nz; dx -= nx * k; dy -= ny * k; dz -= nz * k; k = 1 / Math.sqrt(dx * dx + dy * dy + dz * dz || 1e-9); dx *= k; dy *= k; dz *= k;
      if (tilt) { const c = 1 / Math.sqrt(1 + tilt * tilt), s = tilt * c, ox = dx, oy = dy, oz = dz; dx = dx * c + nx * s; dy = dy * c + ny * s; dz = dz * c + nz * s; nx = nx * c - ox * s; ny = ny * c - oy * s; nz = nz * c - oz * s; }
      const m = this.feathers.instanceMatrix.array, o = i * 16, w = W / 2;
      m[o] = (dy * nz - dz * ny) * w; m[o + 1] = (dz * nx - dx * nz) * w; m[o + 2] = (dx * ny - dy * nx) * w; m[o + 3] = 0; m[o + 4] = dx * L; m[o + 5] = dy * L; m[o + 6] = dz * L; m[o + 7] = 0; m[o + 8] = nx * L; m[o + 9] = ny * L; m[o + 10] = nz * L; m[o + 11] = 0; m[o + 12] = x; m[o + 13] = y; m[o + 14] = z; m[o + 15] = 1;
    }

    /* ---- one wing: bones, arm surface and all its feathers. Worked out for the right side, mirrored for the left ---- */
    poseWing(side, A, load) {
      const w = this.W, { M, LE, TE, N, P, x, y, z, yf, xm, ym, zm, dE, dW, dT, qs, q, q2, e, E, Wr, H, d } = w, el = A[ELBOW], wr = A[WRIST];
      qs.setFromEuler(e.set(-A[UP], A[FWD], -A[TWIST], 'XYZ')); x.set(1, 0, 0).applyQuaternion(qs); y.set(0, 1, 0).applyQuaternion(qs); z.set(0, 0, 1).applyQuaternion(qs);
      const aH = -(0.36 + 0.45 * el), aF = 0.46 + 0.55 * el, aM = 0.03 + 0.55 * el - wr, S = SHOULDER, sx = S[0], sy = S[1] + 0.004 * Math.sin(A[UP]), sz = S[2];
      E.set(sx, sy, sz).addScaledVector(x, Math.sin(aH) * HUM).addScaledVector(z, Math.cos(aH) * HUM);
      q.copy(qs).multiply(q2.setFromEuler(e.set(-0.3 * A[DROOP], aF, 0, 'YXZ'))); d.set(0, 0, 1).applyQuaternion(q); yf.set(0, 1, 0).applyQuaternion(q); Wr.copy(E).addScaledVector(d, FORE);
      q.copy(qs).multiply(q2.setFromEuler(e.set(-A[DROOP], aM, -A[HTWIST], 'YXZ'))); xm.set(1, 0, 0).applyQuaternion(q); ym.set(0, 1, 0).applyQuaternion(q); zm.set(0, 0, 1).applyQuaternion(q); H.copy(Wr).addScaledVector(zm, HAND);
      dE.copy(x).multiplyScalar(-1); dE.x -= 0.5; dE.normalize(); dT.copy(zm).multiplyScalar(0.970).addScaledVector(xm, -0.243); dW.copy(dE).multiplyScalar(0.60).addScaledVector(dT, 0.40).normalize();
      for (let j = 0; j < J; j++) {
        const o = j * 3; let a, b, t, nx, ny, nz, r, lx, ly, lz;
        if (j <= 5) { t = j / 5; a = this.sv || (this.sv = new V3()); a.set(sx, sy, sz); b = E; nx = y.x; ny = y.y; nz = y.z; r = lerp(0.020, 0.018, t); } else if (j <= 10) { t = (j - 5) / 5; a = E; b = Wr; nx = lerp(y.x, yf.x, t); ny = lerp(y.y, yf.y, t); nz = lerp(y.z, yf.z, t); r = lerp(0.018, 0.013, t); } else { t = (j - 10) / 4; a = Wr; b = H; const u = smooth(0, 0.6, t) * 0.5 + 0.5; nx = lerp(yf.x, ym.x, u); ny = lerp(yf.y, ym.y, u); nz = lerp(yf.z, ym.z, u); r = lerp(0.013, 0.004, t); }
        const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); N[o] = nx * l; N[o + 1] = ny * l; N[o + 2] = nz * l; const mx = lerp(a.x, b.x, t), my = lerp(a.y, b.y, t), mz = lerp(a.z, b.z, t); M[o] = mx; M[o + 1] = my; M[o + 2] = mz;
        if (j <= 10) { const k = j <= 5 ? 0.42 * t : 0.42 + 0.58 * t, f = lerp(0.016, 0.0075, k) - 0.004 * Math.sin(k * PI); lx = lerp(sx, Wr.x, k) + lerp(x.x, xm.x, k) * f; ly = lerp(sy, Wr.y, k) + lerp(x.y, xm.y, k) * f; lz = lerp(sz, Wr.z, k) + lerp(x.z, xm.z, k) * f; } else { const f = lerp(0.0075, 0.0030, t); lx = mx + xm.x * f; ly = my + xm.y * f; lz = mz + xm.z * f; }
        LE[o] = lx; LE[o + 1] = ly; LE[o + 2] = lz; this.fan(j <= 10 ? j * 0.05 : 0.5 + (j - 10) * 0.125, d); TE[o] = mx + d.x * r; TE[o + 1] = my + d.y * r; TE[o + 2] = mz + d.z * r;
        for (let i = 0; i < RING; i++) { const c = CH[i], th = 2.598 * Math.sqrt(c) * (1 - c) * w.T[j], h = 0.0022 * 4 * c * (1 - c) * (1 - j / J) + (i < 6 ? th * 0.72 : -th * 0.38), p = (j * RING + i) * 3; P[p] = lerp(lx, TE[o], c) + N[o] * h; P[p + 1] = lerp(ly, TE[o + 1], c) + N[o + 1] * h; P[p + 2] = lerp(lz, TE[o + 2], c) + N[o + 2] * h; }
      }
      const pos = this.arms.geometry.attributes.position.array, nor = this.arms.geometry.attributes.normal.array, off = side > 0 ? 0 : J * RING * 3;
      for (let j = 0; j < J; j++) for (let i = 0; i < RING; i++) {
        const p = (j * RING + i) * 3, a = (Math.min(J - 1, j + 1) * RING + i) * 3, b = (Math.max(0, j - 1) * RING + i) * 3, c = (j * RING + (i === 5 ? 7 : Math.min(RING - 1, i + 1))) * 3, f = (j * RING + (i === 6 ? 4 : Math.max(0, i - 1))) * 3;
        const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2], vx = P[c] - P[f], vy = P[c + 1] - P[f + 1], vz = P[c + 2] - P[f + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, l = 1 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        const o = off + p; pos[o] = P[p]; pos[o + 1] = P[p + 1]; pos[o + 2] = P[p + 2] * side; nor[o] = nx * l; nor[o + 1] = ny * l; nor[o + 2] = nz * l * side;
      }
      const range = side > 0 ? this.wingR : this.wingL, F = this.F, B = this.bend.array, time = this.t;
      for (let i = range[0]; i < range[1]; i++) {
        const f = F[i], j = Math.min(J - 2, Math.floor(f.s)), t = f.s - j, o = j * 3, o1 = o + 3, sg = f.sign; let nx = lerp(N[o], N[o1], t), ny = lerp(N[o + 1], N[o1 + 1], t), nz = lerp(N[o + 2], N[o1 + 2], t);
        const th = lerp(w.T[j], w.T[j + 1], t), h = f.end ? f.lift * th * (sg > 0 ? 0.72 : 0.38) * 2.598 * Math.sqrt(f.c) * (1 - f.c) : f.lift, c = f.c, hh = h * sg;
        const bx = lerp(lerp(LE[o], LE[o1], t), lerp(TE[o], TE[o1], t), c) + nx * hh, by = lerp(lerp(LE[o + 1], LE[o1 + 1], t), lerp(TE[o + 1], TE[o1 + 1], t), c) + ny * hh, bz = lerp(lerp(LE[o + 2], LE[o1 + 2], t), lerp(TE[o + 2], TE[o1 + 2], t), c) + nz * hh;
        this.fan(f.g, d); if (f.group === 2) { d.addScaledVector(xm, 0.10 + 0.55 * this.brake); d.addScaledVector(ym, 0.25 * this.brake); }
        if (f.roll) { const ox = ny * d.z - nz * d.y, oy = nz * d.x - nx * d.z, oz = nx * d.y - ny * d.x, r = f.roll; nx -= ox * r; ny -= oy * r; nz -= oz * r; const l = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz); nx *= l; ny *= l; nz *= l; }
        this.put(i, bx, by, bz * side, d.x, d.y, d.z * side, nx * sg, ny * sg, nz * side * sg, f.W, f.L, f.end ? (f.end - h) / f.L : 0);
        B[i] = f.curve + (sg > 0 ? f.give * (load + 0.018 * Math.sin(time * 31 + f.seed * 7) * this.air) : 0);
      }
    }
    fan(g, out) { const w = this.W; return g < 0.5 ? out.copy(w.dE).lerp(w.dW, g * 2).normalize() : out.copy(w.dW).lerp(w.dT, g * 2 - 1).normalize(); }

    poseTail(spread, pitch, twist) {
      const F = this.F, B = this.bend.array, q = this.q.setFromEuler(this.e.set(twist, 0, pitch, 'YZX')), pv = this.bones[3].userData.p, b = this.bones[3], d = this.v, n = (this.v2 = this.v2 || new V3()), p = (this.v3 = this.v3 || new V3()); b.quaternion.copy(q);
      for (let i = this.tailRange[0]; i < this.tailRange[1]; i++) {
        const f = F[i], an = f.a * (f.group === 3 ? spread : 0.10 + spread * 0.45), c = Math.cos(an), s = Math.sin(an); d.set(-c, 0, s);
        if (f.group === 3) { p.set(-0.116, 0.0118 - 0.0030 * f.k, f.a * 0.0075); n.set(0, 1, f.a * 0.16); B[i] = -0.035 - 0.05 * f.k + 0.5 * this.tailLoad; } else if (f.up > 0) { p.set(-0.082 - 0.016 * (1 - f.k), 0.0222 - 0.0040 * f.k * f.k - 0.0020 * (1 - f.k), f.a * 0.0120); n.set(0.12, 1, f.a * 0.75); d.y = -0.10; B[i] = -0.03; } else { p.set(-0.078 - 0.012 * (1 - f.k), -0.0185 + 0.004 * f.k * f.k, f.a * 0.0125); n.set(0.30, -1, f.a * 0.7); d.y = 0.33; B[i] = -0.10; }
        p.sub(pv).applyQuaternion(q).add(pv); d.applyQuaternion(q); n.normalize().applyQuaternion(q); this.put(i, p.x, p.y, p.z, d.x, d.y, d.z, n.x, n.y, n.z, f.W, f.L, 0);
      }
    }
    poseShoulders(upR, upL) { // these follow the wing halfway
      const F = this.F, B = this.bend.array;
      for (let i = this.scapRange[0]; i < this.scapRange[1]; i++) { const f = F[i], a = (f.side > 0 ? upR : -upL) * f.k * 0.75, c = Math.cos(a), s = Math.sin(a), y = f.y - SHOULDER[1], z = f.z - SHOULDER[2] * f.side; this.put(i, f.x, SHOULDER[1] + y * c + z * s, SHOULDER[2] * f.side + z * c - y * s, -1, 0, f.dz, f.nx, f.ny * c + f.nz * s, f.nz * c - f.ny * s, f.W, f.L, 0.07); B[i] = -0.11; }
    }

    /* ---- what the scene can ask for ---- */
    reset(x, y, z, dir = -1) {
      this.root.position.set(x, y, z); this.state = 'fly'; this.target = null; this.homeZ = z; this.cruiseY = y; this.dir = dir < 0 ? -1 : 1; this.velocity.set(this.dir * this.cruise, 0, 0); this.old.copy(this.velocity); this.forward.set(this.dir, 0, 0); this.heading = this.dir; this.want.copy(this.velocity); this.acc.set(0, 0, 0); this.felt.set(0, 0, 0);
      this.yaw = { x: dir < 0 ? PI : 0, v: 0 }; this.roll = { x: 0, v: 0 }; this.pitch = { x: 0.12, v: 0 }; this.spread = { x: 0.16, v: 0 }; this.tailP = { x: 0, v: 0 }; this.headYaw = { x: 0, v: 0 }; this.lag = { x: 0, v: 0 };
      this.t = Math.random() * 20; this.phase = Math.random(); this.freq = 5.8; this.flap = 1; this.amp = 1; this.brake = 0; this.panic = 0; this.carry = this.loaded(); this.tailLoad = 0; this.air = 1; this.gliding = false; this.next = 0.8 + Math.random() * 0.5; this.s = 0; this.bob = 0; this.upR = this.upL = 0; this.fresh = true; this.update(0, this.noWind);
      return this;
    }
    fly(speed = this.cruise) { this.cruise = speed; this.target = null; if (this.s === 0 && this.state === 'fly') { this.velocity.x = this.dir * speed; this.old.copy(this.velocity); } if (this.state === 'chase') { this.state = 'fly'; this.dir = Math.cos(this.yaw.x) < 0 ? -1 : 1; this.homeZ = this.root.position.z; } return this; }
    chase(target, offset) { if (this.target !== target) { this.target = target; this.fresh = true; } if (offset) this.offset.copy(offset); if (this.state !== 'turn' && this.state !== 'chase') { this.state = 'chase'; this.s = 0; } return this; }
    startle() { if (this.state === 'turn') return this; this.beginTurn(0.20); this.panic = 1; return this; }
    beginTurn(fright) {
      this.state = 'turn'; this.s = 0; this.fright = fright; this.turnTime = fright ? 0.74 : 0.80; this.arc = PI; const v = this.velocity, h = Math.hypot(v.x, v.z); this.yaw0 = h > 0.3 ? Math.atan2(-v.z, v.x) : this.yaw.x; this.yaw0 += Math.round((this.yaw.x - this.yaw0) / (2 * PI)) * 2 * PI; this.v0 = Math.max(0.8, h); this.y0 = this.root.position.y;
      const left = Math.cos(this.yaw0) < 0, near = this.turnToCamera && this.root.position.z < 1.6; this.side = left === near ? 1 : -1; this.dir = left ? 1 : -1; this.gliding = false;
    }

    loaded() { const c = this.feet.children; for (let i = 0; i < c.length; i++) if (c[i].visible) return 1; return 0; } // is something hanging from its feet?

    /* ---- flying ---- */
    steer(x, y, z, limit, dt) { // speeds up or brakes towards a wanted speed, never harder than a real bird could
      const a = this.v.set(x, y, z).sub(this.velocity).multiplyScalar(4.2), l = a.length(); if (l > limit) a.multiplyScalar(limit / l); this.acc.lerp(a, ease(16, dt)); this.velocity.addScaledVector(this.acc, dt);
    }
    watch(dt) { // how fast the target itself moves
      const g = this.target, tv = this.targetV; if (this.fresh) { this.fresh = false; tv.set(0, 0, 0); } else if (dt > 1e-5) { const x = this.v.copy(g).sub(this.targetOld).divideScalar(dt); if (x.lengthSq() < 200) tv.lerp(x, ease(10, dt)); } this.targetOld.copy(g);
    }
    think(dt, wind) {
      const p = this.root.position, v = this.velocity, t = this.t; let brake = 0; if (this.target) this.watch(dt);
      if (this.state === 'turn') {
        if (this.fright && this.s - dt < this.fright && this.s >= this.fright && this.target) { // already looking the right way? Then it makes a full startled loop instead of half of one
          const go = Math.abs(this.targetV.x) > 0.5 ? this.targetV.x : this.target.x + this.offset.x - p.x; if (go * this.dir < 0) { this.arc = 2 * PI; this.turnTime = 1.02; this.dir = -this.dir; }
        }
        const f = this.fright, k = clamp((this.s - f) / this.turnTime), e = smooth(0, 1, k), yaw = this.yaw0 + this.side * this.arc * e, scare = f ? smooth(0, 0.04, this.s) * smooth(f + 0.12, f * 0.5, this.s) : 0;
        const out = this.target ? 3.0 : Math.max(1.7, this.cruise), sp = k < 0.45 ? lerp(this.v0 * (f ? 0.72 : 1), 1.15, smooth(0, 0.45, k)) : lerp(1.15, out, smooth(0.45, 1, k)), high = p.y - this.y0 - 0.06, vy = scare * 0.95 + 0.30 * Math.sin(k * PI) - 0.25 * smooth(0.5, 1, k) - Math.max(0, high) * 3.5;
        this.want.set(Math.cos(yaw) * sp, vy, -Math.sin(yaw) * sp); const a = ease(15, dt); this.acc.copy(this.want).sub(v).multiplyScalar(6); v.lerp(this.want, a);
        brake = Math.max(scare * 0.6, smooth(0.0, 0.22, k) * smooth(0.95, 0.55, k)); this.faceTo = this.yaw0 + this.side * this.arc * smooth(0, 1, clamp(k + 0.09 * smooth(0, 0.15, k)));
        if (k >= 1) { this.state = this.target ? 'chase' : 'fly'; this.s = 0; this.homeZ = p.z * 0.4; this.cruiseY = this.target ? this.cruiseY : p.y; this.cruise = Math.max(this.cruise, 1.6); }
      } else if (this.state === 'chase' && this.target) {
        const g = this.target, tv = this.targetV;
        const d = this.want.copy(g).add(this.offset); d.x += wave(t * 1.7, 1) * 0.17; d.y += wave(t * 2.1, 2) * 0.11; d.z += wave(t * 1.4, 3) * 0.22; d.sub(p); const far = d.length() || 1e-4, close = Math.min(3.4, 2.7 * far, Math.sqrt(11 * far)); d.multiplyScalar(close / far).add(tv);
        const ts = Math.hypot(tv.x, tv.z); if (ts > 0.5) { const ux = tv.x / ts, uz = tv.z / ts, al = d.x * ux + d.z * uz, min = 0.45 * ts; if (al < min) { d.x += ux * (min - al); d.z += uz * (min - al); } } // slows down instead of flying backwards
        d.y = clamp(d.y, -1.6, 1.7); const l = d.length(); if (l > 7.2) d.multiplyScalar(7.2 / l);
        if (d.x * this.forward.x + d.z * this.forward.z < -0.45 * Math.hypot(d.x, d.z) && Math.hypot(d.x, d.z) > 0.6) { this.beginTurn(0); this.faceTo = this.yaw0; } else { this.steer(d.x, d.y, d.z, 10, dt); this.face(); }
        brake = smooth(-1.5, -7, this.felt.x * this.forward.x + this.felt.z * this.forward.z) * 0.6;
      } else {
        this.state = 'fly'; const wob = this.gliding ? -0.16 : 0.07; this.steer(this.dir * this.cruise * (1 + 0.05 * wave(t * 0.8, 4)), clamp((this.cruiseY - p.y) * 1.5, -0.9, 0.9) + wob + 0.10 * wave(t * 1.3, 5), clamp((this.homeZ - p.z) * 0.9, -0.5, 0.5) + 0.16 * wave(t * 0.7, 6) + wind.z * 0.1, 6, dt); this.face();
      }
      p.addScaledVector(v, dt); this.brake += (brake - this.brake) * ease(14, dt);
      this.v.copy(v).sub(this.old).divideScalar(dt); this.old.copy(v); if (this.v.lengthSq() > 900) this.v.setLength(30); this.felt.lerp(this.v, ease(18, dt));
    }
    face() { const v = this.velocity, h = Math.hypot(v.x, v.z); if (h > 0.35) { let d = Math.atan2(-v.z, v.x) - this.yaw.x; d -= Math.round(d / (2 * PI)) * 2 * PI; this.faceTo = this.yaw.x + d; } }

    update(dt, wind = this.noWind) {
      dt = clamp(dt || 0, 0, 0.1); const m = this.model, v = this.velocity;
      if (this.faceTo === undefined || dt === 0) this.faceTo = this.yaw.x;
      if (dt > 0) {
        this.t += dt; this.s += dt; this.think(dt, wind); const t = this.t, turning = this.state === 'turn';
        // lean, nose and tail follow what the body feels
        spring(this.yaw, this.faceTo, turning ? 20 : 11, dt); if (Math.abs(this.yaw.x) > 9 && !turning) { const k = Math.round(this.yaw.x / (2 * PI)) * 2 * PI; this.yaw.x -= k; this.faceTo -= k; }
        const cy = Math.cos(this.yaw.x), sy = Math.sin(this.yaw.x), side = this.felt.x * sy + this.felt.z * cy, ahead = this.felt.x * cy - this.felt.z * sy, air = Math.hypot(v.x - wind.x * 0.5, v.y, v.z);
        this.forward.set(cy, 0, -sy); this.heading = cy; this.air = clamp(air / 3, 0.4, 1.8);
        spring(this.roll, clamp(Math.atan(side * 0.135), -1.16, 1.16) + 0.075 * wave(t * 1.9, 7), 15, dt);
        spring(this.pitch, clamp(Math.atan2(v.y, Math.max(1, Math.hypot(v.x, v.z))) * 0.55 + lerp(0.17, 0.04, smooth(0.9, 3.6, air)) + this.brake * 0.42 - clamp(ahead * 0.018, -0.12, 0.16) + 0.035 * wave(t * 1.6, 8), -0.45, 0.95), 12, dt);
        // wingbeat: how hard it has to work decides how fast and how wide
        const work = clamp(0.18 + 0.42 * smooth(2.0, 5.2, air) + 0.30 * clamp(v.y / 1.1) + 0.30 * clamp(ahead / 5) + 0.35 * this.brake); this.panic *= Math.exp(-2.6 * dt); this.freq += (lerp(5.5, 8.6, work) + this.panic * 3.0 - this.freq) * ease(9, dt); this.amp += (lerp(0.84, 1.12, work) - this.panic * 0.12 - this.amp) * ease(8, dt);
        this.next -= dt; const calm = !turning && this.brake < 0.15 && this.panic < 0.15 && v.y < 0.35 && (this.state === 'fly' ? this.cruiseY - this.root.position.y < 0.22 : ahead < 1.2 && this.want.x * this.forward.x < 9);
        if (this.next < 0) { this.gliding = !this.gliding && calm; this.next = this.gliding ? (this.state === 'fly' ? 0.24 + 0.22 * Math.random() : 0.16 + 0.12 * Math.random()) : (this.state === 'fly' ? 0.75 + 0.75 * Math.random() : 1.1 + 1.1 * Math.random()); } if (!calm) this.gliding = false;
        const ph = this.phase - Math.floor(this.phase), hold = this.gliding && ph > 0.06 && ph < 0.30; this.flap += ((hold || (this.gliding && this.flap < 0.7) ? 0 : 1) - this.flap) * ease(this.gliding ? 13 : 16, dt); this.phase += dt * this.freq * (hold ? Math.max(0, this.flap - 0.15) : 1);
        spring(this.spread, lerp(0.15, 0.80, clamp(this.brake * 1.05 + Math.abs(this.roll.x) * 0.22)) + (1 - this.flap) * 0.05, 14, dt); spring(this.tailP, -this.pitch.x * 0.30 + this.brake * 0.34 + 0.04 * wave(t * 2.2, 9), 13, dt); spring(this.headYaw, clamp((this.faceTo - this.yaw.x) * 0.9 + this.yaw.v * 0.055, -0.75, 0.75) + (this.state === 'fly' ? 0.10 * wave(t * 0.9, 10) : 0), 16, dt);
        this.carry += (this.loaded() - this.carry) * ease(5, dt);
      }
      const t = this.t, ph = this.phase, roll = this.roll.x, tau = 2 * PI, f = this.flap * this.amp;
      // both wings; the wing on the inside of a turn is held in a little
      for (let s = 0; s < 2; s++) {
        const A = s ? this.angL : this.angR, sg = s ? -1 : 1, inner = clamp(roll * sg), wob = 1 + 0.035 * wave(t * 2.7, 11 + s); for (let c = 0; c < 7; c++) { const b = beat(c, ph + (s ? 0.006 : 0)); A[c] = lerp(GLIDE[c], MEAN[c] + (b - MEAN[c]) * this.amp * wob, this.flap); }
        const br = this.brake, down = Math.sin(ph * tau); A[UP] += br * 9 + this.panic * 12 - inner * 4; A[FWD] += br * (8 - 10 * down * this.flap); A[TWIST] += -br * 10 + clamp(this.roll.v * sg * 1.4, -8, 8); A[ELBOW] = Math.max(0, A[ELBOW] * (1 - br * 0.25) + inner * 9 + (1 - this.flap) * 3 * wave(t * 3, 14 + s)); A[WRIST] = Math.max(-4, A[WRIST] * (1 - br * 0.25) + inner * 11); A[UP] += (1 - this.flap) * 2.5 * wave(t * 2.4, 16 + s);
        for (let c = 0; c < 7; c++) A[c] *= RAD;
      }
      if (dt > 0) { const rate = clamp((this.angR[UP] - this.upR) / dt / 40, -1, 1); this.lag.x += (-rate * 0.24 - this.lag.x) * ease(38, dt); this.tailLoad += (-rate * 0.05 - this.tailLoad) * ease(14, dt); }
      const load = this.lag.x > 0 ? this.lag.x + 0.02 : this.lag.x * 0.45; this.upR = this.angR[UP]; this.upL = this.angL[UP];
      // the body rises on the downstroke and sinks after it, the head stays calm
      const lift = Math.sin((ph + 0.02) * tau), size = Math.min(0.012, 11.5 / Math.pow(tau * Math.max(3, this.freq), 2)); this.bob = -lift * size * f; const nod = 0.045 * Math.cos((ph + 0.05) * tau) * f;
      m.rotation.set(roll, this.yaw.x, this.pitch.x + nod, 'YZX'); m.position.set(0, this.bob, 0);
      const B = this.bones, hp = -(this.pitch.x + nod) * 0.86 + this.brake * 0.05, hr = clamp(-roll * 0.74, -0.85, 0.85); this.q.setFromEuler(this.e.set(hr, this.headYaw.x, hp, 'YZX')); B[2].quaternion.copy(this.q); B[1].quaternion.identity().slerp(this.q, 0.48);
      const calmHead = this.v.set(0, -this.bob * 0.85, 0).applyQuaternion(this.q.copy(m.quaternion).invert()); B[2].position.copy(B[2].userData.p).add(calmHead); B[1].position.copy(B[1].userData.p).addScaledVector(calmHead, 0.5);
      // legs: tucked into the belly, or stretched down when it carries something
      const c = smooth(0, 1, this.carry), swing = 0.10 * wave(t * 3.1, 18) * c; for (let s = 0; s < 2; s++) { const a = lerp(-1.42, -0.42, c) + swing, l = B[4 + s * 2], k = B[5 + s * 2], sg = s ? -1 : 1; l.quaternion.setFromEuler(this.e.set(sg * lerp(0.02, -0.10, c), 0, a, 'YZX')); l.position.copy(l.userData.p); l.position.y += lerp(0.0045, 0, c); k.position.set(0, -this.shin, 0).applyQuaternion(l.quaternion).add(l.position); k.quaternion.setFromEuler(this.e.set(0, 0, lerp(-0.75, 0.15, c), 'YZX')).premultiply(l.quaternion); }
      const ft = this.feet; ft.position.copy(B[5].position).add(B[7].position).multiplyScalar(0.5); ft.position.y -= 0.006 * c; ft.quaternion.copy(m.quaternion).invert().multiply(this.q.setFromEuler(this.e.set(roll * 0.35, this.yaw.x, this.pitch.x * 0.3 + swing * 1.6 - clamp((this.felt.x * this.forward.x + this.felt.z * this.forward.z) * 0.03, -0.35, 0.35), 'YZX')));
      this.poseWing(1, this.angR, load); this.poseWing(-1, this.angL, load); this.poseTail(this.spread.x, this.tailP.x, -roll * 0.28); this.poseShoulders(this.upR, this.upL);
      const g = this.arms.geometry.attributes; g.position.needsUpdate = g.normal.needsUpdate = true; this.feathers.instanceMatrix.needsUpdate = true; this.bend.needsUpdate = true;
    }
  }
  K.Bird = Bird;
})((window.Kwento = window.Kwento || {}));
