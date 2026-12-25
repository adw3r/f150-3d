// Engine, drivetrain, chassis, suspension, brakes, fuel, spare wheel
import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, torus, lathe, tube, rod, coil, beam, extrude, f150, merge, mirrorZ, place, clamp, lerp, smooth } from './geo.js';
import { FX, RX, TF, TR, HUB, ARW, ARB, ARH, ARN, arch } from './surf.js';
import { tyre } from './wheels.js';

/* ---------- what is measured and what is not ----------
   Measured (Ford Body Builders Layout Book 2023, plan view scaled by the 3694 mm wheelbase, about 5 mm per pixel):
   rear rail pair 972 mm over the outside, rail 72 mm wide, rail end 1031 mm behind the rear axle, about 980 mm over the outside at the nose
   and about 1240 mm under the cab, places where they bend, x of every crossmember, body mount places.
   Published: brake discs 350x34 and 336x20 mm, 60-degree V6, one tank on the left, exhaust on the right.
   Shape only, from parts-catalogue sketches; sizes estimated by eye: heights and depth of the rails, arms, knuckle, axle housings,
   springs, engine, turbos, gearbox, transfer case, coolers, tank, exhaust and everything under the hood. */
const PI = Math.PI;
// Box section with rounded corners swept along points [x, y, z, w, h]; w is sideways, h is upright. Smooth sides, flat ends.
function bar(pts, { w = .05, h = .05, r = .008, seg } = {}) {
  const n = pts.length, c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], p[1], p[2])), false, 'centripetal');
  seg ||= Math.max(6, (n - 1) * 6);
  const P = [], N = [], I = [], K = 12, up = new THREE.Vector3(), sd = new THREE.Vector3();
  const ring = (u, flat) => {
    const p = c.getPoint(u), t = c.getTangent(u), q = u * (n - 1), i = Math.min(n - 2, Math.floor(q)), f = q - i;
    const W = lerp(pts[i][3] ?? w, pts[i + 1][3] ?? w, f), H = lerp(pts[i][4] ?? h, pts[i + 1][4] ?? h, f), R = Math.min(r, W * .49, H * .49);
    if (Math.hypot(t.x, t.z) < .02) sd.set(0, 0, 1); else sd.set(-t.z, 0, t.x).normalize();
    up.copy(sd).cross(t).normalize();
    for (let k = 0; k < K; k++) {
      const m = Math.floor(k / 3), a = (m + (k % 3) / 2) * PI / 2, ca = Math.cos(a), sa = Math.sin(a), sx = m === 0 || m === 3 ? 1 : -1, sy = m < 2 ? 1 : -1;
      const x = sx * (W / 2 - R) + ca * R, y = sy * (H / 2 - R) + sa * R;
      P.push(p.x + sd.x * x + up.x * y, p.y + sd.y * x + up.y * y, p.z + sd.z * x + up.z * y);
      if (flat) N.push(t.x * flat, t.y * flat, t.z * flat); else N.push(sd.x * ca + up.x * sa, sd.y * ca + up.y * sa, sd.z * ca + up.z * sa);
    }
  };
  for (let i = 0; i <= seg; i++) ring(i / seg);
  for (let i = 0; i < seg; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + (k + 1) % K; I.push(a, a + K, b, b, a + K, b + K); }
  for (const [u, d] of [[0, -1], [1, 1]]) { const o = P.length / 3; ring(u, d); for (let k = 1; k < K - 1; k++) d < 0 ? I.push(o, o + k, o + k + 1) : I.push(o, o + k + 1, o + k); }
  // keep triangles facing the same way as the normals
  const e = (i, j) => [0, 1, 2].map(q => P[j * 3 + q] - P[i * 3 + q]), fix = [];
  for (let i = 0; i < I.length; i += 3) { const [a, b, d] = [I[i], I[i + 1], I[i + 2]], A = e(a, b), B = e(a, d), q = [A[1] * B[2] - A[2] * B[1], A[2] * B[0] - A[0] * B[2], A[0] * B[1] - A[1] * B[0]], v = [0, 1, 2].reduce((s, k) => s + q[k] * (N[a * 3 + k] + N[b * 3 + k] + N[d * 3 + k]), 0); v < 0 ? fix.push(a, d, b) : fix.push(a, b, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(fix), 1));
  return g;
}
// Plate or casting with a [z, y] outline, from x0 to x1, softened edges.
const slab = (zy, x0, x1, bevel = .004, holes = []) => place(extrude(zy.map(p => [-p[0], p[1]]), x1 - x0 - 2 * bevel, holes.map(h => h.map(p => [-p[0], p[1]])), bevel), [x0 + bevel, 0, 0], [0, PI / 2, 0]);
// Outline round a set of circles [z, y, r], like a belt or a pear-shaped housing.
function wrap(cs, off = 0, n = 28) {
  const p = cs.flatMap(([z, y, r]) => Array.from({ length: n }, (_, i) => [z + Math.cos(i / n * 2 * PI) * (r + off), y + Math.sin(i / n * 2 * PI) * (r + off)])).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const x = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = q => { const h = []; for (const v of q) { while (h.length > 1 && x(h[h.length - 2], h[h.length - 1], v) <= 0) h.pop(); h.push(v); } h.pop(); return h; };
  return [...half(p), ...half([...p].reverse())];
}
const bolt = (p, ax = 'y', r = .009) => merge([cyl(r, r, r * 1.1, ax, p, 6), cyl(r * 1.5, r * 1.5, r * .5, ax, p, 12)]);
const ringOf = (n, f, a0 = 0, a1 = PI * 2) => Array.from({ length: n }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return f(Math.cos(a), Math.sin(a), a); });
const bush = (p, ax, r, l) => cyl(r, r, l, ax, p, 20);           // steel sleeve
const clampRing = (p, rot, R) => torus(R, .004, p, rot, 6, 20);

/* rail centre line: [x, y, z, width, height]. z and x read off the plan view, y and height estimated from the side sketch */
const RAILP = [[2.56, .605, .455, .072, .135], [2.30, .608, .455, .072, .14], [2.05, .625, .455, .072, .155], [1.80, .645, .455, .072, .16], [1.58, .64, .456, .072, .16], [1.42, .605, .468, .072, .155], [1.22, .555, .515, .072, .15], [1.05, .53, .557, .072, .148], [.88, .525, .583, .072, .148], [.60, .525, .585, .072, .148], [0, .525, .585, .072, .148], [-.70, .525, .585, .072, .148], [-.93, .525, .578, .072, .146], [-1.07, .533, .548, .072, .14], [-1.16, .550, .520, .072, .136], [-1.26, .598, .488, .072, .136], [-1.40, .674, .460, .072, .136], [-1.57, .725, .450, .072, .136], [-1.85, .742, .450, .072, .136], [-2.20, .735, .450, .072, .13], [-2.55, .718, .450, .072, .13], [-2.876, .705, .450, .072, .13]];
const railAt = x => { let i = 0; while (i < RAILP.length - 2 && x < RAILP[i + 1][0]) i++; const a = RAILP[i], b = RAILP[i + 1], t = clamp((x - a[0]) / (b[0] - a[0])); return a.map((v, k) => lerp(v, b[k], t)); };

export function buildMech(c) {
  const { def, node, add, both, parts, chassis } = c;
  def('liners', [0, -.05, 0], .16, .40);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L'; node('liners', w, [0, 0, 0]);
    for (const [xc, z0] of [[FX, .60], [RX, .66]]) add('liners', 'liner', shell((u, v) => { const a = lerp(.02, .98, u) * Math.PI, e = 2 / ARN, m = xc > 0 ? 1.02 : .90; return [xc + (ARW + .012) * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e, ARB + ARH * m * Math.sin(a) ** e, s * lerp(z0, .955, v)]; }, 30, 3, { thick: .008, from: [xc, .4, s * .8] }), w);
    add('liners', 'liner', [shell((u, v) => { const x = lerp(1.38, 2.32, u), t = arch(x, FX); return [x, lerp(Math.min(.80, t), Math.max(t, .47) + .005, v), s * .605]; }, 26, 2, { thick: .008, from: [FX, .6, 0] }), box(1.0, .44, .012, [1.86, 1.06, s * .74])], w); }

  /* --- engine: 3.5 EcoBoost, 60-degree V6. Built round the crank line, then set in the truck 4.6 degrees nose up --- */
  def('engine', [.10, .70, 0], .62, .90);
  const EX = 1.66, EY = .565, ET = .08, E = g => place(g, [EX, EY, 0], [0, 0, ET]);
  const ew = p => [EX + p[0] - p[1] * ET, EY + p[1] + p[0] * ET, p[2]], axisY = x => EY + ET * (x - EX);
  const B30 = PI / 6, hp = (s, x, d, e) => [x, d * Math.cos(B30) - e * Math.sin(B30), s * (d * Math.sin(B30) + e * Math.cos(B30))]; // d along the bank, e towards the exhaust side
  const engA = (m, l) => add('engine', m, (Array.isArray(l) ? l : [l]).map(E));
  const BORE = [-.155, 0, .155];
  engA('cast', [slab([[-.125, -.07], [.125, -.07], [.148, .02], [.174, .142], [.036, .222], [0, .175], [-.036, .222], [-.174, .142], [-.148, .02]], -.25, .235, .006),
    ...[-.2, -.1, 0, .1, .2].flatMap(x => [-1, 1].map(s => box(.012, .15, .012, [x, .045, s * .152], [s * .16, 0, 0]))),
    ...[-1, 1].flatMap(s => [cyl(.03, .03, .05, 'z', [.13, .02, s * .15], 16), cyl(.022, .022, .03, 'z', [-.06, .02, s * .155], 14)])]);
  engA('alu', [slab([[-.118, -.08], [.118, -.08], [.155, .05], [.262, .275], [.115, .37], [.05, .27], [-.05, .27], [-.115, .37], [-.262, .275], [-.155, .05]], .236, .272, .008), // front cover
    slab([[-.105, -.005], [.105, -.005], [.05, .20], [-.05, .20]], .272, .285, .005), cyl(.10, .10, .02, 'x', [.28, 0, 0], 32),
    slab([[-.135, -.105], [.135, -.105], [.135, -.066], [-.135, -.066]], -.25, .262, .006),                 // pan rail, shallow front so the front axle can pass
    rbox(.30, .085, .235, .03, [-.095, -.118, .012], [0, 0, 0], 3), ...[-.2, -.14, -.08, -.02, .04].map(x => box(.006, .05, .245, [x, -.125, .012]))]);
  engA('steel', [...ringOf(14, (c, s, a) => bolt([.288, .0 + s * .088, c * .088], 'x', .006)), cyl(.013, .013, .02, 'x', [-.25, -.13, .05], 6),
    ...[-.2, -.1, 0, .1, .2].flatMap(x => [-1, 1].map(s => bolt([x, -.066, s * .14], 'y', .006)))]);
  for (const s of [-1, 1]) {
    const T = g => place(g, [0, 0, 0], [s * B30, 0, 0]);
    engA('cast', [T(rbox(.485, .105, .165, .008, [-.005, .262, 0])), ...BORE.map(x => T(rbox(.085, .055, .03, .008, [x, .262, s * .088])))]);   // head and exhaust ports
    engA('black', [T(rbox(.505, .068, .185, .02, [-.003, .346, 0])), T(rbox(.52, .014, .195, .004, [-.003, .317, 0])),
      ...BORE.flatMap(x => [T(rbox(.062, .022, .05, .006, [x, .388, 0])), T(cyl(.017, .020, .035, 'y', [x, .395, 0], 14)), T(rbox(.028, .022, .036, .004, [x, .404, s * .034]))]), // coils
      ...[-.2, -.08, .08, .2].map(x => T(box(.008, .012, .15, [x, .382, 0]))), ...(s > 0 ? [T(cyl(.03, .03, .03, 'y', [.2, .395, .03], 20))] : [])]);
    engA('steel', [-.24, -.12, .12, .235].flatMap(x => [-1, 1].map(k => T(bolt([x, .328, k * .091], 'y', .005)))));
    engA('alu', T(cyl(.045, .045, .03, 'x', [.258, .33, s * -.03], 24)));                      // cam drive bulge
    engA("steel", BORE.map(x => tube([hp(s, x, .28, -.085), hp(s, x, .31, -.10), hp(s, x, .33, -.115)], .006, 6, 6)));
    engA('black', tube([[-.25, .30, s * .06], [-.10, .36, s * .115], [.05, .385, s * .115], [.20, .37, s * .11]], .008, 24, 6));          // coil harness
  }
  engA('steel', [[-.10, -.05], [.10, -.05], [-.135, .02], [.135, .02], [-.165, .09], [.165, .09], [-.20, .16], [.20, .16], [-.232, .22], [.232, .22], [-.19, .305], [.19, .305], [-.10, .335], [.10, .335]].map(([z, y]) => bolt([.275, y, z], 'x', .006)));
  engA('alu', [-1, 1].flatMap(s => [bar([[.274, .12, s * .06], [.274, .28, s * .16]], { w: .008, h: .008, r: .002 }), bar([[.274, .10, s * .09], [.274, .22, s * .20]], { w: .008, h: .008, r: .002 }), tube([[.262, .30, .09], [.285, .335, .10]].map(p => [p[0], p[1], s > 0 ? p[2] : .09]), .026, 6, 12)]));
  // intake manifold: long ribbed plenum in the valley, throttle body at the front
  engA('black', [rbox(.40, .10, .21, .035, [-.03, .455, 0], [0, 0, 0], 4), rbox(.34, .05, .15, .02, [-.03, .50, 0], [0, 0, 0], 3), ...[-.19, -.13, -.07, -.01, .05, .11].map(x => rbox(.012, .125, .225, .005, [x, .462, 0])),
    cyl(.045, .062, .09, 'x', [.205, .47, 0], 28), ...[-1, 1].flatMap(s => BORE.map(x => tube([[x, .43, s * .035], [x, .37, s * .045], [x, .31, s * .072]], .027, 10, 12))), rbox(.05, .03, .07, .006, [-.16, .535, .03])]);
  engA('alu', [cyl(.044, .044, .045, 'x', [.27, .47, 0], 28), rbox(.045, .05, .05, .008, [.27, .47, .06]), torus(.047, .006, [.29, .47, 0], [0, PI / 2, 0], 8, 28)]);
  // belt drive: [z, y, radius]
  const PUL = [[0, 0, .078], [.205, .035, .058], [.185, .235, .036], [-.195, .225, .032], [-.16, .07, .038], [.0, .245, .036]], px = .318;
  engA('steel', PUL.flatMap(([z, y, r]) => [lathe([[0, -.012], [r * .35, -.012], [r * .8, -.004], [r, -.013], [r, .013], [r * .8, .004], [r * .35, .012], [0, .012]], 'x', [px, y, z], 36), bolt([px + .014, y, z], 'x', Math.min(.012, r * .3))]));
  { const L = wrap(PUL, .002), n = L.length, seg = []; // rubber belt as a flat closed ribbon
    const Q = Array.from({ length: n + 1 }, (_, i) => L[i % n]);
    seg.push(shell((u, v) => { const q = Q[Math.round(u * n)]; return [px - .011 + .022 * v, q[1], q[0]]; }, n, 1, { thick: -.005, from: [px, .10, 0] })); engA('rubber', seg); }
  engA('alu', [cyl(.055, .055, .115, 'x', [.235, .035, .205], 26), rbox(.07, .05, .10, .01, [.235, .035, .165]), cyl(.062, .062, .035, 'x', [.215, .225, -.195], 26), cyl(.058, .062, .07, 'x', [.262, .225, -.195], 26), rbox(.05, .05, .09, .01, [.235, .22, -.15]),
    cyl(.035, .05, .05, 'x', [.29, .245, 0], 20), cyl(.022, .026, .05, 'x', [.29, .235, .185], 14), cyl(.022, .026, .05, 'x', [.29, .07, -.16], 14), cyl(.03, .03, .06, 'z', [.18, .285, .09], 16)]);
  engA('gloss', [cyl(.038, .038, .095, 'y', [.15, -.135, .165], 24)]); engA('cast', rbox(.07, .035, .10, .012, [.15, -.078, .145]));
  engA('red', cyl(.009, .009, .02, 'y', [.05, .50, .13], 10)); engA('steel', tube([[-.02, -.08, .15], [.0, .1, .20], [.03, .30, .30], [.05, .49, .13]].map((p, i) => i === 2 ? [.03, .34, .262] : p), .004, 24, 6));
  both('engine', 'cast', bar([[1.585, .575, .13], [1.585, .585, .24], [1.585, .59, .355]], { w: .07, h: .035 })); both('engine', 'rubber', cyl(.042, .042, .05, 'z', [1.585, .592, .372], 20));

  def('turbos', [0, .25, 0], .66, .92);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L', z = s * .322, y = .705, xt = 1.60, xc = 1.735; node('turbos', w, [0, 0, 0]);
    const vol = (x, R, r) => [torus(R, r, [x, y, z], [0, PI / 2, 0], 14, 32), cyl(R, R, r * 1.3, 'x', [x, y, z], 28)];
    add('turbos', 'heat', [...vol(xt, .046, .027), cyl(.034, .040, .06, 'x', [xt - .045, y, z], 22), cyl(.052, .052, .010, 'x', [xt - .074, y, z], 24),
      ...BORE.map(x => { const a = ew(hp(s, x, .262, .10)), b = ew(hp(s, x, .262, .135)); return tube([a, b, [lerp(b[0], 1.66, .5), .79, s * .315], [lerp(b[0], 1.65, .8), .775, s * .322]], .019, 14, 12); }), tube([[1.69, .782, s * .322], [1.645, .778, s * .322], [xt + .012, .765, s * .326], [xt, .742, s * .345]], .025, 14, 12)], w);
    add('turbos', 'alu', [...vol(xc, .046, .024), cyl(.040, .032, .05, 'x', [xc + .045, y, z], 24), torus(.036, .005, [xc + .070, y, z], [0, PI / 2, 0], 8, 24), tube([[xc, y - .05, z], [xc + .015, y - .070, z], [xc + .05, y - .078, z + s * .006]], .024, 10, 14)], w);
    add('turbos', 'cast', [cyl(.036, .036, .07, 'x', [(xt + xc) / 2, y, z], 22), cyl(.062, .062, .008, 'x', [xc - .028, y, z], 28), cyl(.056, .056, .008, 'x', [xt + .030, y, z], 28), cyl(.026, .026, .04, 'x', [xc - .02, y + .072, z - s * .035], 18), rod([xc - .04, y + .072, z - s * .035], [xt - .02, y + .055, z - s * .03], .004, 8)], w);
    add('turbos', 'steel', [tube([[(xt + xc) / 2, y - .03, z], [(xt + xc) / 2, y - .08, z - s * .04], [(xt + xc) / 2 + .01, y - .11, z - s * .17]], .008, 14), ...ringOf(6, (c, q) => bolt([xt - .080, y + q * .045, z + c * .045], 'x', .005))], w); }

  /* --- air path: airbox on the passenger side, two inlet hoses, charge pipes to and from the cooler --- */
  def('intake', [.15, .95, 0], .46, .74);
  add('intake', 'black', [rbox(.30, .115, .235, .02, [2.135, 1.065, .588]), rbox(.31, .014, .245, .004, [2.135, 1.128, .588]), rbox(.29, .075, .225, .025, [2.135, 1.168, .588]), ...[-.10, -.05, 0, .05, .10].map(x => rbox(.010, .012, .19, .004, [2.135 + x, 1.208, .588])),
    rbox(.10, .10, .16, .02, [2.32, 1.08, .57]), rbox(.06, .07, .24, .015, [2.38, 1.10, .53]), box(.20, .012, .06, [2.135, 1.015, .715]), box(.20, .05, .012, [2.135, 1.03, .735]),
    tube([[1.99, 1.165, .53], [1.94, 1.14, .47], [1.895, 1.02, .425], [1.88, .86, .385], [1.862, .74, .335], [1.803, .705, .322]], .034, 44, 14), tube([[2.02, 1.175, .485], [2.06, 1.185, .36], [2.06, 1.185, .1], [2.04, 1.17, -.20], [1.985, 1.10, -.36], [1.915, .92, -.395], [1.87, .76, -.355], [1.803, .705, -.322]], .032, 70, 14)]);
  add('intake', 'rubber', [...[-.06, -.03, 0, .03, .06].map(z => torus(.034, .006, [2.06, 1.185, z + .12], [0, 0, 0], 8, 22)), ...[-1, 1].flatMap(s => [cyl(.040, .040, .035, 'x', [1.80, .705, s * .322], 22)])]);
  add('intake', 'alu', [1, -1].map(s => tube([[1.785, .627, s * .328], [1.90, .605, s * .345], [2.07, .585, s * .355], [2.25, .575, s * .358], [2.42, .575, s * .352]], .028, 40, 14)));
  const thr = ew([.30, .47, 0]);
  add('intake', 'black', tube([[2.44, .60, -.325], [2.36, .66, -.345], [2.275, .78, -.345], [2.245, .95, -.28], [2.16, 1.045, -.12], [2.06, thr[1] + .012, -.02], [thr[0], thr[1], 0]], .037, 60, 14));
  add('intake', 'rubber', [cyl(.043, .043, .04, 'x', [thr[0] + .008, thr[1], 0], 24), ...[-1, 1].flatMap(s => [cyl(.034, .034, .05, 'x', [1.86, .612, s * .340], 20), cyl(.034, .034, .05, 'x', [2.36, .575, s * .355], 20)])]);
  add('intake', 'steel', [...[-1, 1].flatMap(s => [clampRing([1.812, .705, s * .322], [0, PI / 2, 0], .041), clampRing([1.875, .610, s * .343], [0, PI / 2, 0], .035)]), clampRing([thr[0] + .02, thr[1], 0], [0, PI / 2, 0], .044), ...[[2.02, .475], [2.24, .475], [2.02, .70], [2.24, .70]].map(([x, z]) => box(.016, .035, .010, [x, 1.13, z]))]);
  // under-hood fuse box: passenger side by the fender (owner's manual); size estimated
  add('intake', 'black', [rbox(.155, .085, .20, .012, [1.86, 1.075, .625]), rbox(.165, .035, .21, .012, [1.86, 1.132, .625]), box(.13, .05, .02, [1.86, 1.05, .728]), ...[-.05, 0, .05].map(x => rbox(.03, .008, .17, .003, [1.86 + x, 1.152, .625]))]);

  /* --- cooling pack: condenser, radiator with side tanks, twin-fan shroud, charge cooler low between the rails --- */
  def('radiator', [.70, .55, 0], .38, .64);
  { const Y = .925, H = .43, f = [];
    add('radiator', 'alu', [box(.034, H, .70, [2.425, Y, 0]), box(.016, H - .03, .70, [2.483, Y, 0]), box(.055, .125, .60, [2.455, .585, 0]), rbox(.06, .15, .05, .014, [2.455, .585, .325]), rbox(.06, .15, .05, .014, [2.455, .585, -.325]), cyl(.014, .014, H - .05, 'y', [2.483, Y, .362], 14)]);
    for (let i = 0; i < 26; i++) f.push(box(.038, .0025, .70, [2.425, Y - H / 2 + .008 + i * .0166, 0]), box(.019, .003, .70, [2.4835, Y - H / 2 + .02 + i * .0158, 0]));
    for (let i = 0; i < 7; i++) f.push(box(.058, .004, .60, [2.455, .53 + i * .0183, 0])); add('radiator', 'steel', f);
    for (const s of [-1, 1]) add('radiator', 'black', [rbox(.055, H + .02, .05, .014, [2.425, Y, s * .374]), ...Array.from({ length: 9 }, (_, i) => box(.06, .006, .054, [2.425, Y - .18 + i * .045, s * .374])), cyl(.016, .016, .03, 'y', [2.425, .705, s * .374], 14), bar([[2.425, .67, s * .36], [2.425, .67, s * .43]], { w: .06, h: .035 }), bar([[2.455, .66, s * .325], [2.44, .685, s * .36]], { w: .04, h: .02 })]);
    add('radiator', 'black', [bar([[2.40, 1.13, -.66], [2.44, 1.155, -.48], [2.455, 1.16, 0], [2.44, 1.155, .48], [2.40, 1.13, .66]], { w: .06, h: .035, seg: 30 }), box(.05, .02, .66, [2.44, 1.14, 0])]);
    both('radiator', 'black', [bar([[2.40, 1.13, .60], [2.385, .90, .59], [2.385, .69, .57], [2.38, .655, .55]], { w: .05, h: .035 })]);
    for (const s of [-1, 1]) { const z = s * .175; // shroud with two fans
      add('radiator', 'black', [torus(.163, .010, [2.372, Y, z], [0, PI / 2, 0], 8, 44), shell((u, v) => { const a = u * 2 * PI, k = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)) * .82), q = lerp(1, .172 / .168 / k, v); return [lerp(2.372, 2.40, v), Y + clamp(Math.sin(a) * .168 * q, -.21, .21), z + clamp(Math.cos(a) * .168 * q, -.172, .172)]; }, 48, 1, { thick: .004, from: [2.6, Y, z] }),
        cyl(.045, .045, .045, 'x', [2.365, Y, z], 22), ...ringOf(8, (c, q, a) => place(box(.006, .115, .042, [0, .098, 0], [0, .55, 0]), [2.365, Y, z], [a, 0, 0])), ...ringOf(4, (c, q, a) => place(box(.010, .165, .012, [0, .083, 0]), [2.340, Y, z], [a + .4, 0, 0])), torus(.155, .004, [2.365, Y, z], [0, PI / 2, 0], 6, 40)]);
      add('radiator', 'steel', cyl(.030, .030, .012, 'x', [2.336, Y, z], 18)); }
    add('radiator', 'rubber', [tube([[2.405, 1.09, .372], [2.33, 1.10, .36], [2.22, 1.05, .30], [2.10, .97, .20], [1.99, .915, .135], [1.92, .905, .12], [1.875, .87, .09]], .021, 44, 12), tube([[2.405, .745, -.372], [2.31, .725, -.34], [2.20, .69, -.22], [2.07, .69, -.10], [1.99, .698, -.055], [1.89, .69, -.05]], .021, 40, 12)]); }

  /* --- battery on a tray at the passenger-side rear, electric brake booster, coolant bottle, ABS block, harness ---
     sides follow the catalogue and manual sketches, exact places are estimated; the wheel-arch panel carries the trays */
  def('battery', [.10, .95, .35], .40, .66);
  add('battery', 'black', [rbox(.175, .165, .278, .010, [1.60, 1.115, .592]), bar([[1.60, 1.022, .44], [1.60, 1.022, .745]], { w: .205, h: .018 }), ...[-1, 1].map(k => box(.006, .075, .285, [1.60 + k * .096, 1.06, .592])), box(.19, .10, .012, [1.60, 1.00, .738]), box(.02, .15, .03, [1.60, .95, .455]), bar([[1.60, 1.018, .46], [1.60, .88, .455], [1.60, .715, .455]], { w: .03, h: .06 }),
    bar([[1.503, 1.20, .60], [1.60, 1.216, .60], [1.697, 1.20, .60]], { w: .022, h: .008 }), rbox(.04, .03, .045, .006, [1.65, 1.215, .69])]);
  add('battery', 'trim', [rbox(.178, .022, .281, .005, [1.60, 1.195, .592]), ...[-.05, .05].map(z => cyl(.012, .012, .006, 'y', [1.58, 1.208, .592 + z], 14))]);
  add('battery', 'steel', [cyl(.010, .009, .022, 'y', [1.65, 1.215, .50], 14), rbox(.03, .014, .03, .004, [1.65, 1.216, .50]), rod([1.503, 1.03, .60], [1.503, 1.205, .60], .004), rod([1.697, 1.03, .60], [1.697, 1.205, .60], .004)]);
  add('battery', 'red', [rbox(.045, .018, .05, .006, [1.65, 1.232, .69]), tube([[1.67, 1.228, .69], [1.73, 1.21, .67], [1.79, 1.15, .63]], .009, 20)]);
  add('battery', 'black', [tube([[1.64, 1.216, .50], [1.62, 1.18, .43], [1.60, 1.00, .41], [1.60, .82, .425], [1.60, .725, .45]], .008, 26), // earth lead to the frame
    tube([[1.86, 1.08, .52], [1.80, 1.08, .42], [1.62, 1.08, .30], [1.42, 1.08, .20], [1.34, 1.08, .0], [1.33, 1.08, -.22], [1.36, 1.06, -.46], [1.52, 1.03, -.56], [1.90, 1.02, -.60], [2.20, 1.03, -.60], [2.36, 1.08, -.55]], .013, 110, 8),
    tube([[1.42, 1.08, .20], [1.42, 1.04, .13], [1.44, .985, .115]], .009, 14, 6), tube([[1.36, 1.08, -.05], [1.41, 1.03, -.10], [1.44, .985, -.115]], .009, 14, 6), tube([[1.92, 1.06, .56], [1.96, .99, .62], [2.18, .985, .64], [2.36, 1.04, .60], [2.40, 1.12, .50]], .010, 34, 6)]);
  add('battery', 'trim', [[1.62, 1.08, .30], [1.33, 1.08, -.22], [1.52, 1.03, -.56], [2.05, 1.02, -.605]].map(p => rbox(.03, .032, .032, .006, p)));
  add('battery', 'cast', [rbox(.15, .10, .13, .02, [1.325, 1.10, -.40]), cyl(.055, .055, .02, 'x', [1.245, 1.10, -.40], 24), cyl(.040, .040, .10, 'x', [1.36, 1.075, -.315], 20), rbox(.10, .09, .10, .008, [1.56, .985, -.60]), cyl(.032, .032, .06, 'z', [1.56, .985, -.53], 18)]);
  add('battery', 'black', [box(.012, .16, .20, [1.238, 1.10, -.39]), bar([[1.56, .93, -.55], [1.56, .93, -.745]], { w: .10, h: .012 }), box(.10, .06, .012, [1.56, .955, -.737]), rbox(.07, .06, .06, .01, [1.33, 1.10, -.49])]);
  add('battery', 'clear', [rbox(.14, .055, .09, .018, [1.325, 1.178, -.40])]); add('battery', 'frame', [bar([[1.56, .932, -.565], [1.56, .84, -.500], [1.56, .715, -.460]], { w: .008, h: .05, r: .003 }), bar([[2.08, 1.03, -.56], [2.08, .90, -.50], [2.08, .69, -.460]], { w: .008, h: .05, r: .003 }), bar([[2.20, 1.015, .52], [2.20, .88, .49], [2.20, .68, .460]], { w: .008, h: .05, r: .003 })]);
  add('battery', 'gloss', cyl(.022, .022, .018, 'y', [1.345, 1.213, -.40], 18));
  add('battery', 'steel', [0, .012, .024].map(k => tube([[1.38, 1.07 + k, -.36], [1.45, 1.05 + k, -.42], [1.50, 1.045 + k * .5, -.52], [1.53 + k, 1.03, -.59]], .003, 20, 5)));
  add('battery', 'clear', [rbox(.24, .11, .15, .035, [2.08, 1.095, -.595], [0, 0, 0], 4), ...[-.07, 0, .07].map(x => rbox(.012, .118, .158, .005, [2.08 + x, 1.095, -.595]))]);
  add('battery', 'black', [cyl(.028, .028, .026, 'y', [2.10, 1.160, -.60], 24), bar([[2.08, 1.03, -.53], [2.08, 1.03, -.745]], { w: .16, h: .012 }), box(.16, .06, .012, [2.08, 1.055, -.737]), tube([[2.17, 1.06, -.56], [2.27, 1.02, -.47], [2.36, .98, -.42], [2.415, .96, -.385]], .010, 24)]);

  /* --- exhaust: a converter each side, left pipe crosses under the gearbox tail, muffler right, pipe out behind the right rear wheel --- */
  def('exhaust', [0, -.55, 0], .34, .60, chassis);
  const cat = z => lathe([[.031, -.17], [.036, -.145], [.062, -.10], [.064, -.09], [.064, .06], [.062, .07], [.036, .115], [.031, .14]], 'x', [1.13, .462, z], 30);
  add('exhaust', 'heat', [cat(.335), cat(-.345), ...[[1, .335], [-1, .345]].map(([s, z]) => tube([[1.525, .705, s * .322], [1.475, .69, s * .328], [1.40, .59, s * z], [1.33, .49, s * z], [1.26, .463, s * z]], .031, 34, 14)),
    tube([[.97, .462, .335], [.80, .462, .325], [.5, .458, .33], [0, .455, .335], [-.27, .455, .335]], .031, 40, 14), tube([[.97, .462, -.345], [.88, .462, -.395], [.78, .455, -.40], [.70, .40, -.33], [.672, .366, -.20], [.665, .362, 0], [.655, .385, .16], [.60, .43, .27], [.50, .456, .325]], .029, 60, 14)]);
  add('exhaust', 'steel', [...[[1.525, .322, .705], [1.525, -.322, .705]].map(([x, z, y]) => cyl(.052, .052, .010, 'x', [x, y, z], 24)), ...[.94, .30, -.12].map(x => cyl(.037, .037, .05, 'x', [x, .460, .334], 20)), cyl(.036, .036, .04, 'x', [.94, .462, -.36], 20)]);
  add('exhaust', 'alu', [place(lathe([[.031, -.36], [.045, -.335], [.092, -.32], [.10, -.31], [.10, .31], [.092, .32], [.045, .335], [.031, .36]], 'x', [0, 0, 0], 40), [-.60, .455, .335], [0, 0, 0], [1, .82, 1.32]), ...[-.18, 0, .18].map(k => place(torus(.101, .003, [k, 0, 0], [0, PI / 2, 0], 6, 40), [-.60, .455, .335], [0, 0, 0], [1, .82, 1.32])),
    tube([[-.94, .455, .335], [-1.12, .46, .325], [-1.34, .54, .30], [-1.58, .652, .285], [-1.84, .668, .285], [-2.00, .620, .34], [-2.12, .545, .43], [-2.25, .450, .53], [-2.36, .430, .64], [-2.44, .432, .80], [-2.462, .432, .885]], .032, 80, 16)]);
  add('exhaust', 'chrome', lathe([[.034, -.07], [.040, -.06], [.040, .07], [.035, .07], [.033, -.05]], 'z', [-2.466, .432, .885], 28));
  add('exhaust', 'rubber', [[-.26, .515, .40], [-1.02, .505, .40], [-1.62, .70, .345]].map(p => rbox(.035, .05, .03, .010, p)));
  add('exhaust', 'steel', [tube([[-.26, .455, .345], [-.26, .50, .40], [-.26, .525, .56]], .006, 12), tube([[-1.02, .458, .33], [-1.02, .50, .40], [-1.02, .535, .54]], .006, 12), tube([[-1.62, .66, .285], [-1.62, .70, .345], [-1.62, .715, .42]], .006, 12)]);

  /* --- 10R80 gearbox: bell housing, ribbed case, pan. Case top is about 40 mm flatter than the real one to stay under the cab floor --- */
  def('gearbox', [0, -.42, 0], .60, .88, chassis);
  { const G = g => place(g, [1.41, axisY(1.41), 0], [0, 0, ET]);
    const flat = g => { const p = g.attributes.position.array; for (let i = 0; i < p.length; i += 3) if (p[i + 1] > 0 && p[i] < -.14) p[i + 1] *= lerp(1, .60, smooth(-.14, -.20, p[i])); g.computeVertexNormals(); return g; };
    const prof = [[0, -.80], [.062, -.80], [.075, -.79], [.082, -.70], [.095, -.68], [.10, -.62]]; for (let i = 0; i < 8; i++) { const x = -.60 + i * .052, r = .128 + .010 * smooth(-.6, -.3, x); prof.push([r, x], [r, x + .034], [r + .007, x + .037], [r + .007, x + .046], [r, x + .049]); }
    prof.push([.140, -.175], [.152, -.13], [.172, -.05], [.176, -.022], [.188, -.020], [.188, 0], [0, 0]);
    add('gearbox', 'alu', G(flat(lathe(prof, 'x', [0, 0, 0], 40))));
    add('gearbox', 'cast', [...ringOf(12, (c, s, a) => G(place(box(.13, .018, .007, [-.085, .163, 0], [0, 0, .20]), [0, 0, 0], [a, 0, 0]))).filter((_, i) => i % 1 === 0), G(rbox(.42, .06, .27, .015, [-.40, -.128, 0])), G(rbox(.10, .07, .05, .012, [-.36, -.02, .14])), G(rbox(.16, .04, .04, .010, [-.45, -.06, -.135]))]);
    add('gearbox', 'black', [G(rbox(.40, .034, .27, .012, [-.40, -.170, 0])), G(rbox(.425, .008, .292, .003, [-.40, -.156, 0])), ...[-.52, -.44, -.36, -.28].map(x => G(box(.012, .008, .22, [x, -.188, 0])))]);
    add('gearbox', 'steel', [...[-.59, -.50, -.40, -.30, -.21].flatMap(x => [-1, 1].map(s => G(bolt([x, -.150, s * .140], 'y', .005)))), ...ringOf(10, (c, s) => G(bolt([-.024, s * .180, c * .180], 'x', .007)))]);
    add('gearbox', 'steel', [1, -1].map(s => tube([[1.02, .47, s * .14 * (s > 0 ? 1 : 0) + (s > 0 ? 0 : .13)], [1.15, .45 + .012 * s, .20], [1.45, .47 + .012 * s, .225], [1.80, .53 + .012 * s, .25], [2.10, .56 + .012 * s, .27], [2.37, .66 + .012 * s, .33], [2.41, .72 + .012 * s, .374]], .005, 60, 6)));  // cooler lines
    add('gearbox', 'rubber', rbox(.09, .045, .13, .012, [.777, .372, 0])); }

  def('transfer', [-.10, -.55, 0], .56, .84, chassis);
  { const y0 = axisY(.45), H = wrap([[0, y0, .098], [-.225, y0 - .025, .066]]), H2 = wrap([[0, y0, .112], [-.225, y0 - .025, .080]]), H3 = wrap([[0, y0, .085], [-.225, y0 - .025, .052]]);
    add('transfer', 'alu', [slab(H, .37, .56, .008), slab(H2, .455, .475, .004), slab(H3, .345, .372, .006), lathe([[.050, -.13], [.056, -.12], [.060, -.02], [.080, 0]], 'x', [.355, y0, 0], 30), lathe([[.085, 0], [.072, .03], [.080, .05]], 'x', [.555, y0, 0], 30), cyl(.040, .050, .06, 'x', [.585, y0 - .025, -.225], 22), ...ringOf(8, (c, s, a) => place(box(.10, .010, .006, [.41, .10, 0]), [0, y0, 0], [a, 0, 0])).slice(0, 4)]);
    add('transfer', 'steel', ringOf(14, (c, s, a) => { const L = wrap([[0, y0, .104], [-.225, y0 - .025, .072]]), q = L[Math.floor(a / (2 * PI) * L.length)]; return bolt([.480, q[1], q[0]], 'x', .006); }));
    add('transfer', 'black', [rbox(.10, .07, .075, .012, [.41, y0 + .02, .125]), cyl(.026, .026, .05, 'z', [.41, y0 + .02, .165], 18)]); }
  const flange = (p, r) => [cyl(r, r, .010, 'x', p, 26), ...ringOf(6, (c, s) => bolt([p[0] + .006, p[1] + s * r * .75, p[2] + c * r * .75], 'x', r * .11))];
  // universal joint: two forks and a cross with bearing caps
  const uj = (p, r = .034, d = .07) => [cyl(r * .30, r * .30, r * 2.3, 'z', p, 12), cyl(r * .30, r * .30, r * 2.3, 'y', p, 12), ...[-1, 1].flatMap(k => [cyl(r * .42, r * .42, r * .4, 'z', [p[0], p[1], p[2] + k * r], 14), cyl(r * .42, r * .42, r * .4, 'y', [p[0], p[1] + k * r, p[2]], 14),
    bar([[p[0] + d * .8, p[1], p[2] + k * r * .75], [p[0] + d * .4, p[1], p[2] + k * r], [p[0] - r * .4, p[1], p[2] + k * r]], { w: r * .32, h: r * .9, r: .003 }), bar([[p[0] - d * .8, p[1] + k * r * .75, p[2]], [p[0] - d * .4, p[1] + k * r, p[2]], [p[0] + r * .4, p[1] + k * r, p[2]]], { w: r * .9, h: r * .32, r: .003 })]), cyl(r * .95, r * .95, r * .4, 'x', [p[0] + d * .85, p[1], p[2]], 20), cyl(r * .95, r * .95, r * .4, 'x', [p[0] - d * .85, p[1], p[2]], 20)];
  def('shaftR', [0, -.70, 0], .44, .70, chassis);
  { const a = [.155, axisY(.155), 0], b = [-1.465, .452, 0]; // one-piece aluminium tube (one piece: catalogue; 110 mm across: estimated)
    add('shaftR', 'alu', [rod([.045, lerp(a[1], b[1], .068), 0], [-1.35, lerp(a[1], b[1], .929), 0], .055, 36), lathe([[.034, -.03], [.056, .02]], 'x', [-1.365, .452, 0], 30), lathe([[.056, -.02], [.034, .03]], 'x', [.06, lerp(a[1], b[1], .06), 0], 30), rod([.05, lerp(a[1], b[1], .065), 0], [.095, lerp(a[1], b[1], .04), 0], .035, 22), rod([-1.355, .4525, 0], [-1.405, .452, 0], .035, 22)]);
    add('shaftR', 'steel', [...uj(a, .034, .062), ...uj(b, .034, .062), cyl(.030, .030, .045, 'x', [.215, axisY(.215), 0], 20), ...flange([-1.525, .452, 0], .052)]); add('shaftR', 'spring', rbox(.05, .006, .03, .002, [-.3, .508, 0])); }
  def('shaftF', [.05, -.70, 0], .46, .72, chassis);
  { const y0 = axisY(.45) - .025, a = [.66, y0 + .002, -.225], b = [1.60, .478, -.225];
    add('shaftF', 'steel', [rod([.70, y0 + .003, -.225], [1.56, .477, -.225], .027, 24), rod([.82, y0 + .006, -.225], [.93, y0 + .008, -.225], .033, 24), ...uj(a, .024, .045), ...uj(b, .024, .045), cyl(.034, .034, .012, 'x', [1.643, .479, -.225], 20)]);
    add('shaftF', 'rubber', [0, 1, 2, 3].map(i => cyl(.036, .031, .012, 'x', [.94 + i * .014, y0 + .009, -.225], 18))); }

  /* --- front axle: cast case left of the sump, long tube to the right --- */
  def('diffF', [.20, -.60, 0], .54, .80, chassis);
  add('diffF', 'alu', [ball(.110, [FX + .005, .468, -.215], [1.02, .95, .80], 28), lathe([[.034, -.20], [.040, -.17], [.044, -.13], [.085, -.03]], 'x', [FX, .476, -.225], 28), ...ringOf(6, (c, s, a) => place(box(.10, .024, .006, [-.115, .062, 0], [0, 0, .38]), [FX, .472, -.222], [a, 0, 0])),
    cyl(.036, .040, .37, 'z', [FX, .462, .10], 24), lathe([[.036, -.03], [.062, -.012], [.062, .004], [.045, .03]], 'z', [FX, .462, -.095], 26), lathe([[.040, -.03], [.055, -.01], [.055, .02], [.042, .03]], 'z', [FX, .462, .30], 26), cyl(.045, .052, .06, 'z', [FX, .462, -.310], 24),
    bar([[FX + .02, .53, -.24], [FX + .06, .565, -.33], [FX + .06, .59, -.42]], { w: .05, h: .03 }), bar([[FX - .02, .49, .28], [FX - .04, .54, .36], [FX - .04, .585, .42]], { w: .05, h: .03 })]);
  add('diffF', 'cast', [lathe([[0, 0], [.06, .0], [.086, -.022], [.100, -.030], [.100, -.040]].map(p => [p[0], p[1]]).reverse(), 'x', [FX + .128, .468, -.215], 32)]);
  add('diffF', 'steel', [...ringOf(10, (c, s) => bolt([FX + .092, .468 + s * .092, -.215 + c * .092], 'x', .006)), ...ringOf(5, (c, s) => bolt([FX, .462 + s * .053, -.088], 'z', .005))]);
  add('diffF', 'rubber', [cyl(.026, .026, .05, 'x', [FX + .06, .575, -.36], 18), cyl(.026, .026, .05, 'x', [FX - .04, .565, .38], 18)]);
  def('halfshafts', [0, -.50, 0], .50, .76, chassis);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L'; node('halfshafts', w, [FX, .46, s * .34]);
    add('halfshafts', 'steel', [rod([FX, .46, s * .34], [FX, .397, s * .785], .0155, 18), cyl(.043, .043, .045, 'z', [FX, .459, s * .352], 26), cyl(.045, .040, .045, 'z', [FX, .400, s * .750], 26)], w);
    add('halfshafts', 'rubber', [...[0, 1, 2, 3, 4].flatMap(i => [lathe([[.036 - i * .0045, -.007], [.043 - i * .0045, 0], [.036 - i * .0045, .007]], 'z', [FX, .456 - i * .0018, s * (.382 + i * .0135)], 24), lathe([[.034 - i * .004, -.007], [.041 - i * .004, 0], [.034 - i * .004, .007]], 'z', [FX, .405 + i * .0018, s * (.720 - i * .0135)], 24)])], w);
    add('halfshafts', 'chrome', [[.445, .0165, .4495], [.655, .0165, .4155]].map(([z, r, y]) => cyl(.021, .021, .006, 'z', [FX, y, s * z], 16)), w); }

  /* --- rear axle: cast centre, pressed-in tubes, bolted cover --- */
  def('axleR', [-.05, -.60, 0], .48, .78, chassis); node('axleR', 'axle', [RX, HUB, 0]);
  { const Y = HUB + .008;
    add('axleR', 'cast', [ball(.150, [RX - .01, Y, 0], [.88, .98, .98], 32), lathe([[.052, .0], [.055, .04], [.062, .06], [.066, .12], [.10, .19], [.128, .24]].map(p => [p[0], -p[1]]).reverse(), 'x', [RX + .29, HUB + .052, 0], 32),
      ...[-1, 1].flatMap(s => [place(lathe([[.047, .28], [.058, .24], [.062, .15], [.098, .06]].map(p => [p[0], s * p[1]])[s > 0 ? 'reverse' : 'slice'](), 'z', [0, 0, 0], 28), [RX, HUB, 0])]),
      ...ringOf(8, (c, s, a) => place(box(.17, .050, .009, [.155, .088, 0], [0, 0, -.30]), [RX, HUB + .040, 0], [a, 0, 0])), ...[-1, 1].flatMap(s => [-1, 1].map(k => place(box(.010, .06, .20, [0, 0, 0], [0, 0, 0]), [RX + .02, HUB + k * .075, s * .13], [s * k * .28, 0, 0]))),
      lathe([[.132, -.018], [.152, -.016], [.152, .016], [.132, .018]], 'x', [RX - .100, Y, 0], 40)], 'axle');
    add('axleR', 'steel', [...[-1, 1].flatMap(s => [cyl(.042, .042, .52, 'z', [RX, HUB, s * .505], 28), lathe([[.042, -.02], [.066, -.012], [.066, .006], [.075, .008], [.075, .018], [.045, .018]].map(p => [p[0], p[1]]), 'z', [RX, HUB, s * .755], 28), rbox(.13, .024, .075, .006, [RX, HUB + .048, s * .585]), ...[-1, 1].map(k => box(.012, .035, .07, [RX + k * .035, HUB + .032, s * .585])),
        bar([[RX + s * .035, HUB - .005, s * .43], [RX + s * .07, HUB - .025, s * .43], [RX + s * .10, HUB - .045, s * .43]], { w: .05, h: .035 })]),
      lathe([[.150, 0], [.150, .008], [.128, .012], [.110, .046], [.07, .060], [0, .064]].map(p => [p[0], -p[1]]).reverse(), 'x', [RX - .118, Y, 0], 40), ...ringOf(10, (c, s) => bolt([RX - .130, Y + s * .141, c * .141], 'x', .009)), ...[-.05, 0, .05].map(z => bar([[RX - .165, Y + .085, z], [RX - .186, Y, z], [RX - .165, Y - .085, z]], { w: .010, h: .010, r: .003 })), cyl(.012, .012, .014, 'x', [RX - .180, Y + .02, .085], 6)], 'axle');
    add('axleR', 'black', [tube([[RX - .06, HUB + .125, -.02], [RX - .03, HUB + .055, .25], [RX - .035, HUB + .040, .50], [RX - .04, HUB + .035, .74]], .0045, 30, 6), tube([[RX - .06, HUB + .125, -.02], [RX - .03, HUB + .055, -.25], [RX - .035, HUB + .040, -.50], [RX - .04, HUB + .035, -.74]], .0045, 30, 6), cyl(.010, .010, .03, 'y', [RX + .02, HUB + .165, .03], 12)], 'axle'); }

  /* --- frame --- */
  def('frame', [0, 0, 0], .9, 1, chassis);
  { const X = (x, yzs, o) => add('frame', 'frame', bar([...yzs.map(p => [x, p[0], -p[1]]).reverse(), ...yzs.filter(p => p[1]).map(p => [x, p[0], p[1]])].filter((p, i, a) => !i || p[2] !== a[i - 1][2]), { r: .010, seg: 36, ...o }));
    for (const s of [-1, 1]) { const m = p => [p[0], p[1], p[2] * s, p[3], p[4]];
      add('frame', 'frame', [bar(RAILP.map(m), { r: .012, seg: 150 }),
        bar([1.52, 1.30, 1.10, .90, .74].map(x => { const p = railAt(x); return m([x, p[1], p[2], .079, p[4] + .007]); }), { r: .014, seg: 30 }), bar([-1.30, -1.50, -1.75, -1.95].map(x => { const p = railAt(x); return m([x, p[1], p[2], .079, p[4] + .007]); }), { r: .014, seg: 24 }), // sleeves where the front and rear sections lap the middle
        bar(RAILP.filter(p => p[0] < .95 && p[0] > -1.5).map(p => m([p[0], p[1] + .035, p[2], .0755, .006])), { r: .002, seg: 60 }),  // lap seam of the two channels
        bar([[2.565, .605, s * .455], [2.585, .605, s * .455]], { w: .10, h: .16 }), bar([[-2.868, .705, s * .45], [-2.880, .705, s * .45]], { w: .13, h: .19 })]);
      // round and oval openings, bolts on the outer and inner faces
      const holes = [2.42, 2.14, 1.34, .60, .42, .18, -.02, -.34, -.62, -.80, -2.10, -2.36, -2.50, -2.72];
      for (const x of holes) { const p = railAt(x), q = railAt(x - .02), t = Math.atan2((p[2] - q[2]) * s, .02) * -1; for (const k of [-1, 1]) add('frame', 'black', place(cyl(.021, .021, .0024, 'z', [0, 0, 0], 20), [x, p[1] - .012, s * p[2] + k * .0362], [0, t, 0], [x > .3 || x < -2 ? 1 : 1.7, .8, 1])); }
      add('frame', 'steel', [2.30, 1.95, 1.62, .777, .70, .314, -.19, -1.36, -1.44, -2.23, -2.64].map(x => { const p = railAt(x); return bolt([x, p[1] + .03, s * (p[2] + (x > 1.5 || x < -1.2 ? .041 : .038))], 'z', .009); })); }
    X(2.11, [[.405, 0], [.405, .26], [.45, .345], [.555, .405], [.58, .44]], { w: .085, h: .05 });     // under the steering rack
    X(1.665, [[.368, 0], [.368, .27], [.41, .36], [.53, .42], [.58, .45]], { w: .10, h: .048 });       // under the sump
    add('frame', 'frame', [bar([[.777, .53, -.56], [.777, .54, -.44], [.777, .535, -.36], [.777, .40, -.285], [.777, .335, -.20], [.777, .33, 0], [.777, .335, .14], [.777, .40, .205], [.777, .53, .275], [.777, .54, .40], [.777, .53, .56]], { w: .11, h: .042, seg: 50 }), ...[-.40, .43].map(z => rbox(.14, .012, .16, .004, [.777, .565, z]))]); // gearbox crossmember, bolted in, clears pipe and shaft
    X(.314, [[.572, 0], [.572, .56]], { w: .075, h: .045 }); X(-.19, [[.572, 0], [.572, .56]], { w: .085, h: .045 });
    X(-1.40, [[.690, 0], [.690, .44]], { w: .09, h: .085 }); X(-2.23, [[.742, 0], [.742, .43]], { w: .065, h: .075 }); X(-2.64, [[.725, 0], [.725, .43]], { w: .065, h: .085 }); X(-2.835, [[.705, 0], [.705, .43]], { w: .055, h: .11 });
    X(2.50, [[.545, .30], [.565, .43]].slice(0, 0).concat([[.560, 0], [.560, .43]]).map(p => [p[0] - .045, p[1]]), { w: .035, h: .035 });
    add('frame', 'black', [.314, -.19].flatMap(x => [-.40, -.2, 0, .2, .40].map(z => cyl(.013, .013, .002, 'y', [x, .549, z], 14))));
    // front corner: upper arm ears, spring tower, lower arm brackets
    both('frame', 'frame', [...[-1, 1].flatMap(k => [bar([[FX + k * .105, .70, .468], [FX + k * .10, .86, .490], [FX + k * .075, .985, .520]], { w: .012, h: .085, r: .004 }), bar([[FX + k * .165, .71, .468], [FX + k * .165, .835, .50]], { w: .010, h: .075, r: .003 }), bar([[FX + k * .165, .57, .435], [FX + k * .165, .46, .44], [FX + k * .165, .415, .44]], { w: .012, h: .085, r: .004 }), bar([[FX + k * .245, .57, .435], [FX + k * .245, .46, .44], [FX + k * .245, .415, .44]], { w: .012, h: .085, r: .004 })]),
      lathe([[.030, .006], [.080, .006], [.086, .0], [.086, -.022], [.080, -.022], [.080, 0], [.030, 0]].reverse(), 'y', [FX, 1.0, .525], 32), bar([[FX, .715, .460], [FX, .86, .462], [FX, .985, .478]], { w: .012, h: .17, r: .004 }), bar([[FX, .70, .492], [FX, .745, .545]], { w: .09, h: .03 })]);
    both('frame', 'rubber', cyl(.020, .026, .05, 'y', [FX + .0, .715, .555], 16));
    // body mounts: four a side for the cab (count from the catalogue; first, second and fourth placed from the plan view, third estimated)
    for (const [x, z, yt] of [[2.38, .545, .655], [1.22, .642, .60], [.06, .680, .604], [-.92, .660, .604]]) { const p = railAt(x), zi = p[2] + .02, y = yt - .042;
      both('frame', 'frame', [bar([[x, y - .010, zi], [x, y - .008, z - .02], [x, y - .008, z + .045]], { w: .125, h: .012, r: .004 }), ...[-1, 1].map(k => bar([[x + k * .052, y - .055, zi], [x + k * .050, y - .035, z - .02], [x + k * .047, y - .018, z + .035]], { w: .008, h: .055, r: .003 }))]);
      both('frame', 'rubber', [lathe([[.012, -.022], [.036, -.022], [.044, -.008], [.040, .004], [.046, .016], [.036, .022], [.012, .022]], 'y', [x, yt - .018, z], 24), cyl(.030, .036, .022, 'y', [x, y - .025, z], 20)]); both('frame', 'steel', bolt([x, y - .040, z], 'y', .011)); }
    for (const x of [-1.42, -2.16, -2.66]) { const p = railAt(x), t = p[1] + p[4] / 2; both('frame', 'frame', [bar([[x, t - .02, p[2] + .02], [x, .800, p[2] + .055], [x, .808, p[2] + .12]], { w: .07, h: .012, r: .004 })]); both('frame', 'rubber', cyl(.022, .022, .012, 'y', [x, .819, p[2] + .095], 16)); }
    // spring hangers outside the rail and bump stops over the axle
    both('frame', 'frame', [bar([[-1.20, .630, .520], [-1.20, .630, .60], [-1.20, .625, .632]], { w: .11, h: .014, r: .004 }), ...[.546, .626].map(z => bar([[-1.20, .630, z], [-1.20, .60, z], [-1.20, .555, z]], { w: .010, h: .09, r: .003 })), bar([[-1.146, .568, .535], [-1.146, .568, .63]], { w: .010, h: .095, r: .003 }),
      bar([[-2.655, .735, .47], [-2.655, .735, .635]], { w: .10, h: .035 }), ...[.545, .625].map(z => bar([[-2.655, .735, z], [-2.655, .695, z]], { w: .010, h: .07, r: .003 })), bar([[RX, .725, .47], [RX, .72, .585]], { w: .10, h: .03 }), bar([[-1.55, .70, .40], [-1.62, .79, .386], [-1.66, .79, .386]], { w: .012, h: .05 }), bar([[-2.03, .72, .42], [-2.08, .79, .386]], { w: .012, h: .05 })]);
    both('frame', 'rubber', lathe([[.018, -.065], [.026, -.050], [.022, -.040], [.032, -.026], [.027, -.016], [.036, 0]], 'y', [RX, .706, .585], 20));
    both('frame', 'steel', [bolt([-1.20, .585, .636], 'z', .013), bolt([-2.655, .705, .634], 'z', .011)]);
    both('frame', 'black', tube([[1.30, .51, .47], [1.0, .475, .505], [.5, .47, .540], [-.8, .47, .540], [-1.10, .52, .49], [-1.45, .62, .408], [-1.75, .66, .405]], .006, 60, 6)); } // brake and fuel lines along the rails

  def('skid', [.1, -.85, 0], .20, .46, chassis);
  { const rib = z => .006 * (Math.exp(-(((Math.abs(z) - .10) / .018) ** 2)) + Math.exp(-(((Math.abs(z) - .22) / .018) ** 2))), W = Array.from({ length: 33 }, (_, i) => i / 32);
    const prof = [[2.50, .497], [2.40, .455], [2.24, .386], [2.11, .372], [1.90, .350], [1.66, .336], [1.56, .338]], Y = x => { let i = 0; while (i < prof.length - 2 && x < prof[i + 1][0]) i++; return lerp(prof[i][1], prof[i + 1][1], (x - prof[i][0]) / (prof[i + 1][0] - prof[i][0])); };
    add('skid', 'steel', [shell((u, v) => { const x = lerp(2.50, 1.56, u), z = lerp(-.27, .27, v); return [x, Y(x) - rib(z) * smooth(0, .1, u) * smooth(1, .9, u), z]; }, 24, W, { thick: .004, from: [2, 1, 0] }), shell((u, v) => { const x = lerp(.735, .20, u), z = lerp(-.30, .16, v); return [x, .306 + .016 * smooth(.2, 0, u) + .05 * smooth(.85, 1, u) - rib(z + .07) * smooth(1, .9, u), z]; }, 14, W, { thick: .004, from: [.5, 1, 0] })]);
    add('skid', 'frame', [-.22, .13].map(z => bar([[.735, .312, z], [.79, .312, z]], { w: .04, h: .010, r: .003 })).concat([-.26, .13].map(z => bar([[.215, .350, z], [.23, .42, z], [.29, .53, z], [.30, .56, z]], { w: .035, h: .008, r: .003 }))));
    add('skid', 'steel', [[2.46, .20, .478], [2.46, -.20, .478], [2.11, .16, .366], [2.11, -.16, .366], [1.66, .16, .331], [1.66, -.16, .331]].map(([x, z, y]) => bolt([x, y, z], 'y', .010))); }

  /* --- front suspension --- */
  def('armsF', [0, -.30, 0], .62, .86, chassis);
  def('coilovers', [0, .30, 0], .58, .84, chassis);
  def('brakesF', [0, 0, 0], .40, .66, chassis);
  // stabilizer bar in front of the axle, links down to the lower arms
  add('armsF', 'spring', tube([[1.985, .505, -.625], [2.03, .508, -.625], [2.13, .512, -.60], [2.225, .512, -.52], [2.245, .510, -.40], [2.245, .508, 0], [2.245, .510, .40], [2.225, .512, .52], [2.13, .512, .60], [2.03, .508, .625], [1.985, .505, .625]], .0155, 110, 14));
  both('armsF', 'rubber', rbox(.052, .045, .045, .010, [2.245, .510, .43])); both('armsF', 'steel', [bar([[2.21, .535, .43], [2.215, .488, .43], [2.245, .482, .43], [2.275, .488, .43], [2.28, .535, .43]], { w: .035, h: .005, r: .002 }), rbox(.09, .010, .045, .003, [2.245, .537, .43]), rbox(.032, .018, .030, .005, [1.985, .505, .625]), rod([1.985, .515, .648], [1.955, .402, .640], .006, 12), ball(.015, [1.985, .510, .646]), ball(.015, [1.955, .402, .640]), bolt([1.985, .505, .606], 'z', .009)]);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L';
    node('armsF', 'lo' + w, [FX, .47, s * .44]); node('armsF', 'up' + w, [FX, .80, s * .52]); node('armsF', 'kn' + w, [FX, HUB, s * .80]);
    add('armsF', 'cast', [bar([[FX + .205, .435, s * .455, .05, .042], [FX + .165, .418, s * .52, .055, .050], [FX + .105, .385, s * .61, .062, .050], [FX + .045, .352, s * .70, .060, .036], [FX, .338, s * .760, .055, .030]], { r: .012, seg: 24 }), bar([[FX - .205, .435, s * .455, .05, .042], [FX - .165, .418, s * .52, .055, .050], [FX - .105, .385, s * .61, .062, .050], [FX - .045, .352, s * .70, .060, .036], [FX, .338, s * .760, .055, .030]], { r: .012, seg: 24 }),
      bar([[FX + .12, .375, s * .600], [FX, .366, s * .606], [FX - .12, .375, s * .600]], { w: .062, h: .028, r: .010 }), bar([[FX + .16, .400, s * .535], [FX, .392, s * .530], [FX - .16, .400, s * .535]], { w: .022, h: .034, r: .008 }), cyl(.032, .036, .032, 'y', [FX, .336, s * .772], 24), bar([[FX + .085, .375, s * .61], [FX + .108, .385, s * .640]], { w: .04, h: .03 })], 'lo' + w);
    add('armsF', 'steel', [...[-1, 1].flatMap(k => [bush([FX + k * .205, .435, s * .440], 'x', .027, .060), bolt([FX + k * .254, .435, s * .440], 'x', .011)]), cyl(.012, .010, .05, 'y', [FX, .358, s * .772], 14)], 'lo' + w);
    add('armsF', 'rubber', [...[-1, 1].map(k => cyl(.021, .021, .068, 'x', [FX + k * .205, .435, s * .440], 18)), cyl(.018, .028, .014, 'y', [FX, .357, s * .772], 18)], 'lo' + w);
    add('armsF', 'steel', [tube([[FX + .135, .80, s * .532], [FX + .128, .803, s * .575], [FX + .095, .802, s * .632], [FX + .045, .795, s * .672], [FX, .792, s * .682], [FX - .045, .795, s * .672], [FX - .095, .802, s * .632], [FX - .128, .803, s * .575], [FX - .135, .80, s * .532]], .0145, 60, 12), cyl(.026, .026, .026, 'y', [FX, .790, s * .682], 22), ...[-1, 1].flatMap(k => [bush([FX + k * .135, .80, s * .52], 'x', .022, .046), bolt([FX + k * .178, .80, s * .52], 'x', .009)])], 'up' + w);
    add('armsF', 'rubber', [...[-1, 1].map(k => cyl(.016, .016, .054, 'x', [FX + k * .135, .80, s * .52], 16)), cyl(.022, .014, .014, 'y', [FX, .771, s * .682], 18)], 'up' + w);
    add('armsF', 'cast', [bar([[FX, .360, s * .772, .050, .055], [FX + .004, .385, s * .762, .060, .070], [FX - .012, .46, s * .745, .036, .085], [FX - .016, .55, s * .728, .032, .060], [FX - .012, .64, s * .698, .032, .046], [FX - .004, .72, s * .685, .034, .040], [FX, .764, s * .682, .042, .042]], { r: .010, seg: 36 }), lathe([[.050, -.045], [.066, -.040], [.074, .0], [.074, .030], [.050, .032]], 'z', [FX, HUB, s * .760], 32),
      bar([[FX - .03, .44, s * .748], [FX - .09, .465, s * .752], [FX - .125, .50, s * .756]], { w: .030, h: .035 }), bar([[FX - .03, .36, s * .752], [FX - .09, .335, s * .752], [FX - .125, .325, s * .756]], { w: .030, h: .035 }), bar([[FX + .03, .385, s * .752], [FX + .085, .400, s * .728], [FX + .140, .418, s * .712]], { w: .036, h: .030 })], 'kn' + w);
    add('armsF', 'steel', [cyl(.040, .040, .055, 'z', [FX, HUB, s * .800], 28), ...ringOf(4, (c, q) => bolt([FX + c * .062, HUB + q * .062, s * .722], 'z', .008))], 'kn' + w);
    add('armsF', 'black', tube([[FX - .02, .50, s * .725], [FX - .05, .62, s * .66], [FX - .07, .72, s * .62], [FX - .09, .76, s * .53]], .005, 24, 6), 'kn' + w);
    node('coilovers', w, [FX, 1.0, s * .535]);
    const a = [FX, .455, s * .608], b = [FX, .985, s * .525], at = t => [FX, lerp(a[1], b[1], t), lerp(a[2], b[2], t)], tl = Math.atan2(-(b[2] - a[2]), b[1] - a[1]) * -1, on = (g, t) => place(g, at(t), [tl, 0, 0]);
    add('coilovers', 'spring', coil(at(.32), at(.90), .0515, .0072, 6.5, 120), w);
    add('coilovers', 'steel', [rod(at(.05), at(.56), .026, 24), on(lathe([[.030, -.008], [.060, -.006], [.064, .002], [.060, .004], [.030, 0]], 'y', [0, 0, 0], 28), .315), on(cyl(.034, .034, .012, 'y', [0, 0, 0], 22), .57)], w);
    add('coilovers', 'cast', [...[-1, 1].map(k => bar([[FX, .468, s * .606], [FX + k * .034, .452, s * .607], [FX + k * .044, .425, s * .607], [FX + k * .044, .384, s * .606]], { w: .030, h: .016, r: .005 })), ...[-1, 1].map(k => cyl(.011, .011, .035, 'x', [FX + k * .055, .388, s * .606], 14)), on(lathe([[.020, -.026], [.050, -.020], [.063, -.010], [.063, 0], [.045, .012], [.020, .014]], 'y', [0, 0, 0], 30), .945)], w);
    add('coilovers', 'chrome', rod(at(.55), at(.96), .010, 14), w); add('coilovers', 'rubber', on(cyl(.022, .024, .06, 'y', [0, 0, 0], 18), .86), w);
    add('coilovers', 'steel', ringOf(3, (c, q) => bolt([FX + c * .055, 1.0105, s * .525 + q * .055], 'y', .008), .5, .5 + 2 * PI), w);
    node('brakesF', w, [FX, HUB, s * TF]);
    add('brakesF', 'disc', [disc(.175, .098, .034, [FX, HUB, s * .815], 36), hat(.099, .072, s, .815, .861, FX)], w);
    add('brakesF', 'steel', [shield(FX, s, .775, .188, PI + .95, PI * 3 - .72), ...ringOf(6, (c, q) => cyl(.007, .007, .032, 'z', [FX + c * .0675, HUB + q * .0675, s * .872], 10)), cyl(.034, .038, .03, 'z', [FX, HUB, s * .868], 24)], w);
    add('brakesF', 'caliper', caliper(FX, -1, s, .815, .145, .034, .20, true), w);
    add('brakesF', 'black', tube([[FX - .165, .47, s * .752], [FX - .19, .52, s * .72], [FX - .15, .63, s * .67], [FX - .13, .71, s * .60], [FX - .15, .735, s * .50]], .006, 26, 6), w); }
  // two rings with vanes between them
  function disc(ro, ri, t, p, n = 30) { const g = [lathe([[ri, -t / 2], [ro - .002, -t / 2], [ro, -t / 2 + .002], [ro, -t / 6], [ri, -t / 6], [ri, -t / 2]], 'z', p, 56), lathe([[ri, t / 6], [ro, t / 6], [ro, t / 2 - .002], [ro - .002, t / 2], [ri, t / 2], [ri, t / 6]], 'z', p, 56)]; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, r = (ri + ro) / 2; g.push(box((ro - ri) * .95, .005, t / 3, [p[0] + Math.cos(a) * r, p[1] + Math.sin(a) * r, p[2]], [0, 0, a + .18])); } return merge(g); }
  function hat(ro, ri, s, z0, z1, x) { const g = lathe([[ro, 0], [ro - .006, .01], [ro - .010, z1 - z0 - .004], [ro - .016, z1 - z0], [.030, z1 - z0]], 'z', [0, 0, 0], 44); return place(s > 0 ? g : place(g, [0, 0, 0], [0, PI, 0]), [x, HUB, s * z0]); }
  function shield(x, s, z, R, a0, a1) { return shell((u, v) => { const a = lerp(a0, a1, u), r = lerp(.072, R, v); return [x + Math.cos(a) * r, HUB + Math.sin(a) * r, s * (z - .010 * smooth(.35, .5, v) + .022 * smooth(.93, 1, v))]; }, 44, [0, .3, .4, .5, .7, .92, .96, 1], { thick: .0025, from: [x, HUB, s * 2] }); }
  // floating caliper: piston body inside, bridge over the disc, fingers outside, bracket behind. k = side of the axle
  function caliper(x, k, s, z, r, t, H, twin) { const c = x + k * r, a = k * -.12, y = HUB + .035, g = [rbox(.082, H * .86, .046, .014, [c, y, s * (z - t / 2 - .037)]), rbox(.060, H * .70, .024, .008, [c + k * .002, y, s * (z + t / 2 + .024)]), ...[-1, 1].map(q => rbox(.034, .030, t + .085, .008, [c + k * .048, y + q * H * .28, s * (z - .004)])), rbox(.024, H * .40, t + .06, .006, [c + k * .050, y, s * z]),
      ...(twin ? [-.044, .044] : [0]).map(q => cyl(.030, .033, .032, 'z', [c + k * -.002, y + q, s * (z - t / 2 - .062)], 22)), ...[-1, 1].flatMap(q => [bar([[c - k * .005, y + q * H * .5, s * (z - t / 2 - .030)], [c - k * .005, y + q * H * .52, s * z], [c - k * .005, y + q * H * .5, s * (z + t / 2 + .022)]], { w: .034, h: .018, r: .005 }), cyl(.010, .010, .055, 'z', [c + k * .022, y + q * H * .47, s * (z - t / 2 - .046)], 12)]), ...[-1, 1].map(q => box(.055, H * .62, .008, [c - k * .01, y, s * (z + q * (t / 2 + .006))]))];
    return g.map(q => { q.translate(-x, -HUB, 0); return place(q, [x, HUB, 0], [0, 0, a]); }); }

  /* --- electric steering rack --- */
  def('steering', [.35, -.45, 0], .56, .82, chassis);
  add('steering', 'alu', [cyl(.026, .026, .66, 'z', [2.07, .480, 0], 24), cyl(.036, .036, .14, 'z', [2.07, .480, .215], 26), cyl(.034, .034, .09, 'z', [2.07, .480, -.265], 24), rbox(.075, .070, .08, .016, [2.068, .505, -.265]), rbox(.085, .055, .10, .015, [2.115, .487, .16]), ...[-.16, .285].map(z => rbox(.07, .034, .045, .010, [2.085, .452, z]))]);
  add('steering', 'black', [cyl(.039, .039, .13, 'z', [2.135, .490, .045], 26), rbox(.06, .035, .09, .008, [2.137, .528, .045]), tube([[2.14, .545, .06], [2.16, .60, .15], [2.12, .66, .33], [2.05, .74, .395]], .007, 26, 6)]);
  add('steering', 'steel', [rod([2.055, .53, -.275], [2.02, .60, -.355], .010, 14), rod([2.02, .60, -.355], [1.96, .655, -.402], .009, 14), rod([1.96, .655, -.402], [1.25, .905, -.415], .0105, 14), ball(.018, [1.96, .655, -.402]), ball(.018, [2.02, .60, -.355])]); // column shaft: route estimated
  both('steering', 'steel', [rod([2.07, .480, .40], [2.035, .455, .60], .0085, 14), rod([2.035, .455, .60], [1.995, .432, .700], .011, 14), cyl(.015, .015, .022, 'x', [2.035, .455, .60], 6), ball(.019, [1.990, .430, .712]), cyl(.009, .009, .04, 'y', [1.990, .424, .712], 12)]);
  both('steering', 'rubber', Array.from({ length: 7 }, (_, i) => lathe([[.024 - i * .0018, -.006], [.033 - i * .0022, 0], [.024 - i * .0018, .006]], 'z', [2.07 - i * .0006, .480 - i * .0008, .335 + i * .0115], 22)));

  /* --- leaf springs: main leaf with eyes plus shorter leaves, clips, shackle behind. Length and camber estimated --- */
  def('leaf', [-.05, -.40, 0], .52, .80, chassis);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L', z = s * .585; node('leaf', w, [RX, .60, s * .52]);
    const cy = x => x > 0 ? .096 * (x / .647) ** 1.8 : .125 * (-x / .775) ** 1.8;
    const L = (x0, x1, y0, th) => bar(Array.from({ length: 13 }, (_, i) => { const x = lerp(x0, x1, i / 12); return [RX + x, y0 + cy(x), z, .065, th]; }), { r: .002, seg: 30 });
    add('leaf', 'spring', [L(.640, -.768, .489, .0125), L(.52, -.62, .4765, .0115), L(.36, -.42, .465, .011), ...[[.647, .096], [-.775, .125]].map(([x, y]) => lathe([[.015, -.0325], [.024, -.0325], [.024, .0325], [.015, .0325], [.015, -.0325]], 'z', [RX + x, .489 + y, z], 24)),
      ...[-1, 1].map(k => bar([[RX - .775, .614, z + k * .039], [RX - .795, .66, z + k * .039], [RX - .808, .705, z + k * .039]], { w: .007, h: .036, r: .003 }))], w);
    add('leaf', 'rubber', [cyl(.0155, .0155, .069, 'z', [RX + .647, .585, z], 18), cyl(.0155, .0155, .069, 'z', [RX - .775, .614, z], 18), cyl(.0155, .0155, .066, 'z', [RX - .808, .705, z], 18)], w);
    add('leaf', 'steel', [rbox(.125, .014, .088, .004, [RX, .503, z]), ...[-.042, .042].flatMap(x => [tube([[RX + x, .345, z - .043], [RX + x, .47, z - .043], [RX + x, .508, z - .036], [RX + x, .518, z], [RX + x, .508, z + .036], [RX + x, .47, z + .043], [RX + x, .345, z + .043]], .0062, 30, 10), ...[-1, 1].map(k => cyl(.011, .011, .012, 'y', [RX + x, .352, z + k * .043], 6))]), rbox(.125, .014, .112, .004, [RX, .361, z]),
      ...[.40, .24, -.30, -.48].map(x => box(.026, (Math.abs(x) > .37 ? .032 : .045), .074, [RX + x, (Math.abs(x) > .37 ? .483 : .477) + cy(x), z], [0, 0, x > 0 ? .22 : -.2])), cyl(.010, .010, .09, 'z', [RX - .775, .614, z], 6), cyl(.010, .010, .09, 'z', [RX - .808, .705, z], 6), cyl(.009, .009, .10, 'z', [RX + .647, .585, z], 6)], w); }
  // shocks are staggered: right one leans ahead of the axle, left one behind
  def('shocksR', [0, .05, 0], .54, .82, chassis);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L', d = s; node('shocksR', w, [RX + d * .24, .80, s * .40]);
    const a = [RX + d * .105, .352, s * .430], b = [RX + d * .205, .775, s * .368], at = t => a.map((v, i) => lerp(v, b[i], t));
    add('shocksR', 'steel', [rod(at(.05), at(.56), .0235, 24), cyl(.017, .017, .04, 'z', a, 18), cyl(.017, .017, .036, 'z', b, 18), cyl(.008, .008, .075, 'z', a, 6), cyl(.008, .008, .06, 'z', b, 6)], w);
    add('shocksR', 'black', [rod(at(.50), at(.93), .0285, 24)], w); add('shocksR', 'chrome', rod(at(.5), at(.97), .008, 12), w); }
  def('brakesR', [0, 0, 0], .42, .68, chassis);
  for (const s of [-1, 1]) { const w = s > 0 ? 'R' : 'L'; node('brakesR', w, [RX, HUB, s * TR]);
    add('brakesR', 'disc', [disc(.168, .112, .020, [RX, HUB, s * .815], 36), hat(.113, .085, s, .812, .866, RX)], w);
    add('brakesR', 'steel', [shield(RX, s, .786, .180, .72, 2 * PI - .92), ...ringOf(6, (c, q) => cyl(.007, .007, .032, 'z', [RX + c * .0675, HUB + q * .0675, s * .876], 10)), cyl(.034, .038, .03, 'z', [RX, HUB, s * .872], 24)], w);
    add('brakesR', 'caliper', caliper(RX, 1, s, .815, .145, .020, .165, false), w);
    add('brakesR', 'black', [rbox(.055, .075, .050, .012, [RX + .150, HUB + .010, s * .724]), cyl(.024, .024, .055, 'z', [RX + .15, HUB + .045, s * .726], 18)], w); } // parking brake motor

  /* --- tank, left side between rail and shaft --- */
  def('tank', [-.05, -.62, -.0], .30, .58, chassis);
  { const z = -.335; add('tank', 'black', [rbox(.62, .205, .385, .045, [-.10, .432, z], [0, 0, 0], 4), rbox(.60, .185, .36, .045, [-.62, .438, z - .005], [0, 0, 0], 4), rbox(.12, .12, .28, .035, [.23, .420, z], [0, 0, 0], 4), ...[-.02, -.30, -.52, -.80].map(x => rbox(.030, .195, .33, .014, [x, .425, z])), cyl(.075, .075, .010, 'y', [-.50, .532, z], 30)]);
    add('tank', 'gloss', [torus(.072, .006, [-.50, .536, z], [PI / 2, 0, 0], 8, 30)]);
    add('tank', 'steel', [.08, -.68].flatMap(x => [bar([[x, .555, z + .215], [x, .50, z + .203], [x, .36, z + .200], [x, .322, z + .165], [x, .320, z], [x, .322, z - .165], [x, .36, z - .200], [x, .47, z - .212], [x, .500, z - .222]], { w: .045, h: .005, r: .002, seg: 40 }), bolt([x, .318, z + .12], 'y', .008)]));
    both('tank', 'steel', []); add('tank', 'frame', [.08, -.68].map(x => bar([[x, .575, -.56], [x, .575, -.30], [x, .565, -.115]], { w: .045, h: .014, r: .004 })));
    add('tank', 'rubber', [tube([[-.88, .490, -.36], [-.98, .492, -.40], [-1.10, .494, -.42], [-1.19, .54, -.425], [-1.225, .66, -.43], [-1.235, .755, -.47], [-1.275, .782, -.58], [-1.315, .782, -.76], [-1.338, .82, -.870], [-1.343, .95, -.905], [-1.343, 1.10, -.92]], .026, 70, 14)]);
    add('tank', 'black', tube([[-.80, .53, -.34], [-.98, .532, -.44], [-1.12, .535, -.45], [-1.20, .57, -.45], [-1.265, .70, -.41], [-1.285, .775, -.46], [-1.32, .79, -.56], [-1.355, .795, -.76], [-1.378, .84, -.875], [-1.375, 1.06, -.912]], .008, 60, 6)); }

  /* --- spare wheel, its winch and the hitch --- */
  def('spare', [-.15, -.80, 0], .24, .52, chassis); node('spare', 'w', [-2.37, .565, 0]);
  add('spare', 'rubber', place(tyre(.375, .20, false), [-2.37, .565, 0], [PI / 2, 0, 0]), 'w');
  add('spare', 'steel', [place(lathe([[.236, -.09], [.225, -.082], [.205, -.06], [.200, .02], [.17, .045], [.12, .030], [.10, .048], [.045, .050]], 'z', [0, 0, 0], 48), [-2.37, .565, 0], [PI / 2, 0, 0]), place(lathe([[.045, .046], [.10, .044], [.12, .026], [.17, .041], [.196, .02], [.201, -.06], [.222, -.086], [.236, -.09]], 'z', [0, 0, 0], 48), [-2.37, .565, 0], [PI / 2, 0, 0]), rbox(.05, .012, .15, .004, [-2.37, .517, 0]), rod([-2.37, .515, 0], [-2.37, .725, 0], .005, 10)], 'w');
  add('spare', 'frame', [bar([[-2.21, .690, 0], [-2.30, .694, 0], [-2.56, .694, 0], [-2.66, .682, 0]], { w: .17, h: .010, r: .003 }), ...[-1, 1].map(k => bar([[-2.20, .700, k * .10], [-2.42, .702, k * .085], [-2.665, .690, k * .10]], { w: .020, h: .026, r: .004 }))]);
  add('spare', 'cast', [cyl(.048, .052, .045, 'y', [-2.37, .722, 0], 26), rbox(.09, .035, .05, .010, [-2.42, .722, .02])]); add('spare', 'steel', rod([-2.42, .720, .02], [-2.86, .655, .10], .008, 10));
  def('hitch', [-.55, -.30, 0], .22, .48, chassis);
  add('hitch', 'frame', [cyl(.036, .036, .98, 'z', [-2.885, .565, 0], 28), bar([[-2.80, .475, 0], [-3.055, .475, 0]], { w: .066, h: .066, r: .008 }), slab([[-.085, .575], [.085, .575], [.045, .44], [-.045, .44]], -2.950, -2.84, .004), rbox(.032, .084, .084, .008, [-3.062, .475, 0]),
    ...[-1, 1].flatMap(s => [bar([[-2.70, .69, s * .497], [-2.80, .67, s * .497], [-2.885, .585, s * .497]], { w: .012, h: .13, r: .004 }), rbox(.09, .012, .055, .004, [-2.965, .438, s * .062])])]);
  add('hitch', 'black', [box(.004, .051, .051, [-3.079, .475, 0]), rbox(.03, .055, .075, .008, [-3.045, .505, .135]), bar([[-2.90, .54, .10], [-3.035, .515, .13]], { w: .05, h: .006, r: .002 })]);
  add('hitch', 'steel', [...[-1, 1].flatMap(s => [-2.72, -2.79].map(x => bolt([x, .70, s * .507], 'z', .011))), ...[-1, 1].map(s => torus(.017, .006, [-3.0, .432, s * .074], [PI / 2, 0, 0], 8, 20))]);
}
