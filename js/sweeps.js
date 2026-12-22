/* Full-screen transitions: something blows, splashes or runs past the camera from left to right and hides the picture for a moment.
   k goes 0 → 1 in about 1.9 seconds. From 0.46 to 0.54 nothing of the scene can be seen: that is when the scenery is changed. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, rng } = K;
  const A = 1.72, B3 = 2.2, go = (k) => { const u = 2 * k - 1; return A * u + B3 * u * u * u; }; // how far the whole mass has travelled: rushes in, lingers, rushes out
  const MIX = { transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor };
  const FS = 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,0.,1.); }';

  /* lit side, shaded side, light through thin parts, size of the billows, wind streaks, half width of the mass, softness of its edge, how strong the relief is */
  const CLOUD = {
    snow: { lit: [0.96, 1.00, 1.07], shade: [0.125, 0.165, 0.235], rim: [0.95, 1.0, 1.08], size: 0.95, streak: 0.44, band: 1.85, soft: 0.60, relief: 0.92 },
    dust: { lit: [0.72, 0.50, 0.31], shade: [0.085, 0.052, 0.032], rim: [0.80, 0.55, 0.34], size: 1.15, streak: 0.18, band: 1.80, soft: 0.48, relief: 0.8, beast: 1 },
    night: { lit: [0.050, 0.066, 0.125], shade: [0.006, 0.009, 0.022], rim: [0.75, 0.88, 1.2], size: 0.8, streak: 0, band: 1.90, soft: 0.62, relief: 0.6, moon: 1 },
    leaves: { lit: [0.26, 0.075, 0.016], shade: [0.030, 0.008, 0.003], rim: [0, 0, 0], size: 3.2, streak: 0, band: 9, soft: 0.3, relief: 1, back: 1 },
    petals: { lit: [0.13, 0.20, 0.045], shade: [0.012, 0.026, 0.006], rim: [0, 0, 0], size: 3.2, streak: 0, band: 9, soft: 0.3, relief: 1, back: 1 },
  };
  const BITS = { snow: { kind: 0, n: 440 }, splash: { kind: 1, n: 150 }, dust: { kind: 2, n: 210 }, night: { kind: 3, n: 90 } };

  /* Outline of the 8 leaves and 4 petals inside their cards: left and right reach (in hundredths) at 7 heights. Only the leaf is drawn, not the empty corners. */
  const HULL = [15,20,-35,42,-65,56,-65,63,-61,63,-26,38,6,3,34,20,-24,62,-86,76,-86,85,-73,85,-21,74,27,10,-10,1,-40,35,-57,67,-69,69,-69,69,-47,36,-20,-18,23,16,-25,37,-66,57,-76,79,-76,79,-57,73,-28,33,-5,7,-26,25,-45,47,-59,57,-59,57,-52,9,-52,-34,-8,-22,-48,40,-80,86,-87,86,-87,68,-52,30,-27,-16,24,41,-21,53,-38,63,-61,63,-61,55,-43,30,7,-12,-5,0,-35,31,-67,51,-67,68,-51,68,-14,41,16,4,-7,11,-34,41,-51,71,-64,83,-64,83,-49,59,-22,26,5,14,-46,57,-66,68,-89,73,-89,75,-79,55,-30,13,-37,31,-85,55,-91,72,-89,72,-70,64,-43,48,4,11,-34,36,-71,72,-73,89,-73,89,-52,73,-36,52,0,7], REACH = [];
  for (let k = 0; k < 12; k++) { let lo = 9, hi = -9; for (let r = 0; r < 7; r++) { const a = HULL[(k * 7 + r) * 2] / 100, b = HULL[(k * 7 + r) * 2 + 1] / 100, l = Math.min(a, b), h = Math.max(a, b); lo = Math.min(lo, l); hi = Math.max(hi, h); REACH.push(new T.Vector2(l, h)); } REACH.push(new T.Vector2(lo, hi)); }

  K.Sweeps = class {
    /* picture (optional) = the small upside-down picture of the scene (world.rt.texture): real refraction in the water */
    constructor(leafTexture, picture = null) {
      this.kinds = K.Sweeps.kinds; this.root = new T.Group(); this.root.visible = false; this.light = new T.Color(1, 1, 1); this.lit = new T.Color(1, 1, 1); this.dim = 1; this.k = 0; this.leaf = leafTexture;
      this.u = { uNo: { value: K.noisePic() }, uK: { value: 0 }, uF: { value: 0 }, uDF: { value: 0 }, uT: { value: 0 }, uAsp: { value: 1.8 }, uLight: { value: this.lit }, uSun: { value: new T.Vector2(0.43, 0.60) } };
      this.makeCloud(); this.makeWater(picture); this.makeCards(leafTexture); this.makeBits();
      this.parts = [this.cloud, this.water, this.cards, this.bits]; this.parts.forEach((o, i) => { o.frustumCulled = false; o.visible = false; o.renderOrder = 100 + i; this.root.add(o); });
    }
    mat(vs, fs, extra) { return new T.ShaderMaterial({ ...MIX, uniforms: { ...this.u, ...extra }, vertexShader: vs, fragmentShader: fs }); }

    /* Powder snow, dust, night cloud: rolling billows with a lit and a shaded side. Behind the leaves: a dark blur that closes the last gaps. */
    makeCloud() {
      this.cu = { uLit: { value: new V3() }, uShade: { value: new V3() }, uRim: { value: new V3() }, uLook: { value: new T.Vector4() }, uMore: { value: new T.Vector4() } }; // uMore: relief, moon, animal, backing
      this.cloud = new T.Mesh(new T.PlaneGeometry(2, 2), this.mat(FS, `uniform sampler2D uNo; uniform float uF,uT,uAsp,uK; uniform vec2 uSun; uniform vec3 uLit,uShade,uRim,uLight; uniform vec4 uLook,uMore; varying vec2 vP;
        void main(){ float bx=vP.x-uF, A=max(uAsp,.72), W=uLook.w, t=abs(uK-.5)*2.; float lean=.16*vP.y*vP.y-.12*vP.y+.55*(texture2D(uNo,vec2(bx*.10+.2,vP.y*.21+.1)).r-.45); float e=uLook.z-abs(bx+lean*sign(bx));
          if(uMore.y>.5) bx+=2.4; float beast=0.; if(uMore.z>.5){ // something huge goes by, far too close to be sharp
            vec2 b=vec2((vP.x-uF*1.9-2.75)*A,vP.y); float st=uK*42., sw=sin(st), s2=sin(st+2.2); b.y-=.06*sin(st*2.); float back=.30+.34*exp(-pow((b.x-.35)*1.15,2.))+.16*exp(-pow((b.x+.75)*1.5,2.))+.10*smoothstep(1.,1.9,b.x)-.32*smoothstep(1.7,2.5,b.x)-.22*smoothstep(-1.1,-2.6,b.x), belly=-.34+.14*b.x*b.x*.35+.42*smoothstep(1.,1.9,b.x)+.50*smoothstep(-1.,-2.1,b.x);
            float so=.20; beast=smoothstep(so,-so,b.y-back)*smoothstep(-so,so,b.y-belly)*smoothstep(2.65,2.1,b.x)*smoothstep(-3.1,-2.2,b.x); // body, neck, tail
            float fx=b.x-.72-.42*sw*clamp(.1-b.y,0.,1.4), hx=b.x+.78-.46*s2*clamp(.1-b.y,0.,1.4); float up=smoothstep(.15,-.25,b.y); beast=max(beast,up*max(1.-smoothstep(.12,.50,abs(fx)),1.-smoothstep(.16,.58,abs(hx)))); }
          if(e<-W&&beast<.003) discard;
          vec2 g=vec2(bx*.5*A*(uLook.y>.3?.60:1.),vP.y*.5)*uLook.x, w=texture2D(uNo,g*.30+vec2(uT*.03,-uT*.04)).rb-.5, p1=g*.50+w*.09, p2=g*1.30+w*.15-vec2(uF*.07,uT*.08); vec4 a=texture2D(uNo,p1), b=texture2D(uNo,p2);
          float h=a.g*.64+b.g*.36, h2=texture2D(uNo,p1+vec2(.014,.026)).g*.64+texture2D(uNo,p2+vec2(.026,.046)).g*.36, d=h*.72+a.r*.42; float al=smoothstep(0.,W,e+(d-.58)*W*1.9);
          float l=clamp(.50+(h-h2)*2.3+.20*vP.y+w.x*.55,0.,1.), ao=smoothstep(.12,.80,h); l*=.40+.60*ao; float far=texture2D(uNo,g*.17-vec2(uF*.10,.3)).b; l=mix(.62,l,uMore.x)*(.72+.52*far); vec3 c=mix(uShade,uLit,l); if(uLook.y>.3){ float deep=smoothstep(.62,.30,texture2D(uNo,vec2(g.x*.13-uF*.16,g.y*.42+.2)).r+.25*(h-.5)); c=mix(c,uShade*(.75+1.1*l),deep*.80); }
          if(uLook.y>0.){ float wb=uLook.y>.3?1.:3.2, s1=texture2D(uNo,vec2(bx*.055-uF*.30,g.y*2.3+w.x*.12*wb)).b, s2=texture2D(uNo,vec2(bx*.12-uF*.5,g.y*5.+w.y*.18*wb)).r; c=mix(c,uLit*1.02,smoothstep(.42,.80,s1*.62+s2*.45)*uLook.y); }
          float thin=1.-smoothstep(.15,1.,al); c=mix(c,uRim*.72+c*.2,thin*.55);
          if(uMore.y>.5){ float r=length((vP-uSun)*vec2(A,1.)), op=smoothstep(.34,.86,d+w.y*.5); c=mix(uShade,uLit,l)+uRim*((exp(-r*1.5)*.30+exp(-r*4.5)*.85)*(1.-op)+exp(-r*1.2)*.030)+uRim*thin*(.05+.55*exp(-r*1.1)); c*=1.-.50*smoothstep(.58,.84,uK); }
          if(uMore.w>.5) al=1.-smoothstep(.12,.22,t); else al=max(al,1.-smoothstep(.10,.20,t));
          c*=uLight*al; float bm=beast*.97*(1.-.35*smoothstep(.3,.9,d)*smoothstep(.1,-.9,vP.y)); c=mix(c,uShade*.30*uLight,bm); al+=(1.-al)*bm; if(al<.003) discard; gl_FragColor=vec4(c,al); }`, this.cu));
    }

    /* A wave hits the glass, turns white, thins out and runs off in drops. */
    makeWater(picture) {
      const blank = new T.DataTexture(new Uint8Array([120, 90, 70, 255]), 1, 1); blank.needsUpdate = true;
      this.wu = { uPic: { value: picture || blank }, uHas: { value: picture ? 1 : 0 }, uDeep: { value: new V3(0.050, 0.095, 0.105) }, uSky: { value: new V3(0.80, 0.84, 0.90) } };
      this.water = new T.Mesh(new T.PlaneGeometry(2, 2), this.mat(FS, `uniform sampler2D uNo,uPic; uniform float uF,uT,uAsp,uK,uHas; uniform vec3 uDeep,uSky,uLight; varying vec2 vP;
        float h1(vec2 p){ p=fract(p*vec2(234.34,435.345)); p+=dot(p,p+34.23); return fract(p.x*p.y); }
        vec3 pic(vec2 p){ float y=p.y-.15; vec3 c=min(texture2D(uPic,clamp(vec2(p.x*.5+.5,.43+abs(y)*.5),.004,.996)).rgb,vec3(1.6)); return mix(vec3(dot(c,vec3(.3,.55,.15))),c,.62)*(y<0.?.62:1.); } // the scene seen through the water; below the horizon its reflection
        float hgt(vec2 g){ return texture2D(uNo,g*vec2(.17,.40)).r*1.5+texture2D(uNo,g*vec2(.42,1.05)+.37).b*.50; }
        vec3 drops(vec2 q,float n,float t){ // drops that stay on the glass: x,y = place inside the drop, z = cover
          vec2 g=q*n; float cx=floor(g.x), slip=h1(vec2(cx,3.)+n); g.y+=slip*30.+t*t*n*.22*step(.45,slip); vec2 c=floor(g), f=fract(g)-.5; float r=h1(c+n), r2=h1(c+7.7*n), R=(.07+.24*r*r*r)*step(.42,r2)*(1.-smoothstep(.40+.40*r,.78+.20*r,t)); vec2 o=(vec2(h1(c+5.1),h1(c+3.3))-.5)*(.92-2.3*R), d=f-o; d.y*=mix(1.,.62,step(.45,slip)); d+=(texture2D(uNo,g*.11).rb-.5)*.16; d/=max(R,1e-3); return vec3(d,(1.-smoothstep(.62,1.,length(d)))*step(.010,R)); }
        void main(){ float A=max(uAsp,.5), bx=vP.x-uF; vec2 q=vec2(vP.x*A,vP.y)*.5, g=vec2(bx*A*.5,vP.y*.5);
          vec4 fn=texture2D(uNo,vec2(g.x*.30,vP.y*.50+.1)), f2=texture2D(uNo,vec2(g.x*.9+.3,vP.y*1.3)); float head=bx-(1.36+.85*(fn.r-.5)+.45*(f2.b-.5)+.28*(f2.a-.5)-.22*vP.y*vP.y); // > 0: in front of the wave
          float tail=bx+(1.22+.70*(fn.b-.5)+.25*(f2.r-.5)); // < 0: behind it, where the film runs off
          float t2=clamp((uK-.5)*2.,0.,1.), mid=1.-smoothstep(.12,.26,abs(uK-.5)*2.); vec2 wv=texture2D(uNo,g*.30+uT*.03).rb-.5, fl=g+vec2(-uF*.05,uT*.12)+wv*.10; float e=.016, h=hgt(fl); vec2 N=vec2(h-hgt(fl+vec2(e,0.)),h-hgt(fl+vec2(0.,e)))/e*.10;
          float body=1.-smoothstep(-.16,.04,head), film=smoothstep(-.80,.05,tail+(h-1.)*.9), al=max(body*film,mid);
          vec4 w1=texture2D(uNo,fl*vec2(.55,1.5)+wv*.2), w2=texture2D(uNo,fl*vec2(1.7,4.2)+wv*.3); float air=w1.r*.55+w1.g*.25+w2.b*.35; // how much air is in the water
          float milk=smoothstep(-1.5,-.05,head)*.75+.20*mid+(fn.g-.55)*.6; milk*=smoothstep(-.7,.7,tail+.2); float white=clamp(smoothstep(.95-milk*.75,1.25-milk*.70,air+.32)+smoothstep(-.42,.0,head)*.6,0.,1.);
          float lace=texture2D(uNo,fl*2.1+wv*.3).a*.6+texture2D(uNo,fl*5.3+.2).a*.5; white=max(white,smoothstep(.62,.95,lace)*clamp(milk*1.1,0.,.75));
          vec2 so=vP+N*vec2(.15,.19), sb=vec2(.020/A,.020)*(1.3-t2); vec3 see=mix(uSky*.35,(pic(so+sb)+pic(so-sb)+pic(so+vec2(sb.x,-sb.y)*1.7)+pic(so-vec2(sb.x,-sb.y)*1.7))*.25,uHas*(1.-mid)); vec3 c=mix(see*vec3(.90,.95,.95)+uDeep*.30,uDeep*(.75+1.1*h)+uSky*.13*air,clamp(mid+.40*body*(1.-t2)*(1.-t2),0.,1.));
          vec3 n3=normalize(vec3(N*2.2+(w2.rb-.5)*.35*(1.-t2),1.)); float sp=pow(max(dot(n3,normalize(vec3(.42,.50,.95))),0.),60.), sky=smoothstep(.15,.95,N.y*1.5+N.x*.6+.2); c=mix(c,uSky,sky*.30); c+=uSky*sp*.9; c*=1.-.30*smoothstep(.2,1.,-N.y*1.4-N.x*.5+.1);
          vec3 foam=uSky*(.60+.34*clamp(.5+N.y*1.2+N.x*.5+(w2.g-.5)*.9,0.,1.)+.22*air); c=mix(c,foam,white*.93)*al;
          if(uK>.5){ vec3 d1=drops(q,8.,t2), d2=drops(q+3.1,17.,t2), d=d1.z>.01?d1:d2; d.z*=smoothstep(.05,-.55,tail+.35);
            if(d.z>.01){ vec2 dn=d.xy; float r=length(dn); vec3 dc=mix(uSky*.5,texture2D(uPic,clamp(vec2(vP.x*.40+.5-dn.x*.22,.50-vP.y*.12-dn.y*.30),.01,.99)).rgb,uHas); dc*=1.-.50*smoothstep(.35,1.,r)*smoothstep(-.5,.7,dn.y); dc+=uSky*(smoothstep(.42,.05,length(dn-vec2(.25,.36)))*.55+smoothstep(.4,1.,r)*smoothstep(.2,-.8,dn.y)*.22); float m=d.z*.88*(1.-al); c=mix(c,dc,m); al+=(1.-al)*m; } }
          float out1=smoothstep(1.,.965,uK); al*=out1; if(al<.003) discard; gl_FragColor=vec4(c*uLight*out1,al); }`, this.wu));
    }

    /* Leaves (photos) and petals. Each card tumbles; its two halves catch the light differently; fast ones smear. */
    makeCards(leafTexture) {
      const nx = 19, ny = 12, N = nx * ny, g = new T.InstancedBufferGeometry(), R = rng(12), a = new Float32Array(N * 4), b = new Float32Array(N * 4), c = new Float32Array(N * 3), order = Array.from({ length: N }, (_, i) => [R(), i]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
      const P = [], I = []; for (let r = 0; r < 7; r++) { P.push(-1, r, 0, 1, r, 0); if (r) { const q = r * 2; I.push(q - 2, q - 1, q, q, q - 1, q + 1); } } g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); // position: side, row
      order.forEach((o, i) => { const x = ((o % nx) + 0.5 + (R() - 0.5) * 0.9) / nx, y = (Math.floor(o / nx) + 0.5 + (R() - 0.5) * 0.9) / ny; a.set([x * 2.4 - 1.2, y * 2.3 - 1.15, 0.26 + 0.20 * R() + (i > N - 16 ? 0.16 : 0), R() * 6.28], i * 4); b.set([R(), R(), R(), i / N], i * 4); c.set([R(), R(), R()], i * 3); });
      g.setAttribute('a', new T.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new T.InstancedBufferAttribute(b, 4)); g.setAttribute('c', new T.InstancedBufferAttribute(c, 3)); g.instanceCount = N;
      this.lu = { map: { value: leafTexture }, petal: { value: K.petalPicture() }, uPet: { value: 0 }, uDK: { value: 0 }, uReach: { value: REACH } };
      this.cards = new T.Mesh(g, this.mat(`attribute vec4 a,b; attribute vec3 c; uniform float uK,uDK,uT,uAsp,uPet; uniform vec2 uReach[96]; varying vec2 vUv,vBl; varying vec3 vC; varying vec4 vS;
          float path(float k){ float s=(k-.5)*2., t=abs(s), late=.20*b.x, m=max(0.,t-.05-late*.6)/(1.-.05-.12); return sign(s)*m*m*(2.9+1.3*b.y)*(uAsp<1.?1.45:1.)+s*.30; }
          vec3 leafCol(float r){ return r<.17?vec3(.80,.23,.045):r<.34?vec3(.55,.070,.020):r<.52?vec3(.82,.40,.045):r<.68?vec3(.43,.105,.026):r<.84?vec3(.80,.54,.105):vec3(.64,.14,.028); }
          void main(){ float x=path(uK), v=path(uK+uDK)-x, t=abs(uK-.5)*2.; bool pet=uPet>.5&&c.y<.62; float sz=a.z*(pet?.62:1.)*(uAsp<1.?.66:1.); vec2 hs=vec2(sz*.84,sz*(pet?.95:1.68));
            float tu=uT*(1.5+2.5*b.x)*(.35+t*1.5)+b.y*9.+x*1.5, fc=cos(tu), w=.55+.45*fc, r=a.w+uT*(1.2+2.*b.z)*(b.y>.5?1.:-1.)*(.25+t)+x*1.2; vec2 cs=vec2(cos(r),sin(r));
            vec2 mv=vec2(v*uAsp,0.), ml=vec2(dot(mv,cs),dot(mv,vec2(-cs.y,cs.x))), pad=min(abs(ml)*.5,vec2(.55)), half2=vec2(hs.x*w,hs.y); vBl=clamp(ml/half2,vec2(-1.1),vec2(1.1)); float bl=max(abs(vBl.x),abs(vBl.y)), lod=.7+1.5*(1.-b.w)+(b.w>.94?2.6:0.), wide=exp2(lod+bl*1.5)/80.;
            int row=int(position.y+.5), kd=(pet?8+int(c.z*3.99):int(b.z*7.99))*8; float v7=position.y/3.-1.; vec2 ex=mix(uReach[kd+row],uReach[kd+7],clamp((pad.y/half2.y+wide*.5)*3.,0.,1.)); float side=position.x<0.?max(ex.x-wide,-1.):min(ex.y+wide,1.);
            vec2 q=vec2(side*half2.x+position.x*pad.x,v7*(half2.y+pad.y)); vUv=q/half2;
            q=q.x*cs+q.y*vec2(-cs.y,cs.x); q.x/=uAsp; vec2 o=vec2(a.x+x,a.y*(1.+.03*x*x)+sin(uT*2.+b.x*8.)*.03+x*x*.05*(b.z-.5)); gl_Position=vec4(o+q,0.,1.);
            float lit=.62+.38*sin(r+.9); vS=vec4(floor(b.z*7.99),lod,fc*.38+.08*sin(r*2.),pet?1.+floor(c.z*3.99):0.); vec3 col=uPet>.5?mix(vec3(.15,.33,.040),vec3(.50,.60,.11),c.z*c.z):leafCol(c.x); if(pet) col=vec3(1.); vC=col*lit*(.55+.55*b.w)*(pet?.72:1.); }`,
        `uniform sampler2D map,petal; uniform vec3 uLight; varying vec2 vUv,vBl; varying vec3 vC; varying vec4 vS;
          vec4 tap(vec2 p,float l){ vec2 q=p*.5+.5; float in1=step(abs(p.x),.992)*step(abs(p.y),.998); return vS.w<.5?textureLod(map,vec2((clamp(q.x,.006,.994)+vS.x)*.125,q.y),l)*in1:textureLod(petal,vec2((clamp(q.x,.01,.99)+vS.w-1.)*.25,q.y),max(0.,l-1.))*in1; }
          void main(){ float b=max(abs(vBl.x),abs(vBl.y)), l=vS.y; vec4 t; if(b<.05) t=tap(vUv,l); else { l+=b*1.5; vec2 s=vBl*.25; float j=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5)-.5; t=vec4(0.); for(int i=0;i<4;i++){ vec4 q=tap(vUv+s*(float(i)-1.5+j),l); t+=vec4(q.rgb*q.a,q.a); } t.rgb/=max(t.a,.01); t.a*=.25; }
            if(t.a<.02) discard; vec3 c=t.rgb; float side=smoothstep(-.10,.10,vUv.x)*2.-1.; if(vS.w<.5) c=c*c*3.4; c*=vC*(1.+side*vS.z)*(.74+.34*(vUv.y*.5+.5)); float al=smoothstep(.03,.75,t.a); gl_FragColor=vec4(c*uLight*al,al); }`, this.lu));
    }

    /* Single flakes, drops, crumbs of earth, moths: they stream out of the depth past the lens. */
    makeBits() {
      const N = 440, g = new T.InstancedBufferGeometry(), R = rng(31), a = new Float32Array(N * 4), b = new Float32Array(N * 4); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
      for (let i = 0; i < N; i++) { a.set([R() * 2 - 1, R() * 2 - 1, Math.pow(R(), 2.6), R()], i * 4); b.set([R(), R(), R(), R()], i * 4); }
      g.setAttribute('a', new T.InstancedBufferAttribute(a, 4)); g.setAttribute('b', new T.InstancedBufferAttribute(b, 4)); g.instanceCount = N; this.bu = { uKind: { value: 0 }, uPic: this.wu.uPic, uHas: this.wu.uHas, uSky: this.wu.uSky, uEarth: { value: new V3(0.16, 0.095, 0.055) } };
      this.bits = new T.Mesh(g, this.mat(`attribute vec4 a,b; uniform float uF,uDF,uAsp,uT,uKind,uK; varying vec4 vQ,vS; varying vec2 vC2;
          void main(){ float nr=a.z, par=mix(.85,1.75,nr), o=uKind<.5?a.x*2.05+.30:uKind<1.5?a.x*2.05:a.x*1.95, X=par*(uF+o), X2=par*uDF, u=X*.5+.5, dep=.62+.50*clamp(u,-.5,1.8), Y=a.y*1.25*dep, s;
            if(uKind<.5) s=mix(.0065,.095,nr)+.17*smoothstep(.55,1.,nr); else if(uKind<1.5) s=mix(.0050,.055,nr*nr); else if(uKind<2.5) s=mix(.0035,.040,nr*nr); else s=b.x<.20?mix(.022,.070,nr):mix(.0016,.0042,b.y);
            if(uKind>.5&&uKind<2.5) Y+=.35*b.z-.75*pow(max(u,0.),2.)*b.w; if(uKind>2.5) Y+=.07*sin(uT*9.+b.z*40.)+.05*sin(uT*23.+b.w*9.); else Y+=.05*sin(uT*3.+b.z*30.); s*=dep*(uAsp<1.?.72:1.);
            float L=min(X2*uAsp*.5,.42); vec2 dir=normalize(vec2(1.,a.y*.30/max(uAsp,.6)-(uKind>.5&&uKind<2.5?.45*max(u,0.)*b.w:0.))); float soft=uKind<.5?mix(.45,1.,smoothstep(.06,.50,nr)):uKind<1.5?mix(.12,.55,smoothstep(.3,.8,nr)):mix(.2,.9,smoothstep(.1,.6,nr)), rr=s*(1.+soft*.35);
            vec2 q=vec2(position.x*(L+rr*1.15),position.y*rr*1.15); vQ=vec4(q/rr,L/rr,soft); vC2=vec2(X,Y); float al=1., edge=smoothstep(0.,.02,uK)*smoothstep(1.,.98,uK); vS=vec4(a.w,b.x<.20?1.:0.,al*edge,uT*(14.+10.*b.y)+b.z*30.); q=q.x*dir+q.y*vec2(-dir.y,dir.x); q.x/=uAsp; gl_Position=vec4(vec2(X,Y)+q,0.,1.); }`,
        `uniform sampler2D uNo,uPic; uniform float uKind,uHas; uniform vec3 uSky,uEarth,uLight; varying vec4 vQ,vS; varying vec2 vC2;
          float smear(float x,float y,float r,float L){ float c=sqrt(max(r*r-y*y,0.)); L=max(L,.05); return clamp((min(x+L,c)-max(x-L,-c))/(2.*L),0.,1.); } // a disc that moves by 2L while the shutter is open
          void main(){ vec2 e=vec2(sign(vQ.x)*max(abs(vQ.x)-vQ.z,0.),vQ.y), at=vQ.xy*vec2(.10/(1.+vQ.z*.5),.10)+vS.x*vec2(7.,3.); float so=vQ.w, al, d=length(e); vec3 c; vec4 n=texture2D(uNo,at), n2=texture2D(uNo,at+vec2(.03,.045)); float body=pow(smear(vQ.x,vQ.y,uKind>.5&&uKind<1.5?.86+.22*n.r:.62+.55*n.r,vQ.z),.72); body*=1.-smoothstep(1.-so*.85-.12,1.,abs(vQ.y));
            if(uKind<.5){ al=body*(.92-.52*so); c=mix(vec3(.50,.58,.72),vec3(1.12,1.14,1.18),clamp(.80+(n.r-n2.r)*1.1*(1.-so)+.16*e.y,0.,1.)); }
            else if(uKind<1.5){ al=body*.85; vec3 see=mix(uSky*.45,min(texture2D(uPic,clamp(vec2(vC2.x*.25+.5-e.x*.22,.55+vC2.y*.2-e.y*.28),.01,.99)).rgb,vec3(1.6)),uHas); c=see*(1.-.45*smoothstep(-.1,.8,e.y)); c+=uSky*(smoothstep(.40,.0,abs(vQ.y-.42))*.42+smoothstep(-.35,-.85,e.y)*.40)*(1.-smoothstep(.5,1.,d)*.5); c=mix(c,uSky*.9,.25+.35*n.g*step(.5,vS.x)); }
            else if(uKind<2.5){ al=body*(1.-.45*so); c=mix(uEarth*.30,uEarth*1.7,clamp(.40+(n.b-n2.b)*3.+.45*e.y,0.,1.)); }
            else if(vS.y>.5){ float fl=.25+.75*abs(sin(vS.w)), an=vS.x*6.28; vec2 q=vec2(vQ.x/(1.+vQ.z*.8),vQ.y); q=mat2(cos(an),sin(an),-sin(an),cos(an))*q; vec2 p=vec2(abs(q.x)/fl,q.y+.25*abs(q.x)); float w=length((p-vec2(.40,.02))*vec2(1.15,1.55+.6*p.x))/.62; al=max(1.-smoothstep(.45,1.10,w),1.-smoothstep(.05,.22,length(q*vec2(1.6,.40))))*.62/(1.+vQ.z*.6); c=vec3(.15,.17,.22)*(.5+.7*n.r); }
            else { al=pow(smear(vQ.x,vQ.y,1.,vQ.z),.8)*exp(-vQ.y*vQ.y*2.5)*.55; c=vec3(.40,.50,.72); }
            al*=vS.z; if(al<.004) discard; gl_FragColor=vec4(c*uLight*al,al); }`, this.bu));
    }

    /* kind: one of kinds. k: 0 → 1. dt: seconds (may be tiny). aspect: width / height of the picture. */
    set(kind, k, dt = 0.016, aspect = this.u.uAsp.value) {
      const on = (this.root.visible = k > 0 && k < 1 && !!kind), u = this.u; if (!on) { this.k = k; this.dk = 0; return; }
      if (kind !== this.kind) this.pick(kind); this.shine(k, dt); u.uK.value = k; u.uT.value += dt; u.uAsp.value = aspect; u.uF.value = go(k); const dk = clamp(k - this.k, 0, 0.02); this.dk = this.dk ? this.dk + (dk - this.dk) * 0.4 : dk; this.k = k; u.uDF.value = (go(k + this.dk) - go(k)) * 0.62; this.lu.uDK.value = this.dk * 0.62;
    }
    /* In the dark moods bright things are darker too. light (a colour, default white) can tint every sweep on top of that. */
    shine(k, dt) {
      const m = K.app && K.app.world && K.app.world.mood, to = m && m.night && this.kind !== 'night' ? 0.46 : 1; this.dim = this.k <= 0 || this.k > k ? to : this.dim + (to - this.dim) * (1 - Math.exp(-7 * dt)); this.lit.copy(this.light).multiplyScalar(this.dim);
    }
    pick(kind) {
      const w = K.app && K.app.world; if (!this.wu.uHas.value && w && w.rt) { this.wu.uPic.value = w.rt.texture; this.wu.uHas.value = 1; } // no picture given: take the reflection of the lake
      this.kind = kind; const c = CLOUD[kind], b = BITS[kind], C = this.cu; this.cloud.visible = !!c; this.water.visible = kind === 'splash'; this.cards.visible = kind === 'leaves' || kind === 'petals'; this.bits.visible = !!b; this.lu.uPet.value = kind === 'petals' ? 1 : 0;
      if (c) { C.uMore.value.set(c.relief, c.moon || 0, c.beast || 0, c.back || 0); C.uLit.value.fromArray(c.lit); C.uShade.value.fromArray(c.shade); C.uRim.value.fromArray(c.rim); C.uLook.value.set(c.size, c.streak, c.band, c.soft); } if (b) { this.bu.uKind.value = b.kind; this.bits.geometry.instanceCount = b.n; }
    }
    /* warm(): everything on the picture for one hidden frame. cool() puts it back (warm() also returns that function). */
    cool() { if (this.back) this.back(); this.back = null; }
    warm() { if (this.back) this.back(); const r = this.root.visible, w = this.parts.map((o) => o.visible); this.root.visible = true; for (const o of this.parts) o.visible = true; this.u.uK.value = 0.5; this.u.uF.value = 0; return this.back = () => { this.back = null; this.root.visible = r; this.parts.forEach((o, i) => (o.visible = w[i])); this.kind = null; }; }
  };
  K.Sweeps.kinds = ['leaves', 'snow', 'splash', 'petals', 'night', 'dust'];

  /* Four petals with veins, a soft curl and a warm base: two of a white frangipani, two of a pink bougainvillea. */
  K.petalPicture = () => {
    const S = 128, D = new Uint8ClampedArray(S * S * 16), sm = K.smooth, noise = K.noisePic().image.data, no = (a, b, q) => noise[((((b * 256) | 0) & 255) * 256 + (((a * 256) | 0) & 255)) * 4 + q] / 255;
    for (let k = 0; k < 4; k++) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const pink = k > 1, u = (i + 0.5) / S * 2 - 1, v = 1 - (j + 0.5) / S, tw = 0.10 * Math.sin(v * 3 + k * 2); let half; if (pink) half = 0.80 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.62) * (1 - 0.35 * sm(0.72, 1, v)); else half = (0.72 + 0.1 * k) * Math.pow(Math.max(0, Math.sin(Math.PI * Math.pow(v, 1.28))), 0.56);
      half *= 1 + 0.07 * (no(v * 0.7 + k * 0.2, u * 0.05 + 0.3, 0) - 0.5) * 2; const w = (u - tw) / Math.max(half, 1e-3), a = 1 - sm(0.93, 1.0, Math.abs(w)), o = (j * S * 4 + k * S + i) * 4;
      const fan = Math.abs(((w * (pink ? 5.5 : 7) * (1.05 - v * 0.25) + 100) % 1) - 0.5) * 2, vein = pink ? Math.pow(1 - fan, 7) * 0.5 * sm(0.02, 0.2, v) + Math.pow(1 - Math.min(1, Math.abs(w) * 9), 2) * 0.35 : Math.pow(1 - fan, 3) * 0.12, curl = 0.80 + 0.26 * Math.sin(w * 1.5 + 0.6 + k) + 0.12 * sm(0.6, 1, Math.abs(w)), n = 0.92 + 0.16 * no(u * 0.4 + k * 0.3, v * 0.4, 2);
      let r, g, b; if (pink) { const p = sm(0, 0.55, v); r = 0.86 + 0.08 * p; g = 0.36 - 0.22 * p + 0.03 * k; b = 0.55 + 0.02 * p; r -= vein * 0.22; g -= vein * 0.16; b -= vein * 0.10; } else { const y = 1 - sm(0.05, 0.52, v + 0.10 * Math.abs(w)); r = 0.985; g = 0.965 - 0.20 * y; b = 0.93 - 0.66 * y; r -= vein * 0.4; g -= vein * 0.4; b -= vein * 0.3; }
      const l = curl * n; D[o] = 255 * clamp(r * l); D[o + 1] = 255 * clamp(g * l); D[o + 2] = 255 * clamp(b * l); D[o + 3] = 255 * a;
    }
    for (let q = 0; q < D.length; q += 4) if (D[q + 3] < 8) { const k = ((q >> 2) % (S * 4)) / S | 0; D[q] = k > 1 ? 205 : 235; D[q + 1] = k > 1 ? 40 : 225; D[q + 2] = k > 1 ? 120 : 205; } // colour outside the edge, so small sizes get no dark or purple rim
    const W4 = S * 16, up = new Uint8Array(D.length); for (let j = 0; j < S; j++) up.set(D.subarray(j * W4, (j + 1) * W4), (S - 1 - j) * W4);
    const t = new T.DataTexture(up, S * 4, S, T.RGBAFormat); t.colorSpace = T.SRGBColorSpace; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
  };
})((window.Kwento = window.Kwento || {}));
