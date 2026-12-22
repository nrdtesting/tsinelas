/* Last scene: the chase is over. Everybody sits by the lake, tired, while the sun goes down. Then the final message and "Ulitin". */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, damp, smooth, lerp } = K;
  /* where everybody rests: x (metres from the middle), z, which way they look (heading, or turn in radians). Phone = narrow picture */
  const PLACE = {
    laptop: { girl: [-0.35, 0], penguin: [0.42, -0.30, 0.95], rex: [-3.1, -4.6, 1], rhino: [3.0, -3.7, -1], ptero: [1.75, -0.15, -1], zoom: [1.30, 0.98], lamp: -3.05 },
    phone: { girl: [-0.16, 0], penguin: [0.48, -0.30, 0.95], rex: [-1.9, -7.0, 1], rhino: [2.85, -3.1, -1], ptero: [-1.22, -0.15, 1], zoom: [1.35, 1.12], lamp: 1.02 },
  };
  K.Scenes.sunset = class {
    async load(app) { await app.girl.addMove('sit'); this.v = new V3(); this.w = new V3(); this.air = new V3(); this.arms = [new V3(), new V3()]; this.bend = [new V3(-0.35, 0.1, 1), new V3(0.35, 0.1, 1)]; this.fing = [new V3(-0.75, -0.02, 1), new V3(0.75, -0.02, 1)]; this.up = new V3(0, 1, 0); this.side = new V3(1, 0, 0); }
    start(st) {
      const a = st.app, g = a.girl, P = (this.P = PLACE[a.portrait ? 'phone' : 'laptop']); this.t = 0; this.line = -1; this.lt = 0; this.shown = this.flew = false; this.k = 0; this.turn = 0; this.st = 'rest'; K.lampAt(a, P.lamp);
      st.drive = { look: 0, sprint: 0, speed: 0, cam: 0, zoom: P.zoom[0], blow: 0, sit: 1, calm: 1.25, smile: 0.35 }; a.camV = 0; st.speed = 0; a.zoom = P.zoom[0]; st.gx = P.girl[0]; a.lens();
      g.w = { run: 0, sprint: 0, look: 0, sit: 1 }; g.time.sit = 0; g.root.rotation.y = Math.PI / 2; g.root.position.set(a.camX + st.gx, 0.012, -0.40); g.rightShoe = false; g.gather(true); st.wind = -0.4; g.extra = (q) => this.pose(q, st);
      for (const n of ['rex', 'rhino', 'ptero', 'penguin']) { const c = this.who[n]; if (!c) continue; const p = P[n], water = n === 'rex' || n === 'rhino'; c.root.scale.setScalar(1); c.slip = c.scared = 0; c.onStep = null; c.reset(a.camX + p[0], water ? K.WATER - 0.06 : 0, p[1], Math.sign(p[2])); if (c.go) c.go(0); if (c.rest) c.rest(); c.root.visible = true; if (n === 'penguin') c.root.rotation.y += p[2]; for (let i = 0; i < 150; i++) c.update(1 / 30, this.air.set(0, 0, 0)); }
      // the slipper that started it all lies next to her
      st.dropShoe(); st.shoe.visible = true; st.shoeOn = 'floor'; st.shoe.scale.setScalar(1); st.shoe.position.set(a.camX + st.gx + 0.40, 0.021, 0.10); st.shoe.rotation.set(0, 1.2, 0); st.who = this.who.penguin || Object.values(this.who)[0];
    }
    /* she leans back on her hands and looks at whoever is talking */
    pose(g, st) {
      const M = K.Moves, p = g.root.position, b = 0.012 * Math.sin(this.t * 2.1); M.turn(g.bone.spine_01, this.side, 0.15 + b); M.turn(g.bone.spine_02, this.side, 0.20 + b); M.turn(g.bone.spine_03, this.side, 0.10); M.turn(g.bone.neck_01, this.side, -0.16);
      for (let i = 0; i < 2; i++) { const s = i ? 'r' : 'l', side = i ? 1 : -1; this.arms[i].set(p.x + side * 0.27, 0.052, p.z + 0.34); M.arm(g, s, this.arms[i], 1, this.bend[i]); M.flat(g, s, this.fing[i], this.up); }
      const q = (this.q = this.q || new T.Quaternion()); for (const [n, k] of [['neck_01', 0.45], ['head', 0.55]]) { const b = g.bone[n]; b.parent.getWorldQuaternion(q).invert(); this.v.set(0, 1, 0).applyQuaternion(q); b.quaternion.premultiply(q.setFromAxisAngle(this.v, this.turn * k)); b.updateMatrixWorld(true); }
    }
    ready() { this.go = true; }
    head(who, st, out) { const a = st.app; if (who === 'siya') { a.girl.bone.head.getWorldPosition(out); out.y += 0.24; } else { const c = this.who[who]; if (!c) return null; (c.snout || c.middle).getWorldPosition(out); out.y += (who === 'penguin' ? 0.22 : who === 'ptero' ? 0.45 : 0.55); } return out; }
    update(dt, st) {
      const a = st.app, g = a.girl, w = a.world, M = window.MENSAHE, S = M.sunset, D = st.drive; if (!st.sweep) this.t += dt; const t = this.t;
      this.k = smooth(1.5, 15.5, t); D.zoom = lerp(this.P.zoom[0], this.P.zoom[1], smooth(0, 13, t)); if (w.sunset) w.sunset(this.k); else st.dusk = this.k * 0.9; D.calm = lerp(1.25, 0.55, smooth(0, 9, t)); g.root.position.z = -0.40; g.root.position.y = 0.012; w.windK.value = 0.55;
      for (const n in this.who) { const c = this.who[n]; if (c.root.visible) { c.update(dt, this.air.set(-0.3, 0, 0)); c.root.updateMatrixWorld(true); } }
      // the bird is not tired at all: it flies home across the sky
      const B = this.who.bird, X = a.halfW + 0.5; if (B && !B.root.visible && !this.flew && t > 5.2) { this.flew = true; B.root.scale.setScalar(1); B.onStep = null; B.reset(a.camX - X, 2.35, -1.6, 1); B.go(0.95); B.root.visible = true; } if (B && B.root.visible) { B.cruiseY = 2.35 + 0.35 * smooth(5, 11, t) + 0.05 * Math.sin(t * 1.7); if (B.root.position.x > a.camX + X) B.root.visible = false; }
      // small talk
      const L = S.usapan, first = 1.1, len = (l) => 1.15 + l.sabi.length * 0.036; if (this.line < L.length) { this.lt -= dt; if (t > first && this.lt <= 0) { this.line++; if (this.line < L.length) this.lt = len(L[this.line]); } }
      const l = L[this.line], who = l && l.sino; if (l && this.head(who, st, this.v)) { const [x, y] = a.toScreen(this.v); a.ui.bubble(l.sabi, x, y); } else a.ui.bubble(null);
      let want = 0; if (l && who !== 'siya' && this.who[who]) { this.who[who].middle.getWorldPosition(this.v); const dx = this.v.x - g.root.position.x, dz = this.v.z - g.root.position.z; want = clamp(-Math.atan2(dx, -dz), -1.15, 1.15); } else if (l) want = -0.8; this.turn = damp(this.turn, want, 3.2, dt); D.smile = damp(D.smile, this.line >= L.length - 1 ? 0.95 : 0.4, 2, dt);
      // the final message, then the replay button
      if (!this.shown && this.line >= L.length && t > 11.5) { this.shown = true; const lines = (M.huling_mensahe || []).filter((x) => x && x.trim()); a.ui.last(lines, S.ulit, () => st.replay()); }
      return false;
    }
    stop(st) { const g = st.app.girl; g.extra = null; g.gather(false); g.root.rotation.y = 0; g.root.position.z = 0; g.root.position.y = 0; g.w = { run: 1, sprint: 0, look: 0, sit: 0 }; for (const c of Object.values(this.who)) c.root.visible = false; st.dusk = 0; st.app.ui.bubble(null); }
  };
})((window.Kwento = window.Kwento || {}));
