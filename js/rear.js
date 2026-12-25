// Cargo box, tailgate, tail lamps, rear bumper
import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, torus, lathe, tube, rod, coil, beam, extrude, f150, merge, mirrorZ, place, clamp, lerp, smooth } from './geo.js';
import { halfW, RX, BOX0, BOX1, FLOOR, ARN, arch, crispY, VR, archStops, side, flare, roundPoly, inset, densify, pchip } from './surf.js';

export function buildRear(c) {
  const { def, node, add, both, parts, chassis } = c;
  const lin = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)), H = Math.PI / 2;
  const TG = .808, ZI = .815, XB = -3.000, XC = -2.862;               // tailgate half width, lamp inner edge, rear plane, start of the corner
  // rear corner in plan, t: 0 at the tailgate, 1 where the side begins
  const corner = (t, y) => { const w = halfW(XC, y), a = (1 - t) * H, k = Math.max(0, Math.cos(a)), q = Math.max(0, Math.sin(a)); return [XC + (XB - XC) * q ** .66, y, ZI + (w - ZI) * k ** .66]; };
  // arc length round the corner at lamp height, then along the side
  const AR = (() => { const o = [0]; let p = corner(0, 1.03); for (let i = 1; i <= 400; i++) { const q = corner(i / 400, 1.03); o.push(o[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2])); p = q; } return o; })(), A1 = AR[400];
  const at = (a, y) => { if (a >= A1) { const x = XC + (a - A1); return [x, y, halfW(x, y)]; } let i = 0, j = 400; while (j - i > 1) { const m = (i + j) >> 1; AR[m] < a ? i = m : j = m; } return corner((i + (a - AR[i]) / (AR[j] - AR[i])) / 400, y); };
  const sk = (s, a, y, off = 0) => { const d = .003, p = at(a, y), q = at(Math.max(0, a - d), y), r = at(a + d, y), tx = r[0] - q[0], tz = r[2] - q[2], l = Math.hypot(tx, tz) || 1; return [p[0] - tz / l * off, y, s * (p[2] + tx / l * off)]; };

  /* cargo box */
  def('box', [-1.35, 1.05, 0], .18, .56);
  for (const s of [-1, 1]) {
    const xs = archStops(-2.844, BOX0, RX, .035), bot = x => Math.max(x < -2.33 ? lerp(.455, .505, smooth(-2.33, -2.80, x)) : .462, arch(x, RX));
    add('box', 'paint', [side(s, 0, 0, bot, () => 1.350, xs, 0, { thick: .012, crisp: true }), side(s, 0, 0, () => .712, () => 1.350, [-2.844, -2.853, XC], 0, { thick: .012, crisp: true })]);
    add('box', 'paint', shell((u, v) => { const p = corner(1 - u, crispY(.712, 1.350, v, XC)); p[2] *= s; return p; }, [0, .02, .05, .1, .16, .22, .3, .38, .46, .54, .62, .7, .78, .84, .9, .95, .98, 1], VR, { thick: .02, from: [-2.4, 1, 0] }));
    add('box', 'paint', flare(RX, s, RX - .62, RX + .62));
    // rail cap, flush with the body and carried round the corner
    { const N = 24, M = 14, edge = i => i <= N ? [lerp(BOX0, XC, i / N), 0] : [0, 1 - (i - N) / M], prof = [[-.004, 0], [.0008, .001], [.0012, .006], [-.001, .012], [-.007, .016], [-.018, .0175], [-.09, .0175], [-.105, .014], [-.107, 0]];
      add('box', 'black', shell((u, v) => { const i = Math.round(u * (N + M)), [x, t] = edge(i), [o, h] = prof[Math.round(v * (prof.length - 1))]; if (i <= N) return [x, 1.349 + h, s * (halfW(x, 1.349) + o)]; const p = corner(t, 1.349), q = corner(Math.min(1, t + .02), 1.349), w = corner(Math.max(0, t - .02), 1.349), tx = q[0] - w[0], tz = q[2] - w[2], l = Math.hypot(tx, tz) || 1, k = o < -.02 ? Math.max(o, -.03 - .07 * t) : o; return [p[0] - tz / l * k, 1.349 + h, s * (p[2] + tx / l * k)]; }, N + M, prof.length - 1, { thick: .003, from: [-2, 1.2, s * .85] })); }
    add('box', 'liner', shell((u, v) => [lerp(-1.225, -2.965, u), lerp(FLOOR, 1.352, v), s * (.828 + .006 * Math.sin(v * 9))], 2, 12, { thick: .012, from: [-2, 1, s * 2] }));
    add('box', 'liner', shell((u, v) => { const a = Math.PI * u, r = .47; return [RX + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .6 * r, FLOOR + .234 * Math.sin(a) ** .5, s * lerp(.64, .83, v)]; }, 20, 2, { thick: .01, from: [RX, .6, s * .75] }));
    add('box', 'liner', shell((u, v) => { const a = Math.PI * u, r = .47; return [RX + Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** .6 * r, FLOOR + .234 * Math.sin(a) ** .5 * v, s * .642]; }, 20, 2, { thick: .01, from: [RX, 1, s * 2] }));
    for (const x of [-1.35, -2.85]) add('box', 'chrome', torus(.026, .006, [x, 1.0, s * .815], [0, 0, 0], 6, 16));
  }
  const ribs = []; for (let i = 0; i < 17; i++) ribs.push(box(1.73, .014, .045, [-2.095, FLOOR + .006, -.78 + i * .0975]));
  add('box', 'liner', [box(1.75, .025, 1.65, [-2.095, FLOOR - .013, 0]), ...ribs, box(.03, .53, 1.64, [-1.215, 1.095, 0])]);
  add('box', 'black', [rbox(.09, .024, 1.70, .01, [-1.212, 1.360, 0]), box(.010, .82, 1.90, [-1.164, .92, 0])]);
  add('box', 'frame', [-1.35, -1.75, -2.2, -2.8].map(x => box(.07, .055, 1.3, [x, FLOOR - .05, 0])));
  { const fx = -1.315, fy = 1.130, sq = (a, r) => { const c = Math.cos(a), q = Math.sin(a), e = .55; return [Math.sign(c) * Math.abs(c) ** e * r, Math.sign(q) * Math.abs(q) ** e * r]; };
    add('box', 'black', shell((u, v) => { const [a, b] = sq(u * Math.PI * 2, lerp(.082, .0852, v)); return [fx + a, fy + b, -(halfW(fx + a, fy + b) + .0012)]; }, 48, 1, { thick: .003, from: [fx, fy, 0] })); }

  /* tailgate: overhanging top edge, hollow for the handle, crease, flat face, turned-under foot */
  def('tailgate', [-2.1, .35, 0], .04, .34); node('tailgate', 'hinge', [-2.985, .845, 0]);
  { const mid = z => 1 - smooth(.47, .64, Math.abs(z)), up = z => lerp(1.208, 1.244, mid(z)), low = z => lerp(.846, .802, mid(z));
    const P = [['f', .772, .030], ['f', .780, .020], ['l', -.012, .013], ['l', 0, .004], ['l', .012, 0], ['m', .1, -.001], ['m', .3, -.004], ['m', .5, -.005], ['m', .7, -.004], ['m', .9, -.001], ['m', .97, 0], ['u', -.030, .001], ['u', -.022, -.002], ['u', -.012, -.003], ['u', -.003, .001], ['u', .005, .010], ['u', .014, .017], ['f', 1.272, .012], ['f', 1.290, -.012], ['f', 1.303, -.034], ['f', 1.312, -.046], ['f', 1.324, -.051], ['f', 1.338, -.050], ['f', 1.348, -.044], ['f', 1.353, -.030], ['f', 1.355, .0]];
    const zs = [0, .1, .2, .3, .4, .45, .49, .52, .55, .58, .61, .64, .68, .73, .77, .79, .80, .805, TG], ZS = [...zs.slice(1).reverse().map(z => -z), ...zs].map(z => (z / TG + 1) / 2);
    const row = (i, z) => { const [k, a, x] = P[i], y = k === 'f' ? a : k === 'l' ? low(z) + a : k === 'u' ? up(z) + a : lerp(low(z) + .012, up(z) - .030, a), e = clamp((Math.abs(z) - (TG - .012)) / .012); return [XB - .002 + x + .008 * (z / TG) ** 2 + .010 * (1 - Math.sqrt(1 - e * e)), y, z]; };
    add('tailgate', 'paint', shell((u, v) => row(Math.round(v * (P.length - 1)), lerp(-TG, TG, u)), ZS, P.length - 1, { thick: .012, from: [-2, 1, 0] }), 'hinge');
    add('tailgate', 'liner', [rbox(.045, .560, 1.58, .010, [-2.930, 1.066, 0]), ...[-.48, 0, .48].map(z => rbox(.012, .38, .40, .004, [-2.919, 1.09, z]))], 'hinge');
    add('tailgate', 'black', rbox(.112, .017, 1.612, .008, [-2.992, 1.360, 0]), 'hinge');
    for (const z of [-TG, TG - .005]) { const Q = P.map((p, i) => { const q = row(i, .80); return [q[0] + .0005, q[1]]; }); add('tailgate', 'paint', place(extrude([...Q, [-2.950, 1.354], [-2.950, .772]], .005), [0, 0, z]), 'hinge'); }
    // embossed name
    add('tailgate', 'paint', place(f150(.0120), [-3.0040, .905, -.47], [0, -H, 0], [.307, .088, 1]), 'hinge');
    // handle with the camera
    add('tailgate', 'black', shell((u, v) => { const y = lerp(1.262, 1.352, v), w = lerp(.150, .215, smooth(1.262, 1.300, y)), i = clamp((y - 1.262) / .09), x = pchip([[0, .004], [.25, -.022], [.45, -.050], [.7, -.056], [.92, -.054], [1, -.044]])(i), e = Math.abs(u * 2 - 1); return [XB - .004 + x + .012 * smooth(.92, 1, e), y, (u * 2 - 1) * w]; }, [0, .02, .05, .1, .3, .5, .7, .9, .95, .98, 1], 14, { thick: .010, from: [-2, 1, 0] }), 'hinge');
    add('tailgate', 'gloss', rbox(.020, .030, .20, .008, [-3.052, 1.292, 0], [0, 0, .35]), 'hinge');
    add('tailgate', 'glassDark', ball(.010, [-3.056, 1.283, .125]), 'hinge'); }

  /* tail lamps: red frame round the corner, clear, red and clear cells */
  def('lightsR', [-1.75, .55, 0], .0, .22);
  { const xa = x => A1 + (x - XC);
    const L = roundPoly([[.003, .846], [xa(-2.846), .846], [xa(-2.795), .885], [xa(-2.655), 1.100], [xa(-2.650), 1.222], [.003, 1.222]], [.006, .050, .060, .070, .028, .006], 7);
    const span = Q => y => { let lo = 9, hi = -9; Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length]; if ((p[1] <= y) === (q[1] <= y)) return; const z = lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])); lo = Math.min(lo, z); hi = Math.max(hi, z); }); return [lo, hi]; };
    const rows = [0, .004, .012, .025, .045, .07, .10, .15, .22, .3, .4, .5, .6, .7, .78, .85, .90, .93, .955, .975, .988, .996, 1];
    for (const s of [-1, 1]) {
      const fill = (Q, off, th, nu = 30) => { const ys = Q.map(p => p[1]), y0 = Math.min(...ys), y1 = Math.max(...ys), f = span(Q); return shell((u, v) => { const y = lerp(y0 + 2e-4, y1 - 2e-4, v), [a, b] = f(y); return sk(s, lerp(a, b, u), y, typeof off === 'function' ? off(u, v) : off); }, nu, rows, { thick: th, from: [-2.6, 1.05, 0] }); };
      const ring = (A0, B0, prof, mat) => { const A = [], B = []; A0.forEach((p, i) => { const j = (i + 1) % A0.length, q = A0[j], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / .012)); for (let k = 0; k < n; k++) { A.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); B.push([lerp(B0[i][0], B0[j][0], k / n), lerp(B0[i][1], B0[j][1], k / n)]); } }); const n = A.length, m = prof.length - 1;
        add('lightsR', mat, shell((u, v) => { const i = Math.round(u * n) % n, j = Math.round(v * m); return sk(s, Math.max(.001, lerp(A[i][0], B[i][0], prof[j][0])), lerp(A[i][1], B[i][1], prof[j][0]), prof[j][1]); }, n, m, { from: [-2.6, 1.05, 0], open: true })); };
      const I = roundPoly([[.022, .884], [xa(-2.862), .884], [xa(-2.826), .910], [xa(-2.716), 1.090], [xa(-2.710), 1.184], [.022, 1.184]], [.010, .030, .040, .040, .018, .010], 7);
      ring(inset(L, -.0025), L, [[0, -.004], [.2, .003], [1, .004]], 'black');
      ring(L, I, [[0, .001], [.04, .006], [.12, .010], [.3, .0125], [.7, .0125], [.9, .010], [1, .002]], 'red');
      const f = span(I), cell = (y0, y1, mat, off = .004) => { const w = y1 - y0; add('lightsR', mat, shell((u, v) => { const y = lerp(y0, y1, v), [a, b] = f(clamp(y, .886, 1.182)); return sk(s, lerp(a, b, u), y, off + .004 * Math.sqrt(Math.max(0, 1 - (v * 2 - 1) ** 4)) + .0008 * Math.sin(u * 70)); }, 60, 8, { thick: .004, from: [-2.6, 1.05, 0] })); };
      cell(1.106, 1.183, 'clear'); cell(.982, 1.098, 'red', .005); cell(.885, .974, 'clear');
      add('lightsR', 'gloss', fill(I, -.001, .003, 24));
      for (const y of [1.143, .930]) add('lightsR', 'chrome', ball(.016, sk(s, .085, y, .004), [.5, 1, 1]));
    } }

  /* rear bumper, black: corners wrap the body, plate in the middle, ribbed step on top */
  def('bumperR', [-1.15, -.12, 0], .02, .28);
  { const plan = pchip([[0, -3.078], [.45, -3.074], [.72, -3.062], [.82, -3.046], [.88, -3.024], [.925, -2.990], [.955, -2.950], [.975, -2.905], [.988, -2.862]]), ZM = .988;
    const bz = [0, .1, .17, .19, .205, .215, .225, .235, .245, .255, .265, .275, .285, .295, .305, .32, .335, .345, .355, .4, .5, .6, .7, .76, .78, .79, .80, .82, .84, .86, .88, .895, .91, .925, .938, .95, .96, .968, .975, .981, .985, ZM], us = [...bz.slice(1).reverse().map(z => -z), ...bz].map(z => (z / ZM + 1) / 2);
    const Y = [.498, .504, .514, .526, .540, .552, .558, .564, .572, .60, .63, .648, .656, .662, .670, .682, .694, .704, .711, .715, .716], edge = y => pchip([[.498, .060], [.504, .022], [.514, .010], [.526, .003], [.545, 0], [.68, .002], [.694, .008], [.704, .016], [.711, .028], [.715, .046], [.716, .090]])(y);
    const rise = z => .030 * smooth(.62, .96, Math.abs(z));
    const d = (z, y) => { z = Math.abs(z); const zb = lerp(.215, .290, clamp((y - .52) / .17)), cen = .034 * (1 - smooth(zb - .010, zb + .012, z)) * smooth(.522, .540, y), pan = .007 * smooth(.335, .350, z) * (1 - smooth(.785, .800, z)) * smooth(.552, .562, y) * (1 - smooth(.654, .664, y)); return cen + pan; };
    add('bumperR', 'bumper', shell((u, v) => { const z = lerp(-ZM, ZM, u), y = Y[Math.round(v * (Y.length - 1))], q = y + rise(z) * (1 - clamp((y - .498) / .218)); return [plan(Math.abs(z)) + edge(y) + d(z, y), q, z]; }, us, Y.length - 1, { thick: .012, from: [-2.6, .6, 0] }));
    // step pad
    add('bumperR', 'black', shell((u, v) => { const z = lerp(-.955, .955, u), a = Math.abs(z); return [lerp(plan(a) + .040, Math.max(-2.90, plan(a) + .055), v), .716 + .004 * Math.sin(v * 38), z]; }, 40, 24, { thick: .010, from: [-2.95, .5, 0] }));
    add('bumperR', 'black', [rbox(.10, .030, 1.50, .01, [-2.985, .748, 0]), rbox(.10, .10, 1.45, .02, [-2.95, .56, 0])]);
    add('bumperR', 'letters', rbox(.006, .150, .305, .003, [-3.047, .618, 0]));
    add('bumperR', 'black', place(f150(.003), [-3.0505, .585, -.125], [0, -H, 0], [.082, .062, 1]));
    for (const s of [-1, 1]) add('bumperR', 'gloss', cyl(.011, .011, .004, 'x', [-3.066, .610, s * .69], 16)); }
}
