// Ford F-150, 14th generation, SuperCrew 5.5-ft box, 4x4. Own procedural model, metres.
// Axes: x forward, y up, z to the right (passenger side). Origin: ground, middle of the wheelbase.
// Fixed points come from Ford's Body Builders Layout Book and 2021 technical specifications:
// wheelbase 3694, front overhang 955, rear overhang 1235, front axle to back of cab 3002, box gap 16,
// body width 2030, bumper width 1970, height 1961, windshield 56.5 deg, box floor 1130 below the roof,
// box 1705 x 1285/1656 x 543, rear frame width 972, rail width 72, frame end 1031 behind the axle, track 1725/1735.
import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, torus, lathe, tube, rod, coil, beam, extrude, f150, merge, mirrorZ, place, clamp, lerp, smooth } from './geo.js';

export const FX = 1.847, RX = -1.847, TF = 0.8625, TR = 0.8675, HUB = 0.395, R0 = 0.408;
const CAB = -1.155, BOX0 = -1.171, BOX1 = -2.995, FLOOR = 0.831, RAIL = 1.374;

/* ---------- body surfaces ---------- */
export function halfW(x, y) {
  let w;
  if (y < 1.335) {
    w = 0.952 + 0.052 * smooth(0.48, 0.74, y) - 0.028 * smooth(1.17, 1.335, y);
    w += 0.013 * Math.exp(-(((y - 1.14) / 0.032) ** 2));
    const door = smooth(1.12, 0.95, x) * smooth(-1.12, -0.9, x);
    w -= 0.017 * Math.exp(-(((y - 0.79) / 0.085) ** 2)) * door;
  } else { const d = y - 1.335; w = 0.976 - 0.36 * d - 0.17 * d * d; }
  if (x > 1.95) w -= 0.05 * ((x - 1.95) / 0.5) ** 2;
  if (x < -2.7) w -= 0.028 * ((x + 2.7) / 0.35) ** 2;
  return w;
}
const sideN = (s, x, y) => { const h = .004; return [-(halfW(x + h, y) - halfW(x - h, y)) / (2 * h), -(halfW(x, y + h) - halfW(x, y - h)) / (2 * h), s]; };
const planX = z => 2.722 - 0.045 * (z / 0.8) ** 2 - 0.28 * Math.max(0, (z - 0.62) / 0.33) ** 2.6;
const planB = z => 2.803 - 0.04 * (z / 0.8) ** 2 - 0.34 * Math.max(0, (z - 0.66) / 0.325) ** 2.8;
const ARCH = 0.505;
const arch = (x, xc) => { const d = Math.abs(x - xc) / ARCH; return d >= 1 ? -9 : 0.40 + 0.505 * (1 - d ** 2.5) ** (1 / 2.5); };
const archStops = (x0, x1, xc, step = 0.045) => {
  const s = [x0, x1];
  for (let x = Math.min(x0, x1); x < Math.max(x0, x1); x += step) s.push(x);
  for (let k = 0; k <= 9; k++) { const d = ARCH * (1 - 0.35 * (k / 9) ** 3); s.push(xc + d, xc - d); }
  const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
  const a = s.filter(x => x >= lo && x <= hi).sort((p, q) => q - p), o = [a[0]];
  for (const x of a) if (o[o.length - 1] - x > 0.0015) o.push(x);
  o[o.length - 1] = lo;
  return o;
};
const byX = (xs, f) => { const a = xs[0], b = xs[xs.length - 1]; return [u => a + (b - a) * u, xs.map(x => (x - a) / (b - a)), f]; };
const belt = x => 1.327 - 0.062 * smooth(0.50, 0.64, x);
const pillarY = x => 1.28 + (1.06 - x) / 1.565;            // outer front edge of the greenhouse
const pillarX = y => 1.06 - (y - 1.28) * 1.565;
const backX = y => CAB + 0.012 + Math.max(0, y - 1.33) * 0.13;

// Side patch between two height curves.
const side = (s, x0, x1, bot, top, nx, ny, o = {}) => {
  const xs = Array.isArray(nx) ? nx : Array.from({ length: nx + 1 }, (_, i) => lerp(x0, x1, i / nx));
  const a = xs[0], b = xs[xs.length - 1], off = o.off || 0;
  return shell((u, v) => { const x = a + (b - a) * u, y = lerp(bot(x), top(x), v); return [x, y, s * (halfW(x, y) + off)]; },
    xs.map(x => (x - a) / (b - a)), ny, { thick: o.thick ?? 0.018, from: [0, 1, 0], nrm: (u, v) => { const x = a + (b - a) * u; return sideN(s, x, lerp(bot(x), top(x), v)); } });
};

const cowlX = z => 1.275 - 0.13 * (z / 0.85) ** 2;
function hoodP(u, v) {
  const zE = lerp(0.868, 0.80, u), z = v * zE, a = Math.abs(v);
  const x = lerp(cowlX(z), planX(Math.abs(z)) - 0.022, u);
  let y = 1.352 - 0.085 * u - 0.05 * u ** 5 - 0.028 * a * a - 0.012 * a ** 8;
  y += 0.026 * (1 - smooth(0.46, 0.60, a)) * smooth(0, 0.12, u) * (1 - 0.95 * smooth(.45, 1, u));
  y -= 0.012 * (1 - smooth(0.10, 0.34, a)) * smooth(0, 0.2, u) * (1 - smooth(.6, .98, u));
  y -= 0.034 * smooth(0.965, 1, u);
  return [x, y, z];
}
const hoodEdge = x => { let a = 0, b = 1; for (let i = 0; i < 18; i++) { const m = (a + b) / 2; hoodP(m, 1)[0] < x ? a = m : b = m; } return hoodP(a, 1); };
const front = (s, z0, z1, y0, y1, nz, ny, off = 0, o = {}) => shell((u, v) => {
  const z = lerp(z0, z1, u), y = lerp(y0, typeof y1 === 'function' ? y1(z) : y1, v);
  return [(o.plan || planX)(Math.abs(z)) + off - (o.rake ?? 0.05) * (y - 0.9), y, s * z];
}, nz, ny, { thick: o.thick ?? 0.02, from: [0, 1, 0] });

const roofP = (u, v) => {
  const a = Math.abs(v), x = lerp(0.40 - 0.10 * v * v, -1.085, u);
  const yc = x > -0.4 ? 1.961 - 0.058 * smooth(-0.4, 0.55, x) * 1.35 : 1.961 - 0.05 * ((x + 0.4) / 0.69) ** 2;
  return [x, 1.852 + (yc - 1.852) * (1 - a ** 5) ** 0.45, v * halfW(x, 1.852)];
};
const glassP = (v, h, off = 0) => {
  const bx = 1.235 - 0.13 * v * v, by = 1.325 - 0.01 * v * v, bz = 0.835, tx = 0.40 - 0.10 * v * v, ty = 1.893 - 0.03 * v * v, tz = 0.665;
  const bow = Math.sin(h * Math.PI) * 0.02;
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
    rubber: S({ color: 0x141414, roughness: 0.94 }),
    chrome: S({ color: 0xdfe3e8, roughness: 0.13, metalness: 1 }),
    alu: S({ color: 0xaeb4ba, roughness: 0.36, metalness: 0.9 }),
    cast: S({ color: 0x80868c, roughness: 0.58, metalness: 0.7 }),
    steel: S({ color: 0x4b5057, roughness: 0.5, metalness: 0.75 }),
    frame: S({ color: 0x1c1e21, roughness: 0.55, metalness: 0.5 }),
    rim: S({ color: 0xb9bec4, roughness: 0.28, metalness: 0.95 }),
    rimDark: S({ color: 0x17191c, roughness: 0.4, metalness: 0.7 }),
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
    amber: S({ color: 0xd8791a, roughness: 0.3, emissive: 0xff8a1a, emissiveIntensity: 0.15 }),
    drl: S({ color: 0xffffff, roughness: 0.3, emissive: 0xeaf4ff, emissiveIntensity: 1.6 }),
    lamp: S({ color: 0xdfe8f2, roughness: 0.08, metalness: 0.3, emissive: 0xf2f7ff, emissiveIntensity: 0.25 }),
    screen: S({ color: 0x0a1420, roughness: 0.2, emissive: 0x3f7fb8, emissiveIntensity: 0.7 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x1c2b30, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.42, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
    glassDark: new THREE.MeshPhysicalMaterial({ color: 0x0a1012, roughness: 0.05, transparent: true, opacity: 0.72, clearcoat: 1, side: THREE.DoubleSide, depthWrite: false }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.16, clearcoat: 1, depthWrite: false }),
    orange: S({ color: 0xd8641c, roughness: 0.5 }),
    rope: S({ color: 0x8c2f22, roughness: 0.9 }),
    letters: S({ color: 0xc9cfd6, roughness: 0.25, metalness: 0.9 }),
  };
  for (const k in m) m[k].name = k;
  return m;
}

/* ---------- wheels ---------- */
const cornerP = (a, y, o = 0) => { const w = halfW(-2.85, y), c = Math.cos(a), q = Math.sin(a); return [-3.004 + .145 * (1 - Math.max(c, 0) ** .55) - o * c, y, .770 + (w - .770) * q ** .55 + o * q]; };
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
  const R = RIM + .006, L = [];
  const barrel = [[R + .012, -.105], [R + .010, -.095], [R - .012, -.088], [R - .03, -.03], [R - .03, .05], [R - .012, .088], [R + .010, .096], [R + .014, .106], [R + .006, .110], [R - .016, .098], [R - .036, .05], [R - .036, -.03], [R - .018, -.095], [R + .012, -.105]];
  L.push(lathe(barrel, 'z', [0, 0, 0], 56));
  const hub = [];
  if (style === 'stock') {
    for (let i = 0; i < 6; i++) for (const d of [-1, 1]) {
      const g = extrude([[.055, -.011], [.055, .015], [.19, .017], [R - .008, .034], [R - .008, -.006], [.18, -.011]], .022, [], .004);
      place(g, [0, 0, .045], [0, d > 0 ? 0 : 0, 0]); if (d < 0) place(g, [0, 0, 0], [0, 0, 0], [1, -1, 1]);
      hub.push(place(g, [0, 0, 0], [0, 0, i / 6 * Math.PI * 2 + d * .10]));
    }
    hub.push(cyl(.082, .09, .04, 'z', [0, 0, .045], 32), cyl(.036, .04, .02, 'z', [0, 0, .073], 24));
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
  const nuts = []; for (let i = 0; i < 6; i++) nuts.push(cyl(.0105, .0105, .028, 'z', [Math.cos(i * Math.PI / 3 + .3) * .0675, Math.sin(i * Math.PI / 3 + .3) * .0675, .072], 6));
  return [merge(L), merge(nuts)];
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
  def('hood', [1.0, 1.25, 0], .02, .30); node('hood', 'hinge', [1.25, 1.33, 0]);
  const vs = Array.from({ length: 33 }, (_, i) => { const t = i / 16 - 1; return (Math.sign(t) * Math.abs(t) ** .9 + 1) / 2; });
  add('hood', 'paint', shell((u, v) => hoodP(u, v * 2 - 1), [0, .02, .06, .12, .2, .28, .36, .44, .52, .6, .68, .76, .83, .88, .92, .95, .965, .975, .985, .993, 1], vs, { thick: .02, from: [2, 0, 0] }), 'hinge');
  add('hood', 'black', shell((u, v) => { const p = hoodP(lerp(.12, .92, u), (v * 2 - 1) * .86); p[1] -= .035; return p; }, 6, 8, { thick: .012, from: [2, 0, 0] }), 'hinge');

  for (const s of [-1, 1]) {
    const id = s < 0 ? 'fenderL' : 'fenderR';
    def(id, [.12, .05, s * .95], .06, .36);
    const xs = archStops(1.103, 2.46, FX);
    const vv = [0, .12, .24, .36, .46, .54, .62, .68, .74, .80, .84, .88, .92, .96, 1];
    const f = (u, v) => {
      const x = lerp(xs[0], xs[xs.length - 1], u), e = hoodEdge(clamp(x, 1.145, 2.6)), yS = e[1] - .062;
      const bot = Math.max(x > 2.30 ? .872 : .505, arch(x, FX));
      const zE = Math.abs(e[2]) + .005;
      if (v <= .74) { const y = lerp(bot, yS, v / .74); return [x, y, s * halfW(x, y)]; }
      const a = (v - .74) / .26 * Math.PI / 2, zs = halfW(x, yS);
      return [x, yS + .058 * Math.sin(a), s * (zE + (zs - zE) * Math.cos(a))];
    };
    add(id, 'paint', shell(f, xs.map(x => (x - xs[0]) / (xs[xs.length - 1] - xs[0])), vv, { thick: .016, from: [1.8, .9, 0], nrm: (u, v) => { if (v > .75) return null; const p = f(u, v); return sideN(s, p[0], p[1]); } }));
    add(id, 'black', archLip(FX, s, 1.35, 2.345));
    const badge = place(f150(.006), [0, 0, 0], [0, 0, 0], .052);
    add(id, 'letters', place(badge, s > 0 ? [1.19, .985, halfW(1.2, 1.0) + .002] : [1.35, .985, -halfW(1.2, 1.0) - .002], [0, s > 0 ? 0 : Math.PI, 0]));
  }
  function archLip(xc, s, x0, x1, w = .012, hgt = .03) {
    const n = 40, pts = [];
    for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, c = Math.cos(a), q = Math.sin(a); const x = xc + ARCH * Math.sign(c) * Math.abs(c) ** .8; const y = .40 + ARCH * Math.abs(q) ** .8; if (x > x0 && x < x1 || y > .55) pts.push([x, Math.max(y, .5)]); }
    const N = pts.length - 1;
    return shell((u, v) => { const k = Math.min(N - 1, Math.floor(u * N)), t = u * N - k, x = lerp(pts[k][0], pts[k + 1][0], t), y = lerp(pts[k][1], pts[k + 1][1], t);
      const dx = x - xc, dy = y - .4, l = Math.hypot(dx, dy) || 1, r = lerp(-.004, hgt, v), X = x + dx / l * r, Y = y + dy / l * r;
      return [X, Y, s * (halfW(X, clamp(Y, .5, 1.3)) + w * Math.sqrt(1 - (v * .98) ** 2) + .001)]; }, N * 2, 5, { thick: .02, from: [xc, .4, 0] });
  }

  /* doors */
  const topO = x => Math.min(1.846, pillarY(x) - .004), topG = x => Math.min(1.795, pillarY(x) - .062);
  for (const s of [-1, 1]) {
    const F = s < 0 ? 'doorFL' : 'doorFR', R = s < 0 ? 'doorRL' : 'doorRR';
    def(F, [0, 0, s * 1.25], .10, .42); node(F, 'hinge', [1.07, 0, s * .93]);
    def(R, [0, 0, s * 1.25], .14, .46); node(R, 'hinge', [.01, 0, s * .93]);
    const lo = () => .607;
    // front door
    add(F, 'paint', side(s, 1.097, .034, lo, belt, 34, [0, .1, .2, .3, .4, .5, .6, .68, .74, .78, .82, .88, .94, 1], { thick: .05 }), 'hinge');
    const xf = [1.0, .9, .8, .7, .6, .5, .4, .32, .27, .24, .21, .18, .14, .09, .034];
    add(F, 'black', side(s, 0, 0, topG, topO, xf, 2, { thick: .035 }), 'hinge');
    add(F, 'black', side(s, .095, .034, belt, topG, 2, 8, { thick: .035 }), 'hinge');
    add(F, 'glassDark', side(s, 0, 0, belt, topG, [1.02, .95, .85, .75, .64, .57, .5, .4, .3, .27, .23, .18, .09], 8, { thick: .004, off: -.012 }), 'hinge');
    add(F, 'gloss', side(s, 1.07, .04, x => belt(x) - .004, x => belt(x) + .016, 24, 1, { thick: .02, off: .004 }), 'hinge');
    // rear door
    const rr = x => Math.min(1.846, 1.846 - .10 * Math.max(0, (-.93 - x) / .05) ** 2);
    add(R, 'paint', side(s, .026, -.985, lo, belt, 28, [0, .1, .2, .3, .4, .5, .6, .68, .74, .78, .82, .88, .94, 1], { thick: .05 }), 'hinge');
    add(R, 'black', side(s, .026, -.985, () => 1.795, () => 1.846, 14, 2, { thick: .035 }), 'hinge');
    add(R, 'black', side(s, .026, -.04, belt, () => 1.795, 2, 8, { thick: .035 }), 'hinge');
    add(R, 'black', side(s, -.905, -.985, belt, () => 1.795, 2, 8, { thick: .035 }), 'hinge');
    add(R, 'glassDark', side(s, -.035, -.91, belt, () => 1.797, 12, 8, { thick: .004, off: -.012 }), 'hinge');
    add(R, 'gloss', side(s, .02, -.98, x => belt(x) - .004, x => belt(x) + .016, 12, 1, { thick: .02, off: .004 }), 'hinge');
    // handles, inner trims
    for (const [d, x] of [[F, .16], [R, -.84]]) {
      add(d, 'paint', rbox(.20, .032, .026, .012, [x, 1.105, s * (halfW(x, 1.105) + .024)]), 'hinge');
      add(d, 'black', rbox(.23, .06, .008, .003, [x, 1.105, s * (halfW(x, 1.105) + .002)]), 'hinge');
      add(d, 'cloth', rbox(.86, .55, .05, .02, [x + (d === F ? .38 : .33), .96, s * .895]), 'hinge');
      add(d, 'leather', rbox(.55, .07, .09, .025, [x + (d === F ? .36 : .30), 1.02, s * .85]), 'hinge');
      add(d, 'trim', rbox(.6, .12, .06, .02, [x + (d === F ? .38 : .33), .74, s * .87]), 'hinge');
    }
  }

  /* cab shell */
  def('cab', [0, 2.35, 0], .30, .62);
  add('cab', 'paint', shell((u, v) => roofP(u, v * 2 - 1), [0, .015, .05, .1, .2, .3, .4, .5, .6, .7, .8, .9, .96, 1], Array.from({ length: 37 }, (_, i) => (1 + Math.sin((i / 36 - .5) * Math.PI)) / 2), { thick: .025, from: [-.3, 1, 0] }));
  for (const s of [-1, 1]) {
    // A-pillar
    add('cab', 'paint', shell((t, v) => { const y = lerp(1.285, 1.853, t), h = clamp((y - 1.315) / .548), a = glassP(1, h, .004), X = pillarX(y), Z = halfW(X, y); const k = v, m = Math.sin(k * Math.PI) * .012; return [lerp(a[0], X, k) + m, lerp(a[1], y, k) + m, s * (lerp(a[2], Z, k) + m)]; }, 16, 5, { thick: .03, from: [-.2, 1.2, 0] }));
    // quarter behind the rear door, rounded into the back
    add('cab', 'paint', shell((u, v) => { const y = lerp(.62, 1.853, v), xb = backX(y), x = lerp(-.99, xb, u), k = clamp((x - xb) / .055); return [x, y, s * (halfW(x, y) - .055 * (1 - Math.sqrt(1 - (1 - k) ** 2)))]; }, [0, .25, .5, .67, .75, .83, .9, .95, .98, 1], 20, { thick: .02, from: [-.6, 1, 0] }));
    // sill and door frames behind the doors
    add('cab', 'paint', side(s, 1.10, -1.14, () => .50, () => .60, 20, 3, { thick: .06 }));
    add('cab', 'paint', side(s, .075, -.015, () => .6, () => 1.84, 2, 12, { thick: .06, off: -.056 }));
    add('cab', 'black', beam([[1.05, .60, s * .86], [0, .60, s * .87], [-1.1, .60, s * .87]], .10, .07, 6));
    add('cab', 'paint', beam([[1.02, 1.25, s * .85], [.6, 1.57, s * .74], [.25, 1.80, s * .67], [-.1, 1.85, s * .67], [-1.05, 1.84, s * .67]], .05, .05, 24));
  }
  const back = (z0, z1, y0, y1, nz, ny) => shell((u, v) => { const z = lerp(z0, z1, u), y = lerp(y0, y1, v); return [backX(y) + .03 * Math.max(0, (Math.abs(z) - .7) / .25) ** 2, y, z]; }, nz, ny, { thick: .02, from: [0, 1, 0] });
  add('cab', 'paint', [back(-.92, .92, .56, 1.385, 16, 8), back(-.72, .72, 1.80, 1.905, 14, 2), ...[-1, 1].map(s => shell((u, v) => { const y = lerp(1.38, 1.82, v), z = lerp(.655, halfW(backX(y), y) - .05, u); return [backX(y), y, s * z]; }, 3, 8, { thick: .02, from: [0, 1, 0] }))]);
  add('cab', 'black', [
    box(.03, .72, 1.62, [1.12, .95, 0]),
    shell((u, v) => { const z = (u * 2 - 1) * .84; return [lerp(cowlX(z) + .02, 1.235 - .13 * (z / .835) ** 2 - .03, v), lerp(1.322, 1.318, v), z]; }, 20, 2, { thick: .05, from: [1.2, 0, 0] })]);
  add('cab', 'trim', box(.06, .05, .30, [-1.03, 1.925, 0]));
  add('cab', 'red', box(.012, .022, .26, [-1.092, 1.905, 0]));
  add('cab', 'paint', place(extrude([[0, 0], [.13, 0], [.045, .055], [.02, .058]], .012, [], .004), [-1.0, 1.935, -.006]));
  add('cab', 'cloth', shell((u, v) => { const p = roofP(lerp(.04, .97, u), (v * 2 - 1) * .86); p[1] -= .05; return p; }, 8, 10, { thick: .01, from: [-.3, 1, 0] }));

  /* glass */
  def('windshield', [1.0, 1.75, 0], .22, .50);
  add('windshield', 'glass', shell((u, v) => glassP(u * 2 - 1, v), 20, 12, { thick: .006, from: [0, 1, 0] }));
  add('windshield', 'black', [shell((u, v) => glassP(u * 2 - 1, lerp(0, .035, v), .003), 20, 1, { thick: .008, from: [0, 1, 0] }), rbox(.05, .035, .24, .012, [.42, 1.79, 0]), rbox(.10, .05, .10, .015, [.52, 1.80, 0], [0, 0, -.6])]);
  def('backglass', [-.75, 2.35, 0], .26, .54);
  add('backglass', 'glassDark', shell((u, v) => { const z = lerp(-.665, .665, u), y = lerp(1.38, 1.805, v); return [backX(y) + .004, y, z]; }, 6, 3, { thick: .006, from: [0, 1, 0] }));
  add('backglass', 'black', [-.22, .22].map(z => rod([backX(1.385) - .004, 1.385, z], [backX(1.80) - .004, 1.80, z], .008)));
  def('wipers', [1.35, 1.65, 0], .20, .46);
  for (const [z0, z1, hh] of [[-.56, .02, .085], [.10, .62, .075]]) {
    const p = (z, h) => { const g = glassP(z / .80, h, .022); return [g[0], g[1], g[2]]; };
    add('wipers', 'black', [tube([[1.24, 1.335, z0 + .04], p(z0 + .20, .05), p((z0 + z1) / 2 + .05, hh)], .008, 16, 6), tube([p(z0, hh - .02), p((z0 + z1) / 2, hh), p(z1, hh + .01)], .009, 20, 6), cyl(.018, .02, .03, 'y', [1.235, 1.33, z0 + .04], 12)]);
  }

  /* box */
  def('box', [-1.35, 1.05, 0], .18, .56);
  for (const s of [-1, 1]) {
    const xs = archStops(-2.86, BOX0, RX);
    add('box', 'paint', side(s, 0, 0, x => Math.max(x < -2.3 ? .64 : .56, arch(x, RX)), () => 1.362, xs, [0, .1, .2, .3, .42, .52, .6, .66, .70, .74, .80, .87, .94, 1], { thick: .02 }));
    add('box', 'paint', shell((u, v) => { const p = cornerP((1 - u) ** 1.0 * Math.PI / 2, lerp(.64, 1.362, v)); p[2] *= s; return p; }, 16, 10, { thick: .02, from: [-2.4, 1, 0] }));
    add('box', 'black', archLip(RX, s, RX - .5, RX + .5));
    add('box', 'black', rbox(1.83, .022, .155, .010, [(BOX0 + BOX1) / 2, 1.370, s * .898]));
    add('box', 'liner', shell((u, v) => [lerp(-1.225, -2.965, u), lerp(FLOOR, 1.365, v), s * (.828 + .006 * Math.sin(v * 9))], 2, 12, { thick: .012, from: [-2, 1, s * 2] }));
    // wheelhouse
    add('box', 'liner', shell((u, v) => { const a = Math.PI * u, r = .47; return [RX + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .6 * r, FLOOR + .234 * Math.sin(a) ** .5, s * lerp(.64, .83, v)]; }, 20, 2, { thick: .01, from: [RX, .6, s * .75] }));
    add('box', 'liner', shell((u, v) => { const a = Math.PI * u, r = .47; return [RX + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .6 * r, FLOOR + .234 * Math.sin(a) ** .5 * v, s * .642]; }, 20, 2, { thick: .01, from: [RX, 1, s * 2] }));
    for (const x of [-1.35, -2.85]) add('box', 'chrome', torus(.026, .006, [x, 1.0, s * .815], [0, 0, 0], 6, 16));
  }
  const ribs = []; for (let i = 0; i < 17; i++) ribs.push(box(1.73, .014, .045, [-2.095, FLOOR + .006, -.78 + i * .0975]));
  add('box', 'liner', [box(1.75, .025, 1.65, [-2.095, FLOOR - .013, 0]), ...ribs, box(.03, .54, 1.64, [-1.215, 1.10, 0])]);
  add('box', 'black', rbox(.09, .022, 1.70, .01, [-1.212, 1.370, 0]));
  add('box', 'frame', [-1.35, -1.75, -2.2, -2.8].map(x => box(.07, .055, 1.3, [x, FLOOR - .05, 0])));
  add('box', 'paint', shell((u, v) => { const a = u * Math.PI * 2, r = .075 * v; return [-1.343 + Math.cos(a) * r, 1.132 + Math.sin(a) * r, -(halfW(-1.343, 1.132 + Math.sin(a) * r) + .003)]; }, 28, 2, { thick: .004, from: [-1.3, 1.13, 0] }));
  add('box', 'black', torus(.077, .0025, [-1.343, 1.132, -(halfW(-1.343, 1.13) + .0025)], [0, 0, 0], 6, 36));

  def('tailgate', [-2.1, .35, 0], .04, .34); node('tailgate', 'hinge', [-2.985, .845, 0]);
  const tg = (u, v) => { const z = lerp(-.762, .762, u), y = lerp(.838, 1.368, v); let x = -3.008 - .010 * Math.sin(v * Math.PI) - .022 * smooth(.86, .97, v) + .012 * (z / .76) ** 2; const b = smooth(.24, .28, v) * (1 - smooth(.70, .74, v)) * (1 - smooth(.90, .93, Math.abs(z / .76))); return [x + .012 * b, y, z]; };
  add('tailgate', 'paint', shell(tg, [0, .02, .034, .05, .1, .2, .3, .4, .5, .6, .7, .8, .9, .95, .966, .98, 1], [0, .06, .14, .24, .26, .28, .4, .5, .6, .70, .72, .74, .8, .86, .9, .94, .97, 1], { thick: .05, from: [-2, 1, 0] }), 'hinge');
  add('tailgate', 'liner', [rbox(.012, .46, 1.46, .004, [-2.952, 1.10, 0]), ...[-.45, 0, .45].map(z => rbox(.012, .40, .30, .004, [-2.944, 1.10, z]))], 'hinge');
  add('tailgate', 'gloss', place(f150(.008), [-3.010, 1.035, -.367], [0, -Math.PI / 2, 0], [.24, .15, 1]), 'hinge');
  add('tailgate', 'gloss', [rbox(.03, .055, .26, .012, [-3.022, 1.275, 0])], 'hinge');
  add('tailgate', 'lamp', ball(.011, [-3.038, 1.262, 0]), 'hinge');

  def('lightsR', [-1.75, .55, 0], .0, .22);
  for (const s of [-1, 1]) {
    const tl = (o, y0, y1, u0 = 0, u1 = 1) => shell((u, v) => { const p = cornerP(lerp(u0, u1, u) * Math.PI / 2, lerp(y0, y1, v), o); p[2] *= s; return p; }, 14, 4, { thick: .02, from: [-2.6, 1.1, 0] });
    add('lightsR', 'gloss', tl(.004, .955, 1.352, .02, 1));
    add('lightsR', 'red', [tl(.010, 1.290, 1.338, .08, .97), tl(.010, .970, 1.018, .08, .97), tl(.010, .970, 1.338, .80, .97), tl(.010, 1.075, 1.235, .10, .62)]);
    add('lightsR', 'lamp', tl(.013, 1.13, 1.18, .14, .45));
  }

  /* front end */
  def('grille', [.95, .05, 0], .0, .26);
  const Zg = .60;
  add('grille', 'black', front(1, -Zg, Zg, .865, 1.165, 24, 4, -.05));
  const slats = [];
  for (let i = 0; i < 9; i++) slats.push(front(1, -Zg + .015, Zg - .015, .882 + i * .031, .882 + i * .031 + .011, 20, 1, -.012, { thick: .03 }));
  for (let i = 0; i < 31; i++) { const z = -.57 + i * .038; slats.push(box(.018, .285, .007, [planX(Math.abs(z)) - .034, 1.013, z], [0, 0, .05])); }
  add('grille', 'gloss', slats);
  add('grille', 'chrome', [front(1, -Zg - .012, Zg + .012, 1.158, 1.180, 24, 2, .010, { thick: .04 }), front(1, -Zg - .012, Zg + .012, .852, .876, 24, 2, .010, { thick: .04 }), front(1, Zg - .018, Zg + .014, .86, 1.17, 2, 6, .010, { thick: .04 }), front(1, -Zg - .014, -Zg + .018, .86, 1.17, 2, 6, .010, { thick: .04 }),
    front(1, -Zg, Zg, 1.045, 1.077, 24, 2, .012, { thick: .035 }), front(1, -Zg, Zg, .950, .982, 24, 2, .012, { thick: .035 })]);
  add('grille', 'gloss', front(1, -.20, .20, .948, 1.080, 6, 3, .018, { thick: .03 }));
  add('grille', 'letters', place(f150(.006), [2.735, .985, .165], [0, Math.PI / 2, 0], [.108, .062, 1]));

  def('lightsF', [.80, 0, 0], .0, .24);
  const zz = Array.from({ length: 19 }, (_, i) => 1 - (1 - i / 18) ** 1.7);
  for (const s of [-1, 1]) {
    const top = z => 1.172 - .012 * ((z - .6) / .35);
    const sweep = (z0, z1, y0, y1, off, o) => shell((u, v) => { const z = lerp(z0, z1, u), y = lerp(y0, y1 === top ? top(z) : y1, v); return [planX(z) + off - .05 * (y - .9), y, s * (z + off * smooth(.8, .94, z))]; }, zz, 4, { thick: o || .02, from: [1.6, 1, 0] });
    add('lightsF', 'gloss', sweep(.618, .944, .858, top, -.035, .03));
    add('lightsF', 'black', shell((u, v) => { const z = lerp(.60, .940, u); return [lerp(planX(z) - .012, 2.36, v), top(z) - .002, s * z]; }, 12, 2, { thick: .02, from: [2.4, 0, 0] }));
    add('lightsF', 'drl', [sweep(.800, .940, 1.128, 1.152, .001, .016), sweep(.700, .940, .880, .906, .001, .016), sweep(.900, .941, .882, 1.150, .001, .016)]);
    add('lightsF', 'amber', sweep(.872, .888, .93, 1.10, -.010, .012));
    for (const [z, y, w] of [[.690, 1.055, .085], [.785, 1.055, .075], [.690, .965, .085], [.785, .965, .075]]) { const x = planX(z) - .022 - .05 * (y - .9), r = [0, -s * (z > .75 ? .42 : .22), 0]; add('lightsF', 'chrome', rbox(.03, .066, w + .010, .012, [x - .006, y, s * z], r)); add('lightsF', 'lamp', rbox(.03, .050, w - .008, .012, [x + .002, y, s * z], r)); }
    add('lightsF', 'lens', sweep(.612, .945, .866, top, .004, .003));
  }

  def('bumperF', [1.15, -.12, 0], .0, .28);
  const bz = Array.from({ length: 41 }, (_, i) => { const t = i / 20 - 1; return (Math.sign(t) * (1 - (1 - Math.abs(t)) ** 1.5) + 1) / 2; });
  const bump = (y0, y1, off, zm = .985, bulge = .03, o = .02) => shell((u, v) => { const z = (u * 2 - 1) * zm, y = lerp(y0, y1, v); return [planB(Math.abs(z)) + off - bulge * (2 * v - 1) ** 2, y, z]; }, bz, 8, { thick: o, from: [1.5, .7, 0] });
  add('bumperF', 'chrome', bump(.635, .848, 0));
  add('bumperF', 'black', [bump(.838, .862, -.03), bump(.505, .640, -.012, .975, .02), bump(.375, .508, -.06, .93, .03),
    ...[.735].map(y => shell((u, v) => { const z = lerp(-.30, .30, u); return [planB(Math.abs(z)) + .002, lerp(y - .055, y + .055, v), z]; }, 10, 2, { thick: .01, from: [1.5, .7, 0] })),
    ...[-1, 1].map(s => rbox(.03, .080, .18, .02, [planB(.74) - .006, .572, s * .74], [0, -s * .32, 0]))]);
  add('bumperF', 'lamp', [-1, 1].map(s => rbox(.02, .030, .10, .008, [planB(.74) + .010, .572, s * .74], [0, -s * .32, 0])));
  add('bumperF', 'steel', [-1, 1].flatMap(s => [tube([[2.70, .585, s * .40], [2.80, .575, s * .40], [2.835, .555, s * .40], [2.80, .528, s * .40], [2.72, .53, s * .40]], .013, 24)]));
  add('bumperF', 'frame', [box(.06, .13, 1.3, [2.60, .66, 0]), box(.12, .09, .09, [2.56, .62, .40]), box(.12, .09, .09, [2.56, .62, -.40])]);

  def('bumperR', [-1.15, -.12, 0], .02, .28);
  add('bumperR', 'chrome', [-1, 1].map(s => shell((u, v) => { const z = lerp(.30, .985, u), k = Math.max(0, (z - .80) / .185), y = lerp(.565, .80, v); return [-3.078 + .17 * k ** 2.4 + .02 * (2 * v - 1) ** 2, y, s * z]; }, [0, .2, .4, .6, .7, .78, .85, .91, .96, 1], 6, { thick: .02, from: [-2.4, .7, 0] })));
  add('bumperR', 'black', [rbox(.03, .20, .62, .01, [-3.052, .675, 0]), ...[-1, 1].map(s => rbox(.14, .02, .62, .008, [-3.01, .806, s * .60])), rbox(.13, .02, .56, .008, [-3.0, .775, 0]), rbox(.10, .10, 1.5, .02, [-2.98, .55, 0])]);
  add('bumperR', 'letters', rbox(.006, .115, .33, .003, [-3.070, .685, 0]));
  add('bumperR', 'black', place(f150(.004), [-3.0735, .660, -.125], [0, -Math.PI / 2, 0], [.082, .05, 1]));

  def('mirrors', [.15, .15, 0], .0, .22);
  for (const s of [-1, 1]) {
    const w = s > 0 ? 'R' : 'L'; node('mirrors', w, [0, 0, 0]);
    add('mirrors', 'gloss', rbox(.115, .20, .215, .045, [.80, 1.405, s * 1.105], [0, s * -.10, 0], 5), w);
    add('mirrors', 'black', [rbox(.09, .035, .20, .015, [.82, 1.315, s * 1.03]), rbox(.12, .05, .05, .015, [.86, 1.295, s * .965])], w);
    add('mirrors', 'disc', rbox(.006, .165, .175, .002, [.744, 1.405, s * 1.105], [0, s * -.10, 0]), w);
    add('mirrors', 'amber', rbox(.03, .012, .12, .005, [.852, 1.42, s * 1.13], [0, s * -.25, 0]), w);
  }
  def('steps', [0, -.30, 0], .04, .26);
  both('steps', 'black', [rbox(2.10, .045, .15, .02, [-.02, .425, .985]), box(1.9, .006, .10, [-.02, .449, .99])]);
  both('steps', 'frame', [.8, 0, -.85].map(x => beam([[x, .50, .52], [x, .46, .75], [x, .42, .95]], .05, .025, 8)));
  def('liners', [0, -.05, 0], .16, .40);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L'; node('liners', w, [0, 0, 0]);
    for (const [xc, z0] of [[FX, .60], [RX, .66]]) add('liners', 'liner', shell((u, v) => { const a = lerp(.06, .94, u) * Math.PI, r = .518; return [xc + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .8 * r, .40 + Math.sin(a) ** .8 * (xc > 0 ? r : .47), s * lerp(z0, .945, v)]; }, 26, 3, { thick: .008, from: [xc, .4, s * .8] }), w); }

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
  add('exhaust', 'alu', [place(cyl(.10, .10, .66, 'x', [0, 0, 0], 32), [-.68, .515, .30], [0, 0, 0], [1, .8, 1.35]), tube([[-1.0, .52, .30], [-1.32, .62, .34], [-1.60, .78, .38], [-1.95, .80, .39], [-2.25, .66, .50], [-2.45, .55, .78], [-2.50, .53, .95]], .032, 60)]);
  add('exhaust', 'chrome', tube([[-2.47, .54, .84], [-2.52, .525, 1.0]], .040, 8));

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
      const [r, nuts] = wheelRim(rim), dark = rim !== 'stock';
      for (const [g, m] of [[wheelTyre(tyreKey), 'rubber'], [r, dark ? 'rimDark' : 'rim'], [nuts, 'chrome']]) {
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
  truck.setWheels('stock', 'stock'); truck.pose();
  return truck;
}
