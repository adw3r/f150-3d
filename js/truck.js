// Ford F-150, 14th generation, SuperCrew 5.5-ft box, 4x4. Own procedural model, metres.
// Axes: x forward, y up, z to the right (passenger side). Origin: ground, middle of the wheelbase.
// Fixed points come from Ford's Body Builders Layout Book and 2021 technical specifications:
// wheelbase 3694, front overhang 955, rear overhang 1235, front axle to back of cab 3002, box gap 16,
// body width 2030, bumper width 1970, height 1961, windshield 56.5 deg, box floor 1130 below the roof,
// box 1705 x 1285/1656 x 543, rear frame width 972, rail width 72, frame end 1031 behind the axle, track 1725/1735.
import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, torus, lathe, tube, rod, coil, beam, extrude, f150, merge, mirrorZ, place, clamp, lerp, smooth } from './geo.js';

export const FX = 1.847, RX = -1.847, TF = 0.8625, TR = 0.8675, HUB = 0.395, R0 = 0.408;
const CAB = -1.155, BOX0 = -1.171, BOX1 = -2.995, FLOOR = 0.831, RAIL = 1.360;

/* ---------- body surfaces ----------
   Side, front and plan outlines were measured off published elevation drawings of this truck
   (scaled by the 3694 mm wheelbase) and checked against photographs. */
const ARW = 0.475, ARB = 0.47, ARH = 0.512, ARN = 2.35;            // wheel opening: half width, base, height
export const arch = (x, xc) => { const d = Math.abs(x - xc) / ARW; return d >= 1 ? -9 : ARB + ARH * (1 - d ** ARN) ** (1 / ARN); };
const planX = z => 2.745 - 0.177 * z * z - 0.285 * Math.max(0, (z - 0.55) / 0.4) ** 2.08;
export const planB = z => 2.803 - 0.19 * z * z - 0.27 * Math.max(0, (z - 0.55) / 0.4) ** 2.2;
const planZ = x => { let a = 0, b = 1.3; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; planX(m) > x ? a = m : b = m; } return a; };
const shoulder = x => 1.204 - 0.013 * x;                          // the long crease above the door handles
export function halfW(x, y) {
  const ys = shoulder(x); let w;
  if (y < 1.335) {
    w = 1.002 - 0.050 * smooth(0.74, 0.46, y);                     // lower body tucks in under the door crease
    const mid = smooth(0.742, 0.80, y) * (1 - smooth(ys - 0.10, ys - 0.012, y));
    w -= 0.020 * mid;                                              // hollow between the two creases
    if (y > ys) w -= 0.30 * (y - ys) + 0.35 * (y - ys) ** 2;
  } else {
    const e = 1.335 - ys, d = y - 1.335;
    w = 1.002 - 0.30 * e - 0.35 * e * e - 0.41 * d - 0.03 * d * d;
  }
  if (x > 1.9) { const p = planZ(x), k = 0.03, h = clamp(0.5 + 0.5 * (p - w) / k); w = lerp(p, w, h) - k * h * (1 - h); }
  if (x < -2.6) w -= 0.035 * ((x + 2.6) / 0.4) ** 2;
  return w;
}
const sideN = (s, x, y) => { const h = .003; return [-(halfW(x + h, y) - halfW(x - h, y)) / (2 * h), -(halfW(x, y + h) - halfW(x, y - h)) / (2 * h), s]; };
const archStops = (x0, x1, xc, step = 0.04) => {
  const lo = Math.min(x0, x1), hi = Math.max(x0, x1), s = [lo, hi];
  for (let x = lo; x < hi; x += step) s.push(x);
  for (let k = 0; k <= 10; k++) { const d = ARW * (1 - 0.4 * (k / 10) ** 2.6); s.push(xc + d, xc - d); }
  const a = s.filter(x => x >= lo && x <= hi).sort((p, q) => q - p), o = [a[0]];
  for (const x of a) if (o[o.length - 1] - x > 0.0012) o.push(x);
  o[o.length - 1] = lo;
  return o;
};
const belt = x => 1.335 - 0.083 * smooth(0.36, 0.62, x);          // the step in the front window line
const topO = x => Math.min(1.864, 1.867 - Math.max(0, x - 0.500) * 0.70) - 0.020 * Math.exp(-(((x - 0.50) / 0.07) ** 2));
const topG = x => Math.min(1.808, 1.810 - Math.max(0, x - 0.440) * 0.575) - 0.014 * Math.exp(-(((x - 0.44) / 0.06) ** 2));
const pillarX = y => 0.505 + (1.867 - y) / 0.70;
const backX = y => CAB + 0.010 + 0.075 * smooth(1.30, 1.95, y);

const crispY = (bot, top, v, x) => { // spend rows near the lower crease and the shoulder
  const ys = shoulder(x), K = [0, .10, .16, .20, .26, .5, .72, .80, .86, .90, 1], Y = [bot, lerp(bot, .74, .8), .742, .755, .80, .95, ys - .10, ys - .045, ys - .008, ys + .006, top];
  for (let i = 1; i < Y.length; i++) Y[i] = Math.max(Y[i], bot + i * 1e-4); for (let i = Y.length - 2; i >= 0; i--) Y[i] = Math.min(Y[i], top - (Y.length - 1 - i) * 1e-4);
  let i = 1; while (i < K.length - 1 && v > K[i]) i++; return lerp(Y[i - 1], Y[i], (v - K[i - 1]) / (K[i] - K[i - 1]));
};
const VR = [0, .05, .10, .16, .20, .26, .34, .42, .5, .58, .65, .72, .76, .80, .83, .86, .90, .93, .965, 1];
const side = (s, x0, x1, bot, top, nx, ny, o = {}) => {
  const xs = Array.isArray(nx) ? nx : Array.from({ length: nx + 1 }, (_, i) => lerp(x0, x1, i / nx));
  const a = xs[0], b = xs[xs.length - 1], off = o.off || 0, Yv = (x, v) => o.crisp ? crispY(bot(x), top(x), v, x) : lerp(bot(x), top(x), v);
  return shell((u, v) => { const x = a + (b - a) * u, y = Yv(x, v); return [x, y, s * (halfW(x, y) + off)]; },
    xs.map(x => (x - a) / (b - a)), o.crisp ? VR : ny, { thick: o.thick ?? 0.018, from: [0, 1, 0], nrm: (u, v) => { const x = a + (b - a) * u; return sideN(s, x, Yv(x, v)); } });
};

const cowlX = z => 1.60 - 0.18 * (z / 0.85) ** 2;
const hoodZ = u => 0.845 - 0.135 * u * u;
function hoodP(u, v) {
  const z = v * hoodZ(u), a = Math.abs(v), x = lerp(cowlX(z), planX(Math.abs(z)) - 0.012, u);
  const t = clamp((x - 1.6) / 1.12, 0, 1);
  let y = 1.440 - 0.095 * t * t - 0.040 * t ** 4 - 0.026 * u ** 18;
  y -= 0.040 * a * a + 0.018 * a ** 10;
  y += 0.020 * (1 - smooth(0.60, 0.70, a)) * smooth(0, .08, u) * (1 - smooth(.86, 1, u));   // raised centre with a hard edge
  y -= 0.010 * (1 - smooth(0.34, 0.44, a)) * smooth(.04, .16, u) * (1 - smooth(.80, .97, u));
  return [x, y, z];
}
const hoodEdge = x => { let a = 0, b = 1; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; hoodP(m, 1)[0] < x ? a = m : b = m; } return hoodP(a, 1); };
const front = (s, z0, z1, y0, y1, nz, ny, off = 0, o = {}) => shell((u, v) => {
  const z = lerp(z0, z1, u), y = lerp(y0, y1, v);
  return [(o.plan || planX)(Math.abs(z)) + off - (o.rake ?? 0.04) * (y - 0.9), y, s * z];
}, nz, ny, { thick: o.thick ?? 0.02, from: [0, 1, 0] });

const roofZ = x => 0.728 - 0.063 * smooth(0.40, 0.80, x);
export const roofP = (u, v) => {
  const a = Math.abs(v), x = lerp(0.80 - 0.055 * v * v, -1.085, u);
  const yc = x > 0 ? 1.961 - 0.012 * (x / .32) ** 2 * (x < .32 ? 1 : 0) - (x >= .32 ? .012 + .165 * (x - .32) + .06 * (x - .32) ** 2 : 0) + (x >= .32 ? .0 : 0) : 1.961 - 0.016 * (x / 0.9) ** 2 - 0.05 * smooth(-.94, -1.12, x);
  const ye = 1.868 - 0.010 * smooth(.5, .8, x);
  return [x, ye + (yc - ye) * (1 - a ** 7) ** 0.5, v * roofZ(x)];
};
export const glassP = (v, h, off = 0) => {
  const bx = 1.460 - 0.19 * v * v, by = 1.420 - 0.030 * v * v, bz = 0.800, tx = 0.795 - 0.055 * v * v, ty = 1.880 - 0.022 * v * v, tz = 0.655;
  const bow = Math.sin(h * Math.PI) * 0.018;
  return [lerp(bx, tx, h) + bow * 0.55 + off * 0.55, lerp(by, ty, h) + bow + off, v * lerp(bz, tz, h)];
};

/* ---------- materials ---------- */
export function makeMaterials() {
  const S = o => new THREE.MeshStandardMaterial(o);
  const m = {
    paint: new THREE.MeshPhysicalMaterial({ color: 0x1b4f8f, metalness: 0.55, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 }),
    black: S({ color: 0x101214, roughness: 0.62, metalness: 0.1 }),
    gloss: S({ color: 0x07080a, roughness: 0.16, metalness: 0.4 }),
    trim: S({ color: 0x24272b, roughness: 0.75 }),
    plastic: S({ color: 0x1c1d1f, roughness: 0.62, metalness: 0.05 }),
    bumper: S({ color: 0x18191b, roughness: 0.58, metalness: 0.08 }),
    reflector: S({ color: 0xe9edf1, roughness: 0.16, metalness: 1, envMapIntensity: 1.25, side: THREE.DoubleSide }),
    guide: S({ color: 0xf4f8fb, roughness: 0.25, emissive: 0xeaf4ff, emissiveIntensity: 0.35 }),
    rubber: S({ color: 0x141414, roughness: 0.94 }),
    chrome: S({ color: 0xdfe3e8, roughness: 0.13, metalness: 1 }),
    alu: S({ color: 0xaeb4ba, roughness: 0.36, metalness: 0.9 }),
    cast: S({ color: 0x80868c, roughness: 0.58, metalness: 0.7 }),
    steel: S({ color: 0x4b5057, roughness: 0.5, metalness: 0.75 }),
    frame: S({ color: 0x1c1e21, roughness: 0.55, metalness: 0.5 }),
    rim: S({ color: 0xb9bec4, roughness: 0.28, metalness: 0.95 }),
    rimDark: S({ color: 0x17191c, roughness: 0.4, metalness: 0.7 }),
    barrel: S({ color: 0x3b3f45, roughness: 0.5, metalness: 0.7, side: THREE.DoubleSide }),
    disc: S({ color: 0x9aa0a6, roughness: 0.3, metalness: 1 }),
    caliper: S({ color: 0x5d636a, roughness: 0.5, metalness: 0.6 }),
    spring: S({ color: 0x2f3338, roughness: 0.45, metalness: 0.6 }),
    copper: S({ color: 0x8d5b3c, roughness: 0.45, metalness: 0.8 }),
    heat: S({ color: 0x77706a, roughness: 0.5, metalness: 0.85 }),
    leather: S({ color: 0x4a3a30, roughness: 0.72 }),
    cloth: S({ color: 0x24262a, roughness: 0.9 }),
    carpet: S({ color: 0x1a1b1d, roughness: 1 }),
    liner: S({ color: 0x1b1d1f, roughness: 0.9 }),
    red: S({ color: 0x8e0d12, roughness: 0.2, emissive: 0xff1a1a, emissiveIntensity: 0.25 }),
    amber: S({ color: 0xe06a0c, roughness: 0.3, emissive: 0xff6a00, emissiveIntensity: 0.12 }),
    drl: S({ color: 0xffffff, roughness: 0.3, emissive: 0xeaf4ff, emissiveIntensity: 1.6 }),
    lamp: S({ color: 0xdfe8f2, roughness: 0.08, metalness: 0.3, emissive: 0xf2f7ff, emissiveIntensity: 0.25 }),
    screen: S({ color: 0x0a1420, roughness: 0.2, emissive: 0x3f7fb8, emissiveIntensity: 0.7 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x1c2b30, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.42, envMapIntensity: .8, side: THREE.DoubleSide, depthWrite: false }),
    glassDark: new THREE.MeshPhysicalMaterial({ color: 0x0a1012, roughness: 0.05, transparent: true, opacity: 0.78, envMapIntensity: .55, side: THREE.DoubleSide, depthWrite: false }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.13, envMapIntensity: 1.3, depthWrite: false }),
    orange: S({ color: 0xd8641c, roughness: 0.5 }),
    rope: S({ color: 0x8c2f22, roughness: 0.9 }),
    letters: S({ color: 0xc9cfd6, roughness: 0.25, metalness: 0.9 }),
  };
  for (const k in m) m[k].name = k;
  return m;
}

/* ---------- wheels ---------- */
const cornerP = (a, y, o = 0) => { const w = halfW(-2.859, y), c = Math.cos(a), q = Math.sin(a); return [-3.004 + .145 * (1 - Math.max(c, 0) ** .5) - o * c, y, .795 + (w - .795) * q ** .5 + o * q]; };
function tyre(R, W, chunky) {
  const r = 0.2286 + 0.012, h = W / 2, p = [];                      // 18-inch rim
  const prof = [[r, -h * .80], [r + .02, -h * .93], [lerp(r, R, .45), -h * 1.0], [R - .045, -h * .97], [R - .022, -h * .88], [R - (chunky ? .014 : .007), -h * .55], [R - (chunky ? .014 : .007), h * .55], [R - .022, h * .88], [R - .045, h * .97], [lerp(r, R, .45), h * 1.0], [r + .02, h * .93], [r, h * .80]];
  p.push(lathe(prof, 'z', [0, 0, 0], 56));
  const n = chunky ? 34 : 60, blk = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, step = Math.PI * 2 / n;
    const put = (z, w, len, da, tilt, hgt = chunky ? .017 : .013) => {
      const g = box(hgt, R * step * len, w, [R - hgt / 2 + .001, 0, 0], [tilt, 0, 0]);
      place(g, [0, 0, z], [0, 0, a + da * step]); blk.push(g);
    };
    const q = chunky ? 1.25 : 1;
    put(-h * .78, h * .34, chunky ? .62 : .72, 0, 0, .02 * q); put(h * .78, h * .34, chunky ? .62 : .72, .5, 0, .02 * q);
    put(-h * .30, h * .42, .66, .5, .22); put(h * .30, h * .42, .66, 0, -.22);
    for (const s of [-1, 1]) { const g = box(.05, R * step * .5, .012, [R - .045, 0, s * h * .985]); place(g, [0, 0, 0], [0, 0, a + (s > 0 ? .5 : 0) * step]); blk.push(g); }
  }
  p.push(...blk);
  return merge(p);
}
const RIM = 0.2286;
function rimGeo(style) {                                           // outer face towards +z
  const R = RIM + .006, L = [], B = [];
  const barrel = [[R + .012, -.105], [R + .010, -.095], [R - .012, -.088], [R - .03, -.03], [R - .03, .05], [R - .012, .088], [R + .010, .096], [R + .014, .106], [R + .006, .110], [R - .016, .098], [R - .036, .05], [R - .036, -.03], [R - .018, -.095], [R + .012, -.105]];
  B.push(lathe(barrel.slice(0, 8), 'z', [0, 0, 0], 56), lathe(barrel.slice(9), 'z', [0, 0, 0], 56), lathe([[.04, .0], [R - .04, -.02]], 'z', [0, 0, 0], 40)); L.push(lathe([[R - .034, .070], [R - .014, .092], [R + .010, .099], [R + .014, .106], [R + .006, .112], [R - .018, .104], [R - .040, .078], [R - .034, .070]], 'z', [0, 0, 0], 60));
  const hub = [];
  if (style === 'stock') {
    for (let i = 0; i < 6; i++) { // six split spokes
      const a = i / 6 * Math.PI * 2, g = extrude([[.050, -.034], [.050, .034], [.095, .030], [.150, .037], [R - .030, .054], [R - .024, .030], [.165, .012], [.140, 0], [.165, -.012], [R - .024, -.030], [R - .030, -.054], [.150, -.037], [.095, -.030]], .030, [], .006);
      hub.push(place(g, [0, 0, .052], [0, 0, a]));
    }
    hub.push(cyl(.078, .088, .045, 'z', [0, 0, .062], 36), cyl(.034, .038, .022, 'z', [0, 0, .094], 28));
  } else if (style === 'steel') { // stamped wheel with eight oval holes
    const face = r => r < .085 ? .050 : r < .11 ? lerp(.050, .030, (r - .085) / .025) : r < .165 ? lerp(.030, .062, (r - .11) / .055) : lerp(.062, .020, (r - .165) / (R - .03 - .165));
    hub.push(shell((u, v) => { const a = u * Math.PI * 2, r = lerp(.03, R - .03, v); return [Math.cos(a) * r, Math.sin(a) * r, face(r)]; }, 64, 16, { thick: .008, from: [0, 0, -1] }));
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + .39; B.push(shell((u, v) => { const t = u * Math.PI * 2, x = .163 + Math.cos(t) * .016 * v, y = Math.sin(t) * .034 * v, r = Math.hypot(x, y), k = Math.cos(a), q = Math.sin(a); return [x * k - y * q, x * q + y * k, face(r) + .0015]; }, 20, 2, { thick: .002, from: [0, 0, -1] })); }
    hub.push(cyl(.047, .052, .040, 'z', [0, 0, .062], 32));
  } else if (style === 'sport') {
    for (let i = 0; i < 5; i++) {
      const g = extrude([[.04, -.045], [.04, .045], [.13, .026], [R - .006, .058], [R - .006, .030], [.165, .004], [.165, -.004], [R - .006, -.030], [R - .006, -.058], [.13, -.026]], .026, [], .004);
      hub.push(place(g, [0, 0, .055], [0, 0, i / 5 * Math.PI * 2]));
    }
    hub.push(cyl(.078, .086, .04, 'z', [0, 0, .06], 32));
  } else {                                                         // beadlock-style off-road wheel
    hub.push(shell((u, v) => { const a = u * Math.PI * 2, r = lerp(.07, R - .02, v); return [Math.cos(a) * r, Math.sin(a) * r, .03 + .03 * Math.sin(v * Math.PI) - .02 * v]; }, 48, 6, { thick: .014, from: [0, 0, -1] }));
    for (let i = 0; i < 8; i++) hub.push(cyl(.03, .03, .012, 'z', [Math.cos(i * Math.PI / 4) * .155, Math.sin(i * Math.PI / 4) * .155, .062], 18));
    hub.push(cyl(.075, .085, .04, 'z', [0, 0, .045], 32));
    const ring = []; ring.push(lathe([[R + .02, .100], [R + .022, .122], [R - .012, .122], [R - .012, .100], [R + .02, .100]], 'z', [0, 0, 0], 56));
    for (let i = 0; i < 24; i++) ring.push(cyl(.0055, .0055, .012, 'z', [Math.cos(i * Math.PI / 12) * (R + .005), Math.sin(i * Math.PI / 12) * (R + .005), .126], 6));
    hub.push(...ring);
  }
  L.push(...hub);
  const nuts = []; for (let i = 0; i < 6; i++) nuts.push(cyl(.0105, .0105, .028, 'z', [Math.cos(i * Math.PI / 3 + .3) * (style === 'steel' ? .070 : .056), Math.sin(i * Math.PI / 3 + .3) * (style === 'steel' ? .070 : .056), style === 'steel' ? .056 : .092], 6));
  return [merge(L), merge(nuts), merge(B)];
}
export const TYRES = { stock: { d: 816.6, w: .275, n: '275/65 R18' }, t33: { d: 838, w: .285, n: '33"' }, t35: { d: 889, w: .315, n: '35"' }, t37: { d: 940, w: .32, n: '37"' } };
const tyreCache = {}, rimCache = {};
export const wheelTyre = k => tyreCache[k] ||= tyre(TYRES[k].d / 2000, TYRES[k].w * .98, k !== 'stock');
export const wheelRim = k => rimCache[k] ||= rimGeo(k);

/* ---------- the truck ---------- */
export function buildTruck() {
  const mats = makeMaterials(), root = new THREE.Group(), body = new THREE.Group(), parts = {}, bin = {};
  root.add(body);
  // explode: direction, distance, window of the slider
  const def = (id, vec, t0, t1, carrier = body) => {
    const g = new THREE.Group(); g.name = id; carrier.add(g);
    parts[id] = { id, group: g, vec: new THREE.Vector3(...vec), t0, t1, nodes: {}, meshes: [] };
    node(id, 'main', [0, 0, 0]);
  };
  const node = (id, name, pivot) => { const g = new THREE.Group(); g.position.set(...pivot); g.userData.pivot = pivot; parts[id].group.add(g); parts[id].nodes[name] = g; return g; };
  const add = (id, mat, geo, n = 'main') => { const k = id + '|' + n + '|' + mat; (bin[k] ||= []).push(...(Array.isArray(geo) ? geo : [geo])); };
  const both = (id, mat, geo, n) => { for (const g of Array.isArray(geo) ? geo : [geo]) add(id, mat, [g, mirrorZ(g)], n); };

  const chassis = new THREE.Group(); root.add(chassis);

  /* --- body --- */
  def('hood', [.25, 1.25, 0], .02, .30); node('hood', 'hinge', [1.55, 1.40, 0]);
  const hv = [-1, -.97, -.93, -.86, -.78, -.72, -.69, -.66, -.63, -.60, -.56, -.50, -.45, -.41, -.37, -.33, -.25, -.12, 0]; const HV = [...hv, ...hv.slice(0, -1).reverse().map(x => -x)].map(x => (x + 1) / 2);
  add('hood', 'paint', shell((u, v) => hoodP(u, v * 2 - 1), [0, .02, .05, .08, .12, .16, .24, .32, .4, .5, .6, .7, .78, .84, .88, .91, .94, .96, .98, .99, 1], HV, { thick: .022, from: [2, 0, 0] }), 'hinge');
  add('hood', 'black', shell((u, v) => { const p = hoodP(lerp(.10, .93, u), (v * 2 - 1) * .88); p[1] -= .035; return p; }, 6, 8, { thick: .012, from: [2, 0, 0] }), 'hinge');

  const zEndL = y => lerp(.862, .966, clamp((y - .860) / .352) ** .9);
  const archLine = (xc, s, x0, x1, r0, r1, w0, w1, mat) => { // strip that follows the wheel opening
    const n = 56, P = []; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, c = Math.cos(a), q = Math.sin(a), e = 2 / ARN; const x = xc + ARW * Math.sign(c) * Math.abs(c) ** e, y = ARB + ARH * Math.abs(q) ** e; if (x > x0 && x < x1) P.push([x, y]); }
    const N = P.length - 1;
    return shell((u, v) => { const f = u * N, k = Math.min(N - 1, Math.floor(f)), t = f - k, x = lerp(P[k][0], P[k + 1][0], t), y = lerp(P[k][1], P[k + 1][1], t), dx = (x - xc), dy = (y - ARB + .1), l = Math.hypot(dx, dy) || 1, r = lerp(r0, r1, v), X = x + dx / l * r, Y = y + dy / l * r; return [X, Y, s * (halfW(X, clamp(Y, .46, 1.3)) + lerp(w0, w1, v))]; }, N, 2, { thick: .02, from: [xc, .4, 0] });
  };

  // painted flare: rises from the opening, flat face, hard outer edge
  const flare = (xc, s, x0, x1) => { const P = [], n = 72; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, c = Math.cos(a), q = Math.sin(a), e = 2 / ARN; const x = xc + ARW * Math.sign(c) * Math.abs(c) ** e, y = ARB + ARH * Math.abs(q) ** e; if (x > x0 && x < x1) P.push([x, y]); }
    const N = P.length - 1, prof = [[-.004, -.030], [-.004, .008], [.004, .019], [.055, .021], [.098, .017], [.106, .012], [.113, -.004]];
    return shell((u, v) => { const f = u * N, k = Math.min(N - 1, Math.floor(f)), t = f - k, x = lerp(P[k][0], P[k + 1][0], t), y = lerp(P[k][1], P[k + 1][1], t), i = Math.round(v * (prof.length - 1)); const p0 = P[Math.max(0, k)], p1 = P[k + 1], tx = p1[0] - p0[0], ty = p1[1] - p0[1], l = Math.hypot(tx, ty) || 1; let nx = -ty / l, ny = tx / l; if (nx * (x - xc) + ny * (y - .5) < 0) { nx = -nx; ny = -ny; } const low = smooth(.46, .62, y), r = prof[i][0] * lerp(.55, 1, low), X = clamp(x + nx * r, x0 + .001, x1 - .001), Y = Math.max(.462, y + ny * r); return [X, Y, s * (halfW(X, Y) + prof[i][1] * lerp(.6, 1, low))]; }, N, prof.length - 1, { thick: .006, from: [xc, .4, 0] }); };
  for (const s of [-1, 1]) {
    const id = s < 0 ? 'fenderL' : 'fenderR';
    def(id, [.12, .05, s * .95], .06, .36);
    const xs = [...[2.606, 2.59, 2.57, 2.55, 2.53, 2.51, 2.49, 2.47, 2.45, 2.42, 2.39, 2.36, 2.34], ...archStops(1.202, 2.325, FX, .035)], x9 = xs[xs.length - 1], US = xs.map(x => (x - xs[0]) / (x9 - xs[0])), ux = u => lerp(xs[0], x9, u);
    const LY0 = .853, LY1 = 1.219, floorY = x => Math.max(x > 2.30 ? .772 : .462, arch(x, FX));
    const topEdge = x => { const e = hoodEdge(clamp(x, 1.425, 2.60)); return [e[1] - .055, Math.abs(e[2]) + .004]; };
    const N = f => (u, v) => { const p = f(u, v); return sideN(s, p[0], p[1]); };
    // below the lamp, round it, and above it with the roll into the hood
    const lampX = y => planX(zEndL(y)) - .007 + 0.0, squeeze = (x, y) => x > 2.15 ? 2.15 + (x - 2.15) * (lampX(y) - 2.15) / (2.606 - 2.15) : x;
    const f2 = (u, v) => { let x = ux(u), b = Math.max(LY0, floorY(Math.min(x, 2.31))); for (let k = 0; k < 3; k++) b = Math.max(LY0, arch(squeeze(x, b), FX)); const y = crispY(b, LY1, v, x), X = squeeze(x, y); return [X, y, s * halfW(X, y)]; };
    const f3 = (u, v) => { const x = ux(u), [yS, zE] = topEdge(x); if (v <= .4) { const y = lerp(LY1, yS, v / .4); return [x, y, s * halfW(x, y)]; } const a = (v - .4) / .6 * Math.PI / 2, zs = halfW(x, yS); return [x, yS + .052 * Math.sin(a), s * (zE + Math.max(.002, zs - zE) * Math.cos(a))]; };
    const half = (a, b) => { const X = Array.from({ length: 15 }, (_, i) => lerp(a, b, i / 14)), g = (u, v) => { const x = lerp(a, b, u), y = lerp(floorY(x), LY0, v); return [x, y, s * halfW(x, y)]; }; return shell(g, X.map(x => (x - a) / (b - a)), [0, .1, .25, .45, .65, .85, 1], { thick: .016, from: [1.8, .9, 0], nrm: N(g) }); };
    const dA = ARW * (1 - ((LY0 - .004 - ARB) / ARH) ** ARN) ** (1 / ARN);
    add(id, 'paint', [half(1.202, FX - dA), half(FX + dA, 2.302), half(2.300, 2.606), shell(f2, US, VR, { thick: .016, from: [1.8, .9, 0], nrm: N(f2) }), shell(f3, US, [0, .2, .4, .48, .56, .64, .72, .80, .88, .94, 1], { thick: .016, from: [1.8, .9, 0], nrm: (u, v) => v > .401 ? null : N(f3)(u, v) })]);
    add(id, 'paint', flare(FX, s, 1.206, 2.318));
    // side vent with the badge
    const vent = (y0, y1, a0, a1, b0, b1, off) => shell((u, v) => { const y = lerp(y0, y1, v), x = lerp(lerp(a0, b0, v), lerp(a1, b1, v), u); return [x, y, s * (halfW(x, y) + off)]; }, 4, 6, { thick: .012, from: [1.3, 1, 0] });
    add(id, 'gloss', [vent(1.10, 1.225, 1.300, 1.425, 1.262, 1.430, .006), vent(.965, 1.10, 1.285, 1.330, 1.340, 1.415, .006)]);
    add(id, 'letters', place(f150(.006), s > 0 ? [1.275, 1.150, halfW(1.35, 1.17) + .007] : [1.42, 1.150, -halfW(1.35, 1.17) - .007], [0, s > 0 ? 0 : Math.PI, 0], [.046, .040, 1]));
  }

  /* doors */
  for (const s of [-1, 1]) {
    const F = s < 0 ? 'doorFL' : 'doorFR', R = s < 0 ? 'doorRL' : 'doorRR';
    def(F, [0, 0, s * 1.25], .10, .42); node(F, 'hinge', [1.17, 0, s * .93]);
    def(R, [0, 0, s * 1.25], .14, .46); node(R, 'hinge', [-.05, 0, s * .93]);
    const lo = () => .500, lin = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n));
    // front door
    add(F, 'paint', side(s, 0, 0, lo, belt, lin(1.194, -.030, 36), 0, { thick: .05, crisp: true }), 'hinge');
    const xf = [1.194, 1.15, 1.08, 1.0, .9, .8, .7, .62, .57, .54, .51, .48, .45, .42, .38, .30, .2, .1, -.030];
    add(F, 'paint', side(s, 0, 0, topG, topO, xf, 2, { thick: .035 }), 'hinge');
    add(F, 'paint', side(s, 0, 0, belt, topG, [1.194, 1.17, 1.148], 6, { thick: .035 }), 'hinge');
    add(F, 'gloss', side(s, .083, -.030, belt, topG, 2, 8, { thick: .035, off: .001 }), 'hinge');
    add(F, 'glassDark', side(s, 0, 0, belt, topG, [1.15, 1.05, .95, .85, .75, .65, .6, .55, .5, .46, .42, .38, .3, .2, .08], 8, { thick: .004, off: -.012 }), 'hinge');
    add(F, 'gloss', [side(s, 1.15, -.028, x => belt(x) - .006, x => belt(x) + .014, 30, 1, { thick: .02, off: .003 }), side(s, 0, 0, x => topG(x) - .012, x => topG(x) + .004, xf.slice(1), 1, { thick: .02, off: .002 })], 'hinge');
    // rear door
    const rb = x => belt(x) + .055 * smooth(-.78, -.905, x) ** 2, rt = x => 1.808 - .035 * smooth(-.84, -.905, x) ** 2;
    add(R, 'paint', side(s, 0, 0, lo, belt, lin(-.040, -1.019, 30), 0, { thick: .05, crisp: true }), 'hinge');
    add(R, 'paint', side(s, 0, 0, rt, x => 1.864 - .030 * smooth(-.94, -1.019, x) ** 2, lin(-.040, -1.019, 18), 2, { thick: .035 }), 'hinge');
    add(R, 'gloss', side(s, -.040, -.154, belt, () => 1.808, 2, 8, { thick: .035, off: .001 }), 'hinge');
    add(R, 'paint', side(s, -.890, -1.019, belt, rt, 4, 8, { thick: .035 }), 'hinge');
    add(R, 'paint', side(s, 0, 0, x => belt(x) - .002, rb, lin(-.76, -.92, 8), 2, { thick: .03 }), 'hinge');
    add(R, 'glassDark', side(s, -.150, -.905, belt, rt, 12, 8, { thick: .004, off: -.012 }), 'hinge');
    add(R, 'gloss', [side(s, -.042, -.90, x => rb(x) - .006, x => rb(x) + .014, 20, 1, { thick: .02, off: .003 }), side(s, -.05, -.90, x => rt(x) - .012, x => rt(x) + .004, 14, 1, { thick: .02, off: .002 })], 'hinge');
    for (const [d, x] of [[F, .165], [R, -.810]]) {
      add(d, 'black', rbox(.255, .036, .026, .012, [x, 1.140, s * (halfW(x, 1.14) + .026)]), 'hinge');
      add(d, 'gloss', rbox(.12, .075, .010, .004, [x, 1.140, s * (halfW(x, 1.14) + .001)]), 'hinge');
      add(d, 'black', [-1, 1].map(k => rbox(.03, .03, .03, .008, [x + k * .11, 1.14, s * (halfW(x, 1.14) + .012)])), 'hinge');
      add(d, 'cloth', rbox(.86, .55, .05, .02, [x + (d === F ? .38 : .30), .92, s * .895]), 'hinge');
      add(d, 'leather', rbox(.55, .07, .09, .025, [x + (d === F ? .36 : .27), 1.00, s * .85]), 'hinge');
      add(d, 'trim', rbox(.6, .12, .06, .02, [x + (d === F ? .38 : .30), .70, s * .87]), 'hinge');
    }
  }

  /* cab shell */
  def('cab', [0, 2.35, 0], .30, .62);
  add('cab', 'paint', shell((u, v) => roofP(u, v * 2 - 1), [0, .02, .05, .09, .13, .18, .24, .3, .4, .5, .6, .7, .8, .88, .92, .95, .975, 1], Array.from({ length: 41 }, (_, i) => (1 + Math.sin((i / 40 - .5) * Math.PI)) / 2), { thick: .025, from: [-.3, 1, 0] }));
  for (const s of [-1, 1]) {
    // windshield pillar: from the glass edge to the door line
    add('cab', 'paint', shell((t, k) => { const h = lerp(-.10, 1.03, t), a = glassP(1, h, .003), y = lerp(1.352, 1.874, t), X = pillarX(y) - .02 * smooth(.9, 1, t), Z = halfW(X, y), m = Math.sin(k * Math.PI) * .014; return [lerp(a[0], X, k) + m, lerp(a[1], y, k) + m, s * (lerp(a[2], Z, k) + m)]; }, 18, 6, { thick: .03, from: [-.2, 1.2, 0] }));
    add('cab', 'gloss', shell((t, k) => { const h = lerp(0, 1, t), a = glassP(lerp(.965, 1.004, k), h, .005); a[2] *= s; return a; }, 14, 1, { thick: .012, from: [0, 1, 0] }));
    add('cab', 'black', [side(s, 0, 0, x => topO(x) - .03, x => Math.min(1.866, topO(x) + .025), [1.17, 1.05, .95, .85, .75, .65, .58, .54, .5, .46, .4, .2, 0, -.3, -.6, -.9, -1.0], 2, { thick: .01, off: -.016 }), side(s, -.985, -1.05, () => .5, () => 1.84, 2, 10, { thick: .01, off: -.022 }), side(s, 1.23, 1.17, () => .48, () => 1.33, 2, 10, { thick: .01, off: -.022 })]);
    // quarter behind the rear door, rounded into the back
    add('cab', 'paint', shell((u, v) => { const y = crispY(.462, 1.330, Math.min(1, v / .7), -1.05), yy = v <= .7 ? y : lerp(1.330, 1.862, (v - .7) / .3), xb = backX(yy), x = lerp(-1.024, xb, u), k = clamp((x - xb) / .05); return [x, yy, s * (halfW(x, yy) - .05 * (1 - Math.sqrt(1 - (1 - k) ** 2)))]; }, [0, .3, .5, .62, .72, .8, .88, .94, .98, 1], [...VR.map(v => v * .7), .74, .8, .86, .92, .97, 1], { thick: .02, from: [-.6, 1, 0] }));
    // sill and the frame behind the doors
    add('cab', 'paint', side(s, 1.200, -1.14, () => .455, () => .494, 20, 2, { thick: .06 }));
    add('cab', 'paint', side(s, .02, -.09, () => .5, () => 1.85, 2, 14, { thick: .06, off: -.056 }));
    add('cab', 'black', beam([[1.17, .52, s * .86], [0, .52, s * .87], [-1.1, .52, s * .87]], .10, .07, 6));
    add('cab', 'paint', beam([[1.17, 1.30, s * .84], [.80, 1.60, s * .73], [.45, 1.80, s * .67], [.1, 1.83, s * .66], [-1.03, 1.82, s * .66]], .05, .05, 24));
  }
  const back = (z0, z1, y0, y1, nz, ny) => shell((u, v) => { const z = lerp(z0, z1, u), y = lerp(y0, y1, v); return [backX(y) + .03 * Math.max(0, (Math.abs(z) - .7) / .25) ** 2, y, z]; }, nz, ny, { thick: .02, from: [0, 1, 0] });
  add('cab', 'paint', [back(-.93, .93, .52, 1.385, 16, 8), back(-.70, .70, 1.805, 1.915, 14, 3), ...[-1, 1].map(s => shell((u, v) => { const y = lerp(1.38, 1.83, v), z = lerp(.665, halfW(backX(y), y) - .045, u); return [backX(y) + .004, y, s * z]; }, 3, 8, { thick: .02, from: [0, 1, 0] }))]);
  add('cab', 'black', [box(.03, .80, 1.62, [1.22, .95, 0]), box(.36, .03, 1.5, [1.38, 1.30, 0]),
    shell((u, v) => { const z = (u * 2 - 1) * .845, g = glassP(clamp(z / .80, -1, 1), 0); return [lerp(cowlX(z) + .03, g[0] - .02, v), lerp(1.385, g[1] - .006, v) - .02 * (z / .85) ** 2, z]; }, 24, 3, { thick: .03, from: [1.4, 0, 0] })]);
  add('cab', 'trim', box(.06, .04, .34, [-1.02, 1.945, 0]));
  add('cab', 'red', box(.012, .024, .30, [-1.073, 1.925, 0]));
  add('cab', 'paint', place(extrude([[0, 0], [.14, 0], [.05, .055], [.02, .058]], .012, [], .004), [-.86, 1.950, -.006]));
  add('cab', 'black', box(.012, .80, 1.70, [CAB - .004, .95, 0]));
  add('cab', 'cloth', shell((u, v) => { const p = roofP(lerp(.08, .97, u), (v * 2 - 1) * .86); p[1] -= .055; return p; }, 8, 10, { thick: .01, from: [-.3, 1, 0] }));

  /* glass */
  def('windshield', [1.0, 1.75, 0], .22, .50);
  add('windshield', 'glass', shell((u, v) => glassP((u * 2 - 1) * .975, v), 20, 12, { thick: .006, from: [0, 1, 0] }));
  add('windshield', 'black', [shell((u, v) => glassP((u * 2 - 1) * .975, lerp(0, .05, v), .003), 20, 1, { thick: .008, from: [0, 1, 0] }), shell((u, v) => glassP((u * 2 - 1) * .975, lerp(.965, 1, v), .003), 20, 1, { thick: .008, from: [0, 1, 0] }), rbox(.04, .06, .25, .015, [.66, 1.755, 0], [0, 0, -.25]), rbox(.12, .06, .14, .015, [.80, 1.80, 0], [0, 0, -.6])]);
  def('backglass', [-.75, 2.35, 0], .26, .54);
  add('backglass', 'glassDark', shell((u, v) => { const y = lerp(1.385, 1.808, v), z = lerp(-1, 1, u) * lerp(.70, .665, v); return [backX(y) + .002, y, z]; }, 6, 3, { thick: .006, from: [0, 1, 0] }));
  add('backglass', 'black', [-.24, .24].map(z => rod([backX(1.385) - .006, 1.385, z], [backX(1.80) - .006, 1.80, z], .007)));
  def('wipers', [1.35, 1.65, 0], .20, .46);
  for (const [z0, z1, hh] of [[-.62, .02, .115], [.08, .62, .10]]) {
    const p = (z, h) => { const g = glassP(z / .80, h, .020); return [g[0], g[1], g[2]]; };
    add('wipers', 'black', [tube([[1.50, 1.40, z0 + .10], p(z0 + .22, .05), p((z0 + z1) / 2 + .05, hh)], .008, 16, 6), tube([p(z0, hh - .035), p((z0 + z1) / 2, hh), p(z1, hh + .012)], .009, 20, 6), cyl(.018, .02, .03, 'y', [1.50, 1.395, z0 + .10], 12)]);
  }

  /* box */
  def('box', [-1.35, 1.05, 0], .18, .56);
  for (const s of [-1, 1]) {
    const xs = archStops(-2.86, BOX0, RX, .035).flatMap(x => x === -2.86 ? [-2.768, -2.770, -2.80, -2.83, -2.86] : x < -2.765 ? [] : [x]), bot = x => Math.max(x < -2.769 ? .795 : x < -2.3 ? lerp(.470, .560, smooth(-2.33, -2.76, x)) : .462, arch(x, RX));
    add('box', 'paint', side(s, 0, 0, bot, () => 1.350, xs, 0, { thick: .02, crisp: true }));
    add('box', 'paint', shell((u, v) => { const p = cornerP((1 - u) * Math.PI / 2, crispY(.795, 1.350, v, -2.86)); p[2] *= s; return p; }, 18, VR, { thick: .02, from: [-2.4, 1, 0] }));
    add('box', 'paint', flare(RX, s, RX - .47, RX + .47));
    add('box', 'black', rbox(1.83, .024, .150, .010, [(BOX0 + BOX1) / 2, 1.360, s * .880]));
    add('box', 'liner', shell((u, v) => [lerp(-1.225, -2.965, u), lerp(FLOOR, 1.352, v), s * (.828 + .006 * Math.sin(v * 9))], 2, 12, { thick: .012, from: [-2, 1, s * 2] }));
    add('box', 'liner', shell((u, v) => { const a = Math.PI * u, r = .47; return [RX + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .6 * r, FLOOR + .234 * Math.sin(a) ** .5, s * lerp(.64, .83, v)]; }, 20, 2, { thick: .01, from: [RX, .6, s * .75] }));
    add('box', 'liner', shell((u, v) => { const a = Math.PI * u, r = .47; return [RX + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .6 * r, FLOOR + .234 * Math.sin(a) ** .5 * v, s * .642]; }, 20, 2, { thick: .01, from: [RX, 1, s * 2] }));
    for (const x of [-1.35, -2.85]) add('box', 'chrome', torus(.026, .006, [x, 1.0, s * .815], [0, 0, 0], 6, 16));
  }
  const ribs = []; for (let i = 0; i < 17; i++) ribs.push(box(1.73, .014, .045, [-2.095, FLOOR + .006, -.78 + i * .0975]));
  add('box', 'liner', [box(1.75, .025, 1.65, [-2.095, FLOOR - .013, 0]), ...ribs, box(.03, .53, 1.64, [-1.215, 1.095, 0])]);
  add('box', 'black', rbox(.09, .024, 1.70, .01, [-1.212, 1.360, 0]));
  add('box', 'frame', [-1.35, -1.75, -2.2, -2.8].map(x => box(.07, .055, 1.3, [x, FLOOR - .05, 0])));
  { const fx = -1.343, fy = 1.055, sq = (a, r) => { const c = Math.cos(a), q = Math.sin(a), e = .55; return [Math.sign(c) * Math.abs(c) ** e * r, Math.sign(q) * Math.abs(q) ** e * r]; };
    add('box', 'black', shell((u, v) => { const [a, b] = sq(u * Math.PI * 2, lerp(.080, .084, v)); return [fx + a, fy + b, -(halfW(fx + a, fy + b) + .0015)]; }, 48, 1, { thick: .003, from: [fx, fy, 0] })); }

  def('tailgate', [-2.1, .35, 0], .04, .34); node('tailgate', 'hinge', [-2.985, .845, 0]);
  const TGZ = .788, tg = (u, v) => { const z = lerp(-TGZ, TGZ, u), y = lerp(.822, 1.352, v), k = Math.abs(z / TGZ); let x = -3.006 + .010 * k * k; x -= .030 * smooth(.88, .95, v); x += .014 * smooth(.60, .66, v) * (1 - smooth(.86, .90, v)) * (1 - smooth(.95, .97, k)); x += .016 * (1 - smooth(.10, .16, v)); return [x, y, z]; };
  add('tailgate', 'paint', shell(tg, [0, .012, .025, .05, .1, .2, .3, .4, .5, .6, .7, .8, .9, .95, .975, .988, 1], [0, .06, .10, .12, .14, .16, .3, .45, .58, .60, .62, .64, .66, .72, .80, .86, .88, .90, .92, .95, .98, 1], { thick: .05, from: [-2, 1, 0] }), 'hinge');
  add('tailgate', 'liner', [rbox(.014, .49, 1.56, .004, [-2.926, 1.095, 0]), ...[-.48, 0, .48].map(z => rbox(.012, .38, .40, .004, [-2.919, 1.09, z]))], 'hinge');
  add('tailgate', 'gloss', place(f150(.007), [-3.005, .965, -.40], [0, -Math.PI / 2, 0], [.262, .125, 1]), 'hinge');
  add('tailgate', 'gloss', rbox(.03, .060, .30, .012, [-3.012, 1.235, 0]), 'hinge');
  add('tailgate', 'lamp', ball(.011, [-3.030, 1.225, 0]), 'hinge');

  def('lightsR', [-1.75, .55, 0], .0, .22);
  for (const s of [-1, 1]) { // t: 0 at the tailgate, 1 at the corner, 2 forward along the side
    const wrap = (t, y, o) => { if (t <= 1) return cornerP(t * Math.PI / 2, y, o); const x = -2.859 + (t - 1) * lerp(.075, .222, clamp((y - .86) / .365)); return [x, y, halfW(x, y) + o]; };
    const tl = (o, y0, y1, u0, u1, th = .02) => shell((u, v) => { const p = wrap(lerp(u0, u1, u), lerp(y0, y1, v), o); p[2] *= s; return p; }, 22, 5, { thick: th, from: [-2.6, 1.05, 0] });
    add('lightsR', 'gloss', tl(.004, .856, 1.228, .03, 2));
    add('lightsR', 'red', [tl(.010, 1.165, 1.215, .10, 1.9), tl(.010, .868, .915, .10, 1.86), tl(.010, .868, 1.215, .74, 1.02), tl(.009, 1.06, 1.15, .12, .66), tl(.009, .93, .985, .12, .66)]);
    add('lightsR', 'lamp', tl(.011, .995, 1.05, .12, .66));
  }

  /* front end, XL trim: black hexagonal grille, reflector lamps, black bumper */
  // point on the nose at |z|, height y, pushed out along the surface normal
  const fp = (s, z, y, off, plan = planX, rk = .04) => { const d = .005, nx = (plan(z + d) - plan(Math.max(0, z - d))) / (z < d ? d + z : 2 * d), l = Math.hypot(1, nx); return [plan(z) - rk * (y - .9) * (1 - smooth(.70, .90, z)) + off / l, y, s * (z - off * nx / l)]; };
  const zp = (z, y, off, plan, rk) => fp(z < 0 ? -1 : 1, Math.abs(z), y, off, plan, rk);
  const soft = (pts, n = 2) => { let p = pts; for (let k = 0; k < n; k++) { const q = []; p.forEach((a, i) => { const b = p[(i + 1) % p.length]; q.push([lerp(a[0], b[0], .25), lerp(a[1], b[1], .25)], [lerp(a[0], b[0], .75), lerp(a[1], b[1], .75)]); }); p = q; } return p; };
  // closed moulding between two loops; prof: [across 0..1, offset]
  const loop = (A, B, prof, o = {}) => { // long edges are split so they follow the curve of the nose
    const a = [], b = []; A.forEach((p, i) => { const q = A[(i + 1) % A.length], r = B[i], t = B[(i + 1) % A.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / .05)); for (let k = 0; k < n; k++) { a.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); b.push([lerp(r[0], t[0], k / n), lerp(r[1], t[1], k / n)]); } });
    const N = a.length, m = prof.length - 1;
    return shell((u, v) => { const i = Math.round(u * N) % N, j = Math.round(v * m); return zp(lerp(a[i][0], b[i][0], prof[j][0]), lerp(a[i][1], b[i][1], prof[j][0]), prof[j][1], o.plan, o.rk); }, N, m, { thick: .004, from: [1.5, 1, 0], open: true });
  };
  const flat = (z0, z1, y0, y1, off, nz = 12, ny = 2, th = .012, o = {}) => shell((u, v) => { const y = lerp(y0, y1, v), a = typeof z0 === 'function' ? z0(y) : z0, b = typeof z1 === 'function' ? z1(y) : z1; return zp(lerp(a, b, u), y, typeof off === 'function' ? off(u, v) : off, o.plan, o.rk); }, nz, ny, { thick: th, from: [1.5, 1, 0] });

  def('grille', [.95, .05, 0], .0, .26);
  { const cut = p => p.flatMap((a, i) => { const b = p[(i + 1) % p.length], c = p[(i + p.length - 1) % p.length], q = t => { const l = Math.hypot(t[0] - a[0], t[1] - a[1]), k = Math.min(.4, .018 / l); return [lerp(a[0], t[0], k), lerp(a[1], t[1], k)]; }; return [q(c), q(b)]; });
    const hex = (h, y0, y1, c, d) => [[-h + c, y1], [h - c, y1], [h, y1 - d], [h, y0 + d], [h - c, y0], [-h + c, y0], [-h, y0 + d], [-h, y1 - d]];
    const O = hex(.545, .856, 1.236, .085, .085), I = hex(.487, .908, 1.184, .068, .068);
    const O2 = hex(.500, .958, 1.128, .045, .045), I2 = hex(.458, .996, 1.090, .026, .026);
    const P1 = [[0, -.050], [0, .003], [.10, .012], [.72, .012], [.86, .002], [1, -.060]], P2 = [[0, -.055], [0, -.006], [.18, .006], [.80, .006], [1, -.008], [1, -.055]];
    add('grille', 'plastic', [loop(soft(cut(O), 1), soft(cut(I), 1), P1), loop(soft(cut(O2), 1), soft(cut(I2), 1), P2)]);
    add('grille', 'black', [flat(-.53, .53, .875, 1.215, -.062, 24, 4), flat(-.69, .69, .845, 1.262, -.074, 30, 3)]);
    const S = [];
    for (const y of [1.156, 1.043, .932]) { const h = y > 1.1 || y < .95 ? .46 : .445; S.push(flat(-h, h, y - .006, y + .006, -.034, 24, 1)); for (let i = -4; i <= 4; i++) { if (Math.abs(i) < 1.5 && y > 1 && y < 1.1) continue; const z = i * .098 + (y > 1 && y < 1.1 ? .02 * Math.sign(i) : 0); S.push(flat(z - .037, z + .037, y - .015, y + .015, -.024, 4, 2, .02)); } }
    add('grille', 'plastic', S);
    add('grille', 'liner', S.length ? [1.156, 1.043, .932].flatMap(y => [-4, -3, -2, -1, 0, 1, 2, 3, 4].filter(i => !(Math.abs(i) < 1.5 && y > 1 && y < 1.1)).map(i => { const z = i * .098 + (y > 1 && y < 1.1 ? .02 * Math.sign(i) : 0); return flat(z - .026, z + .026, y - .006, y + .006, -.0225, 2, 1, .004); })) : []);
    // name plate in the middle, where the maker's badge would be
    add('grille', 'plastic', flat(-.110, .110, 1.000, 1.088, .004, 10, 3, .05));
    add('grille', 'letters', place(f150(.005), [planX(0) - .04 * .14 + .003, 1.022, .092], [0, Math.PI / 2, 0], [.060, .044, 1]));
    for (const s of [-1, 1]) { // stepped wings between grille and lamp
      const w = (y0, y1, off) => shell((u, v) => { const p = fp(s, lerp(.520, .664, u), lerp(y0, y1, v), off); return p; }, 8, 2, { thick: .03, from: [1.5, 1, 0] });
      add('grille', 'plastic', [w(1.106, 1.200, -.006), w(1.000, 1.092, .002), w(.876, .986, -.006), w(.870, 1.205, -.022)]);
    }
    add('grille', 'paint', shell((u, v) => { const z = lerp(-.722, .722, u), y = lerp(.752, .866, v); return zp(z, y, .0012); }, 40, 4, { thick: .02, from: [1.5, 1, 0], nrm: u => { const z = lerp(-.722, .722, u), a = Math.abs(z), d = .004; return [1, 0, -Math.sign(z) * (planX(a + d) - planX(Math.max(0, a - d))) / (a < d ? a + d : 2 * d)]; } }));
  }

  def('lightsF', [.80, 0, 0], .0, .24);
  const hy0 = .860, hy1 = 1.212, HZ = .668, zEnd = y => zEndL(y);
  for (const s of [-1, 1]) {
    const L = (g0, g1, y0, y1, off, nu = 10, nv = 6, th = .006) => shell((u, v) => { const y = lerp(y0, y1, v), a = typeof g0 === 'function' ? g0(y) : g0, b = typeof g1 === 'function' ? g1(y) : g1; return fp(s, lerp(a, b, u), y, typeof off === 'function' ? off(u, v) : off); }, nu, nv, { thick: th, from: [1.6, 1, 0] });
    const rimZ = .010;
    // recessed bucket: floor and walls
    add('lightsF', 'reflector', L(HZ, y => zEnd(y), hy0, hy1, -.052, 16, 8));
    const wall = (f, n) => shell((u, v) => { const [z, y] = f(u); return fp(s, z, y, lerp(-.052, .003, v)); }, n, 2, { thick: .006, from: fp(s, .80, 1.04, .1) });
    add('lightsF', 'reflector', [wall(u => [HZ, lerp(hy0, hy1, u)], 6), wall(u => [zEnd(lerp(hy0, hy1, u)), lerp(hy0, hy1, u)], 10), wall(u => [lerp(HZ, zEnd(hy0), u), hy0], 8), wall(u => [lerp(HZ, zEnd(hy1), u), hy1], 12)]);
    // bowls with a real curve; r runs from the centre to the edge
    const bowl = (z0, z1, y0, y1, dep) => shell((u, v) => { const a = u * 2 - 1, b = v * 2 - 1, r = Math.min(1, (Math.abs(a) ** 3 + Math.abs(b) ** 3) ** (1 / 3)), y = lerp(y0, y1, v), e = typeof z1 === 'function' ? z1(y) : z1; return fp(s, lerp(z0, e, u), y, -.010 - dep * Math.sqrt(1 - r * r * .98) + .0014 * Math.cos(a * 22)); }, 22, 14, { thick: .003, from: [1.4, 1, 0] });
    const eU = y => zEnd(y) - .092;
    add('lightsF', 'reflector', [bowl(HZ + .016, eU, 1.082, 1.196, .040), bowl(HZ + .016, eU, .876, 1.030, .042)]);
    // bright divider bars
    add('lightsF', 'chrome', [L(HZ + .002, HZ + .016, hy0 + .004, hy1 - .004, -.004, 2, 8), L(HZ + .010, eU, 1.074, 1.084, -.004, 10, 1), L(HZ + .010, eU, 1.028, 1.038, -.004, 10, 1), L(HZ + .010, y => zEnd(y) - .006, 1.196, 1.208, -.004, 14, 1), L(HZ + .010, y => zEnd(y) - .006, .864, .876, -.004, 10, 1), L(y => zEnd(y) - .094, y => zEnd(y) - .078, .872, 1.200, -.004, 2, 10)]);
    // turn signal strip with ribs
    add('lightsF', 'amber', [L(HZ + .016, eU, 1.038, 1.074, -.016, 10, 1), ...Array.from({ length: 13 }, (_, i) => { const z = HZ + .024 + i * .0125; return L(z, z + .006, 1.040, 1.072, -.011, 1, 1, .005); })]);
    // light guide down the outer edge, side marker behind it
    add('lightsF', 'guide', [L(y => zEnd(y) - .072, y => zEnd(y) - .038, .876, 1.198, (u, v) => -.018 + .010 * Math.sin(u * Math.PI), 6, 12)]);
    add('lightsF', 'amber', L(y => zEnd(y) - .030, y => zEnd(y) - .005, 1.030, 1.176, -.010, 3, 6));
    add('lightsF', 'reflector', L(y => zEnd(y) - .032, y => zEnd(y) - .004, .872, 1.022, -.014, 3, 6));
    // bulbs
    for (const [y, m, r] of [[1.140, 'lamp', .016], [.955, 'lamp', .014]]) { const z = (HZ + .016 + eU(y)) / 2, p = fp(s, z, y, -.030), q = fp(s, z, y, -.012); add('lightsF', m, ball(r, p)); add('lightsF', 'chrome', ball(r * .72, q, [.7, 1, 1])); }
    // clear outer lens, slightly domed, and the dark seal round it
    add('lightsF', 'lens', L(HZ - .002, y => zEnd(y) + .002, hy0 - .002, hy1 + .002, (u, v) => .003 + .010 * (1 - (u * 2 - 1) ** 4) * (1 - (v * 2 - 1) ** 4), 20, 12, .002));
    const A = [[HZ - .006, hy0 - .006], [zEnd(hy0) + .006, hy0 - .006]], n = 10, out = [], inn = []; // seal loop, wound inner bottom -> outer -> top
    const ring = d => { const p = []; for (let i = 0; i <= 8; i++) p.push([lerp(HZ - d, zEnd(hy0) + d, i / 8), hy0 - d]); for (let i = 1; i <= n; i++) { const y = lerp(hy0 - d, hy1 + d, i / n); p.push([zEnd(clamp(y, hy0, hy1)) + d, y]); } for (let i = 1; i <= 12; i++) p.push([lerp(zEnd(hy1) + d, HZ - d, i / 12), hy1 + d]); for (let i = 1; i < 8; i++) p.push([HZ - d, lerp(hy1 + d, hy0 - d, i / 8)]); return p; };
    const r0 = ring(.007), r1 = ring(-.001);
    add('lightsF', 'black', shell((u, v) => { const i = Math.round(u * r0.length) % r0.length, j = Math.round(v * 3), q = [[0, -.02], [0, .002], [1, .003], [1, -.02]][j]; return fp(s, lerp(r0[i][0], r1[i][0], q[0]), lerp(r0[i][1], r1[i][1], q[0]), q[1]); }, r0.length, 3, { thick: .002, from: [1.5, 1, 0], open: true }));
    // bright strip that runs from the lamp under the hood lip
    add('lightsF', 'chrome', L(.545, HZ - .004, 1.205, 1.213, .001, 6, 1, .006));
  }

  def('bumperF', [1.15, -.12, 0], .0, .28);
  { const a = Math.abs, yT = z => { z = a(z); return .806 - .094 * smooth(.47, .60, z) + .058 * smooth(.84, .93, z); };
    const bzs = [0, .12, .24, .36, .44, .47, .50, .53, .56, .60, .64, .70, .76, .82, .85, .875, .90, .93, .95, .965, .975, .984], us = [...bzs.slice(1).reverse().map(z => -z), ...bzs].map(z => (z / .984 + 1) / 2);
    const face = (prof, th = .02) => shell((u, v) => { const z = (u * 2 - 1) * .984, j = Math.round(v * (prof.length - 1)), [h, o] = prof[j], y = typeof h === 'function' ? h(z) : h; return zp(z, y, o, planB, .02); }, us, prof.length - 1, { thick: th, from: [1.5, .7, 0] });
    add('bumperF', 'bumper', face([[.515, -.030], [.530, -.004], [.560, .002], [z => yT(z) - .030, .002], [z => yT(z) - .010, -.004], [z => yT(z), -.022], [z => yT(z) + .002, -.085]]));
    add('bumperF', 'plastic', [flat(-.95, .95, .690, .815, -.060, 40, 2, .02, { plan: planB, rk: .02 }),
      shell((u, v) => { const z = (u * 2 - 1) * .955, p = [[.340, -.090], [.352, -.050], [.420, -.030], [.500, -.020], [.522, -.034]][Math.round(v * 4)]; return zp(z, p[0], p[1], planB, .02); }, us, 4, { thick: .02, from: [1.5, .7, 0] })]);
    for (const s of [-1, 1]) { // lower air slots: dark trapezoid with three slats
      const zi = y => .215, zo = y => lerp(.560, .445, (y - .578) / .130);
      const T = (g0, g1, y0, y1, off, th = .01) => shell((u, v) => { const y = lerp(y0, y1, v); return fp(s, lerp(g0(y), g1(y), u), y, off, planB, .02); }, 10, 2, { thick: th, from: [1.5, .7, 0] });
      add('bumperF', 'black', T(zi, zo, .578, .708, .0035));
      for (let i = 0; i < 3; i++) add('bumperF', 'plastic', T(y => .232, y => zo(y) - .018, .590 + i * .040, .614 + i * .040, .010, .014));
      add('bumperF', 'black', T(y => .300, y => .400, .440, .466, -.022)); // tow hook opening
      add('bumperF', 'steel', tube([fp(s, .325, .453, -.05, planB), fp(s, .325, .453, .004, planB), fp(s, .350, .453, .018, planB), fp(s, .375, .453, .004, planB), fp(s, .375, .453, -.05, planB)], .009, 20));
    }
    add('bumperF', 'black', rbox(.014, .130, .345, .005, [2.808, .672, 0]));
    add('bumperF', 'letters', rbox(.006, .112, .318, .003, [2.816, .672, 0]));
    add('bumperF', 'black', place(f150(.003), [2.819, .645, .125], [0, Math.PI / 2, 0], [.082, .054, 1]));
    add('bumperF', 'frame', [box(.06, .13, 1.3, [2.50, .66, 0]), box(.12, .09, .09, [2.48, .62, .40]), box(.12, .09, .09, [2.48, .62, -.40])]);
  }

  def('bumperR', [-1.15, -.12, 0], .02, .28);
  { const PR = [[.545, .040], [.560, .010], [.700, 0], [.765, .004], [.785, .022]];
    const rb = (z0, z1, prof, off, us) => [-1, 1].map(s => shell((u, v) => { const z = lerp(z0, z1, u), f = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(f)), k = f - i, c = Math.max(0, (z - .82) / .17); return [-3.080 + .30 * c ** 2.4 + lerp(prof[i][1], prof[i + 1][1], k) - off, lerp(prof[i][0], prof[i + 1][0], k), s * z]; }, us, prof.length - 1, { thick: .02, from: [-2.4, .7, 0] }));
    add('bumperR', 'bumper', rb(.34, .992, PR, 0, [0, .2, .4, .6, .72, .78, .84, .88, .92, .96, .98, 1]));
    add('bumperR', 'black', [...rb(.36, .955, [[.785, .010], [.795, .03], [.798, .13]], 0, [0, .3, .6, .8, .9, 1]), rbox(.03, .20, .70, .01, [-3.050, .665, 0]), rbox(.13, .02, .66, .008, [-3.0, .770, 0]), rbox(.10, .09, 1.5, .02, [-2.96, .54, 0])]);
    add('bumperR', 'letters', rbox(.006, .115, .33, .003, [-3.068, .675, 0]));
    add('bumperR', 'black', place(f150(.004), [-3.0715, .650, -.125], [0, -Math.PI / 2, 0], [.082, .05, 1])); }

  def('mirrors', [.15, .15, 0], .0, .22);
  for (const s of [-1, 1]) {
    const w = s > 0 ? 'R' : 'L'; node('mirrors', w, [0, 0, 0]);
    add('mirrors', 'gloss', rbox(.125, .205, .235, .045, [.955, 1.415, s * 1.105], [0, s * -.12, 0], 5), w);
    add('mirrors', 'black', [rbox(.10, .045, .20, .018, [.985, 1.318, s * 1.02]), side(s, 1.146, .985, () => 1.262, x => Math.min(1.40, topG(x) - .004), 4, 3, { thick: .02, off: .003 })], w);
    add('mirrors', 'disc', rbox(.006, .165, .190, .002, [.894, 1.415, s * 1.105], [0, s * -.12, 0]), w);
    add('mirrors', 'amber', rbox(.03, .012, .12, .005, [1.010, 1.43, s * 1.13], [0, s * -.25, 0]), w);
  }
  def('steps', [0, -.30, 0], .04, .26);
  both('steps', 'black', [rbox(2.20, .045, .13, .02, [.02, .385, .955]), box(2.0, .006, .09, [.02, .409, .96])]);
  both('steps', 'frame', [.8, 0, -.85].map(x => beam([[x, .50, .52], [x, .44, .75], [x, .385, .93]], .05, .025, 8)));
  def('liners', [0, -.05, 0], .16, .40);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L'; node('liners', w, [0, 0, 0]);
    for (const [xc, z0] of [[FX, .60], [RX, .66]]) add('liners', 'liner', shell((u, v) => { const a = lerp(.02, .98, u) * Math.PI, e = 2 / ARN, m = xc > 0 ? 1.02 : .90; return [xc + (ARW + .012) * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e, ARB + ARH * m * Math.sin(a) ** e, s * lerp(z0, .955, v)]; }, 30, 3, { thick: .008, from: [xc, .4, s * .8] }), w);
    add('liners', 'liner', [shell((u, v) => { const x = lerp(1.38, 2.32, u), t = arch(x, FX); return [x, lerp(Math.min(.80, t), Math.max(t, .47) + .005, v), s * .605]; }, 26, 2, { thick: .008, from: [FX, .6, 0] }), box(1.0, .44, .012, [1.86, 1.06, s * .74])], w); }

  /* --- interior --- */
  def('dash', [.25, .75, 0], .52, .74);
  add('dash', 'trim', [rbox(.36, .20, 1.62, .07, [.98, 1.17, 0], [0, 0, 0], 4), rbox(.26, .24, 1.56, .06, [.94, 1.0, 0], [0, 0, -.15], 4), rbox(.20, .06, .40, .025, [.90, 1.285, -.40])]);
  add('dash', 'leather', rbox(.04, .07, .62, .015, [.80, 1.12, .42]));
  add('dash', 'gloss', [rbox(.022, .185, .32, .008, [.79, 1.17, 0], [0, 0, .12]), rbox(.022, .13, .33, .008, [.83, 1.235, -.40], [0, 0, .12])]);
  add('dash', 'screen', [rbox(.006, .16, .29, .002, [.777, 1.17, 0], [0, 0, .12]), rbox(.006, .105, .30, .002, [.817, 1.235, -.40], [0, 0, .12])]);
  def('steerwheel', [-.25, 1.0, 0], .50, .70);
  { const c = [.60, 1.10, -.40], r = [0, Math.PI / 2, 0], g = [torus(.185, .016, [0, 0, 0], [0, 0, 0], 12, 48), rbox(.13, .10, .05, .02, [0, -.01, 0]), box(.30, .03, .02, [0, 0, 0]), box(.035, .17, .02, [0, -.09, 0])].map(x => place(place(x, [0, 0, 0], r), c, [0, 0, .42]));
    add('steerwheel', 'cloth', g); add('steerwheel', 'steel', rod([.60, 1.10, -.40], [.86, .98, -.40], .022)); }
  const seat = (x, z, w, h = 1) => [rbox(.52, .15, w, .06, [x, .84, z], [0, 0, .06], 4), rbox(.15, .60 * h, w * .96, .06, [x - .30, 1.15, z], [0, 0, .22], 4)];
  def('seatsF', [.1, .70, 0], .54, .78);
  both('seatsF', 'leather', [...seat(.16, .42, .54), rbox(.09, .17, .27, .04, [-.245, 1.535, .42], [0, 0, .15], 4)]);
  both('seatsF', 'cloth', [rbox(.44, .12, .13, .05, [.16, .875, .64], [0, 0, .06]), rbox(.44, .12, .13, .05, [.16, .875, .20], [0, 0, .06])]);
  both('seatsF', 'steel', [box(.5, .05, .05, [.14, .735, .25]), box(.5, .05, .05, [.14, .735, .60]), rod([-.235, 1.42, .36], [-.25, 1.52, .36], .007), rod([-.235, 1.42, .48], [-.25, 1.52, .48], .007)]);
  def('seatsR', [-.3, .75, 0], .56, .80);
  add('seatsR', 'leather', [...seat(-.70, 0, 1.44, 1), ...[-.48, 0, .48].map(z => rbox(.08, .14, .25, .04, [-1.075, 1.50, z], [0, 0, .12], 4))]);
  add('seatsR', 'steel', box(.40, .10, 1.3, [-.72, .73, 0]));
  def('console', [0, .55, 0], .50, .72);
  add('console', 'trim', [rbox(.95, .26, .27, .05, [.38, .84, 0], [0, 0, 0], 4)]);
  add('console', 'leather', rbox(.42, .05, .26, .02, [.10, .985, 0]));
  add('console', 'gloss', [rbox(.10, .10, .05, .02, [.62, 1.0, -.05]), cyl(.04, .04, .02, 'y', [.44, .975, .06], 20), cyl(.04, .04, .02, 'y', [.44, .975, -.04], 20)]);
  def('floor', [0, .35, 0], .58, .80);
  add('floor', 'carpet', [box(2.18, .05, 1.70, [-.03, .665, 0]), rbox(2.1, .12, .34, .04, [-.03, .70, 0])]);
  add('floor', 'steel', [.7, .2, -.3, -.85].map(x => box(.08, .05, 1.5, [x, .625, 0])));

  /* --- engine --- */
  def('engine', [.10, .70, 0], .62, .90);
  { const cx = 1.72, y = .80;
    add('engine', 'cast', [rbox(.52, .22, .34, .03, [cx, y - .03, 0]), cyl(.15, .15, .10, 'x', [cx - .30, y - .06, 0], 28)]);
    add('engine', 'alu', [rbox(.46, .13, .27, .03, [cx, y - .20, 0]), rbox(.05, .42, .46, .02, [cx + .28, y + .05, 0])]);
    for (const s of [-1, 1]) {
      const a = s * .5236;
      const T = (g) => place(g, [cx, y + .02, 0], [a, 0, 0]);
      add('engine', 'cast', T(rbox(.50, .20, .17, .015, [0, .15, 0])));
      add('engine', 'alu', T(rbox(.51, .11, .19, .015, [0, .30, 0])));
      add('engine', 'black', [T(rbox(.52, .06, .20, .025, [0, .375, 0])), ...[-.16, 0, .16].map(x => T(rbox(.05, .05, .07, .012, [x, .42, 0])))]);
    }
    add('engine', 'black', [rbox(.44, .13, .26, .05, [cx, y + .36, 0], [0, 0, 0], 4), ...[-.15, 0, .15].flatMap(x => [-1, 1].map(s => tube([[cx + x, y + .38, s * .08], [cx + x, y + .34, s * .16], [cx + x, y + .25, s * .15]], .026, 10)))]);
    const px = cx + .325; // accessory drive
    add('engine', 'steel', [cyl(.085, .085, .03, 'x', [px, y - .06, 0], 32), cyl(.055, .055, .03, 'x', [px, y + .12, .20], 28), cyl(.045, .045, .03, 'x', [px, y + .15, -.19], 28), cyl(.035, .035, .03, 'x', [px, y + .05, .06], 24), cyl(.06, .06, .03, 'x', [px, y - .08, -.20], 28)]);
    add('engine', 'rubber', tube([[px, y - .145, 0], [px, y - .05, .10], [px, y + .10, .255], [px, y + .175, .21], [px, y + .09, .06], [px, y + .20, -.18], [px, y + .14, -.235], [px, y - .08, -.262], [px, y - .14, -.20]], .010, 80, 6, true));
    add('engine', 'alu', [cyl(.065, .065, .13, 'x', [px - .09, y + .12, .20], 24), cyl(.06, .06, .15, 'x', [px - .10, y - .08, -.20], 24)]);
    add('engine', 'gloss', cyl(.045, .045, .11, 'y', [cx + .15, y - .27, .12], 20)); }
  def('turbos', [0, .25, 0], .66, .92);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L', z = s * .375, x = 1.70, y = .70; node('turbos', w, [0, 0, 0]);
    add('turbos', 'heat', [torus(.052, .030, [x - .05, y, z], [0, Math.PI / 2, 0], 14, 28), cyl(.045, .05, .06, 'x', [x - .10, y, z], 20), ...[-.15, 0, .15].map(k => tube([[1.72 + k, .87, s * .24], [1.72 + k, .82, s * .33], [1.70 + k * .4, .75, s * .36], [x - .04, y + .06, z]], .019, 14))], w);
    add('turbos', 'alu', [torus(.052, .027, [x + .07, y, z], [0, Math.PI / 2, 0], 14, 28), cyl(.036, .036, .05, 'x', [x + .12, y, z], 20), cyl(.035, .035, .10, 'x', [x + .01, y, z], 18), cyl(.03, .03, .05, 'y', [x + .02, y - .08, z], 14)], w); }
  def('intake', [.15, .95, 0], .46, .74);
  add('intake', 'black', [rbox(.34, .20, .26, .04, [2.12, 1.10, .60], [0, 0, 0], 4), tube([[1.98, 1.12, .52], [1.88, 1.14, .46], [1.84, .98, .47], [1.83, .78, .43], [1.82, .71, .38]], .036, 40), tube([[2.12, 1.14, .47], [2.16, 1.18, .2], [2.10, 1.17, -.25], [1.95, 1.02, -.47], [1.84, .80, -.44], [1.82, .71, -.38]], .032, 50)]);
  add('intake', 'alu', [tube([[1.77, .63, .375], [1.95, .56, .42], [2.30, .52, .42], [2.42, .56, .36]], .030, 34), tube([[1.77, .63, -.375], [1.95, .56, -.42], [2.30, .52, -.42], [2.42, .56, -.36]], .030, 34), tube([[2.40, .66, -.30], [2.26, .82, -.30], [2.12, 1.10, -.12], [1.98, 1.17, 0]], .034, 34)]);
  def('radiator', [.70, .55, 0], .38, .64);
  add('radiator', 'alu', [box(.045, .50, .80, [2.42, .86, 0]), box(.03, .44, .76, [2.475, .88, 0]), box(.06, .16, .74, [2.44, .56, 0])]);
  add('radiator', 'black', [box(.07, .52, .05, [2.42, .86, .42]), box(.07, .52, .05, [2.42, .86, -.42]), rbox(.05, .07, 1.30, .015, [2.44, 1.145, 0]), torus(.205, .016, [2.36, .86, .19], [0, Math.PI / 2, 0], 6, 36), torus(.205, .016, [2.36, .86, -.19], [0, Math.PI / 2, 0], 6, 36),
    ...[-.19, .19].flatMap(z => [cyl(.05, .05, .05, 'x', [2.355, .86, z], 18), ...Array.from({ length: 7 }, (_, i) => place(box(.008, .16, .05, [0, .12, 0], [0, .5, 0]), [2.36, .86, z], [i / 7 * Math.PI * 2, 0, 0]))]), tube([[2.40, 1.08, .30], [2.28, 1.09, .26], [2.12, 1.0, .18], [2.02, .92, .12]], .022, 24), tube([[2.40, .64, -.32], [2.25, .60, -.24], [2.05, .64, -.12]], .022, 24)]);
  { const f = []; for (let i = 0; i < 22; i++) f.push(box(.004, .004, .74, [2.492, .68 + i * .0185, 0])); add('radiator', 'steel', f); }
  def('battery', [.10, .95, .35], .40, .66);
  add('battery', 'black', [rbox(.19, .19, .28, .012, [1.36, 1.10, .60]), box(.24, .02, .32, [1.36, .995, .60])]);
  add('battery', 'trim', rbox(.195, .02, .285, .006, [1.36, 1.20, .60]));
  add('battery', 'red', [cyl(.014, .014, .03, 'y', [1.42, 1.215, .69], 12), tube([[1.42, 1.225, .69], [1.50, 1.20, .60], [1.60, 1.05, .45], [1.62, .85, .30]], .009, 24)]);
  add('battery', 'steel', cyl(.014, .014, .03, 'y', [1.42, 1.215, .51], 12));
  def('exhaust', [0, -.55, 0], .34, .60, chassis);
  add('exhaust', 'heat', [tube([[1.60, .70, .375], [1.48, .62, .34], [1.30, .54, .30], [.95, .50, .28]], .033, 34), tube([[1.60, .70, -.375], [1.46, .60, -.32], [1.25, .47, -.16], [1.00, .45, .08], [.75, .48, .24]], .033, 40), cyl(.07, .07, .26, 'x', [1.08, .52, .285], 24), tube([[.95, .50, .28], [.5, .49, .27], [0, .50, .28], [-.35, .51, .29]], .036, 30)]);
  add('exhaust', 'alu', [place(cyl(.10, .10, .66, 'x', [0, 0, 0], 32), [-.68, .515, .30], [0, 0, 0], [1, .8, 1.35]), tube([[-1.0, .52, .30], [-1.32, .62, .34], [-1.60, .73, .38], [-1.95, .74, .39], [-2.22, .60, .50], [-2.42, .46, .74], [-2.48, .435, .88]], .032, 60)]);
  add('exhaust', 'chrome', tube([[-2.455, .447, .80], [-2.50, .43, .945]], .040, 8));

  /* --- drivetrain --- */
  def('gearbox', [0, -.42, 0], .60, .88, chassis);
  add('gearbox', 'alu', lathe([[0, -.02], [.19, 0], [.20, .04], [.165, .14], [.15, .2], [.15, .50], [.13, .56], [.12, .72], [.09, .80], [0, .80]].map(p => p), 'x', [1.36, .66, 0], 32).applyMatrix4(new THREE.Matrix4().makeTranslation(-1.36, -.66, 0)).applyMatrix4(new THREE.Matrix4().makeRotationY(Math.PI)).applyMatrix4(new THREE.Matrix4().makeTranslation(1.36, .66, 0)));
  add('gearbox', 'cast', [rbox(.40, .07, .28, .02, [.96, .515, 0]), ...Array.from({ length: 9 }, (_, i) => torus(.152, .006, [1.10 - i * .045, .66, 0], [0, Math.PI / 2, 0], 6, 32))]);
  add('gearbox', 'black', rbox(.42, .02, .30, .008, [.96, .482, 0]));
  def('transfer', [-.10, -.55, 0], .56, .84, chassis);
  add('transfer', 'alu', [rbox(.22, .28, .30, .05, [.44, .64, 0], [0, 0, 0], 4), rbox(.17, .24, .26, .05, [.44, .58, -.20], [0, 0, 0], 4), cyl(.07, .085, .16, 'x', [.27, .66, 0], 24), cyl(.05, .06, .10, 'x', [.56, .54, -.24], 20)]);
  add('transfer', 'black', rbox(.10, .10, .10, .02, [.40, .77, .12]));
  const uj = (p, r = .032) => [box(r * 1.1, r * 2.6, r * 1.1, p), box(r * 1.1, r * 1.1, r * 2.6, p), cyl(r * 1.5, r * 1.5, .02, 'x', [p[0] + .045, p[1], p[2]], 18), cyl(r * 1.5, r * 1.5, .02, 'x', [p[0] - .045, p[1], p[2]], 18)];
  def('shaftR', [0, -.70, 0], .44, .70, chassis);
  add('shaftR', 'alu', [rod([.10, .655, 0], [-1.50, .465, 0], .055, 28), rod([.16, .662, 0], [.10, .655, 0], .035, 20), rod([-1.50, .465, 0], [-1.56, .458, 0], .035, 20)]);
  add('shaftR', 'steel', [...uj([.17, .66, 0]), ...uj([-1.58, .455, 0])]);
  def('shaftF', [.05, -.70, 0], .46, .72, chassis);
  add('shaftF', 'steel', [rod([.64, .54, -.24], [1.58, .50, -.24], .028, 20), ...uj([.63, .54, -.24], .024), ...uj([1.60, .50, -.24], .024)]);
  def('diffF', [.20, -.60, 0], .54, .80, chassis);
  add('diffF', 'alu', [ball(.125, [FX - .02, .47, -.20], [1.1, .95, .9], 24), cyl(.05, .07, .14, 'x', [FX - .16, .49, -.24], 20), cyl(.04, .045, .42, 'z', [FX, .46, .10], 20), cyl(.055, .055, .05, 'z', [FX, .46, .31], 20)]);
  def('halfshafts', [0, -.50, 0], .50, .76, chassis);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L'; node('halfshafts', w, [FX, .46, s * .34]);
    add('halfshafts', 'steel', rod([FX, .46, s * .36], [FX, .40, s * .78], .017, 14), w);
    add('halfshafts', 'rubber', [...[0, 1, 2, 3].map(i => cyl(.040 - i * .005, .040 - i * .005, .016, 'z', [FX, .457 - i * .003, s * (.375 + i * .02)], 18)), ...[0, 1, 2, 3].map(i => cyl(.026 + i * .006, .026 + i * .006, .016, 'z', [FX, .415 - i * .003, s * (.68 + i * .02)], 18))], w); }
  def('axleR', [-.05, -.60, 0], .48, .78, chassis); node('axleR', 'axle', [RX, HUB, 0]);
  add('axleR', 'cast', [ball(.165, [RX, HUB + .01, 0], [.95, 1, .95], 28), cyl(.05, .095, .20, 'x', [RX + .20, HUB + .055, 0], 24), cyl(.045, .06, .60, 'z', [RX, HUB, .42], 22), cyl(.045, .045, .60, 'z', [RX, HUB, -.42], 22), ...[-.52, .52].map(z => box(.13, .03, .09, [RX, HUB + .055, z]))], 'axle');
  add('axleR', 'steel', [lathe([[0, .0], [.10, .0], [.135, -.03], [.14, -.04], [0, -.04]].map(p => [p[0], -p[1]]), 'x', [RX - .115, HUB + .01, 0], 28), ...Array.from({ length: 10 }, (_, i) => cyl(.008, .008, .014, 'x', [RX - .125, HUB + .01 + Math.sin(i * .628) * .128, Math.cos(i * .628) * .128], 6))], 'axle');

  /* --- chassis --- */
  def('frame', [0, 0, 0], .9, 1, chassis);
  const rail = s => beam([[2.55, .60, s * .40], [2.30, .605, s * .40], [2.05, .62, s * .405], [1.60, .645, s * .41], [1.28, .60, s * .43], [1.05, .555, s * .445], [.4, .55, s * .45], [-.75, .55, s * .45], [-1.15, .60, s * .45], [-1.50, .70, s * .45], [-1.95, .745, s * .45], [-2.40, .72, s * .45], [-2.878, .705, s * .45]], .072, .165, 90);
  add('frame', 'frame', [rail(1), rail(-1)]);
  add('frame', 'frame', [cyl(.04, .04, .82, 'z', [2.47, .60, 0], 18), box(.12, .07, .80, [2.12, .50, 0]), box(.14, .06, .82, [1.45, .50, 0]), box(.16, .06, .86, [.72, .485, 0]), box(.10, .10, .86, [-.55, .55, 0]), box(.10, .12, .86, [-1.28, .66, 0]), cyl(.045, .045, .86, 'z', [-1.80, .78, 0], 18), box(.10, .10, .86, [-2.35, .72, 0]), box(.09, .13, .90, [-2.84, .70, 0])]);
  both('frame', 'frame', [...[1.02, .12, -.98].map(x => box(.11, .05, .16, [x, .60, .56])), box(.16, .34, .07, [FX, .82, .46], [.12, 0, 0]), box(.12, .10, .10, [-1.13, .62, .52]), box(.10, .14, .09, [-2.56, .64, .52])]);
  both('frame', 'rubber', [1.02, .12, -.98].map(x => cyl(.04, .045, .05, 'y', [x, .635, .60], 16)));
  def('skid', [.1, -.85, 0], .20, .46, chassis);
  add('skid', 'steel', [shell((u, v) => [lerp(2.56, 1.50, u), .425 + .10 * Math.max(0, 1 - u * 4) ** 2, lerp(-.36, .36, v)], 14, 4, { thick: .005, from: [2, 1, 0] }), shell((u, v) => [lerp(.80, .18, u), .44, lerp(-.30, .26, v)], 4, 4, { thick: .005, from: [.5, 1, 0] })]);
  def('armsF', [0, -.30, 0], .62, .86, chassis);
  def('coilovers', [0, .30, 0], .58, .84, chassis);
  def('brakesF', [0, 0, 0], .40, .66, chassis);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L';
    node('armsF', 'lo' + w, [FX, .47, s * .44]); node('armsF', 'up' + w, [FX, .80, s * .52]); node('armsF', 'kn' + w, [FX, HUB, s * .80]);
    add('armsF', 'steel', [beam([[FX + .20, .475, s * .44], [FX + .12, .45, s * .60], [FX, .365, s * .775]], .06, .045, 12), beam([[FX - .24, .475, s * .44], [FX - .14, .45, s * .60], [FX, .365, s * .775]], .06, .045, 12), box(.22, .02, .16, [FX, .425, s * .62], [s * .45, 0, 0])], 'lo' + w);
    add('armsF', 'steel', [beam([[FX + .12, .80, s * .52], [FX + .06, .79, s * .64], [FX, .765, s * .735]], .032, .03, 10), beam([[FX - .12, .80, s * .52], [FX - .06, .79, s * .64], [FX, .765, s * .735]], .032, .03, 10)], 'up' + w);
    add('armsF', 'cast', [tube([[FX, .37, s * .775], [FX, .46, s * .785], [FX - .01, .60, s * .755], [FX, .755, s * .735]], .028, 20), cyl(.06, .07, .09, 'z', [FX, HUB, s * .79], 24)], 'kn' + w);
    node('coilovers', w, [FX, 1.0, s * .535]);
    add('coilovers', 'spring', coil([FX, .56, s * .60], [FX, .90, s * .55], .062, .0085, 6.5), w);
    add('coilovers', 'cast', [rod([FX, .44, s * .625], [FX, .72, s * .578], .028, 18), cyl(.07, .07, .015, 'y', [FX, .565, s * .60], 24), cyl(.075, .07, .03, 'y', [FX, .92, s * .547], 24)], w);
    add('coilovers', 'chrome', rod([FX, .70, s * .58], [FX, .95, s * .542], .011, 12), w);
    node('brakesF', w, [FX, HUB, s * TF]);
    add('brakesF', 'disc', [disc(.175, .10, .034, [FX, HUB, s * .815]), cyl(.085, .085, .06, 'z', [FX, HUB, s * .835], 28)], w);
    add('brakesF', 'caliper', rbox(.10, .20, .11, .025, [FX - .135, HUB + .045, s * .815], [0, 0, .32]), w); }
  function disc(ro, ri, t, p) { const g = [lathe([[ri, -t / 2], [ro, -t / 2], [ro, -t / 6], [ri, -t / 6], [ri, -t / 2]], 'z', p, 48), lathe([[ri, t / 6], [ro, t / 6], [ro, t / 2], [ri, t / 2], [ri, t / 6]], 'z', p, 48)]; for (let i = 0; i < 24; i++) { const a = i / 24 * Math.PI * 2, r = (ri + ro) / 2; g.push(box((ro - ri) * .95, .006, t / 3, [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, p[2]], [0, 0, a])); } return merge(g); }
  def('steering', [.35, -.45, 0], .56, .82, chassis);
  add('steering', 'alu', [cyl(.03, .03, .76, 'z', [2.06, .50, 0], 20), cyl(.045, .045, .20, 'z', [2.06, .50, -.12], 20), cyl(.04, .04, .16, 'z', [2.13, .52, .10], 20)]);
  both('steering', 'steel', [rod([2.06, .50, .38], [1.99, .43, .76], .011), ball(.022, [1.99, .43, .76])]);
  both('steering', 'rubber', [0, 1, 2, 3, 4].map(i => cyl(.036 - i * .003, .036 - i * .003, .014, 'z', [2.06, .50, .385 + i * .02], 16)));
  def('leaf', [-.05, -.40, 0], .52, .80, chassis);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L'; node('leaf', w, [RX, .60, s * .52]);
    const L = (x0, x1, y0, dy) => beam([[RX + x0, y0 + .135 * (x0 / .72) ** 2, s * .52], [RX + x0 * .5, y0 + .034 * (x0 / .72) ** 2, s * .52], [RX, y0, s * .52], [RX + x1 * .5, y0 + .034 * (x1 / .72) ** 2, s * .52], [RX + x1, y0 + .135 * (x1 / .72) ** 2, s * .52]], .065, .011, 26);
    add('leaf', 'spring', [L(.72, -.72, .492), L(.56, -.60, .479), L(.32, -.34, .466), rod([RX - .72, .627, s * .49], [RX - .74, .70, s * .49], .010), rod([RX - .72, .627, s * .55], [RX - .74, .70, s * .55], .010)], w);
    add('leaf', 'steel', [box(.13, .018, .09, [RX, .507, s * .52]), ...[-.045, .045].flatMap(x => [-.042, .042].map(z => rod([RX + x, .33, s * .52 + z], [RX + x, .515, s * .52 + z], .007))), box(.13, .012, .10, [RX, .335, s * .52])], w); }
  def('shocksR', [0, .05, 0], .54, .82, chassis);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L', d = s > 0 ? 1 : -1; node('shocksR', w, [RX + d * .24, .80, s * .40]);
    add('shocksR', 'cast', rod([RX + d * .08, .36, s * .60], [RX + d * .165, .60, s * .49], .029, 20), w);
    add('shocksR', 'steel', rod([RX + d * .15, .56, s * .51], [RX + d * .24, .80, s * .40], .018, 14), w); }
  def('brakesR', [0, 0, 0], .42, .68, chassis);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L'; node('brakesR', w, [RX, HUB, s * TR]);
    add('brakesR', 'disc', [disc(.168, .10, .02, [RX, HUB, s * .80]), cyl(.08, .08, .06, 'z', [RX, HUB, s * .83], 28)], w);
    add('brakesR', 'caliper', [rbox(.09, .16, .09, .022, [RX + .135, HUB + .04, s * .80], [0, 0, -.3]), cyl(.028, .028, .09, 'z', [RX + .15, HUB + .02, s * .725], 16)], w); }
  def('tank', [-.05, -.62, -.0], .30, .58, chassis);
  add('tank', 'black', [rbox(1.25, .24, .30, .07, [-.28, .56, -.245], [0, 0, 0], 4)]);
  add('tank', 'steel', [.12, -.62].map(x => box(.05, .255, .315, [x, .557, -.245])));
  add('tank', 'rubber', tube([[-.88, .60, -.26], [-1.10, .66, -.34], [-1.25, .88, -.70], [-1.343, 1.10, -.92]], .028, 30));
  def('spare', [-.15, -.80, 0], .24, .52, chassis); node('spare', 'w', [-2.37, .565, 0]);
  add('spare', 'rubber', place(tyre(.375, .20, false), [-2.37, .565, 0], [Math.PI / 2, 0, 0]), 'w');
  add('spare', 'steel', [place(lathe([[.23, -.08], [.20, -.06], [.19, .03], [.06, .04], [.06, .03], [.18, .02], [.19, -.06], [.225, -.09]], 'z', [0, 0, 0], 40), [-2.37, .565, 0], [Math.PI / 2, 0, 0])], 'w');
  def('hitch', [-.55, -.30, 0], .22, .48, chassis);
  add('hitch', 'frame', [box(.08, .08, 1.0, [-2.86, .585, 0]), box(.24, .065, .065, [-2.98, .565, 0]), ...[-.45, .45].map(z => box(.16, .16, .015, [-2.82, .64, z])), box(.03, .09, .09, [-3.09, .565, 0])]);

  /* wheels */
  for (const [id, x, z, vz] of [['wheelFL', FX, -TF, -1], ['wheelFR', FX, TF, 1], ['wheelRL', RX, -TR, -1], ['wheelRR', RX, TR, 1]]) {
    def(id, [0, 0, vz * 1.0], .08, .38, chassis);
    const st = node(id, 'steer', [x, HUB, z]), sp = new THREE.Group(); st.add(sp); parts[id].spin = sp; parts[id].s = vz;
  }

  /* merge */
  for (const k in bin) {
    const [id, n, mat] = k.split('|'), P = parts[id], nd = P.nodes[n], g = merge(bin[k]);
    g.translate(-nd.userData.pivot[0], -nd.userData.pivot[1], -nd.userData.pivot[2]);
    const m = new THREE.Mesh(g, mats[mat]); m.userData = { part: id, mat, pivot: nd.userData.pivot };
    m.castShadow = !/glass|lens/.test(mat); m.receiveShadow = true; nd.add(m); P.meshes.push(m);
  }
  const truck = { root, body, chassis, parts, mats, conf: {}, extras: {} };
  truck.setWheels = (rim, tyreKey) => {
    for (const id of ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']) {
      const P = parts[id]; P.spin.clear(); P.meshes.length = 0;
      const [r, nuts, barrel] = wheelRim(rim), dark = rim === 'sport' || rim === 'bead';
      for (const [g, m] of [[wheelTyre(tyreKey), 'rubber'], [r, dark ? 'rimDark' : 'rim'], [nuts, 'chrome'], [barrel, 'barrel']]) {
        const me = new THREE.Mesh(g, mats[m]); me.userData = { part: id, mat: m, shared: true }; me.castShadow = me.receiveShadow = true;
        if (P.s < 0) me.rotation.y = Math.PI; P.spin.add(me); P.meshes.push(me);
      }
    }
    truck.R = TYRES[tyreKey].d / 2000;
  };
  // travel: wheel movement relative to the body (up positive), metres
  truck.pose = (tr = [0, 0, 0, 0], steer = 0, spin = null) => {
    const [fl, fr, rl, rr] = tr, N = (p, n) => parts[p].nodes[n];
    const fw = (id, w, s, d) => {
      const st = N(id, 'steer'); st.position.y = HUB + d; st.rotation.y = steer;
      const br = N('brakesF', w); br.position.y = HUB + d; br.rotation.y = steer;
      N('armsF', 'lo' + w).rotation.x = -s * Math.asin(clamp(d / .335, -.8, .8));
      N('armsF', 'up' + w).rotation.x = -s * Math.asin(clamp(d / .30, -.8, .8));
      const kn = N('armsF', 'kn' + w); kn.position.y = HUB + d; kn.rotation.y = steer;
      N('coilovers', w).scale.y = clamp(1 - d * .55 / .56, .6, 1.5);
      N('halfshafts', w).rotation.x = -s * Math.atan(d / .44);
    };
    fw('wheelFL', 'L', -1, fl); fw('wheelFR', 'R', 1, fr);
    const mid = (rl + rr) / 2, roll = Math.atan((rl - rr) / (2 * TR));
    const ax = N('axleR', 'axle'); ax.position.y = HUB + mid; ax.rotation.x = roll;
    for (const [w, s, id] of [['L', -1, 'wheelRL'], ['R', 1, 'wheelRR']]) {
      const y = mid - Math.sin(roll) * s * TR;
      for (const n of [N(id, 'steer'), N('brakesR', w)]) { n.position.y = HUB + y; n.rotation.x = roll; }
      const ly = mid - Math.sin(roll) * s * .52;
      const lf = N('leaf', w); lf.scale.y = clamp(1 - ly * 5.5, -.6, 2.4); lf.position.y = .60 + ly * .28;
      N('shocksR', w).scale.y = clamp(1 - ly / .44, .5, 1.6);
    }
    N('axleR', 'axle');
    parts.shaftR.nodes.main.rotation.z = 0; parts.shaftR.nodes.main.position.y = mid * .5;
    if (spin != null) for (const id of ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']) parts[id].spin.rotation.z = -spin;
  };
  truck.explode = t => { for (const id in parts) { const p = parts[id]; p.group.position.copy(p.vec).multiplyScalar(smooth(p.t0, p.t1, t)); splitLR(p, smooth(p.t0, p.t1, t)); } };
  // pairs move apart sideways as well
  const spread = { mirrors: .55, liners: .55, turbos: .35, armsF: .45, coilovers: .45, brakesF: .55, brakesR: .55, leaf: .40, shocksR: .35, halfshafts: .30 };
  function splitLR(p, k) { const d = spread[p.id]; if (!d) return; for (const n in p.nodes) { const s = n.endsWith('R') ? 1 : n.endsWith('L') ? -1 : 0; if (s) p.nodes[n].position.z = p.nodes[n].userData.pivot[2] + s * d * k; } }
  truck.setWheels('steel', 'stock'); truck.pose();
  return truck;
}
