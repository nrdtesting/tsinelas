/* Extra moves for the girl, laid over her normal running: reaching with an arm, holding things. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, Q = T.Quaternion, a = new V3(), b = new V3(), c = new V3(), u = new V3(), v = new V3(), ax = new V3(), q = new Q(), p = new Q(), r = new Q();
  /* turns a bone by a rotation given in world directions */
  const spin = (bone, rot) => { bone.parent.getWorldQuaternion(p); r.copy(p).invert().multiply(rot).multiply(p); bone.quaternion.premultiply(r); bone.updateMatrixWorld(true); };
  const angle = (x, y) => Math.acos(K.clamp(x.dot(y) / ((x.length() * y.length()) || 1), -1, 1));
  K.Moves = {
    /* Puts a hand (or foot) on a point in the world. w 0-1 = how much. upper, lower, end = the three bones. bend = where the elbow or knee points */
    limb(upper, lower, end, to, w = 1, bend = null) {
      if (w <= 0.001) return; const q0 = upper.quaternion.clone(), q1 = lower.quaternion.clone(); a.setFromMatrixPosition(upper.matrixWorld); b.setFromMatrixPosition(lower.matrixWorld); c.setFromMatrixPosition(end.matrixWorld);
      const l1 = a.distanceTo(b), l2 = b.distanceTo(c), d = K.clamp(a.distanceTo(to), 0.06, (l1 + l2) * 0.995); u.copy(c).sub(a); v.copy(b).sub(a); ax.crossVectors(u, v); if (ax.lengthSq() < 1e-9) ax.set(0, 0, 1); ax.normalize();
      const A0 = angle(u, v), A1 = Math.acos(K.clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1)); u.copy(a).sub(b); v.copy(c).sub(b); const B0 = angle(u, v), B1 = Math.acos(K.clamp((l1 * l1 + l2 * l2 - d * d) / (2 * l1 * l2), -1, 1));
      spin(upper, q.setFromAxisAngle(ax, A1 - A0)); spin(lower, q.setFromAxisAngle(ax, B1 - B0)); c.setFromMatrixPosition(end.matrixWorld); u.copy(c).sub(a).normalize(); v.copy(to).sub(a).normalize(); spin(upper, q.setFromUnitVectors(u, v));
      if (bend) { b.setFromMatrixPosition(lower.matrixWorld); ax.copy(to).sub(a).normalize(); u.copy(b).sub(a).projectOnPlane(ax).normalize(); v.copy(bend).projectOnPlane(ax).normalize(); if (u.lengthSq() > 0.1 && v.lengthSq() > 0.1) { let g = angle(u, v); if (c.crossVectors(u, v).dot(ax) < 0) g = -g; spin(upper, q.setFromAxisAngle(ax, g)); } }
      if (w < 1) { upper.quaternion.slerpQuaternions(q0, upper.quaternion.clone(), w); lower.quaternion.slerpQuaternions(q1, lower.quaternion.clone(), w); upper.updateMatrixWorld(true); }
    },
    arm(g, side, to, w, bend) { this.limb(g.bone['upperarm_' + side], g.bone['lowerarm_' + side], g.bone['hand_' + side], to, w, bend); },
    /* turns a bone around a direction in the world */
    turn(bone, axis, ang) { spin(bone, q.setFromAxisAngle(ax.copy(axis).normalize(), ang)); },
    /* lays a hand flat: fingers point along dir, the back of the hand looks along up */
    flat(g, side, dir, up, w = 1) {
      const H = g.bone['hand_' + side], B = (this.B = this.B || [new T.Matrix4(), new T.Matrix4(), new V3(), new V3(), new V3()]), [m0, m1, f, n, s] = B, at = (nm, o) => o.setFromMatrixPosition(g.bone[nm + side].matrixWorld); at('hand_', a); at('middle_01_', f).sub(a).normalize(); at('index_01_', u).sub(a); at('pinky_01_', v).sub(a); n.crossVectors(u, v).multiplyScalar(side === 'l' ? 1 : -1); n.addScaledVector(f, -n.dot(f)).normalize(); m0.makeBasis(f, n, s.crossVectors(f, n));
      f.copy(dir).normalize(); n.copy(up).addScaledVector(f, -f.dot(up)).normalize(); m1.makeBasis(f, n, s.crossVectors(f, n)); q.setFromRotationMatrix(m1.multiply(m0.transpose())); if (w < 1) q.slerp(new Q(), 1 - w);
      // half of the twist already happens in the lower arm, like in a real arm
      const L = g.bone['lowerarm_' + side]; b.setFromMatrixPosition(L.matrixWorld); ax.copy(a).sub(b).normalize(); const tw = 2 * Math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w), t = tw > Math.PI ? tw - 2 * Math.PI : tw < -Math.PI ? tw + 2 * Math.PI : tw, full = q.clone(), half = new Q().setFromAxisAngle(ax, t * 0.55); spin(L, half); spin(H, full.multiply(half.invert()));
    },
    /* the middle of the palm, in the world */
    palm(g, side, out) { a.setFromMatrixPosition(g.bone['hand_' + side].matrixWorld); b.setFromMatrixPosition(g.bone['middle_01_' + side].matrixWorld); return out.copy(b).sub(a).multiplyScalar(0.92).add(a); },
    /* closes the fingers: k 0 = as they are, 1 = fist */
    grip(g, side, k) {
      const S = (g.curl = g.curl || {}); if (!S[side]) { const at = (n) => new V3().setFromMatrixPosition(g.restWorld[n + '_' + side]), across = at('index_01').sub(at('pinky_01')).normalize().multiplyScalar(side === 'l' ? -1 : 1); S[side] = []; for (const f of ['index', 'middle', 'ring', 'pinky']) for (let i = 1; i < 4; i++) { const n = `${f}_0${i}_${side}`; S[side].push([g.bone[n], across.clone().transformDirection(g.restWorld[n].clone().invert()), i === 1 ? 1.0 : 1.25]); } }
      for (const [o, x, m] of S[side]) o.quaternion.multiply(q.setFromAxisAngle(x, m * k)); g.bone['hand_' + side].updateMatrixWorld(true);
    },
  };
})((window.Kwento = window.Kwento || {}));
