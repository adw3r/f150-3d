// Cargo box, tailgate, tail lamps, rear bumper
import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, torus, lathe, tube, rod, coil, beam, extrude, f150, merge, mirrorZ, place, clamp, lerp, smooth } from './geo.js';
import { halfW, RX, BOX0, BOX1, FLOOR, arch, archStops, crispY, VR, side, cornerP, flare } from './surf.js';

export function buildRear(c) {
  const { def, node, add, both, parts, chassis } = c;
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

  def('bumperR', [-1.15, -.12, 0], .02, .28);
  { const PR = [[.545, .040], [.560, .010], [.700, 0], [.765, .004], [.785, .022]];
    const rb = (z0, z1, prof, off, us) => [-1, 1].map(s => shell((u, v) => { const z = lerp(z0, z1, u), f = v * (prof.length - 1), i = Math.min(prof.length - 2, Math.floor(f)), k = f - i, c = Math.max(0, (z - .82) / .17); return [-3.080 + .30 * c ** 2.4 + lerp(prof[i][1], prof[i + 1][1], k) - off, lerp(prof[i][0], prof[i + 1][0], k), s * z]; }, us, prof.length - 1, { thick: .02, from: [-2.4, .7, 0] }));
    add('bumperR', 'bumper', rb(.34, .992, PR, 0, [0, .2, .4, .6, .72, .78, .84, .88, .92, .96, .98, 1]));
    add('bumperR', 'black', [...rb(.36, .955, [[.785, .010], [.795, .03], [.798, .13]], 0, [0, .3, .6, .8, .9, 1]), rbox(.03, .20, .70, .01, [-3.050, .665, 0]), rbox(.13, .02, .66, .008, [-3.0, .770, 0]), rbox(.10, .09, 1.5, .02, [-2.96, .54, 0])]);
    add('bumperR', 'letters', rbox(.006, .115, .33, .003, [-3.068, .675, 0]));
    add('bumperR', 'black', place(f150(.004), [-3.0715, .650, -.125], [0, -Math.PI / 2, 0], [.082, .05, 1])); }

}
