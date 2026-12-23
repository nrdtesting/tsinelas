/* The same lake in five moods: autumn, winter, summer, full moon and eclipse.
   Autumn is the picture that world.js builds and is never touched here. Every other mood gives the same objects a second
   material ("coat") whose colours are numbers in U, so changing the mood is only swapping coats and copying numbers. */
(function (K) {
  'use strict';
  const T = THREE, V3 = T.Vector3, { clamp, lerp, smooth, rng } = K, WATER = -0.46;
  K.MOODS = ['taglagas', 'taglamig', 'taginit', 'buwan', 'eklipse'];
  const rest = () => K.ready !== 'ok' ? new Promise((ok) => setTimeout(ok, 0)) : new Promise((ok) => { let done = false; const go = () => { if (!done) { done = true; ok(); } }; requestAnimationFrame(go); setTimeout(go, 70); }); // wait for the next frame

  /* ---------- the numbers of every mood. Colours are light, not paint: [red, green, blue] ----------
     sky: low = at the horizon, mid, top; lit / dim = bright and dark side of clouds; glow = around the sun or moon
     t = trees (Lo shade, Hi and Hi2 light: every tree takes something between the two), g = shore, m = mountain, r = reeds, w = water, i = ice, f = film */
  const LOOKS = {
    taglamig: {
      sunAt: [0.52, 0.47, 0.40, 0.44], key: [0.60, 0.36, -0.60], sun: [1.0, 0.80, 0.62], sunI: 2.5, fill: [0.80, 0.88, 1.0], fillI: 0.75, envI: 0.92, snow: 1, night: 0, warm: 0.25, leaves: 5, sink: 0.62, sway: 0.35, air: 0.86,
      low: [1.0, 0.68, 0.50], mid: [0.66, 0.64, 0.74], top: [0.30, 0.40, 0.60], glow: [0.62, 0.36, 0.19], lit: [0.92, 0.84, 0.82], dim: [0.42, 0.48, 0.60], thin: 1.5, cum: 0, disc: 2.2, stars: 0,
      haze: [0.90, 0.76, 0.72], tLo: [0.05, 0.055, 0.075], tHi: [1.05, 1.07, 1.13], tHi2: [1.12, 1.06, 1.04], tBark: [0.62, 0.55, 0.52], tRim: [0.16, 0.11, 0.08], rimD: [0.020, 0.012],
      gLo: [0.10, 0.075, 0.045], gHi: [0.36, 0.27, 0.16], gSpot: [0.42, 0.44, 0.52], gSnow: [0.86, 0.85, 0.89], gShade: [0.44, 0.52, 0.70], gK: 1, mLo: [0.88, 0.72, 0.68], mHi: [0.27, 0.32, 0.43], mSnow: [0.94, 0.90, 0.93], mLine: 0.30,
      rLo: [0.075, 0.055, 0.035], rLo2: [0.17, 0.12, 0.07], rHi: [0.32, 0.235, 0.145], rHi2: [0.52, 0.41, 0.27], rTip: [0.30, 0.31, 0.34], rFrost: [0.86, 0.90, 0.98], frost: 0.85, keep: 0.62, bend: 1.7,
      iDeep: [0.022, 0.060, 0.076], iMilk: [0.155, 0.235, 0.285], lamp: [2.7, 1.35, 0.48], lampE: [0.9, 0.45, 0.16], lampFill: 0.35,
      expo: 0.86, bloom: [0.10, 0.16, 0.22], rays: [1.0, 0.78, 0.60], sat: 1.04, con: 0.20, lift: [0.006, 0.008, 0.018], gain: [0.985, 1.0, 1.03], vig: 0.42, dusk: 1, bright: [1.05, 2.4],
      turns: [{ low: [1.02, 0.70, 0.40], mid: [0.76, 0.66, 0.66], top: [0.36, 0.42, 0.58], sun: [1.0, 0.76, 0.50], gShade: [0.47, 0.50, 0.64], haze: [0.90, 0.75, 0.62], mLo: [0.90, 0.73, 0.60], glow: [0.72, 0.40, 0.16] }, { low: [1.0, 0.50, 0.50], mid: [0.68, 0.48, 0.70], top: [0.34, 0.31, 0.60], sun: [1.0, 0.68, 0.62], gSnow: [0.88, 0.80, 0.88], gShade: [0.46, 0.44, 0.70], haze: [0.80, 0.62, 0.74], mLo: [0.82, 0.60, 0.68] },
        { low: [0.80, 0.84, 0.84], mid: [0.46, 0.66, 0.84], top: [0.19, 0.38, 0.66], sun: [1.0, 0.90, 0.78], gSnow: [0.82, 0.88, 0.94], gShade: [0.36, 0.54, 0.76], haze: [0.68, 0.78, 0.85], glow: [0.50, 0.44, 0.34], mLo: [0.68, 0.76, 0.82] }],
      env: (y, g) => [lerp(0.95, 0.42, smooth(0, 0.8, y)) + 1.5 * g, lerp(0.82, 0.54, smooth(0, 0.8, y)) + 0.95 * g, lerp(0.80, 0.80, smooth(0, 0.8, y)) + 0.6 * g], ground: [0.52, 0.55, 0.64],
    },
    taginit: {
      sunAt: [0.34, 1.35, 0.20, 1.35], key: [0.46, 0.82, 0.10], sun: [1.0, 0.93, 0.79], sunI: 4.3, fill: [0.90, 0.94, 1.0], fillI: 0.80, envI: 0.85, snow: 0, night: 0, warm: 0.5, leaves: 14, sink: 0.62, sway: 1, air: 0.62,
      low: [0.56, 0.76, 0.90], mid: [0.23, 0.47, 0.80], top: [0.062, 0.205, 0.53], glow: [0.10, 0.12, 0.12], lit: [1.22, 1.20, 1.16], dim: [0.60, 0.70, 0.84], thin: 0.9, cum: 1, disc: 0, stars: 0,
      haze: [0.37, 0.53, 0.58], tLo: [0.026, 0.048, 0.012], tHi: [0.33, 0.40, 0.068], tHi2: [0.20, 0.33, 0.080], tBark: [0.98, 0.86, 0.72], tRim: [0, 0, 0], rimD: [0.004, 0.006],
      gLo: [0.040, 0.070, 0.016], gHi: [0.24, 0.31, 0.070], gSpot: [0.42, 0.40, 0.12], gSnow: [1, 1, 1], gShade: [1, 1, 1], gK: 0, mLo: [0.44, 0.62, 0.74], mHi: [0.105, 0.215, 0.30], mSnow: [0.8, 0.86, 0.92], mLine: 9,
      rLo: [0.012, 0.024, 0.006], rLo2: [0.035, 0.055, 0.012], rHi: [0.115, 0.185, 0.034], rHi2: [0.34, 0.40, 0.095], rTip: [0.36, 0.34, 0.12], rFrost: [1, 1, 1], frost: 0, keep: 1, bend: 1,
      deep: [0.006, 0.040, 0.048], scat: [0.030, 0.150, 0.140], glit: [1.0, 0.97, 0.88], gliK: 260, gliA: 0.0, spark: 1, mist: [0, 0, 0], mistA: 0, calm: 0.95, reflect: [0.92, 0.98, 1.0], lamp: [0.80, 0.74, 0.62], lampE: [0, 0, 0], lampFill: 0,
      expo: 0.94, bloom: [0.10, 0.12, 0.10], rays: [1.0, 0.95, 0.85], sat: 1.05, con: 0.24, lift: [0.004, 0.006, 0.012], gain: [1.0, 1.0, 0.985], vig: 0.36, dusk: 1, bright: [1.0, 2.2],
      turns: [{}, { tHi: [0.40, 0.40, 0.060], tHi2: [0.25, 0.33, 0.070], low: [0.66, 0.80, 0.86], mid: [0.29, 0.52, 0.78], sun: [1.0, 0.90, 0.74], gHi: [0.31, 0.32, 0.075], gain: [1.02, 1.0, 0.95] },
        { tHi: [0.25, 0.37, 0.090], tHi2: [0.15, 0.30, 0.095], top: [0.045, 0.185, 0.55], scat: [0.022, 0.165, 0.165], gHi: [0.18, 0.30, 0.075], gain: [0.985, 1.0, 1.01] }],
      env: (y, g) => [lerp(0.72, 0.16, smooth(0, 0.7, y)) + 1.5 * g, lerp(0.86, 0.36, smooth(0, 0.7, y)) + 1.45 * g, lerp(0.95, 0.80, smooth(0, 0.7, y)) + 1.3 * g], ground: [0.20, 0.21, 0.14],
    },
    buwan: {
      sunAt: [0.44, 0.56, 0.36, 0.60], key: [0.50, 0.52, -0.62], sun: [0.62, 0.78, 1.0], sunI: 2.0, fill: [0.46, 0.60, 0.92], fillI: 0.62, envI: 0.80, snow: 0, night: 1, warm: 0.6, leaves: 34, sink: 0, sway: 0.8, air: 0.85,
      low: [0.120, 0.175, 0.250], mid: [0.040, 0.078, 0.150], top: [0.012, 0.027, 0.066], glow: [0.115, 0.135, 0.165], lit: [0.30, 0.36, 0.46], dim: [0.018, 0.030, 0.062], thin: 2.0, cum: 0, disc: 1.18, stars: 1,
      haze: [0.095, 0.142, 0.210], tLo: [0.005, 0.009, 0.016], tHi: [0.070, 0.098, 0.122], tHi2: [0.092, 0.100, 0.104], tBark: [0.14, 0.18, 0.25], tRim: [0.055, 0.075, 0.105], rimD: [0.016, 0.020],
      gLo: [0.010, 0.018, 0.026], gHi: [0.072, 0.100, 0.118], gSpot: [0.10, 0.11, 0.12], gSnow: [1, 1, 1], gShade: [1, 1, 1], gK: 0, mLo: [0.100, 0.150, 0.215], mHi: [0.028, 0.050, 0.092], mSnow: [0.25, 0.32, 0.42], mLine: 9,
      rLo: [0.004, 0.007, 0.011], rLo2: [0.010, 0.016, 0.022], rHi: [0.034, 0.048, 0.058], rHi2: [0.080, 0.104, 0.122], rTip: [0.11, 0.15, 0.20], rFrost: [1, 1, 1], frost: 0, keep: 1, bend: 1,
      deep: [0.004, 0.008, 0.016], scat: [0.006, 0.014, 0.024], glit: [0.86, 0.95, 1.05], gliK: 620, gliA: 2.6, spark: 0, mist: [0.130, 0.185, 0.260], mistA: 0.55, calm: 0.85, reflect: [1, 1, 1], lamp: [4.6, 2.15, 0.70], lampE: [4.2, 1.95, 0.66], lampFill: 1,
      expo: 1.32, bloom: [0.20, 0.30, 0.10], rays: [0.6, 0.75, 1.0], sat: 1.02, con: 0.12, lift: [0.004, 0.009, 0.020], gain: [0.98, 1.0, 1.03], vig: 0.50, dusk: 0.45, bright: [0.62, 1.5],
      turns: [{}, { top: [0.010, 0.032, 0.062], mid: [0.030, 0.092, 0.140], low: [0.095, 0.190, 0.235], haze: [0.085, 0.165, 0.210], mist: [0.105, 0.195, 0.245], sun: [0.60, 0.86, 0.98] },
        { top: [0.020, 0.024, 0.072], mid: [0.058, 0.072, 0.160], low: [0.160, 0.165, 0.260], haze: [0.130, 0.145, 0.235], mist: [0.160, 0.175, 0.270], sun: [0.70, 0.76, 1.0], tHi2: [0.17, 0.14, 0.15] }],
      env: (y, g) => [lerp(0.20, 0.035, smooth(0, 0.7, y)) + 0.9 * g, lerp(0.28, 0.070, smooth(0, 0.7, y)) + 1.1 * g, lerp(0.40, 0.155, smooth(0, 0.7, y)) + 1.35 * g], ground: [0.045, 0.060, 0.085],
    },
    eklipse: {
      sunAt: [0.40, 0.61, 0.28, 0.62], key: [0.42, 0.55, -0.62], sun: [0.82, 0.95, 1.0], sunI: 1.5, fill: [0.72, 0.66, 0.74], fillI: 0.72, envI: 0.95, snow: 0, night: 0.75, warm: 0.4, leaves: 60, sink: 0, sway: 1.1, air: 0.78,
      low: [1.02, 0.40, 0.115], mid: [0.082, 0.112, 0.168], top: [0.008, 0.038, 0.062], glow: [0.18, 0.23, 0.27], lit: [0.30, 0.25, 0.28], dim: [0.030, 0.035, 0.060], thin: 1.7, cum: 0, disc: 1.0, stars: 0.55,
      haze: [0.250, 0.126, 0.104], tLo: [0.006, 0.007, 0.011], tHi: [0.085, 0.046, 0.034], tHi2: [0.066, 0.036, 0.044], tBark: [0.085, 0.085, 0.105], tRim: [0.070, 0.085, 0.095], rimD: [0.014, 0.022],
      gLo: [0.012, 0.011, 0.013], gHi: [0.060, 0.050, 0.050], gSpot: [0.10, 0.045, 0.034], gSnow: [1, 1, 1], gShade: [1, 1, 1], gK: 0, mLo: [0.52, 0.22, 0.105], mHi: [0.034, 0.038, 0.062], mSnow: [0.25, 0.32, 0.42], mLine: 9,
      rLo: [0.008, 0.006, 0.008], rLo2: [0.020, 0.013, 0.013], rHi: [0.046, 0.034, 0.030], rHi2: [0.105, 0.074, 0.057], rTip: [0.16, 0.15, 0.16], rFrost: [1, 1, 1], frost: 0, keep: 1, bend: 1,
      deep: [0.006, 0.010, 0.016], scat: [0.010, 0.012, 0.018], glit: [0.90, 0.98, 1.05], gliK: 700, gliA: 1.7, spark: 0, mist: [0.38, 0.20, 0.15], mistA: 0.18, calm: 0.72, reflect: [1, 1, 1], lamp: [4.2, 1.95, 0.62], lampE: [2.6, 1.2, 0.40], lampFill: 0.8,
      expo: 1.10, bloom: [0.12, 0.15, 0.10], rays: [0.85, 0.95, 1.0], sat: 0.99, con: 0.20, lift: [0.006, 0.010, 0.022], gain: [0.99, 1.0, 1.02], vig: 0.52, dusk: 0.45, bright: [0.70, 1.7],
      turns: [{}, { low: [1.00, 0.33, 0.18], mid: [0.125, 0.092, 0.180], top: [0.022, 0.026, 0.072], haze: [0.29, 0.120, 0.120], mLo: [0.50, 0.19, 0.15] }, { low: [1.02, 0.48, 0.14], mid: [0.060, 0.120, 0.150], top: [0.006, 0.038, 0.054], haze: [0.29, 0.160, 0.090], mLo: [0.50, 0.26, 0.11] }],
      env: (y, g) => [lerp(1.02, 0.055, smooth(0, 0.42, y)) + 0.7 * g, lerp(0.60, 0.125, smooth(0, 0.42, y)) + 0.8 * g, lerp(0.44, 0.21, smooth(0, 0.42, y)) + 0.9 * g], ground: [0.10, 0.075, 0.075],
    },
  };

  const COL = [['sLow', 'low'], ['sMid', 'mid'], ['sTop', 'top'], ['sGlow', 'glow'], ['sLit', 'lit'], ['sDim', 'dim'], ['uHaze', 'haze'], ['tLo', 'tLo'], ['tHi', 'tHi'], ['tHi2', 'tHi2'], ['tBark', 'tBark'], ['tRim', 'tRim'], ['gLo', 'gLo'], ['gHi', 'gHi'], ['gSpot', 'gSpot'], ['gSnow', 'gSnow'], ['gShade', 'gShade'], ['mLo', 'mLo'], ['mHi', 'mHi'], ['mSnow', 'mSnow'], ['rLo', 'rLo'], ['rLo2', 'rLo2'], ['rHi', 'rHi'], ['rHi2', 'rHi2'], ['rTip', 'rTip'], ['rFrost', 'rFrost'], ['uGlow', 'lamp'], ['uLampC', 'lampE'], ['uFill', 'fill'], ['iDeep', 'iDeep'], ['iMilk', 'iMilk'], ['uDeep', 'deep'], ['uScat', 'scat'], ['uGlit', 'glit'], ['uMist', 'mist'], ['uRefl', 'reflect'], ['uOwn', 'own'], ['sDisc', 'sun1']],
    NUM = [['uThin', 'thin'], ['uCum', 'cum'], ['uDisc', 'disc'], ['uStars', 'stars'], ['uGK', 'gK'], ['uLine', 'mLine'], ['uFrost', 'frost'], ['uKeep', 'keep'], ['uBend', 'bend'], ['uSnow', 'snow'], ['uSway', 'sway'], ['uAir', 'air'], ['uGliK', 'gliK'], ['uGliA', 'gliA'], ['uSpark', 'spark'], ['uMistA', 'mistA'], ['uCalm', 'calm']]; // which number of a look belongs to which number in the shaders
  K.LOOKS = LOOKS; // the sunset adds itself here, see data/moods/sunset.js
  /* One look with a little chance in it: somewhere between two of its colour turns. No seed = the plain look. */
  function pick(name, seed) {
    const L = LOOKS[name], o = { ...L }; if (seed == null) return o; const R = rng(seed * 7919 + 13), a = L.turns[Math.floor(R() * 3)], b = L.turns[Math.floor(R() * 3)], k = R();
    for (const t of [a, b]) for (const n in t) { const A = a[n] || L[n], B = b[n] || L[n]; o[n] = A.map((v, i) => lerp(v, B[i], k)); }
    o.shift = R(); o.sunAt = L.sunAt.map((v, i) => v + (i % 2 ? 0.05 : 0.08) * (R() - 0.5) * (L.sunAt[1] > 1 ? 0 : 1)); const w = 1 + (R() - 0.5) * 0.07; o.gain = o.gain.map((v, i) => v * (i ? 1 / Math.sqrt(w) : w)); return o;
  }

  /* ---------- shaders ---------- */
  const LUM = 'float lum(vec3 c){ return dot(c,vec3(.3,.55,.15)); }';
  const SKYV = 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=vec4(position.xy,0.9999,1.); }';
  const THIN = `float mir(float x){ return 1.-abs(mod(x,2.)-1.); }
    float thin(float y){ float up=clamp(y,0.,1.); vec2 q=vec2(uShift+vP.x*uAsp*.155+uX*.0006+uT*.00035*up, y*.98); q=vec2(mir(q.x),clamp(q.y,.045,.99)); float l=lum(texture2D(map,q).rgb), b=lum(texture2DLodEXT(map,q,6.).rgb); return (l/max(b,.02)-1.)*uThin; }`; // clouds of the real photo without its light
  const skies = () => ({
    day: `uniform sampler2D map,cum; uniform float uT,uX,uAsp,uH,uThin,uCum,uShift,uDisc; uniform vec2 uSun; uniform vec3 sLow,sMid,sTop,sGlow,sLit,sDim; varying vec2 vP; ${K.NOISE} ${LUM} ${THIN}
      void main(){ float y=(vP.y-uH)*.5, up=clamp(y,0.,1.); vec3 c=mix(sLow,sMid,smoothstep(0.,.17,up)); c=mix(c,sTop,smoothstep(.10,.50,up));
        vec2 d=(vP-uSun)*vec2(uAsp,1.); float r=length(d), k=thin(y); c=mix(c,sLit,smoothstep(.02,.45,k)*.62); c=mix(c,sDim,smoothstep(.02,.40,-k)*.50);
        c+=sGlow*(exp(-r*2.2)*.50+exp(-r*6.)*.75); c+=vec3(1.,.90,.76)*smoothstep(.066,.050,r)*uDisc;
        vec4 w=texture2D(cum,vec2(vP.x*uAsp*.2+uShift*3.+uX*.0004+uT*.0004,(vP.y-uH)*.7314)); c=mix(c,w.rgb*sLit,w.a*uCum); gl_FragColor=vec4(c,1.); }`,
    buwan: `uniform sampler2D map,moon; uniform float uT,uX,uAsp,uH,uThin,uShift,uDisc; uniform vec2 uSun; uniform vec3 sLow,sMid,sTop,sGlow,sLit,sDim; varying vec2 vP; ${K.NOISE} ${LUM} ${THIN}
      void main(){ float y=(vP.y-uH)*.5, up=clamp(y,0.,1.); vec3 c=mix(sLow,sMid,smoothstep(0.,.20,up)); c=mix(c,sTop,smoothstep(.10,.55,up));
        vec2 d=(vP-uSun)*vec2(uAsp,1.)/mix(.128,.150,step(.8,uAsp)); float r=length(d), k=thin(y), cl=smoothstep(.0,.55,k);
        c+=sGlow*(exp(-max(r-1.,0.)*.34)*.55+exp(-max(r-1.,0.)*1.5)*.9); c+=vec3(.016,.010,.004)*exp(-pow((r-2.0)*1.2,2.));
        c=mix(c,sDim+sLit*(.10+1.15*exp(-r*.34)),cl*.70); c=mix(c,sDim,smoothstep(.05,.6,-k)*.45);
        vec2 q=mat2(.94,-.34,.34,.94)*d; vec3 m=texture2D(moon,q/2.08+.5).rgb; m=pow(m,vec3(1.7))*mix(vec3(1.,.90,.74),vec3(1.,.965,.90),smoothstep(-1.,1.,d.y))*uDisc; c=mix(c,m*(1.-cl*.30)+c*.25,smoothstep(1.012,.985,r)); gl_FragColor=vec4(c,1.); }`,
    eklipse: `uniform sampler2D map,corona; uniform float uT,uX,uAsp,uH,uThin,uShift,uDisc,uDia; uniform vec2 uSun; uniform vec3 sLow,sMid,sTop,sGlow,sLit,sDim; varying vec2 vP; ${K.NOISE} ${LUM} ${THIN}
      void main(){ float y=(vP.y-uH)*.5, up=clamp(y,0.,1.); vec3 c=mix(sMid,sTop,smoothstep(.05,.46,up)); c+=sLow*(exp(-up*13.)*.95+exp(-up*5.)*.16);
        vec2 d=(vP-uSun)*vec2(uAsp,1.)/.105; float r=length(d), k=thin(y); c=mix(c,sLit*(.35+1.1*exp(-up*7.))+sLow*.28*exp(-up*7.),smoothstep(.02,.55,k)*.55); c=mix(c,sDim,smoothstep(.03,.5,-k)*.50);
        c+=sGlow*exp(-max(r-1.,0.)*.55)*.55;
        if(r<4.6){ float o=texture2D(corona,d/9.2+.5).r; o=o*o*(1.0+1.3*o*o); c+=vec3(.90,.97,1.)*o*uDisc; float rim=exp(-max(r-1.,0.)*26.); c+=vec3(1.,.14,.20)*rim*(.30+2.2*smoothstep(.60,.80,vn(d*6.3+3.))); c=mix(c,vec3(.002,.004,.006),smoothstep(1.008,.985,r)); }
        vec2 p=d-vec2(.712,.712); float s=length(p), out1=mix(.12,1.,smoothstep(.97,1.03,r)); if(uDia>0.) c+=vec3(1.,.97,.92)*uDia*(9.*smoothstep(.16,.03,s)+(1.7*exp(-s*2.7)+.5*exp(-abs(p.x*.9-p.y*.43)*22.-s*1.0)+.4*exp(-abs(p.x*.43+p.y*.9)*22.-s*1.1))*out1); gl_FragColor=vec4(c,1.); }`,
  });

  const LAMPV = 'uniform vec3 uLamp[3],uLampC; vec3 lampAt(vec3 p){ vec3 e=vec3(0.); for(int i=0;i<3;i++){ vec3 L=uLamp[i]-p; float q=dot(L,L); e+=vec3(smoothstep(24.,2.,q)/(1.2+q)); } return e*uLampC; }';

  K.Moods = class {
    constructor(world, renderer) {
      this.w = world; this.r = renderer; this.ready = { taglagas: Promise.resolve() }; this.done = { taglagas: true }; this.pic = {}; this.env = { taglagas: world.scene.environment }; this.tiny = []; this.name = 'taglagas'; this.lampFill = 0; this.sink = 0.62;
      world.mood = { name: 'taglagas', sunAt: [0.46, 0.27, 0.34, 0.17], ice: false, snow: 0, night: 0, warm: 1, leaves: 110, light: new T.Color(0xffb070), key: K.SUN };
      const c = world.leafMesh.instanceColor; // what autumn looks like, to be able to go back exactly
      this.autumn = { sun: world.sun.color.clone(), sunI: world.sun.intensity, fill: world.fill.color.clone(), fillI: world.fill.intensity, envI: world.scene.environmentIntensity, key: K.SUN.clone(), haze: K.HAZE.clone(), glow: world.lamps[0].userData.glow.material.color.clone(), leaf: c.array.slice() };
    }

    /* Everything all the moods share: numbers, coats, snow and ice shapes. Built in small steps the first time it is needed. */
    async kit() {
      const w = this.w, col = () => ({ value: new T.Color() }), num = (v = 0) => ({ value: v }), base = w.sky.material.uniforms, one = new T.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1); one.needsUpdate = true;
      const U = (this.U = { uT: w.time, uW: w.windK, uX: base.uX, uAsp: base.uAsp, uH: base.uH, uSun: base.uSun, map: base.map, cum: num(one), moon: num(one), corona: num(one), uThin: num(1), uCum: num(), uShift: num(), uDisc: num(1), uDia: num(), uStars: num(), sLow: col(), sMid: col(), sTop: col(), sGlow: col(), sLit: col(), sDim: col(),
        uHaze: col(), tLo: col(), tHi: col(), tHi2: col(), tBark: col(), tRim: col(), uRimD: { value: new T.Vector2() }, uSnow: num(), uAir: num(1), uOwn: col(), sDisc: col(), uStreak: num(), uStarCut: { value: new T.Vector2(0.06, 0) }, uSway: num(1), gLo: col(), gHi: col(), gSpot: col(), gSnow: col(), gShade: col(), uGK: num(), mLo: col(), mHi: col(), mSnow: col(), uLine: num(9),
        rLo: col(), rLo2: col(), rHi: col(), rHi2: col(), rTip: col(), rFrost: col(), uFrost: num(), uKeep: num(1), uBend: num(1), uDeep: col(), uScat: col(), uGlit: col(), uGliK: num(400), uGliA: num(), uSpark: num(), uMist: col(), uMistA: num(), uCalm: num(1), uRefl: col(), iDeep: col(), iMilk: col(), uToSun: { value: new V3(0, 0.1, -1) }, uGlow: col(),
        uLamp: { value: [new V3(), new V3(), new V3()] }, uLampC: col(), uFill: col(), ice: num(one), uRes: w.waterMat.uniforms.uRes, mirror: w.waterMat.uniforms.map, uHalf: num(5) });
      const N = K.NOISE, S = this.coatOf = (vertexShader, fragmentShader, more, names) => { const u = {}; for (const n of names.split(' ')) u[n] = U[n]; return new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms: u, ...more }); };
      this.coat = []; const put = (mesh, m) => this.coat.push([mesh, mesh.material, m]), sky = skies(), SK = 'map uT uX uAsp uH uThin uShift uDisc uSun sLow sMid sTop sGlow sLit sDim ', flat = { depthWrite: false, depthTest: false };
      this.sky = { day: S(SKYV, sky.day, flat, SK + 'cum uCum'), buwan: S(SKYV, sky.buwan, flat, SK + 'moon'), eklipse: S(SKYV, sky.eklipse, flat, SK + 'corona uDia') };

      // shore and mountain
      put(w.land, S(w.land.material.vertexShader, `uniform vec3 uHaze,gLo,gHi,gSpot,gSnow,gShade; uniform float uGK; varying vec3 w; ${N}
        void main(){ float n=fb2(w.xz*vec2(.45,1.1)), g=fb2(w.xz*vec2(9.,3.2)), lf=smoothstep(.60,.78,vn(w.xz*vec2(7.,3.)))*smoothstep(.45,.65,fb2(w.xz*vec2(.35,.6)+4.)); vec3 c=mix(gLo,gHi,smoothstep(.25,.75,n*.55+g*.5)); c=mix(c,gSpot,lf*.75); c*=.8+.5*g;
          if(uGK>.5){ float s=fb2(w.xz*vec2(.16,.62)+7.), f=vn(w.xz*vec2(2.6,1.9)); vec3 k=mix(gShade,gSnow,smoothstep(.30,.68,s*.72+f*.30)); float tuft=smoothstep(.60,.74,vn(w.xz*vec2(10.,2.6)))*smoothstep(.50,.72,n)*.62; k*=.97+.06*g; c=mix(k,c,tuft*(1.-smoothstep(18.,40.,-w.z))); }
          c=mix(c,uHaze*.92,smoothstep(12.,85.,-w.z)*.88); gl_FragColor=vec4(c,1.); }`, {}, 'uHaze gLo gHi gSpot gSnow gShade uGK'));
      put(w.mount, S(w.mount.material.vertexShader, `uniform vec3 mLo,mHi,mSnow; uniform float uLine; varying vec2 u; ${N}
        void main(){ float n=fbm(u*vec2(60.,24.)); vec3 c=mix(mLo,mHi,smoothstep(.05,.85,u.y))*(.72+.55*n);
          if(uLine<2.){ float b=fb2(u*vec2(26.,7.)); float x=u.x*44.+b*7., rg=vn(vec2(x,u.y*3.5)), lt=vn(vec2(x+.35,u.y*3.5)); float k=smoothstep(-.10,.22,u.y-uLine+(n-.5)*.42+(rg-.5)*.30); float s=clamp(.62+(rg-lt)*2.6,.0,1.); c=mix(c,mix(mSnow*vec3(.52,.62,.80),mSnow,s),k*mix(.35,.88,smoothstep(.12,.6,u.y))); }
          gl_FragColor=vec4(c,smoothstep(.0,.10,u.y)*.94); }`, { transparent: true, depthWrite: false }, 'mLo mHi mSnow uLine'));

      // trees: autumn pictures get new leaf colours, or the snowy pictures take their place
      const tv = `uniform float uT,uW,uP,uF,uSway; varying vec2 vUv; varying float vH; void main(){ vUv=vec2(uF>0.?uv.x:1.-uv.x,uv.y); vec3 p=position; float k=pow(max(0.0001,uv.y-.28),1.5); float g=uW*uSway*(.6+.4*sin(uT*.7+uP)); p.x+=k*(sin(uT*1.5+uP+uv.y*2.)*.016+.012)*g; p.x+=k*sin(uT*3.7+uP*2.+uv.x*7.)*.004*g; p.y+=k*sin(uT*2.9+uv.x*9.+uP)*.004*g; vH=uv.y; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`;
      const tf = `uniform sampler2D map; uniform float uT,uK,uB,uW,uP,uF,uSnow,uV,uAir; uniform vec2 uRimD; uniform vec3 uHaze,tLo,tHi,tHi2,tBark,tRim,uOwn; varying vec2 vUv; varying float vH; ${N}
        void main(){ if(texture2D(map,vUv,uB+2.).a<.01) discard; float leaf=smoothstep(.16,.27,vUv.y); vec2 j=vec2(0.); float tw=0.; if(uSnow<.5){ vec2 q=vUv*46.; j=vec2(sin(uT*7.+vn(q)*18.+uP),cos(uT*6.1+vn(q+7.)*18.))*.0013*leaf*uW; tw=sin(uT*5.+vn(q*1.3)*22.)*leaf; }
          vec4 c=texture2D(map,vUv+j,uB); if(c.a<.02) discard; float rim=c.a-texture2D(map,vUv+uRimD*vec2(uF,1.),uB+3.).a; rim=smoothstep(.15,.95,rim)*(.45+.55*leaf)*(.25+2.2*c.r); vec3 l; vec3 hi=mix(tHi,tHi2,uV);
          if(uSnow>.5){ float v=pow(c.r,2.2); l=mix(tBark*v*1.1,hi*min(.10+v*1.55,1.),smoothstep(.055,.25,v)); }
          else { float v=c.r, lf=leaf*smoothstep(.17,.085,c.b/max(c.r,.001)); vec3 k=mix(tLo,hi,smoothstep(.02,.50,v))*(.55+1.5*v+.16*tw); l=mix(tBark*lum(c.rgb)*1.9,k,lf); vec3 a=c.rgb*(1.8+.18*tw); a+=vec3(1.,.42,.10)*a*leaf*1.1; l+=a*uOwn; }
          l+=tRim*rim; l=mix(l,uHaze*(.80+.25*vH),uK*uAir); gl_FragColor=vec4(l,c.a); }`.replace('void main', LUM + '\n        void main');
      const R = rng(31); this.treeCoat = w.trees.map((t) => { const o = t.material.uniforms, m = S(tv, tf, { transparent: true, depthWrite: false }, 'uT uW uSway uSnow uAir uRimD uHaze tLo tHi tHi2 tBark tRim uOwn'); Object.assign(m.uniforms, { map: { value: o.map.value }, uK: o.uK, uB: o.uB, uP: o.uP, uF: o.uF, uV: { value: 0 } }); const r = R(); put(t, m); return { t, m, r, own: o.map.value }; });
      await rest();

      // reeds
      for (const r of w.reeds) { const m = S(r.material.vertexShader.replace('uniform vec3 uPush;', 'uniform vec3 uPush; uniform float uKeep,uBend; varying vec3 vL; ' + LAMPV).replace('float bend=b.x*.55', 'float bend=b.x*.55*uBend').replace('position.x*b.z*', 'position.x*b.z*step(fract(b.y*13.7),uKeep)*(1.+.5*step(1.2,uBend))*').replace('vH2=y;', 'vH2=y; vL=lampAt(p);'),
        `uniform vec3 uHaze,rLo,rLo2,rHi,rHi2,rTip,rFrost; uniform float uFrost; varying float vH2,vC,vD; varying vec3 vL; void main(){ float vY=clamp(vH2,0.,1.); vec3 lo=mix(rLo,rLo2,vC), hi=mix(rHi,rHi2,fract(vC*7.3)); if(vC>.88) hi=mix(rHi,rLo2,.4); vec3 c=mix(lo,hi,pow(vY,1.15)); c+=rTip*pow(vY,5.)*.9*fract(vC*3.1);
          if(uFrost>0.){ float q=fract(vC*17.3); c=mix(c,rFrost,uFrost*(smoothstep(.45+.35*q,1.,vY)*.75+smoothstep(.16*q+.05,.0,vY)*.8)); } c+=c*vL*9.+vL*.05*vY; c=mix(c,uHaze*.9,smoothstep(8.,40.,vD)*.55); gl_FragColor=vec4(c,1.); }`, { side: T.DoubleSide }, 'uT uW uHaze rLo rLo2 rHi rHi2 rTip rFrost uFrost uKeep uBend uLamp uLampC'); Object.assign(m.uniforms, { uX: r.material.uniforms.uX, uSpan: r.material.uniforms.uSpan, uPush: r.material.uniforms.uPush }); put(r, m); }

      // open water with the path of the moon or the glitter of the sun, and frozen water
      const wv = w.waterMat.vertexShader, hgt = `float hgt(vec2 p){ float s=vn(p*vec2(1.1,2.6)+vec2(uT*.30,uT*.22))*.55+vn(p*vec2(2.7,6.2)+vec2(-uT*.42,uT*.36))*.26+vn(p*vec2(6.5,14.)+vec2(uT*.7,-uT*.6))*.11+vn(p*vec2(15.,30.)+vec2(-uT*.9,uT))*.045; s*=uCalm;
            if(p.y>-2.6) for(int i=0;i<6;i++){ float a=uT-uRip[i].z; if(a>0.&&a<3.){ float r=length((p-uRip[i].xy)*vec2(1.,1.3)); s+=sin((r-a*.75)*34.)*exp(-pow((r-a*.75)*7.,2.))*exp(-a*1.3)*uRip[i].w; } } return s; }`;
      this.wet = S(wv, `uniform sampler2D map; uniform float uT,uCalm,uGliK,uGliA,uSpark,uMistA,uStreak; uniform vec2 uRes; uniform vec3 uHaze,uDeep,uScat,uGlit,uMist,uRefl,uToSun,uLamp[3],uLampC; uniform vec4 uRip[6]; varying vec3 w; ${N} ${hgt}
          void main(){ vec2 p=w.xz; float dist=length(cameraPosition-w), e=.006+dist*.0011; float h=hgt(p); vec3 n=normalize(vec3((h-hgt(p+vec2(e,0.)))/e*.105,1.,(h-hgt(p+vec2(0.,e)))/e*.105)); vec3 n0=n; n=normalize(mix(vec3(0.,1.,0.),n,clamp(9./dist,.12,1.)));
            vec3 v=normalize(cameraPosition-w); vec2 s=gl_FragCoord.xy/uRes; s.y=1.-s.y; vec2 off=vec2(n.x*.16,-abs(n.z)*.34+n.z*.10); vec3 r=texture2D(map,clamp(s+off,.002,.998)).rgb;
            r=mix(r,texture2D(map,clamp(s+off*1.6+vec2(.002,0.),.002,.998)).rgb,.4)*uRefl;
            float f=.06+.94*pow(1.-max(dot(n,v),0.),4.2); vec3 c=mix(uDeep+uScat*(1.-f),r,clamp(f*1.02+.10,0.,1.));
            vec3 q=reflect(-v,n0); q.y=abs(q.y); float g=pow(max(dot(q,uToSun),0.),uGliK); c+=uGlit*g*uGliA;
            if(uSpark>0.){ float k=vn(p*vec2(19.,34.)+vec2(uT*1.7,-uT*1.3))*vn(p*vec2(31.,57.)+vec2(-uT*1.1,uT*2.1)); k*=smoothstep(.35,.75,vn(p*vec2(.8,1.7)+uT*.13)); c+=uGlit*smoothstep(.60,.74,k*(1.+max(-n0.z,0.)*1.2))*mix(1.1,5.,smoothstep(3.,-3.,w.z))*uSpark; }
            if(uStreak>0.) for(int i=0;i<3;i++){ vec2 t=uLamp[i].xz-cameraPosition.xz, g=p-cameraPosition.xz; float D=length(t); t/=D; float al=dot(g,t), la=g.x*t.y-g.y*t.x, H=cameraPosition.y+.46, a0=D*H/(H+uLamp[i].y+.46), k=al/a0-1.; if(al>0.) c+=uLampC*uStreak*.24*exp(-la*la/(.003+.0009*al*al))*exp(-k*k*(k>0.?3.2:9.))*smoothstep(.30,.72,vn(p*vec2(3.6,25.)+vec2(uT*.5,-uT*.7))+n0.z*2.2); } // long broken light of the lamps on the water
            float m=smoothstep(-1.5,-12.,w.z)*(.35+.65*fb2(p*vec2(.35,.8)+vec2(uT*.07,0.)))*uMistA; c=mix(c,uMist,m); c=mix(c,uHaze*.8,smoothstep(14.,70.,-w.z)*.35); gl_FragColor=vec4(c,1.); }`, {}, 'uT uCalm uGliK uGliA uSpark uMist uMistA uRes uHaze uDeep uScat uGlit uRefl uToSun uStreak uLamp uLampC'); this.wet.uniforms.map = U.mirror; this.wet.uniforms.uRip = w.waterMat.uniforms.uRip;
      this.frozen = S(wv, `uniform sampler2D map,ice; uniform float uT; uniform vec2 uRes; uniform vec3 uHaze,iDeep,iMilk,gSnow,gShade,uToSun,uGlow; varying vec3 w; ${N}
          vec3 mr(vec2 s){ return texture2D(map,clamp(s,.002,.998)).rgb; }
          void main(){ vec2 p=w.xz; vec3 v=normalize(cameraPosition-w); float dist=length(cameraPosition-w); vec2 o=-v.xz/1.31; o/=sqrt(max(1.-dot(o,o),.1)); const vec2 K1=vec2(1./6.4); vec2 t=p*K1+(vec2(vn(p*.9),vn(p*.9+5.))-.5)*.006;
            vec4 a=texture2D(ice,t), b=texture2D(ice,t+o*.035*K1), d=texture2D(ice,t+o*.085*K1), g=texture2D(ice,t*vec2(.43,.39)+vec2(.37,.11)+o*.02*K1);
            float big=fb2(p*vec2(.33,.55)+3.), mid=fb2(p*vec2(1.3,2.4)+9.), fine=vn(p*vec2(17.,26.));
            float crack=a.r*1.35+b.r*.60+d.r*.42+g.r*1.1, bub=a.g*.75+b.g*.55+d.g*.35, milk=smoothstep(.40,.78,big*.75+mid*.25)*.75+g.b*.30; vec3 body=mix(iDeep*(.55+.9*mid),iMilk,milk*.80); body+=gSnow*(crack*.60*(.55+.45*mid)+bub*.50*smoothstep(.36,.62,1.-big));
            // wind-blown snow: long thin drifts, more at the reeds, the posts and the far shore
            float x26=mod(w.x,26.), cl=.5+.5*sin(x26*1.3)*sin(x26*.47+1.), drift=fb2(p*vec2(.42,1.5)+vec2(0.,vn(p*vec2(.8,.3))*1.6)); float s=drift*.95+(mid-.5)*.42+(fine-.5)*.16; s+=cl*cl*.34*smoothstep(-3.4,-1.6,p.y)*smoothstep(-.7,-1.1,p.y)+smoothstep(-9.5,-13.,p.y)*.55; float under=smoothstep(1.05,.55,abs(p.y)); s-=under*.24;
            float px=abs(mod(w.x+1.2,2.4)-1.2), pr=length(vec2(px,(abs(p.y)-.725)*1.)); s+=.40*smoothstep(.42,.12,pr); float snow=smoothstep(.55,.70,s), dust=smoothstep(.40,.62,s)*.34;
            vec3 n=normalize(vec3((fine-.5)*.030+(mid-.5)*.05,1.,(vn(p*vec2(9.,15.))-.5)*.05)); vec2 q=gl_FragCoord.xy/uRes; q.y=1.-q.y; q+=vec2(n.x*.10,-abs(n.z)*.16); float bl=.010+.012*milk; vec3 r=mr(q)*.30+mr(q+vec2(.004,-bl))*.22+mr(q+vec2(-.004,-bl*2.2))*.18+mr(q+vec2(.002,bl))*.18+mr(q+vec2(-.002,-bl*4.))*.12;
            float f=.045+.955*pow(1.-max(v.y,0.),4.6); f=clamp(f*.95+.03,0.,.80)*(1.-.45*milk)*(1.-min(crack,1.)*.70); vec3 c=mix(body,r,f); vec3 h=reflect(-v,n); h.y=abs(h.y); c+=uGlow*pow(max(dot(h,uToSun),0.),190.)*.55;
            float lit=smoothstep(.25,.75,vn(p*vec2(1.7,4.6)+drift*3.)*.6+mid*.4); vec3 sn=mix(gShade,gSnow,lit*.8+.2*fine); c=mix(c,sn*.95,max(snow,dust)); c*=1.-under*.38; c*=1.-.20*smoothstep(.55,.95,p.y)*smoothstep(2.3,1.5,p.y); c*=1.-.5*smoothstep(.13,.07,pr);
            c=mix(c,uHaze*.8,smoothstep(14.,70.,-w.z)*.35); gl_FragColor=vec4(c,1.); }`, {}, 'uT uRes uHaze iDeep iMilk gSnow gShade uToSun ice'); this.frozen.uniforms.map = U.mirror; this.frozen.uniforms.uGlow = U.sGlow;
      await rest(); this.wood(put); await rest(); await this.shapes(S); await rest(); this.film();
    }

    /* Planks, beams, posts and poles: the same wood, with snow on top and with the light of the lamps on it. */
    wood(put) {
      const w = this.w, U = this.U, dress = (m, planks) => { const old = planks ? w.planks.material.onBeforeCompile : null; m.onBeforeCompile = (s) => {
        if (old) old(s); for (const n of ['uSnow', 'gSnow', 'uLamp', 'uLampC', 'uFill']) s.uniforms[n] = U[n];
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp,vWn; varying float vAc;').replace('#include <fog_vertex>', '#include <fog_vertex>\n{ vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvWp=(modelMatrix*q).xyz; vWn=normalize(mat3(modelMatrix)*normal); vAc=position.x/.08; }');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp,vWn; varying float vAc; uniform float uSnow; uniform vec3 gSnow,uLamp[3],uLampC,uFill; float snowK; ${K.NOISE}`)
          .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
            snowK=0.; if(uSnow>0.){ float g=dot(diffuseColor.rgb,vec3(.33)), n1=vn(${planks ? 'vWp.xz*vec2(4.,7.)+vWp.y*5.' : 'vec2(vWp.x*4.+vWn.x*.9,vWp.y*3.1+vWp.z*4.)'}), n2=vn(${planks ? 'vWp.xz*vec2(19.,27.)+vWp.y*21.' : 'vec2(vWp.x*17.+vWn.x*2.3,vWp.y*11.+vWp.z*9.)'}), n3=vn(${planks ? 'vWp.xz*vec2(85.,70.)+vWp.y*80.' : 'vec2(vWp.x*80.+vWn.x*9.,vWp.y*70.)'}); float up=smoothstep(.45,.85,vWn.y);
              ${planks ? 'float e=smoothstep(.12,.60,abs(vWp.z+.05*sin(vWp.x*1.3))); float s=e*.95+(n1-.5)*.75+(n2-.5)*.42+(n3-.5)*.30+smoothstep(.62,1.,abs(vAc))*.22+(.22-g)*.55; snowK=smoothstep(.30,.58,s)*up*.96; snowK=max(snowK,(1.-up)*smoothstep(.30,.62,n1*.5+n2*.25+smoothstep(-.045,-.004,vWp.y)*.55-.30)*.85);' : 'float s=(n1-.5)*.7+(n2-.5)*.5+(n3-.5)*.35; snowK=max(up*smoothstep(-.25,.1,s),(1.-up)*(smoothstep(.12,.40,s-vWn.x*.30-.12)*.70*step(abs(vWn.z),.97)+smoothstep(.22,.0,vWp.y+.46)*.7*smoothstep(-.2,.2,s)));'}
              diffuseColor.rgb=mix(diffuseColor.rgb*vec3(.60,.62,.68),vec3(.84,.87,.92),snowK*uSnow); roughnessFactor=mix(roughnessFactor,.95,snowK); }`)
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif(uSnow>0.) normal=normalize(mix(normal,nonPerturbedNormal,snowK*.8));')
          .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); if(UNROLLED_LOOP_INDEX==1) directLight.color=uFill;'))
          .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec3 wn=inverseTransformDirection(normal,viewMatrix), e=vec3(0.); for(int i=0;i<3;i++){ vec3 L=uLamp[i]-vWp; float d2=dot(L,L); e+=vec3(max(dot(wn,L)/sqrt(d2)*.8+.2,0.)/(d2+.30)); } reflectedLight.directDiffuse+=e*uLampC*diffuseColor.rgb; }');
      }; m.customProgramCacheKey = () => (planks ? 'mood-planks' : 'mood-wood'); return m; };
      const pm = w.planks.material, pl = dress(new T.MeshStandardMaterial({ map: pm.map, normalMap: pm.normalMap, roughnessMap: pm.roughnessMap, color: 0xffffff, roughness: 1, normalScale: new T.Vector2(1.2, 1.2) }), true); put(w.planks, pl);
      const dm = w.beams[0].material, dk = dress(new T.MeshStandardMaterial({ map: dm.map, normalMap: dm.normalMap, roughness: 0.95, color: dm.color.clone() }), false); this.darkWood = dk;
      for (const o of [...w.beams, ...w.posts]) put(o, dk); for (const l of w.lamps) l.traverse((o) => { if (o.isMesh && o.material === dm) put(o, dk); });
    }

    /* Snow that lies on things, icicles, stars and mist. All of it repeats every 12 m (posts every 2.4 m), so it can stand still while the camera runs. */
    async shapes(S) {
      const w = this.w, U = this.U, R = rng(64), P = 12, snow = (this.snowMat = new T.MeshStandardMaterial({ color: new T.Color(0.84, 0.87, 0.92), roughness: 0.95 }));
      snow.onBeforeCompile = (s) => { s.uniforms.uLamp = U.uLamp; s.uniforms.uLampC = U.uLampC; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <fog_vertex>', '#include <fog_vertex>\n{ vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvWp=(modelMatrix*q).xyz; }');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; ${K.NOISE}`).replace('#include <lights_physical_pars_fragment>', K.softLight('float ndl=dot(geometryNormal,directLight.direction); vec3 soft=smoothstep(-.35,1.,ndl)*directLight.color;'))
          .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec2 q=vWp.xz*90.+vWp.y*70.; float a=vn(q); normal=normalize(normal+vec3(vn(q+vec2(.7,0.))-a,0.,vn(q+vec2(0.,.7))-a)*.16); }')
          .replace('#include <opaque_fragment>', '{ float k=h21(floor(vWp.xz*420.)+floor(vWp.y*420.)); vec3 V=normalize(vViewPosition); k=fract(k*7.+dot(V,vec3(3.1,1.7,.4))*2.3+vWp.x*.9); outgoingLight+=vec3(1.,.96,.92)*smoothstep(.988,1.,k)*.55; }\n#include <opaque_fragment>'); };
      const bag = () => ({ p: [], i: [] }), geo = (b) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setIndex(b.i); g.computeVertexNormals(); return g; };
      const per = (g, m, n = 3) => { const o = new T.InstancedMesh(g, m, n), q = new T.Matrix4(); for (let i = 0; i < n; i++) o.setMatrixAt(i, q.makeTranslation((i - (n - 1) / 2) * P, 0, 0)); o.frustumCulled = false; return o; };
      const perlin = []; for (let i = 0; i < 6; i++) perlin.push([Math.floor(2 + R() * 6 * (i + 1)), R() * 6.28, R() * 6.28, 4 + R() * 9 * (i + 1)]); const wob = (x, z) => { let s = 0, a = 1; for (const [f, p, q, k] of perlin) { s += a * Math.sin((x / P) * 6.2832 * f + p + 1.3 * Math.sin(z * k + q)); a *= 0.72; } return s / 2.2; };
      // drifts along both sides of the walkway
      const b = bag(), nx = 300, nz = 12; for (const side of [1, -1]) { const at = b.p.length / 3; await rest(); for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
        const x = (i / nx) * P - P / 2, u = j / nz, z = lerp(0.30, 0.796, u), m = wob(x, side * 2 + z * 2), near = Math.abs((((x + 1.2 - (side < 0 ? 0.1 : 0)) % 2.4) + 2.4) % 2.4 - 1.2); const edge = smooth(0.40 - 0.10 * m, 0.72, z), lip = Math.sqrt(clamp((0.800 - z) / 0.055)); let y = (0.016 + 0.016 * m + 0.026 * smooth(0.30, 0.05, near)) * edge * lip - 0.007 + 0.0035 * wob(x * 5, z * 5 + side); if (j === nz) y = -0.013 - 0.010 * (0.5 + 0.5 * m);
        b.p.push(x, y, side * z); if (i && j) { const q = at + i * (nz + 1) + j; const t = [q - nz - 2, q - nz - 1, q - 1, q - 1, q - nz - 1, q]; b.i.push(...(side > 0 ? [t[0], t[2], t[1], t[3], t[5], t[4]] : t)); } } }
      await rest(); const drift = per(geo(b), snow); drift.receiveShadow = true; await rest();
      // round caps: rings from the top down. s = [radius, height] of the profile
      const cap = (g, x, y, z, s, n = 14, wobble = 0.12, sx = 1) => { const at = g.p.length / 3, ph = R() * 6; g.p.push(x, y + s[0][1], z); s.slice(1).forEach(([r, h]) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, k = 1 + wobble * Math.sin(a * 2 + ph) + wobble * 0.6 * Math.sin(a * 3 + ph * 2); g.p.push(x + Math.cos(a) * r * k * sx, y + h * (1 + 0.10 * Math.sin(a + ph)), z + Math.sin(a) * r * k); } });
        for (let i = 0; i < n; i++) { const q = (i + 1) % n; g.i.push(at, at + 1 + q, at + 1 + i); for (let r = 0; r < s.length - 2; r++) { const c = at + 1 + r * n; g.i.push(c + i, c + q, c + n + i, c + q, c + n + q, c + n + i); } } };
      const c = bag(), dome = (r, h) => [[0, h], [r * 0.45, h * 0.94], [r * 0.80, h * 0.70], [r, h * 0.32], [r * 1.03, 0.0], [r * 0.90, -h * 0.22]]; for (let i = 0; i < 5; i++) for (const z of [0.725, -0.725]) cap(c, i * 2.4 - 4.8 + (z < 0 ? 0.1 : 0), z > 0 ? 0.160 : 0.130, z, dome(0.071 + 0.010 * R(), 0.050 + 0.040 * R()));
      const caps = per(geo(c), snow); caps.receiveShadow = true;
      // icicles under the edge of the planks and the beam
      const ic = bag(), icicle = (g, x, y, z, L, r) => { const at = g.p.length / 3, n = 7, lv = [[1, 0], [0.72, 0.18], [0.46, 0.45], [0.24, 0.75], [0.10, 0.94]]; for (const [k, h] of lv) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, e = 1 + 0.10 * Math.sin(h * 26 + x * 90); g.p.push(x + Math.cos(a) * r * k * e + 0.03 * L * h * h, y - h * L, z + Math.sin(a) * r * k * e); } g.p.push(x + 0.03 * L, y - L, z); for (let l = 0; l < lv.length - 1; l++) for (let i = 0; i < n; i++) { const q = (i + 1) % n, A = at + l * n; g.i.push(A + i, A + q, A + n + i, A + q, A + n + q, A + n + i); } const E = at + (lv.length - 1) * n, tip = at + lv.length * n; for (let i = 0; i < n; i++) g.i.push(E + i, E + ((i + 1) % n), tip); };
      for (let i = 0; i < 210; i++) { const x = R() * P - P / 2, k = 0.5 + 0.5 * Math.sin(x * 2.618 + 1) * Math.sin(x * 1.571); if (R() > 0.25 + 0.75 * k) continue; const beam = R() > 0.55, L = (0.025 + 0.14 * R() ** 1.6) * (0.45 + 0.9 * k); icicle(ic, x, beam ? -0.163 : -0.036, beam ? 0.655 + 0.004 * R() : 0.772, L, 0.0045 + 0.034 * L); }
      const iceMat = (this.iceMat = S('varying vec3 n,v; varying float h; varying vec3 vL; ' + LAMPV + ' void main(){ vec4 q=vec4(position,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvec4 p=modelMatrix*q; n=normalize(mat3(modelMatrix)*normal); v=cameraPosition-p.xyz; vL=lampAt(p.xyz); h=p.y; gl_Position=projectionMatrix*viewMatrix*p; }', 'uniform vec3 sMid,sLow,iMilk; varying vec3 n,v,vL; void main(){ vec3 V=normalize(v), N=normalize(n); float f=1.-max(dot(V,N),0.); vec3 r=reflect(-V,N); vec3 e=mix(sMid*.55,mix(sLow,sMid,.35),smoothstep(-.4,.7,r.y+r.x*.35)); vec3 c=mix(iMilk*.9+sMid*.28,e*1.15,.25+.75*f*f); c+=vec3(1.,.95,.88)*pow(max(dot(r,normalize(vec3(.6,.4,.6))),0.),26.)*1.3+vL*(.5+f); gl_FragColor=vec4(c,.55+.45*f); }', { transparent: true, depthWrite: false }, 'sMid sLow iMilk uLamp uLampC'));
      const drops = per(geo(ic), iceMat); await rest();
      this.winter = [drift, caps, drops]; for (const o of this.winter) { o.visible = false; w.scene.add(o); } this.tiny.push(drops, caps);
      // snow and icicles on the lamps ride along with them
      const pole = bag(), hang = bag(), li = bag(); cap(pole, 0, 2.655, 0, dome(0.040, 0.045), 10); { const at = pole.p.length / 3, n = 26, m = 6; for (let i = 0; i <= n; i++) { const u = i / n, x = lerp(-0.035, 0.435, u), k = Math.sqrt(Math.sin(Math.PI * clamp(u, 0.02, 0.98))) * (0.8 + 0.25 * Math.sin(u * 21) + 0.12 * Math.sin(u * 47)); for (let j = 0; j <= m; j++) { const a = lerp(-0.25, Math.PI + 0.25, j / m); pole.p.push(x, 2.604 + Math.sin(a) * 0.032 * k + 0.004, Math.cos(a) * 0.019 * (0.5 + 0.5 * k)); if (i && j) { const q = at + i * (m + 1) + j; pole.i.push(q - m - 2, q - m - 1, q - 1, q - 1, q - m - 1, q); } } } }
      cap(hang, 0, -0.142, 0, dome(0.064, 0.040), 14); for (let i = 0; i < 9; i++) icicle(li, 0.03 + 0.40 * R(), 2.588, 0, 0.02 + 0.07 * R() * R(), 0.0035 + 0.002 * R()); const g1 = geo(pole), g2 = geo(hang), g3 = geo(li); g2.computeVertexNormals();
      for (const l of w.lamps) { const a = new T.Mesh(g1, snow), h = new T.Mesh(g2, snow), i = new T.Mesh(g3, iceMat); a.visible = h.visible = i.visible = false; l.add(a, i); l.userData.swing.add(h); this.winter.push(a, h, i); this.tiny.push(i); }
      // the lanterns get a paper look when they are off
      this.paper = S('varying vec3 n,v; varying float h; void main(){ vec4 p=modelMatrix*vec4(position,1.); n=normalize(mat3(modelMatrix)*normal); v=cameraPosition-p.xyz; h=position.y/.105; gl_Position=projectionMatrix*viewMatrix*p; }', 'uniform vec3 uGlow; varying vec3 n,v; varying float h; void main(){ vec3 N=normalize(n); float f=max(dot(normalize(v),N),0.), rib=.90+.10*smoothstep(.0,.5,abs(fract(h*5.)-.5)); float on=smoothstep(1.,2.2,uGlow.r); vec3 off=uGlow*(.52+.48*smoothstep(-.6,.9,N.y+N.x*.4))*rib; vec3 lit=uGlow*(.50+.62*pow(f,1.4))*mix(1.,rib,.6)*(1.05-.12*h); gl_FragColor=vec4(mix(off,lit,on),1.); }', {}, ''); this.paper.uniforms.uGlow = U.uGlow; for (const l of w.lamps) this.coat.push([l.userData.glow, l.userData.glow.material, this.paper]);
      // stars, and mist over the lake
      const Q = rng(8), A = [], B = []; for (let i = 0; i < 620; i++) { A.push((Q() - 0.5) * 5.2, Q() ** 0.8 * 1.35, 0); const m = Q() ** 5; B.push(m, Q() * 6.28, 1.2 + Q() * 3.5, Q()); } const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.Float32BufferAttribute(A, 3)); sg.setAttribute('b', new T.Float32BufferAttribute(B, 4));
      const st = (this.stars = new T.Points(sg, S('attribute vec4 b; uniform float uT,uAsp,uH,uX,uStars; uniform vec2 uSun,uRes,uStarCut; varying vec4 c; void main(){ vec2 p=vec2(mod(position.x-uX*.0008+2.6,5.2)-2.6,position.y); vec2 s=vec2(p.x/uAsp,p.y+uH); float d=length((s-uSun)*vec2(uAsp,1.)); float a=max(.16+1.5*b.x-uStarCut.y,0.)*uStars*smoothstep(uStarCut.x,uStarCut.x+.49,p.y)*smoothstep(.22,.75,d)*(.88+.12*sin(uT*b.z*2.+b.y)); c=vec4(mix(vec3(.70,.82,1.),vec3(1.,.86,.70),b.w*b.w),a); gl_Position=vec4(s,.9998,1.); gl_PointSize=(1.5+1.9*b.x)*max(uRes.y/800.,.8); }', 'varying vec4 c; void main(){ vec2 q=gl_PointCoord-.5; float r=dot(q,q); gl_FragColor=vec4(c.rgb*c.a*exp(-r*13.)*1.6,1.); }', { transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending }, 'uT uAsp uH uX uStars uSun uRes uStarCut'))); st.frustumCulled = false; st.renderOrder = -9.5; st.visible = false; w.scene.add(st); this.tiny.push(st);
      this.mist = [[-12.2, 2.3, 0.80, 3], [-6.2, 1.3, 0.42, 4]].map(([z, h, a, o], i) => { const m = S('varying vec2 u; varying float x; void main(){ u=uv; vec4 p=modelMatrix*vec4(position,1.); x=p.x; gl_Position=projectionMatrix*viewMatrix*p; }', `uniform vec3 uMist; uniform float uT,uMistA,uA; varying vec2 u; varying float x; ${K.NOISE} void main(){ float n=fb2(vec2(x*.33+uT*.06,u.y*2.2-uT*.015)), m=vn(vec2(x*1.1-uT*.05,u.y*4.)); float a=smoothstep(.0,.10,u.y)*pow(max(1.-u.y,0.),1.6)*smoothstep(.12,.75,n+.25*m); gl_FragColor=vec4(uMist*(1.05+.3*n),a*uA*uMistA); }`, { transparent: true, depthWrite: false }, 'uMist uT uMistA'); m.uniforms.uA = { value: a * 1.5 }; const q = new T.Mesh(new T.PlaneGeometry(40, h), m); q.position.set(0, WATER + h / 2 - 0.06, z + i * 0); q.renderOrder = o; q.frustumCulled = false; q.visible = false; w.scene.add(q); this.tiny.push(q); return q; });
    }

    /* The camera look for the moods. Same steps as in film.js, but every value can change. */
    film() {
      const f = (this.look = { eV: { value: 1 }, gB: { value: new V3() }, gR: { value: new T.Color() }, gS: { value: new T.Vector4() }, gL: { value: new T.Color() }, gG: { value: new T.Color() }, gT: { value: new T.Vector2() } }), o = K.makeFilm();
      const F = o.film.fragmentShader.replace('uniform float uT', 'uniform float eV; uniform vec3 gB,gR,gL,gG; uniform vec4 gS; uniform float uT').replace(/c\+=texture2D\(b1,u\)[^;]*;/, 'c+=texture2D(b1,u).rgb*gB.x+texture2D(b2,u).rgb*gB.y+texture2D(ry,u).rgb*gR*gB.z;').replace('smoothstep(1.4,4.,L)),dusk)', 'smoothstep(1.4,4.,L)),dusk*gS.w)').replace('c*=.88;', 'c*=eV*gG;').replace('c=mix(vec3(l),c,1.06)', 'c=mix(vec3(l),c,gS.x)').replace('c*c*(3.-2.*c),.22)', 'c*c*(3.-2.*c),gS.y)').replace('vec3(.012,.004,.020)', 'gL').replace('smoothstep(.42,1.05,v)*.55', 'smoothstep(.42,1.05,v)*gS.z').replace('*.0035', '*.0018');
      this.film2 = (own) => new T.ShaderMaterial({ vertexShader: own.vertexShader, fragmentShader: F, uniforms: Object.assign({}, own.uniforms, { eV: f.eV, gB: f.gB, gR: f.gR, gS: f.gS, gL: f.gL, gG: f.gG }), depthTest: false, depthWrite: false });
      this.bright2 = (own) => new T.ShaderMaterial({ vertexShader: own.vertexShader, fragmentShader: own.fragmentShader.replace('uniform vec2 px;', 'uniform vec2 px,gT;').replace('smoothstep(.75,1.7,l)', 'smoothstep(gT.x,gT.y,l)'), uniforms: Object.assign({}, own.uniforms, { gT: f.gT }), depthTest: false, depthWrite: false });
    }
    lens(app) { if (!this.own) { this.own = { film: app.film, bright: app.bright }; this.two = { film: this.film2(app.film), bright: this.bright2(app.bright) }; } }

    /* Light that comes from the sky all around, computed from the look (small, only soft light). */
    async light(name, L = LOOKS[name]) {
      const W = 256, H = 128, px = new Uint16Array(W * H * 4), hf = T.DataUtils.toHalfFloat, k = new V3(...L.key).normalize(), v = new V3();
      for (let j = 0; j < H; j++) { const la = ((j + 0.5) / H - 0.5) * Math.PI, y = Math.sin(la), cy = Math.cos(la); for (let i = 0; i < W; i++) { const lo = ((i + 0.5) / W - 0.5) * 2 * Math.PI; v.set(Math.cos(lo) * cy, y, Math.sin(lo) * cy); const d = Math.max(0, v.dot(k)), g = 0.55 * d ** 3 + 1.1 * d ** 24, c = L.env(Math.max(0, y), g), m = smooth(0.02, -0.10, y), q = (i + j * W) * 4; for (let n = 0; n < 3; n++) px[q + n] = hf(lerp(c[n], L.ground[n], m)); px[q + 3] = 15360; } if (j % 32 === 31) await rest(); }
      const e = new T.DataTexture(px, W, H, T.RGBAFormat, T.HalfFloatType); e.mapping = T.EquirectangularReflectionMapping; e.magFilter = e.minFilter = T.LinearFilter; e.needsUpdate = true; this.r.initTexture(e); await rest(); const old = this.r.getRenderTarget(); this.env[name] = this.w.pm.fromEquirectangular(e).texture; this.r.setRenderTarget(old); e.dispose();
    }

    /* Ice: long cracks that run through, branches, half-moon breaks and flat white bubbles, drawn once. red = cracks, green = bubbles, blue = cloudy ice. It repeats on all sides. */
    async drawIce() {
      const W = 1024, c = document.createElement('canvas'); c.width = c.height = W; const x = c.getContext('2d'), R = rng(505); x.fillStyle = '#000'; x.fillRect(0, 0, W, W); x.globalCompositeOperation = 'lighter'; x.lineCap = x.lineJoin = 'round';
      const all = (f) => { for (const a of [-W, 0, W]) for (const b of [-W, 0, W]) { x.setTransform(1, 0, 0, 1, a, b); f(); } x.setTransform(1, 0, 0, 1, 0, 0); }, line = (p) => { x.beginPath(); p.forEach((q, i) => (i ? x.lineTo(q[0], q[1]) : x.moveTo(q[0], q[1]))); x.stroke(); };
      const stroke = (p, k, w) => { all(() => { x.lineWidth = w * 9; x.strokeStyle = `rgba(0,0,255,${0.05 * k})`; line(p); x.lineWidth = w * 3.2; x.strokeStyle = `rgba(255,0,0,${0.10 * k})`; line(p); x.lineWidth = w; x.strokeStyle = `rgba(255,0,0,${0.75 * k})`; line(p); }); };
      const walk = (px, py, a, n, st, turn) => { const p = [[px, py]]; for (let i = 0; i < n; i++) { a += (R() - 0.5) * turn + (R() > 0.93 ? (R() - 0.5) * 1.1 : 0); const s = st * (0.4 + 1.2 * R()); px += Math.cos(a) * s; py += Math.sin(a) * s; p.push([px, py]); } return p; };
      for (const [dx, dy, k, w] of [[1, 0, 1, 1.9], [1, 1, 0.9, 1.6], [2, -1, 0.7, 1.3], [0, 1, 0.8, 1.5], [1, -1, 0.55, 1.1], [1, 0, 0.6, 1.1]]) { const n = 90, x0 = R() * W, y0 = R() * W, wv = Array.from({ length: 5 }, (_, i) => [i + 1, (R() - 0.5) * 90 / (i + 1), R() * 6]), p = []; let j = 0; for (let i = 0; i <= n; i++) { const t = i / n, s = wv.reduce((q, [f, a, h]) => q + a * (Math.sin(t * 6.2832 * f + h) - Math.sin(h)), 0); j = i % n ? j * 0.7 + (R() - 0.5) * 9 : 0; const L = Math.hypot(dx, dy); p.push([x0 + t * dx * W - (dy / L) * (s + j), y0 + t * dy * W + (dx / L) * (s + j)]); }
        stroke(p, k, w); for (let i = 4; i < n; i += 4 + Math.floor(R() * 9)) { const a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]) + (R() > 0.5 ? 1 : -1) * (0.4 + 0.7 * R()), b = walk(p[i][0], p[i][1], a, 6 + Math.floor(R() * 26), 7, 0.35); stroke(b, k * 0.55 * (0.4 + 0.6 * R()), w * 0.62); if (R() > 0.5) { const m = b[b.length >> 1]; stroke(walk(m[0], m[1], a + (R() - 0.5) * 1.6, 5 + Math.floor(R() * 12), 6, 0.4), k * 0.35, w * 0.5); } } await rest(); }
      for (let i = 0; i < 26; i++) { const px = R() * W, py = R() * W, r = 8 + 46 * R() * R(), a = R() * 6.28, s = 0.8 + 1.6 * R(); all(() => { x.lineWidth = 1; x.strokeStyle = `rgba(255,0,0,${0.18 + 0.3 * R()})`; x.beginPath(); x.ellipse(px, py, r, r * 0.7, a, 0, s); x.stroke(); x.lineWidth = 5; x.strokeStyle = 'rgba(255,0,0,.05)'; x.beginPath(); x.ellipse(px, py, r * 0.9, r * 0.6, a, 0.1, s * 0.9); x.stroke(); }); } await rest();
      for (let k = 0; k < 15; k++) { const gx = R() * W, gy = R() * W, sp = 24 + 80 * R(), n = 6 + Math.floor(R() * 16); for (let i = 0; i < n; i++) { const a = R() * 6.28, d = sp * Math.sqrt(R()) * R(), px = gx + Math.cos(a) * d * 1.3, py = gy + Math.sin(a) * d, r = 1.4 + 7 * R() ** 3; all(() => { x.fillStyle = `rgba(0,255,0,${0.35 + 0.35 * R()})`; x.beginPath(); x.ellipse(px, py, r, r * 0.86, a, 0, 6.29); x.fill(); x.lineWidth = 0.9; x.strokeStyle = 'rgba(0,255,0,.45)'; x.stroke(); }); } } await rest();
      for (let i = 0; i < 34; i++) { const px = R() * W, py = R() * W, r = 40 + 130 * R(); all(() => { const g = x.createRadialGradient(px, py, 0, px, py, r); g.addColorStop(0, `rgba(0,0,255,${0.08 + 0.10 * R()})`); g.addColorStop(1, 'rgba(0,0,255,0)'); x.fillStyle = g; x.fillRect(px - r, py - r, 2 * r, 2 * r); }); }
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.NoColorSpace; await rest(); this.r.initTexture(t); this.pic.ice = t;
    }

    /* The snowy trees come as grey pictures: left half = brightness, right half = shape. Here they become normal see-through pictures. */
    async unpack(name) {
      const r = this.r, src = await K.picture(DATA.moods.taglamig[name], { data: true }); src.generateMipmaps = false; src.minFilter = T.LinearFilter; await this.upload(src);
      const n = src.image.height, rt = new T.WebGLRenderTarget(n, n, { depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter, anisotropy: 4 }), m = (this.unpacker = this.unpacker || new T.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { map: { value: null } }, vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 u; void main(){ float a=texture2D(map,vec2(u.x*.5+.5,u.y)).r; gl_FragColor=vec4(vec3(texture2D(map,vec2(u.x*.5,u.y)).r),smoothstep(.04,.97,a)); }' }));
      m.uniforms.map.value = src; const s = (this.us = this.us || (() => { const q = new T.Scene(), o = new T.Mesh(new T.PlaneGeometry(2, 2), m); o.frustumCulled = false; q.add(o); return q; })()), old = r.getRenderTarget(); r.setRenderTarget(rt); r.render(s, (this.uc = this.uc || new T.Camera())); r.setRenderTarget(old); src.dispose(); this.pic[name] = rt.texture; await rest();
    }

    async upload(t) { try { await t.image.decode(); } catch (e) { /* it is drawn anyway */ } await rest(); this.r.initTexture(t); await rest(); }
    prepare(name) { return (this.ready[name] = this.ready[name] || this.make(name).then(() => { this.done[name] = true; }, (e) => { this.ready[name] = null; throw e; })); }
    async make(name) {
      if (!LOOKS[name] && name !== 'sunset') throw new Error('no such mood: ' + name); const app = K.app; await (this.kitP = this.kitP || this.kit()); await K.need('js/data/moods/' + name + '.js'); const D = (DATA.moods || {})[name] || {};
      if (name === 'taglamig') { for (const n in D) await this.unpack(n); await this.drawIce(); }
      else for (const n in D) { const t = (this.pic[n] = await K.picture(D[n], { data: n !== 'cum', aniso: 1 })); if (n === 'cum') t.wrapS = T.RepeatWrapping; await this.upload(t); }
      if (name === 'sunset') await K.sunset.make(this, SKYV, LUM + THIN); else await this.light(name);
      // let the graphics card prepare the new coats one by one, on copies nobody sees
      this.warm = this.warm || {}; const g = new T.Scene(), rt = (app && app.main) || null, seen = new Set(), list = this.coat.map(([o, , m]) => [o, m]); list.push([this.w.sky, this.sky[name] || this.sky.day], [this.w.water, name === 'taglamig' ? this.frozen : this.wet]); if (name === 'taglamig') for (const o of this.winter) list.push([o, o.material]); if (LOOKS[name].stars || name === 'sunset') list.push([this.stars, this.stars.material]); if (LOOKS[name].mistA || name === 'sunset') list.push([this.mist[0], this.mist[0].material]);
      if (app && app.film) { this.lens(app); for (const m of [this.two.film, this.two.bright]) list.push([app.quad, m]); }
      for (const [o, m] of list) { const key = m.customProgramCacheKey() + m.fragmentShader + !!o.isInstancedMesh; if (seen.has(key) || this.warm[key]) continue; seen.add(key); this.warm[key] = true; const q = o.isInstancedMesh ? new T.InstancedMesh(o.geometry, m, 1) : o.isPoints ? new T.Points(o.geometry, m) : new T.Mesh(o.geometry, m); q.receiveShadow = o.receiveShadow; g.clear(); g.add(q); const old = this.r.getRenderTarget(); this.r.setRenderTarget(m === (this.two || {}).film ? null : rt); const job = this.r.compileAsync(g, app ? app.cam : new T.PerspectiveCamera(), this.w.scene); this.r.setRenderTarget(old); await Promise.race([job, new Promise((ok) => setTimeout(ok, 6000))]); await rest(); const p = this.r.properties.get(m).currentProgram; if (p) { p.getUniforms(); p.getAttributes(); await rest(); } if (app && app.main && o !== app.quad) { this.alone(o, m, app); await rest(); await rest(); } }
      // and draw it once, very small, so that the first real picture has no hiccup
      if (app && app.main && app.scene) { const keep = this.name, seed = this.seed, look = this.L; this.wear(name, LOOKS[name], app); const r = this.r, t = (this.small = this.small || new T.WebGLRenderTarget(32, 32, { type: T.HalfFloatType, samples: app.main.samples })), old = r.getRenderTarget(), sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(t); r.render(this.w.scene, app.cam); r.setRenderTarget(old); r.shadowMap.autoUpdate = sh; this.wear(keep, keep === 'taglagas' ? look : look || LOOKS[keep], app, seed); await rest(); }
    }

    /* Draws one single thing with its new coat into a tiny picture. */
    alone(o, m, app) {
      const w = this.w, r = this.r, t = (this.small = this.small || new T.WebGLRenderTarget(32, 32, { type: T.HalfFloatType, samples: app.main.samples })), was = o.material, vis = o.visible, all = w.scene.children, seen = all.map((c) => c.visible); let top = o; while (top.parent && top.parent !== w.scene) top = top.parent;
      all.forEach((c) => { if (!c.isLight && c !== top) c.visible = false; }); const tv = top.visible; top.visible = o.visible = true; o.material = m; const old = r.getRenderTarget(), sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(t); r.render(w.scene, app.cam); r.setRenderTarget(old); r.shadowMap.autoUpdate = sh; o.material = was; top.visible = tv; o.visible = vis; all.forEach((c, i) => (c.visible = seen[i]));
    }

    /* Change now. Everything is already prepared, so this only swaps coats and copies numbers. */
    set(name, app, seed) { if (!this.done[name]) return false; const L = name === 'taglagas' ? (this.look ? this.fall(seed) : null) : name === 'sunset' ? K.sunset.start(this) : pick(name, seed); this.wear(name, L, app, seed); app.lens(); return true; }

    /* Autumn without a seed is exactly the first picture. With a seed only the mix of tree colours and the film change a little. */
    fall(seed) { if (seed == null) return null; const R = rng(seed * 7919 + 13), m = R(); return { mix: m, gain: [lerp(0.95, 1.05, m), 1, lerp(1.10, 0.92, m)], sat: lerp(0.98, 1.10, R()), R }; }

    wear(name, L, app, seed) {
      const w = this.w, m = w.mood, A = this.autumn, U = this.U, autumn = name === 'taglagas'; this.name = name; this.L = L; this.seed = seed; this.on = !autumn;
      if (this.coat) for (const [o, own, coat] of this.coat) o.material = autumn ? own : coat; if (this.own && app) { const plain = autumn && !L; app.film = plain ? this.own.film : this.two.film; app.bright = plain || autumn ? this.own.bright : this.two.bright; }
      if (!this.autumnSky) { this.autumnSky = w.sky.material; this.autumnWater = w.water.material; } w.sky.material = autumn ? this.autumnSky : this.sky[name] || this.sky.day; w.water.material = autumn ? this.autumnWater : name === 'taglamig' ? this.frozen : this.wet;
      for (const o of this.winter || []) o.visible = name === 'taglamig'; if (this.stars) this.stars.visible = !autumn && (LOOKS[name].stars > 0 || name === 'sunset'); for (const q of this.mist || []) q.visible = !autumn && (LOOKS[name].mistA > 0 || name === 'sunset');
      w.mount.visible = name !== 'sunset'; w.scene.environment = this.env[name]; const f = this.look; w.leafMesh.instanceColor.array.set(A.leaf);
      if (autumn) {
        w.sun.color.copy(A.sun); w.sun.intensity = A.sunI; w.fill.color.copy(A.fill); w.fill.intensity = A.fillI; w.scene.environmentIntensity = A.envI; w.sun.shadow.intensity = 1; w.sun.shadow.normalBias = 0.014; K.SUN.copy(A.key); K.HAZE.copy(A.haze); Object.assign(m, { name, sunAt: [0.46, 0.27, 0.34, 0.17], ice: false, snow: 0, night: 0, warm: 1, leaves: 110 }); m.light.copy(A.sun); this.lampFill = 0; this.sink = 0.62;
        const kinds = Object.keys(w.pic).filter((k) => /_(gold|orange|red)$/.test(k)); for (const t of this.treeCoat || []) t.t.material.uniforms.map.value = t.own;
        if (L) { const like = L.mix < 0.33 ? /gold$/ : L.mix > 0.67 ? /(red|orange)$/ : /./, R = L.R; for (const t of this.treeCoat || []) { const own = kinds.find((k) => w.pic[k] === t.own), same = kinds.filter((k) => k.slice(0, 2) === own.slice(0, 2) && like.test(k)); if (same.length && R() < 0.75) t.t.material.uniforms.map.value = w.pic[same[Math.floor(R() * same.length)]]; } f.eV.value = 0.88; f.gB.value.set(0.16, 0.24, 0.42); f.gR.value.setRGB(1, 0.70, 0.42); f.gS.value.set(L.sat, 0.22, 0.55, 1); f.gL.value.setRGB(0.012, 0.004, 0.020); f.gG.value.setRGB(...L.gain); }
      } else {
        const R = rng(((seed || 0) + 1) * 131); this.numbers(L);
        U.uShift.value = L.shift == null ? { taglamig: 0.42, taginit: 0.12, buwan: 0.68, eklipse: 0.90 }[name] || 0.42 : L.shift * 2; for (const n of ['cum', 'moon', 'corona', 'ice']) if (this.pic[n]) U[n].value = this.pic[n];
        K.SUN.set(...L.key).normalize(); Object.assign(m, { name, sunAt: L.sunAt, ice: name === 'taglamig', warm: L.warm, leaves: L.leaves }); this.sink = L.sink;
        const winter = name === 'taglamig', bare = ['01_snow1', '02_snow1', '02_snow2']; for (const t of this.treeCoat) { const u = t.m.uniforms; u.uV.value = clamp(t.r + (R() - 0.5) * 0.6); if (winter) { const first = t.own === w.pic['01_gold'] || t.own === w.pic['01_orange']; u.map.value = this.pic[first ? bare[0] : bare[1 + Math.floor(R() * 2)]]; } else u.map.value = t.own; }
        const tint = { taglamig: [0.45, 0.42, 0.42], taginit: [0.42, 0.95, 0.30], buwan: [0.62, 0.72, 0.85], eklipse: [0.62, 0.55, 0.60], sunset: [0.9, 0.8, 0.8] }[name], c = w.leafMesh.instanceColor.array; for (let i = 0; i < c.length; i += 3) { const g = c[i] * 0.45 + c[i + 1] * 0.55, k = name === 'taginit' || winter ? 0.8 : 0.45; for (let n = 0; n < 3; n++) c[i + n] = lerp(c[i + n], g, k) * tint[n]; }
      }
      w.leafMesh.count = m.leaves; w.leafMesh.instanceColor.needsUpdate = true;
    }

    /* Copies all numbers of a look into the shaders, the lights and the film. Nothing is built here, so it may run every frame. */
    numbers(L) {
      const U = this.U, w = this.w, f = this.look, m = w.mood; for (const p of COL) { const v = L[p[1]]; if (v) U[p[0]].value.setRGB(v[0], v[1], v[2]); } if (!L.own) U.uOwn.value.setRGB(0, 0, 0); for (const p of NUM) { const v = L[p[1]]; if (v != null) U[p[0]].value = v; }
      U.uFill.value.multiplyScalar(L.fillI); U.uRimD.value.set(L.rimD[0], L.rimD[1]); U.uStreak.value = L.streak || 0; const c = L.starCut; U.uStarCut.value.set(c ? c[0] : 0.06, c ? c[1] : 0);
      w.sun.color.setRGB(L.sun[0], L.sun[1], L.sun[2]); w.sun.intensity = L.sunI; w.sun.shadow.intensity = L.shadow == null ? 1 : L.shadow; w.sun.shadow.normalBias = L.shadowOff || 0.014; w.fill.color.setRGB(L.fill[0], L.fill[1], L.fill[2]); w.fill.intensity = L.fillI; w.scene.environmentIntensity = L.envI; K.HAZE.setRGB(L.haze[0], L.haze[1], L.haze[2]);
      m.light.copy(w.sun.color); m.night = L.night; m.snow = L.snow; this.lampFill = L.lampFill;
      f.eV.value = L.expo; f.gB.value.set(L.bloom[0], L.bloom[1], L.bloom[2]); f.gR.value.setRGB(L.rays[0], L.rays[1], L.rays[2]); f.gS.value.set(L.sat, L.con, L.vig, L.dusk); f.gL.value.setRGB(L.lift[0], L.lift[1], L.lift[2]); f.gG.value.setRGB(L.gain[0], L.gain[1], L.gain[2]); f.gT.value.set(L.bright[0], L.bright[1]);
    }

    /* Every frame, after the world has moved. */
    tick(cam) {
      if (!this.on) return; const w = this.w, U = this.U, X = cam.position.x, app = K.app, F = w.focus; const near = Math.round(X / 12) * 12; if (w.mood.ice) for (let i = 0; i < 3; i++) this.winter[i].position.x = near; for (const q of this.mist) q.position.x = X;
      if (app && app.scene && this.sink !== 0.62) U.uSun.value.y += app.scene.dusk * (0.62 - this.sink); // the moon does not set at the end of the story
      if (w.mood.name === 'sunset') K.sunset.tick(this, cam, app);
      const P = cam.projectionMatrix.elements, s = U.uSun.value; U.uToSun.value.set(s.x / P[0], (s.y - U.uH.value) / P[5], -1).normalize();
      let best = 9, bx = 0; w.lamps.forEach((l, i) => { const x = l.position.x + 0.38; U.uLamp.value[i].set(x, 2.32, l.position.z); if (Math.abs(x - F.x) < Math.abs(best)) { best = x - F.x; bx = x; } });
      const k = smooth(3.2, 0.4, Math.abs(best)) * this.lampFill; if (this.lampFill) { const L = this.L, g = U.uLampC.value; w.fill.color.setRGB(lerp(L.fill[0], 1, k), lerp(L.fill[1], 0.64, k), lerp(L.fill[2], 0.35, k)); w.fill.intensity = L.fillI * (1 + 1.1 * k); w.fill.position.x = lerp(F.x + 2.5, bx, k); w.fill.position.y = lerp(2.2, 3.4, k); w.fill.position.z = lerp(6, 2.2, k); }
      if (app && app.scene) { const L = this.L, q = w.mood.name === 'sunset' ? 0 : app.scene.dusk; U.uGlow.value.setRGB(lerp(L.lamp[0], Math.max(L.lamp[0], 3.4), q), lerp(L.lamp[1], Math.max(L.lamp[1], 1.65), q), lerp(L.lamp[2], Math.max(L.lamp[2], 0.58), q)); U.uLampC.value.setRGB(lerp(L.lampE[0], Math.max(L.lampE[0], 2.6), q), lerp(L.lampE[1], Math.max(L.lampE[1], 1.2), q), lerp(L.lampE[2], Math.max(L.lampE[2], 0.42), q)); } // evening at the end of the story: the lamps go on
      const t = w.t % 13, d = smooth(5, 5.5, t) * smooth(8.2, 6.4, t); U.uDia.value = w.mood.name === 'eklipse' ? d : 0;
    }
  };
})((window.Kwento = window.Kwento || {}));
