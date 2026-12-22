/* The camera look: glow, sun rays, colour grading, grain. The mood of the scene can change it (see setMood in world.js). */
(function (K) {
  'use strict';
  const T = THREE;
  const FS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const pass = (frag, uniforms) => new T.ShaderMaterial({ vertexShader: FS, fragmentShader: 'varying vec2 u;\n' + frag, uniforms, depthTest: false, depthWrite: false });

  /* A pixel of a very thin thing can come out as "not a number" or endlessly bright, and the glow would spread it. Such a pixel takes the colour next to it. */
  K.SAFE = 'bool fine(vec3 c){ return c.r>=-.01&&c.r<900.&&c.g>=-.01&&c.g<900.&&c.b>=-.01&&c.b<900.; } vec3 get(sampler2D t,vec2 p,vec2 o){ vec3 c=texture2D(t,p).rgb; if(fine(c)) return c; c=texture2D(t,p+o*vec2(3.,0.)).rgb; if(fine(c)) return c; c=texture2D(t,p-o*vec2(0.,3.)).rgb; return fine(c)?c:vec3(0.); }\n';

  K.makeFilm = () => {
    const f = {};
    f.bright = pass(K.SAFE + 'uniform sampler2D m; uniform vec2 px; void main(){ vec3 c=(get(m,u+px,px)+get(m,u-px,px)+get(m,u+vec2(px.x,-px.y),px)+get(m,u+vec2(-px.x,px.y),px))*.25; c=min(c,vec3(9.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(.75,1.7,l),1.); }', { m: { value: null }, px: { value: new T.Vector2() } });
    f.blur = pass('uniform sampler2D m; uniform vec2 px; void main(){ vec3 c=texture2D(m,u).rgb*.227; c+=(texture2D(m,u+px*1.385).rgb+texture2D(m,u-px*1.385).rgb)*.316; c+=(texture2D(m,u+px*3.231).rgb+texture2D(m,u-px*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }', { m: { value: null }, px: { value: new T.Vector2() } });
    f.rays = pass('uniform sampler2D m; uniform vec2 sun; void main(){ vec2 d=(sun-u)*.052; vec2 p=u+d*fract(sin(dot(gl_FragCoord.xy,vec2(12.98,78.2)))*43758.5); vec3 s=vec3(0.); float k=1.; for(int i=0;i<16;i++){ s+=texture2D(m,p).rgb*k; k*=.92; p+=d; } gl_FragColor=vec4(s*.075,1.); }', { m: { value: null }, sun: { value: new T.Vector2() } });
    f.film = pass(K.SAFE + `uniform sampler2D m,b1,b2,ry; uniform float uT,fade,asp,aa,dusk; uniform vec2 px;
      float lm(vec3 c){ float l=dot(c,vec3(.3,.59,.11)); return l/(1.+l); }
      vec3 soft(vec2 p){ vec3 o=get(m,p,px); if(aa<.5) return o; float M=lm(o),a=lm(get(m,p+px*vec2(-1.,-1.),px)),b=lm(get(m,p+px*vec2(1.,-1.),px)),c=lm(get(m,p+px*vec2(-1.,1.),px)),d=lm(get(m,p+px,px));
        float lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d))); if(hi-lo<max(.02,hi*.08)) return o; vec2 g=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03,.004); g=clamp(g/(min(abs(g.x),abs(g.y))+r),-6.,6.)*px;
        vec3 x=.5*(get(m,p-g*.1667,px)+get(m,p+g*.1667,px)), y=x*.5+.25*(get(m,p-g*.5,px)+get(m,p+g*.5,px)); float l=lm(y); return l<lo||l>hi?x:y; }
      vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.); }
      void main(){ vec2 q=u-.5; vec2 ca=q*dot(q,q)*.0035; vec3 c=soft(u); if(aa<.5) c=vec3(get(m,u+ca,px).r,c.g,get(m,u-ca,px).b); c+=texture2D(b1,u).rgb*.16+texture2D(b2,u).rgb*.24+texture2D(ry,u).rgb*vec3(1.,.70,.42)*.42;
        { float L=dot(c,vec3(.3,.59,.11)); c*=mix(vec3(1.),mix(vec3(.20,.24,.46),vec3(.95,.80,.70),smoothstep(1.4,4.,L)),dusk); } c*=.88; c=aces(c); float l=dot(c,vec3(.3,.59,.11)); c=mix(vec3(l),c,1.06); c=mix(c,c*c*(3.-2.*c),.22); c+=vec3(.012,.004,.020)*(1.-l); float v=length(q*vec2(min(asp,1.5),1.)); c*=1.-smoothstep(.42,1.05,v)*.55;
        c=pow(c,vec3(1./2.2)); c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.022; gl_FragColor=vec4(c*fade,1.); }`, { m: { value: null }, b1: { value: null }, b2: { value: null }, ry: { value: null }, uT: { value: 0 }, fade: { value: 0 }, asp: { value: 1 }, aa: { value: 0 }, dusk: { value: 0 }, px: { value: new T.Vector2() } });
    return f;
  };
})((window.Kwento = window.Kwento || {}));
