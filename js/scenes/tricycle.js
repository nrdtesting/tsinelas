/* Special scene: the getaway. A tricycle is waiting, she hops on. The T. rex wants a ride too, but "puno na po". */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, damp, smooth, lerp } = K;
  K.Scenes.tricycle = class {
    async load(app) {
      await app.girl.addMove('sit'); await K.need('js/trike.js'); const t = (this.trike = await K.Trike.load()); t.root.visible = false; app.world.scene.add(t.root); await app.cast.warm(t.root);
      this.v = new V3(); this.h = new V3(); this.air = new V3(); this.target = new V3(); this.offset = new V3(); this.from = new V3(); this.el = new V3(-0.4, -1, 0.5); this.seat = new V3(); this.rel = [new V3(), new V3()]; t.root.updateMatrixWorld(true); const o = t.root.position; t.seat.getWorldPosition(this.rel[0]).sub(o); t.driver.getWorldPosition(this.rel[1]).sub(o); this.box = new T.Box3().setFromObject(t.root); this.rear = o.x - this.box.min.x; this.nose = this.box.max.x - o.x;
    }
    start(st) {
      const a = st.app, g = a.girl, P = a.portrait, c = (this.c = this.who.rex), d = (this.d = this.who.penguin); this.t = 0; this.st = 'run'; this.s = 0; this.did = {}; this.line = null; this.F = this.F0 = this.Z0 = 0; this.on = 0; this.hold = 0; this.load0 = 0; const Z = (this.Z = P ? 1.5 : 1.35); a.zoom = st.drive.zoom = Z; st.drive.mix = null;
      a.lens(); st.gx = a.halfW * 0.10; st.speed = a.camV = 3.7; g.w = { run: 0, sprint: 1, look: 0, sit: 0 }; this.stay = (P ? c.stay.phone : c.stay.laptop) + 0.45; this.target.set(a.camX + st.gx, 0, 0); this.offset.set(-this.stay, 0, 0); c.scared = c.slip = 0; c.root.scale.setScalar(1); c.reset(this.target.x - this.stay, c.lane.y, c.lane.z, 1); c.go(3.7); c.chase(this.target, this.offset); c.root.visible = true; c.onStep = (x, y, z, k) => st.stepped(x + this.F0, y, z, k); st.who = c;
      const t = this.trike; t.root.visible = true; t.speed = t.steer = t.load = 0; this.tx = a.camX + st.gx + (P ? 7.4 : 8.2); t.root.position.set(this.tx, 0, 0); this.tv = 0; d.reset(0, 0, 0, 1); d.scared = 0; if (d.drive) d.drive(0); d.root.visible = true; d.onStep = null; g.extra = (q) => this.after(q, st); a.speed.stop();
    }
    go(s) { this.st = s; this.s = 0; this.did = {}; }
    once(k, at = 0) { if (this.s < at || this.did[k]) return false; return (this.did[k] = true); }
    say(who, text, len = 1.5) { this.line = { who, text, t: len }; }
    /* runs right after she was placed, so she, the driver and the tricycle never drift apart */
    after(g, st) {
      const t = this.trike, R = t.root.position; if (this.on >= 1) R.x = g.root.position.x - this.rel[0].x; else R.x = this.tx; t.root.updateMatrixWorld(true); const d = this.d; t.driver.getWorldPosition(this.v); d.root.position.copy(this.v); t.driver.getWorldQuaternion(d.root.quaternion); d.root.updateMatrixWorld(true);
      if (this.hold > 0.01 && t.grab) { t.grab.getWorldPosition(this.v); K.Moves.arm(g, 'r', this.v, this.hold, this.el); K.Moves.grip(g, 'r', 0.9 * this.hold); }
    }
    update(dt, st) {
      const a = st.app, g = a.girl, D = st.drive, c = this.c, t = this.trike, W = a.halfW, P = a.portrait, M = window.MENSAHE.tricycle, sp = a.speed; this.t += dt; if (!st.sweep || this.st !== 'run') this.s += dt; const s = this.s; D.sprint = 1; D.look = 0; D.sit = 0; let far = this.stay, want = W * 0.10, sit = this.on;
      switch (this.st) {
        case 'run': { D.speed = D.cam = 3.7; const gap = this.tx + this.rel[0].x - (a.camX + st.gx); if (gap < 5.4 && this.once('call')) { this.say('penguin', M.sakay, 1.5); if (t.horn) t.horn(); } if (gap < 1.0) { this.go('hop'); this.from.set(a.camX + st.gx, 0, 0); } break; }
        case 'hop': { const u = clamp(s / 0.46), e = smooth(0, 1, u); D.speed = 2.6; D.cam = 2.4; this.on = 0; this.k = smooth(0.25, 0.95, u); this.v.set(this.tx + this.rel[0].x, this.rel[0].y, this.rel[0].z); const x = lerp(this.from.x, this.v.x, e); st.gx = x - a.camX - a.camV * dt; g.root.position.y = lerp(0, this.v.y, e) + 0.55 * u * (1 - u) * 2; g.root.position.z = lerp(0, this.v.z, e); D.mix = { sit: this.k }; if (u >= 1) { this.on = 1; if (t.kick) t.kick(); this.go('ride'); a.shake = 0.015; } break; }
        case 'ride': D.speed = 1; D.cam = lerp(2.4, 5.6, smooth(0.1, 1.6, s)); far = lerp(this.stay, this.stay + 0.9, smooth(0.2, 1.4, s)); if (this.once('a', 0.35)) this.say('siya', M.layo, 1.5); if (s > 1.95) this.go('beg'); break;
        case 'beg': { D.cam = 5.6 - 2.0 * smooth(0.5, 1.2, s) + 0.8 * smooth(4.7, 5.0, s); const near = this.rel[0].x + this.rear + c.front - 0.55; far = lerp(this.stay + 0.9, near, smooth(0, 1.1, s)); t.load = smooth(0.9, 1.25, s) * (0.85 + 0.15 * Math.sin(this.t * 13)); if (this.once('a', 0.75)) { this.say('rex', M.pasabay, 1.4); a.shake = 0.03; } if (this.once('b', 2.2)) this.say('penguin', M.puno, 1.3); if (this.once('r', 3.4) && c.roar) c.roar(); if (this.once('c', 3.45)) this.say('rex', M.sabit, 1.4); if (s > 4.95) this.go('zoom'); break; }
        case 'zoom': { const near = this.rel[0].x + this.rear + c.front - 0.55; D.cam = 9.5; far = lerp(near, near + 5.5, smooth(0.1, 2.2, s)); t.load = (1 - smooth(0, 0.18, s)) * 0.9; want = W * 0.24; if (this.once('a', 0.05)) { this.say('penguin', M.talaga, 1.3); if (t.kick) t.kick(); if (t.horn) t.horn(); a.shake = 0.04; for (let i = 0; i < 7; i++) sp.puff(t.root.position.x - this.rear - Math.random() * 0.4, 0.12, Math.random() * 0.8 - 0.3, 0.55, 0, 2.5); } if (this.once('b', 1.55)) this.say('siya', M.bayad, 1.6); if (s > 3.3) return true; break; }
      }
      // on the seat: she and the tricycle move as one, with the bumps of the road
      if (this.on >= 1) { D.mix = { sit: 1 }; D.calm = 0.9; t.seat.getWorldPosition(this.seat); g.root.position.y = this.seat.y; g.root.position.z = this.seat.z; g.root.rotation.z = t.seat.getWorldQuaternion(this.q = this.q || new T.Quaternion()).z * 2; this.hold = damp(this.hold, 1, 8, dt); st.gx = damp(st.gx, want + (this.st === 'beg' ? W * 0.12 : 0), 1.3, dt); this.tv = a.camV; } else this.tv = 0;
      t.speed = this.tv; t.steer = this.on ? 0.12 * Math.sin(this.t * 1.7) : 0; t.update(dt, this.air.set(st.wind - this.tv * 0.5, 0, 0)); if (this.d.drive) this.d.drive(t.steer); this.d.update(dt, this.air);
      // the T. rex runs in a frame that moves along, so it can keep up with any speed
      this.F += Math.max(0, a.camV - 4.4) * dt; const F = this.F + this.stay - far; this.target.set(a.camX + st.gx - this.F, 0, 0); this.offset.set(-this.stay, 0, 0); c.root.position.x -= this.F0; c.root.position.z -= this.Z0; c.chase(this.target, this.offset); c.update(dt, this.air.set(st.wind, 0, 0)); c.root.position.x += F; this.F0 = F; const near = this.st === 'beg' ? smooth(0.2, 1.0, s) : this.st === 'zoom' ? 1 - smooth(0, 0.5, s) : 0; this.Z0 = 0.85 * near; c.root.position.z += this.Z0; /* leans over to the back rack */ c.root.updateMatrixWorld(true);
      const fast = clamp((a.camV - 4.8) / 9); sp.set(fast); c.middle.getWorldPosition(this.h); this.trail = this.trail || [{}, {}]; Object.assign(this.trail[0], { x: t.root.position.x - this.rear, y: 0.7, z: 0, size: 1.1 }); Object.assign(this.trail[1], { x: this.h.x - c.rear * 0.5, y: this.h.y, z: this.h.z, size: 1.2 }); sp.update(dt, a.camV, this.trail); this.v.set(t.root.position.x, 0.9, 0); sp.sharp(0, this.v, 1.75, 1.35); sp.sharp(1, this.h, c.hitRadius * 1.5, c.hitRadius * 1.05); if (this.on && a.camV > 4.6 && (this.pt = (this.pt || 0) - dt) < 0) { this.pt = 0.1; sp.puff(t.root.position.x - this.rear + 0.2, 0.05, 0.2 + Math.random() * 0.4, 0.3, 0, a.camV * 0.5); }
      if (this.line) { const l = this.line; l.t -= dt; if (l.who === 'siya') { g.bone.head.getWorldPosition(this.v); this.v.y += 0.3; } else if (l.who === 'rex') { c.snout.getWorldPosition(this.v); this.v.y += 0.6; } else { (this.d.snout || this.d.middle).getWorldPosition(this.v); this.v.y += 0.28; } const [x, y] = a.toScreen(this.v); a.ui.bubble(l.t > 0 ? l.text : null, x, y); if (l.t <= 0) this.line = null; } else a.ui.bubble(null);
      t.puno = this.st === 'beg' ? smooth(1.95, 2.3, s) : this.st === 'zoom' ? 1 - smooth(1.2, 1.7, s) : 0; // the sign swings out for the punch line
      D.zoom = this.st === 'run' || this.st === 'hop' ? this.Z : this.st === 'ride' ? this.Z - 0.08 : this.st === 'beg' ? this.Z - (P ? 0.12 : 0.27) : this.Z - 0.05;
      D.smile = this.on ? 0.9 : 0.3; return false;
    }
    stop(st) { const a = st.app, g = a.girl; g.extra = null; g.root.position.y = g.root.position.z = 0; g.root.rotation.z = 0; g.w.sit = 0; st.drive.mix = null; this.trike.root.visible = this.c.root.visible = this.d.root.visible = false; this.d.root.rotation.set(0, 0, 0); a.speed.stop(); a.ui.bubble(null); }
  };
})((window.Kwento = window.Kwento || {}));
