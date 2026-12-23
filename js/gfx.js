'use strict';
// Картинка: рельеф, вода, свет, тени, частицы, постобработка. На ход боя не влияет.
const Gfx = (() => {
  const T = THREE, R = Math.random, V3 = (x, y, z) => new T.Vector3(x, y, z);
  const NOISE = `float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
    float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
    float fb(vec2 p){return vn(p)*.55+vn(p*2.1+7.)*.28+vn(p*4.3+3.)*.17;}`;
  const U = { uT: { value: 0 }, uN: { value: 0 }, uSun: { value: V3(0, 1, 0) }, uSunC: { value: new T.Color() }, uSky: { value: new T.Color() }, uAmb: { value: new T.Color() }, uOwn: { value: null }, uVis: { value: null }, uBurn: { value: null }, uH: { value: null }, uFog: { value: 1 } };
  const cam = { x: W / 2, y: H / 2, d: 120, shake: 0 }, opt = { px: 2, high: true };
  let rend, scene, camera, sun, hemi, rt, rtA, rtB, rtC, rtD, quad, qCam, qScene, mats = {}, inst = {}, world = null, VH = null, terrainMesh, water, trees = [], blocks, houses, parts = { smoke: [], fire: [] }, layers = {}, rings = [], lights = [], projs = [], recs = new Map(), jit, ownTex, visTex, burn, burnTex, burnDirty = 0, ownT = 0, citySig = '', frameN = 0, plane, wood;

  function hAt(x, y) { if (!VH) return 0; x = clamp(x, 0, W - 1.01); y = clamp(y, 0, H - 1.01); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * W + i; return (VH[o] * (1 - u) + VH[o + 1] * u) * (1 - v) + (VH[o + W] * (1 - u) + VH[o + W + 1] * u) * v; }
  const gnd = (x, y) => Math.max(0, hAt(x, y));

  function init(canvas) {
    rend = new T.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); rend.shadowMap.enabled = true; rend.shadowMap.type = T.PCFSoftShadowMap; rend.info.autoReset = false;
    scene = new T.Scene(); camera = new T.PerspectiveCamera(34, 1, 2, 900); sun = new T.DirectionalLight('#fff', 3); sun.castShadow = true; sun.shadow.bias = -.0006; sun.shadow.normalBias = .25; scene.add(sun, sun.target); hemi = new T.HemisphereLight('#fff', '#543', 1); scene.add(hemi);
    for (let i = 0; i < 3; i++) { const l = new T.PointLight('#ff9040', 0, 60, 1.6); l.userData = { t: 1, l: 1, i: 0 }; lights.push(l); scene.add(l); }
    const M0 = window.MODELS_GEO = {}; for (const k in MODELS) M0[k] = buildModel(MODELS[k]);
    mats.unit = unitMat(false); mats.block = unitMat(true);
    for (const k in MODELS) { if (['fir', 'oak', 'house'].includes(k)) continue; const n = ['man', 'inf'].includes(k) ? 400 : 160, m = new T.InstancedMesh(M0[k], mats.unit, n); m.setColorAt(0, new T.Color()); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.instanceColor.setUsage(T.DynamicDrawUsage); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.count = 0; inst[k] = m; scene.add(m); }
    layers.smoke = layer(1600, false); layers.fire = layer(1800, true);
    const rg = new T.RingGeometry(.93, 1, 48); rg.rotateX(-PI / 2); for (let i = 0; i < 10; i++) { const m = new T.Mesh(rg, new T.MeshBasicMaterial({ color: '#ffcf90', transparent: true, blending: T.AdditiveBlending, depthWrite: false, depthTest: false, opacity: 0 })); m.visible = false; rings.push(m); scene.add(m); }
    qScene = new T.Scene(); qCam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; qScene.add(quad);
    const sh = (f, u) => new T.ShaderMaterial({ uniforms: u, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: 'varying vec2 v;' + f });
    mats.bright = sh('uniform sampler2D t;uniform vec2 s;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*s;c+=min(texture2D(t,v+o).rgb,vec3(4.));}c*=.25;float l=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*smoothstep(.85,1.9,l),1.);}', { t: { value: null }, s: { value: new T.Vector2() } });
    mats.blur = sh('uniform sampler2D t;uniform vec2 s;void main(){vec3 c=texture2D(t,v).rgb*.227;c+=(texture2D(t,v+s*1.385).rgb+texture2D(t,v-s*1.385).rgb)*.316;c+=(texture2D(t,v+s*3.23).rgb+texture2D(t,v-s*3.23).rgb)*.0703;gl_FragColor=vec4(c,1.);}', { t: { value: null }, s: { value: new T.Vector2() } });
    mats.comp = sh(`uniform sampler2D t,b1,b2;uniform float n,f;vec3 aces(vec3 x){return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);}
      void main(){vec3 c=texture2D(t,v).rgb+texture2D(b1,v).rgb*.55+texture2D(b2,v).rgb*.6;c+=vec3(1.,.55,.25)*f;c=aces(c*mix(.86,1.45,n));float l=dot(c,vec3(.3,.59,.11));c=mix(vec3(l),c,mix(1.06,.98,n));c=mix(c,c*c*(3.-2.*c),.32);
      vec2 q=v-.5;c*=1.-dot(q,q)*.55;c=pow(max(c,0.),vec3(1./2.2));gl_FragColor=vec4(c,1.);}`, { t: { value: null }, b1: { value: null }, b2: { value: null }, n: U.uN, f: { value: 0 } });
    // вода
    mats.water = new T.ShaderMaterial({ transparent: true, uniforms: U, vertexShader: 'varying vec3 w;void main(){w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
      fragmentShader: NOISE + `uniform float uT,uN;uniform vec3 uSun,uSunC,uSky,uAmb;uniform sampler2D uH;varying vec3 w;
      void main(){vec2 p=w.xz;float d=clamp(-(texture2D(uH,p/vec2(${W}.,${H}.)).r*8.-6.),0.,6.);
      vec2 a=p*.35+vec2(uT*.5,uT*.22),b=p*.9-vec2(uT*.4,-uT*.6);float e=.12;
      float h0=fb(a)*1.2+vn(b)*.5,hx=fb(a+vec2(e,0.))*1.2+vn(b+vec2(e*2.6,0.))*.5,hy=fb(a+vec2(0.,e))*1.2+vn(b+vec2(0.,e*2.6))*.5;
      vec3 n=normalize(vec3((h0-hx)*1.5,1.,(h0-hy)*1.5)),v=normalize(cameraPosition-w);
      float fr=.03+.97*pow(1.-max(dot(n,v),0.),5.);vec3 lit=uAmb+uSunC*max(uSun.y,0.)*.35;
      vec3 deep=vec3(.008,.075,.15),sh=vec3(.05,.36,.4);vec3 c=mix(sh,deep,smoothstep(.0,4.,d))*lit*1.25;
      c=mix(c,uSky,fr*.75);vec3 r=reflect(-uSun,n);c+=uSunC*pow(max(dot(r,v),0.),160.)*1.6;c+=uSunC*pow(max(dot(r,v),0.),18.)*.045;
      float fo=smoothstep(.42,.04,d+sin(uT*1.1+vn(p*.4)*7.)*.16)*smoothstep(.35,.62,vn(p*2.2+uT*.25)+.18);fo+=smoothstep(.73,.8,vn(p*vec2(1.3,2.6)+uT*.35)*fb(p*.12-uT*.05)*1.5)*.1*step(1.5,d);
      c=mix(c,vec3(.95)*lit,clamp(fo,0.,1.)*.8);gl_FragColor=vec4(c,mix(.6,.97,smoothstep(0.,1.8,d))+fo*.3);}` });
    const wg = new T.PlaneGeometry(1600, 1300); wg.rotateX(-PI / 2); water = new T.Mesh(wg, mats.water); water.position.set(W / 2, 0, H / 2); scene.add(water);
    plane = new T.Plane(V3(0, 1, 0), 0);
  }
  // материал техники и зданий: цвет страны, свечение огней, окна
  function unitMat(win) {
    const m = new T.MeshStandardMaterial({ vertexColors: !win, roughness: .72, metalness: .08 });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uN: U.uN });
      s.vertexShader = (win ? 'varying vec3 vP,vNn;varying vec2 vSd;\n' : 'attribute vec2 aF;varying float vG;\n') + s.vertexShader;
      if (win) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vP=position*sc;vNn=normal;vSd=instanceMatrix[3].xz;');
      else s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor=aF.x>.5?instanceColor:color;vG=aF.y;');
      s.fragmentShader = 'uniform float uN;' + (win ? 'varying vec3 vP,vNn;varying vec2 vSd;' + NOISE + '\n' : 'varying float vG;\n') + s.fragmentShader;
      s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', win ?
        `float lum=dot(diffuseColor.rgb,vec3(.33));if(abs(vNn.y)<.5&&lum>.045){vec2 q=vec2(abs(vNn.x)>.5?vP.z:vP.x,vP.y)/vec2(.46,.55);vec2 i=floor(q),f=fract(q);float w=step(.2,f.x)*step(f.x,.8)*step(.28,f.y)*step(f.y,.82);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.02,.035,.05),w*.75);
         float on=step(.5,h21(i+floor(vSd*3.)+vNn.xz*9.));totalEmissiveRadiance+=w*on*uN*mix(vec3(1.35,.68,.2),vec3(.6,.75,.95),step(.85,h21(i*1.7+vSd)))*(.45+.6*h21(i+vSd));}else if(vNn.y>.5){vec2 q=vP.xz;float ed=step(.68,max(abs(q.x),abs(q.y)));diffuseColor.rgb*=mix(.62+.2*vn(q*3.+vSd),1.05,ed);vec2 k=floor(q/.42+vSd);if(ed<.5&&h21(k)>.8)diffuseColor.rgb=vec3(.42,.43,.44);}` :
        'totalEmissiveRadiance+=vColor*vG*(.12+uN*2.2);');
    }; return m;
  }
  function layer(n, add) {
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    const a = {}; for (const [k, s] of [['aP', 3], ['aC', 4], ['aS', 3], ['aD', 3]]) { a[k] = new T.InstancedBufferAttribute(new Float32Array(n * s), s); a[k].setUsage(T.DynamicDrawUsage); g.setAttribute(k, a[k]); }
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), im = x.createImageData(64, 64);
    for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) { const u = (i - 31.5) / 32, v = (j - 31.5) / 32, r = Math.sqrt(u * u + v * v), q = add ? Math.pow(Math.max(0, 1 - r), 1.7) : clamp((1 - r) * 1.7 - (1 - fbm(i / 13, j / 13, 5)) * .75, 0, 1); im.data.set([255, 255, 255, q * 255], (j * 64 + i) * 4); } x.putImageData(im, 0, 0);
    const m = new T.ShaderMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false, blending: add ? T.AdditiveBlending : T.NormalBlending, uniforms: { m: { value: new T.CanvasTexture(c) }, uAmb: U.uAmb, uSunC: U.uSunC },
      vertexShader: `attribute vec3 aP,aS,aD;attribute vec4 aC;varying vec4 c;varying vec2 q;void main(){c=aC;q=position.xy*.5+.5;vec4 p=viewMatrix*vec4(aP,1.);vec2 k=position.xy;
        if(aS.z<-.5){p=viewMatrix*vec4(aP+vec3(k.x*aS.x,0.,k.y*aS.x),1.);}else if(aS.z>.001){vec2 d=(viewMatrix*vec4(aD,0.)).xy;d=normalize(d+vec2(1e-4,0.));p.xy+=d*k.x*aS.z+vec2(-d.y,d.x)*k.y*aS.x;}else{float s=sin(aS.y),o=cos(aS.y);p.xy+=vec2(k.x*o-k.y*s,k.x*s+k.y*o)*aS.x;}gl_Position=projectionMatrix*p;}`,
      fragmentShader: `uniform sampler2D m;uniform vec3 uAmb,uSunC;varying vec4 c;varying vec2 q;void main(){float a=texture2D(m,q).a*c.a;if(a<.004)discard;gl_FragColor=vec4(${add ? 'c.rgb*a,a' : 'c.rgb*(uAmb*1.1+uSunC*.3*(.6+.5*q.y)),a'});}` });
    const o = new T.Mesh(g, m); o.frustumCulled = false; o.renderOrder = add ? 3 : 2; scene.add(o); return { g, a, n };
  }

  // ---- мир ----
  function newWorld() {
    if (world !== M.key) { world = M.key; buildTerrain(); }
    else { burn.clearRect(0, 0, 800, 480); burnTex.needsUpdate = true; }
    parts = { smoke: [], fire: [] }; projs = []; recs.clear(); citySig = ''; ownT = 0; plantTrees(); paintGround(); visTex.image.data.fill(0);
  }
  function buildTerrain() {
    const n = W * H; VH = new Float32Array(n); wood = new Float32Array(n); const s = M.seed;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const v = M.h[y * W + x], i = y * W + x; wood[i] = fbm(x / 34 + 50, y / 34, s + 9);
      if (v < SEA) VH[i] = Math.max(-6, -(SEA - v) * 30 - .12); else { const q = (v - SEA) / (ROCK - SEA); VH[i] = .22 + q * .8 + q * q * 2.4 + (noise(x / 7, y / 7, s + 3) - .5) * .9 * clamp(q * 5, 0, 1); if (v > ROCK) { const r = 1 - Math.abs(noise(x / 9, y / 9, s + 21) * 2 - 1); VH[i] += Math.pow((v - ROCK) * 12, 1.15) * (4 + r * 5); } }
    }
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = new Uint32Array((W - 1) * (H - 1) * 6);
    for (let y = 0, k = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x; pos.set([x, VH[i], y], i * 3); uv.set([x / W, y / H], i * 2); const dx = VH[y * W + Math.max(0, x - 1)] - VH[y * W + Math.min(W - 1, x + 1)], dz = VH[Math.max(0, y - 1) * W + x] - VH[Math.min(H - 1, y + 1) * W + x], l = Math.sqrt(dx * dx + dz * dz + 4); nor.set([dx / l, 2 / l, dz / l], i * 3);
      if (x < W - 1 && y < H - 1) { idx.set([i, i + W, i + 1, i + 1, i + W, i + W + 1], k); k += 6; }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setAttribute('normal', new T.BufferAttribute(nor, 3)); g.setAttribute('uv', new T.BufferAttribute(uv, 2)); g.setIndex(new T.BufferAttribute(idx, 1));
    const ht = new Uint8Array(n); for (let i = 0; i < n; i++) ht[i] = clamp((VH[i] + 6) / 8 * 255, 0, 255); const tx = new T.DataTexture(ht, W, H, T.RedFormat); tx.magFilter = tx.minFilter = T.LinearFilter; tx.unpackAlignment = 1; tx.needsUpdate = true; if (U.uH.value) U.uH.value.dispose(); U.uH.value = tx;
    const wetFill = () => { for (let y = 0; y < 480; y++) for (let x = 0; x < 800; x++) mats.wet[y * 800 + x] = M.cls[(y >> 1) * W + (x >> 1)] === 0 ? 1 : 0; };
    if (!ownTex) {
      const mkT = (w, h) => { const t = new T.DataTexture(new Uint8Array(w * h * 4), w, h); t.magFilter = t.minFilter = T.LinearFilter; t.needsUpdate = true; return t; };
      U.uOwn.value = ownTex = mkT(800, 480); U.uVis.value = visTex = mkT(GW, GH);
      const c = document.createElement('canvas'); c.width = 800; c.height = 480; burn = c.getContext('2d'); U.uBurn.value = burnTex = new T.CanvasTexture(c); burnTex.flipY = false;
      mats.wet = new Uint8Array(800 * 480); jit = new Uint16Array(800 * 480); for (let y = 0; y < 480; y++) for (let x = 0; x < 800; x++) jit[y * 800 + x] = cellAt(x / 2 + (noise(x / 8, y / 8, 5) - .5) * 8, y / 2 + (noise(x / 8, y / 8, 6) - .5) * 8);
      const gc = document.createElement('canvas'); gc.width = W * 4; gc.height = H * 4; mats.gc = gc; const t = new T.CanvasTexture(gc); t.flipY = false; t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
      const m = mats.ter = new T.MeshStandardMaterial({ map: t, roughness: .95 });
      m.onBeforeCompile = s => {
        Object.assign(s.uniforms, U); s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=position;');
        s.fragmentShader = 'varying vec3 vW;uniform float uT,uN,uFog;uniform sampler2D uOwn,uVis,uBurn;' + NOISE + '\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
          vec3 c=diffuseColor.rgb;float n1=vn(vW.xz*3.1),n2=fb(vW.xz*.7);c*=.72+.34*n1*.6+.42*n2;
          float sl=1.-normalize(vNormal*mat3(viewMatrix)).y;vec3 rock=mix(vec3(.17,.155,.14),vec3(.3,.28,.255),fb(vW.xz*1.4+vW.y));float hi=smoothstep(3.6,5.2,vW.y+n2);
          c=mix(c,rock,clamp(hi+smoothstep(.22,.42,sl)*step(.6,vW.y),0.,1.));c=mix(c,vec3(.85,.89,.95),smoothstep(9.5,11.5,vW.y+n2*3.-sl*7.));
          c=mix(c*.55,c,smoothstep(-.1,.4,vW.y));
          float bu=texture2D(uBurn,vMapUv).a;c=mix(c,vec3(.035,.028,.025),bu*(.65+.35*n1));
          vec4 ow=texture2D(uOwn,vMapUv);c=mix(c,ow.rgb*ow.rgb,ow.a*.8);
          float cl=smoothstep(.48,.72,fb(vW.xz*.018+vec2(uT*.012,uT*.005)));c*=1.-cl*.38*(1.-uN);
          float vi=mix(1.,texture2D(uVis,vMapUv).r,uFog);c=mix(vec3(dot(c,vec3(.3,.55,.15)))*.5,c,.45+.55*vi);diffuseColor.rgb=c;`)
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nvec4 oe=texture2D(uOwn,vMapUv);totalEmissiveRadiance+=oe.rgb*oe.rgb*step(.5,oe.a)*(.12+.35*uN);');
      };
      terrainMesh = new T.Mesh(g, m); terrainMesh.receiveShadow = true; terrainMesh.castShadow = true; scene.add(terrainMesh); wetFill();
    } else { terrainMesh.geometry.dispose(); terrainMesh.geometry = g; wetFill(); burn.clearRect(0, 0, 800, 480); burnTex.needsUpdate = true; }
  }
  // спутниковая раскраска: поля, лес, дороги, кварталы
  function paintGround() {
    const k = 4, w = W * k, h = H * k, g = mats.gc.getContext('2d'), im = g.createImageData(w, h), d = im.data, cs = S.ents.filter(e => e.t === 'city'), s = M.seed;
    const P = ['#cdb88a', '#5c7040', '#697a45', '#3f5535', '#a3935a', '#7d8f4c', '#b5a366', '#6c7743', '#85735a'].map(c => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; });
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, i2 = y * W + Math.min(W - 1, x + 1), j2 = Math.min(H - 1, y + 1) * W + x, v0 = M.h[i], w0 = wood[i]; let near = 1e9, ci = 0; if (v0 > SEA) for (const c of cs) { const q = len(c.x - x, c.y - y); if (q < near) { near = q; ci = c.id; } }
      const an = hash(ci, 3, s) * 3, ca = Math.cos(an), sa = Math.sin(an), farm = near < 26 + noise(x / 11, y / 11, s + 6) * 34;
      for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) {
        const u = a / k, q = b / k, v = v0 + (M.h[i2] - v0) * u + (M.h[j2] - v0) * q, m = w0 + (wood[i2] - w0) * u + (wood[j2] - w0) * q, X = x * k + a, Y = y * k + b, r = hash(X, Y, 7); let c, f = .93 + r * .14;
        if (v < SEA + .022) c = P[0]; else if (m > .56) c = P[3];
        else if (farm) { const px = (X * ca + Y * sa) / 38, py = (-X * sa + Y * ca) / 23 + Math.floor(px) * .5, fx = px - Math.floor(px), fy = py - Math.floor(py), id = hash(Math.floor(px), Math.floor(py), s); c = P[2 + (id * 7 | 0)]; if (c === P[3]) c = P[1]; if (fx < .035 || fy < .055) { c = P[1]; f *= .72; } else f *= .93 + .1 * ((((id > .5 ? X * ca + Y * sa : Y * ca - X * sa) | 0) % 3) === 0 ? 0 : 1); }
        else c = m > .5 ? P[1] : P[2];
        const o = (Y * w + X) * 4; d[o] = c[0] * f; d[o + 1] = c[1] * f; d[o + 2] = c[2] * f; d[o + 3] = 255;
      }
    }
    g.putImageData(im, 0, 0); g.lineCap = g.lineJoin = 'round';
    // дороги между ближайшими городами
    const done = new Set(); for (const c of cs) for (const e of cs.filter(q => q !== c).sort((a, b) => dist(a, c) - dist(b, c)).slice(0, 2)) { const id = Math.min(c.id, e.id) + '-' + Math.max(c.id, e.id); if (done.has(id)) continue; done.add(id); const p = findPath(c.x, c.y, e.x, e.y, 0); if (!p) continue; const l = [c, ...p.filter((_, i) => i % 2), e];
      for (const [lw, col] of [[5.5, '#5b5340'], [3.4, '#8d8576']]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(c.x * k, c.y * k); for (let i = 1; i < l.length - 1; i++) g.quadraticCurveTo(l[i].x * k, l[i].y * k, (l[i].x + l[i + 1].x) / 2 * k, (l[i].y + l[i + 1].y) / 2 * k); g.lineTo(e.x * k, e.y * k); g.stroke(); } }
    for (const c of cs) { const a = cityAng(c); g.save(); g.translate(c.x * k, c.y * k); const q = g.createRadialGradient(0, 0, 10, 0, 0, 58); q.addColorStop(0, '#77726aee'); q.addColorStop(.7, '#7d7768bb'); q.addColorStop(1, '#7d776800'); g.fillStyle = q; g.fillRect(-60, -60, 120, 120); g.rotate(a); g.strokeStyle = '#4b4a49'; for (let i = -2; i <= 2; i++) { g.lineWidth = i ? 3 : 5; const l = Math.sqrt(1 - i * i / 9) * 50; g.beginPath(); g.moveTo(i * STREET * k, -l); g.lineTo(i * STREET * k, l); g.moveTo(-l, i * STREET * k); g.lineTo(l, i * STREET * k); g.stroke(); } g.restore(); }
    mats.ter.map.needsUpdate = true;
  }
  const STREET = 5.4, cityAng = c => hash(c.x, c.y, 11) * 1.5;
  function plantTrees() {
    for (const t of trees) { scene.remove(t.m); t.m.dispose(); } trees = []; const step = opt.high ? 1.5 : 2.6, bin = {}, cs = S.ents.filter(e => !TYPES[e.t].unit);
    for (let y = 2; y < H - 2; y += step) for (let x = 2; x < W - 2; x += step) {
      const a = hash(x * 10 | 0, y * 10 | 0, 1), b = hash(x * 10 | 0, y * 10 | 0, 2), px = x + a * step, py = y + b * step, i = (py | 0) * W + (px | 0), v = M.h[i], w = wood[i]; if (v < SEA + .03 || v > ROCK + .07) continue; if (!(w > .565 || (w > .47 && a > .93) || b > .994)) continue;
      if (cs.some(c => len(c.x - px, c.y - py) < TYPES[c.t].r * .85 + 1)) continue;
      const fir = v > .74 || w > .66 ? 1 : a > .55 ? 1 : 0, key = fir + '_' + (px / 100 | 0) + '_' + (py / 80 | 0); (bin[key] = bin[key] || []).push([px, py, .6 + b * .55, a]);
    }
    const o = new T.Object3D(), c = new T.Color();
    for (const key in bin) { const l = bin[key], fir = key[0] === '1', m = new T.InstancedMesh(window.MODELS_GEO[fir ? 'fir' : 'oak'], mats.unit, l.length); l.forEach(([x, y, z, a], i) => { o.position.set(x, hAt(x, y), y); o.rotation.y = a * 9; o.scale.set(z, z * (.9 + a * .5), z); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, fir ? c.setHSL(.33 + a * .06, .3, .1 + a * .07) : c.setHSL(.2 + a * .1, .36, .13 + a * .1)); }); m.castShadow = opt.high; m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); trees.push({ m, l }); }
  }
  // площадка под здание: ровняем рельеф только на картинке
  let flat = false;
  function flatten(x, y, r) {
    const h = Math.max(.3, hAt(x, y)), p = terrainMesh.geometry.attributes.position.array, n = terrainMesh.geometry.attributes.normal.array, q = Math.ceil(r + 5);
    for (let j = Math.max(1, y - q | 0); j < Math.min(H - 1, y + q); j++) for (let i = Math.max(1, x - q | 0); i < Math.min(W - 1, x + q); i++) { const o = j * W + i, k = clamp((r + 4 - len(i - x, j - y)) / 4, 0, 1); if (!k || M.cls[o] === 0 && k < .9) continue; VH[o] += (h - VH[o]) * k * k * (3 - 2 * k); p[o * 3 + 1] = VH[o]; }
    for (let j = Math.max(1, y - q | 0); j < Math.min(H - 1, y + q); j++) for (let i = Math.max(1, x - q | 0); i < Math.min(W - 1, x + q); i++) { const o = j * W + i, a = VH[o - 1] - VH[o + 1], b = VH[o - W] - VH[o + W], l = Math.sqrt(a * a + b * b + 4); n[o * 3] = a / l; n[o * 3 + 1] = 2 / l; n[o * 3 + 2] = b / l; } flat = true;
  }
  function clearTrees(x, y, r, burnt) {
    const o = new T.Matrix4(), c = new T.Color(); for (const t of trees) { let hit = false, col = false; for (let i = 0; i < t.l.length; i++) { const q = t.l[i], d = len(q[0] - x, q[1] - y); if (d > r || q[4]) continue; if (burnt && d > r * .4) { t.m.setColorAt(i, c.set('#17130f')); col = true; } else { t.m.setMatrixAt(i, o.makeScale(0, 0, 0)); q[4] = 1; hit = true; } } if (hit) t.m.instanceMatrix.needsUpdate = true; if (col) t.m.instanceColor.needsUpdate = true; }
  }
  const layouts = {};
  function layout(e) {
    const key = M.key + e.x + ',' + e.y; if (layouts[key]) return layouts[key]; const l = [], a = cityAng(e), ca = Math.cos(a), sa = Math.sin(a);
    for (let j = -3; j < 3; j++) for (let i = -3; i < 3; i++) for (const [u, v] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const n = l.length + i * 31 + j * 17 + u * 3 + v, r = hash(n, e.x, 5), r2 = hash(n, e.y, 6), X = (i + .5) * STREET + u * 1.15, Y = (j + .5) * STREET + v * 1.15, d = len(X, Y); if (d > 14.5) continue; const x = e.x + X * ca - Y * sa, y = e.y + X * sa + Y * ca; if (clsAt(x, y) !== 1) continue;
      const need = d < 7 ? 1 : d < 10.5 ? 2 : d < 12.8 ? 3 : 4, tall = d < 8.5 && r > .18; l.push({ x, y, a, d, need, r, r2, tall, h: tall ? (1.6 + r2 * 3.6) * (1.55 - d / 11) : .9 + r2 * .5, w: 1.6 + r * .5, z: 1.6 + r2 * .5 });
    }
    return layouts[key] = l;
  }
  function cities() {
    const cs = S.ents.filter(e => e.t === 'city'), sig = cs.map(e => e.id + '.' + e.lvl + '.' + Math.ceil(e.hp / maxHp(e) * 14)).join(); if (sig === citySig) return; citySig = sig;
    if (!blocks) { blocks = new T.InstancedMesh((() => { const g = new T.BoxGeometry(1, 1, 1); g.translate(0, .5, 0); return g; })(), mats.block, 1400); houses = new T.InstancedMesh(window.MODELS_GEO.house, mats.unit, 1400); for (const m of [blocks, houses]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.setColorAt(0, new T.Color()); scene.add(m); } }
    let nb = 0, nh = 0; const o = new T.Object3D(), c = new T.Color();
    for (const e of cs) { const hp = e.hp / maxHp(e); for (const b of layout(e)) { if (b.need > e.lvl + 1) continue; const ruin = b.r2 * .5 + b.r * .5 > hp * 1.15 + .12, m = b.tall ? blocks : houses, i = b.tall ? nb++ : nh++; if (i >= 1400) continue;
      o.position.set(b.x, hAt(b.x, b.y) - .15, b.y); o.rotation.set(ruin ? (b.r - .5) * .16 : 0, -b.a, ruin ? (b.r2 - .5) * .2 : 0); const hh = b.h * (1 + (e.lvl - 1) * .12) * (ruin ? .4 : 1); o.scale.set(b.w, b.tall ? hh : hh * 1.25, b.z); o.updateMatrix(); m.setMatrixAt(i, o.matrix);
      m.setColorAt(i, ruin ? c.set('#2a2624').multiplyScalar(.7) : b.tall ? c.set(['#b7ada0', '#9fa5aa', '#c2b59d', '#8f8a86', '#a98f7d'][b.r * 5 | 0]) : c.set(['#8f4a34', '#7a4334', '#6c6a68', '#9a5a3c'][b.r * 4 | 0])); } }
    blocks.count = Math.min(nb, 1400); houses.count = Math.min(nh, 1400); for (const m of [blocks, houses]) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }

  // ---- частицы ----
  const smoke = (x, y, z, s, l, o = {}) => { if (parts.smoke.length < 1590) parts.smoke.push(Object.assign({ x, y, z, s, l, t: 0, vx: .8, vy: 1.5, vz: .3, g: 1.6, a: .55, r: .2, gr: .19, b: .18, rot: R() * 6, vr: R() - .5 }, o)); };
  const fire = (x, y, z, s, l, r, g, b, o = {}) => { if (parts.fire.length < 1790) parts.fire.push(Object.assign({ x, y, z, s, l, t: 0, vx: 0, vy: 0, vz: 0, g: 0, a: 1, r, gr: g, b, rot: 0, vr: 0 }, o)); };
  const spark = (x, y, z, v, l, o = {}) => { const a = R() * 6.28, e = R() * 1.4; fire(x, y, z, .09, l, 3, 1.5, .5, Object.assign({ vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v, vz: Math.sin(a) * Math.cos(e) * v, fall: 14, st: .035 }, o)); };
  function light(x, y, z, i, l) { const p = lights.reduce((a, b) => a.userData.t / a.userData.l > b.userData.t / b.userData.l ? a : b); p.position.set(x, y, z); p.userData = { t: 0, l, i }; }
  function explode(x, z, r, alt = 0) {
    const y = gnd(x, z) + alt, n = opt.high ? 1 : .6;
    fire(x, y + 1, z, r * .8, .12, 2.2, 1.6, .9); fire(x, y + .6, z, r * 2.4, .45, .5, .22, .07, { st: -1 });
    for (let i = 0; i < 9 + r * 1.6 * n; i++) { const a = R() * 6.28, d = R() * r * .45, v = r * (.5 + R()); fire(x + Math.cos(a) * d, y + R() * r * .3, z + Math.sin(a) * d, r * (.18 + R() * .2), .35 + R() * .55, .95, .42, .1, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: r * (.4 + R() * .9), g: 1.2, drag: 2.5, cool: 1 }); }
    for (let i = 0; i < (10 + r * 2) * n; i++) spark(x, y + .5, z, r * (1.5 + R() * 3), .4 + R() * .8);
    for (let i = 0; i < (4 + r * 1.3) * n; i++) { const a = R() * 6.28, d = R() * r * .4, k = .1 + R() * .14; smoke(x + Math.cos(a) * d, y + R() * r * .4, z + Math.sin(a) * d, r * (.3 + R() * .3), 2.2 + R() * 3.4, { vy: 1 + R() * r * .32, vx: Math.cos(a) * r * .22 + 1, vz: Math.sin(a) * r * .22, r: k, gr: k * .92, b: k * .88, a: .9, drag: .5 }); }
    if (!alt && r > 5) { for (let i = 0; i < 12 * n; i++) { const a = i / 12 / n * 6.28; smoke(x, y + .4, z, r * .22, .9 + R() * .5, { vx: Math.cos(a) * r * 1.7, vz: Math.sin(a) * r * 1.7, vy: .3, drag: 2.4, r: .4, gr: .34, b: .26, a: .4 }); } const m = rings.find(q => !q.visible); if (m) { m.visible = true; m.position.set(x, y + .5, z); m.userData = { t: 0, r: r * 1.7 }; } scorch(x, z, r); clearTrees(x, z, r * .9, true); }
    if (r > 3) light(x, y + r * .7, z, r * 15, .25 + r * .035); const dc = len(x - cam.x, z - cam.y); if (r > 5 && !alt) cam.shake = Math.min(1.6, cam.shake + r * .07 * clamp(1 - dc / (cam.d * .9), 0, 1));
  }
  function scorch(x, y, r) { const q = burn.createRadialGradient(x * 2, y * 2, 0, x * 2, y * 2, r * 1.5); q.addColorStop(0, 'rgba(0,0,0,.85)'); q.addColorStop(.5, 'rgba(0,0,0,.5)'); q.addColorStop(1, 'rgba(0,0,0,0)'); burn.fillStyle = q; burn.fillRect(x * 2 - r * 2, y * 2 - r * 2, r * 4, r * 4); for (let i = 0; i < r * 2; i++) { const a = R() * 6.3, d = r * (1 + R() * 1.4); burn.fillStyle = 'rgba(0,0,0,.35)'; burn.fillRect(x * 2 + Math.cos(a) * d, y * 2 + Math.sin(a) * d, 1.5, 1.5); } burnDirty = 1; }

  // высота полёта
  const ALT = { recon: 13, drone: 7, decoy: 7.5, cruise: 5, bomber: 19, fighter: 16, bomb: 19 };
  function altOf(a, x, y) {
    const e = a.path[a.path.length - 1] || a, d0 = len(x - a.x0, y - a.y0), d1 = len(e.x - x, e.y - y), g = gnd(x, y);
    if (a.k === 'ball') { const q = clamp(d0 / (d0 + d1 || 1), 0, 1); return g + 1.5 + Math.sin(q * PI) * Math.min(75, (d0 + d1) * .34); }
    if (a.k === 'bomb') return g + 19 * clamp(d1 / 46, 0, 1); let h = ALT[a.k] * clamp(d0 / 15 + .1, 0, 1); const land = a.path.length === 1 && (AIR[a.k].dmg || a.home && a.k !== 'fighter' || a.k === 'fighter' && a.home); if (land) h *= clamp(d1 / (a.k === 'cruise' ? 9 : 15), .04, 1); if (a.k === 'drone' || a.k === 'decoy') h += Math.sin(U.uT.value * 2 + a.id) * .35; return g + h;
  }
  const tm = new T.Matrix4(), tc = new T.Color(), ax = V3(), ay = V3(), az = V3(), UP = V3(0, 1, 0), dum = new T.Object3D(), SC = NATIONS.map(n => new T.Color(n.c));
  let cnt = {};
  function put(k, x, y, z, a, s, sc = 1, tilt = 0, col) { const m = inst[k], i = cnt[k] = (cnt[k] || 0) + 1; if (i > m.instanceMatrix.count) { cnt[k]--; return; } dum.position.set(x, y, z); dum.rotation.set(tilt, -a, 0); dum.scale.setScalar(sc); dum.updateMatrix(); m.setMatrixAt(i - 1, dum.matrix); m.setColorAt(i - 1, col || SC[s]); }
  function putDir(k, p, f, s, sc, roll = 0) { const m = inst[k], i = cnt[k] = (cnt[k] || 0) + 1; if (i > m.instanceMatrix.count) { cnt[k]--; return; } ax.copy(f).normalize(); az.crossVectors(ax, UP).normalize(); ay.crossVectors(az, ax); if (roll) { const c = Math.cos(roll), q = Math.sin(roll); ay.multiplyScalar(c).addScaledVector(az, q); az.crossVectors(ax, ay); } tm.makeBasis(ax.multiplyScalar(sc), ay.multiplyScalar(sc), az.multiplyScalar(sc)).setPosition(p); m.setMatrixAt(i - 1, tm); m.setColorAt(i - 1, SC[s]); }
  const turn = (a, b, k) => { let d = b - a; d -= Math.floor(d / TAU + .5) * TAU; return a + d * Math.min(1, k); };

  function drawEnts(dt, al, tmId) {
    const t = U.uT.value, night = U.uN.value;
    for (const e of S.ents) {
      if (!(tmId < 0 || seenBy(e, tmId))) continue; const x = e.px === undefined ? e.x : e.px + (e.x - e.px) * al, y = e.py === undefined ? e.y : e.py + (e.y - e.py) * al, k = e.t, hp = e.hp / maxHp(e);
      let r = recs.get(e.id); if (!r) { recs.set(e.id, r = { a: TYPES[k].unit ? e.a : (hash(e.id, 1, 1) - .5) * .7, t: e.a, em: R() }); if (!TYPES[k].unit && k !== 'city') { clearTrees(x, y, TYPES[k].r * .8); flatten(x, y, TYPES[k].r); } } r.f = frameN;
      const g = hAt(x, y);
      if (k === 'city') { if (e.cap) put('tv', x, g, y, 0, e.s); if (night > .05) fire(x, g + 2, y, 19 + e.lvl * 2, .001, .55 * night * hp, .27 * night * hp, .075 * night * hp, { st: -1 }); }
      else if (TYPES[k].unit) {
        const vx = e.x - (e.px ?? e.x), vy = e.y - (e.py ?? e.y), mv = len(vx, vy) > .02; if (mv) r.a = turn(r.a, Math.atan2(vy, vx), dt * 5); else r.a = turn(r.a, e.a, dt * .8); r.t = turn(r.t, e.a, dt * 6);
        if (k === 'ship') { const b = Math.sin(t * 1.2 + e.id) * .05; put('ship', x, .05 + b, y, r.a, e.s, 1, b * .7); if (mv && R() < dt * 14) smoke(x - Math.cos(r.a) * 4, .15, y - Math.sin(r.a) * 4, .8, 1.8, { vy: 0, vx: 0, g: 1.4, a: .35, r: .8, gr: .85, b: .88 }); }
        else { const n = Math.max(1, Math.ceil(hp * 3)), off = [[1.9, 0], [-1.5, 2], [-1.5, -2]];
          for (let i = 0; i < n; i++) { const [o, q] = off[i], X = x + Math.cos(r.a) * o - Math.sin(r.a) * q, Y = y + Math.sin(r.a) * o + Math.cos(r.a) * q, G = hAt(X, Y), wet = G < -.05, h = wet ? .25 : G; if (wet) put('barge', X, 0, Y, r.a, e.s, .8); put(k, X, h, Y, r.a, e.s, .92); if (k !== 'inf') put(k + 'T', X, h, Y, r.t, e.s, .92); else if (!mv && !wet) for (const m of [-.5, .5]) put('man', X + Math.cos(r.t + m) * 2, hAt(X + Math.cos(r.t + m) * 2, Y + Math.sin(r.t + m) * 2), Y + Math.sin(r.t + m) * 2, r.t, e.s, 1.1); if (mv && !wet && R() < dt * 5) smoke(X, G + .2, Y, .5, 1.1, { r: .42, gr: .36, b: .26, a: .28, vy: .5 }); } }
      } else {
        put(k, x, g + .05, y, k === 'yard' ? yardAng(e, r) : r.a, e.s); if (k === 'radar') put('dish', x + Math.cos(r.a) * .5 + Math.sin(r.a) * .4, g, y + Math.sin(r.a) * .5 - Math.cos(r.a) * .4, t * 1.6 + e.id, e.s); if (k === 'sam' || k === 'gun') { r.t = turn(r.t, e.a, dt * 8); const b = k === 'sam' ? -.7 : .6; put(k + 'T', x - Math.cos(r.a) * b, g, y - Math.sin(r.a) * b, r.t, e.s); }
        r.em -= dt; if (r.em < 0 && (k === 'factory' || k === 'plant')) { r.em = .28 + R() * .2; const c = Math.cos(r.a), q = Math.sin(r.a), at = (ox, oz, h, s, cl, a) => smoke(x + ox * c - oz * q, g + h, y + ox * q + oz * c, s, 3.2 + R() * 2, { r: cl, gr: cl, b: cl, a, vy: 1.7, vx: 1.1 }); if (k === 'factory') { at(3.4, 2.7, 6.3, .5, .3, .42); if (R() < .5) at(4.8, 2.7, 5.1, .4, .34, .35); } else { at(-2.9, -1.4, 6, 1, .85, .34); at(1.6, -1.8, 6, 1, .85, .34); } }
        if (night > .1 && (k === 'factory' || k === 'plant' || k === 'airfield' || k === 'yard')) fire(x, g + 1.5, y, 9, .001, .22 * night, .13 * night, .045 * night, { st: -1 });
      }
      // повреждённое горит
      if (hp < .62 && !TYPES[k].unit) { r.fl = (r.fl || 0) - dt; if (r.fl < 0) { r.fl = .09 / (opt.high ? 1 : .6); const w = k === 'city' ? 9 : 3, n = 1 + Math.floor((1 - hp) * (k === 'city' ? 5 : 2.6)), i = Math.floor(R() * n), X = x + (hash(e.id, i, 3) - .5) * w * 1.7, Y = y + (hash(e.id, i, 4) - .5) * w * 1.7, G = hAt(X, Y) + 1; fire(X + R() - .5, G, Y + R() - .5, .9 + R() * .8, .5, 2.4, .85, .18, { vy: 3, cool: 1 }); if (R() < .55) smoke(X, G + 1.5, Y, 1, 3.5 + R() * 2.5, { r: .06, gr: .055, b: .055, vy: 2.6, vx: 1.6, a: .6 }); if (R() < .3) fire(X, G, Y, 7, .15, .5, .2, .05, { st: -1 }); } }
    }
    for (const a of S.air) {
      if (!(tmId < 0 || airSeen(a, tmId)) || a.dead) continue; const x = a.px + (a.x - a.px) * al, y = a.py + (a.y - a.py) * al, h = altOf(a, x, y); let r = recs.get('a' + a.id); if (!r) recs.set('a' + a.id, r = { p: V3(x, h, y), f0: V3(Math.cos(a.a), a.k === 'ball' ? 1.2 : .1, Math.sin(a.a)), roll: 0, la: a.a, em: 0 }); r.f = frameN;
      const p = V3(x, h, y), dv = p.clone().sub(r.p); if (dv.lengthSq() > 1e-5) { r.f0.lerp(dv.normalize(), Math.min(1, dt * 7)); r.f0.y = clamp(r.f0.y, -3, 3); } r.p.copy(p); let dA = a.a - r.la; dA -= Math.floor(dA / TAU + .5) * TAU; r.la = a.a; r.roll = turn(r.roll, clamp(dt ? dA / dt * .6 : 0, -1, 1), dt * 4);
      putDir(a.k, p, r.f0, a.s, a.k === 'drone' || a.k === 'decoy' ? 1.15 : 1.05, a.k === 'ball' ? 0 : r.roll); const f = r.f0.clone().normalize(), jet = a.k === 'cruise' || a.k === 'ball', tl = p.clone().addScaledVector(f, a.k === 'ball' ? -2.2 : a.k === 'bomber' ? -2.9 : a.k === 'fighter' ? -2.2 : -1.6);
      if (jet || a.k === 'bomber' || a.k === 'fighter') fire(tl.x, tl.y + .2, tl.z, a.k === 'ball' ? 1.5 : .75, .001, 4, 1.9, .7); else if (a.k === 'drone') fire(tl.x, tl.y + .1, tl.z, .3, .001, 1.4, .6, .2);
      r.em -= dt; if (r.em < 0 && jet) { r.em = a.k === 'ball' ? .025 : .05; smoke(tl.x, tl.y, tl.z, a.k === 'ball' ? .8 : .42, a.k === 'ball' ? 3 : 1.6, { vy: .1, r: .75, gr: .74, b: .74, a: .42, g: 1.1, vx: .3 }); if (jet) fire(x, gnd(x, y) + .5, y, 8, .12, .35, .16, .05, { st: -1 }); }
      if (r.em < 0 && (a.k === 'bomber' || a.k === 'fighter')) { r.em = .05; smoke(tl.x, tl.y, tl.z, .2, 1.3, { vy: 0, vx: 0, r: .9, gr: .92, b: .95, a: .26, g: .6 }); }
    }
    for (const m of S.shots) {
      const a = S.air.find(q => q.id === m.tid); if (!a) continue; const x = m.px + (m.x - m.px) * al, y = m.py + (m.y - m.py) * al, q = clamp(1 - len(a.x - x, a.y - y) / m.d0, 0, 1), h0 = m.hi ? ALT.fighter : 2, h = gnd(x, y) + h0 + (altOf(a, a.x, a.y) - gnd(a.x, a.y) - h0) * Math.sqrt(q); if (tmId >= 0 && team(m.s) !== tmId && !(S.avis[cellAt(x, y)] >> tmId & 1)) continue;
      let r = recs.get('m' + m.id); if (!r) recs.set('m' + m.id, r = { p: V3(x, h - .5, y), f0: V3(0, 1, 0) }); r.f = frameN; const p = V3(x, h, y), dv = p.clone().sub(r.p); if (dv.lengthSq() > 1e-4) r.f0.copy(dv); 
      const L = dv.length(), n = Math.min(8, Math.ceil(L / .7)); for (let i = 0; i < n; i++) smoke(r.p.x + dv.x * i / n, r.p.y + dv.y * i / n, r.p.z + dv.z * i / n, .3, 1.5 + R(), { vy: .1, r: .85, gr: .85, b: .85, a: .5, g: .9 }); r.p.copy(p); putDir('shot', p, r.f0, m.s, 1.2); fire(p.x, p.y, p.z, 1.3, .001, 4, 2.4, 1);
    }
    for (const q of projs) { q.t += dt; const u = Math.min(1, q.t / q.l), x = q.x + (q.x2 - q.x) * u, y = q.y + (q.y2 - q.y) * u, h = q.h + (gnd(q.x2, q.y2) + .6 - q.h) * u + Math.sin(u * PI) * q.arc; fire(x, h, y, .26, .001, 3, 1.8, .7, { st: .8, vx: (q.x2 - q.x) / q.l * .03, vy: Math.cos(u * PI) * q.arc * PI / q.l * .03, vz: (q.y2 - q.y) / q.l * .03 }); if (u >= 1) { explode(q.x2, q.y2, q.r); q.dead = 1; } }
    projs = projs.filter(q => !q.dead); if (frameN % 60 === 0) for (const [k, r] of recs) if (r.f < frameN - 60) recs.delete(k);
  }
  const yardAng = (e, r) => { if (r.ya === undefined) { const p = nearCls(e.x, e.y, 18, 0); r.ya = p ? Math.atan2(p.y - e.y, p.x - e.x) : 0; } return r.ya; };

  // событие боя → эффект; возвращает false, если игрок этого не видит
  function event(e, tmId) {
    const vis = tmId < 0 || inMap(e.x, e.y) && ((S.vis[cellAt(e.x, e.y)] | S.avis[cellAt(e.x, e.y)]) >> tmId & 1);
    switch (e.k) {
      case 'boom': if (vis || e.r > 13) explode(e.x, e.y, e.r); else { scorch(e.x, e.y, e.r); return false; } break;
      case 'down': case 'miss': case 'jam': { if (!vis) return false; const h = altOf(e.a, e.x, e.y) - gnd(e.x, e.y); if (e.k === 'down') { explode(e.x, e.y, 3.4, h); for (let i = 0; i < 4; i++) spark(e.x, h + gnd(e.x, e.y), e.y, 8, 1.4, { fall: 9, s: .16 }); } else if (e.k === 'miss') explode(e.x + 2, e.y, 1.6, h); else for (let i = 0; i < 14; i++) spark(e.x, h + gnd(e.x, e.y), e.y, 5, .4, { r: .6, gr: 1.5, b: 3 }); break; }
      case 'launch': case 'missile': if (!vis) return false; for (let i = 0; i < 9; i++) { const a = R() * 6.28; smoke(e.x, gnd(e.x, e.y) + (e.hi ? 16 : .8), e.y, .8, 1.5 + R(), { vx: Math.cos(a) * 3, vz: Math.sin(a) * 3, vy: .7, r: .62, gr: .6, b: .57, a: .5, drag: 2 }); } fire(e.x, gnd(e.x, e.y) + 1.5, e.y, 2.6, .2, 3, 1.8, .8); break;
      case 'flak': { if (!vis) return false; const g = gnd(e.x, e.y) + 1.6, h = altOf(e.a, e.a.x, e.a.y), dx = e.a.x - e.x, dy = h - g, dz = e.a.y - e.y, l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; for (let i = 0; i < 3; i++) { const v = 85, j = () => (R() - .5) * 7; fire(e.x + dx / l * i * 2, g + dy / l * i * 2, e.y + dz / l * i * 2, .1, l / v, 3.5, 2.1, .6, { vx: dx / l * v + j(), vy: dy / l * v + j(), vz: dz / l * v + j(), st: .014 }); } fire(e.x, g, e.y, .8, .06, 3, 2, .8); break; }
      case 'fire': { if (!vis) return false; const g = gnd(e.x, e.y) + 1; for (let i = 0; i < 2; i++) { const l = len(e.x2 - e.x, e.y2 - e.y) || 1, v = 60; fire(e.x, g, e.y, .08, l / v, 3, 1.7, .5, { vx: (e.x2 - e.x) / l * v + (R() - .5) * 8, vy: (R() - .4) * 3, vz: (e.y2 - e.y) / l * v + (R() - .5) * 8, st: .014 }); } fire(e.x, g, e.y, .6, .05, 3, 2, .8); break; }
      case 'cannon': case 'shell': { if (!vis) return false; const sh = e.k === 'shell', l = len(e.x2 - e.x, e.y2 - e.y); projs.push({ x: e.x, y: e.y, x2: e.x2, y2: e.y2, h: gnd(e.x, e.y) + 1.5, t: 0, l: l / (sh ? 55 : 80), arc: sh ? l * .22 : .4, r: sh ? 5 : 2.4 }); fire(e.x, gnd(e.x, e.y) + 1.6, e.y, 1.8, .09, 4, 2.4, .9); smoke(e.x, gnd(e.x, e.y) + 1.4, e.y, .8, 1.2, { r: .5, gr: .48, b: .45 }); break; }
      case 'capture': for (let i = 0; i < 40; i++) { const c = SC[e.s]; spark(e.x + (R() - .5) * 14, gnd(e.x, e.y) + 5, e.y + (R() - .5) * 14, 10, 1.6, { r: c.r * 4, gr: c.g * 4, b: c.b * 4, fall: 6 }); } break;
      case 'build': if (vis) for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; smoke(e.x + Math.cos(a) * 3, gnd(e.x, e.y) + .3, e.y + Math.sin(a) * 3, 1, 1.2, { vx: Math.cos(a) * 4, vz: Math.sin(a) * 4, drag: 2, r: .5, gr: .44, b: .33, a: .4 }); } break;
    }
    return !!vis;
  }
  function stepParts(dt) {
    for (const k of ['smoke', 'fire']) {
      const L = layers[k], l = parts[k], out = []; let i = 0;
      for (const p of l) {
        const q = p.t / p.l, s = p.s * (1 + p.g * q), f = k === 'smoke' ? Math.min(1, q * 6) * (1 - q) * p.a : p.l < .01 ? p.a : (1 - q) * (1 - q * .3) * p.a, c = p.cool ? Math.max(.12, 1 - q * .9) : 1;
        if (i < L.n) { L.a.aP.setXYZ(i, p.x, p.y, p.z); L.a.aC.setXYZW(i, p.r, p.gr * (p.cool ? c : 1), p.b * (p.cool ? c * c : 1), f); const sp = p.st > 0 ? Math.max(.25, Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz) * p.st) : p.st || 0; L.a.aS.setXYZ(i, s, p.rot, sp); L.a.aD.setXYZ(i, p.vx, p.vy, p.vz); i++; }
        p.t += Math.max(dt, 1e-4); if (p.t >= p.l) continue; out.push(p); const d = p.drag ? Math.max(0, 1 - p.drag * dt) : 1; p.vx *= d; p.vz *= d; if (p.drag) p.vy *= d; if (p.fall) p.vy -= p.fall * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.vr * dt;
      }
      parts[k] = out; L.g.instanceCount = i; for (const a in L.a) L.a[a].needsUpdate = true;
    }
    for (const m of rings) if (m.visible) { const u = m.userData; u.t += dt; const q = u.t / .45; if (q >= 1) m.visible = false; else { m.scale.setScalar(.5 + u.r * Math.sqrt(q)); m.material.opacity = (1 - q) * .16; } }
    for (const l of lights) { const u = l.userData; u.t += dt; l.intensity = u.t < u.l ? u.i * (1 - u.t / u.l) : 0; }
  }

  // ---- небо и камера ----
  const DAY = 300, mix = (a, b, t) => a.clone().lerp(b, t), col = c => new T.Color(c), SKY = { day: col('#8fc0e6'), dusk: col('#e79a62'), night: col('#0c1730') };
  function sky(t) {
    const p = ((t + 62) % DAY) / DAY, h = Math.sin((p * 1.06 - .03) * TAU * .98) + .28, day = clamp(h * 2.2, 0, 1), dusk = clamp(1 - Math.abs(h - .12) * 3.2, 0, 1), n = 1 - day, a = p * TAU * .9; U.uN.value = clamp(n * 1.15, 0, 1);
    const lx = Math.cos(a) * .9, el = h > 0 ? Math.min(.72, Math.max(.24, h * .62)) : .75; U.uSun.value.set(h > 0 ? lx : -.45, el, .55).normalize();
    const c = mix(mix(col('#93a9dd'), col('#ffeed2'), day), col('#ff9a4a'), dusk * .6), I = 1.35 + day * 2.5; sun.color.copy(c); sun.intensity = I; hemi.color.copy(mix(mix(col('#6f86bd'), col('#a9cdf2'), day), col('#e8a988'), dusk * .4)); hemi.groundColor.set('#5a4f3a'); hemi.intensity = 1.15 + day * .1;
    U.uSunC.value.copy(c).multiplyScalar(I / 3); U.uSky.value.copy(mix(mix(SKY.night, SKY.day, day), SKY.dusk, dusk * .55)); U.uAmb.value.copy(hemi.color).multiplyScalar(.22 + day * .42); scene.background = U.uSky.value;
  }
  function placeCam(dt) {
    cam.d = clamp(cam.d, 38, 330); const w = cam.d * .3; cam.x = clamp(cam.x, w * .5, W - w * .5); cam.y = clamp(cam.y, w * .3, H - w * .3); const q = clamp((cam.d - 38) / 180, 0, 1), p = .86 + q * .3, sh = cam.shake; cam.shake = Math.max(0, sh - dt * 2.6 * (.3 + sh));
    const jx = (R() - .5) * sh * .9, jy = (R() - .5) * sh * .9; camera.position.set(cam.x + jx, Math.sin(p) * cam.d + jy, cam.y + Math.cos(p) * cam.d); camera.lookAt(cam.x + jx * .5, 0, cam.y); camera.updateMatrixWorld();
    const ext = clamp(cam.d * .62, 30, 190); sun.target.position.set(cam.x, 0, cam.y - cam.d * .06); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 220); const sc = sun.shadow.camera; if (Math.abs(sc.right - ext) > .5) { sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 20; sc.far = 460; sc.updateProjectionMatrix(); }
  }
  function updateMaps(dt, tmId) {
    ownT -= dt; if (ownT <= 0) {
      ownT = .4; const d = ownTex.image.data, o = S.own, c = NATIONS.map(n => { const v = parseInt(n.c.slice(1), 16); return [v >> 16, v >> 8 & 255, v & 255]; });
      const wet = mats.wet; for (let y = 8; y < 472; y++) for (let x = 8; x < 792; x++) { const i = y * 800 + x, v = o[jit[i]], q = i * 4, k = c[v]; let al = 10; if (wet[i]) al = 0; else if (v !== o[jit[i + 1]] || v !== o[jit[i + 800]] || v !== o[jit[i - 1]] || v !== o[jit[i - 800]]) al = 235; else for (let g = 7; g > 1; g -= 2) if (v !== o[jit[i + g]] || v !== o[jit[i + g * 800]] || v !== o[jit[i - g]] || v !== o[jit[i - g * 800]]) al = 105 - g * 11; d[q] = k[0]; d[q + 1] = k[1]; d[q + 2] = k[2]; d[q + 3] = al; } ownTex.needsUpdate = true;
    }
    const v = visTex.image.data; U.uFog.value = tmId < 0 ? 0 : 1; if (tmId >= 0) { for (let i = 0; i < GW * GH; i++) { const t = S.vis[i] >> tmId & 1 ? 255 : 0, q = i * 4; v[q] += Math.sign(t - v[q]) * Math.min(Math.abs(t - v[q]), 14); } visTex.needsUpdate = true; }
    if (burnDirty && frameN % 6 === 0) { burnTex.needsUpdate = true; burnDirty = 0; }
  }
  function resize() {
    const w = innerWidth, h = innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2), s = opt.px === 1 ? Math.min(dpr, opt.high ? 1.6 : 1) : 1 / (opt.px === 2 ? 1.5 : 2.6) * Math.min(dpr, 1.35);
    rend.setPixelRatio(1); rend.setSize(Math.round(w * dpr), Math.round(h * dpr), false); const a = Math.max(2, Math.round(w * s)), b = Math.max(2, Math.round(h * s)); for (const r of [rt, rtA, rtB, rtC, rtD]) if (r) r.dispose();
    rt = new T.WebGLRenderTarget(a, b, { type: T.HalfFloatType, samples: opt.px === 1 && opt.high ? 4 : 0, magFilter: opt.px === 1 ? T.LinearFilter : T.NearestFilter }); const q = (d) => new T.WebGLRenderTarget(Math.max(1, a / d | 0), Math.max(1, b / d | 0), { type: T.HalfFloatType, depthBuffer: false }); rtA = q(3); rtB = q(3); rtC = q(9); rtD = q(9);
    camera.aspect = w / h; camera.fov = w < h ? 46 : 34; camera.updateProjectionMatrix(); const ss = opt.high ? 2048 : 1024; if (sun.shadow.mapSize.x !== ss) { sun.shadow.mapSize.set(ss, ss); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  }
  const pass = (m, to) => { quad.material = m; rend.setRenderTarget(to); rend.render(qScene, qCam); };
  function frame(dt, al, tmId) {
    frameN++; U.uT.value += dt; sky(S.t); placeCam(dt); updateMaps(dt, tmId); cities(); cnt = {}; drawEnts(dt, al, tmId); stepParts(dt);
    for (const k in inst) { const m = inst[k]; m.count = cnt[k] || 0; if (m.count) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
    if (flat) { flat = false; terrainMesh.geometry.attributes.position.needsUpdate = terrainMesh.geometry.attributes.normal.needsUpdate = true; }
    rend.shadowMap.autoUpdate = opt.high || frameN % 2 === 0; rend.info.reset(); rend.setRenderTarget(rt); rend.render(scene, camera);
    const b = mats.bright.uniforms, l = mats.blur.uniforms; b.t.value = rt.texture; b.s.value.set(1 / rt.width, 1 / rt.height); pass(mats.bright, rtA);
    for (const [x, y] of [[rtA, rtB], [rtC, rtD]]) { if (x === rtC) { b.t.value = rtA.texture; b.s.value.set(1 / rtA.width, 1 / rtA.height); l.t.value = rtA.texture; l.s.value.set(1 / rtA.width, 0); pass(mats.blur, rtC); } for (let i = 0; i < 2; i++) { l.t.value = x.texture; l.s.value.set((1 + i) / x.width, 0); pass(mats.blur, y); l.t.value = y.texture; l.s.value.set(0, (1 + i) / x.height); pass(mats.blur, x); } }
    const c = mats.comp.uniforms; c.t.value = rt.texture; c.b1.value = rtA.texture; c.b2.value = rtC.texture; pass(mats.comp, null);
  }
  const ray = new T.Raycaster(), nd = new T.Vector2(), hit = V3();
  function toWorld(px, py) { nd.set(px / innerWidth * 2 - 1, 1 - py / innerHeight * 2); ray.setFromCamera(nd, camera); let h = 0; for (let i = 0; i < 4; i++) { plane.constant = -h; if (!ray.ray.intersectPlane(plane, hit)) return { x: cam.x, y: cam.y }; h = gnd(hit.x, hit.z); } return { x: hit.x, y: hit.z }; }
  const pv = V3();
  function toScreen(x, y, up = 0, abs) { pv.set(x, abs === undefined ? gnd(x, y) + up : abs, y).project(camera); return { x: (pv.x + 1) / 2 * innerWidth, y: (1 - pv.y) / 2 * innerHeight, ok: pv.z < 1 }; }
  // портреты для кнопок и альбома
  function portraits(names, size = 160) {
    const c = document.createElement('canvas'); c.width = c.height = size; const r = new T.WebGLRenderer({ canvas: c, alpha: true, antialias: true, preserveDrawingBuffer: true }); r.outputColorSpace = T.SRGBColorSpace; const s = new T.Scene(), k = new T.DirectionalLight('#fff2dd', 3.4); k.position.set(3, 6, 5); s.add(k, new T.HemisphereLight('#bcd8ff', '#6a5a48', 1.7)); const q = new T.OrthographicCamera(-1, 1, 1, -1, .1, 100), out = {};
    const mat = unitMat(false); for (const n of names) { const ms = [n, ...({ sam: ['samT'], gun: ['gunT'], tank: ['tankT'], art: ['artT'], radar: ['dish'] }[n] || [])].map(g => { const m = new T.InstancedMesh(window.MODELS_GEO[g], mat, 1); m.setMatrixAt(0, new T.Matrix4()); m.setColorAt(0, SC[0]); m.frustumCulled = false; s.add(m); return m; });
      const bb = new T.Box3(); ms.forEach(m => { m.geometry.computeBoundingBox(); bb.union(m.geometry.boundingBox); }); const o = bb.getCenter(V3()), rd = bb.getSize(V3()).length() * .43; q.position.set(o.x + 5, o.y + 6, o.z + 8); q.left = q.bottom = -rd; q.right = q.top = rd; q.lookAt(o); q.updateProjectionMatrix(); r.render(s, q); out[n] = c.toDataURL(); ms.forEach(m => { s.remove(m); m.dispose(); }); } r.dispose(); r.forceContextLoss(); return out;
  }
  function set(o) { const t = o.high !== undefined && o.high !== opt.high; Object.assign(opt, o); resize(); if (t && S) plantTrees(); }
  return { init, newWorld, frame, event, resize, toWorld, toScreen, portraits, set, opt, cam, night: () => U.uN.value, gnd, altOf, get ground() { return mats.gc; }, get info() { return rend.info.render; }, get sun() { return U.uSun.value; } };
})();
