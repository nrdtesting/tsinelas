/* The white rhino. Skin, bones and pictures come from Blender (data/animals/rhino.js); every step is made live here:
   a foot that carries weight stays exactly where it landed, the legs bend to reach it, the body rides on top.
   Bone space: +X = its left side, -Y = its front, +Z = up. Site space: it looks to +X when yaw is 0 and to -X when yaw is PI. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, Q = T.Quaternion, { clamp, lerp, smooth, damp } = K, PI = Math.PI, TAU = PI * 2, cos = Math.cos, sin = Math.sin;
  const AX = new V3(1, 0, 0), AY = new V3(0, 1, 0), AZ = new V3(0, 0, 1), HEAD = 40 * PI / 180, FWD = new V3(0, -cos(HEAD), -sin(HEAD)), UPW = new V3(0, -sin(HEAD), cos(HEAD));
  const frac = (x) => x - Math.floor(x), wrap = (x) => x - Math.round(x), bell = (a, b, c, d, t) => smooth(a, b, t) * (1 - smooth(c, d, t));
  const PIVOT = 0.70; // the back legs stand this far behind the middle: it turns round this point
  const TAILS = ["tail1", "tail2", "tail3", "tail4", "tail5"], CURL = [1.30, 0.62, 0.42, 0.50, 0.62], STIFF = [1.75, 0.55, 0.15, 0.08, 0.05];

  /* A soft spring for loose parts. */
  class Spring { constructor(w, z) { this.w = w; this.z = z; this.x = 0; this.v = 0; } to(t, dt) { let n = Math.ceil(dt / 0.008) || 1; const h = dt / n; while (n-- > 0) { this.v += (-(this.x - t) * this.w * this.w - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; } return this.x; } set(x) { this.x = x; this.v = 0; } }
  /* Calm wobble that never repeats, -1..1 */
  const drift = (t, s) => 0.55 * sin(t + s * 5.1) + 0.3 * sin(t * 2.17 + s * 9.7) + 0.15 * sin(t * 4.3 + s * 3.3);

  /* Skin: thick and matte, wet up to the waterline. The corner colours carry: brightness, roughness, patches of mud. */
  function skinMaterial(pic) {
    const m = new T.MeshStandardMaterial({ map: pic.skin, normalMap: pic.skinN, vertexColors: true, roughness: 1, normalScale: new T.Vector2(1.15, 1.15) }); m.userData.wet = { value: 1 };
    m.onBeforeCompile = (s) => {
      s.uniforms.uWet = m.userData.wet; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float uWet; float rWet;')
        .replace('#include <color_fragment>', `{ float l = dot( diffuseColor.rgb, vec3( .3, .5, .2 ) ), up = vRest.z; diffuseColor.rgb *= .74 + .52 * vColor.r;
          diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 1.32, .98, .64 ) * ( .02 + l * .92 ), vColor.b * smoothstep( 1.05, .55, up ) * .55 );
          rWet = uWet * smoothstep( .40, .24, up + ( l - .17 ) * .5 ); diffuseColor.rgb *= mix( vec3( 1. ), vec3( .56, .53, .50 ), rWet ); }`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( vColor.g, .66, rWet );')
        .replace('#include <lights_physical_pars_fragment>', K.softLight('float ndl = dot( geometryNormal, directLight.direction ); vec3 soft = vec3( smoothstep( -.10, 1.05, ndl ) * .92 ) * directLight.color;'));
    }; return m;
  }

  /* When each foot lands inside one stride (0..1): left back, left front, right back, right front */
  const LAND = { walk: [0, 0.25, 0.5, 0.75], trot: [0, 0.5, 0.5, 1.0], run: [0, 0.45, 0.13, 0.58] };
  const NAMES = ['back left', 'front left', 'back right', 'front right'];

  K.Chasers.rhino = class {
    static async load() { const d = window.DATA.rhino; for (const b of d.h.bones) b.m = [1, 0, 0, b.m[3], 0, 1, 0, b.m[7], 0, 0, 1, b.m[11], 0, 0, 0, 1]; /* every bone gets the same axes as the body */ const c = new K.Chasers.rhino(); c.build(await K.Rig.load(d)); return c; }

    build(rig) {
      this.name = 'rhino'; this.kind = 'land'; this.rig = rig; this.root = rig.root; this.velocity = new V3(); this.heading = 1; this.slip = 0; this.scared = 0; this.onStep = null; this.hitRadius = 0.8;
      this.view = { laptop: 1.25, phone: 1.4 }; this.lane = { z: -2.2, y: -0.60 }; this.stay = { laptop: 2.25, phone: 2.0 };
      this.mat = skinMaterial(rig.pic); rig.mesh('skin', this.mat); rig.mesh('eye', new T.MeshStandardMaterial({ map: rig.pic.skin, roughness: 0.07, envMapIntensity: 1.3 }));
      const b = rig.bone, J = (this.J = {}); for (const h of rig.h.bones) J[h.name] = new V3(h.m[3], h.m[7], h.m[11]); this.b = b; this.off = {}; for (const h of rig.h.bones) this.off[h.name] = b[h.name].position.clone();
      this.hold = rig.anchor('head', [0, -1.876, 1.214]); this.hold.quaternion.multiply(new Q().setFromAxisAngle(AZ, -0.55)); this.tow = rig.anchor('hips', [0, 1.27, 1.12]); this.snout = rig.anchor('head', [0, -1.60, 0.80]); this.middle = rig.anchor('body', [0, -0.15, 0.95]);
      this.legs = [0, 1, 2, 3].map((i) => {
        const front = i % 2 === 1, side = i < 2 ? 1 : -1, e = side > 0 ? '_l' : '_r', n = front ? ['upper', 'fore', 'hand', 'toe'] : ['thigh', 'shin', 'foot', 'toeb'], [S, E, W, B] = n.map((k) => J[k + e]);
        const flat = (p, q) => { const x = q.x - p.x, y = q.y - p.y, z = q.z - p.z; return { x, y, z: -Math.hypot(x, z) * Math.sign(-z), a: Math.atan2(z, y), l: Math.hypot(y, z), s: Math.atan2(x, -z) }; };
        return { i, front, side, b: n.map((k) => b[k + e]), scap: front ? b['scap' + e] : null, S, E, W, B, up: flat(S, E), low: flat(E, W), all: flat(S, W), toW: new V3().subVectors(W, B), restF: -B.y, restS: B.x, ph: 0, down: true, p0: 0, u: 0, x: 0, z: 0, h: 0, fx: 0, fz: 0, yaw: 0, fyaw: 0, heel: 0, toe: 0, act: null, slide: 0, spread: 0 };
      });
      this.q = Array.from({ length: 24 }, () => new Q()); this.v = Array.from({ length: 16 }, () => new V3()); this.G = { body: new Q(), chest: new Q(), loin: new Q(), hips: new Q() }; this.PP = { body: new V3(), chest: new V3(), loin: new V3(), hips: new V3() };
      this.sp = { belly: new Spring(13, 0.22), bellyX: new Spring(12, 0.2), hump: new Spring(17, 0.25), head: new Spring(9, 0.8), tail: new Spring(9, 0.45), tailX: new Spring(7, 0.22), earL: new Spring(26, 0.4), earR: new Spring(26, 0.4), earF: new Spring(22, 0.28), drop: new Spring(16, 1), pitch: new Spring(11, 0.7), roll: new Spring(9, 0.55), look: new Spring(8, 0.8) };
      this.earAxis = ['l', 'r'].map((s) => new V3().subVectors(J['ear2_' + s], J['ear_' + s]).normalize()); this.t = 0; this.wind0 = new V3(); this.w = { walk: 1, trot: 0, run: 0 }; this.reset(0, 0, 0, 1);
    }

    reset(x, y, z, heading = 1) {
      this.root.position.set(x, y, z); this.yaw = heading < 0 ? PI : 0; this.yawV = 0; this.heading = heading < 0 ? -1 : 1; this.laneZ = z; this.want = this.want0 || 1.2; this.speed = this.want; this.velocity.set(this.heading * this.speed, 0, 0);
      this.state = 'go'; this.s = 0; this.target = null; this.offset = null; this.tv = 0; this.tx = null; this.scare = -1; this.gagT = -1; this.bonkT = -1; this.proud = 0; this.isProud = false; this.phase = Math.random(); this.mode = 'walk'; this.blinkT = 1 + Math.random() * 2; this.blink = 0; this.sk = 0; this.wob = 0; this.wobV = 0; this.earT = [0, 0]; this.earNext = [0.5, 1.1]; this.heave = 0; this.ax = 0; this.pz = null; this.turned = true; this.lie = 0; this.backT = 0.4; this.backS = 1; this.fear = 0; this.F = this.H = this.F0 = this.H0 = this.up = 0; this.after = '';
      for (const k in this.sp) this.sp[k].set(0); this.settle(); this.update(1e-4, this.wind0); this.fresh = true;
    }
    /* All feet at the place they have in the middle of the present step */
    settle() {
      this.pick(true); const g = this.gait(this.speed); for (const l of this.legs) { l.act = null; l.hx = 0; l.aim = false; l.ph = frac(this.phase - g.o[l.i]); l.slide = 0; const c = cos(this.yaw), s = sin(this.yaw), run = g.travel; l.down = l.ph < g.duty; const f = l.restF + (l.down ? run * (0.5 - l.ph / g.duty) : -run * 0.5); l.x = this.root.position.x + c * f - s * l.restS; l.z = this.root.position.z - s * f - c * l.restS; l.fx = l.x; l.fz = l.z; l.p0 = g.duty; if (!l.down) { const n = this.speed / Math.max(g.f, 1e-3), u = clamp((l.ph - g.duty) / (1 - g.duty)), e = u - sin(TAU * u) / TAU, A = -run * 0.5 - n * (l.ph - g.duty), B = run * 0.5 + n * (1 - l.ph), m = A + (B - A) * e + run * 0.5; l.fx += c * (A + run * 0.5); l.fz -= s * (A + run * 0.5); l.x += c * m; l.z -= s * m; } /* a foot in the air: somewhere between its last and its next place */ l.yaw = l.fyaw = this.yaw; l.h = 0; l.heel = 0; l.toe = 0; }
    }
    go(speed) { this.want0 = speed; this.want = speed; if (this.lying) { if (speed > 0.05) this.rise('go'); return this; } this.after = this.state === 'turn' ? 'go' : ''; if (this.target && this.state !== 'turn') { this.target = null; this.state = 'go'; } if (this.fresh) { this.speed = speed; this.velocity.set(this.heading * speed, 0, 0); this.settle(); this.fresh = false; } return this; }
    startle() { this.quit(); if (this.scare >= 0 && this.scare < 0.42) return this; this.scare = 0; this.jumped = this.lying; return this; }
    chase(target, offset) {
      if (offset) this.offset = offset; if (this.target === target) { if (this.after === 'go') this.after = ''; return this; } this.target = target; this.tx = null; this.quit(); this.after = ''; if (this.lying) return this.rise('turn');
      this.state = 'turn'; this.s = 0; this.turned = this.heading > 0; this.pz = null; return this;
    }
    gag() { if (this.gagT < 0 && this.state === 'go') { this.gagT = 0; this.gagK = 1; this.gagOff = false; this.paws = 0; this.bounced = 0; } return this; }
    quit() { if (this.gagT >= 0) this.gagOff = true; } // the solo act is cut short: it fades out, the body never jumps
    bonk() { this.bonkT = 0; return this; }
    caught() { this.isProud = true; return this; }
    /* Stops and lies down: front knees, then the back, then a long sigh. Stays there until reset(), or gets up again for go() and chase(). */
    rest() {
      if (this.state === 'rest') return this; if (this.swinging || this.state === 'rise') { this.after = 'rest'; return this; } // first finish the turn, or getting up
      this.state = 'rest'; this.target = null; this.quit(); this.lie = 0; this.thud = 0; this.s = 0; this.after = ''; return this;
    }
    /* Up again: front legs first, for a moment it sits like a dog, then the back. After that: next */
    rise(next) { this.after = next; if (this.state === 'rest') { this.state = 'rise'; this.up = 0; this.F0 = this.F; this.H0 = this.H; } return this; }
    get lying() { return this.state === 'rest' || this.state === 'rise'; }

    /* walk, trot or gallop, with a little patience so it never flickers between two */
    pick(now, dt = 0) {
      const v = this.speed, up = this.isProud ? 4.7 : 3.35; if (this.mode === 'walk') { if (v > 1.65) this.mode = 'trot'; } else if (this.mode === 'trot') { if (v < 1.35) this.mode = 'walk'; else if (v > up) this.mode = 'run'; } else if (v < up - 0.35) this.mode = 'trot';
      if (now) this.mode = v < 1.5 ? 'walk' : v < up ? 'trot' : 'run'; const w = this.w; for (const k in w) w[k] = now ? +(k === this.mode) : damp(w[k], +(k === this.mode), 6.5, dt); const t = w.walk + w.trot + w.run; w.walk /= t; w.trot /= t; w.run /= t;
    }
    gait(v) {
      const w = this.w, g = (this.g = this.g || { o: [0, 0, 0, 0] }); v = Math.max(0, v); for (let i = 0; i < 4; i++) g.o[i] = LAND.walk[i] * w.walk + LAND.trot[i] * w.trot + LAND.run[i] * w.run;
      g.duty = w.walk * lerp(0.74, 0.64, clamp(v / 1.4)) + w.trot * lerp(0.50, 0.42, clamp((v - 1.5) / 2.5)) + w.run * lerp(0.36, 0.28, clamp((v - 3.2) / 2.8));
      g.travel = w.walk * lerp(0.42, 0.72, clamp(v / 1.3)) + w.trot * lerp(0.62, 0.84, clamp((v - 1.4) / 2)) + w.run * lerp(0.86, 0.98, clamp((v - 3.2) / 2.8));
      g.f = v * g.duty / g.travel * (1 + 0.55 * this.slip + 0.24 * this.fear * clamp(v)); g.lift = w.walk * 0.085 + w.trot * (0.15 + 0.07 * this.proud) + w.run * 0.25; return g;
    }

    /* Where the body will be in t seconds: used to choose where a foot lands. */
    ahead(t, out) {
      out.yaw = this.yaw + this.yawV * t; if (this.swinging) { out.x = this.pivX + this.pivV * t + PIVOT * cos(out.yaw); out.z = this.pivZ - PIVOT * sin(out.yaw); } else { out.x = this.root.position.x + this.velocity.x * t; out.z = this.root.position.z + this.velocity.z * t; } return out;
    }
    get swinging() { return this.state === 'turn' && this.pz !== null && !this.turned; }

    update(dt, wind) {
      dt = dt > 0 ? Math.min(dt, 0.06) : 0; this.t += dt; this.fresh = false; const R = this.root.position, x0 = R.x, z0 = R.z; this.s += dt; this.move(dt); if (dt > 1e-5) this.velocity.set((R.x - x0) / dt, 0, (R.z - z0) / dt);
      this.heading = clamp(cos(this.yaw), -1, 1); this.root.rotation.y = this.yaw; this.pick(false, dt); this.feet(dt); this.body(dt, wind || this.wind0);
    }

    /* ---- where it goes ---- */
    move(dt) {
      const R = this.root.position, grip = 1 - 0.72 * this.slip; let want = this.want, acc = 2.4, brake = 3.2; this.sk = 0;
      if (this.scare >= 0) { this.scare += dt; const k = bell(0, 0.05, 0.42, 0.62, this.scare); want = lerp(want, 0.12, k); brake = 9; if (this.scare > 0.75) this.scare = -1; }
      if (this.gagT >= 0 && this.gagOff) { this.gagT += dt; this.gagK -= dt / 0.22; if (this.gagK <= 0) this.gagT = -1; } else if (this.gagT >= 0) { this.gagT += dt; const t = this.gagT; if (t < 1.25) { want = 0; brake = 5.5; } else acc = 4; if (t > 2.6) this.gagT = -1; }
      if (this.target) { // how fast is the target? then speed up or slow down smoothly to keep the distance
        const tx = this.target.x + (this.offset ? this.offset.x : 0); if (this.tx !== null && dt > 1e-5) this.tv = damp(this.tv, clamp((this.target.x - this.tx) / dt, -1, 7), 9, dt); this.tx = this.target.x; this.gap = tx - R.x;
      }
      if (this.state === 'turn') {
        const T1 = this.turned ? 0.42 : 0.50, T2 = 1.26;
        if (!this.turned) {
          if (this.s < T1) { this.speed = Math.max(0, this.speed - (this.s < 0.06 ? 1 : 7.5 * grip) * dt); this.sk = this.speed; R.x -= this.speed * dt; }
          else {
            if (this.pz === null) { this.pz = R.z; this.pivX = R.x - PIVOT * cos(this.yaw); this.pivZ = R.z + PIVOT * sin(this.yaw); this.pivV = -this.speed; this.y0 = this.yaw; }
            const k = clamp((this.s - T1) / (T2 - T1)), e = k * k * (3 - 2 * k), y = this.y0 * (1 - e), old = this.yaw, go = k > 0.5; this.yaw = y; if (dt > 1e-5) this.yawV = (y - old) / dt; this.pivV += ((go ? clamp(this.tv + this.gap * 1.5, 1.4, 3.2) : 0) - this.pivV) * (1 - Math.exp(-(go ? 4.5 : 6) * grip * dt)); this.pivX += this.pivV * dt; this.pivZ = damp(this.pivZ, this.laneZ, 1.2, dt);
            R.x = this.pivX + PIVOT * cos(y); R.z = this.pivZ - PIVOT * sin(y); this.speed = Math.max(0, this.pivV);
            if (k >= 1) { const nap = this.after === 'rest'; this.turned = true; this.yaw = 0; this.yawV = 0; this.ax = this.gap > 0 ? 4 * grip : 0; this.wobV = -2.6 * this.slip - 0.25; this.s = T2; if (nap) this.rest(); }
          } return;
        }
        if (this.s > T1) { this.state = 'chase'; if (this.after === 'go') { this.after = ''; this.state = 'go'; this.target = null; want = this.want; } } else want = 0.3;
      }
      if (this.state === 'chase' && this.target) { want = clamp(this.tv + clamp(this.gap * 1.5, -1.5, 2.3), 0.4, 9); acc = 6; brake = 3.5; }
      if (this.state === 'rest') { want = 0; brake = 6; if (this.speed < 0.3) this.lie += dt; this.F = smooth(0.05, 0.75, this.lie); this.H = smooth(0.62, 1.45, this.lie); }
      if (this.state === 'rise') { // getting up
        want = 0; brake = 6; this.up += dt; this.F = this.F0 * (1 - smooth(0.05, 0.62, this.up)); this.H = this.H0 * (1 - smooth(0.38, 1.0, this.up));
        if (this.up > 1.02 || this.F0 + this.H0 < 0.001) { const next = this.after; this.F = this.H = 0; this.lie = 0; this.after = ''; this.s = 0; for (const l of this.legs) if (l.hx) { l.hx = 0; l.h = l.heel = l.toe = 0; } if (next === 'rest') { this.state = 'go'; this.rest(); } else if (next === 'turn' && this.target) { this.state = 'turn'; this.turned = this.heading > 0; this.pz = null; } else { this.state = 'go'; this.target = null; } }
      }
      this.ax = damp(this.ax, clamp((want - this.speed) * 5.5, -brake, acc) * grip, 14, dt); this.speed = Math.max(0, this.speed + this.ax * dt);
      this.wobV += (-this.wob * 46 - this.wobV * (5.5 - 2.5 * this.slip) + this.slip * 9 * drift(this.t * 5, 2)) * dt; this.wob += this.wobV * dt; const base = this.yaw > PI / 2 ? PI : 0, y = base + this.wob; if (dt > 1e-5) this.yawV = (y - this.yaw) / dt; this.yaw = y; // the tail end swings out a little after a turn, and a lot on ice
      R.x += (base ? -1 : 1) * this.speed * dt; R.z = damp(R.z, this.laneZ, 1.3, dt);
    }

    /* Lying down: where the legs go, seen from the body. k 0 = standing, 1 = folded */
    fold() {
      const t = this.lie, kF = this.F, kH = this.H, R = this.root.position, c = cos(this.yaw), s = sin(this.yaw);
      for (const l of this.legs) { const k = l.front ? kF : kH, q = smooth(0, 0.75, k); if (!l.hx) { l.hx = 1; l.gx = l.x; l.gz = l.z; } const F = l.restF + (l.front ? -0.05 : 0.17), S = l.restS + l.side * (l.front ? 0.01 : 0.10); l.x = lerp(l.gx, R.x + c * F - s * S, k); l.z = lerp(l.gz, R.z - s * F - c * S, k); l.h = (l.front ? 0.05 : 0.065) * k + 0.05 * sin(PI * k); l.heel = (l.front ? 1.72 : -1.05) * (l.front ? q : k); l.toe = l.front ? l.heel * 1.05 : l.heel; l.yaw = this.yaw - (l.front ? 0 : 0.22 * l.side * k); }
      if (this.state !== 'rest') return; if (this.thud < 1 && t > 0.55) { this.thud = 1; for (const l of this.legs) if (l.front && this.onStep) this.onStep(l.x, R.y, l.z, 0.7, NAMES[l.i] + ' knee'); } if (this.thud < 2 && t > 1.3) { this.thud = 2; if (this.onStep) this.onStep(R.x - 0.4 * c, R.y, R.z, 1, 'belly'); }
    }

    /* ---- the feet ---- */
    lift(l, act) { l.down = false; l.p0 = l.ph; l.u = 0; l.fx = l.x; l.fz = l.z; l.fyaw = l.yaw; l.h0 = l.h; l.aim = false; l.act = act || null; if (act) act.t = 0; }
    land(l, force) { l.down = true; l.h = 0; l.slide = 0; if (this.onStep) this.onStep(l.x, this.root.position.y, l.z, clamp(force), NAMES[l.i]); }
    feet(dt) {
      if (this.lying && this.lie > 0 && this.legs[0].down && this.legs[1].down && this.legs[2].down && this.legs[3].down) { this.fold(); this.freq = 0; return; }
      const R = this.root.position, turning = this.swinging, g = this.gait(this.speed), P = (this.P = this.P || {}), cy = cos(this.yaw), sy = sin(this.yaw); let f = g.f, lift = g.lift, travel = g.travel;
      if (turning) { f = 2.75 + this.slip; lift = 0.20; travel = 0.3; g.o[0] = 0.5; g.o[2] = 0.68; g.o[1] = 0; g.o[3] = 0.14; }
      const scared = this.scare >= 0 && this.scare < 0.5, still = this.speed < 0.22 && !turning; let busy = false, off = 0; for (const l of this.legs) { if (!l.down && !l.act) busy = true; if (l.down) { const dx = l.x - R.x, dz = l.z - R.z; off = Math.max(off, Math.abs(cy * dx - sy * dz - l.restF), Math.abs(-sy * dx - cy * dz - l.restS)); } }
      if (still) { f = busy ? Math.max(f, this.state === 'rest' ? 3 : 1.5) : off > 0.17 && !scared && this.gagT < 0 ? 1.25 : 0; } else if (busy) f = Math.max(f, 0.75); this.freq = f; this.phase = frac(this.phase + f * dt); const mayStep = !still || (off > 0.17 && this.state !== 'rest');
      for (const l of this.legs) {
        const d = wrap(this.phase - g.o[l.i] - l.ph); l.ph += f * dt * (1 + clamp(d * 4, -0.6, 1.2));
        if (l.act) { // a special step: from here to there in a given time
          const a = l.act; a.t += dt; const u = clamp(a.t / a.time), F = l.restF + a.f, S = l.restS + a.s * l.side, e = u - sin(TAU * u) / TAU, tx = R.x + cy * F - sy * S, tz = R.z - sy * F - cy * S; l.x = lerp(l.fx, tx, e); l.z = lerp(l.fz, tz, e); l.u = u; l.h = a.h * Math.pow(sin(PI * Math.pow(u, 0.85)), 0.9) + (l.h0 || 0) * (1 - u); l.yaw = this.yaw; l.heel = damp(l.heel, a.heel * sin(PI * u), 22, dt); l.toe = l.heel; if (u >= 1) { l.act = null; l.ph = frac(this.phase - g.o[l.i]); this.land(l, a.force); } continue;
        }
        if (l.ph >= 1) { l.ph -= 1; if (!l.down) this.land(l, 0.25 + 0.16 * this.speed + (turning ? 0.3 : 0)); } else if (l.ph < 0) l.ph += 1;
        const duty = turning ? (l.front ? 0.18 : 0.42) : g.duty; if (l.down && l.ph > duty && l.ph < 0.80 && f > 0 && !scared && mayStep) this.lift(l); if (turning && l.front && l.down && l.ph < 0.80) { const dx = l.x - R.x, dz = l.z - R.z; if (Math.abs(cy * dx - sy * dz - l.restF) + Math.abs(-sy * dx - cy * dz - l.restS) > 0.26) this.lift(l); } // the front swings round: this foot has to come along
        if (l.down) {
          const s = clamp(l.ph / duty); if (this.sk > 0) l.x += Math.sign(cy) * this.sk * dt * 0.92;
          if (this.slip > 0.01) { const k = this.slip * dt; l.slide = damp(l.slide, 1, 5, dt); l.x -= cy * k * l.slide * (0.55 + 0.35 * this.speed) * (this.ax > -0.5 ? 1 : -1.2); l.z += k * l.slide * (0.55 * drift(this.t * 6, l.i) - 0.35 * l.side * cy); }
          const up = still && !busy ? 0 : lerp(0.38, 0.62, this.w.run) * smooth(0.52, 1.02, s); l.heel = damp(l.heel, up - 0.10 * (1 - smooth(0, 0.2, s)) * (still ? 0 : 1), 26, dt); l.toe = damp(l.toe, 0, 30, dt); l.h = 0;
        } else {
          const u = (l.u = clamp((l.ph - l.p0) / (1 - l.p0))), left = (1 - l.ph) / Math.max(f, 0.3), half = duty / (2 * Math.max(f, 0.3)); this.ahead(left + (turning ? half * 0.7 : 0), P); const c = cos(P.yaw), s = sin(P.yaw), step = turning ? 0 : Math.min(this.speed * half, travel * 0.54), F = l.restF + step + (l.front ? 0 : 0.03 * this.w.run), S = l.restS * (1 - 0.18 * this.w.run - 0.10 * this.w.trot) + l.side * this.slip * 0.10 * (1 + drift(this.t * 4, l.i + 7));
          const e = u - sin(TAU * u) / TAU, tx = P.x + c * F - s * S, tz = P.z - s * F - c * S; if (!l.aim) { l.aim = true; l.ax = tx; l.az = tz; } l.ax = damp(l.ax, tx, 13, dt); l.az = damp(l.az, tz, 13, dt); l.x = lerp(l.fx, l.ax, e); l.z = lerp(l.fz, l.az, e); l.yaw = l.fyaw + (P.yaw - l.fyaw) * smooth(0, 1, u); l.h = lift * (l.front ? 1.08 : 0.88) * Math.pow(sin(PI * Math.pow(u, 0.86)), 1.15);
          const fold = (l.front ? this.w.walk * 0.85 + this.w.trot * 1.15 + this.w.run * 1.45 : this.w.walk * 0.55 + this.w.trot * 0.8 + this.w.run * 1.0) + 0.2 * this.proud * (l.front ? 1 : 0); l.heel = damp(l.heel, fold * smooth(0, 0.30, u) * (1 - smooth(0.36, 0.90, u)) + 0.3 * (1 - smooth(0, 0.35, u)) - 0.12 * smooth(0.75, 1, u), 34, dt); l.toe = damp(l.toe, l.heel * 1.15, 20, dt);
        }
      }
      // little acts of the feet
      if (this.scare >= 0.03 && !this.jumped) { this.jumped = true; for (const l of this.legs) if (l.front) this.lift(l, { f: 0.13, s: 0.05, h: 0.13, time: 0.30, heel: 0.35, force: 0.8 }); else if (!l.down) this.lift(l, { f: -0.02, s: 0.03, h: 0.03, time: 0.16, heel: 0.1, force: 0.5 }); }
      if (this.gagT >= 0 && !this.gagOff) { const t = this.gagT, r = this.legs[this.heading > 0 ? 3 : 1]; if (this.paws < 2 && t > 0.38 + this.paws * 0.40) { this.paws++; this.lift(r, { f: -0.20, s: 0, h: 0.17, time: 0.36, heel: 0.9, force: 0.75 }); } if (!this.bounced && t > 1.28) { this.bounced = 1; for (const l of this.legs) this.lift(l, l.front ? { f: 0.34, s: 0.01, h: 0.24, time: 0.42, heel: 0.8, force: 0.9 } : { f: 0.30, s: 0.01, h: 0.20, time: 0.56, heel: 0.8, force: 0.9 }); } }
    }

    /* ---- the body on top of the feet ---- */
    set(name, pitch, yaw = 0, roll = 0) { const o = this.b[name].quaternion, q = this.q[0]; o.setFromAxisAngle(AZ, yaw); if (roll) o.multiply(q.setFromAxisAngle(AY, roll)); if (pitch) o.multiply(q.setFromAxisAngle(AX, pitch)); return o; }
    /* puts a bone in the chain: position and turning in body space */
    chain(name, from) { const G = this.G, P = this.PP; P[name].copy(this.off[name]).applyQuaternion(G[from]).add(P[from]); G[name].copy(G[from]).multiply(this.b[name].quaternion); }
    body(dt, wind) {
      const { w, sp, b, G, PP, legs, t } = this, ph = this.phase * TAU, v = this.speed, live = clamp(v / 0.5), low = this.F, down = this.H, run = w.run * live, trot = w.trot * live, walk = w.walk * live, ice = this.slip; this.proud = damp(this.proud, this.isProud ? 1 : 0, 3, dt);
      const turning = this.swinging, tk = turning ? clamp((this.s - 0.50) / 0.76) : 0, sc = this.scare, gg = this.gagT, bk = this.bonkT >= 0 ? (this.bonkT += dt) : -1; if (this.bonkT > 1.3) this.bonkT = -1;
      // big movements of one stride
      let heave = walk * 0.010 * cos(2 * ph - 0.6) + trot * -0.024 * cos(2 * (ph - TAU * 0.23)) + run * (0.048 * cos(ph - TAU * 0.96) + 0.010 * cos(2 * ph)) - 0.012 * trot - 0.030 * run, pitch = walk * 0.012 * cos(2 * ph + 1) + trot * 0.008 * cos(2 * ph) + run * 0.082 * cos(ph - TAU * 0.74), roll = walk * 0.018 * cos(ph - TAU * 0.45) + run * 0.02 * sin(ph) + trot * 0.010 * sin(ph);
      let flex = run * 0.17 * cos(ph - TAU * 0.98), hipY = -(walk * 0.050 + trot * 0.03) * cos(ph), chY = -(walk * 0.035 + trot * 0.03) * cos(ph - TAU * (0.25 * w.walk + 0.5 * w.trot)); const hipR = walk * 0.035 * cos(ph - TAU * 0.83) + trot * 0.018 * cos(ph - TAU * 0.75), chR = walk * 0.030 * cos(ph - TAU * 0.08) + trot * 0.016 * cos(ph - TAU * 0.25), sway = -walk * 0.016 * cos(ph - TAU * 0.45);
      this.fear = damp(this.fear, clamp(this.scared), 5, dt); const fr = this.fear; heave += fr * live * 0.012 * sin(ph * 2); if (low + down > 0) { heave -= 0.20 * low + 0.262 * down + 0.02 * bell(0, 0.1, 0.12, 0.6, this.lie - 1.35); pitch += 0.27 * (low - down) + 0.02 * down; roll += 0.05 * down; flex += 0.10 * down; }
      // acts: startle, gag, turning, starting and stopping
      if (sc >= 0) { const k = bell(0.02, 0.12, 0.22, 0.42, sc); pitch -= 0.085 * k; heave += 0.030 * k - 0.035 * bell(0.30, 0.38, 0.42, 0.60, sc); }
      if (gg >= 0) { const o = this.o5 = this.o5 || [0, 0, 0, 0, 0], gk = this.gagK; o[0] = pitch; o[1] = heave; o[2] = flex; o[3] = hipY; o[4] = roll; const up = bell(1.26, 1.40, 1.48, 1.66, gg), kick = bell(1.52, 1.66, 1.72, 1.92, gg), sq = bell(1.10, 1.22, 1.26, 1.36, gg), pw = bell(0.3, 0.5, 1.0, 1.2, gg); pitch += -0.15 * up + 0.13 * kick + 0.02 * pw; heave += 0.10 * bell(1.30, 1.50, 1.54, 1.78, gg) - 0.045 * sq - 0.05 * bell(1.72, 1.84, 1.88, 2.1, gg); flex += 0.22 * up - 0.16 * kick; hipY += 0.10 * kick; roll += (this.heading > 0 ? 1 : -1) * 0.035 * pw; if (gk < 1) { pitch = lerp(o[0], pitch, gk); heave = lerp(o[1], heave, gk); flex = lerp(o[2], flex, gk); hipY = lerp(o[3], hipY, gk); roll = lerp(o[4], roll, gk); } }
      const lean = sp.pitch.to(clamp(this.ax * -0.020, -0.085, 0.10) + (this.sk > 0.1 ? 0.06 : 0) - (turning ? 0.12 * bell(0, 0.22, 0.6, 0.95, tk) : 0) + 0.02 * w.run, dt), tilt = sp.roll.to(turning ? 0.12 * bell(0, 0.25, 0.7, 1, tk) : ice * 0.10 * drift(t * 4.6, 1) - this.wobV * 0.02, dt); pitch += lean; roll += tilt; heave -= Math.abs(lean) * 0.30; if (turning) { heave += -0.05 * bell(0, 0.15, 0.3, 0.5, tk) + 0.02 * Math.abs(sin(tk * PI * 2.2)); chY += -0.20 * bell(0, 0.3, 0.55, 1, tk); hipY += 0.16 * bell(0, 0.3, 0.6, 1, tk); flex += 0.12 * bell(0.2, 0.5, 0.7, 1, tk); }
      heave -= ice * 0.03; const tired = down * Math.exp(-Math.max(0, this.lie - 1.5) / 9); this.air = (this.air || 0) + dt * (lerp(1.7, 6, clamp(v / 4)) + 3.2 * tired); const breath = sin(this.air) * (0.004 + 0.007 * down * (0.35 + 0.65 * tired)); heave += breath * 1.5 * down; this.heave = heave; const drop = sp.drop.to(this.need || 0, dt); this.need = 0;
      // backbone
      b.body.position.set(this.off.body.x + sway, this.off.body.y, this.off.body.z + heave - drop); PP.body.copy(b.body.position); G.body.copy(this.set('body', pitch, 0, roll)); this.set('chest', -lean * 0.25 + flex * 0.35, chY, chR); this.chain('chest', 'body'); this.set('loin', -flex * 0.55, hipY * 0.5, hipR * 0.4); this.chain('loin', 'body'); this.set('hips', -flex * 0.65 - pitch * 0.25, hipY * 0.5, hipR * 0.7); this.chain('hips', 'loin');
      for (const l of legs) this.leg(l);
      // loose parts follow a little late
      const lag = heave - drop, sx = sway + roll * 0.5 + chY * 0.1, be = sp.belly.to(lag * 1.25, dt) - lag * 1.25, bx = sp.bellyX.to(sx, dt) - sx, hu = sp.hump.to(lag, dt) - lag; b.belly.position.set(this.off.belly.x + clamp(bx * 1.6, -0.04, 0.04), this.off.belly.y, this.off.belly.z + clamp(be * 0.75, -0.05, 0.04)); b.belly.position.z += 0.045 * down; b.belly.scale.set(1 + breath * 6 + 0.10 * down, 1, 1 + breath * 3 - 0.08 * down); b.hump.position.set(this.off.hump.x - clamp(roll * 0.25 + bx, -0.03, 0.03), this.off.hump.y, this.off.hump.z + clamp(hu * 0.7, -0.03, 0.03));
      this.head(dt, pitch, roll, sc, gg, bk, tk, turning, low, down); this.tail(dt, sc, gg, wind);
    }

    /* One leg: the foot is given, the joints in between are worked out. */
    leg(l) {
      const R = this.root.position, c = cos(this.yaw), s = sin(this.yaw), dx = l.x - R.x, dz = l.z - R.z, F = c * dx - s * dz, S = -s * dx - c * dz, q = this.q, q0 = q[2], Gp = q[3], foot = q[4], q3 = q[5], q4 = q[6], q5 = q[7], q6 = q[8], [B, W, J, D] = this.v, rel = clamp(l.yaw - this.yaw, -0.9, 0.9);
      B.set(S, -F, l.B.z + l.h); let heel = l.heel; const b0 = l.b[0], home = b0.userData.p;
      if (l.front) { const sc = clamp((F - l.restF) / 0.45, -1.3, 1.3) * -0.23; q0.setFromAxisAngle(AX, sc); l.scap.quaternion.copy(q0); Gp.copy(this.G.chest).multiply(q0); D.copy(l.scap.userData.p); D.z += 0.018 * clamp(l.h * 5) - 0.012; D.y += sc * 0.06; l.scap.position.copy(D); D.applyQuaternion(this.G.chest).add(this.PP.chest); J.copy(home).applyQuaternion(Gp).add(D); } else { Gp.copy(this.G.hips); J.copy(home).applyQuaternion(Gp).add(this.PP.hips); }
      const max = (l.up.l + l.low.l) * 0.992; let far = 0;
      for (let i = 0; i < 4; i++) { // too far away? lift the heel a bit more first
        foot.setFromAxisAngle(AZ, rel).multiply(q0.setFromAxisAngle(AX, heel)); W.copy(l.toW).applyQuaternion(foot).add(B); D.subVectors(W, J); far = D.length() - max; if (far <= 0 || i === 3) break; heel += clamp(far * 3.2, 0.04, 0.3) * (W.y > J.y || l.down ? 1 : 0.5);
      }
      b0.position.copy(home); if (far > 0) { if (l.down) this.need = Math.max(this.need, Math.min(0.10, far * 1.1)); D.multiplyScalar(Math.min(far, 0.11) / D.length()); J.add(D); b0.position.add(D.applyQuaternion(q0.copy(Gp).invert())); D.subVectors(W, J); }
      const side = l.all.s - Math.atan2(D.x, -D.z), y = D.y, z = -Math.hypot(D.x, D.z), L1 = l.up.l, L2 = l.low.l, d = clamp(Math.hypot(y, z), Math.abs(L1 - L2) + 0.02, L1 + L2 - 0.0005), A = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)), a = Math.atan2(z, y) + (l.front ? A : -A), a2 = Math.atan2(z - L1 * sin(a), y - L1 * cos(a));
      q3.setFromAxisAngle(AY, side); q4.copy(q3).multiply(q0.setFromAxisAngle(AX, a - l.up.a)); q5.copy(q3).multiply(q0.setFromAxisAngle(AX, a2 - l.low.a)); // upper and lower bone in body space
      b0.quaternion.copy(Gp).invert().multiply(q4); l.b[1].quaternion.copy(q4).invert().multiply(q5); l.b[2].quaternion.copy(q5).invert().multiply(foot); q6.setFromAxisAngle(AZ, rel).multiply(q0.setFromAxisAngle(AX, l.toe)); l.b[3].quaternion.copy(foot).invert().multiply(q6);
    }

    /* Neck, head, face and ears */
    head(dt, pitch, roll, sc, gg, bk, tk, turning, low, down) {
      const { w, sp, b, t } = this, ph = this.phase * TAU, live = clamp(this.speed / 0.5), P = this.proud, q1 = this.q[1];
      let nod = live * (w.walk * (0.05 + 0.045 * cos(2 * ph - TAU * 0.55)) + w.trot * (-0.03 + 0.018 * cos(2 * ph - TAU * 0.3)) + w.run * (0.02 + 0.075 * cos(ph - TAU * 0.86))) - pitch * 0.75 - 0.42 * P * (1 - 0.3 * w.run), yaw = 0.05 * drift(t * 0.6, 4) * (1 - 0.6 * w.run), tw = -roll * 0.7, flare = 0.12 * w.run * (0.5 + 0.5 * sin(ph * 2)), jaw = 0.012 * w.run, wide = 0, close = 0, cross = 0, earF = 0.10, flap = 0;
      if (sc >= 0) { const k = bell(0.01, 0.10, 0.42, 0.70, sc); nod -= 0.52 * k; earF += 0.75 * k; wide = k; flare += 0.7 * k; jaw += 0.045 * bell(0.06, 0.14, 0.4, 0.6, sc); }
      if (gg >= 0) { const low = bell(0.10, 0.35, 0.90, 1.05, gg), toss = bell(0.98, 1.10, 1.14, 1.34, gg); nod += 0.26 * low - 0.62 * toss + 0.10 * sin(gg * 15.7) * low - 0.20 * bell(1.3, 1.5, 1.9, 2.4, gg); flare += 0.5 * low + 1.2 * toss; jaw += 0.06 * toss; tw += 0.16 * bell(1.02, 1.16, 1.2, 1.5, gg) * sin(gg * 22); earF -= 0.4 * low - 0.9 * toss; close = 0.8 * bell(1.04, 1.09, 1.14, 1.24, gg); yaw += 0.16 * bell(1.35, 1.5, 1.8, 2.2, gg) * sin(gg * 9); }
      if (turning) { yaw -= 0.34 * bell(0, 0.18, 0.5, 0.95, tk); nod -= 0.20 * bell(0, 0.2, 0.6, 1, tk); tw += 0.12 * bell(0, 0.3, 0.6, 1, tk); earF += 0.2; }
      if (bk >= 0) { const hit = bell(0, 0.045, 0.07, 0.30, bk), sh = bell(0.40, 0.50, 0.85, 1.15, bk); nod += 0.24 * hit - 0.06 * bell(0.2, 0.3, 0.42, 0.6, bk); close = Math.max(close, bell(0, 0.04, 0.10, 0.20, bk), bell(0.42, 0.46, 0.50, 0.58, bk)); cross = bell(0.14, 0.22, 0.42, 0.55, bk); wide = Math.max(wide, cross); yaw += 0.27 * sh * sin((bk - 0.4) * 31); tw += 0.22 * sh * sin((bk - 0.4) * 31 - 0.8); flap = Math.max(sh, hit); earF -= 0.5 * hit; }
      let back = 0; const fr = this.fear; if (fr > 0.02) { // looks over its shoulder every now and then
        this.backT -= dt; if (this.backT < -0.75) { this.backT = 0.7 + 0.9 * Math.random(); this.backS = (Math.random() < 0.72 ? 1 : -1) * (this.heading > 0 ? -1 : 1); } back = fr * this.backS * bell(0, 0.22, 0.52, 0.75, -this.backT); yaw += back * 0.92; nod += fr * (-0.20 + 0.10 * Math.abs(back)); tw += back * 0.22; wide = Math.max(wide, fr * 0.85); earF -= 0.75 * fr; flare += 0.6 * fr; jaw += 0.03 * fr * (0.6 + 0.4 * sin(t * 13)); }
      if (low + down > 0) { const nap = smooth(3.5, 6.5, (this.lie + 1.2) % 9.5) * (1 - smooth(8.9, 9.3, (this.lie + 1.2) % 9.5)); nod += -0.16 * low * (1 - down) + down * (-0.44 + 0.13 * nap + 0.025 * sin(this.air)); yaw += down * (0.10 * drift(t * 0.35, 8) - 0.24 * Math.sign(this.heading)) * (1 - 0.6 * nap); /* a little towards the viewer */ close = Math.max(close, 0.78 * nap * down, 0.30 * down); flare += 0.35 * down * (0.5 + 0.5 * sin(this.air)); }
      const n = sp.head.to(nod, dt * 1.8), y = sp.look.to(yaw, bk >= 0 ? dt * 5 : fr > 0.1 ? dt * 2.6 : dt * 1.6); // neck and head share the movement
      this.set('neck1', n * 0.26, y * 0.30, tw * 0.2); this.set('neck2', n * 0.30, y * 0.34, tw * 0.3); this.set('head', n * 0.44, y * 0.36, tw * 0.5); this.set('jaw', Math.max(0, jaw)); this.set('lip', -0.05 * flare + 0.02 * drift(t * 2.2, 9)); const fl = 1 + 0.42 * clamp(flare, 0, 1.3); b.nose_l.scale.setScalar(fl); b.nose_r.scale.setScalar(fl);
      // eyes: blink now and then, cross-eyed when something sits on the nose
      this.blinkT -= dt; if (this.blinkT < 0) { this.blinkT = 1.6 + 3 * Math.random(); this.blink = 0.24; } this.blink = Math.max(0, this.blink - dt); if (this.blink > 0) close = Math.max(close, bell(0, 0.07, 0.12, 0.24, 0.24 - this.blink)); const lid = lerp(0.06, -0.26, wide) + 0.60 * close + 0.05 * w.run;
      for (let k = 0; k < 2; k++) { const s = k ? '_r' : '_l', d = k ? 1 : -1; b['lid' + s].quaternion.setFromAxisAngle(FWD, d * lid); b['lod' + s].quaternion.setFromAxisAngle(FWD, -d * (0.20 * close - 0.12 * wide)); b['eye' + s].quaternion.setFromAxisAngle(UPW, d * 0.55 * cross + 0.06 * drift(t * 1.3, 6) + 0.40 * back).multiply(q1.setFromAxisAngle(FWD, d * -0.18 * cross)); }
      // ears: each one listens on its own; forward when startled, back in full run
      this.ef = sp.earF.to(earF - 0.42 * w.run * (1 - P) - 0.12 * w.trot, dt); const bounce = -sp.belly.v * 0.10;
      for (let k = 0; k < 2; k++) {
        this.earNext[k] -= dt; if (this.earNext[k] < 0) { this.earNext[k] = 0.5 + 2.2 * Math.random(); this.earT[k] = (Math.random() - 0.45) * 1.5; } const s = k ? '_r' : '_l', side = k ? -1 : 1, swivel = (k ? sp.earR : sp.earL).to(this.earT[k] * (1 - w.run * 0.6) * (sc >= 0 || turning ? 0 : 1) + 0.9 * flap * sin(t * 44 + k), dt);
        const e = b['ear' + s].quaternion.setFromAxisAngle(AX, this.ef * 0.8 + bounce); e.multiply(q1.setFromAxisAngle(AY, side * (0.16 * flap * sin(t * 40) + 0.10 * w.run - 0.12 * clamp(this.ef)))); e.multiply(q1.setFromAxisAngle(this.earAxis[k], -side * swivel * 0.62)); b['ear2' + s].quaternion.setFromAxisAngle(AX, bounce * 1.5 + 0.10 * drift(t * 3, k) + 0.25 * flap * sin(t * 40 - 1.2));
      }
    }

    /* The tail hangs and swishes; when it runs it curls up over the back, like real rhinos do. */
    tail(dt, sc, gg, wind) {
      const { w, sp, t } = this, fr = this.fear, up = sp.tail.to(clamp(0.92 * w.run + 0.45 * w.trot + 0.45 * this.proud + (sc >= 0 ? 0.7 : 0) + (gg > 1.2 ? 0.8 : 0) + (this.state === 'turn' ? 0.6 : 0) + fr, 0, 1.05), dt), sx = sp.tailX.to((1 - 0.7 * up) * 0.5 * drift(t * 1.9, 3) + this.yawV * 0.10 + 0.10 * sin(this.phase * TAU), dt), bob = -sp.belly.v * 0.12 * up * (1 - 0.75 * fr);
      for (let i = 0; i < 5; i++) this.set(TAILS[i], up * lerp(CURL[i], STIFF[i], fr) + bob * (0.5 + i * 0.3) + (1 - up) * 0.04 * drift(t * 1.4, i), sx * (0.35 + 0.18 * i) * (1 - 0.3 * up) + (wind.z || 0) * 0.02, i ? sx * 0.3 : 0);
    }
  };
})((window.Kwento = window.Kwento || {}));
