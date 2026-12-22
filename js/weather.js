/* The air of every mood: snowfall, blowing powder, pollen, butterflies, fireflies, mist, glowing dust, far birds,
   and everything a heavy or a small foot throws up: water, foam, ice chips, powder snow, dust, breath.
   Nearly all of it moves on the graphics card: a particle only gets its start values, the shader knows where it is now. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, lerp, damp, smooth, rng } = K, WATER = -0.46, FAR = 14.4; // FAR = camera distance at zoom 1.6

  /* One small seamless picture with four kinds of noise: soft clouds, round billows, other clouds, foam lace. */
  K.noisePic = () => {
    if (K.noiseTex) return K.noiseTex; const S = 256, px = new Uint8Array(S * S * 4), R = rng(91), ga = new Float32Array(512 * 2), pm = new Uint8Array(1024);
    for (let i = 0; i < 512; i++) { const a = R() * 6.2832; ga[i * 2] = Math.cos(a); ga[i * 2 + 1] = Math.sin(a); } for (let i = 0; i < 1024; i++) pm[i] = R() * 256;
    const per = (x, y, n, s) => { const X = Math.floor(x), Y = Math.floor(y), u = x - X, v = y - Y, X1 = (X + 1) % n, Y1 = (Y + 1) % n, g = (i, j, a, b) => { const q = pm[pm[(i % n) + s] + j + s * 3] * 2; return ga[q] * a + ga[q + 1] * b; }; const fu = u * u * u * (u * (u * 6 - 15) + 10), fv = v * v * v * (v * (v * 6 - 15) + 10); return lerp(lerp(g(X, Y % n, u, v), g(X1, Y % n, u - 1, v), fu), lerp(g(X, Y1, u, v - 1), g(X1, Y1, u - 1, v - 1), fu), fv); };
    const C = 9, cx = new Float32Array(C * C).map(() => R()), cy = new Float32Array(C * C).map(() => R());
    const near = (x, y, n, sd) => { const X = Math.floor(x), Y = Math.floor(y); let f = 9; for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const q = pm[pm[((X + u + n) % n) + sd] + ((Y + v + n) % n) + 300], dx = X + u + pm[q] / 256 - x, dy = Y + v + pm[q + 256] / 256 - y, d = dx * dx + dy * dy; if (d < f) f = d; } return f; };
    for (let j = 0, o = 0; j < S; j++) for (let i = 0; i < S; i++, o += 4) {
      let a = 0, b = 0, c = 0, k = 1, n = 4; for (let q = 0; q < 5; q++) { const x = (i / S) * n, y = (j / S) * n; a += k * per(x, y, n, 1 + q * 7); if (q < 3) b += k * Math.min(1, near(x + a * 0.25, y + a * 0.2, n, 50 + q * 31)); if (q < 4) c += k * per(x * 1.5, y * 1.5, n * 1.5, 90 + q * 7); k *= 0.52; n *= 2; }
      const wx = (i / S) * C + c * 0.45, wy = (j / S) * C + a * 0.45, X = Math.floor(wx), Y = Math.floor(wy); let f1 = 9, f2 = 9;
      for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) { const q = ((X + u + C) % C) + ((Y + v + C) % C) * C, dx = X + u + cx[q] - wx, dy = Y + v + cy[q] - wy, d = Math.sqrt(dx * dx + dy * dy); if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d; }
      px[o] = 255 * clamp(0.5 + a * 0.72); px[o + 1] = 255 * clamp(1.08 - b * 1.25); px[o + 2] = 255 * clamp(0.5 + c * 0.78); px[o + 3] = 255 * clamp(1 - (f2 - f1) * 2.1);
    }
    const t = (K.noiseTex = new T.DataTexture(px, S, S, T.RGBAFormat)); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  };

  /* Per mood: the light (sun, shade) and what floats in the air. */
  const MOODS = {
    taglagas: { wet: 1.15, sun: [2.0, 1.05, 0.48], amb: [0.62, 0.42, 0.34], lamp: 0.02, air: { n: 46, kind: 1, z: [-7, 6, 1], h: [-0.2, 2.6], size: [0.002, 0.005], rise: [-0.03, 0.03], sway: [0.12, 0.5, 0.5], col: [1.2, 0.72, 0.34], a: 0.55, twinkle: 1 } },
    taglamig: { sun: [1.05, 0.96, 0.86], amb: [0.66, 0.74, 0.88], lamp: 0.05, ice: 1, snow: 1, breath: 1, air: { n: 2400, kind: 0, z: [-13.5, 12.5, 0.9], size: [0.007, 0.022], rise: [0.7, 1.25], sway: [0.07, 1.9, 1.0], col: [1.06, 1.06, 1.08], a: 1 }, fog: { n: 9, h: [0.30, 0.62], a: 0.30, speed: 1.35 }, powder: 0.75 },
    taginit: { sun: [1.9, 1.62, 1.15], amb: [0.62, 0.74, 0.86], lamp: 0, air: { n: 240, kind: 1, z: [-7, 7, 1], h: [-0.2, 2.9], size: [0.005, 0.012], rise: [-0.05, 0.03], sway: [0.16, 0.5, 0.5], col: [1.7, 1.45, 0.9], a: 1, twinkle: 1 }, fly: 'summer' },
    buwan: { wet: 1.75, sun: [0.62, 0.80, 1.08], amb: [0.13, 0.19, 0.30], lamp: 0.05, night: 1, breath: 0.6, air: { n: 64, kind: 2, z: [-6.5, 1.6, 1], h: [-0.32, 1.15], size: [0.013, 0.018], rise: [-0.02, 0.02], sway: [0.34, 0.55, 0.12], col: [3.4, 4.6, 0.9], a: 1, blink: 1 }, fog: { n: 9, h: [0.7, 1.5], a: 0.22, speed: 0.22 }, fly: 'moth' },
    eklipse: { wet: 1.35, sun: [0.95, 0.80, 0.74], amb: [0.22, 0.20, 0.26], lamp: 0.045, night: 0.8, breath: 0.5, air: { n: 260, kind: 1, z: [-8, 7.5, 1], h: [-0.4, 3.0], size: [0.005, 0.013], rise: [0.02, 0.10], sway: [0.20, 0.4, 0.35], col: [2.1, 1.4, 0.82], a: 1, twinkle: 0.6 }, fly: 'birds' },
  };

  /* Things that get thrown. drag, gravity, how much it grows, opacity. The same table is used by the shader. */
  const DROP = 0, SPRAY = 1, POWDER = 2, CHIP = 3, BREATH = 4, DUST = 5, GRAIN = 6;
  const PH = [[0.5, -9.8, 0, 0.95], [2.6, -3.4, 3.4, 0.34], [3.4, -1.1, 3.0, 0.52], [0.35, -9.8, 0, 1], [3.6, 0.10, 4.6, 0.28], [3.2, -0.45, 3.6, 0.34], [1.9, -7.5, 0, 0.95]];
  const flo = (x) => (Number.isInteger(x) ? x + '.' : String(x));
  const MIX = { transparent: true, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };

  const LIGHT = `uniform vec3 uAmb,uSunC; uniform vec2 uSun,uRes; uniform float uPx,uT,uExp,uCamV,uWind,uWet; `;
  const inst = (g, n, names) => { const o = {}; for (const [k, size, dyn] of names) { const a = (o[k] = new T.InstancedBufferAttribute(new Float32Array(n * size), size)); if (dyn) a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); } g.instanceCount = n; return o; };
  const quad = (w = 1, h = 1) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-w, -h, 0, w, -h, 0, -w, h, 0, w, h, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]); return g; };

  K.Weather = class {
    constructor(world) {
      this.world = world; this.t = 0; this.drift = 0; this.past = new Float32Array(18); this.grid = 0; this.wind = -1; this.camV = 0; this.exp = 0.008; this.R = rng(7); this.v = new V3(); this.name = 'taglagas'; this.on = 1;
      const s = world.sky.material.uniforms, lamp = (this.lampAt = [0, 1, 2].map(() => new T.Vector4(0, 0, 0, 0)));
      this.u = { uT: { value: 0 }, uNo: { value: K.noisePic() }, uDrift: { value: 0 }, uGrid: { value: 0 }, uPast: { value: this.past }, uX: { value: 0 }, uPx: { value: 2000 }, uRes: { value: new T.Vector2(1440, 800) }, uSun: { value: new T.Vector2(0.46, 0.4) }, uExp: { value: 0.008 }, uWet: { value: 1 }, uCamV: { value: 0 }, uWind: { value: -1 }, uAmb: { value: new V3(1, 1, 1) }, uSunC: { value: new V3(1, 1, 1) }, uLamp: { value: lamp }, uWide: { value: 0.8 }, uTop: { value: new T.Vector2(1.5, 0.2) } };
      this.root = new T.Group(); this.root.matrixAutoUpdate = false; world.scene.add(this.root);
      this.makeAir(); this.makeFog(); this.makePowder(); this.makeFlyers(); this.makeBurst(); this.makeCrown(); this.makeMarks();
      this.all = [this.air, this.fog, this.powder, this.flyers, this.burstM, this.crown, this.marks]; for (const o of this.all) { o.frustumCulled = false; o.visible = false; this.root.add(o); }
      (world.noMirror = world.noMirror || []).push(this.fog, this.powder, this.flyers, this.marks, this.burstM); this.set('taglagas');
    }
    mat(vs, fs, extra = {}, opt = {}) { return new T.ShaderMaterial({ ...MIX, ...opt, uniforms: { ...this.u, ...extra }, vertexShader: vs, fragmentShader: fs }); }

    /* Snow, pollen, fireflies, glowing dust: one draw call. Far ones are fine, near ones large, soft and out of focus. */
    makeAir() {
      const N = 2400, g = quad(), at = inst(g, N, [['a', 4], ['b', 4]]), R = rng(5); for (let i = 0; i < N * 4; i++) { at.a.array[i] = R(); at.b.array[i] = R(); }
      const v4 = () => ({ value: new T.Vector4() });
      this.airU = { uKind: { value: 0 }, uZ: { value: new V3() }, uS: v4(), uM: { value: new V3() }, uH: { value: new T.Vector2() }, uCol: { value: new V3() }, uA: { value: 1 }, uTw: { value: 0 } };
      this.air = new T.Mesh(g, this.mat(`attribute vec4 a,b; ${LIGHT} uniform float uDrift,uGrid,uX,uWide,uKind,uA,uTw; uniform float uPast[18]; uniform vec2 uTop,uH; uniform vec3 uZ,uM,uCol; uniform vec4 uS; uniform vec4 uLamp[3];
        varying vec4 vQ,vC; varying vec3 vE;
        float past(float s){ if(s<uGrid) return mix(uDrift,uPast[0],s/max(uGrid,1e-4)); float i=min((s-uGrid)*8.,15.9); int k=int(i); return mix(uPast[k],uPast[k+1],i-float(k)); } // where the wind had carried things s seconds ago
        void main(){ float z=mix(uZ.x,uZ.y,pow(a.z,uZ.z)), sd=a.w, near=${flo(FAR)}-z, span=uWide*near+.8, rate=mix(uS.z,uS.w,b.y), y, te=0., al=uA, f=uM.z*(.75+.5*b.w), lie=0.;
          if(uKind<.5){ float gr=(abs(z)<.77?.004:-.452), top=uTop.x+uTop.y*near, rest=1.5, cyc=top-gr+rest*rate; y=top-mod(a.y*cyc+uT*rate,cyc); if(y<gr){ te=(gr-y)/rate; y=gr; lie=1.; al*=1.-smoothstep(rest*.45,rest,te); } else y+=.07*sin(uT*1.3+sd*50.)*smoothstep(0.,.5,y-gr); }
          else { float h=uH.y-uH.x, q=fract(a.y+uT*rate/h); y=uH.x+h*q*(uKind>1.5?1.:max(1.,near/${flo(FAR)}*1.15)); al*=smoothstep(0.,.12,q)*(1.-smoothstep(.88,1.,q)); y+=uM.x*.6*sin(uT*uM.y*(.8+b.z)+sd*44.); }
          float t=uT-te, x=a.x*span+f*past(te)+uM.x*(sin(t*uM.y*(.7+.6*b.z)+sd*60.)+1.6*sin(t*.8+z*.45+a.y*3.)); x=uX+mod(x-uX+.5*span,span)-.5*span;
          vec3 p=vec3(x,y,z+uM.x*cos(t*uM.y*.8+sd*31.)); float dist=cameraPosition.z-p.z; if(dist<1.1||al<.004){ gl_Position=vec4(2.,2.,2.,1.); return; }
          float s=mix(uS.x,uS.y,b.x*b.x), r0=.5*s*uPx/dist, foc=cameraPosition.z, c=uRes.y*.15*abs(1./dist-1./foc)*(dist<foc?1.:.12); if(uKind>1.5) c*=.4; float r=sqrt(r0*r0+c*c); al*=pow(r0*r0/(r*r),.62)*smoothstep(1.2,2.4,dist); float rm=max(r,.8); al*=min(1.,r/rm);
          vec2 v=lie>.5?vec2(-uCamV,0.):vec2(uWind*f-uCamV,uKind<.5?-rate:0.); float sp=length(v)+1e-4, L=min(.5*sp*uExp*uPx/dist,uRes.y*.05)*(uKind<.5?1.:uKind<1.5?.30:.10); L=max(L,.5); vec2 d=v/sp;
          if(uTw>0.) al*=mix(1.,.15+.85*pow(.5+.5*sin(uT*(1.2+2.6*b.z)+sd*70.),3.),uTw);
          vec3 lit=uAmb+uSunC*.32; vec4 q=projectionMatrix*viewMatrix*vec4(p,1.); vec2 nd=q.xy/q.w; float sd2=length((nd-uSun)*vec2(uRes.x/uRes.y,1.)); lit+=uSunC*exp(-sd2*2.2)*.9;
          vec3 warm=vec3(0.); for(int i=0;i<3;i++){ vec3 e=p-uLamp[i].xyz; warm+=vec3(1.,.55,.20)*uLamp[i].w/(.03+dot(e,e)); }
          vec3 col=uKind<.5?uCol*(lit+warm):uKind<1.5?uCol*(uSunC*(.25+1.5*exp(-sd2*1.7))+uAmb*.35+warm):uCol;
          if(uKind>1.5){ float ph=fract(uT/(2.4+2.6*b.y)+sd*7.), on=smoothstep(0.,.07,ph)*(1.-smoothstep(.10,.36,ph)); al*=on; rm=max(rm,1.7)*9.; if(on<.01) al=0.; }
          vQ=vec4(position.x*(L+rm+1.),position.y*(rm+1.),L,rm); vE=vec3(max(1.,rm*(uKind<.5?mix(.55,.32,smoothstep(8.,30.,rm)):.6)),sd,smoothstep(3.,7.,r0)*(1.-smoothstep(.8,2.5,c/r0))); vC=vec4(col,al);
          vec2 off=d*vQ.x+vec2(-d.y,d.x)*vQ.y; if(lie>.5) off.y=off.y*.42+rm*.40; q.xy+=off/uRes*2.*q.w; gl_Position=q; }`,
        `uniform sampler2D uNo; uniform float uKind; varying vec4 vQ,vC; varying vec3 vE; void main(){ vec2 e=vec2(max(abs(vQ.x)-vQ.z,0.),vQ.y); float d=length(e), r=vQ.w, m; vec3 c=vC.rgb;
          if(uKind>1.5){ d/=r; m=exp(-d*d*150.)*1.7+(exp(-d*d*26.)*.085+exp(-d*d*5.)*.018)*(1.-smoothstep(.7,1.,d)); gl_FragColor=vec4(c*m*vC.a,0.); return; }
          if(vE.z>.02){ vec4 n=texture2D(uNo,vQ.xy/r*.09+vE.y*vec2(7.,3.)); r*=mix(1.,.62+.62*n.r,vE.z); c*=mix(1.,.62+.6*n.b,vE.z); }
          float w=r+.4, h=sqrt(max(w*w-vQ.y*vQ.y,0.)); m=pow(clamp((min(vQ.x+vQ.z,h)-max(vQ.x-vQ.z,-h))/(2.*vQ.z),0.,1.),.62)*(1.-smoothstep(w-vE.x,w,abs(vQ.y))); if(vQ.w>7.) m*=(.80+.35*smoothstep(.3,.85,d/r))*(1.-smoothstep(w-vE.x,w,d)); float al=m*vC.a; if(al<.003) discard; gl_FragColor=vec4(c*al,uKind<.5?al:al*.12); }`, this.airU));
      this.air.renderOrder = 30;
    }

    /* Thin mist over the water at night, low blowing snow in winter. A few wide soft pieces, each one a moving cloud pattern. */
    makeFog() {
      const N = 9, g = quad(), at = inst(g, N, [['a', 4]]), R = rng(14); for (let i = 0; i < N; i++) at.a.array.set([(i * 0.382) % 1, i < 7 ? -1.5 - 10.5 * Math.pow((i + 0.5) / 7, 1.3) : 1.15 + 0.5 * (i - 7), R(), R()], i * 4);
      this.fogU = { uFh: { value: new T.Vector2() }, uFa: { value: 0 }, uFs: { value: 1 } };
      this.fog = new T.Mesh(g, this.mat(`attribute vec4 a; ${LIGHT} uniform float uDrift,uX,uWide,uFs; uniform vec2 uFh; varying vec2 vU,vW; varying float vL,vS; void main(){ float near=${flo(FAR)}-a.y, w=uWide*near*.42+1., span=uWide*near+2.*w, x=a.x*span+uDrift*uFs*(.8+.4*a.z); x=uX+mod(x-uX+.5*span,span)-.5*span; float h=mix(uFh.x,uFh.y,a.w)*(a.y>0.?.45:1.);
          vU=position.xy; vec3 p=vec3(x+position.x*w,${flo(WATER)}+.01+(position.y*.5+.5)*h,a.y); vW=vec2((a.x*span+position.x*w)*.062+a.z*5.,position.y*.5*h*.34+a.w*3.); vS=uFs; vec4 q=projectionMatrix*viewMatrix*vec4(p,1.); vL=exp(-length((q.xy/q.w-uSun)*vec2(uRes.x/uRes.y,1.))*1.3); gl_Position=q; }`,
        `uniform sampler2D uNo; uniform float uT,uFa; uniform vec3 uAmb,uSunC; varying vec2 vU,vW; varying float vL,vS; void main(){ float y=vU.y*.5+.5; float n=texture2D(uNo,vW+vec2(uT*.006,-uT*.004)).r, n2=texture2D(uNo,vW*2.3+vec2(-uT*.011*vS,uT*.009)).b; float top=.40+.60*n; float al=smoothstep(-.02,.34,y)*(1.-smoothstep(top*.25,top,y))*smoothstep(.18,.90,n*.62+n2*.42)*1.35*(1.-vU.x*vU.x)*(1.-vU.x*vU.x)*uFa; if(al<.003) discard; vec3 c=uAmb*1.1+uSunC*(.20+.9*vL); gl_FragColor=vec4(c*al,al); }`, this.fogU));
      this.fog.renderOrder = 24;
    }

    /* Winter: fine snow that snakes over the ice. One flat sheet. */
    makePowder() {
      const g = new T.PlaneGeometry(1, 1); this.powU = { uPa: { value: 0 } };
      this.powder = new T.Mesh(g, this.mat(`${LIGHT} uniform float uX,uWide; varying vec3 vP; void main(){ vec3 p=vec3(uX+position.x*uWide*70.,${flo(WATER)}+.014,-5.2+position.y*15.6); vP=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
        `uniform sampler2D uNo; uniform float uT,uDrift,uPa,uWind; uniform vec3 uAmb,uSunC; varying vec3 vP; void main(){ vec2 p=vP.xz; float w=texture2D(uNo,vec2(p.x*.05-uDrift*.05,p.y*.07+uT*.01)).r-.5; float a=texture2D(uNo,vec2(p.x*.055-uDrift*.115,p.y*.62+w*1.5)).b, b=texture2D(uNo,vec2(p.x*.16-uDrift*.30,p.y*1.7+w*2.6)).r, big=texture2D(uNo,vec2(p.x*.03-uDrift*.05,p.y*.05+.3)).r;
          float s=smoothstep(.50,.78,a*.72+b*.34)*smoothstep(.40,.66,big+.06*abs(uWind)); float al=s*uPa*(.55+.45*b)*smoothstep(-13.,-11.,p.y); if(al<.004) discard; gl_FragColor=vec4((uAmb*1.05+uSunC*.42)*al,al); }`, this.powU));
      this.powder.renderOrder = 22;
    }

    /* Butterflies, a dragonfly, moths round the lantern, far startled birds. One small winged body, drawn a few times. */
    makeFlyers() {
      const N = (this.flyN = 9), g = new T.InstancedBufferGeometry(), P = [], U = [], W = [], I = [];
      const seg = 5; for (const s of [-1, 1]) { const b = P.length / 3; for (let i = 0; i <= seg; i++) for (const e of [0, 1]) { P.push(i / seg, 0, 0.5 - e); U.push(i / seg, e); W.push(s); if (i && e) { const q = b + i * 2; I.push(q - 2, q - 1, q, q, q - 1, q + 1); } } }
      const rg = 6, rn = 7; { const b = P.length / 3; for (let i = 0; i <= rn; i++) for (let j = 0; j <= rg; j++) { const u = i / rn, a = (j / rg) * Math.PI * 2; P.push(u, Math.cos(a), Math.sin(a)); U.push(u, j / rg); W.push(0); if (i && j) { const q = b + i * (rg + 1) + j, p = q - rg - 1; I.push(p - 1, q - 1, p, p, q - 1, q); } } }
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setAttribute('wing', new T.Float32BufferAttribute(W, 1)); g.setIndex(I); this.fa = inst(g, N, [['a', 4, 1], ['b', 4, 1], ['c', 4, 1]]);
      this.wingPic = K.wingPicture();
      this.flyers = new T.Mesh(g, this.mat(`attribute vec4 a,b,c; attribute float wing; ${LIGHT} uniform vec4 uLamp[3]; varying vec2 vU; varying vec4 vK; varying vec3 vL,vT; // a: place, size. b: heading, pitch, roll, flap. c: kind, tint, outer flap, visible
          mat2 rot(float x){ return mat2(cos(x),sin(x),-sin(x),cos(x)); }
          void main(){ float k=c.x; vec3 p; vec3 n; bool bird=k>2.5; vec2 wl=k<.5?vec2(.92,1.05):k<1.5?vec2(1.35,.74):k<2.5?vec2(.80,.85):vec2(1.25,.52); // wing length, depth
            if(abs(wing)>.5){ float u=position.x; float in1=min(u,.42), out1=max(0.,u-.42); float A=b.w, B=bird?b.w+c.z:b.w*(1.-.25*u); vec2 q=vec2(cos(A),sin(A))*in1+vec2(cos(B),sin(B))*out1; float sweep=bird?-.30*out1-.25*max(0.,-c.z)*out1:k<1.5&&k>.5?0.:.05*u; p=vec3(position.z*wl.y+sweep+(bird?.05:0.),q.y*wl.x,wing*q.x*wl.x); n=vec3(0.,cos(B),-wing*sin(B)); }
            else { float u=position.x; float r=bird?.115*pow(sin(3.1416*pow(u,.62)),.75)*(1.-.35*u):k>.5&&k<1.5?mix(.055,.018,smoothstep(.12,.3,u))*step(u,.985):.045*sin(3.1416*pow(u,.75)); float len=bird?.95:k>.5&&k<1.5?1.45:.62; p=vec3(len*(.38-u),position.y*r-(bird?.02:0.),position.z*r*(bird&&u>.78?1.7:1.)); if(bird&&u>.78) p.y*=.25; n=vec3(0.,position.y,position.z); }
            p.xy=rot(b.y)*p.xy; n.xy=rot(b.y)*n.xy; p.yz=rot(b.z)*p.yz; n.yz=rot(b.z)*n.yz; p.xz=rot(-b.x)*p.xz; n.xz=rot(-b.x)*n.xz; vU=uv; vK=vec4(k,c.y,abs(wing),c.w); float up=n.y; vec3 toS=normalize(vec3(.6,.35,-.72)); float ds=dot(n,toS);
            vL=uAmb*(1.05+.35*up)+uSunC*(max(ds,0.)*.55+max(-ds,0.)*(abs(wing)>.5?.50:.05)); if(k>1.5&&k<2.5) for(int i=0;i<3;i++){ vec3 e=a.xyz-uLamp[i].xyz; vL+=vec3(1.,.62,.28)*.55/(.06+dot(e,e)); } vT=vec3(0.); vec4 q=projectionMatrix*viewMatrix*vec4(a.xyz+p*a.w,1.); if(c.w<.01) q=vec4(2.,2.,2.,1.); gl_Position=q; }`,
        `uniform sampler2D map; varying vec2 vU; varying vec4 vK; varying vec3 vL,vT; void main(){ vec3 c; float al=vK.w; float k=vK.x;
            if(vK.z>.5){ vec4 t=texture2D(map,vec2((clamp(vU.x,.01,.99)+floor(k+.5))*.25,1.-vU.y)); if(t.a<.05) discard; c=t.rgb; if(k<.5) c=mix(c,c*mix(vec3(1.,.96,.78),vec3(1.9,.72,.16),step(.4,vK.y))*mix(1.,.8,step(.8,vK.y)),1.); al*=t.a; }
            else c=k>.5&&k<1.5?mix(vec3(.05,.20,.22),vec3(.03,.10,.12),smoothstep(.35,.5,fract(vU.x*8.))*smoothstep(1.,.85,fract(vU.x*8.))):k>2.5?vec3(.05,.042,.036):vec3(.045,.032,.022);
            gl_FragColor=vec4(c*vL*al,al); }`, { map: { value: this.wingPic } }, { side: T.DoubleSide }));
      this.flyers.renderOrder = 26; const R = this.R; this.fly = Array.from({ length: N }, (_, i) => ({ i, p: new V3(), v: new V3(), to: new V3(), kind: 0, on: false, ph: R() * 9, next: 0, yaw: 0, seed: R(), glide: 0, f: 1 }));
    }

    /* Everything that is thrown up. A ring of start values, written once when it happens. */
    makeBurst() {
      const N = (this.bN = 1400), g = quad(); this.ba = inst(g, N, [['a', 4, 1], ['b', 4, 1], ['c', 4, 1]]); this.ba.b.array.fill(0); this.bi = 0; this.bEnd = -1; for (let i = 0; i < N; i++) this.ba.a.array[i * 4 + 3] = -99;
      this.burstM = new T.Mesh(g, this.mat(`attribute vec4 a,b,c; ${LIGHT} const vec4 P[7]=vec4[7](${PH.map((p) => 'vec4(' + p.map(flo).join(',') + ')').join(',')}); varying vec4 vQ,vC; varying vec3 vE; // a: start, birth. b: speed, life. c: size, kind, seed, when it lands
          void main(){ float t=uT-a.w; if(t<0.||t>=b.w){ gl_Position=vec4(2.,2.,2.,1.); return; } int k=int(c.y+.5); vec4 h=P[k]; float tl=min(t,c.w), e=(1.-exp(-h.x*tl))/h.x; vec3 vt=vec3((k==${SPRAY}||k==${POWDER}||k==${BREATH}||k==${DUST})?uWind*.7:0.,h.y/h.x,0.); vec3 p=a.xyz+(b.xyz-vt)*e+vt*tl, v=vt+(b.xyz-vt)*exp(-h.x*tl);
            if(t>c.w){ float s=t-c.w, m=(1.-exp(-3.5*s))/3.5; p.xz+=v.xz*m*.55; v=vec3(v.x*exp(-3.5*s)*.55,0.,0.); }
            float u=t/b.w, dist=cameraPosition.z-p.z, al=h.w, r=.5*c.x*(1.+h.z*(1.-exp(-t*3.2)))*uPx/dist; vec4 q=projectionMatrix*viewMatrix*vec4(p,1.); vec2 nd=q.xy/q.w; float glow=exp(-length((nd-uSun)*vec2(uRes.x/uRes.y,1.))*1.6);
            vec2 w=vec2(v.x-uCamV,v.y); float sp=length(w)+1e-4, L=min(.5*sp*uExp*uPx/dist,uRes.y*.045); vec2 d=w/sp; vec3 col; float soft=0., tw=fract(c.z*37.3);
            if(k==${DROP}){ L=min(L,max(r,.7)*.55); col=(uAmb*vec3(.72,.80,.83)*(.75+.50*tw)+uSunC*(.08+.75*glow+.80*pow(tw,9.)))*uWet; al*=.60+.35*tw; }
            else if(k==${CHIP}){ float gl=pow(.5+.5*sin(t*(18.+20.*tw)+c.z*50.),6.); col=uAmb*vec3(.80,.92,1.)*(.7+.5*tw)+uSunC*(.12+1.6*gl); al*=1.-smoothstep(.75,1.,u); }
            else if(k==${GRAIN}){ col=uAmb*(.95+.2*tw)+uSunC*(.3+.6*glow); al*=1.-smoothstep(.8,1.,u); }
            else { if(k==${SPRAY}) al*=1.5; soft=1.; L=k==${BREATH}?0.:min(.5*length(v)*.10*uPx/dist,r*2.2); d=length(v)>.02?normalize(v.xy+vec2(1e-4,0.)):vec2(1.,0.); col=(k==${DUST}?vec3(.50,.38,.27):k==${SPRAY}?vec3(.62,.67,.70):vec3(1.))*(uAmb*1.05+uSunC*(k==${SPRAY}?.14+.6*glow:.30+.9*glow))*(k==${SPRAY}?uWet:1.); al*=smoothstep(0.,k==${BREATH}?.18:.06,u)*pow(1.-u,1.4); }
            if(k!=${DROP}&&k!=${GRAIN}&&k!=${CHIP}) al*=smoothstep(.8,2.,dist); float rm=max(r,.75); al*=min(1.,r/rm+.15)*1.;
            vQ=vec4(position.x*(L+rm+1.),position.y*(rm+1.),L,rm); vE=vec3(soft,c.z,u); vC=vec4(col,al); if(k==${CHIP}){ float an=t*(8.+9.*tw)+c.z*9.; vE.x=-1.; vQ.xy=position.xy*(rm+1.); d=vec2(cos(an),sin(an)); vQ.z=0.; } q.xy+=(d*vQ.x+vec2(-d.y,d.x)*vQ.y)/uRes*2.*q.w; gl_Position=q; }`,
        `uniform sampler2D uNo; varying vec4 vQ,vC; varying vec3 vE; void main(){ float r=vQ.w, m; vec3 c=vC.rgb; vec2 e=vQ.xy/r;
            if(vE.x>.5){ float st=1.+vQ.z/r, d=length(vec2(e.x/st,e.y)); if(d>1.) discard; vec2 q=vec2(e.x/(1.+.8*vQ.z/r),e.y); vec4 n=texture2D(uNo,q*.13+vE.y*vec2(5.,9.)+vE.z*.05), k=texture2D(uNo,q*vec2(.22,.42)+vE.y*vec2(3.,7.)); float b=n.r*.45+n.b*.30+k.r*.40; m=smoothstep(.0,.95,(1.-d)*1.5-(1.-b)*(.60+1.0*vE.z)); c*=.74+.40*k.b+.16*e.y; }
            else if(vE.x<-.5){ vec2 q=abs(e+vec2(.25*e.y,0.)); m=1.-smoothstep(.72,1.,max(q.x*1.05+q.y*.62,q.y*1.35)); c*=.75+.5*step(0.,e.x+e.y*.6); }
            else { float L=max(vQ.z,.5), w=r+.3, h=sqrt(max(w*w-vQ.y*vQ.y,0.)); m=pow(clamp((min(vQ.x+L,h)-max(vQ.x-L,-h))/(2.*L),0.,1.),.6); float q=vQ.y/r; if(r>1.8) c*=.70+.75*smoothstep(.1,.7,q)*(1.-smoothstep(.7,1.,q))+.25*smoothstep(-.4,-.9,q); }
            float al=m*vC.a; if(al<.004) discard; gl_FragColor=vec4(c*al,al); }`));
      this.burstM.renderOrder = 28;
    }

    /* The crown: a thin sheet of water that leaves the edge of the foot. Every point of the sheet is a bit of water on its own real throw. */
    makeCrown() {
      const N = (this.cN = 6), na = 56, nh = 14, g = new T.InstancedBufferGeometry(), P = [], I = []; for (let j = 0; j <= nh; j++) for (let i = 0; i <= na; i++) { P.push(i / na, j / nh, 0); if (i && j) { const q = j * (na + 1) + i, p = q - na - 1; I.push(p - 1, p, q - 1, q - 1, p, q); } }
      g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); this.ca = inst(g, N, [['a', 4, 1], ['b', 4, 1]]); for (let i = 0; i < N; i++) this.ca.a.array[i * 4 + 3] = -99; this.ci = 0; this.cEnd = -1;
      this.crown = new T.Mesh(g, this.mat(`attribute vec4 a,b; ${LIGHT} uniform sampler2D uNo; varying vec3 vN,vP; varying vec4 vS; // a: x, surface, z, birth. b: radius, speed up, forward, seed
          vec3 at(float th,float s,float t){ float te=(1.-s)*min(t,.15), q=te/.15, k=th/6.2832; vec2 dir=vec2(cos(th),sin(th)); float n=textureLod(uNo,vec2(k*2.+b.w,b.w*3.+.1),1.).r, n2=textureLod(uNo,vec2(k*4.+b.w*2.,b.w+.6),1.).b, n3=textureLod(uNo,vec2(k*9.+b.w*5.,b.w*2.+.3+t*.12),0.).r;
            float jet=.86+.17*smoothstep(.25,.80,n)+.12*(n2-.5), up=b.y*(1.-.80*q)*jet*(1.+.28*(n3-.5)*s*s), out1=b.y*(.80-.28*q)*(.62+.75*n2); float fl=t-te, r=b.x*(.95+1.1*q)+out1*fl*(1.-.55*min(fl,.9)); return vec3(dir.x*r+b.z*fl*(.55+.45*dir.x)*(1.-.5*q),up*fl-4.9*fl*fl,dir.y*r); }
          void main(){ float t=uT-a.w; if(t<0.||t>1.3){ gl_Position=vec4(2.,2.,2.,1.); return; } float th=position.x*6.2832, s=position.y; vec3 p=at(th,s,t), px=at(th+.05,s,t)-p, py=at(th,s-.04,t)-p; vN=normalize(cross(py,px)+1e-5); vP=p; vS=vec4(position.x,s,t,b.w); vec3 w=p+a.xyz; w.y=max(w.y,a.y-.05); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`,
        `${LIGHT} uniform sampler2D uNo; varying vec3 vN,vP; varying vec4 vS; void main(){ if(vP.y<.0) discard; float t=vS.z, s=vS.y, age=t-(1.-s)*min(t,.15); vec2 q=vec2(vS.x*3.+vS.w*3.,s*.62-t*.16+vS.w); q+=(texture2D(uNo,q*.8).rb-.5)*.22; vec4 n=texture2D(uNo,q), n2=texture2D(uNo,q*vec2(2.,1.9)+.37), n3=texture2D(uNo,q*vec2(5.,4.4)+.11); // the sheet tears into round holes and beads
            float body=n.r*.42+n2.b*.36+n3.r*.22+.10*(n2.g-.5), lo=mix(.0,.62,smoothstep(.04,.58,age))+.13*s*s; float m=smoothstep(0.,.20,body-lo)*(1.-smoothstep(.48,.92,s+.85*(n2.b-.5)+.45*(n3.r-.5))); /* the upper rim is torn, never a clean edge */ if(m<.01) discard; float rim=1.-smoothstep(.02,.24,body-lo);
            vec3 N=normalize(vN+vec3(n2.b-.5,.3*(n3.b-.5),n3.r-.5)*1.3); if(!gl_FrontFacing) N=-N; float fr=pow(1.-abs(N.z),2.); vec2 sc=gl_FragCoord.xy/uRes*2.-1.; float glow=exp(-length((sc-uSun)*vec2(uRes.x/uRes.y,1.))*1.5), sp=pow(max(dot(N,normalize(vec3(.38,.42,.55))),0.),24.);
            float foam=clamp(smoothstep(.50,.95,n3.a*.40+n2.g*.55)*.55+rim*.30+smoothstep(.35,.0,s)*.45,0.,1.), low=.70+.30*smoothstep(0.,.35,vP.y); vec3 clear=uAmb*vec3(.30,.40,.42)*(.7+.8*fr)+uSunC*(.02+.30*fr*glow), white=uAmb*vec3(.80,.86,.88)+uSunC*(.085+.40*glow+.05*max(N.y,0.)); vec3 c=(mix(clear,white,foam)+uSunC*sp*.28)*low*uWet;
            float al=m*smoothstep(0.,.14,vP.y)*mix(.42+.40*fr,.90,foam)*(1.-smoothstep(.52,1.10,t)); if(al<.004) discard; gl_FragColor=vec4(c*al,al); }`, {}, { side: T.DoubleSide }));
      this.crown.renderOrder = 27;
    }

    /* Flat marks on the water or on the ice: foam, rings, cracks. */
    makeMarks() {
      const N = (this.mN = 40), g = quad(); this.ma = inst(g, N, [['a', 4, 1], ['b', 4, 1]]); for (let i = 0; i < N; i++) this.ma.a.array[i * 4 + 3] = -99; this.mi = 0; this.mEnd = -1;
      this.marks = new T.Mesh(g, this.mat(`attribute vec4 a,b; ${LIGHT} varying vec2 vU; varying vec4 vK; void main(){ float t=uT-a.w; if(t<0.||t>b.y){ gl_Position=vec4(2.,2.,2.,1.); return; } float k=b.z; vU=position.xy; vK=vec4(t/b.y,k,b.w,t); float gr=k<.5?.55+.45*(1.-exp(-t*3.)):k<1.5?.12+.88*(1.-exp(-t*2.2)):1.; float an=b.w*6.28; vec2 q=mat2(cos(an),sin(an),-sin(an),cos(an))*position.xy*b.x*gr; vec3 p=vec3(a.x+q.x,a.y,a.z+q.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
        `uniform sampler2D uNo,crack; uniform vec3 uAmb,uSunC; varying vec2 vU; varying vec4 vK; void main(){ float d=length(vU), u=vK.x, al; vec3 c=uAmb*1.02+uSunC*.42; if(d>1.) discard;
            if(vK.y<.5){ vec2 q=vU*.34+vK.z*7.; q+=(texture2D(uNo,q*.6).rb-.5)*.10; float l1=texture2D(uNo,q).a, l2=texture2D(uNo,q*2.9+.3).a, n=texture2D(uNo,vU*.20+vK.z*3.).r, n2=texture2D(uNo,vU*.55+vK.z).b; float body=1.-smoothstep(.30,1.,d+.9*(n-.45)); float lace=l1*.62+l2*.50+.20*n2, thr=.30+.62*u+.35*d; al=body*smoothstep(thr,thr+.22,lace)*(1.-smoothstep(.45,1.,u))*.62; c*=.80+.25*l2; }
            else if(vK.y<1.5){ float w=.045+.05*u, e=(d-.93)/w; float n=texture2D(uNo,vU*.4+vK.z*5.).r; al=exp(-e*e)*(1.-u)*(1.-u)*.42*smoothstep(.25,.6,n); }
            else { vec2 q=vU*.5+.5; vec4 k=texture2D(crack,q); float n=texture2D(uNo,vU*.6+vK.z*4.).r, n2=texture2D(uNo,vU*1.7).b, grow=1.-smoothstep(vK.w*14.,vK.w*14.+.25,d), gone=smoothstep(.55,1.,u); al=(k.r*.80+k.g*.55*smoothstep(.30,.75,n*.6+n2*.5))*grow*(1.-gone)*(1.-smoothstep(.75,1.,d)); }
            if(al<.004) discard; gl_FragColor=vec4(c*al,al); }`, { crack: { value: K.crackPicture() } }, { side: T.DoubleSide }));
      this.marks.renderOrder = 23;
    }

    /* ---- the world outside uses these ---- */
    set(name, mood) {
      mood = mood || {}; this.name = MOODS[name] ? name : mood.snow || mood.ice ? 'taglamig' : mood.night ? 'buwan' : 'taglagas'; const m = (this.m = MOODS[this.name]), L = mood.air || {}; this.ice = mood.ice !== undefined ? +mood.ice : m.ice || 0; this.snow = mood.snow !== undefined ? +mood.snow : m.snow || 0; this.cold = m.breath || 0; this.lampK = m.lamp;
      this.u.uSunC.value.fromArray(L.sun || m.sun); this.u.uAmb.value.fromArray(L.amb || m.amb); this.u.uWet.value = m.wet || 1; this.clear();
      const a = m.air, A = this.airU; A.uKind.value = a.kind; A.uZ.value.set(a.z[0], a.z[1], a.z[2]); A.uS.value.set(a.size[0], a.size[1], a.rise[0], a.rise[1]); A.uM.value.fromArray(a.sway); A.uCol.value.fromArray(a.col); A.uA.value = a.a; A.uTw.value = a.twinkle || 0; if (a.h) A.uH.value.fromArray(a.h); this.airN = a.n; this.air.visible = true;
      const inM = this.world.noMirror, at = inM.indexOf(this.air); if (a.kind === 2) { if (at >= 0) inM.splice(at, 1); } else if (at < 0) inM.push(this.air); // only the fireflies are worth a reflection
      const cr = inM.indexOf(this.crown); if (a.kind === 2) { if (cr < 0) inM.push(this.crown); } else if (cr >= 0) inM.splice(cr, 1); // at night nobody sees the reflection of a splash
      const f = m.fog; this.fog.visible = !!f; if (f) { this.fogU.uFh.value.fromArray(f.h); this.fogU.uFa.value = f.a; this.fogU.uFs.value = f.speed; } this.powder.visible = !!m.powder && !!this.ice; this.powU.uPa.value = m.powder || 0; this.asp = 0; this.startFlyers(m.fly);
    }
    clear() { this.ba.a.array.fill(-99); this.ba.b.array.fill(0); this.ca.a.array.fill(-99); this.ma.a.array.fill(-99); for (const x of [this.ba, this.ca, this.ma]) for (const k in x) { x[k].clearUpdateRanges(); x[k].addUpdateRange(0, x[k].array.length); x[k].needsUpdate = true; } this.bEnd = this.cEnd = this.mEnd = -1; this.burstM.visible = this.crown.visible = this.marks.visible = false; }
    /* warm(): show everything in one hidden frame. cool() puts it back (warm() also returns that function). */
    cool() { if (this.back) this.back(); this.back = null; }
    warm() { if (this.back) this.back(); const was = this.all.map((o) => o.visible); for (const o of this.all) o.visible = true; return (this.back = () => { this.back = null; this.all.forEach((o, i) => (o.visible = was[i])); }); }

    update(dt, app, wind = -1) {
      const u = this.u, t = (this.t += dt); if (dt > 0) { const v = (app.camX - (this.lastX === undefined ? app.camX : this.lastX)) / dt; if (Math.abs(v) < 30) this.camV = damp(this.camV, v, 14, dt); this.exp = lerp(this.exp, Math.min(dt, 0.034) * 0.55, 0.25); } this.lastX = app.camX;
      this.wind = wind; this.drift += wind * dt; this.grid += dt; while (this.grid >= 0.125) { this.grid -= 0.125; this.past.copyWithin(1, 0, 17); this.past[0] = this.drift - wind * this.grid; }
      const su = this.world.sky.material.uniforms.uSun; if (su) u.uSun.value.copy(su.value); /* every mood has its own sky */ u.uT.value = t; u.uDrift.value = this.drift; u.uGrid.value = this.grid; u.uX.value = app.camX; u.uExp.value = this.exp; u.uCamV.value = this.camV; u.uWind.value = wind; const H = app.H || 800; u.uRes.value.set(app.W || 1440, H); u.uPx.value = (H / app.viewH) * app.cam.position.z;
      const asp = u.uRes.value.x / H; if (Math.abs(asp - this.asp) > 0.002) { this.asp = asp; const one = app.viewH / app.zoom, eye = (app.portrait ? 1.25 : 1.12) * 1.33, up = one * 1.6 * (app.portrait ? 0.64 : 0.765); u.uWide.value = (one / 9) * asp * 1.12; u.uTop.value.set(eye + 0.25, (up - eye) / FAR); this.air.geometry.instanceCount = this.m.air.kind ? Math.ceil(this.airN * clamp(asp / 1.8, 0.45, 1.3)) : Math.ceil(Math.min(2400, this.airN * clamp((asp / 1.8) * (one / 3.3), 0.4, 1))); }
      const L = this.world.lamps; for (let i = 0; i < 3; i++) { const l = L && L[i]; if (l) this.lampAt[i].set(l.position.x + 0.38, 2.32, l.position.z, this.lampK); }
      if (this.m.fly) this.moveFlyers(dt, app, wind); this.burstM.visible = t < this.bEnd; this.crown.visible = t < this.cEnd; this.marks.visible = t < this.mEnd;
    }

    /* ---- throwing things ---- */
    throw(kind, x, y, z, vx, vy, vz, size, life, floor, wait = 0) {
      const i = this.bi++ % this.bN, A = this.ba, h = PH[kind], q = i * 4; let land = 9; if (floor !== null && h[2] === 0) { const g = h[1] / h[0]; let lo = 0, hi = 3; for (let k = 0; k < 13; k++) { const m = (lo + hi) / 2, e = (1 - Math.exp(-h[0] * m)) / h[0]; if (y + (vy - g) * e + g * m > floor || (vy > 0 && m < 0.05)) lo = m; else hi = m; } land = hi; life = kind === DROP ? land : Math.min(land + life, 3); }
      const b = this.t + wait; A.a.array[q] = x; A.a.array[q + 1] = y; A.a.array[q + 2] = z; A.a.array[q + 3] = b; A.b.array[q] = vx; A.b.array[q + 1] = vy; A.b.array[q + 2] = vz; A.b.array[q + 3] = life; A.c.array[q] = size; A.c.array[q + 1] = kind; A.c.array[q + 2] = this.R(); A.c.array[q + 3] = land;
      this.dirty(A, i); this.bEnd = Math.max(this.bEnd, b + life); this.burstM.visible = true; return land + wait;
    }
    dirty(A, i) { for (const k in A) { A[k].addUpdateRange(i * 4, 4); A[k].needsUpdate = true; } }
    mark(kind, x, y, z, size, life, wait = 0) { const i = this.mi++ % this.mN, q = i * 4, A = this.ma, b = this.t + wait; A.a.array[q] = x; A.a.array[q + 1] = y + 0.004 + 0.0004 * (i % 8); A.a.array[q + 2] = z; A.a.array[q + 3] = b; A.b.array[q] = size; A.b.array[q + 1] = life; A.b.array[q + 2] = kind; A.b.array[q + 3] = this.R(); this.dirty(A, i); this.mEnd = Math.max(this.mEnd, b + life); this.marks.visible = true; }

    /* A heavy foot in the shallow lake. */
    splash(x, z, force = 0.6, speedX = 0) {
      const R = this.R, fw = clamp(speedX, -6, 6), s = Math.sign(fw) || 1; let F = clamp(force); if (this.ice) return this.iceHit(x, z, F, fw); F = Math.pow(F, 0.55); // a normal heavy step is already a good splash
      const r = 0.12 + 0.26 * F, up = 2.0 + 1.4 * F, /* at full force the highest tips reach just under 0.9 m */ i = this.ci++ % this.cN, A = this.ca, q = i * 4;
      A.a.array[q] = x; A.a.array[q + 1] = WATER; A.a.array[q + 2] = z; A.a.array[q + 3] = this.t; A.b.array[q] = r; A.b.array[q + 1] = up; A.b.array[q + 2] = fw * 0.32; A.b.array[q + 3] = R(); this.dirty(A, i); this.cEnd = Math.max(this.cEnd, this.t + 1.3); this.crown.visible = true;
      const n = Math.round(50 + 130 * F); let rings = 0, a = 0, jet = 1;
      for (let k = 0; k < n; k++) { if (k % 6 === 0) { a = R() * 6.2832; jet = 0.55 + 0.50 * R(); } const b = a + (R() - 0.5) * 0.55, c = Math.cos(b), e = Math.sin(b), late = R() * 0.12, v = up * jet * (0.55 + 0.60 * R()), out = up * (0.30 + 0.62 * R()), big = Math.pow(R(), 3.2), at = this.throw(DROP, x + c * r * 1.1, WATER + 0.03, z + e * r * 1.1, c * out + fw * 0.36 * (0.4 + 0.6 * R()) * (0.6 + 0.4 * c * s), v, e * out * 0.8, 0.011 + 0.036 * big * (0.4 + 0.6 * F), 2, WATER, late); // they leave in strings, like water does
        if (big > 0.12 && rings < 8 && at < 1.4) { rings++; const g = this.fall(this.bi - 1); this.mark(1, g.x, WATER, g.z, 0.05 + 0.10 * big, 0.55, at); } }
      for (let k = 0, m = 9 + Math.round(17 * F); k < m; k++) { const b = R() * 6.2832, o = 0.35 + 0.65 * R(); this.throw(SPRAY, x + Math.cos(b) * r, WATER + 0.05, z + Math.sin(b) * r * 0.6, Math.cos(b) * up * o + fw * 0.28, up * (0.40 + 0.75 * R()), Math.sin(b) * 0.6, (0.08 + 0.12 * R()) * (0.6 + 0.7 * F), 0.40 + 0.40 * R(), null, R() * 0.09); }
      for (let k = 0, m = Math.round(16 + 26 * F); k < m; k++) { const b = R() * 6.2832; this.throw(DROP, x + Math.cos(b) * r * 0.5 + fw * 0.04, WATER + 0.02, z + Math.sin(b) * r * 0.5, Math.cos(b) * 0.5 + fw * 0.15, up * (0.45 + 0.50 * R()), Math.sin(b) * 0.4, 0.010 + 0.020 * R() * R(), 2, WATER, 0.16 + 0.12 * R()); } // the hole closes behind the foot
      this.mark(0, x + fw * 0.03, WATER, z, r * (2.6 + 1.0 * R()), 1.5 + 1.1 * F, 0.03); this.mark(1, x, WATER, z, r * 4.6, 1.3, 0.02); this.world.ripple(x, z, 0.25 + 0.55 * F);
    }
    fall(i) { const q = (i % this.bN) * 4, A = this.ba, h = PH[A.c.array[q + 1]], t = A.c.array[q + 3], e = (1 - Math.exp(-h[0] * t)) / h[0], o = (this.fl = this.fl || new V3()); return o.set(A.a.array[q] + A.b.array[q] * e, 0, A.a.array[q + 2] + A.b.array[q + 2] * e); }
    iceHit(x, z, F, fw) {
      const R = this.R, y = WATER + 0.01, r = 0.08 + 0.15 * F;
      for (let k = 0, n = Math.round(12 + 30 * F); k < n; k++) { const a = R() * 6.2832, o = (0.7 + 2.6 * R()) * (0.5 + 0.7 * F); this.throw(CHIP, x + Math.cos(a) * r, y + 0.02, z + Math.sin(a) * r, Math.cos(a) * o + fw * 0.3, 0.5 + 3.1 * R() * (0.35 + 0.65 * F), Math.sin(a) * o * 0.8, 0.009 + 0.030 * Math.pow(R(), 2.5), 0.5 + 0.6 * R(), y + 0.004, R() * 0.03); }
      for (let k = 0, n = Math.round(8 + 16 * F); k < n; k++) { const a = R() * 6.2832, o = (0.7 + 1.5 * R()) * (0.5 + 0.8 * F); this.throw(POWDER, x + Math.cos(a) * r, y + 0.05, z + Math.sin(a) * r * 0.7, Math.cos(a) * o + fw * 0.30, 0.5 + 2.3 * R() * (0.3 + 0.7 * F), Math.sin(a) * o * 0.5, (0.05 + 0.09 * R()) * (0.6 + 0.6 * F), 0.7 + 0.7 * R(), null, R() * 0.05); }
      for (let k = 0, n = Math.round(24 + 64 * F); k < n; k++) { const a = R() * 6.2832, o = 0.5 + 1.9 * R(); this.throw(GRAIN, x + Math.cos(a) * r, y + 0.02, z + Math.sin(a) * r, Math.cos(a) * o + fw * 0.35, 0.6 + 3.0 * R() * (0.35 + 0.65 * F), Math.sin(a) * o * 0.7, 0.006 + 0.013 * R(), 0.3 + 0.4 * R(), y); }
      this.mark(2, x, WATER + 0.004, z, 0.30 + 0.62 * F, 5.5); this.mark(0, x, WATER + 0.002, z, r * 2.0, 1.1);
    }
    /* A small foot on the planks. */
    puff(x, y, z, force = 0.5) {
      const R = this.R, F = clamp(force); if (this.snow) { for (let k = 0; k < 4; k++) this.throw(POWDER, x + (R() - 0.5) * 0.10, y + 0.015, z + (R() - 0.5) * 0.06, (R() - 0.68) * 1.3, 0.25 + 0.65 * R() * (0.5 + F * 0.5), (R() - 0.4) * 0.5, 0.040 + 0.035 * R() * (0.5 + F), 0.45 + 0.35 * R(), null); for (let k = 0, n = Math.round(6 + 14 * F); k < n; k++) this.throw(GRAIN, x + (R() - 0.5) * 0.09, y + 0.012, z + (R() - 0.5) * 0.07, (R() - 0.62) * 1.5, 0.35 + 0.95 * R() * (0.5 + F * 0.5), (R() - 0.4) * 0.8, 0.004 + 0.006 * R(), 0.35, y + 0.003); }
      else if (this.name === 'taginit' || this.name === 'taglagas') for (let k = 0; k < 2; k++) this.throw(DUST, x + (R() - 0.5) * 0.06, y + 0.012, z + (R() - 0.5) * 0.05, (R() - 0.7) * 0.6, 0.08 + 0.12 * R(), (R() - 0.4) * 0.4, 0.028 + 0.02 * R(), 0.4 + 0.2 * R(), null);
    }
    /* Warm breath in cold air. */
    breath(p, dir = 1) {
      if (!this.cold) return; const R = this.R, n = typeof dir === 'number', dx = n ? dir : dir.x, dy = n ? -0.12 : dir.y, dz = n ? 0.15 : dir.z, run = clamp(this.camV, 0, 4);
      for (let k = 0; k < 5; k++) { const v = 0.9 + 0.7 * R(); this.throw(BREATH, p.x + dx * 0.012 + run * 0.03 * k, p.y, p.z + dz * 0.01, dx * v + run * 1.0 + (R() - 0.5) * 0.12, dy * v + 0.04 * R(), dz * v + (R() - 0.5) * 0.1, 0.026 + 0.018 * R(), 0.8 + 0.4 * R(), null, k * 0.03); }
    }
    burst(kind, p, count = 14) {
      const R = this.R, c = Math.min(count, 60); for (let k = 0; k < c; k++) { const a = R() * 6.2832, o = 0.3 + 1.1 * R(), x = p.x + (R() - 0.5) * 0.14, y = p.y + (R() - 0.5) * 0.12, z = p.z + (R() - 0.5) * 0.14, floor = Math.abs(p.z) < 0.78 ? 0.004 : WATER;
        if (kind === 'snow') { if (k % 4 === 0) this.throw(POWDER, x, y, z, Math.cos(a) * o * 0.7 + this.camV * 0.3, 0.2 * R(), Math.sin(a) * o * 0.4, 0.05 + 0.05 * R(), 0.6 + 0.6 * R(), null); else this.throw(GRAIN, x, y, z, Math.cos(a) * o + this.camV * 0.4, 0.9 * R(), Math.sin(a) * o * 0.6, 0.006 + 0.014 * R() * R(), 0.5, floor); }
        else if (kind === 'drops') this.throw(DROP, x, y, z, Math.cos(a) * o + this.camV * 0.5, 0.5 + 1.4 * R(), Math.sin(a) * o * 0.6, 0.005 + 0.010 * R() * R(), 2, floor); else if (k % 2 === 0) this.throw(DUST, x, y, z, Math.cos(a) * o * 0.8 + this.camV * 0.3, 0.3 * R(), Math.sin(a) * o * 0.4, 0.05 + 0.06 * R(), 0.6 + 0.5 * R(), null); }
    }

    /* ---- small flying animals ---- */
    startFlyers(set) {
      const kinds = { summer: [0, 0, 0, 0, 1], moth: [2, 2, 2], birds: [3, 3, 3, 3, 3, 3, 3] }[set] || []; this.flyers.visible = kinds.length > 0; this.flyers.geometry.instanceCount = Math.max(1, kinds.length); this.flock = 2.5; this.fly.forEach((f, i) => { f.on = i < kinds.length; f.kind = kinds[i] || 0; f.fresh = true; f.next = 0; f.show = 0; });
      this.fa.c.array.fill(0);
    }
    moveFlyers(dt, app, wind) {
      const X = app.camX, A = this.fa, t = this.t, R = this.R, D = app.cam.position.z, cv = clamp(this.camV, -1, 5), top = app.viewH * (app.portrait ? 0.64 : 0.765); if (this.m.fly === 'birds') { this.flock -= dt; if (this.flock < 0) { this.flock = 9 + 5 * R(); const s = R() > 0.35 ? 1 : -1, w = app.halfW * (D + 17) / D; for (const f of this.fly) if (f.on) { f.p.set(X - s * (w * (0.75 + 0.35 * R()) + 0.6), 0.9 + 1.0 * R(), -15.5 - 3 * R()); f.v.set(s * (5 + 2 * R()) + cv * 0.8, 1.6 + 1.2 * R(), 0); f.show = 1; f.fresh = false; f.next = R(); } } }
      for (const f of this.fly) {
        if (!f.on) continue; const p = f.p, v = f.v, k = f.kind, q = f.i * 4; let flap = 0, outer = 0, pitch = 0, size = 0.05, vis = 1; f.ph += dt;
        if (k === 0) { // butterfly: every stroke lifts it, now and then it sails, it never flies straight
          const w = app.halfW * (D - p.z) / D + 0.25; if (f.fresh || Math.abs(p.x - X) > w) { const s = cv > 0.6 ? 1 : f.fresh ? (R() - 0.5) * 1.6 : R() > 0.5 ? 1 : -1; p.set(X, 0.5 + 1.2 * R(), f.i === 0 ? 0.95 : f.i === 1 ? -0.95 : -1.1 - 1.8 * R()); p.x += s * (app.halfW * (D - p.z) / D + 0.2) * (cv > 0.6 && f.fresh ? R() * 1.5 - 0.7 : 1); v.set((R() > 0.4 ? 0.9 : -0.5) + cv * 0.35, 0, 0); f.fresh = false; f.next = 0; }
          f.next -= dt; if (f.next < 0) { f.next = 0.25 + 0.7 * R(); f.to.set((R() - 0.42) * 2.4 + cv * (f.i < 2 ? 0.86 : 0.5) + (f.i < 2 ? clamp((X + app.halfW * 0.25 - p.x) * 0.5, -0.9, 0.9) : 0), ((app.portrait ? 0.6 : 0.5) + 1.15 * ((f.i * 0.37 + f.seed * 0.3) % 1) - p.y) * 0.9 + (R() - 0.5) * 1.3, (R() - 0.5) * 0.7); f.glide = R() < 0.28 ? 1 : 0; f.f = 8.5 + 3 * R(); }
          v.x = damp(v.x, f.to.x + wind * 0.15, 2.6, dt); v.y = damp(v.y, f.to.y - f.glide * 0.35, 3.2, dt); v.z = damp(v.z, f.to.z, 2, dt); f.beat = (f.beat || 0) + dt * (f.glide ? 1.5 : f.f) * 6.2832; const sn = Math.sin(f.beat); flap = f.glide ? damp(f.last || 0, 0.38, 14, dt) : 0.42 + 0.92 * Math.cos(f.beat); f.last = flap; p.y += sn * (f.glide ? 0 : 0.42) * dt; pitch = 0.35 + clamp(v.y * 0.25, -0.35, 0.4); size = 0.047 + 0.013 * f.seed;
        } else if (k === 1) { // dragonfly: stands in the air, then darts
          if (f.fresh) { p.set(X + app.halfW * 0.5, 0.9, -1.3); f.fresh = false; f.to.set(0.4, 0.8, -1.3); } f.next -= dt; if (f.next < 0) { f.next = 0.7 + 1.5 * R(); f.to.set((R() - 0.45) * app.halfW * 1.5, 0.35 + 1.1 * R(), -1.1 - 1.4 * R()); }
          const ax = (X + f.to.x - p.x) * 26 - (v.x - cv) * 8.5, ay = (f.to.y + 0.02 * Math.sin(t * 5) - p.y) * 26 - v.y * 8.5; v.x += clamp(ax, -26, 26) * dt; v.y += clamp(ay, -20, 20) * dt; v.z = damp(v.z, (f.to.z - p.z) * 2, 5, dt); f.beat = (f.beat || 0) + dt * 190; flap = 0.34 + 0.40 * Math.sin(f.beat); pitch = 0.12 - clamp(Math.abs(v.x - cv * 0.5) * 0.05, 0, 0.3); size = 0.066;
        } else if (k === 2) { // moth: drawn to the lantern, bumps into it, falls back
          let best = null, bd = 99; for (const l of this.lampAt) { const d = Math.abs(l.x - X - 0.5); if (d < bd) { bd = d; best = l; } } if (f.fresh || Math.abs(best.x - p.x) > 3) { p.set(best.x + (R() - 0.5) * 0.5, best.y + (R() - 0.5) * 0.4, best.z + 0.2 * R()); f.fresh = false; v.set(0, 0, 0); }
          const dx = best.x - p.x, dy = best.y - p.y, dz = best.z + 0.06 - p.z, d = Math.hypot(dx, dy, dz) + 0.01, pull = d > 0.17 ? 9 : -34; f.next -= dt; if (f.next < 0) { f.next = 0.12 + 0.3 * R(); f.to.set((R() - 0.5) * 8, (R() - 0.5) * 7, (R() - 0.5) * 6); }
          v.x += ((dx / d) * pull + f.to.x - dy * 7 * (f.seed > 0.5 ? 1 : -1) - v.x * 2.2) * dt; v.y += ((dy / d) * pull + f.to.y + dx * 7 * (f.seed > 0.5 ? 1 : -1) - v.y * 2.2) * dt; v.z += ((dz / d) * pull * 0.6 + f.to.z - v.z * 2.5) * dt; f.beat = (f.beat || 0) + dt * 105; flap = 0.30 + 0.85 * Math.cos(f.beat); pitch = 0.5; size = 0.027 + 0.010 * f.seed; vis = p.y < top + 0.3 ? 1 : 0;
        } else { // small bird far away: a burst of strokes, then closed wings for a moment
          if (!f.show) { A.c.array[q + 3] = 0; continue; } f.next -= dt; if (f.next < 0) { f.glide = f.glide ? 0 : 1; f.next = f.glide ? 0.16 + 0.12 * R() : 0.35 + 0.35 * R(); f.f = 11 + 2 * R(); } f.beat = (f.beat || f.seed * 6) + dt * f.f * 6.2832 * (f.glide ? 0 : 1); v.y += ((f.glide ? -3.2 : 1.9) - v.y * 0.5 - (p.y - 3.4 - f.seed) * 0.35) * dt; v.x += Math.sin(t * 1.7 + f.seed * 30) * 1.2 * dt; flap = f.glide ? -0.25 : 0.12 + 0.95 * Math.sin(f.beat); outer = f.glide ? -1.1 : -0.55 * Math.cos(f.beat) - 0.1; pitch = clamp(v.y * 0.10, -0.4, 0.4); size = 0.15 + 0.03 * f.seed; if (Math.abs(p.x - X) > app.halfW * (D + 18) / D * 1.6 + 2) f.show = 0;
        }
        p.addScaledVector(v, dt); const want = Math.atan2(-v.z * 0.7, k === 1 ? (Math.abs(v.x - cv) > 0.5 ? v.x - cv * 0.6 : Math.cos(f.yaw)) : k === 0 ? v.x + 0.001 : v.x); let d = want - f.yaw; d -= Math.round(d / 6.28319) * 6.28319; f.yaw += d * (1 - Math.exp(-9 * dt)); const roll = clamp(-d * 0.6, -0.6, 0.6);
        A.a.array[q] = p.x; A.a.array[q + 1] = p.y; A.a.array[q + 2] = p.z; A.a.array[q + 3] = size; A.b.array[q] = f.yaw; A.b.array[q + 1] = pitch; A.b.array[q + 2] = roll; A.b.array[q + 3] = flap; A.c.array[q] = k; A.c.array[q + 1] = f.seed; A.c.array[q + 2] = outer; A.c.array[q + 3] = vis * (k === 1 ? 0.65 : 1);
      }
      A.a.needsUpdate = A.b.needsUpdate = A.c.needsUpdate = true;
    }
  };

  /* Wings, painted once: butterfly, dragonfly, moth, bird. Root on the left, front edge on top. */
  K.wingPicture = () => {
    const S = 128, c = document.createElement('canvas'); c.width = S * 4; c.height = S; const x = c.getContext('2d'), R = rng(8);
    const shape = (o, f) => { x.save(); x.translate(o * S, 0); x.beginPath(); x.rect(0, 0, S, S); x.clip(); f(); x.restore(); };
    const fly = (light, dark, spots) => { const w = new Path2D('M2 60 C20 26 62 4 118 8 C126 12 122 34 104 50 C92 60 78 64 60 66 C84 68 100 82 96 100 C92 118 66 124 46 112 C26 100 10 80 2 66 Z'); const g = x.createRadialGradient(4, 62, 6, 4, 62, 122); g.addColorStop(0, dark); g.addColorStop(0.16, light); g.addColorStop(0.72, light); g.addColorStop(0.86, dark); g.addColorStop(1, dark); x.fillStyle = g; x.fill(w); x.save(); x.clip(w); x.strokeStyle = 'rgba(30,18,10,.55)'; x.lineWidth = 1.6; for (let i = 0; i < 15; i++) { const a = -0.62 + i * 0.105; x.beginPath(); x.moveTo(2, 62); x.quadraticCurveTo(50, 62 + a * 55, 126, 62 + a * 128); x.stroke(); } if (spots) { x.fillStyle = 'rgba(255,250,235,.95)'; for (let i = 0; i < 8; i++) { x.beginPath(); x.arc(106 - i * 2.2 + (i > 4 ? -10 : 0), 14 + i * 12, 2.4, 0, 7); x.fill(); } } x.restore(); };
    shape(0, () => fly('#f0e2c0', '#2a1a10', true));
    shape(1, () => { for (const [y, h] of [[34, 15], [86, 20]]) { const p = new Path2D(`M1 ${y + 6} C30 ${y - h} 100 ${y - h} 125 ${y - 4} C128 ${y + 6} 100 ${y + h} 60 ${y + h} C30 ${y + h} 10 ${y + 12} 1 ${y + 6} Z`); x.fillStyle = 'rgba(225,240,245,.50)'; x.fill(p); x.strokeStyle = 'rgba(60,70,60,.8)'; x.lineWidth = 1.4; x.stroke(p); x.save(); x.clip(p); x.lineWidth = 0.7; for (let i = 0; i < 26; i++) { x.beginPath(); x.moveTo(i * 5, y - h); x.lineTo(i * 5 + 6, y + h); x.stroke(); } x.restore(); x.fillStyle = 'rgba(60,40,20,.95)'; x.fillRect(108, y - 9, 9, 4); } });
    shape(2, () => fly('#a08c70', '#6e5a44', false));
    shape(3, () => { const p = new Path2D('M0 44 C26 24 60 22 84 30 C104 36 120 46 127 60 L112 60 L116 72 L98 68 L100 82 L82 76 L80 92 L62 84 L56 98 L40 88 L30 98 L16 88 L0 92 Z'); const g = x.createLinearGradient(0, 24, 0, 98); g.addColorStop(0, '#2a241f'); g.addColorStop(0.5, '#3a322b'); g.addColorStop(1, '#4a4038'); x.fillStyle = g; x.fill(p); });
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  };

  /* A star of cracks in ice: red = hairlines, green = the crushed white middle. */
  K.crackPicture = () => {
    const S = 512, M = S / 2, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), R = rng(27); x.fillStyle = '#000'; x.fillRect(0, 0, S, S); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    const g = x.createRadialGradient(M, M, 0, M, M, 120); g.addColorStop(0, 'rgb(0,255,0)'); g.addColorStop(0.3, 'rgb(0,150,0)'); g.addColorStop(1, 'rgb(0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
    const go = (px, py, a, len, w, deep) => { let s = 0; const bend = (R() - 0.5) * 0.06; while (s < len) { const d = 7 + R() * 20, nx = px + Math.cos(a) * d, ny = py + Math.sin(a) * d, f = 1 - s / len; x.strokeStyle = `rgb(${Math.round(70 + 150 * f)},${Math.round(40 * f)},0)`; x.lineWidth = Math.max(0.7, w * f); x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke(); px = nx; py = ny; a += bend + (R() - 0.5) * 0.30; s += d; if (deep && R() < 0.30) go(px, py, a + (R() > 0.5 ? 1 : -1) * (0.35 + 0.55 * R()), (len - s) * (0.35 + 0.5 * R()), w * 0.55, deep - 1); } };
    for (let i = 0, a = 0; i < 13; i++) { a += 0.25 + 0.47 * R(); go(M, M, a, 80 + 165 * R() * R() + 40 * R(), 1.6 + 1.6 * R(), 2); }
    for (const r of [26, 44, 70, 104]) { let a = R() * 6; for (let i = 0; i < 9; i++) { const w = 0.25 + 0.45 * R(); if (R() < 0.66) { x.strokeStyle = 'rgb(105,20,0)'; x.lineWidth = 0.9; x.beginPath(); for (let k = 0; k <= 4; k++) { const b = a + (w * k) / 4, q = r * (1 + 0.10 * (R() - 0.5)); x.lineTo(M + Math.cos(b) * q, M + Math.sin(b) * q); } x.stroke(); } a += w + 0.15 * R(); } }
    const t = new T.CanvasTexture(c); t.anisotropy = 8; return t;
  };
})((window.Kwento = window.Kwento || {}));
