// Doors, cab shell, glass, wipers, mirrors, running boards
import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, torus, lathe, tube, rod, coil, beam, extrude, f150, merge, mirrorZ, place, clamp, lerp, smooth } from './geo.js';
import { halfW, CAB, belt, topO, topG, pillarX, backX, crispY, VR, side, cowlX, roofP, glassP } from './surf.js';

export function buildCab(c) {
  const { def, node, add, both, parts, chassis } = c;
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
    const rb = x => belt(x) + .085 * smooth(-.72, -.93, x) ** 1.8, rt = x => 1.808 - .13 * smooth(-.76, -.95, x) ** 2;
    add(R, 'paint', side(s, 0, 0, lo, belt, lin(-.040, -1.019, 30), 0, { thick: .05, crisp: true }), 'hinge');
    add(R, 'paint', side(s, 0, 0, rt, x => 1.864 - .030 * smooth(-.94, -1.019, x) ** 2, lin(-.040, -1.019, 18), 2, { thick: .035 }), 'hinge');
    add(R, 'gloss', side(s, -.040, -.154, belt, () => 1.808, 2, 8, { thick: .035, off: .001 }), 'hinge');
    add(R, 'paint', side(s, -.890, -1.019, belt, rt, 4, 8, { thick: .035 }), 'hinge');
    add(R, 'paint', side(s, 0, 0, x => belt(x) - .002, rb, lin(-.70, -.91, 12), 2, { thick: .03 }), 'hinge');
    add(R, 'glassDark', side(s, -.150, -.893, belt, rt, 24, 8, { thick: .004, off: -.012 }), 'hinge');
    add(R, 'gloss', [side(s, -.042, -.90, x => rb(x) - .006, x => rb(x) + .014, 34, 1, { thick: .02, off: .003 }), side(s, -.05, -.90, x => rt(x) - .012, x => rt(x) + .004, 34, 1, { thick: .02, off: .002 })], 'hinge');
    for (const [d, x] of [[F, .165], [R, -.810]]) {
      add(d, 'black', rbox(.255, .036, .026, .012, [x, 1.140, s * (halfW(x, 1.14) + .026)]), 'hinge');
      add(d, 'gloss', rbox(.12, .075, .010, .004, [x, 1.140, s * (halfW(x, 1.14) + .001)]), 'hinge');
      add(d, 'black', [-1, 1].map(k => rbox(.03, .03, .03, .008, [x + k * .11, 1.14, s * (halfW(x, 1.14) + .012)])), 'hinge');
      // inner door panel: skin, armrest with pull, speaker, pocket
      const x0 = d === F ? 1.10 : -.10, lim = y => d === F ? .02 : lerp(-.80, -.95, clamp((y - .75) / .3)), xm = d === F ? .56 : -.46, Z = (x, y, o) => s * (halfW(x, y) + o);
      const pan = (a, b, y0, y1, o, mat, nu = 18, nv = 12) => add(d, mat, shell((u, v) => { const y = lerp(y0, typeof y1 === 'function' ? y1(lerp(a, b, u)) : y1, v), x = lerp(a, Math.max(b, lim(y)), u), e = Math.min(1, Math.min(u, 1 - u) * 14, Math.min(v, 1 - v) * 9); return [x, y, Z(x, y, -.050 - o * Math.sin(e * Math.PI / 2))]; }, nu, nv, { thick: .004, from: [x, 1, s * 1.4] }), 'hinge');
      pan(x0, d === F ? .02 : -.95, .54, q => belt(q) - .004, .018, 'trim', 26, 18);
      pan(x0 - .10, d === F ? .14 : -.80, 1.02, 1.17, .034, 'cloth');
      add(d, 'leather', rbox(.52, .060, .095, .026, [xm - .06, .985, Z(xm, .985, -.115)], [0, 0, .04], 4), 'hinge');
      add(d, 'plastic', [rbox(.16, .016, .060, .006, [xm + .10, 1.020, Z(xm, 1.0, -.112)], [0, 0, .04]), rbox(d === F ? .62 : .48, .115, .050, .022, [xm + .02, .665, Z(xm, .665, -.090)], [0, 0, 0], 4)], 'hinge');
      add(d, 'chrome', rbox(.105, .022, .014, .006, [xm + .27, 1.095, Z(xm + .27, 1.095, -.092)]), 'hinge');
      add(d, 'plastic', cyl(.082, .086, .012, 'z', [xm + (d === F ? .30 : .20), .765, Z(xm + .3, .765, -.075)], 32), 'hinge');
      add(d, 'black', [.030, .050, .070].map(q => torus(q, .003, [xm + (d === F ? .30 : .20), .765, Z(xm + .3, .765, -.082)], [0, 0, 0], 6, 32)), 'hinge');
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
  add('cab', 'paint', [back(-.93, .93, .52, 1.385, 16, 8), back(-.668, .668, 1.822, 1.905, 14, 3), ...[-1, 1].map(s => shell((u, v) => { const y = lerp(1.38, 1.83, v), z = lerp(halfW(backX(y), y) - .062, halfW(backX(y), y) - .045, u); return [backX(y) + .004, y, s * z]; }, 3, 8, { thick: .02, from: [0, 1, 0] }))]);
  add('cab', 'black', [box(.03, .80, 1.62, [1.22, .95, 0]), box(.36, .03, 1.5, [1.38, 1.30, 0]),
    shell((u, v) => { const z = (u * 2 - 1) * .845, g = glassP(clamp(z / .80, -1, 1), 0); return [lerp(cowlX(z) + .03, g[0] - .02, v), lerp(1.385, g[1] - .006, v) - .02 * (z / .85) ** 2, z]; }, 24, 3, { thick: .03, from: [1.4, 0, 0] })]);
  add('cab', 'clear', rbox(.030, .034, .42, .008, [-1.085, 1.915, 0]));
  add('cab', 'red', rbox(.032, .036, .13, .008, [-1.0865, 1.915, 0]));
  add('cab', 'paint', place(extrude([[0, 0], [.14, 0], [.05, .055], [.02, .058]], .012, [], .004), [-.86, 1.950, -.006]));
  add('cab', 'black', box(.012, .80, 1.70, [CAB - .004, .95, 0]));
  add('cab', 'cloth', shell((u, v) => { const p = roofP(lerp(.08, .97, u), (v * 2 - 1) * .86); p[1] -= .055; return p; }, 8, 10, { thick: .01, from: [-.3, 1, 0] }));

  /* glass */
  def('windshield', [1.0, 1.75, 0], .22, .50);
  add('windshield', 'glass', shell((u, v) => glassP((u * 2 - 1) * .975, v), 20, 12, { thick: .006, from: [0, 1, 0] }));
  add('windshield', 'black', [shell((u, v) => glassP((u * 2 - 1) * .975, lerp(0, .05, v), .003), 20, 1, { thick: .008, from: [0, 1, 0] }), shell((u, v) => glassP((u * 2 - 1) * .975, lerp(.965, 1, v), .003), 20, 1, { thick: .008, from: [0, 1, 0] }), rbox(.04, .06, .25, .015, [.66, 1.755, 0], [0, 0, -.25]), rbox(.12, .06, .14, .015, [.80, 1.80, 0], [0, 0, -.6])]);
  def('backglass', [-.75, 2.35, 0], .26, .54);
  add('backglass', 'glassDark', shell((u, v) => { const y = lerp(1.385, 1.826, v), z = lerp(-1, 1, u) * (halfW(backX(y), y) - .056); return [backX(y) + .001, y, z]; }, 6, 6, { thick: .006, from: [0, 1, 0] }));
  add('backglass', 'black', [-.24, .24].map(z => rod([backX(1.385) - .006, 1.385, z], [backX(1.80) - .006, 1.80, z], .007)));
  def('wipers', [1.35, 1.65, 0], .20, .46);
  for (const [z0, z1, hh] of [[-.62, .02, .115], [.08, .62, .10]]) {
    const p = (z, h) => { const g = glassP(z / .80, h, .020); return [g[0], g[1], g[2]]; };
    add('wipers', 'black', [tube([[1.50, 1.40, z0 + .10], p(z0 + .22, .05), p((z0 + z1) / 2 + .05, hh)], .008, 16, 6), tube([p(z0, hh - .035), p((z0 + z1) / 2, hh), p(z1, hh + .012)], .009, 20, 6), cyl(.018, .02, .03, 'y', [1.50, 1.395, z0 + .10], 12)]);
  }

  def('mirrors', [.15, .15, 0], .0, .22);
  for (const s of [-1, 1]) {
    const w = s > 0 ? 'R' : 'L'; node('mirrors', w, [0, 0, 0]);
    add('mirrors', 'gloss', rbox(.125, .188, .235, .045, [.955, 1.372, s * 1.105], [0, s * -.12, 0], 5), w);
    add('mirrors', 'black', [rbox(.10, .045, .20, .018, [.985, 1.300, s * 1.02]), side(s, 1.146, .985, () => 1.262, x => Math.min(1.40, topG(x) - .004), 4, 3, { thick: .02, off: .003 })], w);
    add('mirrors', 'disc', rbox(.006, .148, .190, .002, [.894, 1.372, s * 1.105], [0, s * -.12, 0]), w);
    add('mirrors', 'amber', rbox(.03, .012, .12, .005, [1.012, 1.385, s * 1.13], [0, s * -.25, 0]), w);
  }
  def('steps', [0, -.30, 0], .04, .26);
  both('steps', 'black', [rbox(2.20, .045, .13, .02, [.02, .385, .955]), box(2.0, .006, .09, [.02, .409, .96])]);
  both('steps', 'frame', [.8, 0, -.85].map(x => beam([[x, .50, .52], [x, .44, .75], [x, .385, .93]], .05, .025, 8)));
}
