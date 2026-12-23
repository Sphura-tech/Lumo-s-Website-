/* Lumo Energy – animated process page.
   One 3D scene of an Indian flat-roof house, driven by how far the page is scrolled.
   T is the position in the story: T = 5.4 means 40% of the way through stage 5.
   Every moving part is placed from T, so scrolling back plays the story backwards.
   All surfaces (paint, cement, leaves, sky) are drawn by code here: no photos are loaded.

   Lumo's sun ring carries the story: it shows the bills, the approvals and a tick at the end,
   and at switch-on the sun settles inside it to make the "O" of the logo. */
import * as THREE from 'three';

const film = document.getElementById('film');
const stage = film.querySelector('.film-stage');
const canvas = stage.querySelector('canvas');
const cards = [...film.querySelectorAll('.fc')];
const segs = [...film.querySelectorAll('.fseg')];
const playBtn = document.getElementById('fplay');
const labelBox = film.querySelector('.flabels');
// People who ask their device for less motion get still scenes, unless they press play.
let reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const N = cards.length;
const STEP_RANGE = [[1, 2], [2, 3], [3, 4], [4, 5], [5, 13], [13, 14], [14, 15]];

/* ---------- helpers ---------- */
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const out = t => 1 - Math.pow(1 - t, 3);
const io = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const mix = (a, b, t) => a + (b - a) * t;
const PI = Math.PI;
let T = 0;
const p = (a, b) => clamp((T - a) / (b - a));
const during = (a, b, f = .12) => Math.min(p(a, a + f), 1 - p(b - f, b));
let seed = 7;
const rnd = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * (seed - 1) / 2147483646; };

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.remove('film-live');
  throw e;
}
const small = Math.min(innerWidth, innerHeight) < 700;
let ratio = Math.min(devicePixelRatio || 1, small ? 1.6 : 1.75);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x000000, 60, 330);
const camera = new THREE.PerspectiveCamera(25, 1, 1, 900);
const R = 6.4;                                                    // height of the roof surface, metres

/* ---------- natural variation: a tiling noise picture that every surface reads ---------- */
const noiseTex = (() => {
  const S = 256, d = new Uint8Array(S * S * 4);
  const layer = f => { const g = new Float32Array(f * f); for (let i = 0; i < g.length; i++) g[i] = rnd(); return (x, y) => {
    const u = x / S * f, v = y / S * f, i = Math.floor(u), j = Math.floor(v), s = t => t * t * (3 - 2 * t), a = s(u - i), b = s(v - j);
    const q = (m, n) => g[(m % f) + (n % f) * f]; return mix(mix(q(i, j), q(i + 1, j), a), mix(q(i, j + 1), q(i + 1, j + 1), a), b); }; };
  const A = [4, 8, 16, 32, 64].map(layer), B = [32, 64, 128].map(layer), C = [5, 10, 20, 40].map(layer), D = [16, 128].map(layer);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const k = (y * S + x) * 4;
    d[k] = 255 * clamp(.5 + 1.5 * (A.reduce((s, f, i) => s + f(x, y) * Math.pow(.5, i + 1), 0) / .969 - .5));      // soft blotches
    d[k + 1] = 255 * (B[0](x, y) * .3 + B[1](x, y) * .3 + B[2](x, y) * .2 + rnd() * .2);                           // grain
    d[k + 2] = 255 * (1 - clamp(C.reduce((s, f, i) => s + Math.abs(f(x, y) - .5) * Math.pow(.55, i), 0) * 1.5));   // ridges: cracks, damp edges
    d[k + 3] = 255 * (D[0](x, y) * .6 + D[1](x, y) * .4);
  }
  const t = new THREE.DataTexture(d, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = small ? 2 : 8; t.needsUpdate = true; return t;
})();
const U = { uN: { value: noiseTex }, uNight: { value: 0 }, uPan: { value: 0 }, uWave: { value: new THREE.Vector2(0, 0) } };

/* Each look is a few lines that change colour (c), roughness (ro) and relief (h).
   P = position in metres, n = surface direction, q = flat coordinates on that surface. */
const LOOK = {
  paint: `
    float under=min(smoothstep(0.,1.9,3.05-P.y)+step(3.05,P.y), smoothstep(0.,2.2,6.15-P.y)+step(6.15,P.y));
    float run=texture2D(uN,vec2(q.x*.42,q.y*.022)).a*.6+texture2D(uN,vec2(q.x*1.3,q.y*.03)).a*.4;
    float side=1.-abs(n.y);
    float drip=smoothstep(.45,.75,run)*(1.-under)*side;
    float base=exp(-max(P.y,0.)*1.5)*side;
    c*=.9+.2*b.r; c=mix(c,c*vec3(.55,.53,.49),drip*.62);
    c=mix(c,vec3(.23,.19,.15),clamp(base*(.45+b.r*.7),0.,.75));
    c*=1.-.4*smoothstep(.86,.97,texture2D(uN,q*.11).b)*side;
    c*=1.-.5*exp(-max(3.05-P.y,0.)*5.)*step(P.y,3.05)*side; c*=1.-.45*exp(-max(6.2-P.y,0.)*5.)*step(P.y,6.2)*side;
    h=b.g*.5+b.r; ro=.92;`,
  top: `
    c*=.82+.36*b.r; c=mix(c,c*.52,smoothstep(.5,.8,texture2D(uN,q*.21).r)*.8);
    h=b.g+b.r; ro=.95;`,
  roof: `
    vec2 cell=abs(fract(q/vec2(1.46,1.38)+.5)-.5)*vec2(1.46,1.38);
    float fw=fwidth(q.x)+fwidth(q.y), j=(1.-smoothstep(.008,.018+fw,min(cell.x,cell.y)))*min(1.,.03/(fw+.015));
    float big=texture2D(uN,q*.045+.3).r, stain=texture2D(uN,q*.085).r;
    c*=.8+.4*b.r; c=mix(c,c*vec3(.56,.54,.5),smoothstep(.44,.66,big)*.7);
    float edge=abs(stain-.56); c*=1.-.34*(1.-smoothstep(.0,.03,edge));
    c=mix(c,c*vec3(1.22,1.2,1.14),smoothstep(.6,.76,stain)*.5);
    c*=1.-.5*j; c*=1.-.45*smoothstep(.87,.98,texture2D(uN,q*.13+.7).b);
    float wall=min(5.99-abs(P.x),4.99-abs(P.z));
    c=mix(c,vec3(.12,.12,.09),(1.-smoothstep(.0,.9,wall+b.r*.5-.15))*.7);
    float ao=1.-.55*exp(-wall*3.2);
    ao*=1.-.5*exp(-max(rect(P.xz,vec2(4.2,-3.5),vec2(1.5,1.35)),0.)*3.);
    ao*=1.-.5*exp(-max(rect(P.xz,vec2(-4.75,-2.7),vec2(.85,1.75)),0.)*4.);
    float pr=rect(P.xz,vec2(-.1,.7),vec2(2.8,2.2));
    ao*=1.-uPan*.34*(1.-smoothstep(-1.4,1.,pr));
    c*=ao; h=b.g*.6+b.r*.8-j*1.5; ro=.93-.3*smoothstep(.6,.8,stain);`,
  concrete: `
    c*=.72+.5*b.r; c*=1.-.45*smoothstep(.62,.8,texture2D(uN,q*1.9).g);
    c=mix(c,c*.6,(1.-abs(n.y))*smoothstep(.5,.75,texture2D(uN,vec2(q.x*.7,q.y*.06)).a));
    h=b.g*1.3+b.r; ro=.95;`,
  pave: `
    vec2 g=q/vec2(.42,.21); g.x+=.5*mod(floor(g.y),2.); vec2 e=abs(fract(g)-.5); float j=smoothstep(.44,.49,max(e.x,e.y*.96));
    float id=fract(sin(dot(floor(g),vec2(12.9,78.2)))*437.5);
    c*=.7+.3*id+.3*b.r; c=mix(c,vec3(.07,.06,.045),j*.75); c=mix(c,c*.55,smoothstep(.5,.74,texture2D(uN,q*.06).r));
    c*=1.-.55*exp(-max(rect(P.xz,vec2(0.),vec2(6.,5.)),0.)*1.6);
    h=b.g-j*2.; ro=.92;`,
  earth: `
    float road=1.-smoothstep(3.4,3.7,abs(P.z-14.6)); float r2=1.-smoothstep(3.,3.3,abs(P.x+14.));
    road=max(road,r2); vec3 dirt=mix(vec3(.21,.15,.1),vec3(.12,.13,.06),smoothstep(.42,.62,texture2D(uN,q*.028).r));
    dirt*=.6+.7*b.r; vec3 tar=vec3(.075,.075,.078)*(.75+.5*b.r)*(1.-.35*smoothstep(.8,.95,texture2D(uN,q*.05).b));
    float ln=(1.-smoothstep(.05,.08,abs(P.z-14.6)))*step(.45,fract(P.x*.16)); tar=mix(tar,vec3(.5,.48,.42),ln*.6*b.g*1.4);
    c=mix(dirt,tar,road); h=b.g+b.r; ro=mix(1.,.8,road);`,
  city: `
    float side=1.-step(.5,abs(n.y)); vec2 w=vec2(q.x/2.5,P.y/3.1); vec2 id=floor(w), f=fract(w);
    float rn=fract(sin(dot(id+n.xz*3.,vec2(12.9,78.2)))*437.5);
    float win=step(.3,f.x)*step(f.x,.7)*step(.34,f.y)*step(f.y,.74)*side*step(.22,rn);
    float slab=smoothstep(.93,.96,f.y)*side;
    c*=.7+.55*b.r; float run=texture2D(uN,vec2(q.x*.3,q.y*.02)).a; c=mix(c,c*.45,smoothstep(.42,.72,run)*side*.75);
    c=mix(c,c*.42,(1.-side)*smoothstep(.35,.65,texture2D(uN,P.xz*.09).r)*.8);
    c*=1.-.3*slab; c*=1.-.5*step(.24,f.x)*step(f.x,.76)*step(.68,f.y)*step(f.y,.8)*side*step(.22,rn); win*=.75+.25*step(.02,abs(f.x-.5));
    c=mix(c,vec3(.03,.04,.05),win); ro=mix(.95,.25,win);
    glow+=win*step(.6,rn)*vec3(1.,.42,.12)*(.3+rn)*uNight; h=0.;`,
  tile: `
    float row=fract(P.y*4.); float col=abs(fract(q.x*4.)-.5); c*=.55+.5*row; c*=.75+.5*col; c*=.6+.7*b.r; h=row+col; ro=.9;`,
  plain: `c*=.88+.24*b.r; h=b.g*.3;`
};
const weather = (look, color, o = {}, relief = .012) => {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 1, ...o });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying vec3 vD;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wq=vec4(transformed,1.); vec3 wn=objectNormal;
        #ifdef USE_INSTANCING
          wq=instanceMatrix*wq; mat3 iw=mat3(instanceMatrix); wn/=vec3(dot(iw[0],iw[0]),dot(iw[1],iw[1]),dot(iw[2],iw[2])); wn=iw*wn;
        #endif
        vP=(modelMatrix*wq).xyz; vD=mat3(modelMatrix)*wn;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vP; varying vec3 vD; uniform sampler2D uN; uniform float uNight,uPan; uniform vec2 uWave;
        float rect(vec2 a,vec2 o,vec2 s){vec2 d=abs(a-o)-s;return length(max(d,0.))+min(max(d.x,d.y),0.);}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 P=vP, n=normalize(vD), an=abs(n); vec3 c=diffuseColor.rgb, glow=vec3(0.); float h=0., ro=.85;
        vec2 q=an.y>.5?P.xz:(an.x>.5?P.zy:P.xy); vec4 b=vec4(texture2D(uN,q*.33).r,texture2D(uN,q*1.7).g,0.,0.);
        ${LOOK[look]}
        diffuseColor.rgb=c;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*ro,.05,1.);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sp=-vViewPosition, sx=dFdx(sp), sy=dFdy(sp), r1=cross(sy,normal), r2=cross(normal,sx); float dt=dot(sx,r1);
          vec3 gr=sign(dt)*(dFdx(h)*r1+dFdy(h)*r2)*${relief.toFixed(4)}; normal=normalize(max(abs(dt),1e-9)*normal-gr); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float wv=length(vP-vec3(0.,6.4,0.))-uWave.x; totalEmissiveRadiance+=glow+vec3(1.,.16,.025)*uWave.y*(exp(-wv*wv*18.)*2.4+step(wv,0.)*exp(min(wv,0.)*.9)*.32);`);
  };
  m.customProgramCacheKey = () => look + relief;
  return m;
};

/* ---------- materials ---------- */
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
const M = {
  wall: weather('paint', 0xe4ddcf), wall2: weather('paint', 0xcfc8bb), slab: weather('concrete', 0xa89d8e), cap: weather('top', 0x8f8578),
  roof: weather('roof', 0xc6c1b6), band: weather('paint', 0xa85a34), pave: weather('pave', 0x8d7566), earth: weather('earth', 0xffffff, {}, .03),
  concrete: weather('concrete', 0xb5ada0, {}, .006), dark: std(0x1d2124, { metalness: .5, roughness: .5 }), tank: weather('plain', 0x0f1113, { roughness: .5 }, .002),
  tankW: weather('plain', 0xe9e8e2, { roughness: .5 }, .002), wood: weather('plain', 0x4a2413, { roughness: .7 }), steel: weather('plain', 0xc3c9cc, { metalness: .5, roughness: .45 }, .001),
  pipe: weather('plain', 0xc9c8c2, { roughness: .55 }, .001), white: weather('plain', 0xe6e4de, { roughness: .45 }, .001), frame: std(0xd4d9dc, { metalness: .5, roughness: .35 }),
  copper: std(0xb4633a, { metalness: .85, roughness: .38 }), green: std(0x2c7a43, { roughness: .5 }), rust: std(0xb7410e, { roughness: .5 }), clay: weather('plain', 0xa04a26),
  bark: weather('concrete', 0x5d4a39)
};
const basic = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false, fog: false });
const RUST = 0xff7a35;
const tex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t;
};
/* window glass: sky reflections by day, a curtained room by night */
const roomTex = tex(128, 128, (g, w, h) => {
  const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#ffdca0'); q.addColorStop(1, '#c2672a'); g.fillStyle = q; g.fillRect(0, 0, w, h);
  for (let x = 0; x < w; x += 3) { const e = Math.min(x, w - x); if (e < 40) { g.fillStyle = `rgba(90,30,10,${.25 + .3 * Math.abs(Math.sin(x * .55))})`; g.fillRect(x, 0, 3, h); } }
  g.fillStyle = 'rgba(40,15,5,.55)'; g.fillRect(48, 92, 34, 36);
});
const glassWin = new THREE.MeshStandardMaterial({ color: 0x11181d, metalness: .7, roughness: .09, envMapIntensity: 1.5, emissive: 0xffffff, emissiveMap: roomTex, emissiveIntensity: 0 });

/* A box with softened edges, so corners catch the light like real plaster and metal */
const softBox = (w, h, d, r) => {
  r = Math.min(r, w / 2.1, h / 2.1, d / 2.1);
  const g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3), a = g.attributes.position, nn = g.attributes.normal, v = new THREE.Vector3(), bx = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r), e = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    v.fromBufferAttribute(a, i); const f = new THREE.Vector3().fromBufferAttribute(nn, i);
    const on = ['x', 'y', 'z'].map(k => Math.abs(v[k]) > .4 ? Math.sign(v[k]) : 0), sg = ['x', 'y', 'z'].map(k => Math.sign(v[k]));
    const inner = ['x', 'y', 'z'].map((k, j) => Math.abs(f[k]) < .5 && on[j] === 0 ? 0 : 1);
    e.set(...on.map((o, j) => inner[j] ? o : 0)); if (e.lengthSq() < .1) e.copy(f); e.normalize();
    // face vertices keep the face direction; only the outer ring bends round the corner
    const bend = on.filter(Boolean).length > 1 ? e : f;
    a.setXYZ(i, sg[0] * bx.x + bend.x * r, sg[1] * bx.y + bend.y * r, sg[2] * bx.z + bend.z * r); nn.setXYZ(i, bend.x, bend.y, bend.z);
  }
  return g;
};
const box = (w, h, d, m, x, y, z, parent = scene, r = .025) => {   // y is the bottom of the box
  const o = new THREE.Mesh(Math.min(w, h, d) > .1 && r ? softBox(w, h, d, r) : new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
};
const cyl = (r1, r2, h, m, x, y, z, parent = scene, seg = 20) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
  o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
};
const show = (o, s) => { o.visible = s > .002; if (o.visible) o.scale.setScalar(Math.max(s, .002)); };
/* Join meshes that never move apart into one per material, so phones have far less to draw */
const join = (root, list) => {
  const sets = new Map(); root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  list.forEach(top => top.traverse(o => { if (o.isMesh) { const k = o.material.uuid + o.castShadow; sets.has(k) || sets.set(k, []); sets.get(k).push(o); } }));
  sets.forEach(ms => {
    const geos = ms.map(o => { const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); return g.applyMatrix4(inv.clone().multiply(o.matrixWorld)); });
    const out = new THREE.BufferGeometry();
    ['position', 'normal', 'uv'].forEach(n => {
      const size = n === 'uv' ? 2 : 3, a = new Float32Array(geos.reduce((s, g) => s + g.attributes[n].array.length, 0)); let i = 0;
      geos.forEach(g => { a.set(g.attributes[n].array, i); i += g.attributes[n].array.length; });
      out.setAttribute(n, new THREE.BufferAttribute(a, size));
    });
    const m = new THREE.Mesh(out, ms[0].material); m.castShadow = ms[0].castShadow; m.receiveShadow = ms[0].receiveShadow; root.add(m);
  });
  list.forEach(o => o.removeFromParent());
};

/* ---------- sky ---------- */
const sky = { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sd: { value: new THREE.Vector3(1, .2, .5) }, sc: { value: new THREE.Color() }, fg: { value: new THREE.Color() }, uN: U.uN };
const skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: sky,
  vertexShader: 'varying vec3 d; void main(){ d=normalize(position); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec3 d; uniform vec3 top,mid,hor,sd,sc,fg; uniform sampler2D uN;
    void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(hor,mid,smoothstep(0.,.13,y)); c=mix(c,top,smoothstep(.06,.42,y));
      vec2 q=v.xz/(v.y+.22); float cl=texture2D(uN,q*vec2(.07,.2)).r*.65+texture2D(uN,q*vec2(.2,.6)).r*.35;
      c+=hor*smoothstep(.5,.8,cl)*.38*smoothstep(.02,.14,y)*(1.-smoothstep(.3,.8,y));
      float s=max(dot(v,normalize(sd)),0.); c+=sc*(pow(s,6.)*.25+pow(s,60.)*.5);
      c=mix(fg,c,smoothstep(-.005,.07,v.y)); gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
const dome = new THREE.Mesh(new THREE.SphereGeometry(600, 32, 20), skyMat); dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
/* light at four moments; the story moves between them */
const col = h => new THREE.Color(h);
const LIGHT = {
  dawn: { top: col(0x02060b), mid: col(0x14202b), hor: col(0x6e3d28), sun: col(0xff8a4a), si: 3.6, hemi: .5, env: .55 },
  gold: { top: col(0x0b2334), mid: col(0x587282), hor: col(0xcf9d78), sun: col(0xffc48c), si: 5.2, hemi: .75, env: .9 },
  noon: { top: col(0x1d5a8c), mid: col(0x6f9fbe), hor: col(0xc9d3d3), sun: col(0xfff0dc), si: 5.4, hemi: 1, env: 1.05 },
  peak: { top: col(0x123a55), mid: col(0x7a94a0), hor: col(0xe8b184), sun: col(0xffdcb4), si: 6, hemi: .85, env: 1.05 },
  dusk: { top: col(0x02050a), mid: col(0x101a28), hor: col(0x553022), sun: col(0xff8a50), si: 1.3, hemi: .5, env: .4 }
};
const now = { top: col(0), mid: col(0), hor: col(0), sun: col(0), si: 1, hemi: 1, env: 1 };
const setLight = (a, b, t) => { ['top', 'mid', 'hor', 'sun'].forEach(k => now[k].lerpColors(a[k], b[k], t)); ['si', 'hemi', 'env'].forEach(k => now[k] = mix(a[k], b[k], t)); };
{
  Object.entries({ top: 'top', mid: 'mid', hor: 'hor' }).forEach(([k]) => sky[k].value.copy(LIGHT.gold[k])); sky.sc.value.copy(LIGHT.gold.sun); sky.sd.value.set(.6, .45, .6);
  const env = new THREE.Scene(), d2 = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 20), skyMat); env.add(d2);
  const gr = new THREE.Mesh(new THREE.CircleGeometry(49, 32), new THREE.MeshBasicMaterial({ color: 0x2a211a })); gr.rotation.x = -PI / 2; gr.position.y = -2; env.add(gr);
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .02).texture; pm.dispose();
}

/* ---------- leaves ---------- */
const leafTex = tex(256, 256, g => {
  for (let i = 0; i < 85; i++) {
    const a = rnd(0, 7), r = Math.sqrt(rnd()) * 96, s = rnd(13, 25); g.save(); g.translate(128 + Math.cos(a) * r, 128 + Math.sin(a) * r); g.rotate(a + rnd(-.9, .9));
    g.fillStyle = `hsl(${rnd(84, 116)},${rnd(32, 50)}%,${rnd(18, 40)}%)`; g.beginPath(); g.moveTo(-s, 0); g.quadraticCurveTo(0, -s * .5, s, 0); g.quadraticCurveTo(0, s * .5, -s, 0); g.fill();
    g.strokeStyle = 'rgba(190,200,120,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-s, 0); g.lineTo(s, 0); g.stroke(); g.restore();
  }
});
const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: .45, side: THREE.DoubleSide, roughness: .75 });
leafMat.onBeforeCompile = s => {
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 cen; varying vec4 vC;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 lp=(instanceMatrix*vec4(transformed,1.)).xyz-cen.xyz; vC=vec4(lp/cen.w,1.);');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vC;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal=normalize((viewMatrix*vec4(normalize(vC.xyz+vec3(0.,.15,0.)),0.)).xyz);')
    .replace('#include <map_fragment>', '#include <map_fragment>\nfloat dep=clamp(length(vC.xyz),0.,1.1); diffuseColor.rgb*=.22+.95*dep*dep; diffuseColor.rgb*=.7+.3*smoothstep(-1.,.6,vC.y);');
};
const cardsAt = [];                                                 // [position, size, centre, radius]
const blob = (x, y, z, r, n, size = .95) => { for (let i = 0; i < n; i++) { const a = rnd(0, 2 * PI), h = rnd(-.75, 1), q = Math.sqrt(1 - h * h), k = r * Math.pow(rnd(.25, 1), .4); cardsAt.push([x + Math.cos(a) * q * k, y + h * k * .82, z + Math.sin(a) * q * k, size * rnd(.7, 1.25), x, y, z, r]); } };
const tree = (x, z, h, r, n) => {
  cyl(.13 * h / 7, .22 * h / 7, h * .72, M.bark, x, 0, z, scene, 8);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + rnd(0, .6), q = i ? r * .62 : 0; blob(x + Math.cos(a) * q, h * (i ? rnd(.66, .84) : .92), z + Math.sin(a) * q, r * rnd(.5, .66), n / 6, r * .5); }
};
const plant = (x, y, z, r, parent) => { cyl(r * .75, r * .55, r * 1.25, M.clay, x, y, z, parent || scene, 14); };

/* ---------- the neighbourhood ---------- */
{
  const g = new THREE.Mesh(new THREE.CircleGeometry(420, 48), M.earth); g.rotation.x = -PI / 2; g.position.y = -.05; g.receiveShadow = true; scene.add(g);
  box(19, .1, 16.5, M.pave, 1, -.08, .6, scene, 0);
  const tones = [0xd8d3c8, 0xc9c5bc, 0xe2dccd, 0xbfbab2, 0xd3c4a8, 0xb9c0c2, 0xd9d6d0, 0xa87f6b].map(col);
  const B = [], TK = [], TP = [], RF = [];
  for (let i = -15; i <= 15; i++) for (let j = -15; j <= 15; j++) {
    let x = i * 15 + rnd(-2.2, 2.2) + 1, z = j * 14 + rnd(-2, 2) - 1; const r = Math.hypot(x, z), az = Math.atan2(x, z) * 180 / PI;
    if (Math.abs(x) < 17.5 && Math.abs(z) < 16 || Math.abs(z - 14.6) < 9 || Math.abs(x + 14) < 9 && z > -8 || r > 225) continue;
    if (az > -62 && az < 112 && r < 120) continue;                  // open ground where the camera stands
    if (rnd() < .13) { if (r < 95) tree(x, z, rnd(7, 11), rnd(3, 4.6), small ? 60 : 110); continue; }
    const w = rnd(8.5, 12.5), d = rnd(8, 11.5), tall = r > 150 && rnd() < .1, h = tall ? rnd(15, 26) : r < 60 ? 3.1 * Math.round(rnd(.8, 2.4)) : 3.1 * Math.round(rnd(1, 3.4)), tone = tones[Math.floor(rnd(0, 8))];
    if (!tall && rnd() < .2 && r < 110) { B.push([x, 3.1, z, w, d, tone]); RF.push([x, 3.1, z, w + .9, d + .9]); continue; }
    B.push([x, h, z, w, d, tone]);
    if (r < 130) { if (rnd() < .7) TK.push([x + rnd(-2.5, 2.5), h, z + rnd(-2, 2), 0, 0, col(rnd() < .55 ? 0xe6e5df : 0x14171a)]); if (rnd() < .22) TP.push([x + rnd(-1.5, 1.5), h + 1.7, z + rnd(-1, 1), w * .55, d * .6]);
      if (rnd() < .65) B.push([x + rnd(-2.4, 2.4), h + 2.4, z - d * .24, 3, 2.8, tone]); }
  }
  const mt = new THREE.Matrix4(), qn = new THREE.Quaternion(), ps = new THREE.Vector3(), sc = new THREE.Vector3();
  const inst = (geo, mat, list, put, tint) => { const m = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((a, i) => { qn.identity(); put(a); m.setMatrixAt(i, mt.compose(ps, qn, sc)); if (tint) m.setColorAt(i, a[5]); }); m.frustumCulled = false; m.receiveShadow = true; scene.add(m); return m; };
  const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0);
  inst(unit, weather('city', 0xffffff, {}, .001), B, a => { ps.set(a[0], 0, a[2]); sc.set(a[3], a[1], a[4]); }, true);
  // parapets
  const rim = [[1.01, .02, 0, .5], [1.01, .02, 0, -.5]].map(([w, d, x, z]) => new THREE.BoxGeometry(w, 1, d).translate(x, .5, z)).concat([.5, -.5].map(x => new THREE.BoxGeometry(.02, 1, 1).translate(x, .5, 0)));
  rim.forEach(q => inst(q, M.wall2, B.filter(a => a[1] < 30), a => { ps.set(a[0], a[1], a[2]); sc.set(a[3], .85, a[4]); }));
  inst(new THREE.CylinderGeometry(.72, .75, 1.5, 14).translate(0, 1.2, 0), weather('plain', 0xffffff, { roughness: .5 }, .0021), TK, a => { ps.set(a[0], a[1], a[2]); sc.set(1, 1, 1); }, true);
  inst(unit, weather('plain', 0x1f4f86, { roughness: .6 }), TP, a => { ps.set(a[0], a[1], a[2]); qn.setFromEuler(new THREE.Euler(.09, 0, .05)); sc.set(a[3], .05, a[4]); });
  const tri = new THREE.Shape([[-.5, 0], [.5, 0], [0, .24]].map(a => new THREE.Vector2(...a)));
  inst(new THREE.ExtrudeGeometry(tri, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5), weather('tile', 0x8f4526, {}, .02), RF, a => { ps.set(a[0], a[1], a[2]); sc.set(a[3], a[3], a[4]); });
  // trees near the plot
  [[-11.5, -13, 9, 4.2], [-3, -12.5, 7.5, 3.4], [14.5, -11.5, 9.5, 4.2], [-19.5, 4, 8, 3.6], [22, -3, 7, 3.2], [-20, -7, 9, 4]].forEach(a => tree(...a, small ? 150 : 330));
}

/* ---------- plot: boundary wall, gate, garden ---------- */
{
  const bw = (w, d, x, z) => { box(w, 1.25, d, M.wall2, x, 0, z); box(w + .1, .09, d + .1, M.cap, x, 1.25, z); };
  bw(19, .2, 1, -7.5); bw(.2, 16, -8.4, .5); bw(6.2, .2, -5.4, 8.6); bw(9, .2, 6, 8.6); bw(.2, 16, 10.4, .5);
  [-2.35, 1.55].forEach(x => { box(.42, 1.7, .42, M.wall, x, 0, 8.6); box(.52, .1, .52, M.cap, x, 1.7, 8.6); });
  for (let i = 0; i < 24; i++) box(.025, 1.25, .025, M.dark, -2.05 + i * .145, .08, 8.6); [.15, .75, 1.3].forEach(y => box(3.5, .04, .04, M.dark, -.4, y, 8.6));
  // tulsi vrindavan
  box(.95, .14, .95, M.slab, 4.4, 0, 7); box(.6, .72, .6, M.band, 4.4, .14, 7); box(.8, .12, .8, M.wall, 4.4, .86, 7); blob(4.4, 1.42, 7, .42, 60, .3);
  // hedge and pots
  for (let i = 0; i < 9; i++) blob(-7.7, .55, -5.6 + i * 1.5, .55, 26, .5);
  [[2.6, 5.7], [3.3, 5.6], [-1.9, 5.7], [5.4, 5.6]].forEach(([x, z]) => { plant(x, .02, z, .22); blob(x, .62, z, .32, 22, .36); });
}
/* coconut palm */
{
  const frond = tex(256, 128, (g, w, h) => { g.lineCap = 'round'; for (let i = 0; i < 64; i++) { const x = 8 + i * 3.7, l = 58 * Math.sin(Math.min(1, (i + 6) / 40) * PI / 2) * (1 - Math.pow(i / 66, 4) * .7); [-1, 1].forEach(s => { g.strokeStyle = `hsl(${rnd(68, 92)},${rnd(34, 50)}%,${rnd(20, 38)}%)`; g.lineWidth = 2.1; g.beginPath(); g.moveTo(x, h / 2); g.quadraticCurveTo(x + 8, h / 2 + s * l * .6, x + 20, h / 2 + s * l); g.stroke(); }); } g.strokeStyle = '#8a8446'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, h / 2); g.lineTo(w - 6, h / 2); g.stroke(); });
  const mat = new THREE.MeshStandardMaterial({ map: frond, alphaTest: .3, side: THREE.DoubleSide, roughness: .6 });
  [[-7.2, 6.2, 9.4], [15.5, -7, 10.5], [-11.2, -3, 11]].forEach(([px, pz, ht]) => {
    const pts = []; for (let i = 0; i <= 8; i++) pts.push(new THREE.Vector3(px + Math.pow(i / 8, 2) * .9, ht * i / 8, pz)); const cv = new THREE.CatmullRomCurve3(pts);
    const tr = new THREE.Mesh(new THREE.TubeGeometry(cv, 20, .15, 9), M.bark); tr.castShadow = true; scene.add(tr);
    for (let i = 0; i < 17; i++) {
      const g = new THREE.PlaneGeometry(3.7, 1.25, 12, 2).translate(1.85, 0, 0).rotateX(-PI / 2), a = g.attributes.position, up = rnd(-.25, .85);
      for (let k = 0; k < a.count; k++) { const x = a.getX(k), z = a.getZ(k); a.setY(k, x * up - x * x * (.17 + up * .07) - Math.abs(z) * .5); a.setX(k, x * (1 - .05 * x * .6)); }
      g.computeVertexNormals(); const f = new THREE.Mesh(g, mat); f.position.copy(pts[8]); f.rotation.y = i * 2.4 + rnd(0, .4); f.castShadow = f.receiveShadow = true; scene.add(f);
    }
    for (let i = 0; i < 6; i++) { const c = new THREE.Mesh(new THREE.SphereGeometry(.15, 10, 8), std(0x5b6a2c)); c.position.set(px + .9 + Math.cos(i) * .25, ht - .2, pz + Math.sin(i) * .25); scene.add(c); }
  });
}

/* ---------- the house: 12 m x 10 m, two floors, concrete slab roof ---------- */
{
  box(12, 6.2, 10, M.wall, 0, 0, 0, scene, .04); box(12.06, .45, 10.06, M.wall2, 0, 0, 0);
  box(12.4, .16, 10.4, M.slab, 0, 3.05, 0); box(12.5, .18, 10.5, M.slab, 0, R - .2, 0);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), M.roof); top.rotation.x = -PI / 2; top.position.y = R + .005; top.receiveShadow = true; scene.add(top);
  [5.07, -5.07].forEach(z => { box(12.3, .9, .15, M.wall, 0, R - .02, z); box(12.42, .08, .27, M.cap, 0, R + .88, z); });
  [6.07, -6.07].forEach(x => { box(.15, .9, 10, M.wall, x, R - .02, 0); box(.27, .08, 10.3, M.cap, x, R + .88, 0); });
  // one painted band, the house's only strong colour
  box(12.52, .2, .03, M.band, 0, R - .36, 5.02, scene, 0); box(.03, .2, 10.1, M.band, 6.02, R - .36, 0, scene, 0);
  // stair room
  box(3, 2.4, 2.7, M.wall, 4.2, R - .01, -3.5); box(3.5, .14, 3.2, M.slab, 4.2, R + 2.39, -3.5); box(.95, 2, .07, M.wood, 3.6, R + .02, -2.14); [.2, .9, 1.5].forEach(y => box(.8, .05, .1, M.wood, 3.6, R + y, -2.13)); box(.06, .06, .14, M.steel, 3.95, R + 1, -2.1); box(1.4, .07, .6, M.slab, 3.6, R + 2.12, -1.9);
  // windows: frame, glass, steel grille, sunshade
  const win = (x, y, z, w, h, side) => {
    const g = new THREE.Group(); g.position.set(x, y, z); if (side) g.rotation.y = PI / 2;
    box(w + .02, h + .02, .05, glassWin, 0, 0, -.02, g, 0);
    [[w + .16, .08, -.08], [w + .16, .08, h]].forEach(([a, b, yy]) => box(a, b, .12, M.white, 0, yy, .02, g, 0)); [-1, 0, 1].forEach(s => box(.07, h, .12, M.white, s * (w / 2 + .02), 0, .02, g, 0));
    for (let i = 1; i < 9; i++) box(.018, h, .018, M.dark, -w / 2 + i * w / 9, 0, .1, g); [.25, .5, .75].forEach(k => box(w, .018, .018, M.dark, 0, h * k, .1, g));
    box(w + .5, .08, .62, M.slab, 0, h + .2, .3, g); box(w + .24, .07, .24, M.slab, 0, -.16, .1, g); scene.add(g);
  };
  win(-3.8, 1, 5, 1.7, 1.3); win(3.6, 1, 5, 1.7, 1.3); win(-3.8, 4.1, 5, 1.7, 1.3); win(3.9, 4.1, 5, 1.5, 1.3);
  win(6, 1, -3.7, 1.4, 1.3, true); win(6, 4.1, -3.7, 1.4, 1.3, true); win(6, 4.1, 3.7, 1.2, 1.3, true);
  box(1.25, 2.25, .12, M.wood, -.2, .12, 5.02); [-.48, .08].forEach(x => [.3, 1.25].forEach(y => box(.42, .8, .05, M.wood, x, y, 5.1))); box(2.5, .12, 1.3, M.slab, -.2, 2.55, 5.6); box(2.2, .14, 1.3, M.slab, -.2, 0, 5.6);
  // balcony
  box(3.2, .15, 1.25, M.slab, 0, 3.08, 5.7); box(1.4, 2.15, .06, glassWin, 0, 3.24, 5, scene, 0); [-.72, 0, .72].forEach(x => box(.07, 2.2, .12, M.white, x, 3.24, 5.02, scene, 0)); box(1.5, .08, .12, M.white, 0, 5.4, 5.02, scene, 0);
  for (let i = 0; i < 27; i++) box(.022, .9, .022, M.dark, -1.53 + i * .118, 3.24, 6.26); for (let i = 0; i < 9; i++) [-1.55, 1.55].forEach(x => box(.022, .9, .022, M.dark, x, 3.24, 5.2 + i * .13)); box(3.16, .05, .06, M.wood, 0, 4.14, 6.26); [-1.55, 1.55].forEach(x => box(.06, .05, 1.2, M.wood, x, 4.14, 5.68));
  [[-1.2, 5.95], [1.2, 5.95]].forEach(([x, z]) => { plant(x, 3.24, z, .17); blob(x, 3.75, z, .26, 18, .3); });
  // rain pipes, air conditioner, dish
  [[5.6, 5.1], [-5.7, 5.1]].forEach(([x, z]) => cyl(.05, .05, 6.2, M.pipe, x, .1, z, scene, 10)); cyl(.05, .05, 6.2, M.pipe, 6.1, .1, 4.75, scene, 10);
  box(.36, .6, .9, M.white, 6.25, 3.35, -2.05); const fan = cyl(.23, .23, .02, M.dark, 6.44, 3.63, -2.05); fan.rotation.z = PI / 2; [-.35, .35].forEach(z => box(.45, .04, .04, M.dark, 6.2, 3.3, -2.05 + z));
  const dish = new THREE.Mesh(new THREE.SphereGeometry(.42, 24, 8, 0, 2 * PI, 0, .8), new THREE.MeshStandardMaterial({ color: 0xb9bdbf, roughness: .5, side: THREE.DoubleSide })); dish.position.set(2.45, R + 2.6, -4.2); dish.rotation.set(-2.1, 0, .4); dish.castShadow = true; scene.add(dish); cyl(.02, .02, .7, M.dark, 2.62, R + 2.0, -4.3, scene, 8);
}
/* two white water tanks with their pipes */
{
  const prof = [[0, 1.78], [.24, 1.78], [.25, 1.68], [.32, 1.64], [.7, 1.42], [.75, 1.34]]; for (let i = 0; i < 6; i++) { const y = 1.3 - i * .21; prof.push([.75, y], [.75, y - .1], [.715, y - .13], [.715, y - .18]); } prof.push([.74, .02], [.72, 0]);
  const lathe = new THREE.LatheGeometry(prof.reverse().map(a => new THREE.Vector2(...a)), 40);
  [-3.6, -1.75].forEach(tz => {
    [[-.6, -.6], [.6, -.6], [-.6, .6], [.6, .6]].forEach(([x, z]) => box(.23, .3, .23, M.concrete, -4.75 + x, R, tz + z)); box(1.65, .1, 1.65, M.slab, -4.75, R + .3, tz);
    const t = new THREE.Mesh(lathe, M.tankW); t.position.set(-4.75, R + .4, tz); t.castShadow = t.receiveShadow = true; scene.add(t);
    const lid = cyl(.27, .27, .07, M.dark, -4.75, R + 2.16, tz); lid.castShadow = true;
    const v = cyl(.03, .03, .5, M.pipe, -3.93, R + .06, tz, scene, 8); v.castShadow = true;
  });
  const h = cyl(.035, .035, 7.4, M.pipe, -3.93, 0, 0, scene, 8); h.rotation.x = PI / 2; h.position.set(-3.93, R + .07, 0.1);
  const h2 = cyl(.035, .035, 2.1, M.pipe, 0, 0, 0, scene, 8); h2.rotation.z = PI / 2; h2.position.set(-4.95, R + .07, 3.8);
}

/* everyday things that get cleared off the roof */
const clutter = []; 
{
  const item = (x, z) => { const g = new THREE.Group(); g.position.set(x, R, z); g.userData.r = Math.hypot(x, z); scene.add(g); clutter.push(g); return g; };
  [-3.5, 2.5].forEach(x => { const g = item(x, 1.4); cyl(.025, .025, 1.75, M.steel, 0, 0, 0, g, 8); cyl(.12, .14, .12, M.concrete, 0, 0, 0, g); });
  { const g = item(-.5, 1.4); const c = new THREE.CatmullRomCurve3([-3, -1.5, 0, 1.5, 3].map(x => new THREE.Vector3(x, 1.72 - (9 - x * x) * .013, 0))); g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 30, .008, 5), M.white)); }
  [[0x8e3417, -2.6, 1.05, .8], [0xd9cdb8, -1.5, 1.25, .95], [0x274b5c, -.25, .85, .7], [0xc79243, .95, 1.4, 1.1]].forEach(([c, x, h, w], n) => {
    const g = new THREE.PlaneGeometry(w, h, 28, 14).translate(0, -h / 2, 0), a = g.attributes.position;
    for (let i = 0; i < a.count; i++) { const u = a.getX(i), v = -a.getY(i) / h; a.setZ(i, Math.sin(u * 17 + n) * .035 * (.4 + v) + Math.sin(u * 7 + v * 3 + n * 2) * .06 * v); a.setX(i, u * (1 - .06 * v)); a.setY(i, a.getY(i) - Math.cos(u * 9 + n) * .02 * v); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 1 })); m.position.y = 1.62; m.castShadow = m.receiveShadow = true; item(x, 1.4).add(m);
  });
  [[-1, 3.9, .24], [-.35, 4.1, .2], [.4, 3.85, .27], [1.1, 4.05, .2], [-2.2, 4.1, .22]].forEach(([x, z, r]) => { const g = item(x, z); plant(0, 0, 0, r, g); g.userData.leaf = [x, R + r * 1.9, z, r * 1.5]; });
  { const g = item(4.4, 2.2); box(.55, .3, .4, M.wood, 0, 0, 0, g); box(.5, .28, .36, M.wood, .05, .3, .02, g); const b = cyl(.17, .13, .28, std(0x23567c, { roughness: .5 }), -.6, 0, .3, g); b.castShadow = true; }
  clutter.forEach(g => { const k = g.children.filter(o => o.isMesh && o.geometry.attributes.uv); if (k.length > 1) join(g, k); });
}
/* pot plants on the roof have their own leaves, so they can leave with the pots */
const leafMesh = list => {
  const g = new THREE.PlaneGeometry(1, 1), m = new THREE.InstancedMesh(g, leafMat, list.length), o = new THREE.Object3D(), cen = new Float32Array(list.length * 4);
  list.forEach((a, i) => { o.position.set(a[0], a[1], a[2]); o.rotation.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); o.scale.setScalar(a[3]); o.updateMatrix(); m.setMatrixAt(i, o.matrix); cen.set([a[4], a[5], a[6], a[7]], i * 4); });
  g.setAttribute('cen', new THREE.InstancedBufferAttribute(cen, 4)); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; return m;
};
scene.add(leafMesh(cardsAt)); cardsAt.length = 0;
clutter.forEach(g => { const l = g.userData.leaf; if (!l) return; blob(0, l[1] - R, 0, l[3], 34, l[3] * .9); g.add(leafMesh(cardsAt)); cardsAt.length = 0; });
join(scene, scene.children.filter(o => (o.isMesh && !o.isInstancedMesh && o !== dome || o.isGroup) && !clutter.includes(o)));
/* ---------- the solar system ---------- */
// one raised table, two rows of five, on six tall posts, so the roof below can still be used
const TILT = 12 * PI / 180, PW = 1.134, PL = 2.278, PITCH = 1.155, COLS = 5, X0 = -.1, ZC = .9, HC = R + 2.1, S = Math.sin(TILT), C = Math.cos(TILT);
const LEGX = [-2.3, -.1, 2.1], LEGZ = 1.55, onTable = s => [HC - s * S, ZC + s * C];     // s: distance down the slope from the middle
const legs = [], blocks = [], marks = [], rafters = [], purlins = [], braces = [], panels = [], ghosts = [];
const cell = tex(small ? 512 : 1024, small ? 1024 : 2048, (g, w, h) => {
  // deep blue half-cut cells: 6 across, 24 down, with fine silver wires
  g.fillStyle = '#8f9caa'; g.fillRect(0, 0, w, h);
  const cw = (w * .975) / 6, ch = (h * .972) / 24, ox = w * .0125;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 24; j++) {
    const x = ox + i * cw, y = h * .008 + j * ch + (j > 11 ? h * .012 : 0), k = rnd(-2.5, 2.5), e = cw * .06;
    const q = g.createLinearGradient(x, y, x + cw, y + ch); q.addColorStop(0, `rgb(${20 + k},${42 + k * 1.5},${88 + k * 3})`); q.addColorStop(1, `rgb(${13 + k},${29 + k * 1.5},${66 + k * 3})`);
    g.fillStyle = q; g.beginPath(); const up = j % 2 === 0, a = x + cw * .008, b = x + cw * .992, c = y + ch * .025, d = y + ch * .975;
    g.moveTo(a + (up ? e : 0), c); g.lineTo(b - (up ? e : 0), c); g.lineTo(b, c + (up ? e : 0)); g.lineTo(b, d - (up ? 0 : e)); g.lineTo(b - (up ? 0 : e), d); g.lineTo(a + (up ? 0 : e), d); g.lineTo(a, d - (up ? 0 : e)); g.lineTo(a, c + (up ? e : 0)); g.fill();
    g.fillStyle = 'rgba(178,190,205,.34)'; for (let n = 0; n < 9; n++) g.fillRect(a + (n + .5) * cw * .109, c, Math.max(1, w / 900), d - c);
  }
  g.fillStyle = 'rgba(190,200,210,.5)'; g.fillRect(ox, h * .499, w * .975, h * .0022);
});
const glass = new THREE.MeshPhysicalMaterial({ map: cell, roughness: .5, clearcoat: 1, clearcoatRoughness: .035, envMapIntensity: 1.15, emissive: 0xff6a26, emissiveIntensity: 0 });
const ghostMat = new THREE.LineBasicMaterial({ color: RUST, transparent: true, toneMapped: false });
const ghostFill = basic(RUST, .1);
const markMat = basic(0xffffff, .95), markDot = basic(0xff6a26, 1);
const pedGeo = new THREE.CylinderGeometry(.2 * Math.SQRT2, .29 * Math.SQRT2, .3, 4, 1).rotateY(PI / 4).toNonIndexed(); pedGeo.computeVertexNormals();
LEGX.forEach((x, i) => [LEGZ, -LEGZ].forEach((s, k) => {
  const n = i * 2 + k, [ty, z] = onTable(s), h = ty - R - .5 - .19;
  const b = new THREE.Group(); b.position.set(x, R, z); b.userData.n = n; scene.add(b); blocks.push(b);
  box(.72, .2, .72, M.concrete, 0, 0, 0, b, .025); const pd = new THREE.Mesh(pedGeo, M.concrete); pd.position.y = .35; pd.castShadow = pd.receiveShadow = true; b.add(pd); join(b, [...b.children]);
  const lg = new THREE.Group(); lg.position.set(x, R + .5, z); lg.userData.n = n; scene.add(lg); legs.push(lg);
  box(.09, h, .09, M.steel, 0, 0, 0, lg, 0); box(.26, .02, .26, M.steel, 0, 0, 0, lg, 0); box(.16, .012, .2, M.steel, 0, h - .012, 0, lg, 0);
  [[.09, .09], [-.09, .09], [.09, -.09], [-.09, -.09]].forEach(([a, c]) => cyl(.014, .014, .07, M.dark, a, .015, c, lg, 6));
  join(lg, [...lg.children]);
  const m = new THREE.Group(); m.position.set(x, R + .02, z); m.userData.n = n; scene.add(m); marks.push(m);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.25, .33, 48), markMat), cd = new THREE.Mesh(new THREE.CircleGeometry(.13, 32), markDot); ring.rotation.x = cd.rotation.x = -PI / 2; m.add(ring, cd);
}));
// side braces, from low on the front post to high on the back post
const strut = (a, b, w = .045) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A), m = new THREE.Mesh(new THREE.BoxGeometry(w, d.length(), w), M.steel); m.position.copy(A).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
LEGX.forEach(x => { const [fy, fz] = onTable(LEGZ), [by, bz] = onTable(-LEGZ); braces.push(strut([x, R + .75, bz], [x, HC - .06, bz + 1.1]), strut([x, fy - .75, fz], [x, HC - .55 * S - .2, fz - .8])); });
[-1, 1].forEach(s => { const [by, bz] = onTable(-LEGZ); braces.push(strut([s < 0 ? LEGX[0] : LEGX[2], R + .7, bz], [LEGX[1], by - .3, bz], .04)); });
{
  const g = new THREE.Group(); g.position.set(X0, HC, ZC); g.rotation.x = TILT; scene.add(g);
  LEGX.forEach(x => { const r = box(.06, .09, 4.5, M.steel, x - X0, -.185, 0, g, 0); r.userData.y = r.position.y; rafters.push(r); });
  [1.72, .56, -.56, -1.72].forEach(z => purlins.push(box(COLS * PITCH + .12, .06, .045, M.steel, 0, -.095, z, g, 0)));
  for (let r = 0; r < 2; r++) for (let i = 0; i < COLS; i++) {
    const x = (i - (COLS - 1) / 2) * PITCH, z = (r ? -1 : 1) * (PL / 2 + .012), n = r * COLS + i, pn = new THREE.Group();
    [[PW, .032, 0, PL / 2 - .016], [PW, .032, 0, -PL / 2 + .016], [.032, PL, PW / 2 - .016, 0], [.032, PL, -PW / 2 + .016, 0]].forEach(([a, b, c, d]) => box(a, .036, b, M.frame, c, -.034, d, pn, 0)); join(pn, [...pn.children]);
    const f = new THREE.Mesh(new THREE.BoxGeometry(PW - .056, PL - .056, .03), glass); f.rotation.x = -PI / 2; f.position.y = -.017; f.castShadow = true; f.receiveShadow = true; pn.add(f);
    pn.userData = { n, x, z }; g.add(pn); panels.push(pn);
    const gh = new THREE.Group(); gh.position.set(x, 0, z);
    gh.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(PW, .03, PL)), ghostMat));
    const gf = new THREE.Mesh(new THREE.PlaneGeometry(PW, PL), ghostFill); gf.rotation.x = -PI / 2; gh.add(gf);
    gh.userData = { n, z }; g.add(gh); ghosts.push(gh);
  }
}

/* ---------- cables, conduit and earthing ---------- */
const SEG = 140;
const run = (pts, r, mat) => {
  const v = pts.map(a => new THREE.Vector3(...a)), q = [v[0]];
  for (let i = 1; i < v.length - 1; i++) {                        // small radius at every bend
    const a = v[i].clone().sub(v[i - 1]), b = v[i + 1].clone().sub(v[i]);
    const ra = Math.min(.1, a.length() / 3), rb = Math.min(.1, b.length() / 3);
    q.push(v[i].clone().addScaledVector(a.normalize(), -ra), v[i].clone().addScaledVector(b.normalize(), rb));
  }
  q.push(v[v.length - 1]);
  const path = new THREE.CurvePath();
  for (let i = 0; i < q.length - 1; i++) path.add(new THREE.LineCurve3(q[i], q[i + 1]));
  const g = new THREE.TubeGeometry(path, SEG, r, 7);
  const m = new THREE.Mesh(g, mat); m.castShadow = true; scene.add(m);
  return { path, m, grow(t) { m.visible = t > 0; g.setDrawRange(0, Math.floor(t * SEG) * 7 * 6); } };
};
const W = 6.12;                                                    // just outside the east wall
const OVER = R + 1.0;
const strings = [LEGZ, -LEGZ].map(s => { const [y, z] = onTable(s); return run([[-2.9, y - .13, z], [2.18, y - .13, z], [2.18, R + .07, z], [3.9, R + .07, z], [3.9, R + .07, 1.5]], .028, M.tank); });
const dc = run([[3.9, R + .07, 1.5], [5.85, R + .07, 1.5], [5.85, OVER, 1.5], [W + .14, OVER, 1.5], [W + .14, 2.2, 1.5]], .05, M.pipe);
const dc2 = run([[W + .1, 1.85, 1.3], [W + .1, 1.85, .95]], .04, M.pipe);
const ac = run([[W + .1, 1.85, .25], [W + .1, 1.85, -.1]], .04, M.pipe);
const ac2 = run([[W + .1, 1.85, -.5], [W + .1, 1.85, -1.1]], .04, M.pipe);
const service = run([[W + .08, 2.1, -1.35], [W + .08, 5.3, -1.35], [W + .3, 5.35, -1.3], [8.4, 5.5, -3.4], [11.6, 6.35, -6.6]], .025, M.tank);
const eLA = run([[5.45, R + 2.56, -2.3], [5.82, R + 2.56, -2.3], [5.82, OVER, -2.3], [W + .1, OVER, -2.3], [W + .1, .05, -2.3], [8.4, .05, -2.9]], .035, M.copper);
const eInv = run([[W + .1, 1.5, .6], [W + .1, .05, .6], [8.4, .05, .1]], .03, M.green);
const ePan = run([[2.03, R + .95, 2.5], [2.03, R + .05, 2.5], [5.85, R + .05, 2.5], [5.85, OVER, 2.5], [W + .1, OVER, 2.5], [W + .1, .05, 2.5], [8.4, .05, 3.1]], .03, M.green);
const pits = [-2.9, .1, 3.1].map(z => { const g = new THREE.Group(); g.position.set(8.4, 0, z); box(.7, .14, .7, M.concrete, 0, 0, 0, g); cyl(.2, .2, .05, M.dark, 0, .14, 0, g); scene.add(g); return g; });
const mast = new THREE.Group(); mast.position.set(5.3, R + 2.55, -2.35); scene.add(mast);
cyl(.035, .05, 2.4, M.steel, 0, 0, 0, mast, 10); cyl(.002, .035, .45, M.copper, 0, 2.4, 0, mast, 10); cyl(.18, .2, .06, M.steel, 0, 0, 0, mast);

/* electricity pole */
cyl(.11, .17, 7.4, M.slab, 11.6, 0, -6.6, scene, 12); box(1.9, .09, .09, M.dark, 11.6, 6.5, -6.6); box(1.3, .09, .09, M.dark, 11.6, 5.9, -6.6);
[-.8, 0, .8].forEach(o => [-1, 1].forEach(s => run([[11.6 + o, 6.65, -6.6], [11.6 + o + s * 11, 6.1, -6.6 - o], [11.6 + o + s * 15, 5.95, -6.6 - o], [11.6 + o + s * 20, 6.2, -6.6 - o], [11.6 + o + s * 30, 6.7, -6.6 - o]], .016, M.tank).grow(1)));

/* boxes on the wall */
const screenTex = tex(128, 80, (g, w, h) => { g.fillStyle = '#04141c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#6df0a6'; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(14, 58); g.bezierCurveTo(44, 56, 40, 18, 64, 18); g.bezierCurveTo(88, 18, 84, 56, 114, 58); g.stroke(); });
const wallBox = (w, h, d, y, z, mat, screen) => {
  const g = new THREE.Group(); g.position.set(6.02, y, z); box(d, h, w, mat, d / 2, 0, 0, g);
  if (screen) { const s = new THREE.Mesh(new THREE.PlaneGeometry(w * .55, h * .3), new THREE.MeshBasicMaterial({ map: screenTex, toneMapped: false })); s.rotation.y = Math.PI / 2; s.position.set(d + .005, h * .66, 0); g.add(s); g.userData.s = s; }
  scene.add(g); return g;
};
const dcdb = wallBox(.4, .5, .18, 1.65, 1.5, M.white), inverter = wallBox(.72, .85, .24, 1.45, .6, M.white, true), acdb = wallBox(.4, .5, .18, 1.65, -.3, M.white);
box(.05, .1, .1, M.band, .2, .2, 0, dcdb); box(.05, .1, .1, M.band, .2, .2, 0, acdb); box(.02, .06, .72, M.band, .24, .14, 0, inverter);
const oldMeter = wallBox(.42, .5, .16, 1.6, -1.35, M.dark), netMeter = wallBox(.42, .5, .18, 1.6, -1.35, M.white, true);

/* ---------- Lumo's sun ring ---------- */
const ringU = { arc: { value: new THREE.Vector3(1, 1, 1) }, amt: { value: 1 }, bars: { value: 0 }, scan: { value: -1 }, dot: { value: 0 }, dotY: { value: 0 }, white: { value: 0 }, sym: { value: 0 }, tick: { value: 0 }, map: { value: null }, tm: { value: 0 } };
ringU.map.value = tex(256, 256, g => { g.strokeStyle = '#fff'; g.lineWidth = 30; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(58, 134); g.lineTo(108, 184); g.lineTo(200, 78); g.stroke(); });
const RR = 21;                                                     // radius of the ring in metres
const ring = new THREE.Mesh(new THREE.PlaneGeometry(RR * 4, RR * 4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: ringU,
  vertexShader: 'varying vec2 p; void main(){ p=position.xy/21.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: `varying vec2 p; uniform vec3 arc; uniform float amt,bars,scan,dot_,dotY,white,sym,tick,tm; uniform sampler2D map;
    float bill(float i){ return i<.5?.42:i<1.5?.46:i<2.5?.62:i<3.5?.86:i<4.5?1.:i<5.5?.88:i<6.5?.6:i<7.5?.55:i<8.5?.58:i<9.5?.66:i<10.5?.48:.42; }
    void main(){ float r=length(p), a=fract(.5-atan(p.x,-p.y)/6.28318), w=fwidth(r)*1.2;
      float third=min(floor(a*3.),2.), f=fract(a*3.), v=third<.5?arc.x:third<1.5?arc.y:arc.z;
      float on=smoothstep(0.,.004,v-f+.0001+.005*step(.999,v))*step(.0001,v); float d=abs(r-1.);
      float wd=mix(.011,.1,white); float line=1.-smoothstep(wd-w,wd+w,d);
      vec3 rust=vec3(1.,.15,.025), hot=vec3(1.,.93,.84); vec3 lc=mix(rust,hot,white);
      vec3 c=lc*line*mix(.13,1.25,on); float al=line*mix(.35,1.,on);
      float g=exp(-d*mix(7.,5.,white))*(.3+.12*white)*mix(.35,1.,on); c+=rust*g; al=max(al,g);
      float inside=(1.-smoothstep(.98,1.,r))*.2*(1.-white*.6)*(.5+.5*p.y*-1.+.5); c+=vec3(.6,.07,.01)*inside; al=max(al,inside*1.2);
      float k=a*12., id=floor(k), u=abs(fract(k)-.5); float len=bill(id)*.34*clamp(bars*2.-id/12.,0.,1.);
      float e=smoothstep(.17,.155,u)*step(1.08,r)*(1.-smoothstep(1.08+len-w,1.08+len+w,r))*step(.001,len);
      float hit=exp(-pow((a-scan)*9.,2.))*step(0.,scan); vec3 bc=mix(vec3(.86,.8,.72),rust*1.2,step(3.5,id)*step(id,4.5)); c=mix(c,bc*(.72+hit*1.6),e*.95); al=max(al,e*.95);
      float dr=length(p-vec2(0.,dotY)); float ds=1.-smoothstep(.43-w,.43+w,dr); float dg=exp(-max(dr-.43,0.)*4.5)*.5;
      c+=vec3(1.,.15,.02)*dg*dot_; al=max(al,dg*dot_); c=mix(c,vec3(.8,.09,.015)*(1.05+.25*(1.-dr)),ds*dot_); al=max(al,ds*dot_);
      vec2 s=p/.95+.5; float sy=(s.x>0.&&s.x<1.&&s.y>0.&&s.y<1.)?texture2D(map,s).a*sym:0.; c=mix(c,vec3(1.,.95,.88),sy); al=max(al,sy);
      gl_FragColor=vec4(c,al*amt);
      #include <colorspace_fragment>
    }`.replace(/\bdot_\b/g, 'dotA') }));
ringU.dotA = ringU.dot; ring.renderOrder = -5; ring.frustumCulled = false; scene.add(ring);

/* roof measuring lines, drawn like chalk lines in light */
const dims = [];
{
  const dm = basic(RUST, 1);
  [[11.2, 0, 0, 4.7], [9.3, PI / 2, 5.7, 0], [11.2, PI, 0, -4.7], [9.3, -PI / 2, -5.7, 0]].forEach(([len, ry, x, z]) => {
    const g = new THREE.Group(); g.position.set(x, R + .04, z); g.rotation.y = ry; scene.add(g);
    const l = new THREE.Mesh(new THREE.BoxGeometry(len, .01, .035), dm); g.add(l);
    for (let i = 0; i <= len; i++) { const e = new THREE.Mesh(new THREE.BoxGeometry(.02, .01, i % 5 ? .14 : .34), dm); e.position.set(-len / 2 + i, 0, 0); g.add(e); }
    dims.push(g);
  });
  dims.mat = dm;
}
const shadeMat = basic(0xff3d1c, .3);
const shade = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.4), shadeMat); shade.rotation.x = -PI / 2; shade.position.set(-4.5, R + .03, -2.6); scene.add(shade);

/* sunlight */
const sunDir = d => { const a = PI * d; return new THREE.Vector3(Math.cos(a), Math.sin(a) * .74, .58).normalize(); };
const sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true;
sun.shadow.mapSize.setScalar(small ? 2048 : 4096); sun.shadow.radius = 2.2;
Object.assign(sun.shadow.camera, { left: -19, right: 19, top: 19, bottom: -19, near: 5, far: 120 }); sun.shadow.bias = -.0005; sun.shadow.normalBias = .03;
sun.target.position.set(0, 3, 0); scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0x9fc0dc, 0x4a3524, .8); scene.add(hemi);
const halo = tex(256, 256, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); q.addColorStop(0, '#fff'); q.addColorStop(.08, '#ffd2a0'); q.addColorStop(.2, 'rgba(255,130,60,.45)'); q.addColorStop(1, 'rgba(240,90,30,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
const oTex = tex(256, 256, (g, w) => { const q = g.createRadialGradient(128, 128, 0, 128, 128, 128); q.addColorStop(0, 'rgba(255,120,50,.75)'); q.addColorStop(1, 'rgba(255,90,30,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); g.strokeStyle = '#fff'; g.lineWidth = 13; g.beginPath(); g.arc(128, 128, 48, 0, 7); g.stroke(); g.fillStyle = '#f2591b'; g.beginPath(); g.arc(128, 128, 25, 0, 7); g.fill(); });
const spr = (map, o = {}) => new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: false, ...o }));
const sunBall = spr(oTex); scene.add(sunBall);
const ARC = 9.5, arcC = new THREE.Vector3(0, R - 1, 0);
const arcPts = []; for (let i = 0; i <= 90; i++) arcPts.push(sunDir(.05 + .9 * i / 90).multiplyScalar(ARC).add(arcC));
const arcGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arcPts), 160, .022, 5); const arcLine = new THREE.Mesh(arcGeo, basic(RUST)); scene.add(arcLine);

/* power pulses */
const dot = spr(halo, { blending: THREE.AdditiveBlending });
const pulses = (path, n, speed, size) => { const a = Array.from({ length: n }, () => { const s = dot.clone(); scene.add(s); return s; }); return (on, time) => a.forEach((s, i) => { s.visible = on > .02; if (!s.visible) return; const u = ((time * speed / path.getLength()) + i / n) % 1; s.position.copy(path.getPointAt(u)); s.scale.setScalar(size * on); }); };
const flow = [...strings.map(s => pulses(s.path, 6, 2.4, .5)), pulses(dc.path, 7, 2.4, .6), pulses(service.path, 8, 2.4, .6)];
const surge = pulses(eLA.path, 12, 11, .8);
/* lightning */
const bolt = new THREE.Group(); scene.add(bolt); const boltMat = basic(0xdfeaff, 1);
{
  const branch = (a, dir, n, r) => { let q = a.clone(); for (let i = 0; i < n; i++) { const b = q.clone().add(new THREE.Vector3(dir.x + rnd(-.55, .55), dir.y * rnd(.6, 1.2), dir.z + rnd(-.55, .55))), d = b.clone().sub(q), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .85, d.length() * 1.03, 5), boltMat); m.position.copy(q).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); bolt.add(m); if (r > .03 && i % 6 === 4) branch(b, new THREE.Vector3(rnd(-.7, .7), .3, rnd(-.5, .5)), 7, .014); q = b; } };
  branch(new THREE.Vector3(5.3, R + 5.4, -2.35), new THREE.Vector3(.08, .7, -.1), 34, .04);
}
const flash = new THREE.PointLight(0xbfd4ff, 0, 60, 1.4); flash.position.set(5.3, R + 8, -1); scene.add(flash);

/* ---------- labels that point at things ---------- */
const labels = [...labelBox.children].map(el => ({ el, a: +el.dataset.a, b: +el.dataset.b, ring: el.dataset.ring, r: +(el.dataset.r ?? 1), v: el.dataset.at ? new THREE.Vector3(...el.dataset.at.split(',').map(Number)) : new THREE.Vector3() }));

/* ---------- camera: [target x, y, z, angle from south, height angle, distance] per stage ---------- */
const CAM = [
  [0, 9.6, 0, 38, 6.5, 47], [0, 12.4, 0, 27, 5.5, 57], [0, 7.2, 0, 16, 33, 36], [0, 6.6, -.3, -5, 57, 27], [0, 12.4, 0, 40, 6, 57],
  [0, 6.5, .4, 27, 36, 24], [.6, 6.7, 1.6, 40, 20, 14.5], [.2, 7.5, .8, 50, 11, 19], [0, 7.4, .8, 24, 23, 22],
  [4.2, 6, 1.4, 56, 25, 18.5], [6.1, 2, .3, 86, 6, 10.2], [3.6, 5.5, -.6, 46, 9, 47], [0, 7, .8, -8, 28, 21], [.6, 11, 0, 44, 7, 62], [0, 11.4, 0, 31, 6, 59]
];
const look = new THREE.Vector3(), pos = new THREE.Vector3(), tmp = new THREE.Vector3(), ahead = new THREE.Vector3();
let ringFade = 1, vw = 0, vh = 0, wide = true, far = 1;
function resize() {
  vw = stage.clientWidth; vh = stage.clientHeight; wide = vw > 900;
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  const usable = wide ? vw * .68 / vh : vw / (vh * .66);
  far = clamp(1.16 / usable, .96, 2);
  // keep the house clear of the text: beside it on wide screens, above it on phones
  camera.setViewOffset(vw, vh, wide ? -vw * .16 : 0, wide ? 0 : vh * .15, vw, vh);
  camera.updateProjectionMatrix();
}
function aim(time) {
  const i = clamp(Math.floor(T), 0, CAM.length - 1), l = T - i, a = CAM[Math.max(0, i - 1)], b = CAM[i], t = io(clamp(l / .55));
  const k = a.map((v, n) => mix(v, b[n], t));
  const az = (k[3] + mix(i ? 3 : 0, (l - .5) * 6, t) + (reduce ? 0 : Math.sin(time * .2) * .8)) * PI / 180, el = k[4] * PI / 180, d = k[5] * mix(1, far, clamp((k[5] - 6) / 12, wide ? .5 : .85, 1));
  look.set(k[0], k[1] + (!wide && k[5] > 30 ? 1.3 * clamp((k[5] - 30) / 6) : 0), k[2]);
  pos.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(look);
  camera.position.copy(pos); camera.lookAt(look); camera.updateMatrixWorld();
  scene.fog.near = d + 14; scene.fog.far = d + 235;
  // the ring stands just behind the house, above the roofline, and always faces the viewer
  const D = d + 11, rad = (wide ? mix(.25, .185, io(p(.9, 1.2))) : .125) * D * 2 * Math.tan(12.5 * PI / 180);
  tmp.copy(look).project(camera); tmp.y = wide ? .26 : .5; tmp.z = .5; tmp.unproject(camera).sub(camera.position).normalize();
  ring.position.copy(camera.position).addScaledVector(tmp, D / tmp.dot(camera.getWorldDirection(ahead))); ring.quaternion.copy(camera.quaternion); ring.scale.setScalar(rad / RR);
  ring.visible = el < .32; ringFade = 1 - clamp((el - .17) / .14); ring.updateMatrixWorld();
}

/* ---------- place everything for the current T ---------- */
const st = (n, count, a, b, len) => p(a + (b - a - len) * n / Math.max(1, count - 1), a + (b - a - len) * n / Math.max(1, count - 1) + len);
function update(time) {
  aim(time);
  // time of day: sunrise at the first call, a full day of work, night at the end
  const survey = during(2.12, 3.12, .16), dusk = io(p(14.02, 14.5)), dawn = 1 - io(p(1.7, 2.3)), peak = io(p(13.35, 13.6)) * (1 - dusk), noon = io(p(4.95, 5.4)) * (1 - io(p(12.95, 13.33)));
  let day = mix(.13, .2, p(0, 1.9));
  day = mix(day, .1, io(p(2, 2.2))); day = mix(day, .9, p(2.25, 2.95)); day = mix(day, .27, io(p(2.98, 3.3))); day = mix(day, .3, io(p(4.95, 5.4))); day = mix(day, .43, p(5.4, 13)); day = mix(day, .55, io(p(13, 13.4))); day = mix(day, .95, io(p(14, 14.5)));
  const dir = sunDir(day);
  if (dusk > 0) setLight(LIGHT.peak, LIGHT.dusk, dusk); else if (peak > 0) setLight(LIGHT.gold, LIGHT.peak, peak); else if (noon > 0) setLight(LIGHT.gold, LIGHT.noon, noon); else setLight(LIGHT.gold, LIGHT.dawn, dawn);
  const low = clamp((dir.y - .05) / .4);
  sun.position.copy(dir).multiplyScalar(60).add(sun.target.position); sun.intensity = now.si * mix(.35, 1, low); sun.color.copy(now.sun).lerp(tmpC.set(0xff7a35), .5 * (1 - low));
  hemi.intensity = now.hemi; hemi.color.copy(now.mid).lerp(tmpC.set(0xbcd3e6), .5); scene.environmentIntensity = now.env;
  sky.top.value.copy(now.top); sky.mid.value.copy(now.mid); sky.hor.value.copy(now.hor); sky.sc.value.copy(now.sun).multiplyScalar(.55 * low + .25); sky.sd.value.copy(dir);
  scene.fog.color.copy(now.hor).lerp(now.mid, .5).multiplyScalar(.9); sky.fg.value.copy(scene.fog.color);
  U.uNight.value = Math.max(dawn * .12, dusk); glassWin.emissiveIntensity = Math.max(dawn * .12, io(p(13.4, 13.55)) * .5, dusk * 1.7);
  show(sunBall, survey * 2.6); sunBall.position.copy(dir).multiplyScalar(ARC).add(arcC);
  arcLine.visible = survey > .01; arcLine.material.opacity = survey * .75; arcGeo.setDrawRange(0, Math.floor(160 * clamp((day - .05) / .9)) * 30);

  // a wave of Lumo light runs over every real surface when something important happens
  const waves = [[2.1, 2.75, 12], [5.08, 5.4, 11], [12.12, 12.7, 11], [13.38, 13.85, 90]]; U.uWave.value.set(0, 0);
  waves.forEach(([a, b, r]) => { const t = p(a, b); if (t > 0 && t < 1) U.uWave.value.set((r > 50 ? t * t : t) * r, Math.sin(Math.pow(t, .6) * PI) * (r > 50 ? 1.3 : .85)); });

  // the ring
  const bills = during(1.12, 2.02, .1), appr = T >= 4 && T < 5, sub = T >= 14;
  ringU.bars.value = io(p(1.15, 1.62)) * (1 - p(1.94, 2.02)); ringU.scan.value = T > 1.5 && T < 1.95 ? p(1.5, 1.92) * 1.1 : -1;
  if (appr) ringU.arc.value.set(io(p(4.3, 4.46)), io(p(4.48, 4.64)), io(p(4.6, 4.74))); else ringU.arc.value.set(1, 1, 1);
  const lock = io(p(13.42, 13.72)), fill = io(p(14.35, 14.8));
  ringU.white.value = sub ? 1 - io(p(14.05, 14.3)) : lock; ringU.dot.value = sub ? 1 - io(p(14.05, 14.3)) : io(p(13.2, 13.35)); ringU.dotY.value = mix(-1.35, 0, lock);
  if (sub) { const f = T < 14.35 ? 3 * (1 - io(p(14.12, 14.34))) : fill * 3; ringU.arc.value.set(clamp(f), clamp(f - 1), clamp(f - 2)); }
  ringU.sym.value = sub ? io(p(14.34, 14.5)) : 0; ringU.amt.value = mix(.8, 1, Math.max(bills, dusk, lock)) * Math.max(1 - p(4.95, 5.12), p(12.95, 13.15)) * ringFade;

  // 2 survey
  dims.forEach((d, i) => { const s = out(p(2.2 + i * .08, 2.42 + i * .08)); d.visible = s > 0 && T < 3.95; d.scale.x = Math.max(s, .001); });
  dims.mat.opacity = .9 * (1 - p(3.75, 3.95));
  // 3 design
  shade.visible = T > 3.1 && T < 3.97; shadeMat.opacity = .32 * during(3.12, 3.95);
  ghosts.forEach(g => { const s = out(st(g.userData.n, 10, 3.22, 3.72, .2)); g.visible = s > .01 && T < 5; if (g.visible) { g.scale.set(1, 1, Math.max(s, .01)); g.position.z = g.userData.z - (1 - s) * PL / 2; } });
  ghostMat.opacity = 1 - p(4.02, 4.3); ghostFill.opacity = .12 * (1 - p(4.02, 4.3));
  // 5 clear and mark the roof: things leave as the light passes them
  clutter.forEach(g => { const t = io(clamp((p(5.08, 5.4) * 11 - g.userData.r) / 1.6)); show(g, 1 - t); });
  marks.forEach(m => { const s = out(st(m.userData.n, 6, 5.42, 5.85, .14)) * (1 - st(m.userData.n, 6, 6.15, 6.8, .2)); show(m, s); });
  // 6 blocks
  blocks.forEach(b => { const t = st(b.userData.n, 6, 6.06, 6.84, .3); b.visible = t > 0; b.position.y = R + Math.pow(1 - t, 2.4) * 3.4; });
  // 7 steel
  legs.forEach(l => { const t = io(st(l.userData.n, 6, 7.04, 7.4, .16)); l.visible = t > 0; l.scale.y = Math.max(.001, t); });
  rafters.forEach((r, i) => { const t = out(st(i, 3, 7.36, 7.6, .14)); r.visible = t > 0; r.position.y = r.userData.y + (1 - t) * 1.8; });
  purlins.forEach((r, i) => { const t = io(st(i, 4, 7.6, 7.9, .16)); r.visible = t > 0; r.scale.x = Math.max(.001, t); r.position.x = (1 - t) * -2.9; });
  braces.forEach((r, i) => { const t = io(st(i, 8, 7.52, 7.78, .12)); r.visible = t > 0; r.scale.y = Math.max(.001, t); });
  // 8 panels: each is lowered level, then settles onto the rails
  panels.forEach(q => { const t = st(q.userData.n, 10, 8.04, 8.92, .3); q.visible = t > 0; const a = 1 - io(clamp(t / .72)), b = 1 - out(clamp((t - .5) / .5)); q.position.set(q.userData.x + a * 6.5, b * .75 + a * 1.6, q.userData.z + a * 1.2); q.rotation.set(-TILT * .8 * b, 0, -a * .16); });
  U.uPan.value = p(8.2, 8.9);
  // 9 wiring
  strings.forEach((s, i) => s.grow(io(p(9.1 + i * .1, 9.42 + i * .1)))); dc.grow(io(p(9.5, 9.9)));
  // 10 inverter and protection boxes
  [[dcdb, 10.1], [inverter, 10.3], [acdb, 10.52]].forEach(([o, a]) => { const t = out(p(a, a + .22)); o.visible = t > 0; o.position.x = 6.02 + (1 - t) * 1.4; });
  dc2.grow(p(10.5, 10.6)); ac.grow(p(10.7, 10.78)); ac2.grow(p(10.78, 10.9)); inverter.userData.s.visible = T > 10.76;
  service.grow(1);
  // 11 earthing
  mast.visible = T > 11.06; mast.scale.y = Math.max(.001, io(p(11.06, 11.26)));
  eLA.grow(io(p(11.24, 11.5))); eInv.grow(io(p(11.32, 11.5))); ePan.grow(io(p(11.2, 11.5)));
  pits.forEach((q, i) => show(q, out(p(11.12 + i * .05, 11.26 + i * .05))));
  const bo = p(11.62, 11.86), hit = Math.sin(bo * PI); bolt.visible = bo > 0 && bo < 1; boltMat.opacity = hit; flash.intensity = hit * 260;
  // 13 net meter, switch on
  oldMeter.visible = T < 13.2; netMeter.visible = T >= 13.14; netMeter.position.x = 6.02 + (1 - out(p(13.14, 13.34))) * 1.2;
  const on = p(13.38, 13.5) * (1 - p(14.15, 14.35));
  glass.emissiveIntensity = .05 * on;
  flow.forEach(f => f(reduce ? 0 : on, time)); surge(reduce ? 0 : during(11.68, 11.98, .06), time);

  labels.forEach(l => {
    let o = during(l.a, l.b, .06);
    if (o > 0) {
      if (l.ring) { const a = l.ring * 2 * PI; l.v.set(Math.sin(a + PI) * RR * l.r, -Math.cos(a + PI) * RR * l.r, 0); l.v.applyMatrix4(ring.matrixWorld); }
      tmp.copy(l.v).project(camera);
      const x = (tmp.x + 1) / 2 * vw, y = (1 - tmp.y) / 2 * vh, h = l.el.offsetWidth / 2 + 8;
      if (x < h || x > vw - h || y < 118 || y > vh * (wide ? .88 : .64)) o = 0;
      l.el.style.transform = `translate(${x}px,${y}px)`;
    }
    l.el.style.opacity = o;
  });
}
const tmpC = new THREE.Color();

/* ---------- text cards and progress bar ---------- */
let shown = -1;
function ui() {
  const i = clamp(Math.floor(T), 0, N - 1);
  if (i !== shown) { cards.forEach((c, n) => { c.classList.toggle('on', n === i); c.classList.toggle('past', n < i); }); shown = i; }
  segs.forEach((s, n) => { const [a, b] = STEP_RANGE[n], f = p(a, b); s.style.setProperty('--f', f); s.toggleAttribute('aria-current', f > 0 && f < 1); });
}

/* ---------- scroll and play ---------- */
const span = () => film.offsetHeight - stage.offsetHeight || 1;
const target = () => clamp(-film.getBoundingClientRect().top / span()) * (N - .001);
const yFor = t => scrollY + film.getBoundingClientRect().top + t / (N - .001) * span();
let jump = null, playing = false;
function go(t) { stop(); if (reduce) return scrollTo(0, yFor(t)); jump = { from: scrollY, to: yFor(t), t0: performance.now(), d: 1300 }; }
function stop() { playing = false; jump = null; playBtn.setAttribute('aria-pressed', 'false'); }
function play() {
  if (playing) return stop();
  reduce = false;
  if (target() > N - .1) scrollTo(0, yFor(0));
  jump = null; playing = true; playY = scrollY; playBtn.setAttribute('aria-pressed', 'true');
}
let playY = 0;
playBtn.addEventListener('click', play);
document.querySelectorAll('[data-film-play]').forEach(b => b.addEventListener('click', () => { if (!playing) play(); }));
segs.forEach((s, n) => s.addEventListener('click', () => go(STEP_RANGE[n][0] + .55)));
['wheel', 'touchmove'].forEach(e => addEventListener(e, () => { if (playing || jump) stop(); }, { passive: true }));
addEventListener('keydown', e => { if (/^(Arrow|Page|Home|End|Escape| )/.test(e.key) && !(e.key === ' ' && e.target.closest('button'))) stop(); });

/* Lower the picture resolution a little if a device can't keep up */
let slow = 0, tick = 0;
function pace(ms) {
  if (ms > 120) return;                                            // a hidden or paused tab, not a slow device
  slow = clamp(slow + (ms > 26 ? 1 : -.5), 0, 40);
  if (slow >= 40 && ratio > .9) { ratio = Math.max(.85, ratio * .8); renderer.setPixelRatio(ratio); resize(); slow = 0; }
}
let last = 0, seen = true, first = true, dim = 0, dimmed = 0;
new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(film);
new ResizeObserver(() => { resize(); if (!first) { update(performance.now() / 1000); renderer.render(scene, camera); } }).observe(stage);   // redraw at once, so a resize never shows an empty frame
resize();
function frame(now) {
  requestAnimationFrame(frame);
  pace(now - last); const dt = Math.min(.1, (now - last) / 1000), was = T; last = now;
  if (!seen && !jump) { if (playing) stop(); return; }
  if (playing) {
    playY += dt * span() / N / 5.5;                               // about 5.5 seconds for each stage
    scrollTo(0, playY); if (target() >= N - .01) stop();
  } else if (jump) {
    const k = clamp((now - jump.t0) / jump.d); scrollTo(0, mix(jump.from, jump.to, io(k))); if (k === 1) jump = null;
  }
  const g = target();
  if (reduce) {                                                    // still scenes: fade from one to the next
    const want = Math.floor(g) + .8;
    dim = clamp(dim + (want !== T && !first ? dt / .16 : -dt / .3)); if (dim === 1 || first) T = want;
  } else dim = clamp(dim - dt / .3);
  if (dim !== dimmed) { canvas.style.transition = 'none'; canvas.style.opacity = labelBox.style.opacity = 1 - dim; dimmed = dim; }
  if (reduce); else if (first || Math.abs(g - T) > 3 && !jump) T = g; else T += (g - T) * (1 - Math.exp(-dt * 7));
  update(now / 1000); ui();
  if (Math.abs(T - was) > 1e-4 || first || tick++ % 30 === 0) renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
  if (first) { first = false; stage.classList.add('ready'); }
}
// prepare every surface first, so the page stays responsive and the first frame is complete
document.fonts.ready.then(() => { update(0); return renderer.compileAsync(scene, camera); }).catch(() => {}).then(() => requestAnimationFrame(frame));
