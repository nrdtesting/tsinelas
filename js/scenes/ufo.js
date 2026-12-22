/* Special scene: the wrong abduction. A UFO comes for her, takes the T. rex by mistake, and politely brings it back. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, damp, smooth, lerp } = K;
  K.Scenes.ufo = class {
    async load(app) {
      await app.girl.addMove('stand'); await K.need('js/ufo.js'); const u = (this.u = await K.Ufo.load(app)); u.root.visible = false; if (!u.root.parent) app.world.scene.add(u.root); await app.cast.warm(u.root); this.v = new V3(); this.h = new V3(); this.air = new V3(); this.target = new V3(); this.offset = new V3(); this.spot = new V3(); this.c0 = new V3(); this.el = new V3(-0.3, -1, 0.5);
    }
    start(st) {
      const a = st.app, g = a.girl, P = a.portrait, c = (this.c = this.who.rex), u = this.u; this.t = 0; this.st = 'run'; this.s = 0; this.did = {}; this.line = null; this.k = 0; this.turn = 0; this.up = 0; this.taken = 0; this.x0 = a.camX; K.lampAt(a, P ? 16.6 : 17.6); /* so that no post stands in front of the T. rex when it is lifted */ const Z = P ? 1.6 : 1.85; a.zoom = st.drive.zoom = Z; a.lens(); st.gx = a.halfW * (P ? 0.34 : 0.22); st.speed = a.camV = 3.6; g.w = { run: 0, sprint: 1, look: 0, stand: 0 }; st.drive.mix = { stand: 0 }; g.root.rotation.y = 0;
      this.stay = (P ? c.stay.phone : c.stay.laptop) + 0.6; this.target.set(a.camX + st.gx, 0, 0); this.offset.set(-this.stay, 0, 0); c.root.scale.setScalar(1); c.scared = c.slip = 0; c.lifted = 0; c.reset(this.target.x - this.stay, c.lane.y, c.lane.z, 1); c.go(3.6); c.chase(this.target, this.offset); c.root.visible = true; c.onStep = (x, y, z, k) => st.stepped(x, y, z, k); st.who = c; this.ground = c.lane.y;
      this.high = P ? Math.min(6.4, a.viewH * 0.50) : Math.min(a.viewH * 0.60, u.fits(-1.6)); // the whole dome with the pilot stays in the picture
      u.root.visible = u.hasLamp = true; u.beam = 0; u.mood = 0; if (u.alien) { u.alien.look = null; u.alien.shy = u.alien.wave = 0; } u.set(a.camX + a.halfW + 9, this.high + 3.5, -7); if (u.beamTo) u.beamTo.set(a.camX + st.gx, 0, 0);
    }
    go(s) { this.st = s; this.s = 0; this.did = {}; }
    once(k, at = 0) { if (this.s < at || this.did[k]) return false; return (this.did[k] = true); }
    say(who, text, len = 1.6) { this.line = { who, text, t: len }; }
    update(dt, st) {
      const a = st.app, g = a.girl, D = st.drive, c = this.c, u = this.u, W = a.halfW, P = a.portrait, M = window.MENSAHE.ufo; this.t += dt; if (!st.sweep || this.st !== 'run') this.s += dt; const s = this.s, gx = a.camX + st.gx; D.sprint = 1; D.look = 0; D.speed = 3.6; D.cam = 3.6; let chase = true, ux = gx, uy = this.high, uz = -1.1, want = W * (P ? 0.34 : 0.22), blow = 0, lift = 0; const A = u.alien || {};
      switch (this.st) {
        case 'run': ux = gx + 0.4; uz = -2.6; uy = this.high + (s < 0.6 ? 2.5 : 0); if (s > 1.7) this.go('seek'); break;
        case 'seek': // it follows her and finds her with the light
          u.beam = 0.75 * smooth(0.1, 0.7, s); this.spot.set(gx + Math.sin(s * 5) * 0.5 * (1 - smooth(0.6, 1.4, s)), 0, 0); if (this.once('a', 0.75)) this.say('siya', M.ha, 1.1); D.look = s > 0.7 && s < 1.7 ? 1 : 0; if (this.once('l', 0.7)) g.time.look = 0.16; D.speed = D.cam = D.look ? 2.6 : 3.6; blow = 0.6; if (s > 2.1) this.go('miss'); break;
        case 'miss': { // she runs on, the light stays behind and lands on the wrong one
          const e = smooth(0, 0.75, s); u.beam = lerp(0.75, 1, e); c.middle.getWorldPosition(this.h); ux = lerp(gx, this.h.x, e); this.spot.set(lerp(gx, this.h.x, e), lerp(0, this.ground, e), lerp(0, c.root.position.z, e)); uz = lerp(-1.1, c.root.position.z, e); D.cam = lerp(3.6, 1.0, e); want = W * (P ? 0.52 : 0.46); if (s > 1.0) { this.go('lift'); this.c0.copy(c.root.position); if (c.startle) c.startle(); a.shake = 0.02; } break; }
        case 'lift': case 'oops': case 'back': case 'bye': {
          chase = false; D.cam = this.st === 'lift' ? (P ? -1.12 : -0.7) * smooth(0.7, 1.0, s) * (1 - smooth(1.7, 2.1, s)) : 0; if (P) D.zoom = this.st === 'bye' ? lerp(2.1, 1.6, smooth(2.4, 3.2, s)) : 2.1; D.speed = lerp(3.0, 0.9, smooth(0, 0.5, this.st === 'lift' ? s : 9)); this.k = this.st === 'lift' ? smooth(0.2, 0.9, s) : this.k; this.turn = this.st === 'lift' ? smooth(0.7, 1.25, s) : this.turn; want = W * (P ? 0.55 : 0.48); ux = this.c0.x + 0.2; uz = this.c0.z; this.spot.set(this.c0.x + 0.2, this.ground, this.c0.z); blow = 0.8; const top = this.high - this.ground;
          if (this.st === 'lift') { u.beam = 1; lift = 1; this.up = top * 0.92 * Math.pow(smooth(0.15, 2.7, s), 1.5); if (this.once('a', 0.5)) this.say('rex', M.bakit, 1.4); if (this.once('i', 1.95)) this.say('siya', M.isa, 2.3); if (s > 2.9) this.go('oops'); }
          else if (this.st === 'oops') { lift = 1; u.beam = 1 - smooth(0, 0.3, s); this.up = top * 0.92; u.mood = s > 1.05 ? 1 : 0; A.look = this.h.copy(g.root.position).setY(1.4); A.shy = smooth(1.6, 2.0, s); if (this.once('a', 1.35)) this.say('ufo', M.teka, 1.0); if (this.once('b', 2.45)) this.say('ufo', M.mali, 1.2); if (s > 3.6) this.go('back'); }
          else if (this.st === 'back') { lift = 1 - smooth(2.3, 2.7, s); u.mood = 2; A.shy = 1 - smooth(0.4, 1, s); u.beam = smooth(0, 0.35, s) * (1 - smooth(2.6, 3.0, s)); this.up = top * 0.92 * (1 - smooth(0.4, 2.45, s)); if (this.once('a', 1.0)) this.say('ufo', M.sorry, 1.9); if (this.once('dn', 2.42)) { st.stepped(c.root.position.x, this.ground, c.root.position.z, 0.8); } if (s > 3.1) this.go('bye'); }
          else { this.up = 0; lift = 0; u.mood = 2; A.wave = 1 - smooth(1.5, 1.8, s); if (this.once('a', 0.1)) this.say('ufo', M.bituin, 1.5); const f = smooth(1.55, 2.5, s); ux += f * f * 26; uy += f * f * 16; uz -= f * 9; if (this.once('b', 2.0)) this.say('siya', M.takbo, 1.5); if (s > 2.55) { this.turn = 1 - smooth(2.55, 2.85, s); this.k = 1 - smooth(2.7, 3.0, s); if (s > 2.8) { D.cam = 3.4; D.speed = 3.7; } if (this.once('go', 2.95)) chase = true; if (s > 2.95) chase = true; } if (s > 4.0) return true; }
          break; }
      }
      D.mix.stand = this.k; D.calm = 1.2; g.root.rotation.y = Math.PI * this.turn; if (this.k > 0.5 && this.turn > 0.02) st.gx -= a.camV * dt; else st.gx = damp(st.gx, want, 1.4, dt); /* while she stands she stays where she is, whatever the camera does */ D.smile = this.st === 'bye' ? 0.8 : 0.2; st.wind += blow * 1.5 * Math.sin(this.t * 7) * 0.4;
      // the ship
      u.place(ux, uy + 0.12 * Math.sin(this.t * 1.3), uz); if (u.beamTo) u.beamTo.copy(this.spot); u.update(dt);
      // the T. rex: runs, or hangs in the light
      this.target.set(gx, 0, 0); this.offset.set(-this.stay, 0, 0); if (chase) c.chase(this.target, this.offset); else if (this.once('halt')) c.go(0); c.lifted = lift; c.update(dt, this.air.set(st.wind, 0, 0));
      if (!chase && this.st !== 'run') { const sw = lift * this.up * 0.06, top = this.high - this.ground; this.taken = smooth(0.52, 0.88, this.up / top); const k = 1 - 0.86 * this.taken; /* it gets small on its way through the opening */ c.root.position.set(this.c0.x + Math.sin(this.t * 1.9) * sw * (1 - this.taken) + this.taken * 0.2, this.ground + this.up, this.c0.z); c.root.scale.setScalar(Math.max(0.02, k)); c.root.visible = this.taken < 0.97; this.tilt = damp(this.tilt || 0, lift * 0.16 * Math.sin(this.t * 1.4), 4, dt); c.root.rotation.z = this.tilt; } else if (this.st === 'bye') { c.root.scale.setScalar(1); c.root.rotation.z = 0; } c.root.updateMatrixWorld(true);
      if (this.line) { const l = this.line; l.t -= dt; if (l.who === 'siya') { g.bone.head.getWorldPosition(this.v); this.v.y += 0.3; } else if (l.who === 'rex') { c.snout.getWorldPosition(this.v); this.v.y += 0.55; } else { this.v.copy(u.root.position); this.v.y += 0.9; } const [x, y] = a.toScreen(this.v); a.ui.bubble(l.t > 0 ? l.text : null, x, l.who === 'ufo' ? Math.max(76, y) : y, l.who === 'ufo' ? 'far' : ''); if (l.t <= 0) this.line = null; } else a.ui.bubble(null);
      return false;
    }
    stop(st) { const a = st.app, g = a.girl, c = this.c; g.root.rotation.y = 0; g.w.stand = 0; st.drive.mix = null; this.u.root.visible = this.u.hasLamp = false; if (this.u.light) this.u.light.intensity = 0; this.u.beam = 0; c.lifted = 0; c.root.scale.setScalar(1); c.root.rotation.z = 0; c.root.visible = false; a.ui.bubble(null); }
  };
})((window.Kwento = window.Kwento || {}));
