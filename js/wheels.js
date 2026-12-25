import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, torus, lathe, tube, rod, coil, beam, extrude, f150, merge, mirrorZ, place, clamp, lerp, smooth } from './geo.js';
/* ---------- wheels ---------- */
export function tyre(R, W, chunky) {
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

