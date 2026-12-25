// Body surfaces. Ford F-150, 14th generation, SuperCrew 5.5-ft box, 4x4. Own procedural model, metres.
// Axes: x forward, y up, z to the right (passenger side). Origin: ground, middle of the wheelbase.
// Fixed points come from Ford's Body Builders Layout Book and 2021 technical specifications:
// wheelbase 3694, front overhang 955, rear overhang 1235, front axle to back of cab 3002, box gap 16,
// body width 2030, bumper width 1970, height 1961, windshield 56.5 deg, box floor 1130 below the roof,
// box 1705 x 1285/1656 x 543, rear frame width 972, rail width 72, frame end 1031 behind the axle, track 1725/1735.
import * as THREE from 'three';
import { shell, merge, clamp, lerp, smooth } from './geo.js';

export const FX = 1.847, RX = -1.847, TF = 0.8625, TR = 0.8675, HUB = 0.395, R0 = 0.408;
export const CAB = -1.155, BOX0 = -1.171, BOX1 = -2.995, FLOOR = 0.831, RAIL = 1.360;

/* ---------- body surfaces ----------
   Side, front and plan outlines were measured off published elevation drawings of this truck
   (scaled by the 3694 mm wheelbase) and checked against photographs. */
export const ARW = 0.475, ARB = 0.47, ARH = 0.525, ARN = 2.35;            // wheel opening: half width, base, height
export const arch = (x, xc) => { const d = Math.abs(x - xc) / ARW; return d >= 1 ? -9 : ARB + ARH * (1 - d ** ARN) ** (1 / ARN); };
// monotone cubic through measured points
export const pchip = P => {
  const X = P.map(p => p[0]), Y = P.map(p => p[1]), n = X.length, h = [], d = [], m = [];
  for (let i = 0; i < n - 1; i++) { h[i] = X[i + 1] - X[i]; d[i] = (Y[i + 1] - Y[i]) / h[i]; }
  for (let i = 0; i < n; i++) m[i] = !i ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 3 * (h[i - 1] + h[i]) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  return x => { if (x <= X[0]) return Y[0] + m[0] * (x - X[0]); if (x >= X[n - 1]) return Y[n - 1] + m[n - 1] * (x - X[n - 1]); let i = 0; while (x > X[i + 1]) i++; const t = (x - X[i]) / h[i], u = 1 - t; return Y[i] * (1 + 2 * t) * u * u + h[i] * m[i] * t * u * u + Y[i + 1] * t * t * (3 - 2 * t) - h[i] * m[i + 1] * t * t * u; };
};
const table = (f, a, b, n = 3000) => { const T = Float64Array.from({ length: n + 2 }, (_, i) => f(a + (b - a) * i / n)); return x => { const q = clamp((x - a) / (b - a)) * n, i = Math.min(n - 1, Math.floor(q)); return T[i] + (T[i + 1] - T[i]) * (q - i); }; };
// Nose outline seen from above, |z| -> x at lamp mid-height: points read off the top view and the headlamp drawing.
const P0 = table(pchip([[0, 2.742], [.15, 2.739], [.30, 2.726], [.45, 2.702], [.55, 2.678], [.60, 2.651], [.64, 2.606], [.676, 2.560], [.70, 2.544], [.73, 2.524], [.76, 2.504], [.79, 2.482], [.82, 2.456], [.85, 2.425], [.875, 2.392], [.895, 2.355], [.910, 2.320], [.922, 2.278], [.932, 2.225], [.943, 2.160], [.955, 2.075], [.967, 1.985], [.982, 1.860], [1.00, 1.720], [1.06, 1.450]]), 0, 1.06);
// The corner is squarer low down and tucks in towards the hood; the face leans back and swells into the chin.
const wide = pchip([[.72, .046], [.80, .040], [.86, .030], [.96, .008], [1.02, 0], [1.10, -.006], [1.15, -.013], [1.18, -.019], [1.25, -.036]]);
const lean = y => -.070 * (y - 1.0) - .30 * Math.max(0, y - 1.10) ** 2 + .020 * Math.exp(-(((y - .785) / .038) ** 2));
export const planX = (z, y = 1.02) => P0(z - wide(y) * smooth(.60, .90, z)) + lean(y) * (1 - smooth(.90, .96, z));
export const planB = table(pchip([[0, 2.800], [.25, 2.790], [.40, 2.770], [.50, 2.745], [.60, 2.702], [.70, 2.650], [.80, 2.587], [.85, 2.551], [.90, 2.503], [.94, 2.448], [.965, 2.390], [.984, 2.310], [1.0, 2.2]]), 0, 1.0);
export const planZ = (x, y = 1.02) => { let a = 0, b = 1.06; for (let i = 0; i < 20; i++) { const m = (a + b) / 2; planX(m, y) > x ? a = m : b = m; } return a; };
export const shoulder = x => 1.204 - 0.013 * x;                          // the long crease above the door handles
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
  if (x > 1.46) { const p = planZ(x, y), k = 0.03, h = clamp(0.5 + 0.5 * (p - w) / k); w = lerp(p, w, h) - k * h * (1 - h); }
  if (x < -2.6) w -= 0.035 * ((x + 2.6) / 0.4) ** 2;
  return w;
}
export const sideN = (s, x, y) => { const h = .003; return [-(halfW(x + h, y) - halfW(x - h, y)) / (2 * h), -(halfW(x, y + h) - halfW(x, y - h)) / (2 * h), s]; };
// point on the nose at |z|, height y, `off` along the outward normal; the fenders share this very surface
export const fpN = (s, z, y, plan = planX) => { const d = .004, z0 = Math.max(0, z - d), nz = -(plan(z + d, y) - plan(z0, y)) / (z + d - z0), ny = -(plan(z, y + d) - plan(z, y - d)) / (2 * d), l = Math.hypot(1, ny, nz); return [1 / l, ny / l, s * nz / l]; };
export const fp = (s, z, y, off = 0, plan = planX) => { const n = fpN(s, z, y, plan); return [plan(z, y) + n[0] * off, y + n[1] * off, s * z + n[2] * off]; };
export const skin = (s, x, y) => [x, y, s * halfW(x, y)];
export const skinN = (s, x, y) => sideN(s, x, y);
// arc length along the nose, so that widths measured on the metal stay true round the corner
const arcS = (() => { const n = 2000, A = [0]; for (let i = 1; i <= n; i++) { const a = (i - 1) / n * .96, b = i / n * .96; A.push(A[i - 1] + Math.hypot(b - a, planX(b) - planX(a))); } return A; })();
export const sOf = z => { const q = clamp(z / .96) * 2000, i = Math.min(1999, Math.floor(q)); return lerp(arcS[i], arcS[i + 1], q - i); };
export const zOf = s => { let a = 0, b = 2000; while (b - a > 1) { const m = (a + b) >> 1; arcS[m] < s ? a = m : b = m; } return (a + (s - arcS[a]) / (arcS[b] - arcS[a])) / 2000 * .96; };
export const roundPoly = (P, r, n = 6) => { const o = [], N = P.length; P.forEach((p, i) => { const a = P[(i + N - 1) % N], b = P[(i + 1) % N], R = Array.isArray(r) ? r[i] : r, u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), c = (u[0] * v[0] + u[1] * v[1]) / lu / lv, h = Math.acos(clamp(c, -1, 1)) / 2, t = Math.min(R / Math.tan(h), lu * .48, lv * .48);
  const A = [p[0] + u[0] / lu * t, p[1] + u[1] / lu * t], B = [p[0] + v[0] / lv * t, p[1] + v[1] / lv * t]; for (let k = 0; k <= n; k++) { const q = k / n, w0 = (1 - q) ** 2, w1 = 2 * q * (1 - q) * Math.cos(Math.PI / 2 - h) ** 0, w2 = q * q, W = Math.sin(h), den = w0 + w1 * W + w2; o.push([(w0 * A[0] + w1 * W * p[0] + w2 * B[0]) / den, (w0 * A[1] + w1 * W * p[1] + w2 * B[1]) / den]); } }); return o; };
// Headlamp outline from its own drawing, in (arc length, y). The outer edge is given by its side view.
const LX = 2.560, sx = (d, y) => sOf(halfW(LX - d, y));
export const lampMain = [[sOf(.677), .829], [sOf(.78), .832], [sx(.105, .838), .838], [sx(.140, .853), .853], [sx(.166, .885), .885], [sx(.205, .940), .940], [sx(.247, 1.000), 1.000], [sx(.275, 1.045), 1.045], [sx(.292, 1.090), 1.090], [sx(.297, 1.125), 1.125], [sx(.292, 1.152), 1.152], [sx(.278, 1.170), 1.170], [sx(.255, 1.178), 1.178], [sOf(.80), 1.179], [sOf(.677), 1.179]];
export const inset = (L, d) => { const n = L.length, ar = L.reduce((a, p, i) => { const q = L[(i + 1) % n]; return a + p[0] * q[1] - q[0] * p[1]; }, 0), sg = Math.sign(ar); return L.map((p, i) => { const a = L[(i + n - 1) % n], b = L[(i + 1) % n], e = (u, v) => { const l = Math.hypot(v[0] - u[0], v[1] - u[1]) || 1; return [-(v[1] - u[1]) / l * sg, (v[0] - u[0]) / l * sg]; }, m = e(a, p), k = e(p, b), c = 1 + m[0] * k[0] + m[1] * k[1]; return [p[0] + (m[0] + k[0]) / c * d, p[1] + (m[1] + k[1]) / c * d]; }); };
export const densify = (A, step = .02) => { const o = []; A.forEach((p, i) => { const q = A[(i + 1) % A.length], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); for (let k = 0; k < n; k++) o.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); }); return o; };
export const lampLoop = d => inset(lampMain, d);                    // (arc length, y)
export const ls = (s, a, y, off = 0) => fp(s, zOf(a), y, off);       // the same surface addressed by arc length
// cut a convex (|z|, y) outline out of a mesh, splitting the triangles it crosses
export function cutLoop(g, loop) {
  const P = g.attributes.position.array, Nn = g.attributes.normal.array, I = g.index.array, pos = [], nor = [], out = [], N = loop.length;
  let ar = 0; loop.forEach((p, i) => { const q = loop[(i + 1) % N]; ar += p[0] * q[1] - q[0] * p[1]; }); const sg = Math.sign(ar);
  const zs = loop.map(p => p[0]), ys = loop.map(p => p[1]), bb = [Math.min(...zs), Math.max(...zs), Math.min(...ys), Math.max(...ys)];
  const side = (p, i) => { const a = loop[i], b = loop[(i + 1) % N]; return sg * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (Math.abs(p[2]) - a[0])); };
  const mix = (p, q, t) => p.map((v, i) => lerp(v, q[i], t)), emit = f => { const b = pos.length / 3; for (const v of f) { pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); } for (let i = 1; i < f.length - 1; i++) out.push(b, b + i, b + i + 1); };
  const vert = i => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2], Nn[i * 3], Nn[i * 3 + 1], Nn[i * 3 + 2]], keep = [];
  for (let t = 0; t < I.length; t += 3) {
    const T = [vert(I[t]), vert(I[t + 1]), vert(I[t + 2])], Z = T.map(v => Math.abs(v[2])), Y = T.map(v => v[1]);
    if (Math.min(...T.map(v => v[0])) < 2.1 || Math.max(...Z) < bb[0] || Math.min(...Z) > bb[1] || Math.max(...Y) < bb[2] || Math.min(...Y) > bb[3]) { keep.push(I[t], I[t + 1], I[t + 2]); continue; }
    let f = T; for (let i = 0; i < N && f.length > 2; i++) { const d = f.map(v => side(v, i)), inn = [], ou = []; for (let k = 0; k < f.length; k++) { const j = (k + 1) % f.length; (d[k] >= 0 ? inn : ou).push(f[k]); if ((d[k] >= 0) !== (d[j] >= 0)) { const m = mix(f[k], f[j], d[k] / (d[k] - d[j])); inn.push(m); ou.push(m); } } if (ou.length > 2) emit(ou); f = inn; }
  }
  const a = new THREE.BufferGeometry(); a.setAttribute('position', new THREE.BufferAttribute(P, 3)); a.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); a.setIndex(keep);
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); b.setIndex(out);
  return merge([a, b]);
}
export const archStops = (x0, x1, xc, step = 0.04) => {
  const lo = Math.min(x0, x1), hi = Math.max(x0, x1), s = [lo, hi];
  for (let x = lo; x < hi; x += step) s.push(x);
  for (let k = 0; k <= 10; k++) { const d = ARW * (1 - 0.4 * (k / 10) ** 2.6); s.push(xc + d, xc - d); }
  const a = s.filter(x => x >= lo && x <= hi).sort((p, q) => q - p), o = [a[0]];
  for (const x of a) if (o[o.length - 1] - x > 0.0012) o.push(x);
  o[o.length - 1] = lo;
  return o;
};
export const belt = x => 1.335 - 0.083 * smooth(0.36, 0.62, x);          // the step in the front window line
export const topO = x => Math.min(1.864, 1.867 - Math.max(0, x - 0.500) * 0.70) - 0.020 * Math.exp(-(((x - 0.50) / 0.07) ** 2));
export const topG = x => Math.min(1.808, 1.810 - Math.max(0, x - 0.440) * 0.575) - 0.014 * Math.exp(-(((x - 0.44) / 0.06) ** 2));
export const pillarX = y => 0.505 + (1.867 - y) / 0.70;
export const backX = y => CAB + 0.010 + 0.075 * smooth(1.30, 1.95, y);

export const crispY = (bot, top, v, x) => { // spend rows near the lower crease and the shoulder
  const ys = shoulder(x), K = [0, .10, .16, .20, .26, .5, .72, .80, .86, .90, 1], Y = [bot, lerp(bot, .74, .8), .742, .755, .80, .95, ys - .10, ys - .045, ys - .008, ys + .006, top];
  for (let i = 1; i < Y.length; i++) Y[i] = Math.max(Y[i], bot + i * 1e-4); for (let i = Y.length - 2; i >= 0; i--) Y[i] = Math.min(Y[i], top - (Y.length - 1 - i) * 1e-4);
  let i = 1; while (i < K.length - 1 && v > K[i]) i++; return lerp(Y[i - 1], Y[i], (v - K[i - 1]) / (K[i] - K[i - 1]));
};
export const VR = [0, .05, .10, .16, .20, .26, .34, .42, .5, .58, .65, .72, .76, .80, .83, .86, .90, .93, .965, 1];
export const side = (s, x0, x1, bot, top, nx, ny, o = {}) => {
  const xs = Array.isArray(nx) ? nx : Array.from({ length: nx + 1 }, (_, i) => lerp(x0, x1, i / nx));
  const a = xs[0], b = xs[xs.length - 1], off = o.off || 0, Yv = (x, v) => o.crisp ? crispY(bot(x), top(x), v, x) : lerp(bot(x), top(x), v);
  return shell((u, v) => { const x = a + (b - a) * u, y = Yv(x, v); return [x, y, s * (halfW(x, y) + off)]; },
    xs.map(x => (x - a) / (b - a)), o.crisp ? VR : ny, { thick: o.thick ?? 0.018, from: [0, 1, 0], nrm: (u, v) => { const x = a + (b - a) * u; return sideN(s, x, Yv(x, v)); } });
};

export const cowlX = z => 1.60 - 0.18 * (z / 0.85) ** 2;
// Hood: shut line, centre line and crease, measured on the side and top views.
const shutZ = pchip([[1.36, .872], [1.60, .868], [2.00, .862], [2.20, .853], [2.31, .842], [2.40, .818], [2.45, .796], [2.476, .780]]);
const shutT = pchip([[1.36, 1.306], [1.60, 1.301], [1.80, 1.295], [2.00, 1.287], [2.20, 1.275], [2.35, 1.264], [2.476, 1.254]]); // before the front edge rolls down
const hoodC = pchip([[1.35, 1.420], [1.55, 1.412], [1.80, 1.400], [2.05, 1.376], [2.30, 1.349], [2.50, 1.323], [2.60, 1.307], [2.74, 1.282]]);
const crease = pchip([[1.40, .755], [1.60, .730], [2.10, .655], [2.50, .575], [2.74, .500]]);
export const LIP = .780, lipY = z => lerp(1.226, 1.184, smooth(.40, .64, Math.abs(z)));
export const XS = planX(LIP, 1.184), XC = 1.420;                     // the shut line runs from the cowl to the lamp
export function hoodP(u, v) {
  const a = Math.abs(v), zf = a * LIP, yl = lipY(zf), xf = planX(zf, yl), x = lerp(1.60 - .18 * a * a, xf, u), xe = lerp(XC, XS, u), ze = shutZ(xe), z = a * ze;
  const zc = Math.min(crease(x), ze - .06), e = shutT(xe);
  let y = hoodC(x) - .016 * Math.min(1, z / zc) ** 2 - .009 * smooth(.25, .325, z) * smooth(1.55, 1.75, x) * (1 - smooth(2.28, 2.42, x));
  if (z > zc) { const t = (z - zc) / (ze - zc), r = lerp(.16, .45, smooth(2.15, 2.5, x)), q = (Math.hypot(t, r) - r) / (Math.hypot(1, r) - r); y = lerp(y, e, 1 - (1 - q) ** lerp(1.75, 1.35, smooth(2.15, 2.5, x))); }
  const ch = smooth(.60, .80, a), k = clamp(1 - (xf - x) / lerp(.125, .24, ch)); y -= (y - yl) * lerp(1 - Math.sqrt(1 - k ** 2.3), k ** 1.7, ch); // rolled edge over the grille, plain bevel over the lamps
  return [x, y, Math.sign(v || 1) * z];
}
export const hoodEdge = x => hoodP(clamp((x - XC) / (XS - XC)), 1);
export const roofZ = x => 0.728 - 0.063 * smooth(0.40, 0.80, x);
export const roofP = (u, v) => {
  const a = Math.abs(v), x = lerp(0.80 - 0.055 * v * v, -1.085, u);
  const yc = x > 0 ? 1.961 - 0.012 * (x / .32) ** 2 * (x < .32 ? 1 : 0) - (x >= .32 ? .012 + .165 * (x - .32) + .06 * (x - .32) ** 2 : 0) + (x >= .32 ? .0 : 0) : 1.961 - 0.016 * (x / 0.9) ** 2 - 0.05 * smooth(-.94, -1.12, x);
  const ye = 1.868 - 0.010 * smooth(.5, .8, x);
  return [x, ye + (yc - ye) * (1 - a ** 5) ** 0.5, v * roofZ(x)];
};
export const glassP = (v, h, off = 0) => {
  const bx = 1.460 - 0.19 * v * v, by = 1.420 - 0.030 * v * v, bz = 0.800, tx = 0.795 - 0.055 * v * v, ty = 1.880 - 0.022 * v * v, tz = 0.655;
  const bow = Math.sin(h * Math.PI) * 0.018;
  return [lerp(bx, tx, h) + bow * 0.55 + off * 0.55, lerp(by, ty, h) + bow + off, v * lerp(bz, tz, h)];
};

export const cornerP = (a, y, o = 0) => { const w = halfW(-2.859, y), c = Math.cos(a), q = Math.sin(a); return [-3.004 + .145 * (1 - Math.max(c, 0) ** .62) - o * c, y, .795 + (w - .795) * q ** .62 + o * q]; };
// painted flare: rises from the opening, flat face, hard outer edge
export const flare = (xc, s, x0, x1) => { const P = [], n = 72; for (let i = 0; i <= n; i++) { const a = Math.PI * i / n, c = Math.cos(a), q = Math.sin(a), e = 2 / ARN; const x = xc + ARW * Math.sign(c) * Math.abs(c) ** e, y = ARB + ARH * Math.abs(q) ** e; if (x > x0 && x < x1 && !(xc > 0 && x > xc && y < .748)) P.push([x, y]); }
  const N = P.length - 1, prof = [[-.004, -.030], [-.004, .001], [-.001, .009], [.007, .0135], [.020, .0150], [.045, .0155], [.072, .0150], [.090, .0135], [.102, .0100], [.112, .0055], [.122, .0015], [.132, -.004]];
  return shell((u, v) => { const f = u * N, k = Math.min(N - 1, Math.floor(f)), t = f - k, x = lerp(P[k][0], P[k + 1][0], t), y = lerp(P[k][1], P[k + 1][1], t), i = Math.round(v * (prof.length - 1)); const p0 = P[Math.max(0, k)], p1 = P[k + 1], tx = p1[0] - p0[0], ty = p1[1] - p0[1], l = Math.hypot(tx, ty) || 1; let nx = -ty / l, ny = tx / l; if (nx * (x - xc) + ny * (y - .5) < 0) { nx = -nx; ny = -ny; } const low = smooth(.46, .62, y), r = prof[i][0] * lerp(.55, 1, low), X = clamp(x + nx * r, x0 + .001, x1 - .001), Y = Math.max(.462, y + ny * r); return [X, Y, s * (halfW(X, Y) + prof[i][1] * lerp(.6, 1, low) * (xc > 0 && X > xc ? lerp(.25, 1, smooth(.745, .92, y)) : 1) * clamp((1.006 - halfW(X, .95)) / .0165, 1, 2.3))]; }, N, prof.length - 1, { thick: .006, from: [xc, .4, 0] }); };
