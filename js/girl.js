/* The girl: a real 3D body, movement recorded from a real runner, a skirt
   simulated as cloth, and hair that is simulated live in the wind. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, Q = T.Quaternion;
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

  /* ---- unpacking ---- */
  function bytes(b64) {
    const s = atob(b64), n = s.length, a = new Uint8Array(n);
    for (let i = 0; i < n; i++) a[i] = s.charCodeAt(i);
    return a.buffer;
  }
  const KIND = { float32: Float32Array, int16: Int16Array, uint16: Uint16Array, uint8: Uint8Array, int8: Int8Array, uint32: Uint32Array };
  /* Tightly packed numbers (tools/pack.py): each list holds differences, low and high bytes apart. This adds them up again. f: [place, count, bytes each, step, step between pictures] */
  function spread(d) {
    const s = d.s, F = d.f, last = F[F.length - 1], out = new Uint8Array(last[0] + last[1] * last[2]); let p = 0;
    for (const [at, n, w, a, b] of F) {
      for (let k = 0; k < w; k++) for (let i = 0, o = at + k; i < n; i++, o += w) out[o] = s.charCodeAt(p++) - 35;
      const v = w === 1 ? new Uint8Array(out.buffer, at, n) : w === 2 ? new Uint16Array(out.buffer, at, n) : new Uint32Array(out.buffer, at, n);
      for (const q of [a, b]) if (q) for (let i = q; i < n; i++) v[i] += v[i - q];
    }
    return out.buffer;
  }
  K.unpack = (d) => { const buf = d.s ? spread(d) : bytes(d.b); return (r) => new KIND[r[2]](buf, r[0], r[1]); };
  K.picture = (src, opt = {}) => new Promise((ok, no) => {
    const im = new Image();
    im.onload = () => {
      const t = new T.Texture(im);
      t.colorSpace = opt.data ? T.NoColorSpace : T.SRGBColorSpace;
      if (opt.repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
      t.anisotropy = opt.aniso || 4; t.needsUpdate = true; ok(t);
    };
    im.onerror = () => no(new Error('picture failed')); im.src = src;
  });

  /* Changes only the matte light, so edges never blow out to white. */
  K.softLight = (code) => T.ShaderChunk.lights_physical_pars_fragment.replace(/reflectedLight\.directDiffuse \+= irradiance \* diffuseBRDF/, code + "\n\treflectedLight.directDiffuse += soft * diffuseBRDF");

  /* Skin lets some light through, so its shadows turn soft and reddish. */
  function skinLight(m) {
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', K.softLight('float ndl = dot( geometryNormal, directLight.direction ); vec3 soft = vec3( smoothstep(-0.42,1.0,ndl), smoothstep(-0.20,1.0,ndl), smoothstep(-0.12,1.0,ndl) ) * directLight.color;'));
    };
    return m;
  }
  /* Hair shines in a band across the strands instead of in a spot. */
  const over = (K.hairOver = { value: 0.016 }); // how far hair is pulled in front of the sweater, in metres (more while she sits)
  function hairLight(m) {
    m.onBeforeCompile = (s) => {
      s.uniforms.uOver = over;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 strand; attribute float low; uniform float uOver; varying vec3 vStrand;')
        .replace('#include <project_vertex>', '#include <project_vertex>\n{ vec4 near = projectionMatrix * ( mvPosition + vec4( 0.0, 0.0, uOver * low, 0.0 ) ); gl_Position.z = near.z / near.w * gl_Position.w; }')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvStrand = normalize( normalMatrix * strand );');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vStrand;')
        .replace('#include <alphatest_fragment>', '#ifdef USE_ALPHATEST\n{ vec2 d = fwidth( vMapUv ) * 1024.0; diffuseColor.a *= 1.0 + 0.55 * max( 0.0, log2( max( d.x, d.y ) ) ); }\n#endif\n#include <alphatest_fragment>')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif ( dot( normal, vViewPosition ) < 0.0 ) normal = - normal;') // some strands were made inside out
        .replace('#include <lights_physical_pars_fragment>', K.softLight(`float ndl = dot( geometryNormal, directLight.direction );
           vec3 tg = normalize( vStrand + geometryNormal * 0.12 ), tg2 = normalize( vStrand - geometryNormal * 0.16 );
           vec3 hv = normalize( directLight.direction + geometryViewDir );
           float sa = sqrt( max( 0.0, 1.0 - pow( dot( tg, hv ), 2.0 ) ) ), sb = sqrt( max( 0.0, 1.0 - pow( dot( tg2, hv ), 2.0 ) ) );
           float through = pow( saturate( dot( -directLight.direction, geometryViewDir ) ), 5.0 );
           reflectedLight.directSpecular += directLight.color * smoothstep( -0.3, 0.5, ndl ) * ( pow( sa, 120.0 ) * 0.030 + pow( sb, 24.0 ) * material.diffuseColor * 0.40 );
           reflectedLight.directDiffuse += directLight.color * through * material.diffuseColor * vec3(1.0,0.74,0.50) * 1.9;
           reflectedLight.directDiffuse += directLight.color * vec3(1.0,0.55,0.28) * 0.10 * pow( 1.0 - saturate( dot( geometryNormal, geometryViewDir ) ), 3.0 ) * smoothstep( -0.6, 0.6, ndl );
           vec3 soft = smoothstep( -0.65, 1.0, ndl ) * directLight.color * 0.85;`));
    };
    return m;
  }

  class Girl {
    static async load() {
      const d = DATA.girl, get = K.unpack(d), g = new Girl();
      const names = Object.keys(DATA.girlPics), pic = {};
      await Promise.all(names.map(async (n) => { pic[n] = await K.picture(DATA.girlPics[n], { data: /N$/.test(n), repeat: /knit/.test(n), aniso: 8 }); }));
      g.build(d.h, get, pic);
      return g;
    }

    build(h, get, pic) {
      this.root = new T.Group();                       // position and direction in the world
      const z = (this.zup = new T.Group()); z.rotation.set(-Math.PI / 2, 0, 0); // the model was made with Z pointing up
      const turn = new T.Group(); turn.rotation.y = Math.PI / 2; turn.add(z); this.root.add(turn);
      // skeleton
      const world = h.bones.map((b) => new T.Matrix4().set(...b.m));
      this.bones = h.bones.map((b, i) => {
        const o = new T.Bone(); o.name = b.name;
        const m = b.parent < 0 ? world[i].clone() : world[b.parent].clone().invert().multiply(world[i]);
        m.decompose(o.position, o.quaternion, o.scale);
        o.userData = { q: o.quaternion.clone(), p: o.position.clone() };
        return o;
      });
      h.bones.forEach((b, i) => { if (b.parent < 0) z.add(this.bones[i]); else this.bones[b.parent].add(this.bones[i]); });
      this.bone = {}; this.bones.forEach((b) => (this.bone[b.name] = b));
      this.restWorld = {}; h.bones.forEach((b, i) => (this.restWorld[b.name] = world[i]));
      this.pitchAxis = {}; for (const n of ['neck_01', 'head']) this.pitchAxis[n] = new V3(1, 0, 0).transformDirection(this.restWorld[n].clone().invert());
      this.chestAxis = [[0, -1, 0], [1, 0, 0], [0, 0, 1]].map((a) => new V3(...a).transformDirection(this.restWorld.spine_03.clone().invert())); // front, side, up
      const headI = h.bones.findIndex((b) => b.name === 'head');
      // eyes can look around on their own
      this.eyes = h.eyes.centers.map((c, i) => {
        const o = new T.Bone(), m = new T.Matrix4().makeTranslation(...c); world.push(m.clone());
        m.premultiply(world[headI].clone().invert()).decompose(o.position, o.quaternion, o.scale);
        o.userData = { q: o.quaternion.clone() }; this.bones[headI].add(o); this.bones.push(o); return o;
      });
      z.updateMatrixWorld(true);
      this.skeleton = new T.Skeleton(this.bones, world.map((m) => m.clone().invert()));
      // clips
      this.clips = {};
      for (const k in h.clips) { const c = h.clips[k]; this.clips[k] = { n: c.frames, speed: c.speed, q: get(c.q), p: get(c.p), loop: k !== 'look' }; }
      this.nb = h.bones.length;

      const geo = (m) => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(new Float32Array(get(m.pos)).map((x) => x / 16000), 3));
        g.setAttribute('normal', new T.BufferAttribute(new Float32Array(get(m.nrm)).map((x) => x / 127), 3));
        g.setAttribute('uv', new T.BufferAttribute(new Float32Array(get(m.uv)).map((x) => x / 16000), 2));
        g.setAttribute('skinIndex', new T.BufferAttribute(get(m.joint).slice(), 4));
        g.setAttribute('skinWeight', new T.BufferAttribute(get(m.weight).slice(), 4, true));
        g.setIndex(new T.BufferAttribute(get(m.idx).slice(), 1));
        if (m.morph) {
          g.morphTargetsRelative = true; this.faces = Object.keys(m.morph);
          g.morphAttributes.position = this.faces.map((f) => new T.BufferAttribute(new Float32Array(get(m.morph[f])).map((x) => x / 50000), 3));
        }
        return g;
      };
      const M = (o) => new T.MeshPhysicalMaterial(o);
      const mat = {
        body: skinLight(M({ map: pic.skin, color: 0xf0cdb4, vertexColors: true, roughness: 0.5, specularIntensity: 0.6, sheen: 0.25, sheenColor: 0xffb08a, sheenRoughness: 0.5 })),
        eyes: M({ map: pic.eye, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.03 }),
        teeth: M({ map: pic.teeth, roughness: 0.3, color: 0xd8d0c4 }),
        lash: new T.MeshStandardMaterial({ map: pic.lash, color: 0x120b08, alphaTest: 0.25, transparent: true, side: T.DoubleSide, roughness: 0.9, depthWrite: false }),
        brow: new T.MeshStandardMaterial({ map: pic.brow, color: 0x3a241a, transparent: true, side: T.DoubleSide, roughness: 0.9, depthWrite: false }),
        sweater: M({ map: pic.knit, normalMap: pic.knitN, normalScale: new T.Vector2(1.3, 1.3), color: 0xffffff, roughness: 0.95, sheen: 0.9, sheenColor: 0xd8b48c, sheenRoughness: 0.55 }),
        skirt: M({ color: 0x1b5a5c, roughness: 0.92, specularIntensity: 0.35, sheen: 0.35, sheenColor: 0x5aa59c, sheenRoughness: 0.6, side: T.DoubleSide, defines: { STANDARD: '', PHYSICAL: '', USE_UV: '' } }),
        hair: hairLight(new T.MeshStandardMaterial({ map: pic.hair, normalMap: pic.hairN, color: new T.Color(2.1, 1.12, 0.66), roughness: 0.75, side: T.DoubleSide, alphaTest: 0.24 })),
      };
      // the knit picture is dark red; keep its pattern, make the wool cream
      mat.sweater.onBeforeCompile = (s) => {
        // the hem always lies over the skirt
        s.vertexShader = s.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\n{ float hem = smoothstep( 1.06, 0.98, position.z ) * step( abs( position.x ), 0.24 ); vec4 near = projectionMatrix * ( mvPosition + vec4( 0.0, 0.0, 0.035 * hem, 0.0 ) ); gl_Position.z = near.z / near.w * gl_Position.w; }");
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { float k = smoothstep( 0.0, 0.20, dot( diffuseColor.rgb, vec3(0.4,0.4,0.2) ) ); diffuseColor.rgb = mix( vec3(0.30,0.235,0.165), vec3(0.80,0.715,0.58), k ); }`);
      };
      // woven cotton, and light shines through it
      mat.skirt.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          { vec2 q = vUv * vec2( 900.0, 700.0 ); float f = clamp( 1.0 - fwidth( q.x ) * 0.45, 0.0, 1.0 ); float th = sin( q.x ) * sin( q.y ); float a = sin( vUv.x * 61.0 + sin( vUv.y * 23.0 ) * 2.0 ) * sin( vUv.y * 47.0 + sin( vUv.x * 31.0 ) * 2.0 ); diffuseColor.rgb *= 1.0 + th * 0.10 * f + a * 0.07; }`);
        s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', K.softLight('vec3 soft = ( dotNL + 0.42 * saturate( -dot( geometryNormal, directLight.direction ) ) ) * directLight.color;'));
      };
      this.mat = mat; this.mesh = {};
      for (const n of ['body', 'eyes', 'teeth', 'lash', 'brow', 'sweater']) {
        const g = geo(h[n]);
        if (n === "body") { // dark shorts under the skirt
          const p = g.attributes.position, c = new Float32Array(p.count * 3).fill(1); for (let i = 0; i < p.count; i++) { const k = smooth(0.50, 0.53, p.getZ(i)) * smooth(0.24, 0.20, Math.abs(p.getX(i))) * smooth(1.05, 1.0, p.getZ(i)); c[i * 3] = 1 - k * 0.965; c[i * 3 + 1] = 1 - k * 0.935; c[i * 3 + 2] = 1 - k * 0.92; }
          g.setAttribute("color", new T.BufferAttribute(c, 3));
        }
        if (n === 'eyes') { const p = g.attributes.position, j = g.attributes.skinIndex; for (let i = 0; i < p.count; i++) j.setX(i, p.getX(i) > 0 ? this.nb : this.nb + 1); }
        const m = new T.SkinnedMesh(g, mat[n]); m.bind(this.skeleton, new T.Matrix4()); m.frustumCulled = false; m.castShadow = n === 'body' || n === 'sweater'; m.receiveShadow = true;
        z.add(m); this.mesh[n] = m;
      }
      this.buildSkirt(h.skirt, get, geo); this.buildHair(h.hair, geo); this.buildSlippers();
      this.w = { run: 1, sprint: 0, look: 0 }; this.time = { run: 0, sprint: 0, look: 0 }; this.face = { smile: 0.5, shock: 0, blink: 0, breath: 0 };
      this.rate = 1; this.gaze = [0, 0]; this.blinkIn = 2; this.t = 0; this.wind = new V3(-0.6, 0, 0); this.velocity = new V3(); this.leftShoe = this.rightShoe = true;
      this.pose(); this.root.updateMatrixWorld(true); this.hairReset();
    }

    /* ---- movement ---- */
    sumW() { let t = 0; for (const k in this.w) t += this.w[k]; return t || 1; }
    /* an extra move from its own file (for example sitting), added when a scene needs it */
    async addMove(name) {
      if (this.clips[name]) return; await K.need(`js/data/moves/${name}.js`); const d = DATA[name], get = K.unpack(d), h = d.h;
      this.clips[name] = { n: h.frames, speed: h.speed, q: get(h.q), p: get(h.p), loop: true }; this.sk.clips[name] = { n: h.skirt.frames, c: h.skirt.count, d: get(h.skirt.data) }; this.time[name] = 0; if (this.w[name] === undefined) this.w[name] = 0; delete DATA[name];
    }
    sample(clip, t, out) {
      const c = this.clips[clip]; let f = c.loop ? ((t * 60) % (c.n - 1) + c.n - 1) % (c.n - 1) : clamp(t * 60, 0, c.n - 1.001);
      const a = Math.floor(f), k = f - a, b = Math.min(a + 1, c.n - 1), n = this.nb * 4;
      for (let i = 0; i < n; i++) out.q[i] = (c.q[a * n + i] * (1 - k) + c.q[b * n + i] * k) / 32767;
      for (let i = 0; i < 3; i++) out.p[i] = c.p[a * 3 + i] * (1 - k) + c.p[b * 3 + i] * k;
      return out;
    }
    pose() {
      const n = this.nb; this.tmp = this.tmp || { q: new Float32Array(n * 4), p: new Float32Array(3) };
      const acc = (this.acc = this.acc || { q: new Float32Array(n * 4), p: new Float32Array(3) }); acc.q.fill(0); acc.p.fill(0);
      const tot = this.sumW(); let ref = null;
      for (const k in this.w) {
        const w = this.w[k] / tot; if (w < 0.001) continue;
        const s = this.sample(k, this.time[k], this.tmp);
        for (let i = 0; i < n; i++) {
          const o = i * 4; let g = w;
          if (ref && acc.q[o] * s.q[o] + acc.q[o + 1] * s.q[o + 1] + acc.q[o + 2] * s.q[o + 2] + acc.q[o + 3] * s.q[o + 3] < 0) g = -w;
          for (let j = 0; j < 4; j++) acc.q[o + j] += s.q[o + j] * g;
        }
        for (let i = 0; i < 3; i++) acc.p[i] += s.p[i] * w; ref = k;
      }
      const q = new Q();
      for (let i = 0; i < n; i++) { const b = this.bones[i]; q.set(acc.q[i * 4], acc.q[i * 4 + 1], acc.q[i * 4 + 2], acc.q[i * 4 + 3]).normalize(); b.quaternion.copy(b.userData.q).multiply(q); }
      const lift = 0.10 + 0.56 * (this.w.look / tot); for (const [n2, k] of [['neck_01', 0.4], ['head', 0.6]]) { const b = this.bone[n2]; b.quaternion.multiply(q.setFromAxisAngle(this.pitchAxis[n2], -lift * k)); }
      const pv = this.bone.pelvis; pv.position.copy(new V3(...acc.p).applyQuaternion(pv.userData.q)).add(pv.userData.p);
      const e = new T.Euler(this.gaze[1], 0, this.gaze[0]); for (const b of this.eyes) b.quaternion.copy(b.userData.q).multiply(q.setFromEuler(e));
    }

    /* ---- skirt: cloth that was simulated beforehand for each movement ---- */
    buildSkirt(h, get, geo) {
      const g = geo(h); this.sk = { src: get(h.src), clips: {}, g };
      for (const k in h.clips) { const c = h.clips[k]; this.sk.clips[k] = { n: c.frames, c: c.count, d: get(c.data) }; }
      const cnt = this.sk.clips.run.c, idx = g.index.array, tri = new Uint16Array(idx.length); for (let i = 0; i < idx.length; i++) tri[i] = this.sk.src[idx[i]];
      Object.assign(this.sk, { cnt, tri, p: new Float32Array(cnt * 3), n: new Float32Array(cnt * 3) });
      g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); g.attributes.position.setUsage(T.DynamicDrawUsage); g.attributes.normal.setUsage(T.DynamicDrawUsage);
      const m = new T.Mesh(g, this.mat.skirt); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; this.zup.add(m); this.mesh.skirt = m;
    }
    updateSkirt() {
      const S = this.sk, P = S.p, N = S.n; P.fill(0); N.fill(0); const tot = this.sumW();
      for (const k in this.w) {
        const w = this.w[k] / tot; if (w < 0.001) continue;
        const c = S.clips[k], cl = this.clips[k], len = cl.n - 1; let f = this.time[k] * 60; f = cl.loop ? ((f % len) + len) % len : clamp(f, 0, len - 0.01); f = Math.min(f / 2, c.n - 1.001);
        const a = Math.floor(f), t = f - a, m = c.c * 3, A = a * m, B = Math.min(a + 1, c.n - 1) * m, wa = (w * (1 - t)) / 16000, wb = (w * t) / 16000;
        for (let i = 0; i < m; i++) P[i] += c.d[A + i] * wa + c.d[B + i] * wb;
      }
      // a little extra flutter near the hem, so no two steps look the same
      const time = this.t, gust = 0.4 + Math.min(1.4, this.wind.length() * 0.3);
      for (let i = 0; i < S.cnt; i++) {
        const o = i * 3, k = smooth(0.62, 0.22, P[o + 2]); if (k <= 0) continue;
        const f = Math.sin(P[o] * 21 + time * 9.1) * Math.sin(P[o + 1] * 17 - time * 7.3 + P[o + 2] * 9); P[o + 1] += f * k * 0.010 * gust; P[o] += f * k * 0.006 * gust;
      }
      const t = S.tri;
      for (let i = 0; i < t.length; i += 3) {
        const a = t[i] * 3, b = t[i + 1] * 3, c = t[i + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; N[a] += x; N[a + 1] += y; N[a + 2] += z; N[b] += x; N[b + 1] += y; N[b + 2] += z; N[c] += x; N[c + 1] += y; N[c + 2] += z;
      }
      const p = S.g.attributes.position.array, n = S.g.attributes.normal.array, s = S.src;
      for (let i = 0; i < s.length; i++) { const a = s[i] * 3, l = 1 / (Math.hypot(N[a], N[a + 1], N[a + 2]) || 1); for (let j = 0; j < 3; j++) { p[i * 3 + j] = P[a + j]; n[i * 3 + j] = N[a + j] * l; } }
      S.g.attributes.position.needsUpdate = S.g.attributes.normal.needsUpdate = true;
    }

    /* ---- hair: hanging chains that the hair mesh and loose strands follow ---- */
    buildHair(h, geo) {
      const g = geo(h), C = 20, S = 8, inv = this.restWorld.head.clone().invert(), hc = new V3().setFromMatrixPosition(this.restWorld.head);
      const P = g.attributes.position, N = g.attributes.normal; let top = -9, low = 9; for (let i = 0; i < P.count; i++) { top = Math.max(top, P.getZ(i)); low = Math.min(low, P.getZ(i)); }
      const cx = 0, cy = hc.y + 0.005, az = top - 0.135, LONG = 1.42; // hair above this height sits on the head; below it moves
      for (let i = 0; i < P.count; i++) if (P.getZ(i) < az) P.setZ(i, az + (P.getZ(i) - az) * LONG);
      low = az + (low - az) * LONG; const L = az - low;
      const ang = (i) => -2.55 + (5.1 * i) / (C - 1); // from cheek, around the back, to the other cheek (0 = straight back)
      const rad = new Float32Array(C), cnt = new Float32Array(C);
      for (let i = 0; i < P.count; i++) { const z = P.getZ(i); if (z > az || z < az - 0.07) continue; const a = Math.atan2(P.getX(i) - cx, P.getY(i) - cy), k = Math.round(((a + 2.55) / 5.1) * (C - 1)); if (k >= 0 && k < C) { rad[k] += Math.hypot(P.getX(i) - cx, P.getY(i) - cy); cnt[k]++; } }
      for (let i = 0; i < C; i++) rad[i] = cnt[i] ? rad[i] / cnt[i] : 0.095;
      const H = (this.hair = { C, S, L, seg: L / (S - 1), rest: [], goal: [], sitGoal: [], p: [], o: [], r: [], g }); this.headInv = inv;
      for (let c = 0; c < C; c++) for (let s = 0; s < S; s++) {
        const a = ang(c), r = rad[c] + 0.004; const v = new V3(cx + Math.sin(a) * r, cy + Math.cos(a) * r, az - H.seg * s); H.rest.push(v.clone().applyMatrix4(inv)); H.p.push(new V3()); H.o.push(new V3()); H.r.push(new V3());
        const back = smooth(0.4, 3.2, s), a2 = a * (1 - 0.48 * back), r2 = r + 0.055 * back; H.goal.push(new V3(cx + Math.sin(a2) * r2, cy + Math.cos(a2) * r2, az - H.seg * s).applyMatrix4(inv));
        const b2 = smooth(0.0, 2.2, s), a3 = a * (1 - 0.74 * b2), r3 = r + 0.075 * b2; H.sitGoal.push(new V3(cx + Math.sin(a3) * r3, cy + Math.cos(a3) * r3, az - H.seg * s).applyMatrix4(inv)); // while sitting: all of it down her back
      }
      // where every hair point sits compared with the chains
      const bind = (pos, nor, strand, count) => {
        const B = { ix: new Uint16Array(count * 8), w: new Float32Array(count * 8), qa: new Uint16Array(count), qb: new Uint16Array(count), qf: new Float32Array(count), n: count, k: new Float32Array(count), s: new Float32Array(count), off: new Float32Array(count * 3), nor: new Float32Array(count * 3), t: new Float32Array(count * 3) }, v = new V3(), q = new V3(), m3 = new T.Matrix3().setFromMatrix4(inv);
        for (let i = 0; i < count; i++) {
          v.fromArray(pos, i * 3); const a = Math.atan2(v.x - cx, v.y - cy); B.k[i] = clamp(((a + 2.55) / 5.1) * (C - 1), 0, C - 1.001); B.s[i] = clamp((az - v.z) / H.seg, -1, S - 1.001);
          this.recipe(B, i);
          v.applyMatrix4(inv); if (B.s[i] > 0) { this.chain(H.rest, B.k[i], B.s[i], q); v.sub(q); } v.toArray(B.off, i * 3);
          q.fromArray(nor, i * 3).applyMatrix3(m3).toArray(B.nor, i * 3); q.fromArray(strand, i * 3).applyMatrix3(m3).toArray(B.t, i * 3);
        }
        return B;
      };
      const strand = new Float32Array(P.count * 3); for (let i = 0; i < P.count; i++) { const k = smooth(az + 0.1, az, P.getZ(i)); new V3((P.getX(i) - cx) * (1 - k) * 4, (P.getY(i) - cy) * (1 - k) * 4, -0.15 - k).normalize().toArray(strand, i * 3); }
      H.main = bind(P.array, N.array, strand, P.count); const lowOf = (B) => new T.BufferAttribute(new Float32Array(B.n).map((_, i) => smooth(0.2, 1.4, B.s[i])), 1); g.setAttribute('low', lowOf(H.main));
      g.setAttribute('strand', new T.BufferAttribute(new Float32Array(P.count * 3), 3)); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight');
      const mesh = new T.Mesh(g, this.mat.hair); mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; this.hairMesh = mesh;
      // loose strands: thin ribbons that make the outline soft and hairy
      const R = K.rng(7), F = 230, J = 14, fp = [], fn = [], ft = [], fi = [], fc = []; H.fly = [];
      for (let f = 0; f < F; f++) {
        const a = -2.35 + 4.7 * R(), r = 0.088 + 0.030 * R(), z0 = az + 0.10 * R() - 0.07, len = L * (0.62 + 0.55 * R()), w = 0.0020 + 0.0018 * R(), bend = (R() - 0.5) * 0.05, b0 = fp.length / 3;
        for (let j = 0; j < J; j++) { const u = j / (J - 1), rr = r + 0.022 * u * R() + 0.012 * u, aa = a + (bend * u * u) / 0.1; for (const s of [-1, 1]) { fp.push(cx + Math.sin(aa) * rr + Math.cos(aa) * s * w * (1 - 0.85 * u), cy + Math.cos(aa) * rr - Math.sin(aa) * s * w * (1 - 0.85 * u), z0 - len * u); fn.push(Math.sin(aa), Math.cos(aa), 0); ft.push(0, 0, -1); fc.push(1, 1, 1, smooth(0, 0.35, u)); } if (j) { const q = b0 + j * 2; fi.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
        H.fly.push(R() * 6.28);
      }
      const fg = new T.BufferGeometry(), nf = fp.length / 3; H.fg = fg; H.J = J; H.flyB = bind(fp, fn, ft, nf);
      for (const n of ['position', 'normal', 'strand']) fg.setAttribute(n, new T.BufferAttribute(new Float32Array(nf * 3), 3)); fg.setIndex(fi); fg.setAttribute('color', new T.Float32BufferAttribute(fc, 4)); fg.setAttribute('low', lowOf(H.flyB));
      const fm = new T.Mesh(fg, hairLight(new T.MeshStandardMaterial({ color: new T.Color(0.0085, 0.0046, 0.0030), vertexColors: true, roughness: 0.75, side: T.DoubleSide, transparent: true, opacity: 0.6, depthWrite: false }))); fm.frustumCulled = false; this.flyMesh = fm;
      this.hairRoot = new T.Group(); this.hairRoot.add(mesh, fm); // in world coordinates
    }
    chain(arr, k, s, out) { // smooth point between the chains
      const { S } = this.hair, a = Math.floor(k), f = k - a, b = Math.floor(s), g = s - b, i = a * S + b;
      const g2 = g * g, g3 = g2 * g, w0 = -0.5 * g3 + g2 - 0.5 * g, w1 = 1.5 * g3 - 2.5 * g2 + 1, w2 = -1.5 * g3 + 2 * g2 + 0.5 * g, w3 = 0.5 * g3 - 0.5 * g2;
      out.set(0, 0, 0);
      for (let c = 0; c < 2; c++) { const o = i + c * S, k2 = c ? f : 1 - f, A = arr[b > 0 ? o - 1 : o], B = arr[o], C2 = arr[b + 1 < S ? o + 1 : o], D = arr[b + 2 < S ? o + 2 : b + 1 < S ? o + 1 : o]; out.addScaledVector(A, w0 * k2).addScaledVector(B, w1 * k2).addScaledVector(C2, w2 * k2).addScaledVector(D, w3 * k2); }
      return out;
    }
    /* on = all hair falls down her back (sitting, seen from behind); off = as always */
    gather(on) { const H = this.hair; H.runGoal = H.runGoal || H.goal; H.goal = on ? H.sitGoal : H.runGoal; this.room = on ? 0.022 : 0; this.flyMesh.visible = !on; /* loose hairs would break up on the sweater */ K.hairOver.value = on ? 0.045 : 0.016; }
    hairReset() { const H = this.hair, m = this.bone.head.matrixWorld; H.goal.forEach((r, i) => { H.p[i].copy(r).applyMatrix4(m); H.o[i].copy(H.p[i]); H.r[i].copy(H.p[i]); }); H.h = 0; H.old = null; }
    /* What the hair can touch: skull, neck, shoulders, back and upper arms, as rounded sticks [from, to, thickness]. */
    bodySticks() {
      const room = this.room || 0, w = (n) => new V3().setFromMatrixPosition(this.bone[n].matrixWorld), m = this.bone.head.matrixWorld, head = new V3().setFromMatrixPosition(m), up = new V3().setFromMatrixColumn(m, 1).normalize(), fw = new V3().setFromMatrixColumn(m, 2).normalize();
      const neck = w('neck_01'), chest = w('spine_03'), sl = w('upperarm_l'), sr = w('upperarm_r'), el = w('lowerarm_l'), er = w('lowerarm_r'), [cf, cr, cu] = this.chestAxis.map((x) => x.clone().transformDirection(this.bone.spine_03.matrixWorld)), at = (f, r, u) => chest.clone().addScaledVector(cf, f).addScaledVector(cr, r).addScaledVector(cu, u);
      const skull = head.clone().addScaledVector(up, 0.095).addScaledVector(fw, 0.012), base = neck.clone().lerp(chest, 0.35);
      this.chest = { o: chest, f: cf, u: cu, top: (sl.clone().add(sr).multiplyScalar(0.5).sub(chest)).dot(cu) };
      return [[skull, skull.clone(), 0.098], [neck, head.clone().addScaledVector(up, 0.03), 0.064], [base, sl, 0.078 + room * 0.7], [base.clone(), sr, 0.078 + room * 0.7], [at(0.01, 0.055, 0.05), at(0.03, 0.045, -0.26), 0.122 + room], [at(0.01, -0.055, 0.05), at(0.03, -0.045, -0.26), 0.122 + room], [sl.clone(), el, 0.060], [sr.clone(), er, 0.060]];
    }
    stepHair(dt) {
      const H = this.hair, { C, S, seg } = H, m = this.bone.head.matrixWorld, b = (H.t1 = H.t1 || new V3()), d = (H.t2 = H.t2 || new V3()), now = this.bodySticks(), n0 = H.p.length;
      const roots = (H.roots = H.roots || H.goal.map(() => new V3())); for (let i = 0; i < n0; i++) roots[i].copy(H.goal[i]).applyMatrix4(m);
      let old = H.old; if (old && old.roots[0].distanceTo(roots[0]) > 0.6) { this.hairReset(); old = null; } // she was put somewhere else
      const steps = clamp(Math.ceil(dt * 180), 1, 6), h = dt / steps, ch = this.chest, sticks = (this.sticks = now.map(([a, c, r]) => [a.clone(), c.clone(), r]));
      for (let it = 0; it < steps; it++) {
        const k = (it + 1) / steps, same = H.h > 0 ? Math.min(3, h / H.h) : 0; H.h = h; // steady even when time runs slower
        if (old) sticks.forEach((q, i) => { q[0].lerpVectors(old.sticks[i][0], now[i][0], k); q[1].lerpVectors(old.sticks[i][1], now[i][1], k); });
        for (let c = 0; c < C; c++) for (let s = 0; s < S; s++) {
          const i = c * S + s, p = H.p[i], o = H.o[i], a = this.va = this.va || new V3(); if (old) a.lerpVectors(old.roots[i], roots[i], k); else a.copy(roots[i]);
          if (s < 1) { o.copy(p); p.copy(a); continue; }
          const n = this.t + c * 0.19, gust = 1 + 0.45 * Math.sin(n * 2.3) + 0.25 * Math.sin(n * 5.1 + s * 0.8);
          b.copy(p).sub(o).multiplyScalar(same); d.copy(b).divideScalar(h); const v = d.length(); if (v > 9) { b.multiplyScalar(9 / v); d.multiplyScalar(9 / v); } b.multiplyScalar(Math.exp(-1.6 * h));
          const ax = (this.wind.x * gust - d.x) * 5.0, ay = (this.wind.y + 0.30 * Math.sin(n * 3.7 + s) * this.air - d.y) * 3.8, az = (this.wind.z + 0.40 * Math.sin(n * 4.3 + s * 1.1) * this.air - d.z) * 4.2;
          o.copy(p); p.add(b); p.x += ax * h * h; p.y += (ay - 9.8) * h * h; p.z += az * h * h;
          d.copy(a).sub(p).multiplyScalar(1 - Math.exp(-(s === 1 ? 26 : s === 2 ? 9 : 2.2) * h)); p.add(d); // hair remembers its shape near the roots
          const f = (p.x - ch.o.x) * ch.f.x + (p.y - ch.o.y) * ch.f.y + (p.z - ch.o.z) * ch.f.z, u = (p.x - ch.o.x) * ch.u.x + (p.y - ch.o.y) * ch.u.y + (p.z - ch.o.z) * ch.u.z, lim = 0.10 - 0.185 * smooth(ch.top + 0.15, ch.top + 0.03, u);
          if (f > lim) { const e = (lim - f) * (1 - Math.exp(-34 * h)); p.addScaledVector(ch.f, e); o.addScaledVector(ch.f, e * 0.85); } // always behind the shoulders
        }
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < C; c++) for (let s = 1; s < S; s++) {
            const i = c * S + s, p = H.p[i], q = H.p[i - 1]; d.copy(p).sub(q); const l = d.length() || 1e-5, e = (l - seg) / l; if (s === 1) p.addScaledVector(d, -e); else { p.addScaledVector(d, -e * 0.6); q.addScaledVector(d, e * 0.4); }
            if (c) { const w = H.p[i - S]; d.copy(p).sub(w); const l2 = d.length() || 1e-5, max = 0.028 + 0.005 * s, min = 0.008; const e2 = l2 > max ? (l2 - max) / l2 : l2 < min ? (l2 - min) / l2 : 0; if (e2) { p.addScaledVector(d, -e2 * 0.35); w.addScaledVector(d, e2 * 0.35); } }
          }
          for (let c = 0; c < C; c++) for (let s = 1; s < S; s++) { const i = c * S + s, p = H.p[i]; for (let j = 0; j < sticks.length; j++) if (this.pushOut(p, sticks[j], j > 5 ? 0.002 : 0.006, j > 5 ? 0.45 : 1) && r === 3) H.o[i].lerp(p, 0.25); }
        }
      }
      H.old = { roots: (H.r0 = H.r0 || roots.map(() => new V3())), sticks: now }; for (let i = 0; i < n0; i++) H.r0[i].copy(roots[i]);
      // what is drawn follows the chains with a tiny delay: nothing can jump within one picture
      const go = this.chest.o, last = (H.go = H.go || go.clone()), k = 1 - Math.exp(-34 * dt); d.copy(go).sub(last); if (d.length() > 0.6) { for (let i = 0; i < n0; i++) H.r[i].copy(H.p[i]); } else for (let i = 0; i < n0; i++) { const q = H.r[i]; q.add(d); if (i % S === 0) q.copy(H.p[i]); else q.lerp(H.p[i], i % S === 1 ? Math.min(1, k * 1.6) : k); } last.copy(go);
    }
    pushOut(p, stick, gap, k) {
      const [a, b, r] = stick, x = b.x - a.x, y = b.y - a.y, z = b.z - a.z, l = x * x + y * y + z * z; let t = l > 1e-9 ? ((p.x - a.x) * x + (p.y - a.y) * y + (p.z - a.z) * z) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = p.x - a.x - x * t, dy = p.y - a.y - y * t, dz = p.z - a.z - z * t, R = r + gap, q = dx * dx + dy * dy + dz * dz; if (q >= R * R) return false; const e = Math.sqrt(q) || 1e-5, f = ((R - e) / e) * k; p.x += dx * f; p.y += dy * f; p.z += dz * f; return true;
    }
    recipe(B, i) {
      const { S } = this.hair, k = B.k[i], s = Math.max(0, B.s[i]), a = Math.floor(k), f = k - a, b = Math.min(S - 1, Math.floor(s)), g = s - b, g2 = g * g, g3 = g2 * g;
      const w = [-0.5 * g3 + g2 - 0.5 * g, 1.5 * g3 - 2.5 * g2 + 1, -1.5 * g3 + 2 * g2 + 0.5 * g, 0.5 * g3 - 0.5 * g2];
      for (let c = 0; c < 2; c++) for (let j = 0; j < 4; j++) { B.ix[i * 8 + c * 4 + j] = (a + c) * S + clamp(b + j - 1, 0, S - 1); B.w[i * 8 + c * 4 + j] = w[j] * (c ? f : 1 - f); }
      const c = Math.round(k) * S; B.qa[i] = c + b; B.qb[i] = c + Math.min(S - 1, b + 1); B.qf[i] = g;
    }
    updateHair() {
      if (!this.sticks) this.sticks = this.bodySticks();
      const H = this.hair, m = this.bone.head.matrixWorld, e = m.elements, S = H.S, n = H.p.length;
      const hq = (H.hq = H.hq || new Q()).setFromRotationMatrix(m), u = (H.u = H.u || new V3()), v = (H.v = H.v || new V3()), tq = (H.tq = H.tq || new Q());
      const cp = (H.cp = H.cp || new Float32Array(n * 3)), cq = (H.cq = H.cq || new Float32Array(n * 4));
      for (let i = 0; i < n; i++) { // how much each piece of chain has turned
        const s = i % S, a = Math.max(0, s - 1) + i - s, b = Math.min(S - 1, s + 1) + i - s; u.copy(H.rest[b]).sub(H.rest[a]).applyQuaternion(hq).normalize(); v.copy(H.r[b]).sub(H.r[a]).normalize(); tq.setFromUnitVectors(u, v).multiply(hq);
        let g = tq.x * hq.x + tq.y * hq.y + tq.z * hq.z + tq.w * hq.w < 0 ? -1 : 1; cq[i * 4] = tq.x * g; cq[i * 4 + 1] = tq.y * g; cq[i * 4 + 2] = tq.z * g; cq[i * 4 + 3] = tq.w * g; cp[i * 3] = H.r[i].x; cp[i * 3 + 1] = H.r[i].y; cp[i * 3 + 2] = H.r[i].z;
      }
      const st = this.sticks, nb = 6, bs = (H.bs = H.bs || new Float32Array(nb * 8)); for (let i = 0; i < nb; i++) { const [a, b, r] = st[i], o = i * 8; bs[o] = a.x; bs[o + 1] = a.y; bs[o + 2] = a.z; bs[o + 3] = b.x - a.x; bs[o + 4] = b.y - a.y; bs[o + 5] = b.z - a.z; bs[o + 6] = 1 / (bs[o + 3] ** 2 + bs[o + 4] ** 2 + bs[o + 5] ** 2 || 1e9); bs[o + 7] = (r + 0.004) ** 2; }
      const put = (B, g, fly) => {
        const P = g.attributes.position.array, N = g.attributes.normal.array, D = g.attributes.strand.array, { off, nor, t, ix, w } = B;
        for (let i = 0; i < B.n; i++) {
          const j = i * 3, s = B.s[i], ox = off[j], oy = off[j + 1], oz = off[j + 2]; let x, y, z, qx = hq.x, qy = hq.y, qz = hq.z, qw = hq.w;
          if (s > 0) {
            const a = B.qa[i] * 4, b = B.qb[i] * 4, f = B.qf[i], r = s < 1 ? s : 1, fa = (1 - f) * r, fb = f * r, h = 1 - r;
            qx = cq[a] * fa + cq[b] * fb + qx * h; qy = cq[a + 1] * fa + cq[b + 1] * fb + qy * h; qz = cq[a + 2] * fa + cq[b + 2] * fb + qz * h; qw = cq[a + 3] * fa + cq[b + 3] * fb + qw * h; const l = 1 / Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw); qx *= l; qy *= l; qz *= l; qw *= l;
          }
          // turn by the quaternion, written out as a small matrix
          const xx = 1 - 2 * (qy * qy + qz * qz), xy = 2 * (qx * qy - qw * qz), xz = 2 * (qx * qz + qw * qy), yx = 2 * (qx * qy + qw * qz), yy = 1 - 2 * (qx * qx + qz * qz), yz = 2 * (qy * qz - qw * qx), zx = 2 * (qx * qz - qw * qy), zy = 2 * (qy * qz + qw * qx), zz = 1 - 2 * (qx * qx + qy * qy);
          if (s <= 0) { x = e[0] * ox + e[4] * oy + e[8] * oz + e[12]; y = e[1] * ox + e[5] * oy + e[9] * oz + e[13]; z = e[2] * ox + e[6] * oy + e[10] * oz + e[14]; }
          else {
            x = xx * ox + xy * oy + xz * oz; y = yx * ox + yy * oy + yz * oz; z = zx * ox + zy * oy + zz * oz;
            for (let k = i * 8, q = k + 8; k < q; k++) { const c = ix[k] * 3, W = w[k]; x += cp[c] * W; y += cp[c + 1] * W; z += cp[c + 2] * W; }
            if (s > 0.6) for (let c = 0; c < nb * 8; c += 8) { // never inside the body
              let dx = x - bs[c], dy = y - bs[c + 1], dz = z - bs[c + 2], T1 = (dx * bs[c + 3] + dy * bs[c + 4] + dz * bs[c + 5]) * bs[c + 6]; T1 = T1 < 0 ? 0 : T1 > 1 ? 1 : T1; dx -= bs[c + 3] * T1; dy -= bs[c + 4] * T1; dz -= bs[c + 5] * T1;
              const l2 = dx * dx + dy * dy + dz * dz; if (l2 < bs[c + 7]) { const f = (Math.sqrt(bs[c + 7] / (l2 || 1e-6)) - 1) * (s < 1.6 ? s - 0.6 : 1); x += dx * f; y += dy * f; z += dz * f; }
            }
            if (fly) { const ph = H.fly[(i / (2 * H.J)) | 0], k = (s / S) * (s / S) * 0.05; x += Math.sin(this.t * 6 + ph + s) * k; y += Math.sin(this.t * 7.3 + ph * 2 + s) * k; z += Math.cos(this.t * 5.2 + ph + s * 1.3) * k; }
          }
          P[j] = x; P[j + 1] = y; P[j + 2] = z; let a = nor[j], b = nor[j + 1], c = nor[j + 2]; N[j] = xx * a + xy * b + xz * c; N[j + 1] = yx * a + yy * b + yz * c; N[j + 2] = zx * a + zy * b + zz * c;
          a = t[j]; b = t[j + 1]; c = t[j + 2]; D[j] = xx * a + xy * b + xz * c; D[j + 1] = yx * a + yy * b + yz * c; D[j + 2] = zx * a + zy * b + zz * c;
        }
        g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.strand.needsUpdate = true;
      };
      put(H.main, H.g); put(H.flyB, H.fg, true);
    }


    /* ---- tsinelas ---- */
    buildSlippers() {
      this.shoes = {};
      for (const s of ['l', 'r']) {
        const o = K.slipper(s === 'l' ? 1 : -1), foot = new V3().setFromMatrixPosition(this.restWorld['foot_' + s]), ball = new V3().setFromMatrixPosition(this.restWorld['ball_' + s]);
        const a = Math.atan2(ball.x - foot.x, -(ball.y - foot.y)); // which way the foot points
        const m = new T.Matrix4().makeRotationZ(a).setPosition(foot.x + Math.sin(a) * 0.055, foot.y - Math.cos(a) * 0.055, 0.0);
        m.premultiply(this.restWorld['foot_' + s].clone().invert()); m.decompose(o.position, o.quaternion, o.scale); this.bone['foot_' + s].add(o); this.shoes[s] = o;
      }
    }

    update(dt) {
      this.t += dt; const g = this.w;
      for (const k in g) if (g[k] > 0.001 || k === 'look') this.time[k] += dt * this.rate;
      this.blinkIn -= dt; if (this.blinkIn < -0.16) this.blinkIn = 1.6 + Math.random() * 2.6; const bl = this.blinkIn < 0 ? Math.sin((-this.blinkIn / 0.16) * Math.PI) : 0;
      const F = { ...this.face, blink: Math.max(this.face.blink, bl * (1 - this.face.shock)) };
      for (const n of ['body', 'lash', 'brow']) this.faces.forEach((f, i) => (this.mesh[n].morphTargetInfluences[i] = F[f] || 0));
      this.pose(); this.root.updateMatrixWorld(true); if (this.extra) this.extra(this); this.air = Math.min(2.2, this.wind.length() * 0.55);
      if (this.shoes) { this.shoes.l.visible = this.leftShoe; this.shoes.r.visible = this.rightShoe; }
      if (dt > 0) this.stepHair(Math.min(dt, 1 / 30)); this.updateHair(); this.updateSkirt();
    }
  }

  /* One slipper: a rubber sole with rounded edges and a Y strap. Toes point to -Y, up is Z. */
  K.slipper = (side = 1) => {
    const out = [], n = 40; // outline of a sole
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, y = -Math.cos(a) * 0.122, k = (y + 0.122) / 0.244; const w = 0.047 - 0.013 * smooth(0.25, 0.62, k) + 0.004 * smooth(0.7, 0.95, k); out.push([Math.sin(a) * w + side * 0.006 * Math.cos(k * 3), y]); }
    const layer = [[0.93, -0.018], [1.0, -0.013], [1.0, 0.0], [0.94, 0.004]], P = [], I = [];
    for (const [s, z] of layer) for (const [x, y] of out) P.push(x * s, y * s, z);
    for (let l = 0; l < 3; l++) for (let i = 0; i < n; i++) { const a = l * n + i, b = l * n + ((i + 1) % n); I.push(a, b + n, b, a, a + n, b + n); }
    const cap = (l, f) => { const c = P.length / 3; P.push(0, 0, layer[l][1]); for (let i = 0; i < n; i++) { const a = l * n + i, b = l * n + ((i + 1) % n); f ? I.push(c, b, a) : I.push(c, a, b); } };
    cap(3, true); cap(0, false);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
    const o = new T.Group(), sole = new T.Mesh(g, new T.MeshPhysicalMaterial({ color: 0xc8402c, roughness: 0.75, side: T.DoubleSide })); o.add(sole);
    const strap = new T.MeshPhysicalMaterial({ color: 0xf2e6d2, roughness: 0.42, clearcoat: 0.25 });
    for (const x of [-1, 1]) { const c = new T.CatmullRomCurve3([new V3(side * -0.006, -0.082, 0.002), new V3(side * -0.006 + x * 0.004, -0.076, 0.026), new V3(x * 0.026, -0.036, 0.046), new V3(x * 0.041, 0.012, 0.026), new V3(x * 0.037, 0.026, 0.002)]); const t = new T.TubeGeometry(c, 22, 0.0052, 8); o.add(new T.Mesh(t, strap)); }
    o.traverse((m) => { if (m.isMesh) m.castShadow = m.receiveShadow = true; });
    return o;
  };
  K.Girl = Girl;
})((window.Kwento = window.Kwento || {}));
