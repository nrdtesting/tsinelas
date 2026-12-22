/* The T. rex. Skin and bones come from Blender (data/animals/rex.js), every movement is made here, live:
   the feet really stand on the ground and the body hangs above them, so it can walk, run, brake and turn at any speed without sliding. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, Q = T.Quaternion, M4 = T.Matrix4, { clamp, damp, lerp, smooth } = K, PI = Math.PI, D = PI / 180, { sin, cos, exp, abs, max, min, sqrt, atan2 } = Math;
  const env = (t, a, b, c, d) => smooth(a, b, t) * (1 - smooth(c, d, t)); // rises from a to b, falls from c to d
  const curve = (P, x) => { let i = 0; while (i < P.length - 2 && x > P[i + 1][0]) i++; const a = P[i], b = P[i + 1]; return lerp(a[1], b[1], clamp((x - a[0]) / (b[0] - a[0]))); };
  const wave = (t, s) => sin(t * 1.31 + s) * 0.5 + sin(t * 2.17 + s * 2.3) * 0.3 + sin(t * 0.61 + s * 4.1) * 0.2; // slow wandering, -1 to 1
  /* How it walks at a speed (m/s): length of two steps, part of the time a foot stands, how far the hips sink, how high a foot lifts */
  const STRIDE = [[0, 0.55], [0.5, 0.95], [1, 1.38], [1.95, 2.0], [3, 2.42], [3.8, 2.68], [6, 3.45]], STAND = [[0, 0.68], [1, 0.63], [1.95, 0.585], [3, 0.53], [3.8, 0.505], [6, 0.47]], SINK = [[0, 0.025], [1.95, 0.05], [3.8, 0.105], [6, 0.14]], LIFT = [[0, 0.12], [1.95, 0.17], [3.8, 0.24], [6, 0.30]];
  const COM = 0.30; // its weight is this far in front of the hips
  const X1 = new V3(1, 0, 0), Z1 = new V3(0, 0, 1), F1 = new V3(0, -1, 0); // left, up, forward in the model

  class Rex {
    static async load() { if (!window.DATA || !DATA.rex) await K.need('js/data/animals/rex.js'); const a = new Rex(); a.build(await K.Rig.load(DATA.rex)); return a; }

    build(rig) {
      this.name = 'rex'; this.kind = 'land'; this.rig = rig; this.root = new T.Group(); this.root.add(rig.root); this.velocity = new V3(); this.heading = 1;
      this.view = { laptop: 1.5, phone: 1.55 }; this.lane = { z: -2.5, y: -0.6 }; this.stay = { laptop: 2.85, phone: 2.62 }; this.hitRadius = 0.95; this.onStep = null; this.slip = 0; this.scared = 0; this.lifted = 0;
      const pic = rig.pic, skin = new T.MeshStandardMaterial({ map: pic.skin, normalMap: pic.skinN, roughness: 0.66, metalness: 0 }); this.wet = { value: 1 };
      skin.onBeforeCompile = (s) => { // teeth, claws and mouth shine more than skin; wet feet are darker; light wraps softly around the big body
        s.uniforms.uWet = this.wet;
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 color; varying vec3 vKind; uniform float uWet;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = vec3( color.r, color.g, uWet * smoothstep( 0.40, 0.17, position.z ) );');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vKind;')
          .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb *= 1.0 - 0.38 * vKind.z;')
          .replace('#include <roughnessmap_fragment>', 'float lum = dot( diffuseColor.rgb, vec3( 0.33 ) ); float kd = vKind.r * 4.0; float roughnessFactor = clamp( roughness + 0.10 - lum * 0.55, 0.5, 0.78 ); roughnessFactor = mix( roughnessFactor, 0.30, smoothstep( 0.5, 1.0, kd ) * ( 1.0 - smoothstep( 1.0, 1.5, kd ) ) ); roughnessFactor = mix( roughnessFactor, 0.42, step( 1.5, kd ) ); roughnessFactor = mix( roughnessFactor, 0.34, max( vKind.g, step( 3.5, kd ) ) ); roughnessFactor = mix( roughnessFactor, 0.30, vKind.z * 0.8 );')
          .replace('#include <lights_physical_pars_fragment>', K.softLight('float ndl = dot( geometryNormal, directLight.direction ); vec3 soft = vec3( smoothstep( -0.24, 1.0, ndl ), smoothstep( -0.17, 1.0, ndl ), smoothstep( -0.14, 1.0, ndl ) ) * directLight.color;'));
      };
      this.skin = rig.mesh('skin', skin); this.eyes = rig.mesh('eyes', new T.MeshStandardMaterial({ map: pic.eye, roughness: 0.07, metalness: 0, envMapIntensity: 1.2, emissive: 0xffffff, emissiveMap: pic.eye, emissiveIntensity: 0.16 })); this.eyes.castShadow = false; this.mat = skin;
      // places on the body. The slipper hangs from the front teeth, the rope of the banner is tied near the end of the tail
      const P = DATA.rex.at; this.hold = rig.anchor('jaw', P.tooth); this.snout = rig.anchor('head', P.nose); this.tow = rig.anchor('tail7', [0, 2.12, 1.33]); this.middle = rig.anchor('spine2', [0, -0.75, 1.42]);
      // bones as the legs need them
      const at = (n) => new V3().setFromMatrixPosition(rig.rest[n]), rot = (n) => new Q().setFromRotationMatrix(rig.rest[n]); this.hip0 = at('hips'); this.rotOf = {}; for (const b in rig.rest) this.rotOf[b] = rot(b);
      this.legs = [['_L', 1], ['_R', -1]].map(([s, m]) => {
        const H = at('thigh' + s), N = at('shin' + s), A = at('foot' + s), B = at('toeb1' + s), C = at('toeb2' + s), l = { s, m, H, N, A, B, C, L1: H.distanceTo(N), L2: N.distanceTo(A), L3: A.distanceTo(B), a0: atan2(-(B.y - A.y), A.z - B.z), side: B.x, tl: hyp(B.y - C.y, B.z - C.z), x: 0, z: 0, yaw: 0, on: true, t: 0, h: 0, alpha: 0, tau: 0, curl: 0, da: 0, dt: 0, age: 1, sx: 0, sz: 0, sh: 0, sa: 0, st: 0, sy: 0, sc: 0, gx: 0, gz: 0, gy: 0, hip: new V3(), ball: new V3(), ank: new V3(), knee: new V3() };
        l.b1 = basis(new M4(), N.clone().sub(H), pole(N.clone().sub(H), A.clone().sub(H))).transpose(); l.b2 = basis(new M4(), A.clone().sub(N), pole(N.clone().sub(H), A.clone().sub(H))).transpose(); l.b3 = basis(new M4(), B.clone().sub(A), X1).transpose();
        l.nm = ['thigh', 'shin', 'foot', 'toea1', 'toea2', 'toeb1', 'toeb2', 'toec1', 'toec2'].map((n) => n + s); return l;
      });
      const G = new V3(...P.gaze); this.eye = [1, -1].map((m) => { const g = G.clone().multiply(new V3(m, 1, 1)), up = Z1.clone().addScaledVector(g, -g.z).normalize(), hx = up.clone().cross(g).normalize(), s = m > 0 ? '_L' : '_R', loc = (n, v) => v.clone().applyQuaternion(this.rotOf[n + s].clone().invert()); return { s, m, eu: loc('eye', up), eh: loc('eye', hx), lu: loc('lidU', hx), ld: loc('lidD', hx) }; });
      this.tail = Array.from({ length: 8 }, () => ({ y: 0, vy: 0, p: 0, vp: 0 }));
      this.o = { neck: 0, curl: 0, head: 0, yaw: 0, roll: 0, jaw: 0, lid: 0, wide: 0, smile: 0, gx: 0, gy: 0, cross: 0, armF: 0, armO: 0, elb: 0, waveL: 0, body: 0, low: 0, chest: 0, wag: 1, tailUp: 0, shake: 0, tongue: 0 }; this.zero = { ...this.o };
      this.hq = new Q(); this.hp = new V3(); this.no = new V3(); this.wantLook = new V3(); this.old = new V3(); this.reset(0, 0, 0, 1);
    }

    /* ---- what the story can ask ---- */
    reset(x, y, z, heading = 1) {
      this.root.position.set(x, y, z); this.z0 = z; this.dir = heading < 0 ? -1 : 1; this.th = heading < 0 ? -PI : 0; this.root.rotation.y = this.th; this.heading = this.dir; this.mode = 'go'; this.cruise = 1.2; this.v = this.dir * 1.2; this.a = 0; this.vz = 0; this.rate = 0.9; this.ph = 0.1; this.turning = -1; this.wait = 0; this.yr = 0;
      this.target = null; this.offset = new V3(); this.tv = 0; this.has = 0; this.hasTo = 0; this.act = { startle: 9, gag: 9, bonk: 9, roar: 9 }; this.t = Math.random() * 50; this.blinkIn = 1; this.blinkT = 9; this.bob = 0; this.bobV = 0; this.jawB = 0; this.jawV = 0; this.lean = 0; this.leanV = 0; this.run = 0; this.rest_ = 0; this.resting = false; this.restT = 0; this.scare = 0; this.lift = 0; this.scared = 0; this.lifted = 0; this.lookY = 0; this.lookP = 0; this.snap = 0; this.belly = 0; this.bellyV = 0; this.tired = 0; this.skid = 0; this.side = 0; this.cam = 0; this.glance = 0;
      this.velocity.set(this.v, 0, 0); for (const s of this.tail) s.y = s.vy = s.p = s.vp = 0; Object.assign(this.o, this.zero); this.place(); for (let i = 0; i < 50; i++) this.update(1 / 60, null, true); this.root.position.x = x; this.shiftFeet(x - this.lastX); this.lastX = x; this.pose(0); return this;
    }
    place() { const V = this.v, S = curve(STRIDE, abs(V)) * this.dir, d = curve(STAND, abs(V)), c = cos(this.th), s = sin(this.th); for (const l of this.legs) { const u = (this.ph + (l.m > 0 ? 0 : 0.5)) % 1, k = u < d ? S * (d / 2 - u) : 0, f = 0.14, w = l.side * 0.75; l.on = true; l.x = this.root.position.x + k + f * c - w * s; l.z = this.root.position.z - f * s - w * c; l.yaw = this.th; l.age = 1; l.da = l.dt = 0; l.alpha = l.a0; l.tau = l.curl = 0; } this.lastX = this.root.position.x; }
    shiftFeet(d) { for (const l of this.legs) { l.x += d; l.sx += d; l.gx += d; l.wx += d; } }
    go(speed) { this.cruise = clamp(speed, 0, 6); this.mode = 'go'; this.target = null; this.resting = false; return this; }
    chase(target, offset) { if (this.target !== target) { this.target = target; this.old.copy(target); this.tv = 0; } if (offset) this.offset.copy(offset); this.resting = false; if (this.mode !== 'chase') { this.mode = 'chase'; if (this.dir < 0) this.turnTo(1, 0.10); } return this; }
    turnTo(dir, wait = 0) { if (dir === this.dir) return this; this.dir = dir; this.turning = 0; this.wait = wait; this.from = this.th; this.to = dir > 0 ? 0 : -PI; return this; }
    startle() { this.act.startle = 0; if (this.turning >= 0 && this.turning < 0.02) this.wait = max(this.wait, 0.26); return this; }
    gag() { this.act.gag = 0; return this; }
    roar() { this.act.roar = 0; return this; }
    bonk() { this.act.bonk = 0; this.v -= 0.55 * this.dir; return this; }
    caught() { this.hasTo = 1; this.caughtT = 0; return this; }
    rest() { this.resting = true; this.restT = 0; this.mode = 'go'; this.target = null; this.cruise = 0; return this; }

    /* ---- moving through the world ---- */
    drive(dt) {
      const p = this.root.position, A = this.act, grip = 1 - 0.62 * this.slip; let want; if (abs(p.x - this.lastX) > 0.3) this.shiftFeet(p.x - this.lastX); // the story put it somewhere else: the feet come along
      if (this.turning >= 0) {
        if (this.wait > 0) this.wait -= dt; else this.turning = min(1, this.turning + dt / (0.92 + 0.25 * this.slip));
        const k = this.turning, e = k * k * k * (10 - 15 * k + 6 * k * k), th = lerp(this.from, this.to, e); this.yr = (th - this.th) / dt; this.th = th; if (k >= 1) this.turning = -1;
      } else { this.yr = damp(this.yr, 0, 20, dt); this.th = damp(this.th, this.dir > 0 ? 0 : -PI, 6, dt); }
      const k = this.turning < 0 ? 1 : this.turning;
      if (this.mode === 'chase' && this.target) {
        const g = this.target.x - this.old.x, jump = abs(g) > 0.25 || dt <= 0; this.old.copy(this.target); if (!jump) this.tv = damp(this.tv, clamp(g / dt, -1, 7), 9, dt);
        const e = this.target.x + this.offset.x - p.x; want = max(0, this.tv + clamp(e * 1.5, -2.2, 2.6)); if (k < 1) want *= smooth(0.45, 0.85, k);
      } else want = this.dir * this.cruise * (1 - 0.62 * env(A.gag, 0, 0.35, 2.3, 2.9)) * (k < 1 ? smooth(0.5, 0.9, k) : 1);
      if (A.startle < 0.34 && this.mode !== 'rest') want = lerp(want, -(this.turning >= 0 ? -1 : this.dir) * 0.75, env(A.startle, 0, 0.04, 0.24, 0.34));
      if (this.lift > 0.3) want = 0;
      const am = (abs(want) > abs(this.v) ? 4.6 : 6.0) * grip; this.a = damp(this.a, clamp((want - this.v) * 5.5, -am, am), 14, dt); this.v += this.a * dt;
      const zt = this.z0 - 0.42 * sin(PI * clamp(k)); this.vz = damp(this.vz, clamp((zt - p.z) * 5, -1.4, 1.4), 12, dt);
      const s = sin(this.th), c = cos(this.th), vx = this.v + COM * this.yr * s, vz = this.vz + COM * this.yr * c; // it turns around its own weight, not around the hips
      p.x += vx * dt; p.z += vz * dt; this.lastX = p.x; this.velocity.set(vx, 0, vz); this.heading = clamp(c, -1, 1); this.root.rotation.y = this.th; this.fwd = vx * c - vz * s;
    }

    /* ---- feet: when they lift, where they land ---- */
    step(dt) {
      const p = this.root.position, sp = max(abs(this.v), hyp(this.velocity.x, this.velocity.z) * 0.5), turn = this.turning >= 0 && this.wait <= 0, duty = (this.duty = curve(STAND, turn ? 1 : sp)), S = curve(STRIDE, sp) * (1 - 0.22 * this.scare) * (1 - 0.25 * this.slip);
      let need = 0; for (const l of this.legs) { if (!l.on) need = 1; else { const c = cos(this.th), s = sin(this.th), f = (l.x - p.x) * c - (l.z - p.z) * s, w = -(l.x - p.x) * s - (l.z - p.z) * c; if (abs(f - 0.19) > 0.2 || abs(w - l.side) > 0.13 || abs(l.yaw - this.th) > 0.35) need = 1; } }
      const rate = max(sp / S, turn ? 1.75 : 0, sp < 0.25 && need ? 0.75 : 0); this.rate = damp(this.rate, sp < 0.12 && !need && !turn ? 0 : rate, 11, dt); if (this.rate < 0.02) this.rate = 0; this.ph = (this.ph + this.rate * dt) % 1;
      const up = curve(LIFT, sp) * (1 + 0.15 * this.has), wide = lerp(0.98, 0.62, smooth(0, 3, sp)) + 0.55 * this.slip, f0 = lerp(0.20, 0.10, smooth(0, 3, sp)), air = (1 - duty) / max(this.rate, 0.3), stand = duty / max(this.rate, 0.3);
      if (this.lift > 0.3) { const c = cos(this.th), s = sin(this.th), k = this.lift > 0.9 ? 1 : 1 - exp(-14 * dt); for (const l of this.legs) { l.on = true; l.x += (p.x + 0.19 * c - l.side * s - l.x) * k; l.z += (p.z - 0.19 * s - l.side * c - l.z) * k; l.yaw = this.th; l.age = 1; } this.rate = 0; return; } // hanging in the air: the feet wait right under the body
      for (const l of this.legs) {
        const u = (this.ph + (l.m > 0 ? 0 : 0.5)) % 1; l.age += dt;
        if (l.on) {
          if (u >= duty && this.rate > 0 && (u - duty) / (1 - duty) < 0.6) { l.on = false; l.t = 0; l.sx = l.wx; l.sz = l.wz; l.sh = l.h; l.sa = l.alpha; l.st = l.tau; l.sc = l.curl; l.sy = l.yaw; l.gx = l.wx; l.gz = l.wz; }
          else if (this.slip > 0) { const b = this.slip * exp(-l.age * 2.2); l.x -= (this.v * 0.30 * b + this.slip * 0.25 * sin(l.age * 9 + l.m) * this.v * 0.2) * dt; l.z -= l.m * this.slip * 0.28 * b * dt; }
        }
        if (!l.on) {
          l.t = u >= duty ? max(l.t, (u - duty) / (1 - duty)) : 1; const tp = (1 - l.t) * air + stand * 0.5, th = clamp(this.th + clamp(this.yr * tp * 0.8, -1.1, 1.1), -PI - 0.05, 0.05), c = cos(th), s = sin(th), ax = clamp(0.5 * this.a * tp * tp, -0.16, 0.16);
          l.gx = p.x + this.v * tp + ax + COM * (cos(this.th) - c) + f0 * c - l.side * wide * s; l.gz = p.z + this.vz * tp - COM * (sin(this.th) - s) - f0 * s - l.side * wide * c; l.gy = th + l.m * 0.07;
          if (l.t >= 1) { l.on = true; l.age = 0; l.x = l.gx; l.z = l.gz; l.yaw = l.gy; const hit = clamp(0.35 + sp * 0.16); l.landed = true; this.bobV -= 0.30 * hit + 0.12; this.jawV += 0.9 * hit; this.bellyV -= 0.5 * hit; if (this.onStep && !this.quiet && this.lift < 0.3) this.onStep(l.x, p.y, l.z, hit, l.m > 0 ? 'left' : 'right'); }
        }
        if (!l.on) { // through the air
          const t = l.t, e = t * t * (3 - 2 * t), fast = smooth(1.5, 4, sp), mid = lerp(-42, -66, fast) * D; l.wx = lerp(l.sx, l.gx, e); l.wz = lerp(l.sz, l.gz, e); l.h = lerp(l.sh, l.B.z, smooth(0.35, 1, t)) + up * Math.pow(sin(PI * Math.pow(t, 0.86)), 1.15); l.yawNow = l.sy + (l.gy - l.sy) * e;
          l.alpha = lerp(lerp(l.sa, mid, smooth(0, 0.42, t)), 40 * D, smooth(0.40, 0.98, t)); l.tau = lerp(lerp(l.st, 74 * D, smooth(0, 0.32, t)), lerp(-16 * D, 0, smooth(0.9, 1, t)), smooth(0.42, 0.90, t)); l.curl = lerp(l.sc, 26 * D, env(t, 0, 0.3, 0.55, 0.88)) * (1 - smooth(0.55, 0.88, t));
        }
      }
    }

    /* ---- everything together, once per frame ---- */
    update(dt, wind, quiet = false) {
      this.quiet = quiet; let left = min(dt, 0.1); if (left <= 0) { return; }
      while (left > 1e-6) { const d = min(left, 1 / 45); left -= d; this.t += d; for (const k in this.act) this.act[k] += d; this.drive(d); this.step(d); this.feel(d); if (left > 1e-6) this.pelvis(); }
      this.pose(dt);
    }

    /* moods, acts and loose parts → this.o */
    feel(dt) {
      const A = this.act, o = this.o, t = this.t, sp = abs(this.v), g = this.rate * 2 * PI; this.has = damp(this.has, this.hasTo, 6, dt); this.scare = damp(this.scare, clamp(this.scared), 5, dt); this.lift = damp(this.lift, clamp(this.lifted), 7, dt); this.run = damp(this.run, smooth(1.6, 3.6, sp), 6, dt); this.rest_ = damp(this.rest_, this.resting && sp < 0.35 ? 1 : 0, this.resting ? 2.6 : 5, dt); if (this.resting) this.restT += dt; if (this.hasTo) this.caughtT += dt;
      const chase = this.mode === 'chase' ? 1 : 0, R = this.run, S = this.scare, st = A.startle, ga = A.gag, bo = A.bonk, ro = A.roar, rs = this.rest_, li = this.lift, has = this.has; this.eager = damp(this.eager || 0, chase * (1 - has), 4, dt); const eg = this.eager;
      const u = sin(4 * PI * (this.ph - this.duty / 2)), u2 = cos(4 * PI * (this.ph - this.duty / 2)); // twice per stride
      // where it looks
      let ly = 0.20 * wave(t * 0.8, 1), lp = 0; if (chase && this.target && this.turning < 0) { const p = this.root.position, f = (this.target.x - p.x) - 1.9, w = -(this.target.z - p.z); this.snap = damp(this.snap, !this.hasTo && this.target.y > 0.25 ? 1 : 0, 14, dt); ly = clamp(atan2(w, max(0.3, f)), -0.42, 0.42) * lerp(0.75, 0.35, has) + 0.10 * wave(t, 3); lp = lerp(0, clamp((this.target.y - (p.y + 1.55)) * 0.9, -0.5, 0.5), this.snap); } else this.snap = damp(this.snap, 0, 14, dt);
      if (this.turning >= 0) ly = clamp((this.to - this.from) * (1 - this.turning) * 0.5, -0.85, 0.85) * (this.wait > 0 ? 0.35 : 1);
      const back = S * smooth(0.55, 0.8, sin(t * 1.7) * 0.6 + sin(t * 0.9 + 1) * 0.5); ly = lerp(ly, -1.0, back); // a look over the shoulder
      this.lookY = damp(this.lookY, ly, this.turning >= 0 ? 9 : 4.5, dt); this.lookP = damp(this.lookP, lp, 9, dt);
      // acts
      const s1 = env(st, 0, 0.10, 0.42, 0.85), s2 = env(st, 0.02, 0.14, 0.5, 0.95), reach = env(ga, 0.05, 0.35, 0.95, 1.2), inh = env(ga, 0.95, 1.2, 1.25, 1.45), rr = max(env(ga, 1.25, 1.45, 1.95, 2.15), env(ro, 0.28, 0.5, 1.25, 1.6)), inh2 = max(inh, env(ro, 0, 0.25, 0.28, 0.5)), cough = (exp(-(((ga - 2.28) / 0.055) ** 2)) + 0.8 * exp(-(((ga - 2.52) / 0.055) ** 2))), shy = env(ga, 2.55, 2.75, 3.0, 3.3), b1 = env(bo, 0, 0.05, 0.10, 0.32), cr = env(bo, 0.14, 0.24, 0.62, 0.74), sh = env(bo, 0.66, 0.74, 0.95, 1.25), bs = 1 - has;
      const shake = sin(t * 34) * sh + sin(t * 90) * 0.05 * rr;
      const breath = sin(t * lerp(2.2, 5.5, max(R, S)) * (rs > 0.5 ? lerp(1.5, 0.75, smooth(0, 9, this.restT)) : 1)), sigh = rs * env((this.restT % 7.5) - 4.5, 0, 0.7, 0.9, 1.9);
      o.neck = 0.05 * sin(t * 0.9) + 0.22 * eg * (0.4 + 0.6 * R) + 0.12 * R - 0.16 * has - 0.46 * s1 - 0.10 * reach + 0.10 * inh2 - 0.34 * rr + 0.20 * cough + 0.10 * b1 - 0.10 * S + rs * (-0.32 + 0.05 * sin(t * 0.37)) + 0.14 * sigh + 0.30 * li + 0.10 * this.snap - this.lookP * 0.35;
      o.curl = 0.03 * u * (1 - has) - 0.14 * s1 + 0.20 * inh2 - 0.10 * rr + 0.10 * eg + 0.06 * rs;
      o.head = 0.03 + 0.035 * sin(t * 1.3) + 0.05 * u2 * R - 0.05 * eg - 0.09 * has - 0.18 * s1 + 0.12 * reach + 0.16 * inh2 - 0.62 * rr + 0.34 * cough + 0.34 * b1 - 0.10 * env(bo, 0.10, 0.2, 0.5, 0.7) + 0.10 * shy + 0.04 * rs + 0.12 * li - this.lookP;
      o.yaw = this.lookY + 0.30 * shake * (sh > 0 ? 1 : 0.4) - 0.50 * shy + 0.10 * reach + 0.45 * li * sin(t * 1.9) - rs * this.heading * (0.34 + 0.16 * sin(t * 0.45)); o.roll = 0.10 * reach * sin(t * 5) + 0.16 * shake * sh + 0.10 * shy + 0.05 * wave(t, 7) + 0.12 * li * sin(t * 1.3) - 0.06 * s1;
      this.jawV += (-120 * this.jawB - 13 * this.jawV) * dt; this.jawB += this.jawV * dt; const calm = 0.022 + 0.018 * breath;
      o.jaw = lerp(calm + 0.13 * eg + 0.10 * R + 0.16 * S, 0.05, has) + this.jawB * (0.35 + 0.65 * R) * (1 - 0.85 * has) + (0.52 * s2 + 0.10 * reach + 0.66 * rr + 0.05 * inh2 + 0.16 * cough + 0.10 * cr + 0.36 * this.snap) * lerp(1, 0.12, has) + 0.07 * sigh + 0.05 * rs * (0.5 + 0.5 * breath) * (1 - smooth(2, 9, this.restT)); o.jaw = clamp(o.jaw, 0, 0.76);
      this.blinkIn -= dt; this.blinkT += dt; if (this.blinkIn < 0) { this.blinkIn = 1.6 + 3.2 * Math.random(); this.blinkT = 0; } const bl = max(env(this.blinkT, 0, 0.07, 0.10, 0.22), env(bo, 0, 0.04, 0.12, 0.22), 0.9 * env(bo, 0.40, 0.46, 0.49, 0.57), 0.95 * env(bo, 0.62, 0.68, 0.90, 1.05), clamp(cough), 0.9 * env(ga, 2.62, 2.70, 2.76, 2.86));
      o.wide = clamp(s2 * 1.1 + cr * 0.7 + 0.8 * S + 0.6 * li + 0.25 * eg + 0.6 * reach); o.lid = clamp(max(bl, 0.45 * rr, 0.20 * rs * smooth(1, 6, this.restT), 0.30 * inh2) * (1 - 0.0 * s1)); o.smile = clamp(has * 0.75 + 0.5 * reach);
      o.gx = clamp(ly * 0.6 - this.lookY * 0.2 + 0.25 * wave(t * 1.2, 9) * (1 - cr), -0.45, 0.45) - 0.30 * shy; o.gy = 0.10 * wave(t, 12) + this.lookP * 0.4 - 0.22 * cr + (has ? -0.25 * smooth(0.6, 0.9, sin(t * 0.8)) : 0); o.cross = cr;
      // arms, much too short for everything
      const fl = S * sin(t * 19), jig = 0.10 * u * (0.4 + 0.6 * R); o.armF = 0.08 * breath * 0.3 + jig + 0.75 * s2 + 1.25 * reach - 0.2 * rr + 0.12 * eg + 0.55 * S + 0.35 * fl - 0.15 * rs - 0.45 * li + this.slip * 0.5 * sin(t * 13); o.armO = 0.75 * s2 + 0.18 * reach + 0.35 * S + 0.5 * this.slip + 0.25 * rr; o.elb = 0.55 * s2 - 0.90 * reach + 0.12 * u2 + 0.4 * S + 0.3 * li; o.waveL = reach * sin(t * 15) + 0.4 * fl;
      // body
      this.leanV += (-60 * (this.lean + clamp(this.a * this.heading * 0.030, -0.13, 0.13) * (this.turning >= 0 ? 0.6 : 1)) - 11 * this.leanV) * dt; this.lean += this.leanV * dt; // leans into speeding up, sits back when braking. lean + = nose up... inverted below
      o.body = -this.lean * 1.0 - 0.15 * s1 - 0.10 * reach + 0.06 * inh2 - 0.17 * rr + 0.06 * cough + 0.03 * eg + 0.018 * u * (0.5 + R) - 0.05 * has + 0.02 * rs - 0.04 * b1; o.low = curve(SINK, sp) + 0.085 * s1 + 0.05 * inh2 + 0.03 * cough + 0.08 * abs(this.yr) * 0.16 + 0.05 * abs(this.lean) * 4 + 0.05 * this.slip + 0.03 * S; o.chest = 0.012 * breath + 0.05 * inh2 - 0.05 * rr - 0.03 * sigh;
      o.wag = (1 + 1.3 * has + 0.5 * S) * (1 - rs) * (1 - 0.6 * li); o.tailUp = 0.018 + 0.03 * R + 0.035 * s1 + 0.03 * rr + 0.02 * has + 0.02 * S - 0.02 * inh2; o.shake = shake; o.tongue = 0.25 * rr + 0.12 * sin(t * 40) * rr + 0.10 * (breath * 0.5 + 0.5) * R;
      // springs: belly and body drop with every step
      this.bobV += (-190 * this.bob - 17 * this.bobV) * dt; this.bob += this.bobV * dt; this.bellyV += (-260 * this.belly - 12 * this.bellyV) * dt; this.belly += this.bellyV * dt;
      const w = 2 * PI * this.ph; for (let i = 0; i < 8; i++) { const s = this.tail[i], k = lerp(88, 46, i / 7), c = 2 * 0.52 * sqrt(k), am = (0.030 + 0.011 * i) * lerp(0.55, 1, smooth(0, 1.5, sp)) * o.wag, ty = am * sin(w * 1 + 2.5 - i * 0.55) + 0.035 * o.wag * (1 - smooth(0, 1, sp)) * sin(t * 1.4 - i * 0.6) + 0.16 * this.has * 0.35 * sin(t * 7.5 - i * 0.6) - clamp(this.yr * 0.052, -0.25, 0.25) + li * 0.05 * sin(t * 2.1 - i * 0.7) + rs * (0.055 + 0.02 * i * 0.5), tp = o.tailUp * (i < 4 ? 1 : 0.35) + BEND[i] + 0.010 * sin(2 * w - i * 0.6) * (0.4 + R) - li * 0.17 * (i < 5 ? 1 : 0.6) - rs * (i === 0 ? 0.30 : i < 3 ? 0.10 : i < 6 ? -0.07 : -0.055);
        s.vy += (k * (ty - s.y) - c * s.vy) * dt; s.y += s.vy * dt; s.vp += (k * (tp - s.p) - c * s.vp) * dt - this.bobV * dt * 0.5 * (0.3 + 0.12 * i); s.p += s.vp * dt; }
    }

    /* hips: height, sway and tilt, then both feet and what the legs can reach */
    pelvis() {
      const o = this.o, d = this.duty, w = 2 * PI * (this.ph - d / 2), sp = abs(this.v), mv = smooth(0.05, 1, max(sp, this.rate * 0.8)) * (1 - this.lift), R = this.run, p = this.root.position, c = cos(this.th), s = sin(this.th), rs = this.rest_, li = this.lift, sl = this.slip;
      const roll = (0.055 * (1 - 0.35 * R) * cos(w)) * mv + 0.10 * sl * sin(this.t * 5.3) * mv + 0.05 * li * sin(this.t * 1.6), yaw = (-0.085 - 0.03 * R) * cos(2 * PI * this.ph) * mv; this.hy = yaw; this.hr = roll; this.hpitch = o.body + 0.10 * sl * sin(this.t * 3.7) * mv + 0.62 * li * (0.35) - 0.02 * rs;
      const Y = this.hip0.z - o.low + lerp(0.020, -0.030, smooth(2, 3.3, sp)) * cos(2 * w) * mv + this.bob, sway = 0.034 * (1 - 0.45 * R) * cos(w) * mv; let y = lerp(Y, 0.46 + 0.006 * sin(this.t * 1.6), rs); y = lerp(y, this.hip0.z + 0.0, li);
      this.hq.identity(); this.hq.multiply(q1.setFromAxisAngle(Z1, yaw)).multiply(q1.setFromAxisAngle(X1, this.hpitch)).multiply(q1.setFromAxisAngle(F1, roll)); this.hp.set(sway, 0.02 * abs(o.body), y);
      let drop = 0; for (const l of this.legs) {
        l.hip.copy(l.H).sub(this.hip0).applyQuaternion(this.hq).add(this.hp); if (l.on) { l.wx = l.x; l.wz = l.z; l.yawNow = l.yaw; }
        let f = (l.wx - p.x) * c - (l.wz - p.z) * s, x = -(l.wx - p.x) * s - (l.wz - p.z) * c; const fy = l.yawNow - this.th, fc = cos(fy), fs = sin(fy); let h = l.B.z;
        if (l.on) { // standing: the shin foot rolls forward over the toes, the heel comes up at the end
          const run = (f - -l.hip.y) * fc + (x - l.hip.x) * fs, psi = atan2(run, l.hip.z - h), p0 = 0.165, e = exp(-l.age / 0.07); let al = l.a0 + (psi - p0) * (psi > p0 ? 0.92 : 1.30); al = clamp(al, -0.62, 0.95); let ta = smooth(0.09, 0.44, -psi) * 0.95; al = lerp(al, 1.42, rs); ta *= 1 - rs;
          if (l.landed) { l.da = l.alpha - al; l.dt = l.tau - ta; l.landed = false; } l.alpha = al + l.da * e; l.tau = max(0, ta + l.dt * e); l.curl = 0; const tl = l.tl, k = l.tau, r = tl * (1 - cos(k)); f += r * fc; x += r * fs; h += tl * sin(k); h = lerp(h, 0.05, rs); l.h = h; l.wx = p.x + f * c - x * s; l.wz = p.z - f * s - x * c;
        } else h = l.h;
        l.ball.set(x, -f, h);
        if (li > 0.001) { const w2 = this.t * 3.1 + (l.m > 0 ? 0 : PI), hf = 0.02 + 0.13 * sin(w2), hh = 0.10 + 0.05 * cos(w2); l.ball.lerp(v1.set(l.side * 0.95, -hf, hh), li); l.alpha = lerp(l.alpha, -0.10 + 0.25 * sin(w2 - 0.8), li); l.tau = lerp(l.tau, 1.05 + 0.2 * sin(w2), li); l.curl = lerp(l.curl, 0.25, li); }
        const al = l.alpha; l.fc = fc; l.fs = fs; l.md = l.md || new V3(); l.md.set(sin(al) * fs, -sin(al) * fc, -cos(al)); l.ank.copy(l.ball).addScaledVector(l.md, -l.L3);
        const mx = (l.L1 + l.L2) * 0.985, hx = l.ank.x - l.hip.x, hyy = l.ank.y - l.hip.y, hor = hx * hx + hyy * hyy, top = l.ank.z + sqrt(max(0.05, mx * mx - hor)); if (l.on) drop = max(drop, l.hip.z - top);
      }
      if (drop > 0 && li < 0.5) { drop = min(drop, 0.30); this.hp.z -= drop; for (const l of this.legs) l.hip.z -= drop; }
    }

    /* → bones */
    pose() {
      this.pelvis(); const rig = this.rig, o = this.o, B = rig.bone, rs = this.rest_, li = this.lift, t = this.t; for (const b of rig.bones) { b.quaternion.copy(b.userData.q); b.position.copy(b.userData.p); }
      const hips = B.hips; hips.position.copy(this.hp); hips.quaternion.copy(this.hq).multiply(this.rotOf.hips); qa.copy(hips.quaternion).invert();
      for (const l of this.legs) this.leg(l, B, qa);
      // back, neck, head: the hips turn, the chest turns against them, the head stays calm
      const hy = this.hy, hr = this.hr, hp = this.hpitch, ch = o.chest, sag = 0.05 * rs; const yb = o.yaw * 0.10 + this.yr * 0.012;
      rig.turn('spine1', ch * 0.5 + sag, -hy * 0.45 + yb, -hr * 0.30); rig.turn('spine2', ch * 0.5, -hy * 0.45 + yb, -hr * 0.30); rig.turn('spine3', -ch * 1.6, -hy * 0.35 + yb, -hr * 0.25); const bobN = -(this.bob - o.low * 0.0) * 0.55, n1 = o.neck * 0.60 + bobN - hp * 0.35, n2 = o.neck * 0.40 + o.curl - hp * 0.20, n3 = o.curl * 0.6 - o.neck * 0.10 - hp * 0.10, yr = o.yaw - yb * 3 + hy * 0.25;
      rig.turn('neck1', n1, yr * 0.24, 0); rig.turn('neck2', n2, yr * 0.26, 0); rig.turn('neck3', n3, yr * 0.24, o.roll * 0.35); rig.turn('head', o.head - (hp + ch * -0.6 + sag + n1 + n2 + n3) * lerp(1, 0.92, li), yr * 0.26, o.roll * 0.65 - hr * 0.15);
      rig.turn('jaw', o.jaw - JAW + 0.012 * sin(t * 71) * clamp(o.jaw - 0.5) * 8, 0, 0.02 * sin(t * 1.7)); rig.turn('tongue', -0.10 * o.tongue - 0.06 * o.jaw, 0.05 * sin(t * 2.3), 0); rig.turn('tongue2', -0.45 * o.tongue - 0.16 * o.jaw, 0.08 * sin(t * 2.3 - 0.5), 0);
      const th = B.throat; th.position.y += 0; rig.turn('throat', 0.05 * sin(t * 2.4) + 1.2 * this.belly + 0.25 * clamp(o.jaw - 0.4), 0, 0); rig.turn('belly', 0, 0, 0); v1.set(0, 0, clamp(this.belly * 1.1, -0.03, 0.03) - 0.006 * sin(t * 2.2)).applyQuaternion(q1.copy(this.rotOf.spine1).invert()); B.belly.position.add(v1);
      for (let i = 0; i < 8; i++) rig.turn(TAIL[i], clamp(this.tail[i].p, -0.45, 0.45) - (i === 0 ? hp * 0.55 : i === 1 ? hp * 0.25 : 0), clamp(this.tail[i].y, -0.42, 0.42) - (i === 0 ? hy * 0.7 : 0), i === 0 ? -hr * 0.6 : 0);
      for (const m of [1, -1]) { const s = m > 0 ? '_L' : '_R', wv = m < 0 ? o.waveL : -0.3 * o.waveL, f = o.armF * (m < 0 ? 1 : 0.92); rig.turn('arm' + s, -f * 0.95, m * o.armO * 0.55, m * o.armO * 0.55); rig.turn('fore' + s, -0.30 - o.elb * 0.45 + 0.10 * f, m * 0.10 * wv, 0); rig.turn('hand' + s, 0.25 - 0.45 * o.armO * 0.5 - 0.2 * o.elb + 0.55 * wv, m * 0.15, 0); const op = 0.30 * o.armO + 0.15 * wv; rig.turn('finga' + s, 0.10 - op, -m * op * 0.6, 0); rig.turn('fingb' + s, 0.10 - op * 0.4, m * op * 0.6, 0); }
      // eyes and lids
      const lid = clamp(o.lid), up = lerp(-0.42 * o.wide, 0.70, lid), dn = lerp(-0.30 * o.wide + 0.30 * o.smile, 0.34, lid);
      for (const e of this.eye) { const inn = o.cross * 0.62, gy = clamp(o.gx - e.m * inn, -0.62, 0.62), gp = clamp(o.gy, -0.4, 0.4); B['eye' + e.s].quaternion.multiply(q1.setFromAxisAngle(e.eu, gy)).multiply(q1.setFromAxisAngle(e.eh, -gp)); B['lidU' + e.s].quaternion.multiply(q1.setFromAxisAngle(e.lu, clamp(up - gp * 0.25, -0.5, 0.72))); B['lidD' + e.s].quaternion.multiply(q1.setFromAxisAngle(e.ld, -dn)); }
      this.wet.value = 1 - this.slip;
    }
    /* thigh and shin reach for the ankle, the foot rolls over the toes */
    leg(l, B, inv) {
      const H = l.hip, A = l.ank; v1.copy(A).sub(H); let d = v1.length(); const mx = (l.L1 + l.L2) * 0.998; v1.divideScalar(d); if (d > mx) { d = mx; A.copy(H).addScaledVector(v1, d); }
      v2.set(l.m * 0.16 + l.fs * 0.55, -0.55 - 0.45 * l.fc, 0.25).applyQuaternion(this.hq); v2.addScaledVector(v1, -v2.dot(v1)).normalize(); const ca = clamp((l.L1 * l.L1 + d * d - l.L2 * l.L2) / (2 * l.L1 * d), -1, 1), sa = sqrt(1 - ca * ca); l.knee.copy(H).addScaledVector(v1, ca * l.L1).addScaledVector(v2, sa * l.L1);
      const nrm = v3.copy(v2).cross(v1).normalize(); // the hinge of the knee
      put(B[l.nm[0]], basis(m1, v4.copy(l.knee).sub(H), nrm).multiply(l.b1), this.rotOf[l.nm[0]], inv, q3); put(B[l.nm[1]], basis(m1, v4.copy(A).sub(l.knee), nrm).multiply(l.b2), this.rotOf[l.nm[1]], q4.copy(q3).invert(), q3);
      put(B[l.nm[2]], basis(m1, l.md, v5.set(l.fc, l.fs, 0)).multiply(l.b3), this.rotOf[l.nm[2]], q4.copy(q3).invert(), q3); q4.copy(q3).invert(); // foot
      const yaw = atan2(l.fs, l.fc), sp = l.on ? 1 : 0.4, tip = l.on ? this.lift * 1.1 : lerp(l.s2 || 0, l.tau + l.curl, smooth(0, 0.35, l.t)); if (l.on) l.s2 = tip; for (let j = 0; j < 3; j++) { const n1 = l.nm[3 + j * 2], n2 = l.nm[4 + j * 2]; q5.setFromAxisAngle(Z1, yaw + (j === 1 ? 0 : (j === 0 ? -1 : 1) * l.m * 0.05 * sp)); q6.copy(q5).multiply(q1.setFromAxisAngle(X1, l.tau + (j === 1 ? 0 : 0.05 * (1 - sp)))); q7.copy(q6).multiply(this.rotOf[n1]); B[n1].quaternion.copy(q4).multiply(q7); q7.invert(); q6.copy(q5).multiply(q1.setFromAxisAngle(X1, tip)); B[n2].quaternion.copy(q7).multiply(q6).multiply(this.rotOf[n2]); }
    }
  }

  /* small helpers for turning bones */
  const hyp = (a, b) => sqrt(a * a + b * b), v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), v5 = new V3(), v6 = new V3(), v7 = new V3(), v8 = new V3(), m1 = new M4(), q1 = new Q(), q3 = new Q(), q4 = new Q(), q5 = new Q(), q6 = new Q(), q7 = new Q(), qa = new Q(), qb = new Q();
  function basis(m, dir, side) { v6.copy(dir).normalize(); v7.copy(side).addScaledVector(v6, -side.dot(v6)).normalize(); return m.makeBasis(v7, v6, v8.crossVectors(v7, v6)); } // side, along the bone, the third one
  function pole(a, b) { const d = b.clone().normalize(), k = a.clone().addScaledVector(d, -a.dot(d)).normalize(); return k.cross(d).normalize(); }
  function put(bone, m, rest, parentInv, out) { qb.setFromRotationMatrix(m); out.copy(qb).multiply(rest); bone.quaternion.copy(parentInv).multiply(out); }
  const BEND = [-0.035, -0.045, -0.030, -0.005, 0.030, 0.050, 0.055, 0.050]; // the quiet curve of the tail, down first and up at the end
  const TAIL = ['tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6', 'tail7', 'tail8'], JAW = 22.6 * D;
  K.Chasers = K.Chasers || {}; K.Chasers.rex = Rex;
})((window.Kwento = window.Kwento || {}));
