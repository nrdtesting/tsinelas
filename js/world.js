/* The autumn lake: real sky, real trees, wooden walkway, reeds, water and flying leaves. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, lerp, smooth, rng } = K;
  const WATER = -0.46;
  K.WATER = WATER;
  K.SUN = new V3(0.62, 0.30, -0.72).normalize(); // where the sun is, seen from the walkway

  const NOISE = `
    float h21(vec2 p){ p=fract(p*vec2(234.34,435.345)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
    float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
    float fb2(vec2 p){ return .62*vn(p)+.31*vn(p*2.1+vec2(17.1,9.2)); }
    float gust(vec2 p,float t){ return .55+.45*sin(p.x*.35-t*1.3+p.y*.2)+.35*sin(p.x*.9-t*2.7+p.y*.7); }`;
  K.NOISE = NOISE;
  K.HAZE = new T.Color(0.98, 0.62, 0.38).convertSRGBToLinear();

  class World {
    static async load(renderer) {
      const w = new World(), names = Object.keys(DATA.worldPics), pic = {};
      await Promise.all(names.map(async (n) => { pic[n] = await K.picture(DATA.worldPics[n], { data: /N$|R$/.test(n), repeat: /^wood/.test(n), aniso: 8 }); }));
      pic.sky = await K.picture(DATA.sky.plate, {}); pic.leaves = await K.picture(DATA.leaves, { aniso: 8 });
      w.build(renderer, pic); w.moods = new K.Moods(w, renderer); return w;
    }
    build(renderer, pic) {
      const s = (this.scene = new T.Scene()); this.time = { value: 0 }; this.windK = { value: 1 }; this.t = 0; this.pic = pic;
      // light from the real sky
      const d = DATA.sky, raw = atob(d.env), b = new Uint8Array(raw.length); for (let i = 0; i < b.length; i++) b[i] = raw.charCodeAt(i);
      const h = new Uint16Array(b.buffer), px = new Uint16Array(d.w * d.h * 4); for (let i = 0; i < d.w * d.h; i++) { px[i * 4] = h[i * 3]; px[i * 4 + 1] = h[i * 3 + 1]; px[i * 4 + 2] = h[i * 3 + 2]; px[i * 4 + 3] = 15360; }
      const e = new T.DataTexture(px, d.w, d.h, T.RGBAFormat, T.HalfFloatType); e.mapping = T.EquirectangularReflectionMapping; e.magFilter = e.minFilter = T.LinearFilter; e.needsUpdate = true;
      const pm = (this.pm = new T.PMREMGenerator(renderer)); s.environment = pm.fromEquirectangular(e).texture; s.environmentIntensity = 0.85; e.dispose();
      const sun = (this.sun = new T.DirectionalLight(0xffb070, 4.6)); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = 0.014; sun.shadow.bias = -0.0004; sun.shadow.radius = 3;
      Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.4, bottom: -1.4, near: 0.1, far: 16 }); s.add(sun, sun.target);
      const fill = (this.fill = new T.DirectionalLight(0xffcfa6, 1.25)); s.add(fill, fill.target);
      this.buildSky(pic); this.buildLand(); this.buildTrees(pic); this.buildWalk(pic); this.buildReeds(); this.buildWater(); this.buildLeaves();
    }

    buildSky(pic) {
      const m = new T.ShaderMaterial({
        uniforms: { map: { value: pic.sky }, uT: this.time, uX: { value: 0 }, uAsp: { value: 1.6 }, uSun: { value: new T.Vector2(0.5, 0.3) }, uH: { value: 0 } }, depthWrite: false, depthTest: false,
        vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,0.9999,1.); }',
        fragmentShader: `uniform sampler2D map; uniform float uT,uX,uAsp,uH; uniform vec2 uSun; varying vec2 vP; ${NOISE}
          void main(){
            float y=(vP.y-uH)*.5; vec2 q=vec2(.60+(vP.x-uSun.x)*uAsp*.155+uX*.0006, y*.98);
            float up=clamp(y,0.,1.);
            vec2 f=vec2(vn(q*vec2(14.,9.)+uT*.02),vn(q*vec2(11.,13.)-uT*.017))-.5; q+=f*.010*up; q.x+=uT*.00035*up;
            vec3 c=texture2D(map,vec2(q.x,clamp(q.y,.045,.99))).rgb;
            float gl=dot(c,vec3(.3,.55,.15)); c=mix(vec3(gl),c,.86); c=pow(max(c,vec3(1e-4)),vec3(1.18,1.30,1.42))*vec3(1.04,.88,.80);                       // richer, warmer evening
            c=mix(c,c*vec3(.62,.50,.62),smoothstep(.10,.95,up));                    // darker overhead
            vec2 d=(vP-uSun)*vec2(uAsp,1.); float r=length(d);
            c+=vec3(1.0,.50,.20)*exp(-r*2.6)*.55+vec3(1.,.72,.40)*exp(-r*7.)*1.2+vec3(1.,.9,.7)*smoothstep(.066,.052,r)*9.;
            gl_FragColor=vec4(c,1.);
          }`,
      });
      const q = (this.sky = new T.Mesh(new T.PlaneGeometry(2, 2), m)); q.frustumCulled = false; q.renderOrder = -10; this.scene.add(q);
    }

    buildLand() { // the far shore
      const m = new T.ShaderMaterial({
        uniforms: { uHaze: { value: K.HAZE } },
        vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
        fragmentShader: `uniform vec3 uHaze; varying vec3 w; ${NOISE}
          void main(){ float n=fb2(w.xz*vec2(.45,1.1)), g=fb2(w.xz*vec2(9.,3.2)), lf=smoothstep(.60,.78,vn(w.xz*vec2(7.,3.)))*smoothstep(.45,.65,fb2(w.xz*vec2(.35,.6)+4.)); vec3 c=mix(vec3(.085,.045,.014),vec3(.44,.235,.062),smoothstep(.25,.75,n*.55+g*.5)); c=mix(c,vec3(.62,.17,.03),lf*.75); c*=.8+.5*g; c=mix(c,uHaze*.92,smoothstep(12.,85.,-w.z)*.88); gl_FragColor=vec4(c,1.); }`,
      });
      const g = new T.PlaneGeometry(260, 78, 90, 24), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, -0.12 * smooth(-37, -39, y) + smooth(-39, -34, y) * 0.22 + (0.5 + 0.5 * Math.sin(x * 0.11) * Math.sin(y * 0.13)) * 0.5 * smooth(-36, -20, y)); }
      const o = (this.land = new T.Mesh(g, m)); o.rotation.x = -Math.PI / 2; o.position.set(0, WATER + 0.02, -13.5 - 39); this.scene.add(o);
      // blue-ish mountain far away
      const mg = new T.PlaneGeometry(1, 1, 160, 1), mp = mg.attributes.position; const R = rng(4), off = [R() * 9, R() * 9, R() * 9];
      for (let i = 0; i < mp.count; i++) { const u = mp.getX(i) + 0.5; const peak = Math.pow(Math.max(0, 1 - Math.abs(u - 0.40) * 3.1), 1.35) * 1.0 + Math.pow(Math.max(0, 1 - Math.abs(u - 0.78) * 4.0), 1.2) * 0.42; const r = 0.05 * Math.sin(u * 23 + off[0]) + 0.028 * Math.sin(u * 61 + off[1]) + 0.014 * Math.sin(u * 143 + off[2]); mp.setY(i, mp.getY(i) > 0 ? 0.10 + peak * 0.8 + r * (0.4 + peak) : 0); }
      const mm = new T.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 u; void main(){ u=vec2(uv.x,position.y); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 u; ${NOISE} void main(){ float n=fbm(u*vec2(60.,24.)); vec3 c=mix(vec3(.80,.42,.25),vec3(.34,.185,.19),smoothstep(.05,.85,u.y))*(.72+.55*n); gl_FragColor=vec4(c,smoothstep(.0,.10,u.y)*.94); }` });
      const o2 = (this.mount = new T.Mesh(mg, mm)); o2.scale.set(170, 25, 1); o2.position.set(0, -1, -120); o2.renderOrder = -9; o2.frustumCulled = false; this.scene.add(o2);
    }

    buildTrees(pic) {
      const kinds = Object.keys(pic).filter((k) => /_(gold|orange|red)$/.test(k)); this.trees = [];
      const base = { gold: 0.139, orange: 0.139, red: 0.139 }, R = rng(21);
      const geo = new T.PlaneGeometry(1, 1, 10, 10); geo.translate(0, 0.5, 0);
      const mats = {}; for (const k of kinds) mats[k] = (haze, blur, ph, flip) => new T.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { map: { value: pic[k] }, uT: this.time, uW: this.windK, uHaze: { value: K.HAZE }, uK: { value: haze }, uB: { value: blur }, uP: { value: ph }, uF: { value: flip } },
        vertexShader: `uniform float uT,uW,uP,uF; varying vec2 vUv; varying float vH; void main(){ vUv=vec2(uF>0.?uv.x:1.-uv.x,uv.y); vec3 p=position; float k=pow(max(0.0001,uv.y-.28),1.5); float g=uW*(.6+.4*sin(uT*.7+uP)); p.x+=k*(sin(uT*1.5+uP+uv.y*2.)*.016+.012)*g; p.x+=k*sin(uT*3.7+uP*2.+uv.x*7.)*.004*g; p.y+=k*sin(uT*2.9+uv.x*9.+uP)*.004*g; vH=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
        fragmentShader: `uniform sampler2D map; uniform float uT,uK,uB,uW,uP; uniform vec3 uHaze; varying vec2 vUv; varying float vH; ${NOISE}
          void main(){ if(texture2D(map,vUv,uB+2.).a<.01) discard; float leaf=smoothstep(.30,.45,vUv.y); vec2 q=vUv*46.; vec2 j=vec2(sin(uT*7.+vn(q)*18.+uP),cos(uT*6.1+vn(q+7.)*18.))*.0013*leaf*uW;
            vec4 c=texture2D(map,vUv+j,uB); if(c.a<.02) discard; vec3 l=c.rgb; l*=1.75+.5*sin(uT*5.+vn(q*1.3)*22.)*leaf*.35;
            l+=vec3(1.,.42,.10)*l*leaf*1.1; l=mix(l,uHaze*(.80+.25*vH),uK); gl_FragColor=vec4(l,c.a); }` });
      const rows = [ // distance, how many, spacing, size, haze, blur
        [-74, 26, 5.2, 9.0, 0.72, 2.2], [-50, 22, 4.6, 7.6, 0.48, 1.6], [-33, 14, 5.4, 6.8, 0.24, 1.0], [-20, 7, 9.0, 6.4, 0.07, 0.5]];
      rows.forEach(([z, n, gap, size, haze, blur], r) => {
        for (let i = 0; i < n; i++) {
          const k = kinds[Math.floor(R() * kinds.length)], s = size * (0.78 + 0.5 * R()), m = new T.Mesh(geo, mats[k](haze, blur, R() * 9, R() > 0.5 ? 1 : -1)); m.scale.set(s, s, 1);
          m.userData = { x: (i + (R() - 0.5) * 0.7) * gap, span: n * gap }; m.position.set(0, WATER + 0.12 - s * (/^\D*01/.test(k) ? 0.054 : 0.139), z + R() * 2); m.renderOrder = -8 + r; m.frustumCulled = false; this.scene.add(m); this.trees.push(m);
        }
      });
    }

    buildWalk(pic) { // wooden planks, posts and lamps
      const N = 96, W = 0.172, len = 1.55, R = rng(5); this.plankW = W; this.plankN = N;
      const g = new T.BoxGeometry(W - 0.012, 0.042, len, 1, 1, 6), uv = g.attributes.uv, po = g.attributes.position, no = g.attributes.normal;
      for (let i = 0; i < uv.count; i++) { const up = Math.abs(no.getY(i)) > 0.5, along = po.getZ(i) / 1.9, across = up ? po.getX(i) : po.getY(i); uv.setXY(i, across / 1.0 + 0.09, along); }
      g.setAttribute('seed', new T.InstancedBufferAttribute(new Float32Array(N).map(() => R()), 1));
      const m = new T.MeshStandardMaterial({ map: pic.wood, normalMap: pic.woodN, roughnessMap: pic.woodR, color: 0xffffff, roughness: 1, normalScale: new T.Vector2(1.2, 1.2) });
      m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float seed; varying float vS;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvS=seed; vec2 o=vec2(floor(seed*8.)*.125,fract(seed*7.31)); vMapUv+=o; vNormalMapUv+=o; vRoughnessMapUv+=o;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS;').replace('#include <map_fragment>', '#include <map_fragment>\n{ float l=dot(diffuseColor.rgb,vec3(.33)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(l)*vec3(1.12,.98,.80),.55)*(1.9+1.1*fract(vS*13.7)); }'); };
      const o = (this.planks = new T.InstancedMesh(g, m, N)); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; this.dip = new Float32Array(N); this.tilt = new Float32Array(N).map(() => (R() - 0.5) * 0.014); this.scene.add(o);
      const dark = new T.MeshStandardMaterial({ map: pic.wood, normalMap: pic.woodN, roughness: 0.95, color: new T.Color(1.5, 1.2, 0.95) });
      const beam = new T.Mesh(new T.BoxGeometry(60, 0.13, 0.09), dark); beam.position.set(0, -0.10, len / 2 - 0.16); const beam2 = beam.clone(); beam2.position.z = -len / 2 + 0.16; this.beams = [beam, beam2]; for (const x of this.beams) { x.castShadow = x.receiveShadow = true; this.scene.add(x); }
      const pg = new T.CylinderGeometry(0.062, 0.072, 1.5, 14, 4); this.posts = [];
      for (let i = 0; i < 10; i++) for (const z of [len / 2 - 0.05, -len / 2 + 0.05]) { const p = new T.Mesh(pg, dark); p.castShadow = p.receiveShadow = true; p.userData = { x: i * 2.4 + (z < 0 ? 0.1 : 0), span: 24 }; p.position.set(0, -0.62 + (z > 0 ? 0.03 : 0.0), z); p.rotation.y = i; this.scene.add(p); this.posts.push(p); }
      this.lamps = [];
      for (let i = 0; i < 3; i++) {
        const l = new T.Group(), pole = new T.Mesh(new T.CylinderGeometry(0.026, 0.034, 2.7, 12), dark); pole.position.y = 1.3; const arm = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 0.46, 8), dark); arm.rotation.z = Math.PI / 2; arm.position.set(0.2, 2.6, 0);
        const swing = new T.Group(); swing.position.set(0.38, 2.6, 0); const rope = new T.Mesh(new T.CylinderGeometry(0.004, 0.004, 0.16, 6), dark); rope.position.y = -0.08;
        const glow = new T.Mesh(new T.SphereGeometry(0.105, 24, 18), new T.MeshBasicMaterial({ color: new T.Color(3.4, 1.75, 0.62) })); glow.scale.y = 1.18; glow.position.y = -0.28; const cap = new T.Mesh(new T.CylinderGeometry(0.045, 0.062, 0.03, 16), dark); cap.position.y = -0.155; const cap2 = cap.clone(); cap2.position.y = -0.405;
        swing.add(rope, glow, cap, cap2); l.add(pole, arm, swing); l.position.z = -len / 2 - 0.02; l.userData = { x: i * 8.5 + 3, span: 25.5, swing, glow, ph: i * 2 }; l.traverse((x) => { if (x.isMesh && x !== glow) x.castShadow = true; }); this.scene.add(l); this.lamps.push(l);
      }
    }

    buildReeds() { // thousands of grass blades, each one bends in the wind
      const seg = 5, P = [], I = []; for (let i = 0; i <= seg; i++) { const y = i / seg, w = 1 - Math.pow(y, 1.6) * 0.95; P.push(-w, y, 0, w, y, 0); if (i) { const q = i * 2; I.push(q - 2, q - 1, q, q, q - 1, q + 1); } }
      const make = (n, span, place, near) => {
        const R = rng(near ? 77 : 78), g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); const A = new Float32Array(n * 4), B = new Float32Array(n * 4);
        for (let i = 0; i < n; i++) { const q = place(R); A.set([q[0], q[1], q[2], q[3]], i * 4); B.set([(R() - 0.5) * 0.9, R(), (near ? 0.0016 + 0.0032 * R() : 0.004 + 0.005 * R()), R()], i * 4); }
        g.setAttribute('a', new T.InstancedBufferAttribute(A, 4)); g.setAttribute('b', new T.InstancedBufferAttribute(B, 4)); g.instanceCount = n;
        const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { uT: this.time, uW: this.windK, uX: { value: 0 }, uSpan: { value: span }, uHaze: { value: K.HAZE }, uPush: { value: new V3(0, -9, 0) } },
          vertexShader: `attribute vec4 a,b; uniform float uT,uW,uX,uSpan; uniform vec3 uPush; varying float vH2,vC,vD; varying vec3 vN; ${NOISE}
            void main(){ float y=position.y; float x=mod(a.x-uX+uSpan*.5,uSpan)-uSpan*.5+uX; float g=gust(vec2(x,a.z),uT)*uW; float bend=b.x*.55+.16*g+.05*sin(uT*4.2+b.y*20.)*uW;
              float push=exp(-pow((x-uPush.x)*1.6,2.))*uPush.z*(b.y>.5?1.:-1.)*step(abs(a.z),1.4); bend+=push;
              float c=y*y; vec3 p=vec3(x+bend*c*a.w*.75+position.x*b.z*(1.+.8*b.w),a.y+y*a.w*(1.-.22*bend*bend*y),a.z+b.x*.25*c*a.w+sin(b.y*40.)*c*a.w*.12);
              vH2=y; vC=b.w; vN=normalize(vec3(b.y-.5,.3,position.x*.6)); vec4 v=viewMatrix*vec4(p,1.); vD=-p.z; gl_Position=projectionMatrix*v; }`,
          fragmentShader: `varying float vH2,vC,vD; uniform vec3 uHaze; void main(){ float vY=clamp(vH2,0.,1.); vec3 lo=mix(vec3(.022,.013,.005),vec3(.060,.030,.009),vC), hi=mix(vec3(.26,.115,.026),vec3(.62,.32,.085),fract(vC*7.3)); if(vC>.88) hi=vec3(.16,.13,.035); vec3 c=mix(lo,hi,pow(vY,1.15)); c+=vec3(1.,.48,.14)*pow(vY,5.)*.42*fract(vC*3.1); c=mix(c,uHaze*.9,smoothstep(8.,40.,vD)*.55); gl_FragColor=vec4(c,1.); }` });
        const o = new T.Mesh(g, m); o.frustumCulled = false; this.scene.add(o); return o;
      };
      const clump = (x) => 0.5 + 0.5 * Math.sin(x * 1.3) * Math.sin(x * 0.47 + 1);
      this.reeds = [ // behind the walkway, in front of it, and on the far shore
        make(4600, 26, (R) => { let x, k; do { x = R() * 26; k = clump(x); } while (R() > 0.02 + k * k * 1.1); return [x, WATER - 0.08, -1.05 - R() * R() * 2.0, 0.40 + 1.0 * R() * (0.35 + k * 0.75)]; }, true),
        make(900, 26, (R) => { let x, k; do { x = R() * 26; k = clump(x + 4); } while (R() > k * k * k); return [x, WATER - 0.1, 0.95 + R() * 0.6, 0.22 + 0.42 * R() * (0.4 + k * 0.7)]; }, true),
        make(4200, 60, (R) => [R() * 60, WATER - 0.05, -13.2 - R() * 3, 0.45 + 0.8 * R()], false),
        make(6500, 46, (R) => { const z = R(); return [R() * 46, WATER + 0.12, -15.5 - z * z * 17, 0.16 + 0.34 * R()]; }, false)];
    }

    buildWater() {
      this.rt = new T.WebGLRenderTarget(16, 16, { type: T.HalfFloatType, samples: 0 }); this.mirror = new T.PerspectiveCamera();
      this.rip = Array.from({ length: 6 }, () => new T.Vector4(0, 0, -99, 0)); this.ripI = 0;
      const m = (this.waterMat = new T.ShaderMaterial({ uniforms: { map: { value: this.rt.texture }, uT: this.time, uRes: { value: new T.Vector2(1, 1) }, uSun: { value: K.SUN }, uHaze: { value: K.HAZE }, uRip: { value: this.rip }, uW: this.windK },
        vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
        fragmentShader: `uniform sampler2D map; uniform float uT,uW; uniform vec2 uRes; uniform vec3 uSun,uHaze; uniform vec4 uRip[6]; varying vec3 w; ${NOISE}
          float hgt(vec2 p){ float s=vn(p*vec2(1.1,2.6)+vec2(uT*.30,uT*.22))*.55+vn(p*vec2(2.7,6.2)+vec2(-uT*.42,uT*.36))*.26+vn(p*vec2(6.5,14.)+vec2(uT*.7,-uT*.6))*.11+vn(p*vec2(15.,30.)+vec2(-uT*.9,uT))*.045;
            if(p.y>-2.6) for(int i=0;i<6;i++){ float a=uT-uRip[i].z; if(a>0.&&a<3.){ float r=length((p-uRip[i].xy)*vec2(1.,1.3)); s+=sin((r-a*.75)*34.)*exp(-pow((r-a*.75)*7.,2.))*exp(-a*1.3)*uRip[i].w; } } return s; }
          void main(){ vec2 p=w.xz; float dist=length(cameraPosition-w), e=.006+dist*.0011; float h=hgt(p); vec3 n=normalize(vec3((h-hgt(p+vec2(e,0.)))/e*.105,1.,(h-hgt(p+vec2(0.,e)))/e*.105)); n=normalize(mix(vec3(0.,1.,0.),n,clamp(9./dist,.12,1.)));
            vec3 v=normalize(cameraPosition-w); vec2 s=gl_FragCoord.xy/uRes; s.y=1.-s.y; vec2 off=vec2(n.x*.16,-abs(n.z)*.34+n.z*.10); vec3 r=texture2D(map,clamp(s+off,.002,.998)).rgb;
            r=mix(r,texture2D(map,clamp(s+off*1.6+vec2(.002,0.),.002,.998)).rgb,.4);
            float f=.06+.94*pow(1.-max(dot(n,v),0.),4.2); vec3 deep=vec3(.020,.018,.016)+vec3(.07,.035,.012)*(1.-f); vec3 c=mix(deep,r,clamp(f*1.02+.10,0.,1.));
            vec3 hv=normalize(v+uSun); float g=pow(max(dot(n,hv),0.),420.); c+=vec3(1.,.62,.28)*g*7.; c=mix(c,uHaze*.8,smoothstep(14.,70.,-w.z)*.35); gl_FragColor=vec4(c,1.); }` }));
      const o = (this.water = new T.Mesh(new T.PlaneGeometry(240, 44), m)); o.rotation.x = -Math.PI / 2; o.position.set(0, WATER, 6.4); o.frustumCulled = false; this.scene.add(o);
    }
    ripple(x, z, k = 0.2) { if (this.mood && this.mood.ice) return; this.rip[this.ripI++ % 6].set(x, z, this.time.value, k); }

    buildLeaves() {
      const N = 110, R = rng(33), tex = this.pic.leaves;
      const g = new T.PlaneGeometry(0.8, 1.6, 3, 5), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, -0.45 * p.getX(i) ** 2 - 0.16 * p.getY(i) ** 2); g.computeVertexNormals(); g.setAttribute('cell', new T.InstancedBufferAttribute(new Float32Array(N).map(() => Math.floor(R() * 8)), 1));
      const m = new T.MeshStandardMaterial({ map: tex, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.7 }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cell;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv.x = ( vMapUv.x + cell ) * 0.125;'); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', K.softLight('vec3 soft = ( dotNL + .75*saturate(-dot(geometryNormal,directLight.direction)) ) * directLight.color;')); };
      const o = (this.leafMesh = new T.InstancedMesh(g, m, N)); o.frustumCulled = false; o.castShadow = false; const cols = [0xf08a3a, 0xd8502a, 0xf4b83c, 0xc8662a, 0xf6d468]; this.leaf = [];
      for (let i = 0; i < N; i++) { o.setColorAt(i, new T.Color(cols[Math.floor(R() * 5)])); this.leaf.push({ x: (R() - 0.5) * 12, y: R() * 3.4 - 0.3, z: -3.6 + R() * 6.2, a: R() * 6, b: R() * 6, c: R() * 6, va: 1 + R() * 3, vb: 1 + R() * 2.5, s: 0.030 + 0.026 * R(), f: 0.35 + 0.35 * R(), ph: R() * 9 }); }
      this.scene.add(o); this.m4 = new T.Matrix4(); this.eu = new T.Euler(); this.q = new T.Quaternion();
    }

    update(dt, cam, wind) {
      this.t += dt; this.time.value = this.t; const X = cam.position.x, wrap = (o, x, span) => { o.position.x = ((((x - X + span / 2) % span) + span) % span) - span / 2 + X; };
      const wide = (z, r) => ((cam.position.z - z) / cam.projectionMatrix.elements[0]) + r;
      for (const t of this.trees) { wrap(t, t.userData.x, t.userData.span); t.visible = Math.abs(t.position.x - X) < wide(t.position.z, t.scale.x * 0.55); } for (const p of this.posts) wrap(p, p.userData.x, p.userData.span);
      for (const l of this.lamps) { wrap(l, l.userData.x, l.userData.span); l.userData.swing.rotation.z = -0.10 * this.windK.value + 0.07 * Math.sin(this.t * 2.1 + l.userData.ph) * this.windK.value; }
      this.land.position.x = this.water.position.x = X; this.mount.position.x = X * 0.985 - 4; for (const b of this.beams) b.position.x = Math.round(X / 1) * 1; for (const r of this.reeds) r.material.uniforms.uX.value = X;
      const N = this.plankN, W = this.plankW, first = Math.floor(X / W) - N / 2, sc = new V3(1, 1, 1), v = new V3(), q = this.q;
      for (let i = 0; i < N; i++) { const id = first + i, k = ((id % N) + N) % N; this.dip[k] *= Math.exp(-9 * dt); this.eu.set(this.dip[k] * 0.4, 0, this.tilt[k]); this.m4.compose(v.set(id * W, -0.021 - this.dip[k], 0), q.setFromEuler(this.eu), sc); this.planks.setMatrixAt(k, this.m4); } this.planks.instanceMatrix.needsUpdate = true;
      this.leaf.forEach((l, i) => { if (i >= this.leafMesh.count) return; l.a += l.va * dt; l.b += l.vb * dt; l.x += (wind * (0.75 + 0.35 * Math.sin(this.t * 0.9 + l.ph)) + Math.sin(l.a) * 0.35) * dt; l.y += (-l.f + Math.sin(l.b * 1.3) * 0.32 + 0.25 * Math.max(0, Math.sin(this.t * 0.6 + l.ph))) * dt; l.z += Math.cos(l.a * 0.7) * 0.25 * dt; if (l.y < WATER) { if (Math.random() < 0.3) this.ripple(l.x, l.z, 0.05); l.y = 3.3 + Math.random(); } l.x = ((((l.x - X + 6) % 12) + 12) % 12) - 6 + X; this.eu.set(l.a, l.b, l.a * 0.6 + l.ph); this.m4.compose(v.set(l.x, l.y, l.z), q.setFromEuler(this.eu), sc.setScalar(l.s)); this.leafMesh.setMatrixAt(i, this.m4); }); this.leafMesh.instanceMatrix.needsUpdate = true;
      const S = K.SUN; this.sun.position.set(this.focus.x + S.x * 7, 0.7 + S.y * 9, S.z * 7); this.sun.target.position.set(this.focus.x, 0.6, 0); this.fill.position.set(this.focus.x + 2.5, 2.2, 6); this.fill.target.position.set(this.focus.x, 0.8, 0); this.moods.tick(cam);
    }
    /* The mood of the place, see moods.js. prepareMood loads quietly, setMood changes at once (call it while the screen is covered). seed = a number for a slightly different look every time. */
    prepareMood(name) { return this.moods.prepare(name); }
    setMood(name, renderer, app = K.app, seed) { return this.moods.set(name, app, seed); }
    /* Only in the mood 'sunset' (the last scene): k 0 = golden hour, 0.5 = the sun slides behind the ridge, 1 = blue dusk with lamps. Call it every frame, it only changes numbers. */
    sunset(k) { if (this.mood.name === 'sunset') K.sunset.at(this.moods, k); }
    step(x) { const k = ((Math.round(x / this.plankW) % this.plankN) + this.plankN) % this.plankN; for (let d = -1; d < 2; d++) this.dip[(k + d + this.plankN) % this.plankN] = d ? 0.004 : 0.010; this.ripple(x + 0.1, 0.8, 0.09); }

    renderMirror(r, cam, w, h) {
      if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
      const m = this.mirror; m.copy(cam, false); m.position.y = 2 * WATER - cam.position.y; m.rotation.set(-cam.rotation.x, cam.rotation.y, 0); m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrix.elements[9] *= -1; m.updateMatrixWorld(true);
      const P = m.projectionMatrix.elements, pl = (this.cut = this.cut || new T.Plane()).set(new V3(0, 1, 0), -WATER + 0.004).applyMatrix4(m.matrixWorldInverse), n = pl.normal, qx = (Math.sign(n.x) + P[8]) / P[0], qy = (Math.sign(n.y) + P[9]) / P[5], qw = (1 + P[10]) / P[14], k = 2 / (n.x * qx + n.y * qy - n.z + pl.constant * qw);
      P[2] = n.x * k; P[6] = n.y * k; P[10] = n.z * k + 1; P[14] = pl.constant * k; m.projectionMatrixInverse.copy(m.projectionMatrix).invert();
      const tiny = [this.leafMesh, this.reeds[1], this.reeds[3], ...this.moods.tiny, ...(this.noMirror || [])].filter((o) => o.visible); for (const o of tiny) o.visible = false;
      this.water.visible = false; const old = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); const u = this.sky.material.uniforms, hz = u.uH.value, sy = u.uSun.value.y; u.uH.value = -hz; u.uSun.value.y = sy - 2 * hz; r.render(this.scene, m); u.uH.value = hz; u.uSun.value.y = sy; r.setRenderTarget(null); r.shadowMap.autoUpdate = old; this.water.visible = true; for (const o of tiny) o.visible = true;
    }
  }
  K.World = World;
})((window.Kwento = window.Kwento || {}));
