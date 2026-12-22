/* An animal from Blender: skin, bones and recorded movements, unpacked for the website. Every chaser uses this. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, Q = T.Quaternion;
  K.Rig = class {
    /* d = window.DATA.<animal>; pictures are in this.pic (names ending in N or R are data, not colour) */
    static async load(d) { const r = new K.Rig(), get = K.unpack(d); r.pic = {}; await Promise.all(Object.keys(d.pics || {}).map(async (n) => { r.pic[n] = await K.picture(d.pics[n], { data: /[NR]$/.test(n), aniso: 8 }); })); r.build(d.h, get); return r; }
    build(h, get) {
      this.root = new T.Group(); // faces +X, Y is up, metres. Turn it with root.rotation.y (0 = right, PI = left)
      const turn = new T.Group(), z = (this.zup = new T.Group()); turn.rotation.y = Math.PI / 2; z.rotation.x = -Math.PI / 2; turn.add(z); this.root.add(turn); this.h = h; this.get = get;
      const world = h.bones.map((b) => new T.Matrix4().set(...b.m)); this.bone = {}; this.rest = {}; this.index = {};
      this.bones = h.bones.map((b, i) => { const o = new T.Bone(); o.name = b.name; (b.parent < 0 ? world[i].clone() : world[b.parent].clone().invert().multiply(world[i])).decompose(o.position, o.quaternion, o.scale); o.userData = { q: o.quaternion.clone(), p: o.position.clone() }; this.bone[b.name] = o; this.rest[b.name] = world[i]; this.index[b.name] = i; return o; });
      h.bones.forEach((b, i) => (b.parent < 0 ? z : this.bones[b.parent]).add(this.bones[i])); z.updateMatrixWorld(true); this.skeleton = new T.Skeleton(this.bones, world.map((m) => m.clone().invert()));
      this.clips = {}; this.w = {}; this.time = {}; for (const k in h.clips) { const c = h.clips[k]; this.clips[k] = { ...c, q: get(c.q), p: get(c.p), length: (c.frames - 1) / c.fps }; this.w[k] = 0; this.time[k] = 0; } // time is in seconds
      const n = this.bones.length; this.sq = new Float32Array(n * 4); this.sp = new Float32Array(n * 3); this.ax = {}; this.q = new Q(); this.v = new V3();
    }
    /* material -> skinned mesh. name = the Blender object's name */
    mesh(name, material) {
      const m = this.h.meshes[name], get = this.get, g = new T.BufferGeometry(), f = (r, k) => Float32Array.from(get(r), (x) => x / k);
      g.setAttribute('position', new T.BufferAttribute(f(m.pos, m.unit), 3)); g.setAttribute('normal', new T.BufferAttribute(f(m.nrm, 127), 3)); g.setAttribute('uv', new T.BufferAttribute(f(m.uv, 16000), 2));
      if (m.col) g.setAttribute('color', new T.BufferAttribute(get(m.col).slice(), 3, true)); g.setAttribute('skinIndex', new T.BufferAttribute(get(m.joint).slice(), 4)); g.setAttribute('skinWeight', new T.BufferAttribute(get(m.weight).slice(), 4, true)); g.setIndex(new T.BufferAttribute(get(m.idx).slice(), 1));
      if (m.morph) { g.morphTargetsRelative = true; const names = Object.keys(m.morph); g.morphAttributes.position = names.map((k) => new T.BufferAttribute(f(m.morph[k], 50000), 3)); g.userData.morph = names; }
      const o = new T.SkinnedMesh(g, material); o.name = name; o.bind(this.skeleton, new T.Matrix4()); o.frustumCulled = false; o.castShadow = o.receiveShadow = true; this.zup.add(o); return o;
    }
    /* Mixes all clips by their weight w[name] at time[name]. You move the times yourself. */
    pose() {
      const n = this.bones.length, A = this.sq, P = this.sp; A.fill(0); P.fill(0); let tot = 0; for (const k in this.w) tot += this.w[k]; if (tot < 1e-5) { for (const b of this.bones) { b.quaternion.copy(b.userData.q); b.position.copy(b.userData.p); } return; }
      for (const k in this.w) {
        const w = this.w[k] / tot; if (w < 0.0005) continue; const c = this.clips[k], L = c.frames - 1; let f = this.time[k] * c.fps; f = c.loop ? ((f % L) + L) % L : K.clamp(f, 0, L); const a = Math.min(L - 1, Math.floor(f)), t = f - a, a4 = a * n * 4, b4 = a4 + n * 4, a3 = a * n * 3, b3 = a3 + n * 3;
        for (let i = 0; i < n * 4; i += 4) { const x = c.q[a4 + i] * (1 - t) + c.q[b4 + i] * t, y = c.q[a4 + i + 1] * (1 - t) + c.q[b4 + i + 1] * t, z = c.q[a4 + i + 2] * (1 - t) + c.q[b4 + i + 2] * t, W = c.q[a4 + i + 3] * (1 - t) + c.q[b4 + i + 3] * t, g = (A[i] * x + A[i + 1] * y + A[i + 2] * z + A[i + 3] * W < 0 ? -w : w) / 32767; A[i] += x * g; A[i + 1] += y * g; A[i + 2] += z * g; A[i + 3] += W * g; }
        for (let i = 0; i < n * 3; i++) P[i] += (c.p[a3 + i] * (1 - t) + c.p[b3 + i] * t) * w * c.unit;
      }
      for (let i = 0; i < n; i++) { const b = this.bones[i]; this.q.set(A[i * 4], A[i * 4 + 1], A[i * 4 + 2], A[i * 4 + 3]).normalize(); b.quaternion.copy(b.userData.q).multiply(this.q); this.v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyQuaternion(b.userData.q); b.position.copy(b.userData.p).add(this.v); }
    }
    /* Turn one bone a little more, on top of pose(). Radians. pitch + = nose down, yaw + = to the animal's left, roll + = towards its right side */
    turn(name, pitch = 0, yaw = 0, roll = 0) {
      const b = this.bone[name], A = (this.ax[name] = this.ax[name] || [[1, 0, 0], [0, 0, 1], [0, -1, 0]].map((a) => new V3(...a).transformDirection(this.rest[name].clone().invert())));
      if (yaw) b.quaternion.multiply(this.q.setFromAxisAngle(A[1], yaw)); if (pitch) b.quaternion.multiply(this.q.setFromAxisAngle(A[0], pitch)); if (roll) b.quaternion.multiply(this.q.setFromAxisAngle(A[2], roll));
    }
    /* An empty object that rides on a bone. at = [x,y,z] in Blender coordinates of the rest pose. Its +X is the animal's front and +Y is up (rest pose). */
    anchor(boneName, at) { const o = new T.Object3D(), m = new T.Matrix4().makeBasis(new V3(0, -1, 0), new V3(0, 0, 1), new V3(-1, 0, 0)).setPosition(...at).premultiply(this.rest[boneName].clone().invert()); m.decompose(o.position, o.quaternion, o.scale); this.bone[boneName].add(o); return o; }
  };
})((window.Kwento = window.Kwento || {}));
