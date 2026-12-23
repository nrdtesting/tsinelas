/* The story. What happens, and when. It repeats with another chaser in another mood each round.
   gx is where the girl is, measured from the middle of the picture, in metres. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, damp, smooth, lerp } = K, RUN = 1.95, SPRINT = 3.7, G = 9.8, SWEEP = 1.85;
  const say = () => window.MENSAHE;
  const SWEEPS = { taglagas: ['leaves'], taglamig: ['snow'], taginit: ['petals', 'splash'], buwan: ['night'], eklipse: ['dust', 'night'] };

  class Story {
    constructor(app, rounds, chaser) {
      this.app = app; const w = app.world;
      this.banner = new K.Banner(); this.sweeps = new K.Sweeps(w.pic.leaves); this.feathers = new K.Feathers(); w.scene.add(this.banner.root, this.banner.cord, this.sweeps.root, this.feathers.root); w.noMirror.push(this.sweeps.root, this.feathers.root);
      this.shoe = new T.Group(); const s = K.slipper(-1); s.rotation.x = -Math.PI / 2; const t = new T.Group(); t.rotation.y = Math.PI / 2; t.add(s); this.shoe.add(t); this.shoe.visible = false; w.scene.add(this.shoe);
      this.giant = new T.Group(); w.scene.add(this.giant); this.giant.add(app.girl.root, app.girl.hairRoot); this.big = 1; // she can grow: the whole girl, hair included, is enlarged around her feet
      this.shoeV = new V3(); this.from = new V3(); this.target = new V3(); this.offset = new V3(); this.a = new V3(); this.b = new V3(); this.air = new V3(); this.sweep = null; this.wind = -1; this.dusk = 0;
      this.start(rounds, chaser);
    }
    get home() { return this.app.portrait ? -0.25 : -0.7; }
    get stay() { return this.who.stay[this.app.portrait ? 'phone' : 'laptop']; } // how far behind her it stays
    get view() { return this.who.view[this.app.portrait ? 'phone' : 'laptop']; }  // how far back the camera goes for it
    get wide() { return (this.app.halfW * this.view) / this.app.zoom; }           // half the picture's width at that distance
    get wet() { return this.who.kind === 'land' && this.who.lane.z < -0.8; }

    /* ---- rounds ---- */
    start(rounds, chaser) { if (this.special) { this.endSpecial(); this.calm(); } this.app.ui.reset(); this.rounds = rounds; this.app.cast.fetchAll(rounds); this.n = 0; this.fade = 0; this.fadeTo = 1; this.t = 0; this.next = { ...rounds[0], chaser }; this.next.scene ? this.enterSpecial() : this.enter(); }
    /* Fetches the next chaser and mood in the background while this round is still going. */
    prepare() {
      const r = this.rounds[this.n + 1]; if (!r) { this.next = { end: true, ok: false, mood: 'taglagas' }; const ok = () => (this.next.ok = true); this.app.world.prepareMood ? this.app.world.prepareMood('taglagas').then(ok, ok) : ok(); return; }
      if (r.scene) { this.prepareSpecial(r); return; }
      const next = (this.next = { ...r, ok: false }), a = this.app; Promise.all([a.cast.get(r.who), a.world.prepareMood ? a.world.prepareMood(r.mood) : 0]).then(([c]) => { next.chaser = c; next.ok = true; a.cast.ahead(this.rounds[this.n + 2]); }).catch(() => a.cast.get('bird').then((c) => { next.who = 'bird'; next.mood = 'taglagas'; next.chaser = c; next.ok = true; }));
    }
    enter() {
      const a = this.app, g = a.girl, r = (this.round = this.next); for (const c of a.cast.all) c.root.visible = false;
      this.who = r.chaser; this.who.root.scale.setScalar(this.who.size ? this.who.size[a.portrait ? 'phone' : 'laptop'] : 1); this.who.onStep = (x, y, z, k) => this.stepped(x, y, z, k); this.setMood(r.mood); this.dusk = 0;
      this.slow = 1; this.slowTo = 1; this.hold = 0; this.speed = RUN; a.camV = RUN; a.zoom = 1; a.lens(); this.gag = 0; this.on = false; this.saw(); this.banner.root.visible = this.banner.cord.visible = false; this.banner.root.scale.setScalar(this.view);
      this.next = null; this.dropShoe(); this.shoe.visible = false; this.shoeOn = 'foot'; this.gx = -a.halfW - (this.n ? 0.1 : 0.7); g.root.visible = g.hairRoot.visible = true; g.leftShoe = g.rightShoe = true;
      g.root.position.set(a.camX + this.gx, 0, 0); g.w = { run: 1, sprint: 0, look: 0 }; g.face.smile = 0.55; g.face.shock = 0; g.root.updateMatrixWorld(true); g.pose(); g.root.updateMatrixWorld(true); g.hairReset(); this.go('enter');
    }
    /* the message after this chase: a random one she has not read yet. The first three of the list come before the others. */
    words() {
      const m = say().taglagas, all = [m.mensahe, m.mensahe2, m.mensahe3, m.mensahe4, m.mensahe5].map((l, i) => [i, l]).filter((x) => x[1] && x[1].length), M = K.memory, any = (l) => l[Math.floor(Math.random() * l.length)]; let left = all.filter((x) => !M.told.includes(x[0]));
      if (!left.length) { const last = M.told[M.told.length - 1]; M.told = []; left = all.filter((x) => x[0] !== last); if (!left.length) left = all; } const own = left.filter((x) => x[0] < 3), [i, l] = any(own.length ? own : left); M.told.push(i); M.keep(); return l;
    }
    /* what it shouts: a random one, never the same twice in a row */
    shout() { const l = [].concat(say().taglagas.sigaw), M = K.memory, o = l.filter((x) => x !== M.shout), t = (o.length ? o : l)[Math.floor(Math.random() * (o.length || l.length))]; M.shout = t; M.keep(); return t; }
    /* remembers this scene; when everything has been seen it starts over */
    saw() { const r = this.round, k = r.scene || r.who, M = K.memory; if (k === K.END) return; if (!M.seen.includes(k)) M.seen.push(k); if (M.seen.length >= Object.keys(K.CAST).length + Object.keys(K.SCENES).length - 1) M.seen = [k]; M.keep(); }
    /* ---- special scenes (js/scenes/*.js): they take over the story for 10 to 20 seconds ---- */
    prepareSpecial(r) { // when something goes wrong the scene is simply skipped
      const next = (this.next = { ...r, ok: false }), w = this.app.world; this.app.cast.scene(r.scene).then(async (sc) => { next.mood = r.mood || sc.mood || 'taglagas'; if (w.prepareMood) await w.prepareMood(next.mood); next.special = sc; next.ok = true; this.app.cast.ahead(this.rounds[this.n + 2]); }).catch((e) => { console.warn('scene skipped: ' + r.scene, e); this.rounds.splice(this.n + 1, 1); this.prepare(); });
    }
    enterSpecial() {
      const a = this.app, g = a.girl, r = (this.round = this.next), sc = (this.special = r.special); this.saw(); for (const c of a.cast.all) c.root.visible = false; this.next = null; this.setMood(r.mood); this.calm(); a.zoom = 1; a.lens();
      this.gx = this.home; g.root.visible = g.hairRoot.visible = true; g.root.position.set(a.camX + this.gx, 0, 0); this.go('special'); sc.start(this); a.lens(); g.root.updateMatrixWorld(true); g.pose(); g.root.updateMatrixWorld(true); g.hairReset(); this.prepare();
    }
    endSpecial() { if (this.special) { this.special.stop(this); this.special = null; } this.big = 1; this.giant.scale.setScalar(1); this.giant.position.set(0, 0, 0); this.giant.updateMatrixWorld(true); this.app.ui.bubble(null); }
    /* Back to the start of any scene: normal time, normal girl, nothing in the air. */
    calm() { const a = this.app, g = a.girl; this.dusk = 0; this.slow = this.slowTo = 1; this.hold = 0; this.speed = RUN; a.camV = RUN; this.on = false; this.gag = 0; this.banner.root.visible = this.banner.cord.visible = false; this.dropShoe(); this.shoe.visible = false; this.shoeOn = 'foot'; g.leftShoe = g.rightShoe = true; g.w = { run: 1, sprint: 0, look: 0 }; g.face.smile = 0.55; g.face.shock = 0; this.drive = { look: 0, sprint: 0, speed: RUN, cam: RUN, zoom: 1, blow: 0 }; }
    /* Goes on to the next scene with a sweep. */
    sweepOn(kind) { if (!this.next) this.prepare(); this.sharp = this.app.level; const mood = this.next.end ? 'taglagas' : this.next.mood, l = SWEEPS[mood] || ['leaves']; this.sweep = { kind: kind || l[Math.floor(Math.random() * l.length)], t: 0 }; }

    setMood(name) { const a = this.app, w = a.world; if (w.setMood && (!w.mood || w.mood.name !== name || this.n)) { w.setMood(name, a.r, a, Math.floor(Math.random() * 1000)); a.lens(); } if (a.weather) a.weather.set(name, w.mood); }

    go(s) { this.state = s; this.s = 0; this.did = {}; }
    once(k, when = 0) { if (this.s >= when && !this.did[k]) { this.did[k] = true; return true; } return false; }
    launch(side, speed, dy = 0) {
      const a = this.app, b = this.who, ice = a.world.mood && a.world.mood.ice, land = b.kind === 'land', y = land ? (ice && this.wet ? K.WATER : b.lane.y) : b.lane.y + dy;
      b.slip = ice && this.wet ? 0.8 : 0; b.reset(a.camX + side * (this.wide + (side > 0 ? b.front : b.front) + 0.25), y, b.lane.z, -side); b.root.visible = this.on = true; b.go(speed);
    }
    gone(side) { const a = this.app, b = this.who, x = b.root.position.x - a.camX, W = a.halfW + 0.3; return side > 0 ? x - b.rear > W : x + b.rear < -W; }
    dropShoe() { if (this.shoe.parent !== this.app.world.scene) this.app.world.scene.attach(this.shoe); }
    hide() { this.on = false; this.who.root.visible = false; if (this.shoeOn === 'taken') this.shoe.visible = false; }

    /* A tap anywhere on the picture. */
    tap(x, y) { if (this.state === 'special' && this.special && this.special.tap) this.special.tap(x, y, this); }
    /* The visitor clicked the chaser. */
    click() {
      if (!this.on || !['pass', 'gag'].includes(this.state)) return; const a = this.app, b = this.who;
      this.banner.drop(b.velocity); if (b.name === 'bird') this.feathers.burst(b.root.position, 8, 1, b.velocity.x); else if (a.weather) a.weather.burst(a.world.mood && a.world.mood.snow ? 'snow' : 'dust', b.middle.getWorldPosition(this.a), 10); this.hold = 0.09;
      this.target.copy(a.girl.root.position); this.follow(); if (b.catches) { b.chase(this.target, this.offset); b.startle(); } else { b.startle(); b.chase(this.target, this.offset); } this.go('turn');
    }
    follow(far = 0) { const b = this.who; this.offset.set(-this.stay - far, b.kind === 'air' ? b.chaseY || b.lane.y : 0, b.kind === 'air' ? (b.name === 'bird' ? 0.2 : b.lane.z) : 0); }

    /* A foot of the chaser touches the ground. */
    stepped(x, y, z, k) {
      const a = this.app, w = a.world, big = this.view - 1; if (this.wet || y < -0.3) { w.ripple(x, z, 0.10 + 0.18 * k); if (a.weather) a.weather.splash(x, z, k, this.who.velocity.x); } else { w.step(x); if (a.weather) a.weather.puff(x, y, z, k); }
      if (big > 0.1 && this.on && Math.abs(x - a.camX) < a.halfW + 1) a.shake = Math.max(a.shake, 0.014 * big * k * 2);
    }

    update(real) {
      if (this.hold > 0) { this.hold -= real; real *= 0.06; }
      this.slow = damp(this.slow, this.slowTo, 10, real); this.slowTo = 1;
      const a = this.app, g = a.girl, b = this.who, dt = real * this.slow, W = a.halfW, P = a.portrait; this.t += dt; this.s += dt; const s = this.s, w = g.w;
      this.fade = this.fadeTo ? Math.min(this.fadeTo, smooth(0, 1.2, this.t)) : damp(this.fade, 0, 7, real);
      let look = 0, sprint = 0, speed = RUN, cam = RUN, zoom = this.on ? this.view : 1; const cx = b.root.position.x - a.camX, nose = cx + b.heading * b.front;

      switch (this.state) {
        case 'enter':
          this.gx = damp(this.gx, this.home, this.n ? 1.5 : 0.9, dt); if (s > (this.n ? 1.9 : 3.0)) { this.launch(1, b.pace ? b.pace.pass : 1.3, -0.05); this.go('pass'); }
          break;
        case 'pass': // it comes from the right, against her
          this.gx = damp(this.gx, this.home, 0.9, dt); if (b.kind === 'air') b.cruiseY = b.lane.y + 0.10 * Math.sin(s * 2.2); g.gaze[0] = damp(g.gaze[0], s > 0.5 && s < 2 ? 0.25 : 0, 5, dt); if (this.once('next', 0.8)) this.prepare();
          if (this.gone(-1)) { this.hide(); this.go('wait'); }
          break;
        case 'wait':
          zoom = this.view; if (s > 0.9) { const k = say().taglagas.karatula; this.launch(-1, RUN + 1.1 * this.view); this.banner.tie(k[Math.min(this.gag, k.length - 1)]); this.go('gag'); }
          break;
        case 'gag': { // nobody clicked: it comes back with a banner
          const last = this.gag >= say().taglagas.karatula.length - 1, u = clamp((cx + W) / (2 * W)), L = this.banner.L * this.view;
          b.go(RUN + lerp(1.5, P ? 0.62 : 0.80, Math.sin(Math.PI * clamp(u * 0.9 + 0.05))) * this.view); if (b.kind === 'air') b.cruiseY = b.lane.y + 0.07 * Math.sin(s * 2);
          if (!last && cx > W * 0.30 && this.once('act')) b.gag();
          if (last && nose > W * 0.62) { this.click(); break; }
          if (cx - b.rear > W + L + 0.4) { this.hide(); this.banner.root.visible = this.banner.cord.visible = false; this.gag++; this.go('wait'); }
          break;
        }
        case 'turn': // "ha?" ... it turns around, she hears it
          if (!this.next && s > 0.15) this.prepare(); // a quick tap must not delay the next scene
          { const out = clamp((-W * 0.55 - nose) / 0.5); cam = RUN - 1.75 * out * (this.gx < W * 0.42 ? 1 : 0); this.gx = Math.min(W * 0.48, this.gx + (this.speed - a.camV) * dt + (P ? 0.12 : 0.3) * this.view * dt); }
          if (this.once('look', 0.62)) g.time.look = 0.16;
          if (s > 0.62) { look = 1; speed = 2.05; }
          if (s > 1.75) this.go('panic');
          break;
        case 'panic': // she sprints, the slipper does not
          sprint = 1; speed = SPRINT; cam = lerp(RUN, 3.3, smooth(0, 0.8, s)); this.gx += (this.speed - a.camV) * dt * 0.8; this.gx = Math.min(this.gx, W * 0.55);
          if (this.shoeOn === 'foot' && s > 0.32) { const f = g.shoes.r.getWorldPosition(this.a); if (f.y > 0.20 || s > 0.9) this.throwShoe(f); }
          if (this.shoeOn === 'air' && this.shoeT > 0.16 && this.shoeT < this.shoeL * 0.92) this.slowTo = 0.30;
          if (this.shoeOn === 'taken' && s > this.grabbed + 0.35) this.go('chase');
          break;
        case 'chase': // both leave on the right
          sprint = 1; speed = SPRINT + 0.5; cam = 3.3 * (1 - smooth(0.2, 2.2, s)); this.gx += (this.speed - a.camV) * dt; if (this.once('yell', P ? 0.9 : 1.2)) a.ui.yell(this.shout());
          if (this.gx > W + 1.1) g.root.visible = g.hairRoot.visible = false; if (this.gone(1)) this.hide();
          if ((!this.on && !g.root.visible && s > 2.6) || s > 6) { this.hide(); g.root.visible = g.hairRoot.visible = false; a.ui.yell(null); this.go('quiet'); }
          break;
        case 'quiet': // only wind for one breath, then the message. The chaser keeps looking for her.
          cam = 0; zoom = this.view; if (this.once('say', 0.6)) a.ui.say(this.words(), say().taglagas.isara, () => this.leave());
          if (this.once('back', 2.2)) this.search(1);
          if (this.on) { if (b.kind === 'air') b.cruiseY = b.lane.y - 0.08 + 0.10 * Math.sin(s * 1.7); if (this.gone(this.dir)) { this.hide(); this.rest = s + 2.0; } } else if (this.did.back && s > this.rest) this.search(-this.side);
          break;
        case 'special': { // the scene sets this.drive (speeds, camera) and moves gx itself; it returns true when it is over
          const D = this.drive; if (this.special && !this.sweep && this.special.update(dt, this)) this.sweepOn(this.special.sweep); else if (this.special && this.sweep) this.special.update(dt, this);
          ({ look, sprint, speed, cam, zoom } = D); break; }
        case 'leave': cam = 0; zoom = this.view; if (this.on) b.go(Math.min(6, 2 + s * 7)); break; // it dashes after her and the next mood follows it
        case 'done': cam = 0; zoom = 1; break;
        case 'again': cam = 0; if (this.special) { this.special.update(dt, this); zoom = this.drive.zoom; } if (s > 0.7 && this.again) { const [r, c] = this.again; this.again = null; this.start(r, c); return; } break;
      }

      // the sweep over the glass; in the middle everything is covered and changes
      let blow = 0;
      if (this.sweep) {
        const q = this.sweep; q.t += real / SWEEP; if (!q.done && q.t >= 0.5) { if (this.next && this.next.ok) { q.done = true; q.t = Math.max(0.5, Math.min(q.t, 0.52)); this.change(); return; } q.t = 0.5; } blow = Math.sin(Math.PI * clamp(q.t)); this.sweeps.set(q.kind, clamp(q.t), real, a.cam.aspect);
        if (q.t >= 1) { this.sweep = null; this.sweeps.set(q.kind, 0, real, a.cam.aspect); if (this.state === 'done') this.finish(); else if (this.special && this.special.ready) this.special.ready(this); if (a.level > this.sharp) a.setLevel(this.sharp); a.rise(); }
      }
      if (Math.abs(a.zoom - zoom) > 0.0005) a.zoom = this.sweep && this.state !== 'leave' ? zoom : damp(a.zoom, zoom, 1.7, dt);

      // the girl
      if (g.root.visible) {
        w.look = damp(w.look, look, 9, dt); w.sprint = damp(w.sprint, sprint, 6, dt); const sit = this.special && this.drive.sit ? 1 : 0; if (sit || w.sit) w.sit = sit; w.run = sit ? 0 : Math.max(0, 1 - w.look - w.sprint); if (sit) w.look = w.sprint = 0;
        const mix = this.special && this.drive.mix; let run = null; if (mix) { // extra poses blended over the running
          const B = (this.mixB = this.mixB || { look: w.look, sprint: w.sprint }); B.look = damp(B.look, look, 9, dt); B.sprint = damp(B.sprint, sprint, 6, dt); let r = 1; for (const k in mix) { w[k] = mix[k]; r -= mix[k]; } r = Math.max(0, r); const R = Math.max(0, 1 - B.look - B.sprint); w.look = B.look * r; w.sprint = B.sprint * r; w.run = R * r; run = r < 0.02 ? 0 : g.clips.run.speed * R + g.clips.sprint.speed * B.sprint + g.clips.look.speed * B.look; } else this.mixB = null;
        g.face.shock = damp(g.face.shock, look ? 1 : sprint ? 0.55 : 0, 10, dt); g.face.smile = (this.state === 'special' && this.drive.smile !== undefined ? this.drive.smile : 0.55) * (1 - g.face.shock); g.face.breath = 0.5 + 0.4 * Math.sin(this.t * 7);
        this.speed = damp(this.speed, speed, 3, dt); g.rate = this.speed / (g.clips.run.speed * w.run + g.clips.sprint.speed * w.sprint + g.clips.look.speed * w.look); if (sit || run === 0) g.rate = this.drive.calm || 1; else if (run) g.rate = this.speed / run;
      }
      a.camV = damp(a.camV, cam, cam === 0 ? 2.5 : this.state === 'turn' ? 7 : 3, dt); a.camX += a.camV * dt;
      this.wind = lerp(-1.0 - 0.7 * Math.sin(this.t * 0.8), 3.5, blow); a.world.windK.value = 1 + 0.35 * Math.sin(this.t * 0.8) + blow * 1.2;
      if (g.root.visible) {
        g.root.position.x = a.camX + this.gx; this.giant.scale.setScalar(1); this.giant.position.set(0, 0, 0); this.giant.updateMatrixWorld(true); g.wind.set(Math.min(1, this.wind) * 0.9, 0, 0.12); g.update(dt);
        for (const f of ['foot_l', 'foot_r']) { const y = g.bone[f].getWorldPosition(this.a).y; if (y < 0.085 && this[f] > 0.085) { a.world.step(this.a.x + 0.06); if (a.weather) a.weather.puff(this.a.x + 0.06, 0, this.a.z, 0.35); } this[f] = y; }
        if (a.weather && (this.puffT = (this.puffT || 0) - dt) < 0) { this.puffT = sprint ? 0.55 : 0.95; g.bone.head.getWorldPosition(this.a); this.a.x += 0.13; this.a.y += 0.03; a.weather.breath(this.a, 1); }
        if (!(b.catches && this.shoeOn === 'bounce' && this.shoeT > 0.22)) this.target.copy(g.root.position);
        if (b.catches && ['panic', 'chase'].includes(this.state)) b.chase(this.target, this.offset);
        if (this.state === 'chase') { this.follow(b.name === 'bird' ? -0.2 : 0.1); if (b.name === 'bird') this.offset.y = 1.45 + 0.08 * Math.sin(this.t * 7); }
      } else if (this.state === 'chase') this.target.set(a.camX + W + 6 * this.view, 0, 0);

      if (this.big !== 1) { const S = this.big; this.giant.scale.setScalar(S); this.giant.position.set(g.root.position.x * (1 - S), 0, 0); this.giant.updateMatrixWorld(true); }
      if (this.on) { this.air.set(this.wind, 0, 0); b.update(dt, this.air); b.root.updateMatrixWorld(true); }
      this.moveShoe(dt); this.banner.update(dt, b, b.heading >= 0 ? 1 : -1, b.kind === 'land' ? 1.62 + 0.12 * this.view : 0); this.feathers.update(dt, this.wind); if (a.weather) a.weather.update(dt, a, this.wind);
      const on = this.on && (this.state === 'pass' || this.state === 'gag'); if (on) { const [x, y, m] = a.toScreen(b.middle.getWorldPosition(this.a)); a.ui.placeBird(x, y, Math.max(58, (b.hitRadius || 0.3) * m), true); } else a.ui.placeBird(0, 0, 0, false);
    }
    search(side) { this.side = side; this.dir = -side; this.launch(side, this.who.pace ? this.who.pace.look : 1.25, -0.08); this.shoe.visible = true; } // walks past with the slipper, looking for her

    /* ---- the slipper ---- */
    throwShoe(from) {
      const b = this.who, L = (this.shoeL = 0.80); this.app.girl.rightShoe = false; this.shoeOn = 'air'; this.shoeT = 0; this.dropShoe(); this.shoe.visible = true; this.shoe.position.copy(from); this.shoe.rotation.set(0, 0, 0.4); this.shoe.scale.setScalar(1); this.spin = 11;
      this.aim = (this.aim || new V3()).copy(b.snout.getWorldPosition(this.b)).addScaledVector(b.velocity, L); this.from.copy(from);
    }
    moveShoe(dt) {
      const b = this.who, o = this.shoe; if (this.shoeOn !== 'air' && this.shoeOn !== 'bounce') { if (this.shoeOn === 'taken') { const k = b.name === 'bird' ? 1 : 0.45; o.rotation.z = -1.25 + k * (0.35 * Math.sin(this.t * 9) - clamp(b.velocity.x * 0.04, -0.3, 0.3)); o.rotation.x = k * 0.25 * Math.sin(this.t * 6.1); } return; }
      this.shoeT += dt; o.rotation.z += this.spin * dt; o.rotation.x += this.spin * 0.23 * dt;
      if (this.shoeOn === 'air') { // a real throw that ends exactly on its nose
        const u = Math.min(1, this.shoeT / this.shoeL), now = b.snout.getWorldPosition(this.b); this.aim.lerp(now.addScaledVector(b.velocity, this.shoeL - Math.min(this.shoeT, this.shoeL)), Math.min(1, dt * 14)); o.position.lerpVectors(this.from, this.aim, u); o.position.y += 0.5 * G * this.shoeL * this.shoeL * u * (1 - u); if (u >= 1) this.bonk();
      } else if (b.catches) { // the bird dives after it
        this.shoeV.y -= G * dt; o.position.addScaledVector(this.shoeV, dt); if (this.shoeT > 0.22) { this.target.copy(o.position); this.offset.set(0.10, 0.14, 0); const d = b.feet.getWorldPosition(this.b).distanceTo(o.position); if (d < 0.17 || this.shoeT > 0.75) this.grab(); }
      } else { // it bounces up and lands where the animal can hold it
        const u = Math.min(1, this.shoeT / 0.62), to = b.hold.getWorldPosition(this.b); o.position.lerpVectors(this.from, to, u * u * (3 - 2 * u)); this.from.x += b.velocity.x * dt; o.position.y += 4 * (0.38 + 0.2 * this.view) * u * (1 - u); if (u >= 1) this.grab();
      }
    }
    bonk() { // tok!
      const b = this.who; this.shoeOn = 'bounce'; this.shoeT = 0; this.from.copy(this.shoe.position); this.shoeV.set(Math.max(b.velocity.x, 3.2) + 0.35, 2.5, 0); this.spin = -9; b.bonk(); this.hold = 0.08; this.app.shake = 0.03;
      if (b.name === 'bird') { this.shoe.position.copy(b.root.position).add(this.a.set(0.12, 0.06, 0.05)); b.velocity.x -= 0.8; b.velocity.y -= 1.2; this.feathers.burst(b.root.position, 12, 1.2, b.velocity.x); }
    }
    grab() { const b = this.who; this.shoeOn = 'taken'; this.grabbed = this.s; b.root.updateMatrixWorld(true); b.hold.add(this.shoe); this.shoe.position.set(0, -0.085, 0); this.shoe.rotation.set(0, 0, -1.25); this.shoe.scale.setScalar(1 / (b.hold.getWorldScale(this.a).x || 1)); b.caught(); this.follow(); }

    /* ---- to the next round ---- */
    leave() {
      const a = this.app, b = this.who; a.ui.hide(); if (!this.on || b.heading < 0) this.launch(-1, 3.5, 0.1); this.shoe.visible = true; this.sharp = a.level; if (!this.next) this.prepare();
      const mood = this.next.end ? 'taglagas' : this.next.mood, l = SWEEPS[mood] || ['leaves']; this.sweep = { kind: l[Math.floor(Math.random() * l.length)], t: 0 }; this.go('leave');
    }
    change() {
      const a = this.app; if (a.weather) a.weather.clear(); if (this.special) { this.endSpecial(); this.calm(); } if (!this.next.end) { this.n++; this.next.scene ? this.enterSpecial() : this.enter(); return; }
      this.hide(); this.setMood('taglagas'); this.dusk = 1; a.zoom = 1; a.lens(); this.dropShoe(); this.shoe.visible = true; this.shoeOn = 'floor'; this.shoe.scale.setScalar(1); this.shoe.position.set(a.camX + (a.portrait ? 0.35 : 0.9), 0.021, 0.32); this.shoe.rotation.set(0, 0.7, 0); a.girl.root.position.x = this.shoe.position.x; this.go('done');
    }
    finish() { this.app.ui.ending(say().susunod.mensahe, say().susunod.ulit, () => this.replay()); }
    /* "Ulitin": fade out, a new order of animals and moods, and it starts again */
    replay() { const a = this.app; this.fadeTo = 0; this.go('again'); const r = a.cast.plan(false, this.round); a.cast.first(r).then((c) => (this.again = [r, c])); }
  }
  /* moves the starting point a little so that a lamp post stands x metres from the middle of the picture (they stand every 8.5 m) */
  K.lampAt = (app, x) => { app.camX = Math.round((app.camX + x - 3) / 8.5) * 8.5 + 3 - x; };
  K.Story = Story;
})((window.Kwento = window.Kwento || {}));
