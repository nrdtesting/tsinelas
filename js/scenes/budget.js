/* Special scene: "Naubusan ng budget". The 3D breaks, and the whole world becomes a very bad Paint drawing. She keeps running as if nothing happened. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, damp, smooth, lerp, rng } = K, TAU = Math.PI * 2, INK = '#111';
  /* ---- a brush without smooth edges, like the old Paint ---- */
  class Paint {
    constructor(c) { this.c = c; this.x = c.getContext('2d'); this.R = rng(1); this.tip = [0, 0]; }
    seed(n) { this.R = rng(n); return this; }
    j(a) { return (this.R() - 0.5) * 2 * a; }
    /* p 0-1 = how much of the line is already drawn */
    line(P, w = 3, col = INK, wob = 1.2, p = 1) {
      const x = this.x; x.fillStyle = col; const Q = P.map(([a, b]) => [a + this.j(wob), b + this.j(wob)]); let L = 0; if (p < 1) for (let i = 1; i < Q.length; i++) L += Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]); let left = p < 1 ? L * p : 1e9; const st = Math.max(1, w * 0.45);
      for (let i = 1; i < Q.length && left > 0; i++) { const [a, b] = Q[i - 1], dx = Q[i][0] - a, dy = Q[i][1] - b, l = Math.hypot(dx, dy), n = Math.ceil(Math.min(l, left) / st), m = l || 1; for (let k = 0; k <= n; k++) { const d = Math.min(l, k * st); this.tip = [a + (dx / m) * d, b + (dy / m) * d]; x.fillRect(Math.round(this.tip[0] - w / 2), Math.round(this.tip[1] - w / 2), w, w); } left -= l; } return this;
    }
    curve(P, n = 5) { const o = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < n; k++) { const t = k / n, u = t * t, v = u * t; o.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * u + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * v))); } } o.push(P[P.length - 1]); return o; }
    ring(cx, cy, rx, ry = rx, n = 14, over = 1.06) { const o = [], a0 = this.R() * TAU; for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * TAU * over; o.push([cx + Math.cos(a) * rx * (1 + this.j(0.05)), cy + Math.sin(a) * ry * (1 + this.j(0.05))]); } return o; }
    /* hard-edged filling */
    fill(P, col) { const x = this.x; let lo = 1e9, hi = -1e9; for (const p of P) { lo = Math.min(lo, p[1]); hi = Math.max(hi, p[1]); } x.fillStyle = col; for (let y = Math.floor(lo); y <= hi; y++) { const c = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (a[1] <= y !== b[1] <= y) c.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); } c.sort((a, b) => a - b); for (let i = 0; i + 1 < c.length; i += 2) x.fillRect(Math.round(c[i]), y, Math.round(c[i + 1]) - Math.round(c[i]), 1); } return this; }
    /* colouring by hand: back and forth, not very careful */
    scrub(cx, cy, rx, ry, col, w = 6, gap = 7, p = 1) { const P = []; let s = 1; for (let y = -ry; y <= ry; y += gap) { const k = Math.sqrt(Math.max(0, 1 - (y / ry) ** 2)) * rx * (1 + this.j(0.10)); P.push([cx - s * k, cy + y], [cx + s * k, cy + y + gap * 0.4]); s = -s; } return this.line(P, w, col, 2, p); }
    say(t, x, y, size = 15, col = INK, al = 'center') { const c = this.x; c.font = `${size}px "Comic Sans MS","Chalkboard SE","Comic Neue",${K.FONT}`; c.textAlign = al; c.textBaseline = 'middle'; c.fillStyle = '#fff'; for (const [a, b] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) c.fillText(t, x + a, y + b); c.fillStyle = col; c.fillText(t, x, y); return this; }
    arrow(x0, y0, x1, y1, col = '#e01b1b') { const a = Math.atan2(y1 - y0, x1 - x0); this.line(this.curve([[x0, y0], [(x0 + x1) / 2 + (y1 - y0) * 0.16, (y0 + y1) / 2 - (x1 - x0) * 0.16], [x1, y1]]), 2, col, 0.6); for (const s of [-1, 1]) this.line([[x1, y1], [x1 - Math.cos(a + s * 0.55) * 11, y1 - Math.sin(a + s * 0.55) * 11]], 2, col, 0.6); return this; }
  }
  /* ---- the actors ---- */
  const girl = (p, x, y, ph, o = {}) => { // y = the ground under her feet
    const s = 1, hop = Math.abs(Math.sin(ph)) * 5 + (o.up || 0), Y = (v) => y - hop + v, X = (v) => x + v * s, face = o.face || '#f3c795';
    const leg = (a, col) => { const u = Math.sin(a) * 0.95, k = Math.max(0, Math.cos(a)) * 1.35 + 0.15, kx = 2 + Math.sin(u) * 25, ky = -48 + Math.cos(u) * 25, fx = kx + Math.sin(u - k) * 25, fy = ky + Math.cos(u - k) * 25; p.line([[X(2), Y(-48)], [X(kx), Y(ky)], [X(fx), Y(fy)]], 4, col); p.line([[X(fx - 3), Y(fy + 2)], [X(fx + 11), Y(fy + 1 - k * 4)]], 5, '#e2231a'); };
    const arm = (a, sh) => { const u = Math.sin(a) * 1.15, ex = sh + Math.sin(u) * 19, ey = -98 + Math.cos(u) * 19, hx = ex + Math.sin(u + 1.5) * 18, hy = ey + Math.cos(u + 1.5) * 18; p.line([[X(sh), Y(-100)], [X(ex), Y(ey)], [X(hx), Y(hy)]], 6, '#f1e7d0').line([[X(sh), Y(-100)], [X(ex), Y(ey)], [X(hx), Y(hy)]], 2, INK); for (const q of [-5, 0, 5]) p.line([[X(hx), Y(hy)], [X(hx + 5), Y(hy + q)]], 2, INK, 0.6); };
    const hair = (k0, k1) => { for (let i = k0; i < k1; i++) { const w = Math.sin(ph * 1.3 + i * 0.9) * 6, a = i / 8; p.line(p.curve([[X(2 - i), Y(-139 + i * 1.6)], [X(-17 - a * 6), Y(-132 + i * 4 + w * 0.4)], [X(-38), Y(-122 + i * 6.4 + w)], [X(-60 - (i % 3) * 7), Y(-116 + i * 8 - w)]], 4), 5, i % 3 === 1 ? '#5a2c14' : '#3a1a0c', 1.5); } };
    arm(ph + Math.PI, -2); leg(ph + Math.PI, '#a9713f'); leg(ph, '#c98a55'); const fl = Math.sin(ph * 2) * 4;
    const skirt = [[X(-9), Y(-77)], [X(12), Y(-77)], [X(25), Y(-40 + fl)], [X(6), Y(-37)], [X(-30), Y(-41 - fl)]]; p.fill(skirt.map(([a, b]) => [a + 3, b + 2]), '#148a83').line([...skirt, skirt[0]], 3); const body = [[X(-10), Y(-104)], [X(11), Y(-105)], [X(13), Y(-75)], [X(-11), Y(-75)]]; p.fill(body.map(([a, b]) => [a - 2, b + 1]), '#fff3dc').line([...body, body[0]], 3); arm(ph, 3);
    const hx = X(6), hy = Y(-122); p.fill(p.ring(hx + 1, hy, 16, 17, 16, 1), face).line(p.ring(hx, hy, 16, 17), 3); hair(0, 9); p.line(p.curve([[hx - 15, hy - 6], [hx - 6, hy - 19], [hx + 8, hy - 17], [hx + 14, hy - 8]]), 6, '#3a1a0c');
    p.line([[hx + 3, hy - 3], [hx + 3, hy + 1]], 4, INK, 0.4).line([[hx + 11, hy - 3], [hx + 11, hy + 1]], 4, INK, 0.4).line(p.curve([[hx + 1, hy + 7], [hx + 7, hy + 11], [hx + 13, hy + 6]]), 2, '#c01818', 0.5).line([[hx - 3, hy + 6], [hx, hy + 6]], 4, '#ff9d9d', 0.6);
  };
  const rex = (p, x, y, ph, o = {}) => {
    const hop = Math.abs(Math.sin(ph)) * 7, X = (v) => x + v, Y = (v) => y - hop + v, leg = (a, dx, c) => { const u = Math.sin(a) * 0.8, fx = dx + Math.sin(u) * 44, fy = -52 + Math.cos(u) * 48; p.line([[X(dx), Y(-60)], [X(dx + 12), Y(-34)], [X(fx), Y(fy)], [X(fx + 16), Y(fy)]], 11, c, 1.5).line([[X(fx + 8), Y(fy + 4)], [X(fx + 18), Y(fy + 4)]], 3); };
    leg(ph + Math.PI, -6, '#3f8f2c'); const B = p.curve([[-150, -86 + Math.sin(ph) * 8], [-92, -92], [-46, -122], [4, -132], [36, -160], [58, -192], [104, -194], [122, -178], [120, -160], [66, -150], [58, -104], [30, -62], [-20, -48], [-70, -66], [-150, -86 + Math.sin(ph) * 8]].map(([a, b]) => [X(a), Y(b)]), 4);
    p.fill(B.map(([a, b]) => [a + 5, b - 3]), '#5cc23c').line(B, 4, INK, 1.4); leg(ph, 6, '#5cc23c'); const m = 6 + 5 * Math.abs(Math.sin(ph)), J = [[60, -148], [116, -154 + m], [110, -142 + m], [58, -136 + m]].map(([a, b]) => [X(a), Y(b)]); p.fill(J, '#5cc23c').line([...J, J[0]], 3); const z = []; for (let i = 0; i <= 10; i++) z.push([X(64 + i * 5.4), Y(-156 + (i % 2 ? 9 : 0))]); p.line(z, 2, INK, 0.5);
    p.fill(p.ring(X(80), Y(-178), 8, 8, 10, 1), '#fff').line(p.ring(X(80), Y(-178), 8, 8, 10), 2).line([[X(83), Y(-177)], [X(84), Y(-176)]], 4).line([[X(68), Y(-194)], [X(92), Y(-186)]], 4); const w = Math.sin(ph * 3) * 5; for (const d of [0, 9]) p.line([[X(48 + d), Y(-112)], [X(62 + d), Y(-106 + w)], [X(68 + d), Y(-113 - w)]], 3); for (const [a, b] of [[-30, -92], [-4, -108], [-58, -84], [10, -82]]) p.scrub(X(a), Y(b), 8, 6, '#2f7a22', 3, 4);
  };
  const cheap = (p, x, y, ph) => { // the budget version
    const hop = Math.abs(Math.sin(ph * 1.6)) * 16, Y = (v) => y - hop + v, X = (v) => x + v; for (const s of [0, Math.PI]) { const u = Math.sin(ph * 1.6 + s) * 13; p.line([[X(s ? -8 : 10), Y(-26)], [X((s ? -8 : 10) + u), Y(0)], [X((s ? -8 : 10) + u + 8), Y(0)]], 3); }
    const B = p.ring(X(0), Y(-50), 38, 27, 18, 1); p.fill(B.map(([a, b]) => [a + 4, b - 2]), '#a5d66a').line([...B, B[0]], 3); p.line([[X(-36), Y(-48)], [X(-62), Y(-60)], [X(-34), Y(-58)]], 3).line([[X(16), Y(-62)], [X(17), Y(-60)]], 5).line([[X(8), Y(-72)], [X(24), Y(-68)]], 2).line([[X(12), Y(-42)], [X(36), Y(-44)]], 2).line([[X(24), Y(-42)], [X(27), Y(-34)], [X(30), Y(-43)]], 2).line([[X(4), Y(-44)], [X(13), Y(-36)]], 2);
    const t = [[X(-20), Y(-84)], [X(16), Y(-88)], [X(18), Y(-104)], [X(-18), Y(-101)]]; p.fill(t, '#ffe14a').line([...t, t[0]], 2).line([[X(-4), Y(-84)], [X(-6), Y(-74)]], 2); p.say('-90%', X(-1), Y(-94), 12, '#d01010');
  };

  K.Scenes.budget = class {
    async load(app) {
      const c = (this.cv = document.createElement('canvas')); c.id = 'doodle'; c.hidden = true; document.body.insertBefore(c, document.getElementById('talk')); this.p = new Paint(c); c.addEventListener('pointerdown', (e) => this.stamp(e.clientX, e.clientY));
      const w = (this.win = document.createElement('div')); w.className = 'win'; w.hidden = true; w.innerHTML = '<b></b><i aria-hidden="true">×</i><div></div><button type="button"></button>'; document.body.append(w); w.querySelector('button').addEventListener('click', () => (this.pressed = true)); this.v = new V3(); this.air = new V3(); this.target = new V3(); this.offset = new V3(); this.arms = [new V3(), new V3()];
      this.wire = new T.MeshBasicMaterial({ color: 0x35ff7a, wireframe: true, fog: false }); this.rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, depthBuffer: false });
      this.mat = new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { m: { value: null }, k: { value: 0 }, t: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', // the breaking picture
        fragmentShader: `varying vec2 u; uniform sampler2D m; uniform float k,t; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7))+t*7.13)*43758.5); } void main(){ vec2 p=u; float r=h(vec2(floor(u.y*14.),1.)), b=h(floor(u*vec2(9.,16.))+3.); p.x+=step(1.-k*.55,r)*(h(vec2(floor(u.y*14.),2.))-.5)*.35*k; if(b<k*.16) p+=(vec2(h(floor(u*vec2(9.,16.))),h(floor(u*vec2(9.,16.))+9.))-.5)*.4; p=fract(p); float s=.012*k*(1.+3.*step(.8,r)); vec3 c=vec3(texture2D(m,p+vec2(s,0.)).r,texture2D(m,p).g,texture2D(m,p-vec2(s,0.)).b); if(b>1.-k*.05) c=vec3(1.4,.0,1.2)*step(.5,fract((floor(u.x*72.)+floor(u.y*42.))*.5)); c*=1.-.25*k*step(.5,fract(gl_FragCoord.y*.25)); gl_FragColor=vec4(c,1.); }` });
    }
    /* draws the green wire look and the doodles once beforehand, so the joke has no hiccup of its own */
    async rehearse(cast) {
      const a = this.app, s = a.world.scene, rex = this.who.rex.root, L = [], g = new T.Scene(), seen = {}; this.spare = [];
      for (const top of s.children) if (top.visible || top === rex) top.traverse((o) => { if (o.isMesh) L.push(o); });
      for (const o of L) { const k = [!!o.isSkinnedMesh, !!o.isInstancedMesh, !!o.instanceColor].join(); if (seen[k]) continue; seen[k] = true; const m = this.wire.clone(); this.spare.push(m); let q; if (o.isSkinnedMesh) { q = new T.SkinnedMesh(o.geometry, m); q.bind(o.skeleton, o.bindMatrix); } else if (o.isInstancedMesh) { q = new T.InstancedMesh(o.geometry, m, 1); if (o.instanceColor) q.setColorAt(0, new T.Color()); } else q = new T.Mesh(o.geometry, m); g.add(q); }
      const r = a.r, old = r.getRenderTarget(); r.setRenderTarget(a.main); const job = r.compileAsync(g, a.cam, s); r.setRenderTarget(old); await Promise.race([job, new Promise((ok) => setTimeout(ok, 6000))]); await cast.once(L, this.wire); this.size(); if (!this.made) this.prepare();
    }
    size() { const a = this.app, P = a.portrait, H = P ? 620 : 440, W = Math.round((H * innerWidth) / innerHeight); if (this.cv.width !== W || this.cv.height !== H) { this.cv.width = W; this.cv.height = H; this.made = null; } this.W = W; this.H = H; this.y0 = Math.round(H * (P ? 0.66 : 0.76)); }
    start(st) {
      const a = st.app, c = (this.c = this.who.rex), P = a.portrait; this.t = 0; this.st = 'run'; this.s = 0; this.pressed = false; this.k = 0; this.stamps = []; this.last = -1; this.px = 0; const v = c.view; this.view = P ? v.phone : v.laptop; a.zoom = this.view; st.drive.zoom = this.view; st.gx = a.halfW * 0.22; a.girl.w = { run: 0, sprint: 1, look: 0 }; st.speed = 3.7; a.camV = 3.7; a.lens();
      this.target.set(a.camX + st.gx, 0, 0); this.offset.set(-(P ? c.stay.phone : c.stay.laptop) - 0.2, 0, 0); c.scared = c.slip = 0; c.reset(this.target.x + this.offset.x, c.lane.y, c.lane.z, 1); c.go(3.7); c.chase(this.target, this.offset); c.root.visible = true; c.onStep = (x, y, z, k) => st.stepped(x, y, z, k); st.who = c; a.girl.extra = (g) => this.tpose(g); this.tp = 0;
    }
    go(s) { this.st = s; this.s = 0; this.pressed = false; }
    window(lines, ok) { const w = this.win, M = window.MENSAHE.budget; w.querySelector('b').textContent = M.bintana; const d = w.querySelector('div'); d.textContent = ''; for (const l of lines) { const p = document.createElement('p'); p.textContent = l; d.append(p); } w.querySelector('button').textContent = ok; w.hidden = false; }
    /* the classic broken game: arms straight out to the sides */
    tpose(g) { if (this.tp < 0.01) return; for (let i = 0; i < 2; i++) { const s = i ? 'r' : 'l'; g.bone['upperarm_' + s].getWorldPosition(this.v); this.arms[i].set(this.v.x, this.v.y + 0.02, this.v.z + (i ? 1 : -1) * 0.7); K.Moves.arm(g, s, this.arms[i], this.tp); } }
    broken(on) { const w = this.app.world; w.scene.overrideMaterial = on ? this.wire : null; w.sky.visible = !on; }
    update(dt, st) {
      const a = st.app, D = st.drive, c = this.c, M = window.MENSAHE.budget; this.t += dt; if (!st.sweep || this.st !== 'run') this.s += dt; const s = this.s; D.sprint = 1; D.speed = D.cam = 3.7; D.look = 0; const in3d = this.st === 'run' || this.st === 'break' || this.st === 'back';
      if (in3d) { this.target.set(a.camX + st.gx, 0, 0); c.chase(this.target, this.offset); c.update(dt, this.air.set(st.wind, 0, 0)); c.root.updateMatrixWorld(true); }
      switch (this.st) {
        case 'run': if (s > 1.6) this.go('break'); break;
        case 'break': { const b = (t0, l) => (s > t0 && s < t0 + l ? 1 : 0); this.k = Math.max(b(0.0, 0.12) * 0.5, b(0.45, 0.16) * 0.8, b(0.95, 0.10), smooth(1.35, 1.75, s)); this.tp = b(0.52, 0.9) ? 1 : 0; this.broken(s > 1.0 && s < 1.42); if (s > 1.8) { this.broken(false); this.go('stuck'); this.window(M.ubos, M.ok); } break; }
        case 'stuck': D.cam = D.speed = 0; st.slowTo = 1; this.k = 0.25 + 0.2 * Math.sin(this.t * 40); if (s > 2.6 || (this.pressed && s > 0.3)) { this.win.hidden = true; this.go('paint'); this.size(); this.cv.hidden = false; a.paper = true; } break;
        case 'paint': D.cam = D.speed = 0; if (this.once2 === undefined && s > 9.6) { this.once2 = 1; this.window(M.tuloy, M.sige); this.pressed = false; } { const f = Math.floor(s * 12); if (f !== this.last) { this.last = f; this.size(); this.draw(s, f); } } if (s > 12.2 || (this.pressed && this.once2)) { this.win.hidden = true; this.cv.hidden = true; a.paper = false; this.go('back'); st.speed = a.camV = 3.7; } break;
        case 'back': this.k = 1 - smooth(0.1, 0.7, s); this.tp = 0; if (s > 1.9) return true; break;
      }
      if (this.k > 0.003) { a.before = (tex) => { if (this.rt.width !== a.W || this.rt.height !== a.H) this.rt.setSize(a.W, a.H); const u = this.mat.uniforms; u.m.value = tex; u.k.value = this.k; u.t.value = Math.floor(this.t * 14) % 97; a.draw(this.mat, this.rt); return this.rt.texture; }; } else a.before = null;
      return false;
    }
    stamp(x, y) { if (this.stamps.length < 24) this.stamps.push([(x / innerWidth) * this.W + this.px, (y / innerHeight) * this.H, Math.floor(Math.random() * 3), Math.floor(Math.random() * 6)]); }

    /* trees and other things that do not change are drawn three times beforehand; switching between them makes the lines wobble */
    prepare() {
      this.made = {}; const mk = (n, w, h, fn) => { this.made[n] = [0, 1, 2].map((i) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(new Paint(c).seed(i * 77 + n.length), i); return c; }); }, cols = [['#ff8a1f', '#e8641a'], ['#ffc21a', '#f29a12'], ['#e8401f', '#c22a14']];
      for (let k = 0; k < 3; k++) mk('tree' + k, 150, 210, (p) => { p.line([[74, 206], [72, 150], [76, 100]], 11, '#7a4a22', 2).line([[73, 140], [50, 112]], 6, '#7a4a22').line([[75, 132], [100, 104]], 6, '#7a4a22'); p.scrub(75, 66, 56, 48, cols[k][0], 9, 9).scrub(80, 60, 40, 34, cols[k][1], 4, 13); p.line(p.ring(75, 66, 60, 52, 16), 3); });
      mk('sun', 130, 130, (p) => { p.scrub(65, 65, 30, 30, '#ffd91a', 7, 7).line(p.ring(65, 65, 34, 34), 3, '#f08a00'); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2; p.line([[65 + Math.cos(a) * 42, 65 + Math.sin(a) * 42], [65 + Math.cos(a) * 58, 65 + Math.sin(a) * 58]], 4, '#f08a00'); } p.fill([[42, 54], [63, 54], [61, 67], [45, 67]], INK).fill([[67, 54], [88, 54], [85, 67], [69, 67]], INK).line([[40, 55], [90, 55]], 3).line(p.curve([[52, 78], [65, 86], [79, 77]]), 3); });
      mk('cloud', 130, 70, (p) => p.line(p.curve([[14, 50], [10, 34], [30, 28], [40, 12], [66, 14], [78, 24], [104, 22], [116, 42], [100, 54], [60, 52], [30, 56], [14, 50]]), 3, '#2f6fe0'));
      mk('rock', 60, 46, (p) => { const P = [[4, 44], [10, 18], [28, 6], [48, 14], [56, 44]]; p.fill(P.map(([a, b]) => [a + 3, b]), '#9a9a9a').line([...P, P[0]], 3); });
      const W = this.W, H = this.H, y0 = this.y0; mk('back', W + 240, H, (p) => { const x = p.x; x.fillStyle = '#fff'; x.fillRect(0, 0, W + 240, H); const P = [[0, y0 - 150]]; for (let i = 0; i * 90 < W + 240; i++) P.push([i * 90 + 40, y0 - 190 - (i % 3) * 26], [i * 90 + 85, y0 - 140]); p.fill([...P, [W + 240, y0 - 60], [0, y0 - 60]], '#c9a7e8').line(P, 3, '#6d3fa8', 2); p.fill([[0, y0 - 66], [W + 240, y0 - 74], [W + 240, y0 - 4], [0, y0 - 4]], '#d8b34a').line([[0, y0 - 66], [W / 2, y0 - 72], [W + 240, y0 - 72]], 3, '#8a6414', 2); for (let i = 0; i < W / 7; i++) { const a = p.R() * (W + 240), b = y0 - 8 - p.R() * 44; p.line([[a, b], [a + p.j(4), b - 9]], 2, '#a07818', 1); } });
    }
    draw(t, f) {
      const p = this.p, x = p.x, W = this.W, H = this.H, y0 = this.y0, M = window.MENSAHE.budget, b = f % 3, P = this.app.portrait; if (!this.made) this.prepare(); const mk = this.made; this.px = t * 215; const X = (w) => w - this.px; p.seed(b * 31 + 5); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
      const ph = t * 11.5, gx = W * (P ? 0.60 : 0.52), show = (t0) => t >= t0; let cur = null; const put = (n, a, c, i = b) => x.drawImage(mk[n][i], Math.round(a), Math.round(c));
      // the sky: poured in with the bucket, it does not reach everywhere
      if (show(1.0)) put('back', -((this.px * 0.10) % 235), 0); if (show(1.5)) { const k = clamp((t - 1.5) / 0.55), top = P ? 34 : 24; x.globalCompositeOperation = 'multiply'; x.fillStyle = t > 5.9 && t < 6.6 ? '#ffb3e6' : '#a9defa'; for (let i = 0; i < 60; i++) { const yy = top + (i / 60) * (y0 - 215 - top); if (i / 60 < k) x.fillRect(0, yy, W - (i % 7 === 3 ? 34 : 0), (y0 - 215) / 60 + 1); } x.globalCompositeOperation = 'source-over'; if (k < 1) cur = ['bucket', W * 0.5 + Math.sin(t * 9) * 8, top + 60]; }
      const sx = W - (P ? 96 : 150), sy = P ? 62 : 34; if (show(0.75)) { x.fillStyle = '#fff'; x.beginPath(); x.arc(sx + 65, sy + 65, 52, 0, 7); x.fill(); put('sun', sx, sy); p.say(M.araw, sx + 14, sy + 134, 15); }
      if (show(2.2)) { const cx = ((W * 0.9 - this.px * 0.22) % (W + 300) + W + 300) % (W + 300) - 140; put('cloud', cx, P ? 118 : 62); p.say(M.ulap, cx + 66, (P ? 118 : 62) + 34, 14, '#2f6fe0'); }
      // trees come by, some with a label
      for (let i = Math.floor((this.px - 200) / 190); i < (this.px + W) / 190 + 1; i++) { const wx = i * 190 + ((i * 53) % 60), at = 0.5 + (wx - W * 0.2) / W * 0.6; if (t < 1.9 && t < at) continue; const k = ((i % 3) + 3) % 3; put('tree' + k, X(wx), y0 - 214, (b + i + 30) % 3); if (k !== 1) p.say(k ? M.puno2 : M.puno, X(wx) + 76, y0 - 152, 15); }
      // boardwalk and water, until the blue ran out
      const pr = clamp(t / 0.55); p.line([[-4, y0], [W * 0.3, y0 + 2], [W * 0.7, y0 - 1], [W + 4, y0 + 1]], 4, '#7a4a22', 1, pr); if (pr < 1) cur = ['pencil', ...p.tip]; if (show(0.45)) { p.line([[-4, y0 + 15], [W * 0.5, y0 + 16], [W + 4, y0 + 14]], 4, '#7a4a22', 1); for (let i = Math.floor(this.px / 34); i * 34 < this.px + W + 34; i++) p.line([[X(i * 34), y0 + 2], [X(i * 34) + 3, y0 + 14]], 3, '#7a4a22', 0.8); for (let i = Math.floor(this.px / 170); i * 170 < this.px + W + 170; i++) p.line([[X(i * 170) + 20, y0 + 16], [X(i * 170) + 21, y0 + 44]], 7, '#5f3816', 1); }
      if (show(1.2)) { const stop = 1500, end = X(stop), yy = y0 + 54; for (let r = 0; r * 15 + yy < H + 10; r++) { const y = yy + r * 15, a = Math.max(-10, -10), e = Math.min(W + 10, end - ((r * 37) % 60)); if (e > a) { const L = []; for (let q = a; q <= e; q += 18) L.push([q, y + Math.sin((q + this.px) * 0.045 + r) * 4]); if (L.length > 1) p.line(L, 6, r % 2 ? '#3aa0f0' : '#1f7fe0', 1.2); } } if (end < W + 200) p.say(M.tubig, Math.max(end + 130, P ? W * 0.5 : 140), yy + (P ? 60 : 6), P ? 14 : 16, '#1f5fc0'); }
      // the actors
      const rockX = X(1360), jump = clamp(1 - Math.abs(rockX + 26 - gx) / 84), up = jump > 0 ? Math.sin((jump * Math.PI) / 2) * 62 : 0; if (rockX > -80 && rockX < W + 80) { put('rock', rockX, y0 - 44); p.say(M.bato, rockX + 30, y0 - 60, 15); }
      const rx = P ? W * 0.20 : W * 0.24, rin = smooth(2.5, 3.4, t), er = clamp((t - 7.0) / 1.15);
      if (show(2.5) && t < 8.15) { rex(p, lerp(-190, rx, rin), y0, ph * 0.8); if (rin > 0.95) { p.say(M.rex, rx + (P ? 14 : -6), y0 - 232, 17, '#e01b1b'); if (!P) p.arrow(rx - 40, y0 - 220, rx - 20, y0 - 138); }
        if (er > 0) { const E = []; for (let i = 0; i <= 26; i++) E.push([rx - 170 + (i / 26) * 300, y0 - 104 + (i % 2 ? 96 : -112)]); p.seed(3).line(E, 40, '#ffffff', 0, er); cur = ['eraser', ...p.tip]; } }
      if (show(8.25)) { const cx = lerp(rx - 10, rx + 24, smooth(8.3, 9, t)); cheap(p.seed(b + 60), cx, y0, ph); if (t > 8.7) p.say(M.rex2, cx, y0 - 124 - (P ? 6 : 0), 16, '#e01b1b'); }
      if (t > 3.4 && t < 6) { const bx = W + 60 - (t - 3.4) * (W + 160) / 2.4, by = y0 - 262 + Math.sin(t * 6) * 10, w = Math.sin(t * 22) * 15; p.fill(p.ring(bx, by, 15, 9, 10, 1), '#2f6fe0').line(p.ring(bx, by, 15, 9, 10), 2).line([[bx - 4, by], [bx + 5, by - w], [bx + 12, by]], 3, '#1a3f9a').line([[bx - 14, by], [bx - 23, by + 2], [bx - 14, by + 4]], 3, '#f08a00').line([[bx - 7, by - 2], [bx - 6, by - 2]], 3); p.say(M.ibon, bx, by - 24, 14); }
      const wrong = t > 5.7 && t < 6.75; girl(p.seed(b * 13 + 2), gx, y0, ph, { up, face: wrong ? '#38c8ff' : null }); if (t > 1.2 && t < 3.3) { p.say(M.siya, gx + (P ? 0 : 74), y0 - 180, 16, '#e01b1b'); p.arrow(gx + (P ? 2 : 60), y0 - 168, gx + 14, y0 - 146); }
      if (t > 5.0 && t < 5.7) cur = ['bucket', lerp(W * 0.8, gx + 8, smooth(5, 5.6, t)), lerp(H * 0.2, y0 - 128, smooth(5, 5.6, t))]; if (wrong) { cur = ['bucket', gx + 10, y0 - 126]; if (t > 6.05) p.say(M.mali, gx + 62, y0 - 164, 19, '#e01b1b'); }
      for (const [wx, y, k, c] of this.stamps) { const a = X(wx), col = ['#e01b1b', '#ff5fb0', '#ffb400', '#20a040', '#2f6fe0', '#9a3fd0'][c]; if (a < -30) continue; if (k === 0) p.line(p.curve([[a, y + 12], [a - 15, y - 3], [a - 8, y - 13], [a, y - 4], [a + 8, y - 13], [a + 15, y - 3], [a, y + 12]]), 4, col, 0.8); else if (k === 1) p.line([[a, y - 15], [a + 5, y + 12], [a - 14, y - 5], [a + 14, y - 5], [a - 6, y + 12], [a, y - 15]], 3, col, 0.8); else { for (let i = 0; i < 5; i++) p.line(p.ring(a + Math.cos(i * 1.257) * 9, y + Math.sin(i * 1.257) * 9, 5, 5, 7), 3, col, 0.5); p.line([[a, y], [a + 1, y]], 6, '#ffd91a', 0.3); } }
      // the frame of the program and the colours
      const top = P ? 26 : 20; x.fillStyle = '#c9c9cf'; x.fillRect(0, 0, W, top); x.fillStyle = '#8a8a94'; x.fillRect(0, top, W, 2); x.font = `${P ? 13 : 12}px "Segoe UI",${K.FONT}`; x.textAlign = 'left'; x.textBaseline = 'middle'; x.fillStyle = '#222'; x.fillText('walang_budget.bmp', 8, top / 2 + 1); for (let i = 0; i < 3; i++) { x.strokeStyle = '#444'; x.strokeRect(W - 18 - i * 18 + 0.5, top / 2 - 5.5, 12, 11); }
      const C = ['#000', '#7f7f7f', '#8a1010', '#e01b1b', '#ff8a1f', '#ffe14a', '#20a040', '#2f6fe0', '#3aa0f0', '#6d3fa8', '#ff5fb0', '#fff'], q = 15, ch = q + 10; x.fillStyle = '#c9c9cf'; x.fillRect(0, H - ch, W, ch); x.fillStyle = '#8a8a94'; x.fillRect(0, H - ch - 2, W, 2); C.forEach((c, i) => { const a = 6 + i * (q + 3); if (a + q > W) return; x.fillStyle = c; x.fillRect(a, H - ch + 5, q, q); x.strokeStyle = '#555'; x.strokeRect(a + 0.5, H - ch + 5.5, q - 1, q - 1); if (i === 7 && X(1500) < W) { p.line([[a, H - ch + 5], [a + q, H - 6]], 2, '#e01b1b', 0.3); } });
      if (this.once2) cur = ['arrow', lerp(W * 0.9, W * 0.5 + 8, smooth(10, 11.6, t)), lerp(H * 0.9, H * 0.5 + 46, smooth(10, 11.6, t))]; if (cur) this.cursor(p, cur);
    }
    cursor(p, [k, x, y]) {
      if (k === 'pencil') { p.fill([[x, y], [x + 5, y - 12], [x + 26, y - 34], [x + 34, y - 26], [x + 12, y - 5]], '#ffc21a').line([[x, y], [x + 5, y - 12], [x + 26, y - 34], [x + 34, y - 26], [x + 12, y - 5], [x, y]], 2, INK, 0); }
      else if (k === 'eraser') { p.fill([[x - 20, y - 20], [x + 20, y - 20], [x + 20, y + 20], [x - 20, y + 20]], '#ffffff').line([[x - 20, y - 20], [x + 20, y - 20], [x + 20, y + 20], [x - 20, y + 20], [x - 20, y - 20]], 2, INK, 0); }
      else if (k === 'bucket') { const o = [[x + 6, y - 22], [x + 26, y - 30], [x + 36, y - 10], [x + 16, y - 2]]; p.fill(o, '#c9c9cf').line([...o, o[0]], 2, INK, 0).line([[x + 8, y - 20], [x + 1, y - 10], [x, y]], 5, '#3aa0f0', 0).line(p.curve([[x + 8, y - 22], [x + 20, y - 40], [x + 26, y - 30]]), 2, INK, 0); }
      else { const o = [[x, y], [x, y + 20], [x + 5, y + 15], [x + 9, y + 23], [x + 12, y + 21], [x + 9, y + 14], [x + 15, y + 14]]; p.fill(o, '#fff').line([...o, o[0]], 1, INK, 0); }
    }
    tap() { if (this.st === 'stuck') this.pressed = true; }
    stop(st) { const a = st.app; a.before = null; a.paper = false; this.broken(false); this.cv.hidden = this.win.hidden = true; this.once2 = undefined; this.made = null; a.girl.extra = null; this.tp = 0; this.c.root.visible = false; }
  };
})((window.Kwento = window.Kwento || {}));
