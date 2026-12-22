/* The emperor penguin: waddles, runs, throws itself on its belly and slides. Shape and pictures come from Blender (data/animals/penguin.js),
   all movement is made live here, so feet really stay where they land. Its rig space: forward, up, left. Metres. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, Q = T.Quaternion, PI = Math.PI, TAU = PI * 2, DEG = PI / 180, { clamp, lerp, smooth } = K;
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt), wrap = (x) => x - Math.floor(x), sin = Math.sin, cos = Math.cos;
  const calm = (t, s) => 0.5 * sin(t + s * 5.1) + 0.32 * sin(t * 2.33 + s * 9.7) + 0.18 * sin(t * 5.1 + s * 3.3); // slow wobble that never repeats
  /* springs with an exact solution, so slow motion and hiccups are both fine. z 1 = no swinging, below 1 = swings a little */
  const spring = (o, to, w, z, dt) => { const y = o.x - to, e = Math.exp(-z * w * dt); if (z >= 1) { const c = o.v + w * y; o.x = to + (y + c * dt) * e; o.v = (o.v - c * w * dt) * e; } else { const d = w * Math.sqrt(1 - z * z), c = cos(d * dt), s = sin(d * dt), v = o.v; o.x = to + e * (y * c + ((v + z * w * y) / d) * s); o.v = e * (v * c - ((z * w * v + w * w * y) / d) * s); } return o.x; };
  /* a curve through points: [time, value, time, value, ...] */
  const curve = (k, t) => { const n = k.length; if (t <= k[0]) return k[1]; if (t >= k[n - 2]) return k[n - 1]; let i = 2; while (k[i] < t) i += 2; return lerp(k[i - 1], k[i + 1], smooth(k[i - 2], k[i], t)); };

  /* ---- look ---- */
  /* Feathers: light goes round the edge a bit, the dark back gets a silvery sheen, light from behind glows in the fluff. */
  const FEATHER = `float ndl = dot( geometryNormal, directLight.direction ), nv = saturate( dot( geometryNormal, geometryViewDir ) ), edge = pow( 1.0 - nv, 3.0 );
    float pale = smoothstep( 0.05, 0.40, dot( material.diffuseColor, vec3( 0.33 ) ) ), behind = saturate( dot( - directLight.direction, geometryViewDir ) * 0.7 + 0.3 );
    vec3 soft = vec3( smoothstep( -0.30, 1.0, ndl ), smoothstep( -0.24, 1.0, ndl ), smoothstep( -0.20, 1.0, ndl ) ) * directLight.color * mix( 0.95, 0.64, pale );
    reflectedLight.directDiffuse += directLight.color * behind * edge * smoothstep( -0.6, 0.4, ndl ) * ( material.diffuseColor * 0.5 + vec3( 0.10, 0.085, 0.07 ) ) * 0.55;
    vec3 hv = normalize( directLight.direction + geometryViewDir ); reflectedLight.directSpecular += ( 1.0 - pale ) * directLight.color * smoothstep( -0.05, 0.5, ndl ) * pow( saturate( dot( geometryNormal, hv ) ), 9.0 ) * vec3( 0.022, 0.026, 0.034 );`;
  function patch(name, m, f) { m.customProgramCacheKey = () => 'penguin ' + name; m.onBeforeCompile = (s) => { s.fragmentShader = f(s.fragmentShader.replace('#include <color_fragment>', '')); }; return m; }
  const AO = 'reflectedLight.indirectDiffuse *= vColor.r; reflectedLight.indirectSpecular *= vColor.r * vColor.r;';
  function materials(pic) {
    const body = patch('body', new T.MeshStandardMaterial({ map: pic.skin, normalMap: pic.skinN, normalScale: new T.Vector2(0.8, 0.8), roughness: 0.56, vertexColors: true }), (f) => f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.g;').replace('#include <lights_physical_pars_fragment>', K.softLight(FEATHER)).replace('#include <aomap_fragment>', AO));
    const parts = patch('parts', new T.MeshStandardMaterial({ map: pic.part, normalMap: pic.partN, normalScale: new T.Vector2(0.9, 0.9), vertexColors: true }), (f) => f
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vColor.g;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize( mix( normal, nonPerturbedNormal, vColor.b ) );')
      .replace('#include <lights_physical_pars_fragment>', K.softLight('vec3 soft = vec3( smoothstep( -0.15, 1.0, dot( geometryNormal, directLight.direction ) ) ) * directLight.color * 0.85;')).replace('#include <aomap_fragment>', AO)
      .replace('#include <opaque_fragment>', `{ float g = dot( normal, normalize( vec3( 0.30, 0.52, 0.80 ) ) ), h = dot( normal, normalize( vec3( -0.35, -0.45, 0.80 ) ) ); outgoingLight += vColor.b * ( smoothstep( 0.935, 0.975, g ) * vec3( 1.9, 1.7, 1.5 ) + smoothstep( 0.6, 1.0, h ) * vec3( 0.10, 0.05, 0.025 ) ); }
#include <opaque_fragment>`));
    const fuzz = patch('fuzz', new T.MeshStandardMaterial({ map: pic.skin, roughness: 0.8, vertexColors: true, transparent: true, depthWrite: false }), (f) => f
      .replace('#include <common>', '#include <common>\nfloat hs( vec2 p ) { return fract( sin( dot( p, vec2( 12.99, 78.23 ) ) ) * 43758.5 ); } float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hs( i ), hs( i + vec2( 1.0, 0.0 ) ), f.x ), mix( hs( i + vec2( 0.0, 1.0 ) ), hs( i + 1.0 ), f.x ), f.y ); }')
      .replace('#include <lights_physical_pars_fragment>', K.softLight(FEATHER))
      .replace('#include <opaque_fragment>', `{ float nv = saturate( dot( normal, normalize( vViewPosition ) ) ); vec2 p = vMapUv * vec2( 520.0, 640.0 ); float wide = max( fwidth( p.x ), fwidth( p.y ) ), n = mix( vn( p ) * 0.65 + vn( p * 2.3 ) * 0.35, 0.5, smoothstep( 0.5, 1.6, wide ) );
        diffuseColor.a = smoothstep( n * 0.34 + 0.02, n * 0.34 + 0.20, nv ) * smoothstep( 0.62, 0.24, nv ) * 0.60; }
#include <opaque_fragment>`));
    return { body, parts, fuzz };
  }

  /* ---- the pose: a list of numbers. Angles in radians, + = nose down / to its left / rolls to its right ---- */
  let n_ = 0; const F = n_++, U = n_++, L = n_++, PITCH = n_++, YAW = n_++, ROLL = n_++, MID = n_++, CHEST = n_++, N1 = n_++, N2 = n_++, N3 = n_++, HEAD = n_++, HYAW = n_++, HROLL = n_++, LONG = n_++, JAW = n_++, TAILP = n_++, TAILY = n_++, FLAT = n_++;
  const OUT = n_++, SWING = n_++, SWEEP = n_++, BEND = n_++, OUT2 = n_++, SWING2 = n_++, SWEEP2 = n_++, BEND2 = n_++, NP = n_; // left flipper, then the right one: lifted out, swung back, swept forward, bent
  const HIP_F = -0.040, HIP_U = 0.205, SHOULDER = 38 * DEG, BALL = { f: 0.058, u: 0.014, l: 0.074 }, HEEL = { b: 0.076, u: 0.020 };
  /* length of a double step (m) for each speed */
  const STRIDE = [0, 0.17, 0.3, 0.25, 0.6, 0.36, 1.0, 0.45, 1.5, 0.53, 2.0, 0.59, 2.5, 0.66, 6, 0.95];
  const lin = (k, x) => { let i = 2; const n = k.length; while (i < n - 2 && k[i] < x) i += 2; return lerp(k[i - 1], k[i + 1], clamp((x - k[i - 2]) / (k[i] - k[i - 2]))); };

  class Penguin {
    static async load() { if (!(window.DATA && DATA.penguin)) await K.need('js/data/animals/penguin.js'); const a = new Penguin(); a.build(await K.Rig.load(DATA.penguin)); return a; }
    build(rig) {
      this.name = 'penguin'; this.kind = 'land'; this.rig = rig; this.root = rig.root; const m = materials(rig.pic); this.mesh = { body: rig.mesh('body', m.body), parts: rig.mesh('parts', m.parts), fuzz: rig.mesh('fuzz', m.fuzz) }; this.mesh.fuzz.castShadow = false; this.mesh.fuzz.renderOrder = 2;
      this.velocity = new V3(); this.heading = -1; this.view = { laptop: 1, phone: 1 }; this.lane = { z: -0.42, y: 0 }; this.stay = { laptop: 1.30, phone: 0.92 }; this.hitRadius = 0.55; this.onStep = null; this.slip = 0; this.scared = 0;
      this.hold = rig.anchor('head', [0, -0.190, 0.9035]); this.grip = rig.anchor('head', [0, -0.187, 0.9045]).position.clone(); this.snout = rig.anchor('head', [0, -0.150, 0.925]); this.tow = rig.anchor('chest', [0, 0.135, 0.56]); this.gripL = rig.anchor('flip3L', this.tip(rig, 1)); this.gripR = rig.anchor('flip3R', this.tip(rig, -1)); this.middle = rig.anchor('mid', [0, -0.02, 0.46]);
      this.p = new Float32Array(NP); this.A = new Float32Array(NP); this.B = new Float32Array(NP); this.q = new Q(); this.q2 = new Q(); this.v = new V3(); this.e = new T.Euler(); this.up = new V3(0, 1, 0); this.side = new V3(0, 0, 1);
      this.back = {}; rig.h.bones.forEach((b) => { this.back[b.name] = b.parent < 0 ? new Q() : new Q().setFromRotationMatrix(rig.rest[rig.h.bones[b.parent].name]).invert(); });
      const foot = (s) => ({ s, name: s > 0 ? 'left' : 'right', bone: s > 0 ? 'footL' : 'footR', toes: s > 0 ? 'toesL' : 'toesR', down: true, x: 0, z: 0, y: 0, yaw: 0, heel: 0, fx: 0, fz: 0, fyaw: 0, fh: 0, u: 0 }); this.feet = [foot(1), foot(-1)];
      const s = () => ({ x: 0, v: 0 }); this.s_ = { lean: s(), pitch: s(), side: s(), neck: s(), squash: s(), belly: s(), tail: s(), flipL: s(), flipR: s(), hold: s(), head: s(), kick: s() };
      this.chain = ['root', 'hip', 'mid', 'chest', 'neck1', 'neck2', 'neck3', 'head']; this.reset(0, 0, -0.42, -1);
    }

    tip(rig, s) { const m = rig.rest[s > 0 ? 'flip3L' : 'flip3R'].elements; return [m[12] + m[4] * 0.115, m[13] + m[5] * 0.115, m[14] + m[6] * 0.115]; } // near the end of a flipper: where it holds a handlebar

    /* ---- what the story can ask for ---- */
    reset(x, y, z, heading = -1) {
      const p = this.root.position.set(x, y, z); this.dir = heading < 0 ? -1 : 1; this.yaw = this.dir < 0 ? -PI : 0; this.heading = this.dir; this.want = this.want === undefined ? 0.75 : this.want; this.target = null; this.mode = 'feet'; this.s = 0; this.k = 0; this.vx = this.dir * Math.min(this.want, 2.2); this.old = this.vx; this.acc = 0; this.felt = 0; this.velocity.set(this.vx, 0, 0);
      this.t = Math.random() * 50; this.phase = Math.random(); this.act = null; this.actT = 0; this.turn = null; this.carry = 0; this.proud = 0; this.dignity = 0; this.after = 9; this.hop = 0; this.stroke = 0; this.effort = 0; this.free = 0; this.blink = 1 + Math.random() * 2; this.look = 0; this.lookTo = 0; this.lookNext = 1.5; this.spin = 0; this.pace = 0; this.still = true; this.lid = 0; this.tv = 0; this.fresh = true; this.resting = false; this.sit = 0; this.sitT = 0; this.driving = false; this.steer = 0; this.steerS = 0; this.fear = 0; this.show = 0; this.showDir = this.dir; this.flop = 0; this.backT = 0.4; this.peek = 0;
      for (const k in this.s_) { this.s_[k].x = 0; this.s_[k].v = 0; } if (this.want > 2.5) { this.mode = 'slide'; this.k = 1; this.vx = this.old = this.dir * this.want; }
      this.run_ = 0; this.lead = 0; this.breath = 0; this.puff = 0; this.sleepy = 0; this.peekSide = 1; this.nextLook = 2; this.lidAct = 0; if (Math.abs(this.vx) < 0.04) this.phase = 0.06; // standing: both feet on the ground
      for (const f of this.feet) { f.down = true; f.heel = 0; f.u = 0; f.y = 0; f.yaw = this.yaw; this.neutral(f, 0, 0); f.x = this.v.x; f.z = this.v.z; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.fh = 0; }
      const sp = Math.abs(this.vx), c = this.gait(sp), beat = Math.max(c.rate, 0.1); for (const f of this.feet) { const u = wrap(this.phase + (f.s > 0 ? 0 : 0.5)); if (u < c.duty) { f.x += this.vx * (c.duty / 2 - u) / beat; } else { f.down = false; f.x -= this.vx * (c.duty / 2) / beat; f.fx = f.x; } }
      this.update(0); return this;
    }
    go(speed) { this.want = clamp(+speed || 0, 0, 6); this.target = null; return this; }
    chase(target, offset) { if (this.resting || this.driving) return this; if (this.target !== target) { this.target = target; this.fresh = true; } this.offset = offset; if (this.dir < 0 && !this.turn) this.turnRound(this.act === 'startle' ? 0.24 : 0.16); return this; }
    turnRound(wait = 0) { if (this.act === 'gag') this.act = null; this.turn = { t: -wait, from: this.yaw, to: this.dir < 0 ? 0 : -PI, time: this.mode === 'slide' ? 0.80 : 0.66 }; }
    startle() { this.act = 'startle'; this.actT = 0; this.show = 0; this.showDir = this.dir; if (this.turn && this.turn.t < 0) this.turn.t = -0.26; return this; }
    gag() { if (this.act || this.turn || this.resting || this.driving) return this; if (this.mode === 'feet') { this.act = 'gag'; this.actT = 0; this.part = 'trip'; this.flop = 0; } else if (this.mode === 'slide') { this.act = 'spin'; this.actT = 0; } return this; }
    bonk() { this.act = this.act === 'gag' ? 'gag' : 'bonk'; this.actT = 0; this.hit = 0; const s = this.s_; s.head.v += 9; s.squash.v += 1.6; return this; }
    /* Out of breath: waddles to a stop, sits back on heels and tail, nearly falls asleep. Until reset(). */
    rest() { if (!this.resting && !this.driving) { this.resting = true; this.target = null; this.act = this.act === 'gag' ? null : this.act; } return this; }
    /* On a saddle, both flippers on the handlebar. root.position = the seat, moved by the story. steer 1 = to its right, -1 = to its left. Until reset(). */
    drive(steer = 0) { if (!this.driving) { this.driving = true; this.resting = false; this.sit = 0; this.act = null; this.turn = null; this.spin = 0; this.yaw = this.dir < 0 ? -PI : 0; this.target = null; this.mode = 'feet'; this.k = this.kf = 0; this.sitT = 0; this.oldRoot = this.root.position.x; this.nextLook = 2; } this.steer = clamp(+steer || 0, -1, 1); return this; }
    caught() { this.carry = 1; if (this.act === 'bonk') this.act = null; return this; }

    /* ---- where it wants to go ---- */
    gait(sp) { const run = smooth(0.9, 1.9, sp); return { run, rate: sp / Math.max(0.17, lin(STRIDE, sp)), duty: lerp(0.62, 0.40, run) }; }
    think(dt) {
      const p = this.root.position, m = this.mode, grip = 1 - 0.55 * this.slip; let want = this.resting ? 0 : this.want * this.dir, forced = false, dive = false;
      if (this.target) {
        const g = this.target.x; if (this.fresh) { this.fresh = false; this.tv = Math.abs(this.vx) > 0.2 && this.dir > 0 ? this.vx : 1.6; } else { const v = (g - this.oldX) / dt; if (Math.abs(v) < 12) this.tv += (v - this.tv) * ease(9, dt); } this.oldX = g;
        const gap = g + (this.offset ? this.offset.x : -1.3) - 0.22 * this.k - p.x; this.gap = gap; want = this.dir > 0 ? clamp(this.tv + clamp(gap * 1.5, -0.9, 2.6), 0, 6) : -0.2;
      }
      const tn = this.turn; // turning round: brake, small steps on the spot (or a spin on the belly), then off
      if (tn) {
        tn.t += dt; const u = clamp(tn.t / tn.time), was = this.yaw; this.yaw = lerp(tn.from, tn.to, u < 0.5 ? 0.5 * Math.pow(2 * u, 1.7) : 1 - 0.5 * Math.pow(2 - 2 * u, 1.9)); this.spin = dt > 0 ? (this.yaw - was) / dt : 0; const to = tn.to > -1 ? 1 : -1; forced = true;
        want = u < 0.52 ? (tn.t < 0 && this.act === 'startle' ? this.vx * 0.8 : 0) : to * Math.max(1.4, this.target ? Math.abs(want) : this.want); if (u > 0.52 && this.dir !== to) { this.dir = to; } if (u >= 1) { this.turn = null; this.yaw = tn.to; if (Math.abs(this.yaw) < 1e-6) this.yaw = 0; }
        if (this.target && this.dir > 0) want = Math.max(want, Math.min(6, this.tv + 1));
      } else this.spin *= Math.exp(-14 * dt);
      let acc = (m === 'slide' ? 5.2 : m === 'dive' ? 3.4 : 4.6) * grip, dec = (m === 'slide' ? (tn ? 6.5 : 3.6) : tn ? 6.8 : 4.2) * grip;
      if (this.act === 'gag') { const g = this.gagSpeed(dt); if (g !== null) { want = g * this.dir; acc = 7; dec = this.part === 'lie' ? 2.7 : 5; forced = true; } }
      if (this.act === 'startle' && !tn) want *= this.actT < 0.45 ? 0.6 : 1;
      if (this.dignity > 0) want *= 0.86;
      const a = clamp((want - this.vx) * 7, this.vx > 0.05 ? -dec : -acc, this.vx < -0.05 ? dec : acc), a2 = this.acc + (a - this.acc) * ease(tn || m !== 'slide' ? 22 : 13, dt); this.acc = a2; this.vx += a2 * dt; p.x += this.vx * dt;
      if (dt > 0) { this.felt += ((this.vx - this.old) / dt * this.dir - this.felt) * ease(12, dt); this.old = this.vx; } this.wanted = want;
      // belly or feet?
      const sp = Math.abs(this.vx), w = Math.abs(want); this.s += dt; this.after += dt;
      if (m === 'feet' && !tn && this.act !== 'gag' && this.act !== 'startle' && this.after > 0.45 && w > 2.6 && sp > 1.55 && this.vx * this.dir > 0) dive = true;
      if (dive) this.dive(0.50); if (m === 'slide' && !tn && this.act !== 'gag' && this.s > 0.75 && w < 2.25 && sp < 2.6) this.rise(0.80);
      if (m === 'dive' && this.s >= this.time) { this.mode = 'slide'; this.s = 0; this.k = 1; } if (m === 'rise' && this.s >= this.time) { this.mode = 'feet'; this.s = 0; this.k = 0; this.after = 0; }
      return forced;
    }
    dive(time) { this.mode = 'dive'; this.s = 0; this.time = time; this.landed = false; this.stroke = 0.45; }
    rise(time) { this.mode = 'rise'; this.s = 0; this.time = time; this.beak = smooth(1.3, 0.4, Math.abs(this.vx)); this.stood = false; }
    /* The trip: toe behind a plank, flat on the belly, up again, shake, did anybody see that? */
    gagSpeed(dt) {
      this.actT += dt; const t = this.actT, part = this.part, next = (n) => { this.part = n; this.actT = 0; };
      if (part === 'trip') { const f = this.feet[0].down ? this.feet[1] : this.feet[0]; if ((!f.down && f.u > 0.35) || t > 0.5) { this.dive(0.40); this.tripped = 1; this.boost = Math.max(1.15, Math.abs(this.vx) * 1.05); next('fall'); } return null; }
      if (part === 'fall') { if (this.mode === 'slide') next('lie'); return this.boost; }
      if (part === 'lie') { if (Math.abs(this.vx) < 0.12 && t > 0.30) { this.rise(0.66); next('up'); } return 0; }
      if (part === 'up') { if (this.mode === 'feet') next('shake'); return 0; }
      if (part === 'shake') { if (t > 0.52) next('look'); return 0; }
      if (part === 'look') { if (t > 0.90) { this.act = null; this.dignity = 2.2; } return 0; }
      return null;
    }

    /* ---- feet ---- */
    /* where a foot would stand under the body, dx = ahead in the direction of travel */
    neutral(f, dx, ahead) { const y = this.yaw + this.spin * ahead, w = lerp(BALL.l, 0.052, this.run_ || 0) * f.s, a = BALL.f + (this.lead || 0), r = this.root.position; return this.v.set(r.x + this.vx * ahead + cos(y) * a - sin(y) * w + dx, 0, r.z - sin(y) * a - cos(y) * w); }
    step(dt, sp) {
      const turnNeed = Math.abs(this.spin), c = this.gait(sp), idle = smooth(0.22, 0.05, sp); let rate = Math.max(c.rate, 3.4 * smooth(0.6, 3.0, turnNeed), this.act === 'gag' && this.part === 'up' ? 0 : 0), duty = lerp(c.duty, 0.74, idle * (turnNeed > 0.6 ? 0.2 : 1)); this.run_ = c.run; this.lead = clamp(this.felt * -0.012, -0.05, 0.07);
      if (this.slip > 0) rate *= 1 + 0.45 * this.slip * smooth(0.2, 2.5, Math.abs(this.felt) + 0.8 * sp); rate *= 1 + 0.32 * this.fear;
      if (rate < 1.5) { let off = 0; for (const f of this.feet) { const n = this.neutral(f, 0, 0); off = Math.max(off, Math.hypot(n.x - f.x, n.z - f.z), 0.08 * Math.abs(this.yaw - f.yaw)); } const both = wrap(this.phase) < duty && wrap(this.phase + 0.5) < duty; if (sp < 0.04 && turnNeed < 0.3 && both && off < 0.045) { rate = 0; } else rate = Math.max(rate, 1.5); }
      this.rate = rate; this.duty = duty; this.phase = wrap(this.phase + rate * dt); const halfStance = rate > 0 ? duty / rate / 2 : 0; this.moving = rate > 0 ? 1 : 0;
      for (const f of this.feet) {
        const u = wrap(this.phase + (f.s > 0 ? 0 : 0.5));
        if (u < duty) {
          if (!f.down) { f.down = true; f.x = f.gx === undefined ? f.x : f.gx; f.z = f.gz === undefined ? f.z : f.gz; f.yaw = f.gyaw === undefined ? f.yaw : f.gyaw; f.y = 0; if (this.onStep && this.k < 0.5) this.onStep(f.x, this.root.position.y, f.z, clamp(0.25 + 0.3 * sp), f.name); }
          f.u = 0; const e = u / duty, max = lerp(26, 46, c.run) * DEG * smooth(0.1, 0.5, sp); f.heel = max * smooth(0.55, 1.0, e); f.y = 0;
          if (this.slip > 0) { const sl = this.slip * dt; f.x -= this.dir * sl * (clamp(this.felt, -2, 4) * 0.16 + 0.05 * sin(this.t * 9 + f.s)); f.z += sl * f.s * -0.10 * smooth(0.2, 1.5, sp); }
        } else {
          if (f.down) { f.down = false; f.fx = f.x; f.fz = f.z; f.fyaw = f.yaw; f.fh = f.heel; }
          const e = (f.u = (u - duty) / (1 - duty)), left = (1 - e) * (1 - duty) / Math.max(rate, 0.01), g = this.neutral(f, this.vx * halfStance, left), k = smooth(0, 1, e) * 0.75 + e * 0.25; f.gx = g.x; f.gz = g.z; f.gyaw = this.yaw + this.spin * left;
          f.x = lerp(f.fx, f.gx, k); f.z = lerp(f.fz, f.gz, k); f.yaw = lerp(f.fyaw, f.gyaw, k); const high = lerp(0.030, 0.075, c.run) + 0.018 * this.proud + (this.dignity > 0 ? 0.022 : 0); f.y = high * sin(PI * Math.pow(e, 0.72)) * (sp + turnNeed > 0.1 ? 1 : 0.6); f.heel = lerp(f.fh, -9 * DEG * smooth(1, 0.86, e), smooth(0.1, 0.80, e)) + 24 * DEG * sin(PI * e) * c.run * (1 - e);
        }
      }
    }

    /* ---- standing, waddling, running ---- */
    poseFeet(P, sp) {
      const t = this.t, move = smooth(0.02, 0.28, Math.max(sp, 0.35 * smooth(0.5, 2.5, Math.abs(this.spin)) * (this.rate ? 1 : 0))), r = this.run_, ph = this.phase - this.duty / 2, sway = cos(TAU * ph), br = sin(t * 1.9), breath = br * (1 - move), pr = this.proud, dg = smooth(0, 0.5, this.dignity) * smooth(2.2, 1.9, this.dignity) * (1 - r), bounce = cos(2 * TAU * ph), quick = smooth(1.0, 3.5, Math.abs(this.spin)) * (1 - r);
      const roll = lerp(14.5, 9, r) * DEG * move * (1 + 0.15 * pr + 0.25 * dg) * (1 - 0.35 * quick), turn = lerp(9.5, 7, r) * DEG * move * (1 - 0.5 * quick); P.fill(0);
      P[F] = HIP_F - 0.030 * r - 0.004 * move; P[U] = HIP_U - 0.024 * (1 - move) + 0.004 * move + 0.036 * r + move * lerp(0.010, -0.019, r) * bounce + 0.0015 * breath; P[L] = lerp(0.036, 0.019, r) * move * cos(TAU * (ph - 0.02));
      P[ROLL] = -roll * cos(TAU * (ph - 0.015)); P[YAW] = -turn * cos(TAU * this.phase); P[PITCH] = (-1.5 + 4 * move + 19 * r - 5 * pr * (1 - r) - 3.5 * dg + 1.6 * r * bounce) * DEG;
      P[MID] = (-1 * move - 2 * r) * DEG; P[CHEST] = (-2 * r - 3.5 * pr - 4 * dg + 0.7 * breath) * DEG; const level = P[PITCH] + P[MID] + P[CHEST];
      P[N1] = (6 * r - 2) * DEG - 0.10 * level; P[N2] = -0.30 * level - 2 * r * DEG; P[N3] = -0.32 * level - 3 * r * DEG; P[HEAD] = -0.28 * level + (2 - 7 * pr - 9 * dg + 2.0 * move * sin(2 * TAU * ph + 0.6)) * DEG; P[LONG] = 0.012 * move + 0.050 * r + 0.022 * pr * (1 - 0.5 * r) + 0.030 * dg + 0.0025 * breath;
      P[HYAW] = -P[YAW] * 1.05; P[HROLL] = -P[ROLL] * 0.92; const show = this.camSide() * lerp(11, 6, r) * DEG * move * cos(this.yaw) ** 2; P[YAW] += show; P[HYAW] -= show * 0.6; // turned to the viewer a little, so the waddle can be seen
      const wob = 0.6 * sin(TAU * ph * 2 + 0.9), flap = lerp(3, 15, r) * move; for (let i = 0; i < 2; i++) { const s = i ? -1 : 1, o = OUT + i * 4, up = Math.max(0, -s * sway); P[o] = (13 + 1.0 * breath + move * (15 + 13 * up) + r * 17 + 5 * pr + 6 * dg + flap * 0.8 * sin(2 * TAU * ph + 1.2 + (i ? 0.5 : 0)) + 22 * quick) * DEG; P[o + 1] = (5 + 5 * move + 33 * r + 13 * pr * (1 - r) + 12 * dg + flap * cos(2 * TAU * ph + (i ? 0.4 : 0)) + move * 5 * s * sway) * DEG; P[o + 2] = (-4 * r) * DEG; P[o + 3] = (4 + 5 * move + 6 * r * wob) * DEG; }
      P[TAILP] = lerp(6, 13, move) * DEG - P[PITCH] * 0.3 * r; P[TAILY] = -9 * DEG * move * sway; P[FLAT] = 0;
    }
    /* ---- on the belly: flat, head up, feet trailing, rowing with flippers and feet ---- */
    poseSlide(P, sp) {
      const t = this.t, st = wrap(this.stroke), ef = this.effort, hum = smooth(0.4, 4, sp), rough = hum * (0.0022 * sin(this.root.position.x * 41) + 0.0016 * sin(this.root.position.x * 67 + 1)), pull = sin(TAU * st), pr = this.carry; P.fill(0);
      P[F] = -0.275; P[U] = 0.216 + rough + 0.004 * ef * pull; P[PITCH] = (92 - 2.2 * ef * pull) * DEG + rough * 2.2; P[MID] = (-1 - 2 * ef * pull) * DEG; P[CHEST] = (-5 - 3 * ef * pull - 3 * pr) * DEG; P[ROLL] = (2.4 * calm(t * 2.6, 3) + 2.0 * ef * sin(PI * this.stroke)) * DEG; P[YAW] = (2.5 * calm(t * 1.9, 5)) * DEG; P[L] = 0.010 * calm(t * 1.7, 8);
      P[N1] = -20 * DEG; P[N2] = -23 * DEG; P[N3] = -20 * DEG; P[HEAD] = (-16 - 6 * pr + 2.5 * ef * pull) * DEG - rough * 3; P[LONG] = 0.030 + 0.012 * hum + 0.006 * ef * pull + 0.02 * pr; P[HYAW] = -P[YAW]; P[HROLL] = -P[ROLL] * 0.8; P[FLAT] = 1; P[TAILP] = -26 * DEG; P[TAILY] = 5 * DEG * calm(t * 5, 2);
      const back = smooth(0.0, 0.42, st) * smooth(1.0, 0.52, st), press = sin(PI * clamp((st - 0.36) / 0.42)); // reach forward, then press down and push back
      for (let i = 0; i < 2; i++) { const o = OUT + i * 4, w = 3 * calm(t * 4.3, 11 + i * 4) * hum; P[o] = (20 + w + ef * 58 * back + 34 * this.wide) * DEG; P[o + 1] = (3 + 8 * ef * back) * DEG; P[o + 2] = (-7 * back * ef + 27 * press * ef - 6 * this.wide) * DEG; P[o + 3] = (5 + 10 * press * ef - 7 * back * ef) * DEG; }
    }

    update(dt, wind) {
      dt = clamp(dt || 0, 0, 0.1); if (dt > 0.034) { const n = Math.ceil(dt / 0.034); for (let i = 1; i < n; i++) this.tick(dt / n); this.tick(dt / n); } else this.tick(dt); this.apply(dt);
    }
    tick(dt) {
      this.t += dt; const sx = this.s_; if (this.driving) this.ride(dt); else if (dt > 0) this.think(dt); const sp = Math.abs(this.vx), m = this.mode, u = m === 'dive' || m === 'rise' ? clamp(this.s / this.time) : 0;
      this.velocity.set(this.vx, 0, 0); this.heading = cos(this.yaw); this.proud += (this.carry - this.proud) * ease(5, dt); this.dignity = this.dignity > 0 && m === 'feet' ? Math.max(0, this.dignity - dt) : 0;
      // how much it works while sliding
      const push = clamp((Math.abs(this.wanted || 0) - sp) * 1.3 + 0.34 + 0.07 * sp + (this.turn ? 0.5 : 0)) * (this.act === 'gag' ? 0 : 1) + 0.7 * this.fear; this.effort += ((m === 'slide' ? push : m === 'dive' ? 0.2 : 0) - this.effort) * ease(6, dt); this.stroke += dt * lerp(1.05, 2.3, this.effort) * (1 + 0.35 * this.fear) * (m === 'slide' ? 1 : 0.6); this.wide = (this.wide || 0) + ((this.turn && m === 'slide' ? 1 : this.act === 'gag' && this.part === 'lie' ? 0.75 : 0) - (this.wide || 0)) * ease(9, dt);
      if (m === 'slide') { const st = wrap(this.stroke); if (st > 0.5 && this.lastSt <= 0.5 && this.onStep && this.effort > 0.3) this.onStep(this.root.position.x, this.root.position.y, this.root.position.z, 0.3 * this.effort, 'flipper'); this.lastSt = st; }
      if (!this.driving) this.step(dt, sp); this.fear += (clamp(+this.scared || 0) - this.fear) * ease(7, dt); this.sit += ((this.resting && m === 'feet' && sp < 0.06 ? 1 : 0) - this.sit) * ease(3.2, dt); if (this.sit > 0.02 || this.driving) this.sitT += dt;
      const A = this.A, B = this.B, P = this.p; this.poseFeet(A, sp); let k = m === 'slide' ? 1 : 0, kf = k; // k: body lies, kf: feet trail behind
      if (k || u) this.poseSlide(B, sp);
      if (m === 'dive') { k = this.tripped ? smooth(0.0, 0.70, u) * 0.6 + 0.4 * Math.pow(clamp(u / 0.70), 2) : smooth(0.12, 0.74, u) * 0.55 + 0.45 * Math.pow(clamp((u - 0.10) / 0.62), 2); kf = smooth(0.30, 0.68, u); } else if (m === 'rise') { k = 1 - smooth(0.16, 0.80, u); kf = 1 - smooth(0.24, 0.60, u); } this.k = k; this.kf = kf;
      if (k > 0 && k < 1 || u) for (let i = 0; i < NP; i++) P[i] = A[i] + (B[i] - A[i]) * k; else P.set(k ? B : A);
      if (m === 'dive') { // throws itself forward
        const crouch = sin(PI * clamp(u / 0.26)) * (this.tripped ? 0 : 1), fly = sin(PI * smooth(0.10, 0.74, u)); P[U] += -0.022 * crouch + (this.tripped ? 0.030 : 0.060) * fly; P[PITCH] -= 5 * DEG * crouch; P[N1] += 14 * DEG * fly * (this.tripped ? -0.8 : 1); P[LONG] += 0.03 * fly;
        const fl = this.tripped ? fly : 0; for (const o of [OUT, OUT2]) { P[o] += (26 * crouch + 34 * fly + 48 * fl) * DEG; P[o + 1] += (26 * crouch - 18 * fly - 40 * fl) * DEG; P[o + 2] += 20 * fly * DEG; } P[JAW] += 0.34 * fl + 0.10 * fly * (1 - this.carry);
        if (!this.landed && u > 0.73) { this.landed = true; this.hop = 0.0001; sx.squash.v += 2.3; sx.head.v += 4.5; sx.belly.v += 1.5; sx.flipL.v -= 7; sx.flipR.v -= 7; if (this.onStep) this.onStep(this.root.position.x + 0.05, this.root.position.y, this.root.position.z, 1, 'belly'); }
      } else this.tripped = m === 'slide' ? this.tripped : 0;
      if (m === 'rise') { // up again: chest lifts, flippers (and the beak, when it is slow) push against the floor
        const a = sin(PI * smooth(0.0, 0.58, u)), b = this.beak * sin(PI * smooth(0.04, 0.52, u)); P[CHEST] -= 9 * DEG * a * (1 - b); for (const o of [OUT, OUT2]) { P[o] += 42 * DEG * a; P[o + 2] += 34 * DEG * a; P[o + 1] -= 12 * DEG * a; } P[N1] += 16 * DEG * b; P[N2] += 22 * DEG * b; P[N3] += 22 * DEG * b; P[HEAD] += 20 * DEG * b; P[LONG] += 0.035 * b; P[U] += 0.022 * sin(PI * smooth(0.25, 0.8, u));
        if (!this.stood && u > 0.72) { this.stood = true; sx.lean.v -= 1.5; sx.squash.v += 0.8; sx.flipL.v += 5; sx.flipR.v += 5; }
      }
      if (this.hop > 0) { this.hop += dt; const h = this.hop, s = Math.min(1, 0.55 + 0.12 * sp); P[U] += (h < 0.15 ? 0.024 * sin(PI * h / 0.15) : h < 0.25 ? 0.007 * sin(PI * (h - 0.15) / 0.10) : 0) * s; P[PITCH] -= (h < 0.15 ? 4 * sin(PI * h / 0.15) : 0) * DEG * s; if (h > 0.3) this.hop = 0; }
      if (this.fear > 0.01) this.flee(P, dt, sp); if (this.sit > 0.01) this.poseRest(P, dt); if (this.driving) this.poseDrive(P, dt);
      this.acts(P, dt); if (dt > 0) this.loose(P, dt, sp); this.eyes(dt);
    }

    /* Something is behind it: flippers up and flapping, beak open, short looks back */
    flee(P, dt, sp) {
      const e = this.fear, t = this.t, on = 1 - this.k; this.backT -= dt; if (this.backT < -0.42) this.backT = 0.55 + 0.6 * Math.random(); const look = smooth(0, -0.09, this.backT) * smooth(-0.42, -0.30, this.backT) * e * (this.turn ? 0 : 1);
      P[HYAW] = lerp(P[HYAW], this.camSide() * lerp(78, 118, on) * DEG, look); P[YAW] += this.camSide() * 10 * DEG * look; P[HEAD] -= 6 * DEG * look; P[LONG] += (0.035 + 0.02 * look) * e; P[JAW] += (0.26 + 0.10 * sin(t * 13)) * e * (1 - 0.92 * this.carry); P[PITCH] += 3 * DEG * e * on * smooth(0.5, 1.5, sp); P[ROLL] += 3 * DEG * sin(t * 17) * e * on;
      for (let i = 0; i < 2; i++) { const o = OUT + i * 4, f = sin(t * 24 + i * 0.7); P[o] = lerp(P[o], (on * 92 + (1 - on) * 62 + (on * 21 + (1 - on) * 24) * f) * DEG, e * 0.92); P[o + 1] = lerp(P[o + 1], 10 * DEG * on, e * 0.8); P[o + 3] += 7 * DEG * f * e; }
    }
    /* Sits on heels and tail. First panting, then calmer, then the head sinks ... and jerks up again */
    poseRest(P, dt) {
      const e = smooth(0, 1, this.sit), t = this.sitT, tired = Math.exp(-t / 5.5), rate = 1.7 + 4.6 * tired; this.puff = (this.puff || 0) + dt * rate; const b = sin(this.puff), deep = 0.35 + 0.95 * tired; this.breath = b * deep * e;
      P[U] -= (0.007 - 0.004 * b * deep) * e; P[F] -= 0.034 * e; P[PITCH] -= (15 - 1.6 * b * deep) * DEG * e; P[MID] += 5 * DEG * e; P[CHEST] += (6 - 2.4 * b * deep) * DEG * e; P[N1] += (5 + 1.5 * b * deep) * DEG * e; P[ROLL] += 1.6 * DEG * calm(this.t * 0.9, 4) * e; P[LONG] += (-0.018 + 0.006 * b * deep) * e; P[JAW] += (0.05 + 0.24 * tired * (0.75 + 0.25 * b)) * e * (1 - 0.9 * this.carry);
      for (const o of [OUT, OUT2]) { P[o] = lerp(P[o], (25 + 3.2 * b * deep) * DEG, e); P[o + 1] = lerp(P[o + 1], 7 * DEG, e); P[o + 3] = lerp(P[o + 3], 9 * DEG, e); } P[TAILP] = lerp(P[TAILP], 47 * DEG, e);
      const T0 = 4.6, L0 = 4.4, u = t - T0; let doze = 0; this.sleepy = 0; if (u > 0) { const n = Math.floor(u / L0), c = u - n * L0; doze = smooth(0.1, 2.5, c) * (c > 2.75 ? smooth(2.86, 2.75, c) : 1); this.sleepy = c < 2.78 ? smooth(0.05, 0.9, c) * lerp(0.55, 1, smooth(0.9, 1.7, c)) : 0; if (c > 2.75 && c - dt <= 2.75) { this.s_.head.v -= 5.5; this.s_.flipL.v += 3; this.s_.flipR.v += 3; this.s_.squash.v -= 0.5; } P[HYAW] += 26 * DEG * smooth(3.0, 3.25, c) * smooth(4.1, 3.7, c) * (n % 2 ? 1 : -1) * e; }
      P[N2] += 12 * DEG * doze * e; P[N3] += 15 * DEG * doze * e; P[HEAD] += 19 * DEG * doze * e; P[PITCH] += 3 * DEG * doze * e; P[HROLL] += 7 * DEG * doze * e;
    }
    /* Tricycle driver */
    ride(dt) { const x = this.root.position.x; if (dt > 0) { const v = clamp((x - this.oldRoot) / dt, -12, 12); this.felt += (clamp((v - this.old) / dt * this.dir, -12, 12) - this.felt) * ease(6, dt); this.old = this.vx = v; this.oldRoot = x; } this.steerS += (this.steer - this.steerS) * ease(9, dt); this.run_ = 0; }
    poseDrive(P, dt) {
      const t = this.t, s = this.steerS, hum = clamp(Math.abs(this.vx) * 0.4, 0.35, 1), shake = 0.0011 * hum * (sin(t * 83) + 0.7 * sin(t * 61 + 1)), bump = 0.004 * calm(t * 7, 3) * hum; P.fill(0);
      P[F] = -0.035; P[U] = 0.146 + shake + bump; P[PITCH] = 9 * DEG + shake * 3; P[MID] = 2 * DEG; P[CHEST] = 3 * DEG; P[ROLL] = (8 * s + 1.2 * calm(t * 3.1, 7) * hum) * DEG; P[YAW] = -5 * DEG * s; P[N1] = -3 * DEG; P[N2] = -4 * DEG; P[N3] = -4 * DEG; P[HEAD] = -2 * DEG - bump * 4; P[LONG] = 0.022; P[HROLL] = -P[ROLL] * 0.75; P[TAILP] = 46 * DEG; P[TAILY] = 6 * DEG * calm(t * 4, 1);
      this.nextLook -= dt; if (this.nextLook < -0.55) { this.nextLook = 2.6 + 2.6 * Math.random(); this.peekSide = Math.random() < 0.65 ? 1 : -1; } this.peek = smooth(0, -0.10, this.nextLook) * smooth(-0.55, -0.42, this.nextLook); P[HYAW] = -16 * DEG * s - P[YAW] + 58 * DEG * this.peek * this.camSide() * (this.peekSide || 1);
      for (let i = 0; i < 2; i++) { const o = OUT + i * 4, q = i ? -1 : 1; P[o] = 13 * DEG; P[o + 1] = (-103 + 11 * s * q) * DEG - shake * 4; P[o + 2] = (-2 + 5 * s * q) * DEG; P[o + 3] = -3 * DEG; }
      this.sleepy = 0.30 * (1 - this.peek);
    }

    /* ---- its little scenes ---- */
    acts(P, dt) {
      this.high = 0; const on = 1 - this.k; if (this.act && this.act !== 'gag') this.actT += dt; const t = this.actT, a = this.act; let lid = 0;
      if (a === 'startle') { // hop, flippers straight out, neck shoots up
        const e = smooth(0.0, 0.085, t) * smooth(0.62, 0.40, t), h = clamp((t - 0.035) / 0.27), n = smooth(0.02, 0.10, t) * smooth(0.80, 0.46, t); this.high = 0.085 * 4 * h * (1 - h) * on; this.show += ((this.turn && this.turn.t > -0.12 ? 0 : e) - this.show) * ease(17, dt); P[YAW] += this.show * (this.showDir < 0 ? 1 : -1) * 24 * DEG; P[U] += this.high + 0.05 * e * (1 - on) - 0.012 * on * sin(PI * clamp(t / 0.04)); P[PITCH] -= (7 * on + 12 * (1 - on)) * DEG * e; P[LONG] += 0.105 * n;
        const nk = P[N1] + P[N2] + P[N3]; P[N1] = lerp(P[N1], nk * 0.2, n * on); P[HEAD] -= 6 * DEG * n; P[JAW] += 0.62 * smooth(0.03, 0.09, t) * smooth(0.66, 0.42, t) * (1 - 0.9 * this.carry); P[HYAW] += 22 * DEG * sin(TAU * smooth(0.1, 0.62, t)) * this.camSide() * -1;
        for (const o of [OUT, OUT2]) { P[o] = lerp(P[o], 101 * DEG, e) + 7 * DEG * sin(t * 62) * e; P[o + 1] *= 1 - e; P[o + 3] = lerp(P[o + 3], -4 * DEG, e); } if (t > 0.31 && t - dt <= 0.31 && on > 0.5) { this.s_.squash.v += 1.7; this.s_.belly.v += 1.2; if (this.onStep) this.onStep(this.root.position.x, this.root.position.y, this.root.position.z, 0.7, 'both'); } if (t > 0.82) this.act = null;
      } else if (a === 'bonk') { // the slipper lands on its head: sways, blinks, looks up
        const w = Math.exp(-2.6 * t) * smooth(0, 0.08, t), up = smooth(0.34, 0.55, t) * smooth(1.35, 1.0, t); P[ROLL] += 11 * DEG * sin(TAU * 1.7 * t) * w * on; P[HROLL] += 13 * DEG * sin(TAU * 1.7 * t - 0.9) * w; P[LONG] -= 0.030 * smooth(0, 0.04, t) * smooth(0.40, 0.12, t); P[HEAD] -= 24 * DEG * up; P[N3] -= 10 * DEG * up; P[HYAW] += 12 * DEG * sin(TAU * 1.2 * t) * w; P[OUT] += 26 * DEG * w * (1 + sin(t * 11)); P[OUT2] += 26 * DEG * w * (1 - sin(t * 11)); P[JAW] += 0.22 * smooth(0.02, 0.06, t) * smooth(0.5, 0.2, t);
        lid = Math.max(smooth(0, 0.03, t) * smooth(0.27, 0.20, t), smooth(0.40, 0.44, t) * smooth(0.54, 0.49, t), smooth(0.62, 0.66, t) * smooth(0.76, 0.71, t)); if (t > 1.4) this.act = null;
      } else if (a === 'spin') { const u = clamp(t / 0.95), e = u * u * (3 - 2 * u); P[YAW] += TAU * e * (this.dir > 0 ? 1 : -1); this.wide = Math.max(this.wide, sin(PI * u)); P[JAW] += 0.3 * sin(PI * u); if (u >= 1) this.act = null; } else if (a === 'gag') {
        const p = this.part; if (p === 'trip') { P[PITCH] += 6 * DEG * smooth(0.1, 0.4, t); } else if (p === 'lie' || p === 'up') { const f = (this.flop += ((p === 'lie' && t < 0.7 ? 1 : 0) - this.flop) * ease(p === 'lie' ? 15 : 9, dt)); P[PITCH] += 2 * DEG * f; P[CHEST] += 9 * DEG * f; P[N1] += 13 * DEG * f; P[N2] += 14 * DEG * f; P[N3] += 10 * DEG * f; P[HEAD] += 6 * DEG * f; lid = p === 'lie' ? smooth(0.02, 0.06, t) * smooth(0.5, 0.42, t) : 0; } else if (p === 'shake') { // from head to tail
          const w = (d) => sin(TAU * 7.2 * (t - d)) * smooth(d, d + 0.06, t) * smooth(d + 0.44, d + 0.24, t); P[HROLL] += 24 * DEG * w(0); P[HYAW] += 15 * DEG * w(0.01); P[ROLL] += 5.5 * DEG * w(0.05); P[YAW] += 5 * DEG * w(0.07); P[TAILY] += 38 * DEG * w(0.10); P[LONG] += 0.02 * sin(PI * clamp(t / 0.5)); { const fe = smooth(0, 0.09, t) * smooth(0.52, 0.36, t) * DEG; P[OUT] += (22 + 15 * w(0.05)) * fe; P[OUT2] += (22 - 15 * w(0.05)) * fe; } lid = smooth(0, 0.04, t) * smooth(0.46, 0.38, t);
        } else if (p === 'look') { const y = curve([0, 0, 0.13, 1, 0.36, 1, 0.54, -1, 0.76, -1, 0.90, 0], t), le = smooth(0, 0.12, t) * smooth(0.90, 0.78, t); P[HYAW] += 62 * DEG * y * this.camSide(); P[LONG] += 0.045 * le; P[HEAD] -= 5 * DEG * le; lid = smooth(0.40, 0.44, t) * smooth(0.52, 0.48, t); }
      }
      this.lidAct = lid;
    }
    camSide() { return -this.dir; } // which way it must turn its head to see the viewer (+1 = to its left)
    eyes(dt) {
      this.blink -= dt; if (this.blink < -0.16) this.blink = 1.4 + 3.6 * Math.random() * Math.random() + 0.4; const b = this.blink < 0 ? sin(PI * clamp(-this.blink / 0.16)) : 0, to = Math.max(b, this.lidAct || 0, this.sit > 0.1 || this.driving ? this.sleepy || 0 : 0); this.lid += (to - this.lid) * ease(60, dt);
      // now and then a short look at the viewer
      this.lookNext -= dt; if (this.lookNext < 0) { this.lookTo = this.lookTo ? 0 : this.driving || this.sit > 0.1 || this.fear > 0.2 || this.act || this.turn || this.k > 0.2 ? 0 : (Math.random() < 0.7 ? 1 : -0.45) * (0.5 + 0.35 * Math.random()); this.lookNext = this.lookTo ? 0.5 + 0.7 * Math.random() : 1.2 + 2.4 * Math.random(); } if (this.act || this.turn) this.lookTo = 0; this.look += (this.lookTo - this.look) * ease(9, dt);
    }
    /* Everything soft and loose: belly, tail, tips of the flippers, the neck, the slipper */
    loose(P, dt, sp) {
      const s = this.s_, f = this.felt, on = 1 - this.k, st = this.turn ? 1 : 0; spring(s.lean, clamp(f * 0.030, -0.24, 0.20) * on, 13, 0.62, dt); P[PITCH] += s.lean.x; P[N1] -= s.lean.x * 0.3; P[N2] -= s.lean.x * 0.35; P[N3] -= s.lean.x * 0.25; for (const o of [OUT, OUT2]) P[o] += clamp(Math.max(0, -f) * 5, 0, 32) * DEG * on;
      spring(s.squash, 0, 24, 0.42, dt); spring(s.belly, clamp((P[U] - (this.lastU || P[U])) / dt * -0.10, -0.12, 0.12), 26, 0.35, dt); this.lastU = P[U]; spring(s.head, 0, 21, 0.42, dt); P[HEAD] += clamp(s.head.x, -0.5, 0.5) * 0.7; P[N3] += clamp(s.head.x, -0.5, 0.5) * 0.4;
      spring(s.side, clamp(this.spin * 0.045, -0.3, 0.3), 14, 0.6, dt); P[HYAW] += clamp(this.spin * 0.085, -0.62, 0.62) + this.look * 0.75 * this.camSide() * lerp(1, 0.45, this.run_) * on; P[ROLL] += s.side.x * 0.35; spring(s.tail, P[TAILY], 22, 0.4, dt); P[TAILY] = s.tail.x;
      const lo = P[OUT], ro = P[OUT2]; spring(s.flipL, clamp((lo - (this.lastL === undefined ? lo : this.lastL)) / dt * -0.035, -0.5, 0.5), 30, 0.45, dt); spring(s.flipR, clamp((ro - (this.lastR === undefined ? ro : this.lastR)) / dt * -0.035, -0.5, 0.5), 30, 0.45, dt); this.lastL = lo; this.lastR = ro;
      if (this.slip > 0 && on > 0.3) { const w = this.slip * smooth(0.1, 1.2, sp + Math.abs(f) * 0.4) * on; P[ROLL] += 5 * DEG * calm(this.t * 6.1, 2) * w; P[PITCH] += 6 * DEG * calm(this.t * 4.7, 6) * w; P[OUT] += (18 + 26 * calm(this.t * 7.3, 1)) * DEG * w; P[OUT2] += (18 + 26 * calm(this.t * 6.7, 9)) * DEG * w; P[SWEEP] += 18 * DEG * calm(this.t * 5.9, 4) * w; }
      P[JAW] += 0.055 * this.proud + (this.run_ > 0.5 && !this.carry ? 0.05 + 0.05 * sin(this.t * 7) : 0) * on; spring(s.hold, clamp(-f * 0.055, -0.5, 0.5) + 0.05 * sin(TAU * this.phase * 2) * on, 11, 0.3, dt);
    }

    /* ---- numbers -> bones ---- */
    shift(name, f, u, l) { this.rig.bone[name].position.add(this.v.set(l, -f, u).applyQuaternion(this.back[name])); }
    apply(dt) {
      const R = this.rig, P = this.p, b = R.bone, s = this.s_, root = this.root, y = this.yaw, cy = cos(y), sy = sin(y), k = this.k, kf = this.kf; root.rotation.y = y; R.pose();
      this.shift('hip', P[F] - HIP_F, P[U] - HIP_U, P[L]); R.turn('hip', P[PITCH], P[YAW], P[ROLL]); R.turn('mid', P[MID]); R.turn('chest', P[CHEST]);
      const hy = P[HYAW], hr = P[HROLL]; R.turn('neck1', P[N1], hy * lerp(0.12, 0, k), hr * 0.15); R.turn('neck2', P[N2], hy * lerp(0.22, 0.03, k), hr * 0.25); R.turn('neck3', P[N3], hy * lerp(0.26, 0.27, k), hr * 0.25); R.turn('head', P[HEAD], hy * lerp(0.40, 0.70, k), hr * 0.35); const lg = P[LONG]; this.shift('neck2', 0, lg * 0.36, 0); this.shift('neck3', 0, lg * 0.36, 0); this.shift('head', 0, lg * 0.28, 0);
      const thin = 1 - clamp(lg, -0.03, 0.14) * 1.9, sq = clamp(s.squash.x, -0.12, 0.12), be = clamp(s.belly.x, -0.05, 0.05), fl = P[FLAT], sp = this.sit > 0.01 ? smooth(0, 1, this.sit) : this.driving ? 0.7 : 0, br = 0.006 * sin(this.t * (1.9 + 1.4 * this.run_)) * (1 - sp) + 0.028 * (this.sit > 0.01 ? this.breath || 0 : 0); b.sN1.scale.set(lerp(1, thin, 0.5), 1, lerp(1, thin, 0.5)); b.sN2.scale.set(thin, 1, thin); b.sN3.scale.set(lerp(1, thin, 0.8), 1, lerp(1, thin, 0.8));
      const on = 1 - fl, w = 1 + 0.085 * fl + sq * 0.9 + be + 0.085 * sp; b.sHip.scale.set(w, 1 - sq * on, 1 - 0.19 * fl - sq * fl + (sq * 0.9 + be) * on + 0.06 * sp); b.sMid.scale.set(w + br, 1 - (sq + be) * 0.8 * on, 1 - 0.17 * fl - sq * fl + (sq * 0.8 + be) * on + br); b.sChest.scale.set(1 + 0.03 * fl + sq * 0.4 + br, 1, 1 - 0.04 * fl - sq * 0.4 * fl + br);
      this.shift('fold', -0.050 * fl, 0.016 * fl, 0); this.shift('tail', 0.012 * fl, -0.105 * fl - 0.012 * this.run_ * on, 0); R.turn('fold', be * 2.5 * on, 0, P[ROLL] * -0.25 * on); R.turn('tail', P[TAILP] - s.belly.x * 0.8, P[TAILY]); R.turn('jaw', P[JAW]); R.turn('lidL', 0, 0, 0);
      for (let i = 0; i < 2; i++) { const o = OUT + i * 4, q = i ? -1 : 1, n = i ? 'R' : 'L', out = Math.max(P[o], 9 * DEG), lag = (i ? s.flipR : s.flipL).x; R.turn('flip1' + n, P[o + 1], -P[o + 2] * q, 0); R.turn('flip1' + n, 0, 0, (out - SHOULDER) * q); const c = P[o + 3]; R.turn('flip2' + n, 0, 0, (lag * 0.45 - c * 0.7) * q); R.turn('flip3' + n, 0, 0, (lag * 0.75 - c * 0.5) * q); const e = b['lid' + n]; e.quaternion.multiply(this.lidTurn(i, this.lid)); }
      // feet: where they stand on the ground, or trailing behind the body
      const kick = (d) => { const u = wrap(this.stroke * 1.0 + 0.36 + d); return { push: smooth(0.0, 0.5, u) * smooth(1, 0.55, u) }; };
      for (const ft of this.feet) {
        const c = cos(ft.heel), z = sin(ft.heel), dx = ft.x - root.position.x, dz = ft.z - root.position.z, yy = ft.yaw - y; let bf = dx * cy - dz * sy, bl = -dx * sy - dz * cy, back = HEEL.b * c - HEEL.u * z, up = HEEL.u * c + HEEL.b * z, f = bf - cos(yy) * back, l = bl - sin(yy) * back, h = BALL.u + up + ft.y + HEEL.b * Math.max(0, -z), pitch = ft.heel, yaw = yy, toe = ft.down ? -ft.heel : ft.heel * lerp(-1, 0.2, smooth(0.05, 0.5, ft.u));
        if (this.high > 0) { h += this.high; const e = clamp(this.high * 14); pitch += 0.55 * e; f -= 0.01 * e; }
        if (kf > 0) { const e = this.effort, g = kick(ft.s > 0 ? 0 : 0.12).push * e, hang = sin(PI * kf); const tf = P[F] - 0.235 - 0.050 * g + 0.045 * e * (1 - g) + 0.10 * hang, tl = (0.074 + 0.012 * this.wide) * ft.s + P[L], tu = lerp(0.150, 0.120, e * (1 - g)) + (P[U] - 0.216) * 0.9 + 0.012 * s.squash.x + 0.075 * hang, tp = (158 - 40 * e * (1 - g) + 6 * calm(this.t * 3, ft.s)) * DEG; f = lerp(f, tf, kf); l = lerp(l, tl, kf); h = lerp(h, tu, kf); pitch = lerp(pitch, tp, kf); yaw *= 1 - kf; toe = lerp(toe, (-14 + 30 * g) * DEG, kf); }
        if (this.sit > 0.01) { const e = smooth(0, 1, this.sit); pitch -= 26 * DEG * e; h += 0.006 * e; f += 0.036 * e; }
        if (this.driving) { f = 0.150 - 0.006 * this.steerS * ft.s; h = -0.012 + 0.002 * calm(this.t * 6, ft.s); l = 0.078 * ft.s; pitch = -14 * DEG; yaw = 0.12 * ft.s; toe = 0.05 * sin(this.t * 3 + ft.s); }
        const o = b[ft.bone]; this.shift(ft.bone, f + 0.018, h - 0.034, l - 0.068 * ft.s); R.turn(ft.bone, pitch, yaw, 0); R.turn(ft.toes, toe);
      }
      // the slipper hangs from the beak and swings; near the floor it is held further forward
      const q = this.q.identity(); for (const n of this.chain) q.multiply(b[n].quaternion); const h = this.hold; if (!this.holdRest) { this.holdRest = h.quaternion.clone(); this.zup = new Q().setFromEuler(new T.Euler(0, PI / 2, 0)).multiply(new Q().setFromEuler(new T.Euler(-PI / 2, 0, 0))); }
      this.q2.copy(this.zup).multiply(q).invert().multiply(this.q.setFromAxisAngle(this.side, clamp(s.hold.x, -0.6, 0.6) + lerp(0.42, 1.25, k))); h.quaternion.copy(this.q2); h.position.copy(this.grip).sub(this.v.set(-0.034, 0.012, 0).applyQuaternion(this.q2)); // the beak holds it near the heel end
    }
    lidTurn(i, k) { // turns round the length axis of the eye
      const c = (this.lids = this.lids || [0, 1].map((n) => { const s = n ? -1 : 1, nn = new V3(0.93 * s, -0.30, 0.12).normalize(), up = new V3(0, 0, 1).addScaledVector(nn, -nn.z).normalize(), ax = new V3().crossVectors(up, nn); return { ax: ax.transformDirection(this.rig.rest[n ? 'lidR' : 'lidL'].clone().invert()), q: new Q() }; }))[i]; return c.q.setFromAxisAngle(c.ax, k * 1.75);
    }
  }
  K.Chasers = K.Chasers || {}; K.Chasers.penguin = Penguin;
})((window.Kwento = window.Kwento || {}));
