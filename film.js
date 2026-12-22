/* Lumo Energy – animated process page.
   One 3D scene of an Indian flat-roof house, driven by how far the page is scrolled.
   T is the position in the story: T = 5.4 means 40% of the way through stage 5.
   Every moving part is placed from T, so scrolling back plays the story backwards. */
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
const back = t => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);
const mix = (a, b, t) => a + (b - a) * t;
let T = 0;
const p = (a, b) => clamp((T - a) / (b - a));
const during = (a, b, f = .12) => Math.min(p(a, a + f), 1 - p(b - f, b));

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
} catch (e) {
  document.documentElement.classList.remove('film-live');
  throw e;
}
const small = Math.min(innerWidth, innerHeight) < 700;
let ratio = Math.min(devicePixelRatio || 1, 1.75);
renderer.setPixelRatio(ratio);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x04101a, 32, 74);
const camera = new THREE.PerspectiveCamera(34, 1, .5, 140);

/* Soft reflections for the glass and steel */
{
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x1b2c3a);
  const glow = (c, s, x, y, z, w, h) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(s), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); env.add(m);
  };
  glow(0xfff2e2, 5, 0, 10, 4, 12, 6);
  glow(0xff9a5c, 3, 10, 3, 6, 6, 5);
  glow(0x9cc4e6, 2, -10, 5, 2, 8, 6);
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(env, .04).texture;
  scene.environmentIntensity = .42;
  pm.dispose();
}

/* ---------- materials ---------- */
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: .85, ...o });
const M = {
  wall: std(0xe9ded0), wall2: std(0xd9cab8), slab: std(0xb9b0a5), roof: std(0xa9a49c), band: std(0xb7410e),
  dark: std(0x2a323a), tank: std(0x15181b, { roughness: .5 }), wood: std(0x6b3d22), pave: std(0x6d6a66),
  steel: std(0xc3ccd3, { metalness: .85, roughness: .34 }), concrete: std(0xcfcac2), pipe: std(0xdfe3e6, { roughness: .5 }),
  white: std(0xf4f5f6, { roughness: .4 }), leaf: std(0x3f7a45), leaf2: std(0x5b9550), trunk: std(0x7d6650),
  copper: std(0xc8713a, { metalness: .8, roughness: .35 }), earth: std(0x3f9a56), city: std(0x14222d),
  frame: std(0xb9c2ca, { metalness: .8, roughness: .3 }), skin: std(0x9a6240), navy: std(0x22394d), hat: std(0xffc53d, { roughness: .4 }), vest: std(0xe0602a)
};
const lit = std(0x33424d, { emissive: 0xffb566, emissiveIntensity: 0, roughness: .3 });
const glowMat = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, toneMapped: false });
const RUST = 0xff8a4a;

const box = (w, h, d, m, x, y, z, parent = scene) => {          // y is the bottom of the box
  const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
};
const cyl = (r1, r2, h, m, x, y, z, parent = scene, seg = 20) => {
  const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, seg), m);
  o.position.set(x, y + h / 2, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o;
};
const tex = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};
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
const show = (o, s) => { o.visible = s > .002; if (o.visible) o.scale.setScalar(Math.max(s, .002)); };

/* ---------- ground and neighbourhood ---------- */
const R = 6.4;                                                    // height of the roof surface, metres
{
  const fade = tex(256, 256, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, '#fff'); r.addColorStop(.45, '#fff'); r.addColorStop(1, '#000');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  });
  const g = new THREE.Mesh(new THREE.CircleGeometry(48, 64), std(0x122430, { alphaMap: fade, transparent: true, roughness: 1 }));
  g.rotation.x = -Math.PI / 2; g.position.y = -.06; g.receiveShadow = true; scene.add(g);
  box(19, .06, 16.5, M.pave, 1, -.05, .6);
  // boundary wall and gate
  const bw = (w, d, x, z) => { box(w, 1.1, d, M.wall2, x, 0, z); box(w + .1, .1, d + .1, M.band, x, 1.1, z); };
  bw(19, .2, 1, -7.5); bw(.2, 16, -8.4, .5); bw(6.2, .2, -5.4, 8.6); bw(9, .2, 6, 8.6); bw(.2, 16, 10.4, .5);
  for (let i = 0; i < 9; i++) box(.06, 1.15, .06, M.dark, -2.2 + i * .45, .05, 8.6);
  box(3.7, .07, .07, M.dark, -.4, 1.1, 8.6);
  // neighbours, kept dark so the story stays on one house
  [[-19, -8, 9, 9, 6.5], [-17, 8, 8, 8, 4], [20, -11, 9, 8, 9.5], [4, -21, 11, 8, 7], [-9, -20, 9, 8, 10], [23, 5, 8, 9, 5]].forEach(([x, z, w, d, h], n) => {
    box(w, h, d, M.city, x, 0, z); box(w, .7, .15, M.city, x, h, z + d / 2); box(.15, .7, d, M.city, x + w / 2, h, z);
    cyl(.7, .7, 1.4, M.city, x - 2, h, z - 1);
    for (let f = 0; f * 3 + 2.4 < h; f++) for (let i = 0; i < 3; i++) if ((i + f + n) % 3) {
      const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.1), lit); q.position.set(x - 2.6 + i * 2.6, f * 3 + 1.8, z + d / 2 + .02); scene.add(q);
    }
  });
}
/* coconut palm and tulsi */
{
  let x = -7.2, y = 0;
  for (let i = 0; i < 9; i++) { cyl(.13, .16, .75, M.trunk, x, y, -4.6, scene, 8); y += .7; x += .02 * i; }
  for (let i = 0; i < 10; i++) {
    const leaf = new THREE.Group(); leaf.position.set(x, y, -4.6); leaf.rotation.y = i / 10 * Math.PI * 2;
    for (let j = 0; j < 5; j++) { const l = box(.5 - j * .07, .04, .62, i % 2 ? M.leaf : M.leaf2, 0, .28 - j * j * .11, .3 + j * .52, leaf); l.rotation.x = .1 + j * .22; }
    scene.add(leaf);
  }
  box(.8, .7, .8, M.band, 4.2, 0, 7); box(.95, .1, .95, M.wall, 4.2, .7, 7);
  const t = new THREE.Mesh(new THREE.IcosahedronGeometry(.42, 1), M.leaf); t.position.set(4.2, 1.2, 7); t.castShadow = true; scene.add(t);
}

/* ---------- the house: 12 m x 10 m, two floors, concrete slab roof ---------- */
{
  box(12, 6.2, 10, M.wall, 0, 0, 0);
  box(12.5, .2, 10.5, M.slab, 0, 3.05, 0);
  box(12.3, .2, 10.3, M.slab, 0, R - .2, 0);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(11.7, 9.7), M.roof); top.rotation.x = -Math.PI / 2; top.position.y = R + .005; top.receiveShadow = true; scene.add(top);
  // parapet wall round the roof
  [[12.3, .15, 0, 5.07], [12.3, .15, 0, -5.07]].forEach(([w, d, x, z]) => { box(w, .85, d, M.wall, x, R, z); box(w + .1, .08, d + .12, M.band, x, R + .85, z); });
  [6.07, -6.07].forEach(x => { box(.15, .85, 10, M.wall, x, R, 0); box(.27, .08, 10.2, M.band, x, R + .85, 0); });
  // stair room on the roof
  box(3, 2.4, 2.7, M.wall, 4.2, R, -3.5); box(3.4, .15, 3.1, M.slab, 4.2, R + 2.4, -3.5); box(.9, 1.95, .06, M.wood, 3.6, R, -2.14);
  // windows with sunshades (chajja)
  const win = (x, y, z, w, h, side) => {
    const g = new THREE.Group(); g.position.set(x, y, z); if (side) g.rotation.y = Math.PI / 2;
    box(w + .16, h + .16, .06, M.white, 0, -.08, 0, g); box(w, h, .08, lit, 0, 0, .01, g);
    box(.05, h, .1, M.white, 0, 0, .02, g); box(w + .5, .09, .6, M.slab, 0, h + .16, .28, g); scene.add(g);
  };
  win(-3.8, 1, 5, 1.7, 1.3); win(3.6, 1, 5, 1.7, 1.3); win(-3.8, 4.1, 5, 1.7, 1.3); win(3.9, 4.1, 5, 1.5, 1.3);
  win(6, 1, -3.4, 1.4, 1.3, true); win(6, 4.1, -3.4, 1.4, 1.3, true); win(6, 4.1, 3.6, 1.2, 1.3, true);
  box(1.2, 2.2, .1, M.wood, -.2, .1, 5.02); box(2.4, .12, 1.2, M.slab, -.2, 2.5, 5.6); box(2, .1, 1.2, M.slab, -.2, 0, 5.6);
  // balcony
  box(3.2, .16, 1.2, M.slab, 0, 3.08, 5.7); box(1.3, 2.1, .08, lit, 0, 3.25, 5.02);
  for (let i = 0; i < 15; i++) box(.04, .85, .04, M.dark, -1.5 + i * .214, 3.24, 6.24);
  box(3.1, .06, .07, M.dark, 0, 4.08, 6.24);
}
/* black water tank on its stand */
{
  box(1.7, .5, 1.7, M.wall2, -4.7, R, -3.4);
  cyl(.75, .75, 1.25, M.tank, -4.7, R + .5, -3.4, scene, 28); cyl(.3, .72, .28, M.tank, -4.7, R + 1.75, -3.4, scene, 28); cyl(.22, .22, .1, M.tank, -4.7, R + 2.03, -3.4);
  for (let i = 0; i < 4; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(.755, .025, 6, 30), M.tank); r.rotation.x = Math.PI / 2; r.position.set(-4.7, R + .7 + i * .27, -3.4); scene.add(r); }
  cyl(.04, .04, 1.2, M.pipe, -5.7, R, -3.4);
}
scene.traverse(o => { if (o.isMesh && (o.material === M.city || o.material === lit)) o.castShadow = false; });
join(scene, scene.children.filter(o => o.isMesh || o.isGroup));
/* everyday things that get cleared off the roof */
const clutter = new THREE.Group(); scene.add(clutter);
{
  box(.06, 1.7, .06, M.dark, -3.4, R, 1.4, clutter); box(.06, 1.7, .06, M.dark, 2.4, R, 1.4, clutter); box(5.8, .02, .02, M.dark, -.5, R + 1.62, 1.4, clutter);
  [[0xc7502a, -2.5, .9], [0xf0e6d8, -1.3, 1.1], [0x2f6f8f, 0, .8], [0xe0a030, 1.2, 1]].forEach(([c, x, h]) => box(.85, h, .03, std(c, { side: 2 }), x, R + 1.62 - h, 1.4, clutter));
  [[-1, 3.7], [-.3, 3.9], [.5, 3.6]].forEach(([x, z]) => { cyl(.24, .17, .36, M.band, x, R, z, clutter); const l = new THREE.Mesh(new THREE.IcosahedronGeometry(.3, 0), M.leaf2); l.position.set(x, R + .55, z); l.castShadow = true; clutter.add(l); });
}
join(clutter, [...clutter.children]);

/* ---------- the solar system ---------- */
const TILT = 14 * Math.PI / 180, PW = 1.134, PL = 2.278, PITCH = 1.165, COLS = 5, X0 = -.1, ROWS = [2.5, -.75], HC = R + 1.02;
const LEGX = [-2.65, -.95, .75, 2.45], LEGZ = .82;
const legs = [], blocks = [], marks = [], rafters = [], purlins = [], panels = [], ghosts = [];
const cell = tex(256, 512, (g, w, h) => {
  g.fillStyle = '#0a1a33'; g.fillRect(0, 0, w, h);
  const cw = w / 6, ch = h / 12;
  for (let i = 0; i < 6; i++) for (let j = 0; j < 12; j++) {
    const q = g.createLinearGradient(i * cw, j * ch, (i + 1) * cw, (j + 1) * ch); q.addColorStop(0, '#16325c'); q.addColorStop(1, '#0d2143');
    g.fillStyle = q; g.fillRect(i * cw + 1.5, j * ch + 1.5, cw - 3, ch - 3);
  }
  g.strokeStyle = 'rgba(190,210,235,.28)'; g.lineWidth = 1;
  for (let i = 0; i < 6; i++) for (let k = 1; k < 4; k++) { g.beginPath(); g.moveTo((i + k / 4) * cw, 0); g.lineTo((i + k / 4) * cw, h); g.stroke(); }
  g.fillStyle = '#c8d3de'; g.fillRect(0, h / 2 - 1.5, w, 3);
});
const glass = new THREE.MeshStandardMaterial({ map: cell, roughness: .16, metalness: .35, emissive: 0x2f6fd0, emissiveIntensity: 0, envMapIntensity: 1.7 });
const ghostMat = new THREE.LineBasicMaterial({ color: RUST, transparent: true, toneMapped: false });
const ghostFill = glowMat(RUST, .16);
const markMat = glowMat(0xffffff, .95);
ROWS.forEach((zc, r) => {
  LEGX.forEach((x, i) => {
    [LEGZ, -LEGZ].forEach((dz, k) => {
      const n = r * 8 + i * 2 + k, h = HC - R - dz * Math.tan(TILT) - .16, z = zc + dz;
      const b = box(.5, .28, .5, M.concrete, x, R, z); b.userData = { n, y: b.position.y }; blocks.push(b);
      const lg = new THREE.Group(); lg.position.set(x, R + .28, z); lg.userData.n = n; scene.add(lg);
      box(.08, h - .28, .08, M.steel, 0, 0, 0, lg); box(.24, .025, .24, M.steel, 0, 0, 0, lg);
      [[.08, .08], [-.08, .08], [.08, -.08], [-.08, -.08]].forEach(([a, c]) => cyl(.016, .016, .07, M.dark, a, .02, c, lg, 6));
      join(lg, [...lg.children]);
      legs.push(lg);
      const m = new THREE.Group(); m.position.set(x, R + .02, z); m.userData.n = n; scene.add(m);
      [Math.PI / 4, -Math.PI / 4].forEach(a => { const c = new THREE.Mesh(new THREE.BoxGeometry(.5, .012, .05), markMat); c.rotation.y = a; m.add(c); });
      const ring = new THREE.Mesh(new THREE.RingGeometry(.32, .36, 32), markMat); ring.rotation.x = -Math.PI / 2; m.add(ring);
      marks.push(m);
    });
  });
  const g = new THREE.Group(); g.position.set(X0, HC, zc); g.rotation.x = TILT; scene.add(g);
  LEGX.forEach(x => rafters.push(box(.06, .08, PL - .1, M.steel, x - X0, -.2, 0, g)));
  [.62, -.62].forEach(z => purlins.push(box(COLS * PITCH + .1, .06, .06, M.steel, 0, -.12, z, g)));
  for (let i = 0; i < COLS; i++) {
    const x = (i - (COLS - 1) / 2) * PITCH, pn = new THREE.Group();
    box(PW, .04, PL, M.frame, 0, -.04, 0, pn);
    const f = new THREE.Mesh(new THREE.PlaneGeometry(PW - .05, PL - .05), glass); f.rotation.x = -Math.PI / 2; f.position.y = .004; f.receiveShadow = true; pn.add(f);
    pn.userData = { n: r * COLS + i, x }; g.add(pn); panels.push(pn);
    const gh = new THREE.Group(); gh.position.x = x;
    gh.add(new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(PW, .03, PL)), ghostMat));
    const gf = new THREE.Mesh(new THREE.PlaneGeometry(PW, PL), ghostFill); gf.rotation.x = -Math.PI / 2; gh.add(gf);
    gh.userData.n = r * COLS + i; g.add(gh); ghosts.push(gh);
  }
});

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
const strings = ROWS.map(z => run([[-3, HC - .1, z], [3.05, HC - .1, z], [3.05, R + .07, z], [3.9, R + .07, z], [3.9, R + .07, 1.5]], .03, M.tank));
const dc = run([[3.9, R + .07, 1.5], [5.85, R + .07, 1.5], [5.85, OVER, 1.5], [W + .14, OVER, 1.5], [W + .14, 2.2, 1.5]], .05, M.pipe);
const dc2 = run([[W + .1, 1.85, 1.3], [W + .1, 1.85, .95]], .04, M.pipe);
const ac = run([[W + .1, 1.85, .25], [W + .1, 1.85, -.1]], .04, M.pipe);
const ac2 = run([[W + .1, 1.85, -.5], [W + .1, 1.85, -1.1]], .04, M.pipe);
const service = run([[W + .08, 2.1, -1.35], [W + .08, 5.3, -1.35], [W + .3, 5.35, -1.3], [8.4, 5.55, .6], [11.6, 6.35, 3.2]], .025, M.tank);
const eLA = run([[5.45, R + 2.56, -2.3], [5.82, R + 2.56, -2.3], [5.82, OVER, -2.3], [W + .1, OVER, -2.3], [W + .1, .05, -2.3], [8.4, .05, -2.9]], .035, M.copper);
const eInv = run([[W + .1, 1.5, .6], [W + .1, .05, .6], [8.4, .05, .1]], .03, M.earth);
const ePan = run([[2.5, R + .33, 3.3], [4.6, R + .05, 3.3], [5.85, R + .05, 2.4], [5.85, OVER, 2.4], [W + .1, OVER, 2.4], [W + .1, .05, 2.4], [8.4, .05, 3.1]], .03, M.earth);
const pits = [-2.9, .1, 3.1].map(z => { const g = new THREE.Group(); g.position.set(8.4, 0, z); box(.7, .14, .7, M.concrete, 0, 0, 0, g); cyl(.2, .2, .05, M.dark, 0, .14, 0, g); scene.add(g); return g; });
const mast = new THREE.Group(); mast.position.set(5.3, R + 2.55, -2.35); scene.add(mast);
cyl(.035, .05, 2.4, M.steel, 0, 0, 0, mast, 10); cyl(.002, .035, .45, M.copper, 0, 2.4, 0, mast, 10); cyl(.18, .2, .06, M.steel, 0, 0, 0, mast);

/* electricity pole */
cyl(.11, .16, 7.2, M.slab, 11.6, 0, 3.2, scene, 10); box(.1, .1, 1.8, M.dark, 11.6, 6.5, 3.2);
[2.4, 4].forEach(z => { const l = run([[11.6, 6.65, z], [11.6, 6.3, z + 9], [11.6, 6.65, z + 18]], .015, M.tank); l.grow(1); const k = run([[11.6, 6.65, z], [11.6, 6.3, z - 9], [11.6, 6.65, z - 18]], .015, M.tank); k.grow(1); });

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

/* ---------- motion-graphic layers ---------- */
/* roof measuring lines */
const dims = [];
{
  const dm = glowMat(RUST, 1);
  [[11.4, 0, 0, 4.6], [9.2, Math.PI / 2, 5.6, 0], [11.4, Math.PI, 0, -4.6], [9.2, -Math.PI / 2, -5.6, 0]].forEach(([len, ry, x, z]) => {
    const g = new THREE.Group(); g.position.set(x, R + .06, z); g.rotation.y = ry; scene.add(g);
    const l = new THREE.Mesh(new THREE.BoxGeometry(len, .025, .06), dm); g.add(l);
    [-1, 1].forEach(s => { const e = new THREE.Mesh(new THREE.BoxGeometry(.06, .025, .5), dm); e.position.x = s * len / 2; g.add(e); });
    for (let i = 1; i < len; i++) { const e = new THREE.Mesh(new THREE.BoxGeometry(.03, .02, .22), dm); e.position.set(-len / 2 + i, 0, 0); g.add(e); }
    dims.push(g);
  });
  dims.mat = dm;
}
const sweepTex = tex(8, 128, (g, w, h) => { const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(255,255,255,0)'); q.addColorStop(.85, 'rgba(255,255,255,.55)'); q.addColorStop(1, '#fff'); g.fillStyle = q; g.fillRect(0, 0, w, h); });
const sweepMat = glowMat(RUST, .5); sweepMat.map = sweepTex; sweepMat.side = THREE.DoubleSide;
const sweep = new THREE.Mesh(new THREE.PlaneGeometry(9.6, 2.4), sweepMat); sweep.rotation.set(-Math.PI / 2, 0, -Math.PI / 2, 'XYZ'); scene.add(sweep);
const shadeMat = glowMat(0xff4d2e, .34);
const shade = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.5), shadeMat); shade.rotation.x = -Math.PI / 2; shade.position.set(-4.15, R + .03, -3.45); scene.add(shade);

/* the sun and its path across the day */
const sunDir = d => { const a = Math.PI * d; return new THREE.Vector3(Math.cos(a), Math.sin(a) * .95, .5).normalize(); };
const sun = new THREE.DirectionalLight(0xfff0dc, 3); sun.castShadow = true;
sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 5, far: 75 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
sun.target.position.set(0, 4, 0); scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0x9fc0dc, 0x3a2a20, .8); scene.add(hemi);
const halo = tex(256, 256, (g, w) => { const q = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); q.addColorStop(0, '#fff6e6'); q.addColorStop(.16, '#ffd9a6'); q.addColorStop(.2, 'rgba(255,150,80,.55)'); q.addColorStop(1, 'rgba(240,110,50,0)'); g.fillStyle = q; g.fillRect(0, 0, w, w); });
const sunBall = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, fog: false, toneMapped: false })); scene.add(sunBall);
const ARC = 9.5, arcC = new THREE.Vector3(0, R - 1, 0);
const arcPts = []; for (let i = 0; i <= 80; i++) arcPts.push(sunDir(.06 + .88 * i / 80).multiplyScalar(ARC).add(arcC));
const arcLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints(arcPts), new THREE.LineDashedMaterial({ color: 0xffb27a, dashSize: .3, gapSize: .2, transparent: true, toneMapped: false })); arcLine.computeLineDistances(); scene.add(arcLine);

/* floating papers: electricity bill, approvals, bank passbook */
const paper = draw => {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 4.4), new THREE.MeshBasicMaterial({ map: tex(660, 880, (g, w, h) => {
    g.beginPath(); g.roundRect(0, 0, w, h, 44); g.clip(); g.fillStyle = '#f7f1e8'; g.fillRect(0, 0, w, h); draw(g, w, h);
  }), transparent: true, toneMapped: false, fog: false })); scene.add(m); return m;
};
const lines = (g, y, n, w = 420) => { g.fillStyle = '#cfc4b5'; for (let i = 0; i < n; i++) { g.beginPath(); g.roundRect(60, y + i * 44, i % 2 ? w * .7 : w, 16, 8); g.fill(); } };
const bill = paper((g, w) => {
  g.fillStyle = '#B7410E'; g.fillRect(0, 0, w, 170); g.fillStyle = '#fff'; g.font = '700 110px Mukta, sans-serif'; g.fillText('₹', 60, 126);
  g.beginPath(); g.moveTo(560, 30); g.lineTo(505, 98); g.lineTo(545, 98); g.lineTo(525, 146); g.lineTo(590, 74); g.lineTo(550, 74); g.closePath(); g.fill(); lines(g, 220, 3);
});
const bars = [.5, .62, .85, 1, .9, .7].map((h, i) => { const b = new THREE.Mesh(new THREE.PlaneGeometry(.32, 1.7).translate(0, .85, 0), glowMat(i === 3 ? 0xd2551c : 0x33434f)); b.material.fog = false; b.position.set(-1.12 + i * .45, -1.9, .02); b.userData.h = h; bill.add(b); return b; });
const scan = new THREE.Mesh(new THREE.PlaneGeometry(3.6, .07), glowMat(0xff7a35)); scan.material.fog = false; scan.position.z = .04; bill.add(scan);
const form = paper((g, w) => {
  g.fillStyle = '#010B13'; g.fillRect(0, 0, w, 150); g.fillStyle = '#F07A3E'; g.beginPath(); g.arc(100, 75, 34, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(165, 62, 300, 24);
  [250, 440, 630].forEach(y => { g.strokeStyle = '#b9ad9d'; g.lineWidth = 7; g.beginPath(); g.roundRect(60, y, 100, 100, 22); g.stroke(); g.fillStyle = '#cfc4b5'; g.beginPath(); g.roundRect(205, y + 18, 360, 18, 9); g.roundRect(205, y + 60, 240, 18, 9); g.fill(); });
});
const tickTex = (c, bg) => tex(128, 128, g => { if (bg) { g.fillStyle = bg; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill(); } g.strokeStyle = c; g.lineWidth = 17; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(36, 66); g.lineTo(56, 88); g.lineTo(94, 42); g.stroke(); });
const okTex = tickTex('#fff', '#2f9d62');
const ticks = [250, 440, 630].map(y => { const m = new THREE.Mesh(new THREE.PlaneGeometry(.62, .62), new THREE.MeshBasicMaterial({ map: okTex, transparent: true, toneMapped: false, fog: false })); m.position.set(-1.65 + 110 / 200, 2.2 - (y + 50) / 200, .03); form.add(m); return m; });
const bank = paper((g, w) => { g.fillStyle = '#17415c'; g.fillRect(0, 0, w, 880); g.fillStyle = '#F3EFEA'; g.textAlign = 'center'; g.font = '700 330px Mukta, sans-serif'; g.fillText('₹', w / 2, 500); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.roundRect(130, 620, 400, 20, 10); g.roundRect(200, 675, 260, 20, 10); g.fill(); });
const bankTick = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: okTex, transparent: true, toneMapped: false, fog: false })); bankTick.position.set(1.4, 1.9, .05); bank.add(bankTick);
const coinTex = tex(128, 128, g => { g.fillStyle = '#f2b23c'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#a96a10'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 52, 0, 7); g.stroke(); g.fillStyle = '#8a530a'; g.font = '700 84px Mukta, sans-serif'; g.textAlign = 'center'; g.fillText('₹', 64, 93); });
const coinFace = new THREE.MeshStandardMaterial({ map: coinTex, metalness: .4, roughness: .35, emissive: 0x7a4a08, emissiveIntensity: .7 }), coinSide = std(0xd9962a, { metalness: .6, roughness: .3 });
const coins = Array.from({ length: 9 }, () => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .09, 32), [coinSide, coinFace, coinFace]); scene.add(c); return c; });
const rowTicks = ROWS.map(z => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: okTex, transparent: true, depthTest: false, toneMapped: false })); s.position.set(X0, HC + 1.3, z); scene.add(s); return s; });

/* power pulses */
const dot = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending }));
const pulses = (path, n, speed, size) => { const a = Array.from({ length: n }, () => { const s = dot.clone(); scene.add(s); return s; }); return (on, time) => a.forEach((s, i) => { s.visible = on > .02; if (!s.visible) return; const u = ((time * speed / path.getLength()) + i / n) % 1; s.position.copy(path.getPointAt(u)); s.scale.setScalar(size * on); }); };
const flow = [...strings.map(s => pulses(s.path, 5, 2.4, .5)), pulses(dc.path, 6, 2.4, .62), pulses(service.path, 7, 2.4, .62)];
const surge = pulses(eLA.path, 9, 9, .8);
const rays = Array.from({ length: 26 }, (_, i) => { const s = dot.clone(); scene.add(s); s.userData = { x: (i * 37 % 100) / 100, z: i % 2, o: (i * 61 % 100) / 100 }; return s; });
/* lightning bolt */
const bolt = new THREE.Group(); scene.add(bolt);
const boltMat = glowMat(0xcfe6ff, 1); boltMat.fog = false;
{
  const tip = new THREE.Vector3(5.3, R + 5.4, -2.35), pts = [tip]; const off = [0, .5, -.35, .7, .1, .9, .3];
  for (let i = 1; i < 7; i++) pts.push(new THREE.Vector3(tip.x + off[i], tip.y + i * 1.1, tip.z - off[(i + 2) % 7]));
  for (let i = 0; i < 6; i++) { const a = pts[i], b = pts[i + 1], d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(.045, .03, d.length(), 6), boltMat); m.position.copy(a).addScaledVector(d, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); bolt.add(m); }
}

/* ---------- people ---------- */
const person = (vest, stops, from, to) => {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body); scene.add(g);
  const cap = (r, l, m, x, y, z, par) => { const o = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 4, 10), m); o.position.set(x, y, z); o.castShadow = true; par.add(o); return o; };
  const limb = (x, y, r, l, m) => { const h = new THREE.Group(); h.position.set(x, y, 0); body.add(h); cap(r, l, m, 0, -l / 2, 0, h); return h; };
  cap(.19, .38, vest, 0, 1.18, 0, body); const belt = cyl(.2, .2, .06, M.white, 0, 1.13, 0, body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(.135, 16, 12), M.skin); head.position.y = 1.68; head.castShadow = true; body.add(head);
  const hat = new THREE.Mesh(new THREE.SphereGeometry(.165, 18, 9, 0, 7, 0, Math.PI / 2), M.hat); hat.position.y = 1.71; hat.castShadow = true; body.add(hat); cyl(.21, .21, .02, M.hat, 0, 1.7, .03, body);
  const L = limb(-.1, .82, .085, .66, M.navy), Q = limb(.1, .82, .085, .66, M.navy), A = limb(-.26, 1.42, .06, .5, vest), B = limb(.26, 1.42, .06, .5, vest);
  belt.castShadow = false;
  return time => {
    const vis = Math.min(back(p(from, from + .15)), 1 - p(to - .12, to)); show(g, vis); if (!g.visible) return;
    let i = 0; while (i < stops.length - 2 && T > stops[i + 1][0]) i++;
    const a = stops[i], b = stops[i + 1], t = io(clamp((T - a[0]) / (b[0] - a[0])));
    g.position.set(mix(a[1], b[1], t), a[3], mix(a[2], b[2], t));
    const dx = b[1] - a[1], dz = b[2] - a[2], dist = Math.hypot(dx, dz), moving = dist > .1 && t > .01 && t < .99;
    g.rotation.y = moving ? Math.atan2(dx, dz) : (t > .5 ? b[4] : a[4]);
    const sw = moving ? Math.sin(t * dist * 5) * .55 : 0, work = moving || reduce ? 0 : Math.sin(time * 4) * .14;
    L.rotation.x = sw; Q.rotation.x = -sw; A.rotation.x = moving ? -sw : -.95 + work; B.rotation.x = moving ? sw : -.95 - work;
    body.rotation.x = moving ? 0 : .12;
  };
};
/* stops: [T, x, z, floor height, facing] */
const PI = Math.PI;
const crew = [
  person(M.navy, [[2, 1.2, -1.2, R, 0], [2.25, 1.2, -1.2, R, 0], [2.5, -3.6, 3.6, R, 2.4], [2.65, -3.6, 3.6, R, 2.4], [2.9, 4.5, 3.4, R, -2.2], [3.9, 4.5, 3.4, R, -2.2]], 2.02, 3.95),
  person(M.vest, [[5, -3.9, .9, R, 1.6], [5.35, -3.9, .9, R, 1.6], [5.75, 1.6, .9, R, 0], [6.2, 3.4, 3.6, R, -1.6], [6.8, 3.4, 1.7, R, -1.6], [7.2, 3.4, 1.7, R, -1.6], [7.6, -3.7, 3.2, R, 1.6], [8.1, -3.7, 2.4, R, 1.6], [8.5, -3.7, 2.4, R, 1.6], [8.7, -3.7, -.6, R, 1.6], [9.1, 3.9, 2.7, R, PI], [9.6, 4.6, 2.2, R, PI]], 5.02, 9.95),
  person(M.vest, [[5, 3.9, 4.2, R, -1.6], [5.3, 3.9, 4.2, R, -1.6], [5.7, -2, 4.3, R, PI], [6.2, -3.8, 1.6, R, 1.6], [6.8, -3.8, -.4, R, 1.6], [7.3, -3.8, -.4, R, 1.6], [7.6, 3.5, .5, R, -1.9], [8.1, 3.5, 2.6, R, -1.6], [8.5, 3.5, 2.6, R, -1.6], [8.7, 3.5, -.6, R, -1.6], [9.6, 3.5, -.6, R, -1]], 5.1, 9.95),
  person(M.vest, [[10, 8.6, 3.6, 0, -1.6], [10.25, 7.1, 1.5, 0, -PI / 2], [10.5, 7.1, .6, 0, -PI / 2], [10.8, 7.1, -.3, 0, -PI / 2], [11.1, 7.6, -.8, 0, .4], [11.5, 7.6, -.8, 0, .4]], 10.02, 11.95),
  person(M.navy, [[12, -4.2, 2.4, R, 1.6], [12.2, -4.2, 2.4, R, 1.6], [12.6, -.2, .85, R, 0], [12.9, 3.7, .8, R, -1.6]], 12.02, 12.98),
  person(M.navy, [[13, 7.2, -1.35, 0, -PI / 2], [13.9, 7.2, -1.35, 0, -PI / 2]], 13.05, 13.95)
];

/* ---------- labels that point at things ---------- */
const labels = [...labelBox.children].map(el => ({ el, a: +el.dataset.a, b: +el.dataset.b, v: new THREE.Vector3(...el.dataset.at.split(',').map(Number)) }));

/* ---------- camera: [target x, y, z, angle from south, height angle, distance] per stage ---------- */
const CAM = [
  [0, 3.6, 0, 36, 16, 31], [0, 6.4, 0, 26, 9, 29], [0, 7.4, 0, 14, 34, 26], [0, 6.6, -.3, -6, 60, 20], [0, 6.8, 0, 40, 12, 29],
  [0, 6.5, .6, 28, 40, 18], [.6, 6.7, 1.6, 42, 24, 11.5], [.4, 7.1, 1, 52, 17, 13.5], [0, 7.1, 1, 16, 31, 17],
  [4.2, 6, 1.4, 58, 30, 14], [6.1, 2, .4, 74, 8, 7.8], [3.6, 7, -.6, 45, 11, 28], [0, 7, .8, -22, 33, 16], [3.6, 4.2, 1.4, 46, 18, 31], [0, 6.7, 0, 28, 13, 31]
];
const look = new THREE.Vector3(), pos = new THREE.Vector3();
let vw = 0, vh = 0, wide = true, far = 1;
function resize() {
  vw = stage.clientWidth; vh = stage.clientHeight; wide = vw > 900;
  renderer.setSize(vw, vh, false);
  camera.aspect = vw / vh;
  const usable = wide ? vw * .68 / vh : vw / (vh * .66);
  far = clamp(1.2 / usable, .98, 2.1);
  // keep the house clear of the text: beside it on wide screens, above it on phones
  camera.setViewOffset(vw, vh, wide ? -vw * .16 : 0, wide ? 0 : vh * .15, vw, vh);
  camera.updateProjectionMatrix();
}
function aim(time) {
  const i = clamp(Math.floor(T), 0, CAM.length - 1), l = T - i, a = CAM[Math.max(0, i - 1)], b = CAM[i], t = io(clamp(l / .5));
  const k = a.map((v, n) => mix(v, b[n], t));
  const az = (k[3] + (l - .5) * 7 * t + (reduce ? 0 : Math.sin(time * .22) * 1.4)) * PI / 180, el = k[4] * PI / 180, d = k[5] * (k[5] < 9 ? mix(1, far, .6) : far);
  look.set(k[0], k[1], k[2]);
  pos.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(look);
  camera.position.copy(pos); camera.lookAt(look);
  scene.fog.near = d + 8; scene.fog.far = d + 52;
}

/* ---------- place everything for the current T ---------- */
const face = (o, s, x, y, z, time) => { show(o, s); if (!o.visible) return; o.position.set(x, y + (reduce ? 0 : Math.sin(time * 1.1) * .08), z); o.quaternion.copy(camera.quaternion); o.rotateY((1 - s) * -1.6 + (reduce ? 0 : Math.sin(time * .7) * .06)); };
const st = (n, count, a, b, len) => p(a + (b - a - len) * n / Math.max(1, count - 1), a + (b - a - len) * n / Math.max(1, count - 1) + len);
function update(time) {
  aim(time);
  // time of day
  const survey = during(2.12, 3.12, .16);
  let day = .3;
  day = mix(day, .12, io(p(2, 2.2))); day = mix(day, .88, p(2.25, 2.95)); day = mix(day, .36, io(p(2.98, 3.25))); day = mix(day, .44, p(12.9, 13.3)); day = mix(day, .93, io(p(14.05, 14.7)));
  const dir = sunDir(day), dusk = io(p(14.1, 14.7)), low = clamp((dir.y - .1) / .5);
  sun.position.copy(dir).multiplyScalar(40).add(sun.target.position);
  sun.intensity = mix(1.5, 3.3, low) * mix(1, .62, dusk);
  sun.color.setHSL(mix(.055, .095, low), mix(.95, .55, low), mix(.66, .92, low));
  hemi.intensity = mix(.85, .42, dusk);
  lit.emissiveIntensity = Math.max(.12, 1.1 * io(p(13.45, 13.7)), 1.7 * dusk);
  const sunOn = Math.max(survey, during(13.1, 14.3, .15));
  show(sunBall, sunOn * 3.4); sunBall.position.copy(dir).multiplyScalar(ARC).add(arcC);
  arcLine.visible = survey > .01; arcLine.material.opacity = survey * .8;

  // 1 bill
  const b1 = back(p(1.08, 1.35)) * (1 - io(p(1.86, 2.02)));
  face(bill, b1, 0, 10.4, 0, time);
  bars.forEach((b, i) => b.scale.y = Math.max(.01, b.userData.h * out(p(1.25 + i * .04, 1.5 + i * .04))));
  const sc = p(1.5, 1.84); scan.visible = sc > 0 && sc < 1; scan.position.y = 1.9 - sc * 3.9;
  // 2 survey
  dims.forEach((d, i) => { const s = out(p(2.12 + i * .08, 2.3 + i * .08)); d.visible = s > 0 && T < 3.95; d.scale.x = Math.max(s, .001); });
  dims.mat.opacity = 1 - p(3.75, 3.95);
  const sw = p(2.45, 2.95), sd = p(12.15, 12.7);
  sweep.visible = (sw > 0 && sw < 1) || (sd > 0 && sd < 1);
  if (sweep.visible) { const s = sw > 0 && sw < 1 ? sw : sd; sweep.position.set(mix(-5, 4.6, s), sd > 0 ? HC + .55 : R + .09, 0); sweepMat.opacity = .55 * Math.sin(s * PI); }
  // 3 design
  shade.visible = T > 3.1 && T < 3.97; shadeMat.opacity = .38 * during(3.12, 3.95) * (reduce ? 1 : .8 + .2 * Math.sin(time * 3));
  ghosts.forEach(g => { const s = back(st(g.userData.n, 10, 3.25, 3.75, .16)); g.visible = s > .01 && T < 5; if (g.visible) { g.scale.setScalar(s); g.position.y = (1 - s) * 1.2; } });
  ghostMat.opacity = 1 - p(4.6, 4.95); ghostFill.opacity = .18 * (1 - p(4.6, 4.95));
  // 4 approvals
  face(form, back(p(4.08, 4.35)) * (1 - io(p(4.86, 5.02))), 0, 10.5, 0, time);
  ticks.forEach((t, i) => show(t, back(p(4.38 + i * .13, 4.48 + i * .13))));
  // 5 clear and mark the roof
  const cl = io(p(5.08, 5.36)); clutter.visible = cl < 1; clutter.scale.setScalar(Math.max(.001, 1 - cl * .5)); clutter.position.set(cl * 4, cl * 3 + R * cl * .5, 0);
  if (cl > .6) clutter.scale.setScalar(Math.max(.001, .7 * (1 - (cl - .6) / .4)));
  marks.forEach(m => { const s = back(st(m.userData.n, 16, 5.36, 5.85, .12)) * (1 - st(m.userData.n, 16, 6.15, 6.85, .2)); show(m, s); });
  // 6 blocks
  blocks.forEach(b => { const t = st(b.userData.n, 16, 6.1, 6.8, .2); b.visible = t > 0; const f = t < .7 ? 1 - (t / .7) ** 2 : 0; b.position.y = b.userData.y + f * 3.2; b.scale.y = t > .7 ? 1 - Math.sin((t - .7) / .3 * PI) * .12 : 1; });
  // 7 steel
  legs.forEach(l => { const t = out(st(l.userData.n, 16, 7.08, 7.45, .14)); l.visible = t > 0; l.scale.y = Math.max(.001, t); });
  rafters.forEach((r, i) => { const t = out(st(i, 8, 7.4, 7.65, .12)); r.visible = t > 0; r.position.y = -.16 + (1 - t) * 1.6; r.scale.z = Math.max(.001, t); });
  purlins.forEach((r, i) => { const t = out(st(i, 4, 7.6, 7.85, .12)); r.visible = t > 0; r.scale.x = Math.max(.001, t); r.position.x = (1 - t) * -2.9; });
  // 8 panels
  panels.forEach(q => { const t = st(q.userData.n, 10, 8.08, 8.88, .22); q.visible = t > 0; const e = io(t), u = 1 - e; q.position.set(q.userData.x + u * 5.5, u * 2.4 + Math.sin(e * PI) * 1.5, u * 4.5); q.rotation.set(u * .9, u * -.7, u * -.35); q.scale.setScalar(mix(.5, 1, out(clamp(t * 2.5)))); });
  // 9 wiring
  strings.forEach((s, i) => s.grow(io(p(9.1 + i * .1, 9.42 + i * .1)))); dc.grow(io(p(9.5, 9.9)));
  // 10 inverter and protection boxes
  show(dcdb, back(p(10.12, 10.28))); show(inverter, back(p(10.32, 10.5))); show(acdb, back(p(10.54, 10.68)));
  dc2.grow(p(10.5, 10.6)); ac.grow(p(10.68, 10.76)); ac2.grow(p(10.76, 10.88)); inverter.userData.s.visible = T > 10.8;
  service.grow(1);
  // 11 earthing
  mast.visible = T > 11.08; mast.scale.y = Math.max(.001, out(p(11.08, 11.26)));
  eLA.grow(io(p(11.24, 11.5))); eInv.grow(io(p(11.32, 11.5))); ePan.grow(io(p(11.2, 11.5)));
  pits.forEach((q, i) => show(q, back(p(11.14 + i * .05, 11.26 + i * .05))));
  const bo = p(11.62, 11.86); bolt.visible = bo > 0 && bo < 1; boltMat.opacity = Math.sin(bo * PI) * .95;
  // 12 checks
  rowTicks.forEach((s, i) => show(s, 1.05 * back(p(12.55 + i * .12, 12.68 + i * .12)) * (1 - p(12.92, 13))));
  // 13 net meter, switch on
  const nm = io(p(13.12, 13.35)); show(oldMeter, 1 - p(13.12, 13.24)); show(netMeter, back(p(13.22, 13.38))); netMeter.rotation.x = (1 - nm) * 1.2;
  const on = p(13.38, 13.5) * (1 - p(14.15, 14.35));
  glass.emissiveIntensity = .3 * on;
  flow.forEach((f, i) => f(reduce ? 0 : on * (i < 2 ? .9 : 1), time)); surge(reduce ? 0 : during(11.68, 11.98, .06), time);
  rays.forEach(s => { s.visible = !reduce && on > .02; if (!s.visible) return; const u = s.userData, k = (time * .32 + u.o) % 1; s.position.copy(sunBall.position); tmp.set(X0 + (u.x - .5) * 5.4, HC, ROWS[u.z]); s.position.lerp(tmp, k); s.scale.setScalar(.45 * on * Math.sin(k * PI)); });
  // 14 subsidy
  face(bank, back(p(14.1, 14.35)), 0, 10.6, 0, time); show(bankTick, back(p(14.72, 14.84)));
  coins.forEach((c, i) => { const t = st(i, 9, 14.28, 14.74, .2); c.visible = t > 0 && t < 1 && bank.visible; if (!c.visible) return; const e = io(t), a = i * 2.4; tmp.set(Math.cos(a) * 6, 4.5 + (i % 3), 2).applyQuaternion(camera.quaternion).add(bank.position); c.position.copy(tmp).lerp(bank.position, e); c.rotation.set(PI / 2 + time * 0, 0, 0); c.quaternion.premultiply(camera.quaternion); c.rotateZ(e * 9 + i); c.scale.setScalar(1 - e * .35); });
  crew.forEach(f => f(time));

  labels.forEach(l => {
    let o = during(l.a, l.b, .06);
    if (o > 0) {
      tmp.copy(l.v).project(camera);
      const x = (tmp.x + 1) / 2 * vw, y = (1 - tmp.y) / 2 * vh;
      const h = l.el.offsetWidth / 2 + 8;
      if (x < h || x > vw - h || y < 110 || y > vh * (wide ? .88 : .62)) o = 0;
      l.el.style.transform = `translate(${x}px,${y}px)`;
    }
    l.el.style.opacity = o;
  });
}
const tmp = new THREE.Vector3();

/* ---------- text cards and progress bar ---------- */
let shown = -1;
function ui() {
  const i = clamp(Math.floor(T), 0, N - 1);
  if (i !== shown) { cards.forEach((c, n) => { c.classList.toggle('on', n === i); c.classList.toggle('past', n < i); }); shown = i; }
  segs.forEach((s, n) => { const [a, b] = STEP_RANGE[n], f = p(a, b); s.style.setProperty('--f', f); s.toggleAttribute('aria-current', f > 0 && f < 1); });
}

/* ---------- scroll and play ---------- */
const span = () => film.offsetHeight - stage.offsetHeight;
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
  if (slow >= 40 && ratio > .9) { ratio = Math.max(.9, ratio * .8); renderer.setPixelRatio(ratio); resize(); slow = 0; }
}
let last = 0, seen = true, first = true;
new IntersectionObserver(e => { seen = e[0].isIntersecting; }).observe(film);
new ResizeObserver(resize).observe(stage);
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
  if (reduce) T = Math.floor(g) + .8; else if (first || Math.abs(g - T) > 3 && !jump) T = g; else T += (g - T) * (1 - Math.exp(-dt * 7));
  update(now / 1000); ui();
  if (Math.abs(T - was) > 1e-4 || first || tick++ % 4 === 0) renderer.shadowMap.needsUpdate = true; renderer.render(scene, camera);
  if (first) { first = false; stage.classList.add('ready'); }
}
document.fonts.ready.then(() => requestAnimationFrame(frame));
