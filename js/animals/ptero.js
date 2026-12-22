/* The pterosaur (Pteranodon). Body and bones come from Blender; the wing skin, the flying and all acts are made live here.
   Wing skin is stretched between the arm, one giant finger, the side of the body and the ankle, like the real animal. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, Q = T.Quaternion, PI = Math.PI, TAU = 2 * PI, RAD = PI / 180, { clamp, lerp, smooth } = K;
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
  const wave = (t, s) => 0.5 * Math.sin(t + s * 5.1) + 0.32 * Math.sin(t * 2.33 + s * 9.7) + 0.18 * Math.sin(t * 5.1 + s * 3.3); // calm wobble that never repeats
  const spring = (o, to, w, dt) => { const y = o.x - to, c = o.v + w * y, e = Math.exp(-w * dt); o.x = to + (y + c * dt) * e; o.v = (o.v - c * w * dt) * e; return o.x; }; // never overshoots
  const bounce = (o, to, w, d, dt) => { const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { o.v += (-2 * d * w * o.v - w * w * (o.x - to)) * h; o.x += o.v * h; } return o.x; }; // swings a little past its goal
  const bell = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));
  const WATER = -0.46, FLIP = new Q().setFromAxisAngle(new V3(0, 0, 1), PI);

  /* ---- wing skin: rest pose in Blender metres (x = its left, -y = front, z = up), the same numbers as in src/shape.py ---- */
  const V = (x, f, z) => [x, -f, z];
  const JOINT = { shoulder: V(0.080, 0.112, 0.050), elbow: V(0.205, 0.050, 0.066), wrist: V(0.398, 0.135, 0.062), knuckle: V(0.722, 0.190, 0.058), f1: V(1.082, 0.105, 0.058), f2: V(1.372, -0.052, 0.058), f3: V(1.560, -0.192, 0.058), tip: V(1.655, -0.292, 0.058), ankle: V(0.134, -0.535, 0.006) };
  const LEAD = [['body', V(0.062, 0.105, 0.035)], ['hum', JOINT.elbow], ['fore', JOINT.wrist], ['meta', JOINT.knuckle], ['fing1', JOINT.f1], ['fing2', JOINT.f2], ['fing3', JOINT.f3], ['fing4', JOINT.tip]], UJ = [0, 0.10, 0.235, 0.43, 0.655, 0.84, 0.945, 1];
  const ROOT = [['body', V(0.062, 0.105, 0.035)], ['body', V(0.078, 0.010, 0.030)], ['hip', V(0.060, -0.110, 0.026)], ['thigh', V(0.056, -0.205, 0.012)], ['shin', V(0.092, -0.330, -0.012)], ['shin', JOINT.ankle]], RJ = [0, 0.17, 0.37, 0.52, 0.72, 1];
  const EXTRA = [['body', V(0.042, 0.165, 0.040)], ['pter', V(0.283, 0.178, 0.050)], ['hum', JOINT.shoulder], ['hip', V(0.010, -0.232, 0.022)], ['tail', V(0.004, -0.275, 0.028)]];
  const NU = 34, NV = 9, PA = 11, PB = 4, UA = 7, UB = 4;

  class Skin {
    constructor(rig, material) {
      this.rig = rig; const span = (list) => ['l', 'r'].map((s) => list.map(([b, p]) => { const n = rig.bone[b + '_' + s] ? b + '_' + s : b; return { bone: rig.bone[n], at: new V3(s === 'l' ? p[0] : -p[0], p[1], p[2]).applyMatrix4(rig.rest[n].clone().invert()) }; }));
      this.lead = span(LEAD); this.root = span(ROOT); this.extra = span(EXTRA); this.L = new Float64Array(24); this.R = new Float64Array(18); this.X = new Float64Array(15); this.inv = new T.Matrix4(); this.v = new V3(); this.m = new T.Matrix4();
      // columns: some between every two joints
      const cut = [3, 4, 6, 7, 6, 4, 3], us = [0]; cut.forEach((n, k) => { for (let i = 1; i <= n; i++) us.push(lerp(UJ[k], UJ[k + 1], i / n)); }); this.us = us;
      const hat = (u, J) => { const o = new Array(J.length).fill(0); let k = 0; while (k < J.length - 2 && u > J[k + 1]) k++; const t = clamp((u - J[k]) / (J[k + 1] - J[k])); o[k] = 1 - t; o[k + 1] = t; return o; };
      const soft = (u, J, w) => { const o = new Array(J.length).fill(0), s = w * Math.pow(Math.max(0, Math.sin(PI * u)), 0.6); let sum = 0; for (let k = -6; k <= 6; k++) { const g = Math.exp(-k * k / 12); sum += g; hat(clamp(u + s * k / 3), J).forEach((x, i) => (o[i] += x * g)); } return o.map((x) => x / sum); };
      this.wS = Float32Array.from(us.flatMap((u) => hat(u, UJ))); this.wB = Float32Array.from(us.flatMap((u) => soft(u, UJ, 0.10))); this.wR = Float32Array.from(Array.from({ length: NV }, (_, j) => soft(j / (NV - 1), RJ, 0.10)).flat());
      this.line = us.map((u) => Math.pow(u, 0.92)); this.pull = us.map((u) => 0.40 * Math.pow(Math.max(0, Math.sin(PI * Math.pow(u, 0.80))), 0.8)); this.env = us.map((u) => Math.pow(Math.max(0, Math.sin(PI * Math.pow(u, 0.72))), 0.7));
      this.C = new Float32Array(NU * 16); // per column: smooth front point, sharp front point, rear point, way of the bulge
      const P = NU * NV, A = PA * PB, B = UA * UB; this.each = P + A + B; const n = this.each * 2, uv = new Float32Array(n * 2), I = []; this.pos = new Float32Array(n * 3); this.nrm = new Float32Array(n * 3);
      for (let s = 0; s < 2; s++) {
        const grid = (o, a, b, U, W, flip) => { for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const k = o + i * b + j; uv[k * 2] = U(i, j); uv[k * 2 + 1] = 1 - W(i, j); if (i && j) { const p = k - b - 1, q = k - 1, r = k, t = k - b; if ((s === 0) !== flip) I.push(p, q, r, p, r, t); else I.push(p, r, q, p, t, r); } } };
        const o = s * this.each; grid(o, NU, NV, (i) => us[i], (i, j) => (0.004 + 0.992 * j / (NV - 1)) * 0.64, false); grid(o + P, PA, PB, (i) => 0.30 * i / (PA - 1), (i, j) => 0.655 + 0.15 * j / (PB - 1), true); grid(o + P + A, UA, UB, (i) => 0.25 * i / (UA - 1), (i, j) => 0.835 + 0.15 * j / (UB - 1), true);
      }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('normal', new T.BufferAttribute(this.nrm, 3).setUsage(T.DynamicDrawUsage)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(I);
      this.mesh = new T.Mesh(g, material); this.mesh.name = 'wings'; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; rig.zup.add(this.mesh);
    }
    fetch(list, out) { const v = this.v; for (let i = 0; i < list.length; i++) { v.copy(list[i].at).applyMatrix4(this.m.multiplyMatrices(this.inv, list[i].bone.matrixWorld)); out[i * 3] = v.x; out[i * 3 + 1] = v.y; out[i * 3 + 2] = v.z; } }
    /* load[s]: how hard the air pushes from below, slack[s]: how loose the skin hangs */
    update(t, load, slack, windy, folded = 0) {
      const { L, R, X, C, wS, wB, wR, pos, nrm, us } = this; this.inv.copy(this.rig.zup.matrixWorld).invert();
      for (let s = 0; s < 2; s++) {
        this.fetch(this.lead[s], L); this.fetch(this.root[s], R); this.fetch(this.extra[s], X); const o = s * this.each, sg = s ? -1 : 1, ld = load[s], sl = slack[s], ax = R[15], ay = R[16], az = R[17], tx = L[21], ty = L[22], tz = L[23];
        for (let i = 0; i < NU; i++) { let a = 0, b = 0, c = 0, d = 0, e = 0, f = 0; for (let k = 0; k < 8; k++) { const p = wB[i * 8 + k], q = wS[i * 8 + k], k3 = k * 3; a += p * L[k3]; b += p * L[k3 + 1]; c += p * L[k3 + 2]; d += q * L[k3]; e += q * L[k3 + 1]; f += q * L[k3 + 2]; } const m = this.line[i], q = lerp(this.pull[i] * (1 - 0.18 * sl), smooth(0, 0.16, us[i]) * (0.90 - 0.36 * smooth(0.40, 0.62, us[i])), folded), x = ax + (tx - ax) * m, y = ay + (ty - ay) * m, z = az + (tz - az) * m, w = i * 16; C[w] = a; C[w + 1] = b; C[w + 2] = c; C[w + 3] = d; C[w + 4] = e; C[w + 5] = f; C[w + 6] = x + (a - x) * q; C[w + 7] = y + (b - y) * q; C[w + 8] = z + (c - z) * q; }
        for (let i = 0; i < NU; i++) { // the way the skin bulges = square to the wing here
          const w = i * 16, p = Math.max(0, i - 2) * 16, q = Math.min(NU - 1, i + 2) * 16, ux = C[q] - C[p], uy = C[q + 1] - C[p + 1], uz = C[q + 2] - C[p + 2], vx = C[w + 6] - C[w], vy = C[w + 7] - C[w + 1], vz = C[w + 8] - C[w + 2]; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = sg / (Math.hypot(nx, ny, nz) || 1); C[w + 9] = nx * l; C[w + 10] = ny * l; C[w + 11] = nz * l; C[w + 12] = Math.hypot(vx, vy, vz) * this.env[i];
        }
        const sx = R[0], sy = R[1], sz = R[2], flut = 0.0035 + 0.006 * windy + 0.016 * sl;
        for (let i = 0; i < NU; i++) {
          const w = i * 16, u = us[i], u1 = folded ? Math.pow(1 - u, 1 + 8 * folded) : 1 - u, ch = C[w + 12] * (1 - 0.6 * folded);
          for (let j = 0; j < NV; j++) {
            const v = j / (NV - 1), v1 = 1 - v, sh = v1 * v1 * v1, r = j * 6; let rx = 0, ry = 0, rz = 0; for (let k = 0; k < 6; k++) { const q = wR[r + k]; rx += q * R[k * 3]; ry += q * R[k * 3 + 1]; rz += q * R[k * 3 + 2]; }
            const arch = Math.sin(PI * Math.pow(v, 0.72)), up = ch * (ld * (0.150 * arch + 0.10 * v * v) - sl * 0.10 * arch) + flut * this.env[i] * v * (Math.sin(7.5 * v + 15 * u - t * 31 + s) * (0.35 + v) + 0.7 * Math.sin(4 * v - 23 * u - t * 23 + s * 2)) * (0.4 + 0.6 * v), k = (o + i * NV + j) * 3;
            for (let c = 0; c < 3; c++) { const S = c ? (c > 1 ? sz : sy) : sx, A = c ? (c > 1 ? az : ay) : ax, rr = c ? (c > 1 ? rz : ry) : rx, f = C[w + c] + (C[w + 3 + c] - C[w + c]) * sh; pos[k + c] = v1 * f + v * C[w + 6 + c] + u1 * (rr - v1 * S - v * A) + C[w + 9 + c] * up; }
          }
        }
        this.normals(o, NU, NV, sg);
        // the small skin in front of the elbow, held open by its rod bone
        const a = o + NU * NV; for (let i = 0; i < PA; i++) { const u = i / (PA - 1), k = Math.min(1, u / 0.62), k2 = clamp((u - 0.62) / 0.38), e = clamp(u / 0.40), e2 = clamp((u - 0.40) / 0.60), sag = 0.22 * Math.sin(PI * k) * (k2 > 0 ? 0 : 1); for (let j = 0; j < PB; j++) { const b = j / (PB - 1), q = (a + i * PB + j) * 3; for (let c = 0; c < 3; c++) { const rear = lerp(lerp(X[6 + c], L[3 + c], e), L[6 + c], e2); let fr = lerp(lerp(X[c], X[3 + c], k), L[6 + c], k2); fr += (rear - fr) * sag; pos[q + c] = lerp(rear, fr, b) + (c === 2 ? 0.010 * ld * Math.sin(PI * b) * Math.sin(PI * u) : 0); } } }
        this.normals(a, PA, PB, -sg);
        // the small skin between leg and tail
        const h = a + PA * PB; for (let i = 0; i < UA; i++) { const u = i / (UA - 1), e = clamp(u / 0.42), e2 = clamp((u - 0.42) / 0.58), sag = 0.62 * Math.sin(PI * Math.pow(u, 0.8)); for (let j = 0; j < UB; j++) { const b = j / (UB - 1), q = (h + i * UB + j) * 3; for (let c = 0; c < 3; c++) { const leg = lerp(lerp(R[9 + c], R[12 + c], e), R[15 + c], e2); let mid = lerp(lerp(X[9 + c], X[12 + c], Math.min(1, u * 5)), R[15 + c], u); mid += (leg - mid) * sag; pos[q + c] = lerp(leg, mid, b) + (c === 2 ? (0.006 * ld + 0.002 * Math.sin(t * 27 + u * 5 + s)) * b * Math.sin(PI * u) : 0); } } }
        this.normals(h, UA, UB, -sg);
      }
      const at = this.mesh.geometry.attributes; at.position.needsUpdate = at.normal.needsUpdate = true;
    }
    normals(o, a, b, sg) {
      const p = this.pos, n = this.nrm; for (let i = 0; i < a; i++) for (let j = 0; j < b; j++) { const k = (o + i * b + j) * 3, i0 = (o + (i ? i - 1 : 0) * b + j) * 3, i1 = (o + (i < a - 1 ? i + 1 : i) * b + j) * 3, j0 = j ? k - 3 : k, j1 = j < b - 1 ? k + 3 : k, ux = p[i1] - p[i0], uy = p[i1 + 1] - p[i0 + 1], uz = p[i1 + 2] - p[i0 + 2], vx = p[j1] - p[j0], vy = p[j1 + 1] - p[j0 + 1], vz = p[j1 + 2] - p[j0 + 2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = Math.hypot(x, y, z); if (l < 1e-9) { x = 0; y = 0; z = 1; } else { x *= sg / l; y *= sg / l; z *= sg / l; } n[k] = x; n[k + 1] = y; n[k + 2] = z; }
    }
  }

  /* ---- materials ---- */
  const MASK = '#include <common>\nattribute vec3 color; varying vec3 vMask; uniform float uBreath;', BREATH = 'transformed += normal * uBreath * 0.013 * exp( - pow( position.y / 0.17, 2.0 ) ) * smoothstep( 0.13, 0.09, abs( position.x ) ) * smoothstep( 0.085, -0.02, position.z );';
  /* body: Col = shine, fuzz, crease */
  function bodyMaterial(pic, breath) {
    const m = new T.MeshStandardMaterial({ map: pic.skin, normalMap: pic.skinN, normalScale: new T.Vector2(0.9, 0.9), roughness: 0.80 });
    m.onBeforeCompile = (s) => {
      s.uniforms.uBreath = breath; s.vertexShader = s.vertexShader.replace('#include <common>', MASK).replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = color; ' + BREATH);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMask;').replace('#include <roughnessmap_fragment>', 'float eye = smoothstep( 0.93, 0.99, vMask.x ); float roughnessFactor = mix( mix( roughness, 0.36, vMask.x ), 0.07, eye );')
        .replace('#include <lights_physical_pars_fragment>', K.softLight(`float ndl = dot( geometryNormal, directLight.direction ), nv = saturate( dot( geometryNormal, geometryViewDir ) );
          vec3 soft = mix( vec3( smoothstep( -0.10, 1.0, ndl ) ), vec3( smoothstep( -0.38, 1.0, ndl ), smoothstep( -0.28, 1.0, ndl ), smoothstep( -0.22, 1.0, ndl ) ), vMask.y ) * directLight.color;
          float behind = saturate( dot( - directLight.direction, geometryViewDir ) * 0.75 + 0.25 );
          reflectedLight.directDiffuse += vMask.y * directLight.color * behind * pow( 1.0 - nv, 3.0 ) * smoothstep( -0.6, 0.4, ndl ) * ( material.diffuseColor * 0.6 + 0.05 ) * 0.7;`))
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vMask.z; reflectedLight.indirectSpecular *= vMask.z * mix( mix( 0.25, 0.8, vMask.x ), 1.0, eye ); reflectedLight.directDiffuse *= mix( 0.55, 1.0, vMask.z );')
        .replace('#include <opaque_fragment>', 'outgoingLight += eye * smoothstep( 0.955, 0.985, dot( normal, normalize( vec3( 0.30, 0.55, 0.78 ) ) ) ) * ( reflectedLight.directDiffuse * 9.0 + reflectedLight.indirectSpecular * 5.0 + 0.10 );\n#include <opaque_fragment>');
    };
    return m;
  }
  /* fuzz: small tufts, coloured like the skin below them */
  function fuzzMaterial(pic, time, breath) {
    const m = new T.MeshStandardMaterial({ map: pic.fuzz, roughness: 0.9, side: T.DoubleSide, alphaTest: 0.42, alphaToCoverage: true });
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = time; s.uniforms.uBreath = breath; s.vertexShader = s.vertexShader.replace('#include <common>', MASK + ' uniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMask = color; transformed += normal * uv.y * uv.y * 0.0035 * sin( uT * 17.0 + position.y * 38.0 + position.x * 21.0 ); ' + BREATH);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMask;').replace('#include <map_fragment>', 'vec4 tuft = texture2D( map, vMapUv ); diffuseColor.a = tuft.a; diffuseColor.rgb = vMask * ( 0.30 + 0.80 * tuft.r ) * mix( 0.74, 1.04, vMapUv.y );')
        .replace('#include <normal_fragment_maps>', 'normal = normalize( vNormal );')
        .replace('#include <lights_physical_pars_fragment>', K.softLight(`float ndl = dot( geometryNormal, directLight.direction ), nv = saturate( dot( geometryNormal, geometryViewDir ) );
          vec3 soft = vec3( smoothstep( -0.42, 1.0, ndl ), smoothstep( -0.32, 1.0, ndl ), smoothstep( -0.26, 1.0, ndl ) ) * directLight.color;
          float behind = saturate( dot( - directLight.direction, geometryViewDir ) * 0.75 + 0.25 );
          reflectedLight.directDiffuse += directLight.color * behind * pow( 1.0 - nv, 2.5 ) * smoothstep( -0.7, 0.4, ndl ) * ( material.diffuseColor * 0.8 + 0.015 ) * 0.7;`))
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= 0.2;');
    };
    return m;
  }
  /* wing skin: thin leather. Light from the other side shines through it, darker where blood lines run. */
  function wingMaterial(pic) {
    const m = new T.MeshStandardMaterial({ map: pic.wing, bumpMap: pic.wingR, bumpScale: 1.1, roughness: 0.60, side: T.DoubleSide });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', T.ShaderChunk.shadowmap_vertex.replace(/shadowWorldNormal \* directionalLightShadows\[ i \]\.shadowNormalBias/, '- normalize( vec3( directionalShadowMatrix[ i ][ 0 ][ 2 ], directionalShadowMatrix[ i ][ 1 ][ 2 ], directionalShadowMatrix[ i ][ 2 ][ 2 ] ) ) * 0.05'));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvec3 through;')
        .replace('#include <map_fragment>', `vec4 leather = texture2D( map, vMapUv ), inner = texture2D( bumpMap, vMapUv ); diffuseColor.rgb = leather.rgb;
          if ( ! gl_FrontFacing ) diffuseColor.rgb = mix( leather.rgb * 1.10, vec3( 0.235, 0.175, 0.130 ), 0.38 );
          float thick = 0.25 + 2.6 * ( 1.0 - inner.b ); through = exp( - thick * vec3( 0.72, 1.28, 1.95 ) ) * vec3( 0.90, 0.80, 0.70 ) * ( 1.0 - 0.72 * inner.g ) * ( 0.45 + 1.1 * inner.r );`)
        .replace('#include <lights_physical_pars_fragment>', K.softLight(`float ndl = dot( geometryNormal, directLight.direction );
          vec3 soft = vec3( smoothstep( -0.08, 1.0, ndl ) ) * directLight.color;
          float past = saturate( dot( - directLight.direction, geometryViewDir ) );
          reflectedLight.directDiffuse += directLight.color * pow( saturate( - ndl ), 0.75 ) * through * ( 0.52 + 0.62 * past * past ) * RECIPROCAL_PI;`))
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n#if defined( USE_ENVMAP ) && defined( ENVMAP_TYPE_CUBE_UV )\nreflectedLight.indirectDiffuse += getIBLIrradiance( - normal ) * through * RECIPROCAL_PI * 0.36;\n#endif')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectSpecular *= 0.45;');
    };
    return m;
  }

  /* ---- one wingbeat. c: 0 = top, 0..DOWN = downstroke, then up again with the wing half folded ---- */
  const DOWN = 0.54;
  const lift = (c) => (c < DOWN ? Math.cos(PI * c / DOWN) : -Math.cos(PI * (c - DOWN) / (1 - DOWN)));
  const fold = (c) => { const k = clamp((c - DOWN + 0.05) / (1 - DOWN + 0.05)); const s = Math.sin(PI * Math.pow(k, 0.85)); return s * s; };
  const press = (c) => (c < DOWN ? Math.pow(Math.sin(PI * c / DOWN), 0.8) : -0.35 * Math.sin(PI * (c - DOWN) / (1 - DOWN)));
  const frac = (x) => x - Math.floor(x);

  K.Chasers.ptero = class Ptero {
    static async load() { const p = new Ptero(), d = window.DATA.ptero; p.build(await K.Rig.load(d)); d.b = ''; return p; }

    build(rig) {
      this.name = 'ptero'; this.kind = 'air'; this.root = new T.Group(); this.rig = rig; this.model = rig.root; this.root.add(this.model); this.model.rotation.order = 'YZX';
      this.velocity = new V3(1.95, 0, 0); this.heading = 1; this.view = { laptop: 1.3, phone: 1.45 }; this.lane = { z: -1.5, y: 2.05 }; this.stay = { laptop: 1.35, phone: 1.05 }; this.hitRadius = 0.62; this.onStep = null; this.slip = 0;
      this.time = { value: 0 }; this.breath = { value: 0 }; this.scared = 0; this.fear = 0; this.body = rig.mesh('skin', bodyMaterial(rig.pic, this.breath)); this.tufts = rig.mesh('fuzz', fuzzMaterial(rig.pic, this.time, this.breath)); this.tufts.castShadow = false; this.wings = new Skin(rig, wingMaterial(rig.pic));
      this.hold = rig.anchor('head', [0, -1.135, 0.114]); this.beak = this.hold.position.clone(); this.snout = rig.anchor('head', [0, -1.00, 0.134]); this.middle = rig.anchor('body', [0, -0.12, 0.01]); this.tow = rig.anchor('foot_l', [0.146, 0.60, 0.004]);
      this.v = new V3(); this.q = new Q(); this.q2 = new Q(); this.e = new T.Euler(0, 0, 0, 'YZX'); this.acc = new V3(); this.felt = new V3(); this.old = new V3(); this.want = new V3(); this.offset = new V3(-1.35, 2.05, -1.5); this.tv = new V3(); this.told = new V3(); this.calm = new V3(); this.off = new V3(); this.offOld = new V3();
      this.load = [0, 0]; this.slack = [0, 0]; for (const k of ['yaw', 'roll', 'pitch', 'brake', 'tuck', 'hyaw', 'hpitch', 'hroll', 'jaw', 'lid', 'legs', 'lsteer', 'swing', 'tail']) this[k] = { x: 0, v: 0 };
      this.reset(0, 2, 0, 1);
    }

    /* ---- what the story can ask for ---- */
    reset(x, y, z, heading = 1) {
      const d = (this.dir = heading < 0 ? -1 : 1); this.root.position.set(x, y, z); this.home = z; this.cruiseY = y; this.speed = this.speed || 1.95; this.velocity.set(d * this.speed, 0, 0); this.old.copy(this.velocity); this.acc.set(0, 0, 0); this.felt.set(0, 0, 0); this.off.set(0, 0, 0); this.offOld.set(0, 0, 0); this.fresh = true; this.target = null; this.state = 'fly'; this.s = 0; this.act = null; this.at = 0; this.heading = d;
      for (const k of ['roll', 'brake', 'tuck', 'hyaw', 'hpitch', 'hroll', 'jaw', 'lid', 'legs', 'lsteer', 'swing', 'tail']) this[k].x = this[k].v = 0; this.yaw.x = d < 0 ? PI : 0; this.yaw.v = 0; this.faceTo = this.yaw.x; this.pitch.x = 0.14; this.pitch.v = 0; this.t = Math.random() * 30; this.phase = Math.random(); this.freq = 2; this.amp = 0.8; this.flap = 1; this.glide = false; this.beats = 2 + Math.random() * 3; this.blink = 1 + Math.random() * 3; this.look = 0; this.lookT = 1; this.lookP = 0; this.carry = this.loaded(); this.proud = 0; this.near = 0; this.weave = 0; this.swerve = { x: 0, v: 0 }; this.wet = 0; this.breath.value = 0; this.fear = 0; this.update(0); return this;
    }
    go(speed) { this.speed = clamp(speed, 0, 14); if (this.s === 0 && this.state === 'fly') { this.velocity.x = this.dir * this.speed; this.old.copy(this.velocity); } if (this.state === 'chase') { this.state = 'fly'; this.dir = Math.cos(this.yaw.x) < 0 ? -1 : 1; this.home = this.root.position.z; this.cruiseY = this.root.position.y; } if (this.state === 'fly') this.target = null; return this; }
    chase(target, offset) { if (this.target !== target) { this.target = target; this.fresh = true; } if (offset) this.offset.copy(offset); if (this.state === 'fly') { this.state = 'chase'; this.s = 0; } return this; }
    startle() { if (this.act !== 'startle') this.begin('startle'); return this; }
    gag() { if (!this.act && this.state !== 'turn') this.begin('gag'); return this; }
    bonk() { this.begin('bonk'); return this; }
    caught() { this.proud = 1; this.held = true; return this; }
    begin(act) { this.act = act; this.at = 0; this.glide = false; this.base = this.off.y; this.yaw0 = this.dir; if (act === 'startle') this.phase = Math.round(this.phase) + 0.02; }
    loaded() { const c = this.hold.children; for (let i = 0; i < c.length; i++) if (c[i].visible) return 1; return 0; } // does something hang from its beak?

    /* ---- where it flies ---- */
    steer(x, y, z, limit, dt) { const a = this.v.set(x, y, z).sub(this.velocity).multiplyScalar(3.6), l = a.length(); if (l > limit) a.multiplyScalar(limit / l); this.acc.lerp(a, ease(11, dt)); this.velocity.addScaledVector(this.acc, dt); }
    face(dt) { const v = this.velocity, h = Math.hypot(v.x, v.z); if (h > 0.4) { let d = Math.atan2(-v.z, Math.abs(v.x) < 0.5 ? this.dir * 0.5 : v.x) - this.yaw.x; d -= Math.round(d / TAU) * TAU; this.faceTo = this.yaw.x + clamp(d, -0.5, 0.5); } }
    around() { // things on its way: lamp posts (goes behind them) and the girl (keeps the wing tips up)
      const p = this.root.position, A = K.app; let near = 0, sw = 0; if (A && A.world && A.world.lamps && p.z > -2.6) { const d = this.velocity.x < 0 ? -1 : 1, s = Math.abs(this.velocity.x); for (const l of A.world.lamps) { const x = (l.position.x - p.x) * d; sw = Math.max(sw, smooth(-1.15, -0.75, x) * (1 - smooth(0.55 + 0.55 * s, 0.9 + 0.95 * s, x))); } } if (A && A.girl && A.girl.root.visible) near = 1 - smooth(0.55, 1.15, Math.abs(A.girl.root.position.x - p.x)); this.nearTo = near; this.swerveTo = sw * smooth(-2.45, -1.6, p.z - this.off.z);
    }
    think(dt, wind) {
      const p = this.root.position, v = this.velocity, t = this.t; this.brakeTo = 0; this.around(); this.near += (this.nearTo - this.near) * ease(6, dt); const w0 = this.swerve.v; spring(this.swerve, this.swerveTo, 5.2, dt); this.off.z = -1.02 * this.swerve.x; this.weave += (clamp((this.swerve.v - w0) / Math.max(dt, 0.004) * 0.05, -0.5, 0.5) - this.weave) * ease(8, dt);
      if (this.target) { const g = this.target; if (this.fresh) { this.fresh = false; this.tv.set(0, 0, 0); } else if (dt > 1e-5) { const x = this.v.copy(g).sub(this.told).divideScalar(dt); if (x.lengthSq() < 150) this.tv.lerp(x, ease(8, dt)); } this.told.copy(g); }
      const scare = this.act === 'startle' && this.at < 0.42;
      if (this.state === 'chase' && !scare && Math.cos(this.yaw.x) < 0.3) { this.state = 'turn'; this.s = 0; this.turn0 = this.yaw.x; this.v0 = Math.max(0.5, Math.hypot(v.x, v.z)); this.side = p.z < -0.3 ? 1 : -1; this.side *= this.dir < 0 ? 1 : -1; this.dir = 1; this.turnTime = 0.92; }
      if (scare) { const k = smooth(0, 0.16, this.at); this.steer(v.x * (1 - 0.35 * k), 0, 0, 14, dt); this.brakeTo = 1; }
      else if (this.state === 'turn') { // brakes, leans into it, comes round, dives a little to win speed
        const k = clamp(this.s / this.turnTime), e = smooth(0, 1, k), yaw = this.turn0 + this.side * PI * e, sp = k < 0.45 ? lerp(this.v0, 1.0, smooth(0, 0.45, k)) : lerp(1.0, 3.3, smooth(0.45, 1, k)), dy = this.target ? this.target.y + this.offset.y - p.y + this.off.y : 0;
        this.want.set(Math.cos(yaw) * sp, clamp(dy, -1, 1) * 0.8 + 0.5 * Math.sin(k * TAU), -Math.sin(yaw) * sp * 0.8); v.lerp(this.want, ease(11, dt)); this.acc.copy(this.want).sub(v).multiplyScalar(5); this.faceTo = this.turn0 + this.side * PI * smooth(0, 1, clamp(k + 0.06)); this.brakeTo = bell(0, 0.16, 0.42, 0.72, k); this.leanTo = -this.side * 0.95 * Math.pow(Math.sin(PI * clamp(k * 1.02)), 0.8);
        if (k >= 1) { this.state = 'chase'; this.s = 0.001; }
      } else if (this.state === 'chase' && this.target) {
        const d = this.want.copy(this.target).add(this.offset); d.x += wave(t * 0.9, 1) * 0.07; d.y += wave(t * 1.1, 2) * 0.06; d.z += wave(t * 0.8, 3) * 0.10; d.sub(p).add(this.off); const far = d.length() || 1e-4, close = Math.min(3.0, 2.1 * far, Math.sqrt(8 * far)); d.multiplyScalar(close / far).add(this.tv); const ts = this.tv.x; if (ts > 0.5) d.x = Math.max(d.x, 0.45 * ts); d.x = Math.min(d.x, Math.max(7, ts + 3)); d.y = clamp(d.y, -1.4, 1.4); this.steer(d.x, d.y, d.z, 9, dt); this.face(dt); this.brakeTo = 0.6 * smooth(1.5, 5, this.velocity.x - d.x);
      } else {
        this.state = 'fly'; const sink = this.glide ? -0.12 : 0.05; this.steer(this.dir * this.speed * (1 + 0.04 * wave(t * 0.7, 4)), clamp((this.cruiseY + this.off.y - p.y) * 1.6, -1, 1) + sink + 0.05 * wave(t * 1.1, 5), clamp((this.home + this.off.z - p.z) * 1.6, -1.1, 1.1) + 0.05 * wave(t * 0.6, 6) + (wind ? wind.z * 0.05 : 0), 5.5, dt); this.face(dt);
      }
      p.addScaledVector(v, dt); this.v.copy(v).sub(this.old).divideScalar(dt); this.old.copy(v); if (this.v.lengthSq() > 600) this.v.setLength(24); this.felt.lerp(this.v, ease(12, dt));
    }

    /* ---- the funny acts. They only add to the flying: way = where the body goes, pose = what the limbs do ---- */
    acting(dt) {
      const o = this.off, P = this.P || (this.P = { roll: 0, pitch: 0, yaw: 0, tuck: 0, spread: 0, jaw: 0, wide: 0, close: 0, hp: 0, hy: 0, hr: 0, legs: 0, rate: 0, amp: 0, kick: 0, hold: 0 }); for (const k in P) P[k] = 0; this.fear += (clamp(this.scared) - this.fear) * ease(5, dt); if (this.fear > 0.01) this.fleeing(P, this.fear); if (!this.act) { o.y += (0 - o.y) * ease(3, dt); o.x += (0 - o.x) * ease(3, dt); return P; }
      this.at += dt; const a = this.at, D = this.dir;
      if (this.act === 'startle') { // ha?! stops in the air, everything stretched out, two frantic little flaps, falls half a metre
        const j = smooth(0, 0.07, a) * (1 - smooth(0.42, 0.75, a)); P.spread = smooth(0, 0.08, a) * (1 - smooth(0.36, 0.56, a)); P.jaw = smooth(0.02, 0.10, a) * (1 - smooth(0.55, 0.95, a)); P.wide = smooth(0, 0.05, a) * (1 - smooth(0.9, 1.4, a)); P.hp = -0.55 * j; P.legs = j; P.pitch = 0.42 * j; P.rate = 3.4 * bell(0.10, 0.14, 0.44, 0.60, a) + 0.7 * bell(0.5, 0.7, 1.2, 1.6, a); P.amp = -0.42 * bell(0.08, 0.14, 0.42, 0.56, a); P.kick = j; P.hold = 1 - smooth(0.08, 0.13, a);
        o.y = this.base * (1 - smooth(0, 0.3, a)) - 0.50 * smooth(0.06, 0.44, a) * (1 - smooth(0.50, 1.55, a)); if (a > 1.6) this.act = null;
      } else if (this.act === 'bonk') { // tok! right on the beak
        const j = Math.exp(-a * 4.2), hit = smooth(0, 0.035, a); P.close = bell(0, 0.03, 0.30, 0.42, a) + bell(0.52, 0.56, 0.60, 0.66, a); P.hp = -0.95 * hit * Math.exp(-a * 6) + 0.22 * bell(0.15, 0.3, 0.6, 0.9, a); P.yaw = D * 0.95 * hit * Math.exp(-a * 3.0) * Math.cos(a * 5.6); P.roll = D * 0.62 * hit * Math.exp(-a * 2.8) * Math.sin(a * 8.5 + 0.5); P.hy = 0.62 * bell(0.36, 0.46, 0.80, 1.05, a) * Math.sin((a - 0.36) * 30); P.hr = 0.35 * bell(0.36, 0.46, 0.80, 1.05, a) * Math.cos((a - 0.36) * 30); P.jaw = 0.42 * bell(0, 0.05, 0.20, 0.40, a); P.spread = 0.55 * hit * j; P.legs = 0.6 * hit * Math.exp(-a * 3); P.kick = 0.8 * hit * Math.exp(-a * 3); P.pitch = 0.30 * hit * Math.exp(-a * 5) - 0.10 * bell(0.2, 0.3, 0.5, 0.7, a); P.rate = 1.7 * bell(0.18, 0.28, 0.85, 1.1, a); P.hold = 1 - smooth(0.10, 0.18, a);
        o.y = this.base * (1 - smooth(0, 0.3, a)) - 0.36 * smooth(0.02, 0.34, a) * (1 - smooth(0.42, 1.15, a)); o.x = -0.22 * hit * smooth(0, 0.16, a) * (1 - smooth(0.25, 1.1, a)); if (a > 1.3) this.act = null;
      } else if (this.act === 'gag') { // an elegant roll. Nearly.
        const spin = 5.35 * smooth(0.40, 1.02, a) + (TAU - 5.35) * smooth(1.22, 1.50, a) + 0.50 * bell(1.42, 1.52, 1.54, 1.72, a) - 0.32 * bell(1.60, 1.74, 1.76, 1.98, a), oops = bell(1.00, 1.08, 1.95, 2.25, a); P.roll = -D * (a > 1.99 ? 0 : spin); P.tuck = 0.85 * bell(0.05, 0.25, 0.95, 1.10, a); P.pitch = -0.20 * bell(0.02, 0.2, 0.28, 0.45, a) + 0.26 * bell(0.3, 0.5, 0.85, 1.05, a) + 0.45 * bell(1.35, 1.55, 1.85, 2.2, a); P.close = 0.55 * bell(0.15, 0.30, 0.85, 0.98, a) + bell(2.92, 2.95, 2.99, 3.04, a); P.hp = -0.26 * bell(0.15, 0.35, 0.85, 1.0, a) - 0.3 * oops; P.wide = oops; P.jaw = 0.75 * bell(1.02, 1.10, 1.75, 2.05, a); P.legs = 0.9 * bell(1.02, 1.12, 1.80, 2.15, a); P.kick = P.legs; P.spread = 0.6 * bell(1.02, 1.12, 1.24, 1.36, a); P.rate = 2.7 * bell(1.22, 1.32, 1.95, 2.25, a); P.amp = 0.12 * bell(1.22, 1.32, 1.95, 2.25, a); P.hold = Math.max(bell(0.10, 0.25, 0.95, 1.05, a), bell(2.12, 2.25, 2.80, 2.95, a));
        P.hy = -D * 1.40 * bell(2.15, 2.32, 2.52, 2.66, a) + D * 0.95 * bell(2.52, 2.68, 2.86, 3.05, a); o.y = 0.16 * bell(0.2, 0.7, 0.9, 1.1, a) - 0.10 * bell(0.02, 0.18, 0.22, 0.45, a) - 0.78 * smooth(1.02, 1.48, a) * (1 - smooth(1.52, 2.35, a)); if (a > 1.99 && a - dt <= 1.99) this.roll.x += 0; if (a > 3.1) this.act = null;
      }
      return P;
    }

    fleeing(P, k) { // hectic, uneven, neck pulled in, short looks back
      const t = this.t, b = Math.floor(t * 0.72), u = t * 0.72 - b, side = Math.sin(b * 12.9898) > 0.65 ? -1 : 1, back = bell(0.10, 0.24, 0.42, 0.56, u); P.rate += k * (1.15 + 0.75 * wave(t * 3.1, 31)); P.amp += k * (0.05 + 0.20 * wave(t * 5.3, 32)); P.wide += 0.9 * k; P.jaw += k * (0.34 + 0.16 * Math.sin(t * 13)); P.roll += k * 0.16 * wave(t * 3.7, 33); P.pitch += k * 0.07 * wave(t * 4.3, 34); P.kick += k * 0.45; P.legs += k * 0.18; P.hy += k * side * this.dir * -2.25 * back; P.hr += k * 0.25 * side * back; P.hp -= k * 0.10; P.shrink = k * (1 - 0.35 * back); P.uneven = k;
    }

    /* ---- sitting on the ground on all fours, like pterosaurs walked: hands and feet down, the long finger folded up beside the body ---- */
    rest() { this.state = 'rest'; this.act = null; this.target = null; this.velocity.set(0, 0, 0); this.t0 = this.t; this.nap = 0; this.shakeT = 9; this.hyaw.x = this.hpitch.x = this.hroll.x = 0; this.update(0); return this; }
    limb(name, parent, dir, ref) { // turns a bone so that it points along dir, with its upper side towards ref (Blender axes, model space)
      const G = this.G || (this.G = { q: {}, r: {}, m: new T.Matrix4(), a: new V3(), b: new V3(), c: new V3(), i: new Q() }), rq = (n) => G.q[n] || (G.q[n] = { rest: new Q().setFromRotationMatrix(this.rig.rest[n]), now: new Q().setFromRotationMatrix(this.rig.rest[n]) }), basis = (d, u, out) => { G.a.copy(d).normalize(); G.b.copy(u).addScaledVector(G.a, -u.dot(G.a)).normalize(); G.c.crossVectors(G.a, G.b); return out.setFromRotationMatrix(G.m.makeBasis(G.a, G.b, G.c)); };
      const o = rq(name), p = parent ? rq(parent) : null; if (!o.dir) { o.dir = basis(new V3().fromArray(this.to[name]).sub(this.v.fromArray(this.from[name])), new V3(0, 0, 1), new Q()).invert(); } basis(dir, ref, G.i); o.now.copy(G.i).multiply(o.dir).multiply(o.rest); this.rig.bone[name].quaternion.copy(p.now).invert().multiply(o.now);
    }
    resting(dt) {
      const r = this.rig, t = this.t - this.t0, H = 0.415, TH = 0.62, w = TAU * 0.42 * t, air = 0.5 + 0.5 * Math.sin(w + 0.55 * Math.sin(w)); this.breath.value = air; this.heading = Math.cos(this.yaw.x);
      if (!this.from) { this.from = {}; this.to = {}; const J = JOINT, set = (n, a, b) => { for (const s of ['_l', '_r']) { const f = (p) => (s === '_l' ? p : [-p[0], p[1], p[2]]); this.from[n + s] = f(a); this.to[n + s] = f(b); } }; set('hum', J.shoulder, J.elbow); set('fore', J.elbow, J.wrist); set('meta', J.wrist, J.knuckle); set('fing1', J.knuckle, J.f1); set('fing2', J.f1, J.f2); set('fing3', J.f2, J.f3); set('fing4', J.f3, J.tip); set('thigh', V(0.048, -0.165, 0.018), V(0.092, -0.315, -0.012)); set('shin', V(0.092, -0.315, -0.012), V(0.132, -0.535, 0.008)); set('foot', V(0.132, -0.535, 0.008), V(0.146, -0.605, 0.008)); set('toes', V(0.146, -0.605, 0.008), V(0.158, -0.668, 0.006)); set('claw', J.knuckle, V(0.722, 0.240, 0.058)); }
      // sinks lower and lower, wakes up with a jerk, sometimes shakes its head
      this.nap += dt / 6.5; if (this.nap > 1) { this.nap = 0; this.shakeT = Math.random() < 0.6 ? 0 : 9; } this.shakeT += dt; const n = this.nap, sleepy = smooth(0.12, 0.86, n) * (1 - smooth(0.955, 1, n)), sh = bell(0.35, 0.5, 0.95, 1.25, this.shakeT);
      this.blink -= dt; if (this.blink < -0.16) this.blink = 1.2 + Math.random() * 2.6; spring(this.lid, Math.max(this.blink < 0 ? 1 : 0, 0.12 + 0.72 * smooth(0.45, 0.9, sleepy)), 26, dt); spring(this.hpitch, 0.46 * sleepy + 0.05 * (1 - air), 9, dt); spring(this.hyaw, (1 - sleepy) * 0.22 * wave(t * 0.5, 3) + 0.55 * sh * Math.sin(this.shakeT * 27), sh > 0.02 ? 40 : 5, dt); spring(this.hroll, 0.35 * sh * Math.cos(this.shakeT * 27) + 0.05 * wave(t * 0.4, 5), sh > 0.02 ? 40 : 5, dt); spring(this.jaw, 0.10 + 0.12 * air * (1 - sleepy), 9, dt);
      const ty = H + 0.007 * air - 0.012 * sleepy, th = TH + 0.012 * air - 0.02 * sleepy; this.model.rotation.set(0.012 * wave(t * 0.45, 6), this.yaw.x, th, 'YZX'); this.model.position.set(0, ty, 0); r.pose();
      const c = Math.cos(th), s = Math.sin(th), A = this.A || (this.A = Array.from({ length: 8 }, () => new V3())), at = (o, k, F, O, U) => { const y = U - ty; return o.set(k * O, -(F * c + y * s), y * c - F * s); }, way = (o, k, F, O, U) => o.set(k * O, -(F * c + U * s), U * c - F * s); // points and directions: forward, outward, up
      const knee = (o, a, b, l1, l2, pole) => { const d = A[7].copy(b).sub(a), l = Math.min(d.length(), (l1 + l2) * 0.999); d.normalize(); const x = (l * l + l1 * l1 - l2 * l2) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); pole.addScaledVector(d, -pole.dot(d)).normalize(); return o.copy(a).addScaledVector(d, x).addScaledVector(pole, h); };
      for (let i = 0; i < 2; i++) {
        const S = i ? '_r' : '_l', k = i ? -1 : 1, f0 = i ? -0.045 : 0.03, hand = at(A[0], k, 0.215 + f0, 0.185, 0.016), wrist = A[1].copy(hand).addScaledVector(way(A[2], k, -0.13, -0.10, 0.985).normalize(), 0.3283), sho = A[2].fromArray(JOINT.shoulder); sho.x *= k;
        const el = knee(A[3], sho, wrist, 0.1398, 0.2108, way(A[4], k, -0.75, 0.62, 0.15)); this.limb('hum' + S, 'body', A[5].copy(el).sub(sho), way(A[6], k, -0.25, 0.85, 0.45)); this.limb('fore' + S, 'hum' + S, A[5].copy(wrist).sub(el), way(A[6], k, -0.1, 1, 0.15)); this.limb('meta' + S, 'fore' + S, A[5].copy(hand).sub(wrist), way(A[6], k, 0, 1, 0.08));
        const fl = 0.006 * wave(t * 0.7, 40 + i); this.limb('claw' + S, 'meta' + S, way(A[5], k, 0.95, 0.28, -0.10), way(A[6], k, 0.10, 0, 1)); this.limb('fing1' + S, 'meta' + S, way(A[5], k, -0.72 + fl, 0.05, 0.69), way(A[6], k, 0, 1, 0)); this.limb('fing2' + S, 'fing1' + S, way(A[5], k, -0.80 + fl, -0.05, 0.60), way(A[6], k, 0, 1, 0)); this.limb('fing3' + S, 'fing2' + S, way(A[5], k, -0.88 + fl, -0.13, 0.47), way(A[6], k, 0, 1, 0)); this.limb('fing4' + S, 'fing3' + S, way(A[5], k, -0.94 + fl, -0.16, 0.34), way(A[6], k, 0, 1, 0));
        const g0 = i ? 0.05 : -0.05, ank = at(A[0], k, -0.150 + g0, 0.112, 0.029), hip = A[1].set(k * 0.048, 0.165, 0.018), kn = knee(A[3], hip, ank, 0.1592, 0.2246, way(A[4], k, 0.90, 0.55, 0.1)); this.limb('thigh' + S, 'hip', A[5].copy(kn).sub(hip), way(A[6], k, -0.6, 0.3, -0.7)); this.limb('shin' + S, 'thigh' + S, A[5].copy(ank).sub(kn), way(A[6], k, -0.9, 0.2, 0.2)); this.limb('foot' + S, 'shin' + S, way(A[5], k, 0.95, 0.24, -0.27), way(A[6], k, 0.27, 0, 0.95)); this.limb('toes' + S, 'foot' + S, way(A[5], k, 0.97, 0.24, -0.02), way(A[6], k, 0, 0, 1));
        this.load[i] = 0.05; this.slack[i] = 0.25;
      }
      const hp = this.hpitch.x, y = this.hyaw.x, ro = this.hroll.x; r.turn('neck1', -0.32 + hp * 0.75 + 0.02 * air, y * 0.1, ro * 0.1); r.turn('neck2', -0.02 + hp * 0.45, y * 0.2, ro * 0.15); r.turn('neck3', 0.32 + hp * 0.05, y * 0.2, ro * 0.2); r.turn('neck4', 0.36 - hp * 0.10, y * 0.2, ro * 0.25); r.turn('head', 0.38 + hp * 0.10, y * 0.3, ro * 0.3); r.turn('jaw', -0.168 + 0.5 * clamp(this.jaw.x));
      const lid = clamp(0.16 + this.lid.x, -0.05, 1) * 78 * RAD; r.turn('lid_l', 0, 0, -lid); r.turn('lid_r', 0, 0, lid); r.turn('eye_l', 0, -0.12); r.turn('eye_r', 0, 0.12); r.turn('tail', 0.25 + 0.04 * wave(t * 0.6, 8));
    }

    /* ---- every frame ---- */
    update(dt, wind) {
      dt = clamp(dt || 0, 0, 0.1); this.t += dt; this.s += dt; const t = this.t, p = this.root.position, v = this.velocity, r = this.rig; this.time.value = t; this.leanTo = null; this.brakeTo = 0;
      if (this.state === 'rest') { this.resting(dt); this.root.updateMatrixWorld(true); this.wings.update(t, this.load, this.slack, 0.1, 1); this.hang(); return; }
      const P = this.acting(dt); if (dt > 0) this.think(dt, wind); const o = this.off, q = this.offOld; p.x += o.x - q.x; p.y += o.y - q.y; p.z += o.z - q.z; q.copy(o);
      // body: turns, leans into curves, nose up when slow
      const cy = Math.cos(this.yaw.x), sy = Math.sin(this.yaw.x), ahead = this.felt.x * cy - this.felt.z * sy, side = this.felt.x * sy + this.felt.z * cy, gust = wind ? Math.min(1.5, Math.abs(wind.x)) : 0, fast = Math.hypot(v.x, v.z), climb = v.y;
      if (dt > 0) {
        spring(this.yaw, this.faceTo, this.state === 'turn' ? 22 : 7, dt); if (Math.abs(this.yaw.x) > 9 && this.state !== 'turn') { const k = Math.round(this.yaw.x / TAU) * TAU; this.yaw.x -= k; this.faceTo -= k; }
        spring(this.roll, this.leanTo !== null ? this.leanTo : clamp(Math.atan(side * 0.11), -0.8, 0.8) - this.weave * this.heading + 0.05 * wave(t * 1.1, 7), 9, dt); spring(this.brake, this.brakeTo, 13, dt); spring(this.tuck, P.tuck, 14, dt);
        spring(this.pitch, clamp(lerp(0.30, 0.07, smooth(0.6, 3.6, fast)) + clamp(climb * 0.16, -0.32, 0.30) - clamp(ahead * 0.022, -0.10, 0.14) + 0.02 * wave(t * 0.9, 8), -0.5, 0.7) + this.brake.x * 0.42, 8, dt);
        // how hard it works: flap, glide, flap
        const want = this.state === 'fly' ? (this.speed - fast) * 0.5 : ahead * 0.25, work = clamp(0.30 + 0.28 * smooth(2.2, 5, fast) + 0.30 * clamp(climb) + 0.30 * clamp(want) + 0.35 * this.brake.x - 0.10 * this.carry); this.freq += (lerp(1.55, 2.75, work) + P.rate - this.freq) * ease(P.rate ? 26 : 6, dt); this.amp += (lerp(0.72, 1.05, work) + P.amp + 0.05 * this.carry - this.amp) * ease(P.amp ? 26 : 5, dt);
        const easy = this.state !== 'turn' && this.brake.x < 0.15 && climb < 0.25 && !this.act && this.fear < 0.15 && (this.state === 'fly' ? this.cruiseY - p.y < 0.18 : ahead < 0.8 && Math.abs(this.want.x - v.x) < 0.7), c0 = frac(this.phase); this.beats -= dt * (this.glide ? 0 : this.freq); if (!this.glide && this.beats < 0 && easy && c0 > 0.06 && c0 < 0.25) { this.glide = true; this.pause = (this.state === 'fly' ? 0.55 : 0.35) + Math.random() * 0.55; } if (this.glide) { this.pause -= dt; if (this.pause < 0 || !easy) { this.glide = false; this.beats = 3 + Math.floor(Math.random() * 4); } }
        const still = this.glide || P.hold > 0.5; this.flap += ((still ? 0 : 1) - this.flap) * ease(still ? 6 : 9, dt); this.phase += dt * this.freq * (still ? 0.12 : 1);
        // eyes, neck, legs: springs, so nothing snaps
        this.blink -= dt; if (this.blink < -0.13) this.blink = 1.6 + Math.random() * 3.5; this.lookT -= dt; if (this.lookT < 0) { this.lookT = 0.8 + Math.random() * 2; this.look = this.state === 'fly' && !this.act ? (Math.random() < 0.55 ? (Math.random() * 2 - 0.7) * 0.42 * (this.dir > 0 ? -1 : 1) : 0) : 0; this.lookP = (Math.random() - 0.35) * 0.18; }
        this.carry += (Math.max(this.loaded(), 0) - this.carry) * ease(4, dt); this.proud = Math.max(0, this.proud - dt * 0.55);
        const ahead2 = clamp((this.faceTo - this.yaw.x) * 0.7 + this.yaw.v * 0.10, -0.8, 0.8); spring(this.hyaw, ahead2 + this.look + P.hy, P.hy ? 24 : 9, dt); spring(this.hpitch, this.lookP + P.hp - 0.30 * this.carry - 0.14 * this.proud + 0.10 * this.brake.x, P.hp ? 26 : 7, dt); spring(this.hroll, P.hr, 24, dt); spring(this.jaw, P.jaw, 24, dt); spring(this.lid, Math.max(P.close, this.blink < 0 ? 1 : 0, 0.30 * this.proud) - 0.35 * P.wide, 42, dt); spring(this.legs, Math.max(P.legs * 0.8, this.brake.x), 11, dt); spring(this.lsteer, clamp(-side * 0.05 - this.yaw.v * 0.05, -0.4, 0.4), 7, dt); bounce(this.swing, clamp(-ahead * 0.045 + 0.10 * wave(t * 2.4, 9), -0.6, 0.6), 7.5, 0.22, dt);
      }
      // wingbeat -> body goes up and down against it
      const c = frac(this.phase), f = this.flap * this.amp, size = Math.min(0.050, 0.20 / Math.max(2.2, this.freq * this.freq)), bob = -size * f * Math.cos(TAU * (c - 0.27)) * (1 - 0.7 * P.spread), nod = 0.035 * f * Math.sin(TAU * (c - 0.1)); this.bob = bob;
      const roll = this.roll.x + P.roll, pitch = this.pitch.x + P.pitch + nod; this.model.rotation.set(roll, this.yaw.x + P.yaw, pitch, 'YZX'); this.model.position.set(0, bob, 0); this.heading = Math.cos(this.yaw.x);
      r.pose(); this.poseWings(c, f, P); this.poseBody(c, f, bob, pitch, roll, P);
      this.root.updateMatrixWorld(true); this.wings.update(t, this.load, this.slack, gust * 0.5 + 0.15 * fast);
      // what it carries always hangs straight down and swings a little
      this.hang();
      if (this.onStep && dt > 0) { this.wet -= dt; if (this.wet < 0 && p.y < 1.0 && c > DOWN - 0.1 && c < DOWN + 0.1) { this.wet = 0.2; this.onStep(p.x - 0.1 * this.dir, WATER, p.z, clamp(1 - p.y) * 0.6, 'wing'); } }
    }
    hang() {
      const h = this.hold; h.parent.getWorldQuaternion(this.q).invert(); this.e.set(0.35 * this.swing.x, this.yaw.x, this.swing.x, 'YZX'); this.q.multiply(this.q2.setFromEuler(this.e)); h.position.set(0.031, -0.122, 0).applyQuaternion(this.q).add(this.beak); h.quaternion.copy(this.q).multiply(FLIP); h.updateMatrixWorld(true);
    }

    poseWings(c, f, P) {
      const r = this.rig, t = this.t, br = this.brake.x, tk = this.tuck.x, sp = P.spread, g = 1 - f, near = this.near;
      for (let s = 0; s < 2; s++) {
        const S = s ? '_r' : '_l', k = s ? -1 : 1, c1 = frac(c - (s ? 0.004 : 0)), inner = clamp(this.roll.x * (s ? 1 : -1)) * (this.state === 'turn' ? 1 : 0.6), wob = 1 + (0.03 + 0.22 * (P.uneven || 0)) * wave(t * (1.9 + 4 * (P.uneven || 0)), 11 + s), el = lift(c1) * f * wob, fo = fold(c1) * Math.min(1, f), late = lift(frac(c1 - 0.10)) * f, pr = press(c1) * f, down = c1 < DOWN ? Math.sin(PI * c1 / DOWN) * f : 0, rise = c1 >= DOWN ? Math.sin(PI * (c1 - DOWN) / (1 - DOWN)) * f : 0;
        const load = pr + g * (0.55 + 0.08 * wave(t * 3, 12 + s)) + br * 0.35; this.load[s] = clamp(load - tk * 0.4, -0.5, 1.3); this.slack[s] = clamp(fo * 0.9 + tk * 0.7 - 0.2 * br);
        // degrees. up, back, nose-down twist
        let up = 9 * g + f * 13 + el * 34 + br * 12 + sp * 26 + 1.8 * wave(t * 1.7, 14 + s) * g - inner * 4, back = 2 + 5 * late + 15 * fo - br * 10 - sp * 12 + tk * 16 + inner * 5, twist = 11 * down - 14 * rise - 24 * br - 26 * sp + 1.5 * wave(t * 2.1, 16 + s) * g + clamp(this.roll.v * k * 2.2, -7, 7);
        up = lerp(up, 9 + el * 24, near) - tk * 4; const elbow = 4 * g + 27 * fo - 7 * down + tk * 34 - 8 * sp + 6 * inner, wrist = 7 * fo + tk * 8 - 3 * sp, hand = 50 * fo - 7 * down + 4 * g + tk * 48 - 9 * sp + 12 * inner, droop = -15 * fo + 6 * down - 3 * g + (el - late) * 14, bend = 3.4 * this.load[s] + (el - late) * 7;
        this.turn('hum' + S, up * k, back * k, twist); this.turn('fore' + S, (droop * 0.35 - 4) * k, -elbow * k, twist * 0.25); this.turn('meta' + S, (droop * 0.30) * k, wrist * k, twist * 0.15); this.turn('fing1' + S, (droop * 0.55 + bend * 0.6) * k, hand * k, 0); this.turn('fing2' + S, bend * k, (2 + 5 * fo + 2 * this.load[s]) * k, 0); this.turn('fing3' + S, bend * 1.5 * k, (2 + 6 * fo + 3 * this.load[s]) * k, 0); this.turn('fing4' + S, bend * 1.9 * k, (3 + 6 * fo + 4 * this.load[s]) * k, 0);
        this.turn('pter' + S, 4 * k, (-10 * down + 14 * fo + 10 * br) * k * -1, 8 * br); this.turn('claw' + S, 0, 5 * wave(t * 1.3, 18 + s) * k, 16 - 40 * sp - 22 * br + 14 * fo + 8 * wave(t * 1.7, 19 + s));
      }
    }
    turn(n, roll, yaw, pitch) { const r = this.rig; if (roll) r.turn(n, 0, 0, roll * RAD); if (yaw) r.turn(n, 0, yaw * RAD, 0); if (pitch) r.turn(n, pitch * RAD, 0, 0); }

    poseBody(c, f, bob, pitch, roll, P) {
      const r = this.rig, t = this.t, R = Math.atan2(Math.sin(roll), Math.cos(roll)), upright = 1 - smooth(1.2, 2.2, Math.abs(R)), carry = this.carry, br = this.brake.x;
      // the head stays calm: it takes back what the body does
      const level = (pitch + this.hpitch.x + 0.05) * lerp(0.35, 1, upright), fix = bob / 0.42, s = 0.13 + 0.16 * br + 0.22 * carry + 0.10 * this.proud + 0.12 * P.spread + 0.34 * (P.shrink || 0), y = this.hyaw.x, hr = clamp(-R * 0.8, -0.8, 0.8) * upright + this.hroll.x;
      r.turn('neck1', level * 0.10 + fix - s, y * 0.16, hr * 0.10); r.turn('neck2', level * 0.20 - s * 0.35, y * 0.20, hr * 0.15); r.turn('neck3', level * 0.24 + s * 0.45, y * 0.20, hr * 0.20); r.turn('neck4', level * 0.22 + s * 0.55, y * 0.18, hr * 0.25); r.turn('head', level * 0.24 - fix + s * 0.35, y * 0.26, hr * 0.30);
      r.turn('jaw', -0.168 + 0.50 * clamp(this.jaw.x) + 0.016 * carry + 0.006 * wave(t * 2, 21));
      const lid = clamp(0.16 + this.lid.x, -0.05, 1) * 78 * RAD; r.turn('lid_l', 0, 0, -lid); r.turn('lid_r', 0, 0, lid); const ey = clamp(y * 0.35 + 0.08, -0.25, 0.3); r.turn('eye_l', 0, -0.10 - ey); r.turn('eye_r', 0, 0.10 - ey);
      const lag = 0.05 * f * Math.cos(TAU * (c - 0.42)); r.turn('hip', -0.05 * br + lag * 0.4, this.lsteer.x * 0.3); r.turn('tail', lag * 2 - 0.25 * br, this.lsteer.x * 0.8);
      const L = this.legs.x, kick = P.kick;
      for (let i = 0; i < 2; i++) { const S = i ? '_r' : '_l', k = i ? -1 : 1, kk = kick * Math.sin(t * 21 + i * PI), sway = 0.03 * wave(t * 1.5, 22 + i); r.turn('thigh' + S, 0, -k * (0.06 + 0.30 * L + 0.10 * this.tuck.x * -1) + this.lsteer.x * 0.5); r.turn('thigh' + S, -0.02 + lag - 1.15 * L + 0.30 * kk + sway); r.turn('shin' + S, 0.05 + 0.42 * L - 0.35 * kk + lag * 0.6); r.turn('foot' + S, 0.08 - 0.45 * L + lag); r.turn('toes' + S, 0.10 + 0.05 * wave(t * 1.9, 24 + i) - 0.55 * L); }
    }
  };
})((window.Kwento = window.Kwento || {}));
