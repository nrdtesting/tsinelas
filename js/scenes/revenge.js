/* Special scene: she has had enough. She turns around, takes off a slipper and chases ALL of them. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, damp, smooth, lerp } = K;
  /* how far behind her each one runs, and how far ahead of her it flees */
  const FAR = { laptop: { penguin: [1.45, 1.75], bird: [0.95, 1.35], rhino: [3.1, 3.4], ptero: [2.5, 3.1], rex: [4.5, 4.9] }, phone: { penguin: [0.95, 1.15], bird: [0.55, 0.85], rhino: [2.45, 2.3], ptero: [1.5, 1.8], rex: [2.6, 2.9] } };
  K.Scenes.revenge = class {
    async load(app) {
      await app.girl.addMove('stand'); this.flip = new T.Group(); this.flip.rotation.y = Math.PI; app.world.scene.add(this.flip); // inside this group everything is mirrored by half a turn, so the animals can run to the left with their normal moves
      this.shoe = K.slipper(1); this.shoe.visible = false; app.world.scene.add(this.shoe); this.v = new V3(); this.w = new V3(); this.h = new V3(); this.from = new V3(); this.air = new V3(); this.el = new V3(0.5, -0.2, 0.9); this.m = new T.Matrix4(); this.bx = new V3(); this.by = new V3(); this.bz = new V3(); this.list = Object.values(this.who); this.goal = {};
    }
    start(st) {
      const a = st.app, P = a.portrait, g = a.girl; this.t = 0; this.st = 'run'; this.s = 0; this.did = {}; this.k = 0; this.arm = 0; this.turn = 0; this.fly = -1; this.line = null; const Z = P ? 1.8 : 1.55; this.far = FAR[P ? 'phone' : 'laptop'];
      st.drive.zoom = a.zoom = Z; st.drive.mix = { stand: 0 }; st.gx = a.halfW * 0.42; st.speed = a.camV = 3.7; a.lens(); st.gx = a.halfW * 0.42; g.w = { run: 0, sprint: 1, look: 0, stand: 0 }; g.root.rotation.y = 0; this.side = 'l'; this.g0 = a.camX + st.gx;
      for (const c of this.list) { const f = this.far[c.name]; this.flip.add(c.root); c.root.scale.setScalar(1); c.scared = c.slip = 0; c.reset(-(this.g0 - f[0]), c.lane.y, -c.lane.z, -1); c.go(3.7); c.root.visible = true; c.onStep = (x, y, z, k) => st.stepped(-x, y, -z, k); this.goal[c.name] = [new V3(), new V3()]; }
      st.who = this.who.rex || this.list[0]; g.extra = (q) => this.pose(q);
    }
    go(s) { this.st = s; this.s = 0; this.did = {}; }
    once(k, at = 0) { if (this.s < at || this.did[k]) return false; return (this.did[k] = true); }
    /* the arm with the slipper up in the air, as every Filipino child knows it */
    pose(g) {
      if (this.arm < 0.01) return; const s = this.side, M = K.Moves, U = g.bone['upperarm_' + s]; U.getWorldPosition(this.h); const f = Math.cos(this.turn * Math.PI), w = Math.sin(this.t * 17) * 0.05 * this.arm, th = this.fly >= 0 ? smooth(0, 0.16, this.fly) * (1 - smooth(0.25, 0.5, this.fly)) : 0; this.v.set(this.h.x + f * (0.06 + 0.34 * th) + w, this.h.y + 0.43 - 0.30 * th, this.h.z + 0.16); this.el.set(-f * 0.6, -0.1, 0.9); M.arm(g, s, this.v, this.arm, this.el);
      M.grip(g, s, 0.55 * this.arm); if (!this.held) return; M.palm(g, s, this.v); this.w.setFromMatrixPosition(g.bone['hand_' + s].matrixWorld); this.bx.copy(this.v).sub(this.w).normalize(); this.by.set(-f, 0.1, 0.25).addScaledVector(this.bx, -this.by.dot(this.bx)).normalize(); this.bz.crossVectors(this.bx, this.by); this.m.makeBasis(this.bx, this.by, this.bz); this.shoe.quaternion.setFromRotationMatrix(this.m); this.shoe.position.copy(this.v).addScaledVector(this.bx, 0.085); this.shoe.visible = true;
    }
    say(who, text, len) { this.line = text ? { who, text, t: len } : null; }
    update(dt, st) {
      const a = st.app, g = a.girl, D = st.drive, W = a.halfW, M = window.MENSAHE.revenge, P = a.portrait; this.t += dt; if (!st.sweep || this.st !== 'run') this.s += dt; const s = this.s; D.sprint = 1; D.look = 0; let flee = false, stop = false, want = W * 0.42;
      switch (this.st) {
        case 'run': D.speed = D.cam = 3.7; if (this.once('a', 0.9)) this.say('siya', M.teka, 1.4); if (s > 1.9) this.go('brake'); break;
        case 'brake': stop = true; D.cam = 0; D.speed = lerp(3.4, 0.8, smooth(0, 0.6, s)); this.k = smooth(0.15, 0.75, s); if (s > 0.95) this.go('fed'); break;
        case 'fed': stop = true; D.cam = 0; D.speed = 1; this.k = 1; if (this.once('a', 0.15)) this.say('siya', M.kanina, 1.55); this.turn = smooth(0.75, 1.2, s); if (this.once('shoe', 1.75)) { this.held = true; g.leftShoe = false; } this.arm = smooth(1.55, 1.95, s); if (this.once('b', 2.0)) { this.say('siya', M.ako, 1.5); a.shake = 0.03; }
          if (this.once('c', 2.25)) for (const c of this.list) { c.scared = 1; if (c.startle) c.startle(); } if (s > 2.55) this.go('flee'); break;
        case 'flee': flee = true; want = W * 0.50; const go = smooth(0.35, 1.25, s); D.speed = lerp(1.2, 4.1, go); D.cam = -4.0 * go; this.k = 1 - smooth(0.35, 0.75, s); this.arm = 1; if (this.once('p', 1.0)) this.say('penguin', M.turo, 1.7);
          if (this.once('throw', 3.0)) this.fly = 0; if (this.fly >= 0 && !this.hit) { this.fly += dt; const c = this.who.rex || this.list[0]; if (this.fly > 0.12) { if (this.held) { this.held = false; this.from.copy(this.shoe.position); } const u = clamp((this.fly - 0.12) / 0.62); c.middle.getWorldPosition(this.v); this.v.y += 0.35; this.from.x -= 4 * dt; this.shoe.position.lerpVectors(this.from, this.v, u); this.shoe.position.y += 2.2 * u * (1 - u); this.shoe.rotation.set(0.4, 0, this.fly * 24); if (u >= 1) { this.hit = true; this.shoe.visible = false; c.bonk(); a.shake = 0.03; st.hold = 0.05; if (a.weather) a.weather.burst('dust', this.v, 10); this.say(this.who.rex ? 'rex' : c.name, M.sorry, 1.5); } } } else if (this.hit && this.fly >= 0) { this.fly += dt; if (this.fly > 1.7) { this.fly = -1; this.held = true; g.rightShoe = false; this.say('siya', M.isa, 1.5); } }
          if (s > 6.6) this.go('tired'); break;
        case 'tired': flee = true; D.cam = 0; D.speed = lerp(3.6, 0.8, smooth(0, 0.8, s)); this.k = smooth(0.3, 1.0, s); this.arm = 1 - smooth(0.3, 0.7, s); if (this.arm < 0.3) { this.held = false; this.shoe.visible = false; g.leftShoe = g.rightShoe = true; } if (this.once('a', 1.1)) this.say('siya', M.hay, 1.8); if (s > 2.9) return true; break;
      }
      D.mix.stand = this.k; D.calm = 1.3; g.root.rotation.y = Math.PI * this.turn; st.gx = damp(st.gx, want, 1.5, dt); if (this.st === 'flee' || this.st === 'tired') { g.face.shock = 0; D.smile = 0.1; } else D.smile = this.st === 'fed' ? 0 : 0.4;
      const gx = a.camX + st.gx; this.air.set(-st.wind, 0, 0);
      for (const c of this.list) { // positions are mirrored: world x = -x
        const f = this.far[c.name], land = c.kind === 'land', x = -c.root.position.x; if (flee) { const d = f[1] + (this.st === 'tired' ? s * 4.2 : 0); const [to, off] = this.goal[c.name]; to.set(-gx, 0, 0); off.set(d, land ? 0 : c.lane.y + (c.name === 'bird' ? 0.25 : 0.15), -c.lane.z); c.chase(to, off); c.scared = 1; }
        else if (stop) { if (land) c.go(this.st === 'fed' ? 0 : Math.max(0, 2.6 - s * 4)); else c.go(1.2); } else c.go(clamp(a.camV + (gx - f[0] - x) * 1.6, 0.5, 6));
        c.update(dt, this.air); if (!land && stop) { const y = gx - f[0]; c.root.position.x = -damp(-c.root.position.x, y, 5, dt); } c.root.updateMatrixWorld(true);
      }
      if (this.line) { const l = this.line; l.t -= dt; const c = this.who[l.who]; if (l.who === 'siya') { g.bone.head.getWorldPosition(this.w); this.w.y += 0.27; } else if (c) { c.snout.getWorldPosition(this.w); this.w.y += l.who === 'rex' ? 0.6 : 0.35; } else l.t = 0; const [x, y] = a.toScreen(this.w); a.ui.bubble(l.t > 0 ? l.text : null, x, y); if (l.t <= 0) this.line = null; } else a.ui.bubble(null);
      return false;
    }
    stop(st) { const a = st.app, g = a.girl; g.extra = null; g.root.rotation.y = 0; g.w.stand = 0; g.leftShoe = g.rightShoe = true; this.shoe.visible = this.held = this.hit = false; st.drive.mix = null; for (const c of this.list) { a.world.scene.add(c.root); c.root.visible = false; c.scared = 0; } a.ui.bubble(null); }
  };
})((window.Kwento = window.Kwento || {}));
