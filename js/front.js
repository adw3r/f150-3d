// Hood, fenders, grille, headlamps, front bumper
import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, torus, lathe, tube, rod, coil, beam, extrude, f150, merge, mirrorZ, place, clamp, lerp, smooth } from './geo.js';
import { FX, RX, CAB, FLOOR, ARW, ARB, ARH, ARN, arch, planX, planB, planZ, halfW, sideN, fp, fpN, skin, skinN, ls, sOf, zOf, pchip, roundPoly, inset, densify, lampMain, lampLoop, cutLoop, archStops, crispY, VR, hoodP, hoodEdge, XS, lipY, flare } from './surf.js';

export function buildFront(c) {
  const { def, node, add, both, parts, chassis } = c;
  const lin = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)), H = Math.PI / 2;
  const norm = (x, y, z, s) => sideN(s, x, y);

  /* hood */
  def('hood', [.25, 1.25, 0], .02, .30); node('hood', 'hinge', [1.55, 1.40, 0]);
  const hv = [-1, -.99, -.975, -.95, -.92, -.89, -.86, -.83, -.80, -.77, -.74, -.71, -.68, -.65, -.61, -.56, -.50, -.45, -.41, -.38, -.35, -.32, -.29, -.25, -.12, 0], HV = [...hv, ...hv.slice(0, -1).reverse().map(x => -x)].map(x => (x + 1) / 2);
  const HU = [0, .02, .05, .08, .12, .16, .2, .26, .32, .4, .5, .6, .7, .76, .80, .84, .87, .89, .91, .925, .938, .95, .96, .969, .977, .984, .990, .994, .997, .999, 1];
  add('hood', 'paint', shell((u, v) => hoodP(u, v * 2 - 1), HU, HV, { thick: .016, from: [2, 0, 0] }), 'hinge');
  // folded lower edge of the lip
  add('hood', 'paint', shell((u, v) => { const z = lerp(-.780, .780, u), a = Math.abs(z); return fp(z < 0 ? -1 : 1, a, lipY(a) - .001 - .002 * v, -.030 * v); }, 60, 2, { thick: .003, from: [2, 2, 0] }), 'hinge');
  add('hood', 'black', shell((u, v) => { const p = hoodP(lerp(.10, .84, u), (v * 2 - 1) * .80); p[1] -= .045; return p; }, 6, 8, { thick: .012, from: [2, 0, 0] }), 'hinge');

  /* fenders: one skin from the wheel opening round the corner to the inner edge of the lamp */
  const Z0 = .674;                                                   // where the chin takes over
  for (const s of [-1, 1]) {
    const id = s < 0 ? 'fenderL' : 'fenderR'; def(id, [.12, .05, s * .95], .06, .36);
    const X0 = planX(Z0, .79), xs = [...lin(X0, 2.42, 14), ...lin(2.405, 2.345, 4), ...archStops(1.202, 2.325, FX, .035)], x9 = xs[xs.length - 1], US = xs.map(x => (x - xs[0]) / (x9 - xs[0]));
    const vv = [...VR.map(v => v * .70), .715, .73, .75, .77, .79, .82, .85, .88, .91, .94, .97, 1], floorY = x => Math.max(x > 2.30 ? .742 : .462, arch(x, FX));
    const f = (u, v) => {
      const x = lerp(xs[0], x9, u), e = hoodEdge(clamp(x, 1.425, XS)), front = x > XS, yE = front ? 1.183 : e[1] - .003, zE = front ? 0 : Math.abs(e[2]) + .004, r = front ? .004 : lerp(.012, .085, smooth(XS, 2.15, x)), yS = yE - r, bot = floorY(x);
      if (v <= .70) return skin(s, x, x > 2.2 ? lerp(bot, yS, v / .70) : crispY(bot, yS, v / .70, x));
      const a = (v - .70) / .30 * H, zs = halfW(x, yS), zt = front ? halfW(x, yE) : Math.min(zE, zs - .001);
      return [x, yS + r * Math.sin(a), s * (zt + (zs - zt) * Math.max(0, Math.cos(a)) ** .9)];
    };
    const skinG = shell(f, US, vv, { thick: .012, from: [1.8, .9, 0], nrm: (u, v) => v > .701 ? null : sideN(s, lerp(xs[0], x9, u), f(u, v)[1]) });
    const cutter = inset(lampMain, -.0035).map(([a, y]) => [zOf(a), y]).map(([z, y]) => { const p = fp(1, z, y); return [p[2], p[1]]; });
    cutter.forEach(p => { if (p[0] < .69) p[0] = .60; });            // open towards the grille
    add(id, 'paint', cutLoop(skinG, cutter));
    { const A = densify(inset(lampMain, -.0035), .02), n = A.length; add(id, 'paint', shell((u, v) => { const q = A[Math.round(u * n) % n]; return ls(s, q[0], q[1], -.024 * v); }, n, 1, { thick: .002, from: ls(s, sOf(.8), 1.0, -.02), open: true })); }
    add(id, 'paint', flare(FX, s, 1.206, 2.450));
    const vent = (y0, y1, a0, a1, b0, b1, off) => shell((u, v) => { const y = lerp(y0, y1, v), x = lerp(lerp(a0, b0, v), lerp(a1, b1, v), u); return [x, y, s * (halfW(x, y) + off)]; }, 4, 6, { thick: .012, from: [1.3, 1, 0] });
    add(id, 'gloss', [vent(1.10, 1.225, 1.300, 1.425, 1.262, 1.430, .006), vent(.965, 1.10, 1.285, 1.330, 1.340, 1.415, .006)]);
    add(id, 'letters', place(f150(.006), s > 0 ? [1.275, 1.150, halfW(1.35, 1.17) + .007] : [1.42, 1.150, -halfW(1.35, 1.17) - .007], [0, s > 0 ? 0 : Math.PI, 0], [.046, .040, 1]));
  }

  /* grille, XL: black surround, inner loop, slotted back, ribbed side panels */
  const sg = z => z < 0 ? -1 : 1, zp = (z, y, off, plan) => fp(sg(z), Math.abs(z), y, off, plan);
  // surface between two outlines that share their point count
  const pairLoop = (A, B, prof, plan, step = .03) => { const a = [], b = []; A.forEach((p, i) => { const j = (i + 1) % A.length, q = A[j], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / step)); for (let k = 0; k < n; k++) { a.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); b.push([lerp(B[i][0], B[j][0], k / n), lerp(B[i][1], B[j][1], k / n)]); } });
    const N = a.length, m = prof.length - 1; return shell((u, v) => { const i = Math.round(u * N) % N, j = Math.round(v * m); return zp(lerp(a[i][0], b[i][0], prof[j][0]), lerp(a[i][1], b[i][1], prof[j][0]), prof[j][1], plan); }, N, m, { from: [1.5, 1, 0], open: true }); };
  // section of a bar: deep outer side, round shoulder, flat face, round shoulder, deep inner wall
  const bar = (h, d0, d1, r0, r1, R) => { const p = [[0, -d0]], n = 7; for (let i = 0; i <= n; i++) { const a = i / n * H; p.push([r0 * (1 - Math.cos(a)), h - R * (1 - Math.sin(a))]); } for (let i = n; i >= 0; i--) { const a = i / n * H; p.push([1 - r1 * (1 - Math.cos(a)), h - R * (1 - Math.sin(a))]); } p.push([1, -d1]); return p; };
  const flat = (z0, z1, y0, y1, off, nz = 12, ny = 2, th = .012, plan) => shell((u, v) => { const y = lerp(y0, y1, v), a = typeof z0 === 'function' ? z0(y) : z0, b = typeof z1 === 'function' ? z1(y) : z1; return zp(lerp(a, b, u), y, typeof off === 'function' ? off(u, v) : off, plan); }, nz, ny, { thick: th, from: [1.5, 1, 0] });
  const pad = (s, z0, z1, y0, y1, off, h, r = .008, plan) => { const n = 6, st = []; for (let i = 0; i <= n; i++) st.push(.5 * (1 - Math.cos(i / n * H)) * .36); const T = [...st, .3, .5, .7, ...st.map(x => 1 - x).reverse()].filter((x, i, a) => !i || x - a[i - 1] > 1e-4);
    return shell((u, v) => { const y = lerp(y0, y1, v), a = typeof z0 === 'function' ? z0(y) : z0, b = typeof z1 === 'function' ? z1(y) : z1, w = Math.abs(b - a), hh = Math.abs(y1 - y0), du = Math.min(u, 1 - u) * w, dv = Math.min(v, 1 - v) * hh, q = t => t >= r ? 0 : 1 - Math.sqrt(1 - ((r - t) / r) ** 2); return fp(s, lerp(a, b, u), y, off - h * Math.min(1, Math.hypot(q(du), q(dv))), plan); }, T, T, { thick: .004, from: [1.5, 1, 0], open: true }); };

  def('grille', [.95, .05, 0], .0, .26);
  {
    const oct = (t, yt, w, yu, yl, b, yb, r) => roundPoly([[-t, yt], [t, yt], [w, yu], [w, yl], [b, yb], [-b, yb], [-w, yl], [-w, yu]], r, 8);
    const O = oct(.492, 1.232, .592, 1.158, .925, .478, .826, .046), I = oct(.452, 1.172, .546, 1.106, .950, .458, .884, .034);
    add('grille', 'plastic', pairLoop(O, I, bar(.024, .050, .058, .22, .16, .016)));
    const O2 = oct(.470, 1.112, .506, 1.074, .985, .470, .946, .040), I2 = oct(.446, 1.079, .470, 1.056, 1.003, .446, .980, .026);
    add('grille', 'plastic', pairLoop(O2, I2, bar(.014, .058, .058, .30, .26, .011)));
    add('grille', 'black', flat(-.60, .60, .850, 1.215, -.062, 30, 4));
    // back plate: slotted bars and thin uprights
    const SL = [];
    for (const [y, mid] of [[1.141, 1], [1.029, 0], [.913, 1]]) for (const z of [-.382, -.18, 0, .18, .382]) { if (!z && !mid) continue; const w = .073, k = .046; SL.push(pairLoop(roundPoly([[z - w, y + .013], [z + w, y + .013], [z + w, y - .013], [z - w, y - .013]], .012, 5), roundPoly([[z - k, y + .0045], [z + k, y + .0045], [z + k, y - .0045], [z - k, y - .0045]], .0042, 5), [[0, -.056], [.08, -.040], [.3, -.036], [.75, -.036], [.95, -.040], [1, -.052]])); }
    for (const [y] of [[1.141], [1.029], [.913]]) SL.push(flat(-.54, .54, y - .004, y + .004, -.050, 30, 1, .012));
    for (const z of [-.422, -.344, -.22, -.142, -.018, .018, .142, .22, .344, .422]) SL.push(flat(z - .0025, z + .0025, .875, 1.18, -.053, 1, 4, .01));
    add('grille', 'plastic', SL);
    // name plate in place of the maker's badge
    add('grille', 'plastic', pad(1, -.132, .132, .972, 1.086, .024, .024, .040));
    add('grille', 'letters', place(f150(.004), [planX(0, 1.03) + .0235, 1.006, .098], [0, H, 0], [.064, .046, 1]));
    for (const s of [-1, 1]) {
      const a = .560, b = .6735; // panel with a proud middle rib that carries the split bar out to the lamp
      add('grille', 'plastic', shell((u, v) => { const z = lerp(a, b, u), y = lerp(.832, 1.143, v), g = c0 => Math.exp(-(((y - c0) / .0028) ** 2)), m = smooth(1.000, 1.006, y) * (1 - smooth(1.052, 1.058, y)); return fp(s, z, y, -.004 + .008 * m - .007 * (g(1.003) + g(1.055)) - .004 * (g(.978) + g(1.080))); }, 8, [0, .02, .2, .4, .45, .46, .468, .475, .49, .52, .53, .537, .545, .555, .565, .58, .62, .66, .69, .70, .705, .712, .72, .73, .76, .785, .79, .797, .805, .815, .9, .98, 1], { thick: .02, from: [1.5, 1, 0] }));
      add('grille', 'plastic', pad(s, .552, .602, 1.000, 1.058, .016, .014, .012)); // where the rib meets the surround
    }
    // painted chin: the same skin as the fenders, foot of the surround above, bumper below
    const top = z => .820, bot = z => lerp(.794, .742, smooth(.44, .585, Math.abs(z)));
    const cz = lin(0, 1, 60), cv = [0, .04, .1, .25, .45, .65, .85, 1];
    add('grille', 'paint', shell((u, v) => { const z = lerp(-Z0, Z0, u), a = Math.abs(z), y = lerp(bot(z), lerp(top(z), .829, smooth(.50, .60, a)), v); const zz = planZ(planX(Z0, .79), y); return fp(sg(z), a / Z0 * zz, y); }, cz, cv, { thick: .014, from: [1.5, 1, 0], nrm: (u, v) => { const z = lerp(-Z0, Z0, u), a = Math.abs(z), y = lerp(bot(z), lerp(.820, .829, smooth(.50, .60, a)), v); return fpN(sg(z), a / Z0 * planZ(planX(Z0, .79), y), y); } }));
  }

  /* headlamps, halogen */
  def('lightsF', [.80, 0, 0], .0, .24);
  for (const s of [-1, 1]) {
    const L0 = densify(lampMain, .012);
    const edges = (d => { const c = {}; return (y, d) => { const B = c[d] ||= lampLoop(d); let lo = 9, hi = -9; B.forEach((p, i) => { const q = B[(i + 1) % B.length]; if ((p[1] <= y) === (q[1] <= y)) return; const z = lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])); lo = Math.min(lo, z); hi = Math.max(hi, z); }); return [lo, hi]; }; })();
    const Y0 = .829, Y1 = 1.179, rows = [0, .004, .012, .025, .045, .07, .10, .14, .2, .3, .4, .5, .6, .7, .8, .86, .90, .93, .955, .975, .988, .996, 1];
    const fill = (d, off, th = .004) => shell((u, v) => { const y = lerp(Y0 + d + .0012, Y1 - d - 1e-4, v), [a, b] = edges(clamp(y, Y0 + d + .0102, Y1 - d - 1e-4), d); return ls(s, lerp(a, b, u), y, typeof off === 'function' ? off(u, v, lerp(a, b, u), y) : off); }, 36, rows, { thick: th, from: [1.6, 1, 0] });
    const ring = (d0, d1, prof, mat, L = null) => { const f = L || (d => lampLoop(d)), A0 = f(d0), B0 = f(d1), A = [], B = []; A0.forEach((p, i) => { const j = (i + 1) % A0.length, q = A0[j], n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / .015)); for (let k = 0; k < n; k++) { A.push([lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)]); B.push([lerp(B0[i][0], B0[j][0], k / n), lerp(B0[i][1], B0[j][1], k / n)]); } }); const n = A.length, m = prof.length - 1;
      add('lightsF', mat, shell((u, v) => { const i = Math.round(u * n) % n, j = Math.round(v * m); return ls(s, lerp(A[i][0], B[i][0], prof[j][0]), lerp(A[i][1], B[i][1], prof[j][0]), prof[j][1]); }, n, m, { from: [1.5, 1, 0], open: true })); };
    const S = z => sOf(z);
    add('lightsF', 'housing', fill(.003, -.052));
    // bowls: frame, then a squared-off reflector with a flat step at the back
    const quad = (z0, z1a, z1b, y0, y1, r) => roundPoly([[S(z0), y0], [S(z1a), y0], [S(z1b), y1], [S(z0), y1]], r, 6);
    const bowl = (Q, dep) => { const cen = [Q.reduce((t, p) => t + p[0], 0) / Q.length, Q.reduce((t, p) => t + p[1], 0) / Q.length], A = densify(Q, .008), n = A.length, K = [[1, .001], [.985, .0015], [.965, -.002], [.95, -.06], [.93, -.25], [.90, -.50], [.85, -.74], [.76, -.90], [.60, -.98], [.4, -1], [.2, -1], [.002, -1]];
      return shell((u, v) => { const p = A[Math.round(u * n) % n], [k, h] = K[Math.round(v * (K.length - 1))]; return ls(s, lerp(cen[0], p[0], k), lerp(cen[1], p[1], k), -.010 + (h > -.1 ? h : h * dep)); }, n, K.length - 1, { thick: .002, from: [1.4, 1, 0], open: true }); };
    const U = quad(.692, .864, .868, 1.029, 1.143, .016), D = quad(.692, .846, .862, .843, .968, .016);
    add('lightsF', 'reflector', [bowl(U, .040), bowl(D, .040)]);
    // faceted back of each bowl, bulb with its shield
    for (const [Q, zb] of [[U, .782], [D, .772]]) { const y0 = Math.min(...Q.map(p => p[1])), y1 = Math.max(...Q.map(p => p[1])), ed = y => { let lo = 9, hi = -9; Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length]; if ((p[1] <= y) === (q[1] <= y)) return; const z = lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])); lo = Math.min(lo, z); hi = Math.max(hi, z); }); return [lo, hi]; }, n = 14;
      add('lightsF', 'reflector', shell((u, v) => { const y = lerp(y0, y1, .09 + .82 * v), [p, q] = ed(clamp(y, y0 + .02, y1 - .02)), k = lerp(.07, .93, u), side2 = (k - .5) * 2, i = Math.floor(u * n * .9999), t = u * n - i; return ls(s, lerp(p, q, k), y, -.046 + .030 * side2 * side2 + .010 * (v * 2 - 1) ** 2 + .0045 * (i % 2 ? t : 1 - t)); }, lin(0, 1, n * 2).flatMap((x, i, A) => i % 2 || !i || i === A.length - 1 ? [x] : [x - .0005, x + .0005]), 6, { thick: .002, from: [1.4, 1, 0], open: true }));
      const yb = (y0 + y1) / 2 + .004, p0 = ls(s, sOf(zb), yb, -.040), p1 = ls(s, sOf(zb), yb, -.012), p2 = ls(s, sOf(zb), yb, -.006);
      add('lightsF', 'chrome', rod(p0, p1, .017, 20)); add('lightsF', 'lamp', ball(.0125, p2, [.6, 1, 1])); add('lightsF', 'chrome', rbox(.012, .006, .060, .002, ls(s, sOf(zb), yb - .022, -.020), [0, -s * .5, 0])); }
    // plates between the bowls: the bezel itself
    { const g = fill(.003, -.012, .002); const cut = [U, D].reduce((m, Q) => { const c2 = Q.map(([a, y]) => { const p = ls(1, a, y, -.012); return [p[2], p[1]]; }); return cutLoop(m, c2); }, g); add('lightsF', 'housing', cut); }
    // amber turn signal band
    add('lightsF', 'amber', shell((u, v) => { const y = lerp(.975, 1.022, v); return ls(s, lerp(S(.684), S(.861), u), y, -.009 + .004 * Math.sin(v * Math.PI) + .0010 * Math.sin(u * 90)); }, 90, 6, { thick: .004, from: [1.5, 1, 0] }));
    // light guide: a wide white band along the top, round the corner and down the outer side
    { const path = [[S(.600), 1.1635], [S(.70), 1.1635], [S(.80), 1.1635], [S(.862), 1.1625], [S(.882), 1.152], [S(.8905), 1.125], [S(.8895), 1.08], [S(.885), 1.02], [S(.877), .95], [S(.866), .885], [S(.856), .852]], cv = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal'), w = t => lerp(.0065, .0125, smooth(.42, .60, t));
      add('lightsF', 'guide', shell((u, v) => { const p = cv.getPoint(u), t = cv.getTangent(u), k = v * 2 - 1, h = w(u); return ls(s, p.x - t.y * k * h, p.y + t.x * k * h, -.010 + .006 * Math.sqrt(1 - k * k * .98)); }, 70, 8, { thick: .003, from: [1.5, 1, 0] })); }
    // amber side marker, on the flank
    add('lightsF', 'amber', shell((u, v) => { const y = lerp(.978, 1.136, v), t = (y - .978) / .158, back = lerp(.228, .276, t ** .75), front = lerp(.196, .236, t ** .8), x = 2.560 - lerp(front, back, u), z = halfW(x, y); return fp(s, z, y, -.006 + .003 * Math.sin(u * Math.PI)); }, 8, 12, { thick: .003, from: [1.5, 1, 0] }));
    // wing over the grille panel
    { const W = roundPoly([[S(.553), 1.178], [S(.600), 1.146], [S(.680), 1.144], [S(.680), 1.179]], [.004, .02, .002, .002], 6), wing = (Q, off, th) => { const ys = Q.map(p => p[1]), a0 = Math.min(...ys), a1 = Math.max(...ys), at = y => { let lo = 9, hi = -9; Q.forEach((p, i) => { const q = Q[(i + 1) % Q.length]; if ((p[1] <= y) === (q[1] <= y)) return; const z = lerp(p[0], q[0], (y - p[1]) / (q[1] - p[1])); lo = Math.min(lo, z); hi = Math.max(hi, z); }); return [lo, hi]; }; return shell((u, v) => { const y = lerp(a0 + 1e-4, a1 - 1e-4, v), [a, b] = at(y); return ls(s, lerp(a, b, u), y, off); }, 14, 8, { thick: th, from: [1.5, 1, 0] }); };
      add('lightsF', 'gloss', wing(W.map(([a, y]) => [a - .001, y - .003]), -.001, .010)); add('lightsF', 'housing', wing(W.map(([a, y], i, A) => [a + .004, lerp(1.1625, y, .82)]), .003, .006)); }
    add('lightsF', 'lens', fill(.001, u => .0015 + .003 * (1 - (u * 2 - 1) ** 8), .002));
    ring(-.0030, .0035, [[0, -.020], [.15, -.004], [.5, .0002], [.9, -.001], [1, -.010]], 'black');
  }

  /* front bumper, XL: moulded black, stepped ends, trapezoid air slots */
  def('bumperF', [1.15, -.12, 0], .0, .28);
  {
    const yR = z => { z = Math.abs(z); return lerp(lerp(.786, .628, smooth(.470, .630, z)), .729, smooth(.835, .900, z)); }; // ridge
    const ZM = .984, bz = [0, .10, .20, .30, .38, .44, .47, .49, .51, .53, .55, .57, .59, .61, .63, .65, .70, .75, .79, .82, .835, .85, .865, .88, .895, .91, .925, .94, .95, .96, .968, .975, .980, ZM], us = [...bz.slice(1).reverse().map(z => -z), ...bz].map(z => (z / ZM + 1) / 2);
    const arcs = (y, r, a0, a1, o, n = 7) => Array.from({ length: n }, (_, i) => { const a = lerp(a0, a1, i / (n - 1)); return [y + r * Math.sin(a), o - r * (1 - Math.cos(a))]; });
    const low = y => -.030 * smooth(.62, .50, y);                    // the face tucks back towards the foot
    const face = prof => shell((u, v) => { const z = (u * 2 - 1) * ZM, q = prof(z), [y, o] = q[Math.round(v * (q.length - 1))]; return zp(z, y, o, planB); }, us, prof(0).length - 1, { thick: .010, from: [1.5, .7, 0] });
    add('bumperF', 'bumper', face(z => { const t = yR(z), m = [.548, .575, .60, .62].map(y => Math.min(y, lerp(.548, t - .050, (y - .548) / .10))); return [[.505, -.110], [.512, -.050], ...arcs(.533, .016, -H, 0, low(.53)), ...m.map(y => [y, low(y)]), [t - .046, low(t - .02)], [t - .040, .004], [t - .034, .0095], [t - .026, .0115], [t - .018, .0105], [t - .010, .006], [t - .004, -.001], [t, -.012], [t, -.034], [t - .002, -.075]]; }));
    // recessed panel between the step and the fender, and the gap behind the middle
    for (const s of [-1, 1]) add('bumperF', 'plastic', [flat(z => .47 * s, () => .955 * s, .590, .737, -.046, 30, 3, .012, planB), pad(s, y => lerp(.690, .600, (y - .650) / .066), y => lerp(.822, .858, (y - .650) / .066), .654, .716, -.039, .006, .010, planB)]);
    add('bumperF', 'black', flat(-.56, .56, .700, .800, -.060, 40, 2, .015, planB));
    // lower valance
    add('bumperF', 'plastic', shell((u, v) => { const z = lerp(-.955, .955, u), P = [[.515, -.050], [.490, -.040], [.455, -.052], [.435, -.074], [.40, -.090], [.352, -.105], [.342, -.120], [.342, -.18]], [y, o] = P[Math.round(v * 7)], up = .030 * smooth(.60, .95, Math.abs(z)) * (y < .45 ? 1 : 0); return zp(z, y + up, o, planB); }, lin(0, 1, 60), 7, { thick: .010, from: [1.5, .7, 0] }));
    for (const s of [-1, 1]) {
      const zo = y => lerp(.525, .432, clamp((y - .552) / .108)), A = roundPoly([[.232, .552], [.525, .552], [.432, .660], [.232, .660]], [.014, .016, .020, .014], 6), B = roundPoly([[.243, .562], [.502, .562], [.424, .650], [.243, .650]], [.008, .010, .014, .008], 6), up = P => s > 0 ? P : P.map(([z, y]) => [-z, y]);
      add('bumperF', 'bumper', pairLoop(up(A), up(B), [[0, low(.58) - .002], [.20, low(.58) + .006], [.55, low(.58) + .006], [.85, low(.58) + .002], [1, -.040]], planB, .02));
      add('bumperF', 'black', flat(.240 * s, y => (zo(y) - .012) * s, .560, .652, low(.6) + .0008, 10, 3, .002, planB));
      for (let i = 0; i < 3; i++) add('bumperF', 'plastic', pad(s, .250, y => zo(y) - .028, .567 + i * .028, .588 + i * .028, low(.6) + .010, .010, .009, planB));
      add('bumperF', 'black', pad(s, .325, .505, .405, .462, -.040, .006, .020, planB));
      add('bumperF', 'steel', tube([fp(s, .392, .434, -.06, planB), fp(s, .392, .434, -.020, planB), fp(s, .400, .434, -.006, planB), fp(s, .415, .434, -.001, planB), fp(s, .430, .434, -.006, planB), fp(s, .438, .434, -.020, planB), fp(s, .438, .434, -.06, planB)], .009, 30));
      add('bumperF', 'plastic', pad(s, .078, .106, .560, .660, .006, .008, .008, planB));
    }
    add('bumperF', 'letters', rbox(.008, .150, .305, .003, [2.812, .640, 0]));
    add('bumperF', 'black', place(f150(.003), [2.8165, .605, .125], [0, H, 0], [.082, .062, 1]));
    add('bumperF', 'plastic', rbox(.014, .165, .325, .006, [2.803, .640, 0]));
    add('bumperF', 'frame', [box(.06, .13, 1.3, [2.50, .66, 0]), box(.12, .09, .09, [2.48, .62, .40]), box(.12, .09, .09, [2.48, .62, -.40])]);
  }
}
