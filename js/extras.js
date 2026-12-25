// Bolt-on equipment. Everything hangs on the part it is fixed to, so it moves with it.
import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, tube, rod, merge, lathe, place, lerp, smooth, clamp } from './geo.js';
import { halfW, roofP, planB, arch, FX, RX } from './truck.js';

export function addExtras(T) {
  const X = T.extras, M = T.mats;
  const put = (key, part, mat, geo) => { const g = merge(geo), m = new THREE.Mesh(g, M[mat]); m.userData = { part, mat, pivot: [0, 0, 0], extra: key }; m.castShadow = m.receiveShadow = true; m.visible = false; T.parts[part].nodes.main.add(m); (X[key] ||= []).push(m); };
  // roof rack
  const rack = [], ry = 2.045;
  for (const s of [-1, 1]) { rack.push(tube([[.42, ry, s * .62], [-.98, ry, s * .62]], .018, 8), tube([[.42, ry + .10, s * .64], [-.98, ry + .10, s * .64]], .014, 8)); for (const x of [.38, -.05, -.5, -.94]) rack.push(rod([x, ry, s * .62], [x, ry + .10, s * .64], .010), rod([x, 1.90, s * .67], [x, ry, s * .62], .014)); }
  for (const x of [.44, -1.0]) rack.push(tube([[x, ry, -.62], [x, ry, .62]], .018, 8), tube([[x, ry + .10, -.64], [x, ry + .10, .64]], .014, 8));
  for (let i = 0; i < 11; i++) rack.push(box(1.42, .012, .05, [-.28, ry + .004, -.55 + i * .11]));
  put('eRack', 'cab', 'black', rack);
  // light bar above the windshield
  put('eBar', 'cab', 'black', [rbox(.075, .075, 1.16, .02, [.70, 1.985, 0]), ...[-1, 1].map(s => box(.05, .12, .02, [.68, 1.93, s * .60]))]);
  put('eBar', 'cab', 'drl', Array.from({ length: 12 }, (_, i) => rbox(.012, .048, .076, .006, [.740, 1.985, -.52 + i * .0945])));
  // snorkel on the passenger side
  put('eSnorkel', 'fenderR', 'black', [tube([[1.98, 1.20, .955], [1.62, 1.24, .985], [1.36, 1.30, .985], [1.16, 1.46, .945], [.92, 1.66, .875], [.70, 1.86, .80], [.66, 1.98, .775]], .036, 50, 12), rbox(.16, .13, .09, .025, [.70, 2.04, .775]), rbox(.22, .10, .05, .02, [1.96, 1.19, .955])]);
  // steel bumper with winch and hoop
  const wb = [], PB = [[.500, .16], [.560, .02], [.600, 0], [.770, 0], [.800, .05]];
  wb.push(shell((u, v) => { const z = (u * 2 - 1) * .985, f = v * 4, i = Math.min(3, Math.floor(f)), k = f - i, w = smooth(.55, .95, Math.abs(z)); return [planB(Math.abs(z)) + .055 - lerp(PB[i][1], PB[i + 1][1], k), lerp(PB[i][0], PB[i + 1][0], k) + .07 * w * (1 - v), z]; }, 40, 4, { thick: .03, from: [1.6, .7, 0] }));
  wb.push(box(.20, .02, .60, [2.77, .800, 0]), tube([[2.84, .78, -.42], [2.87, 1.02, -.36], [2.87, 1.05, -.30], [2.87, 1.05, .30], [2.87, 1.02, .36], [2.84, .78, .42]], .024, 60, 12));
  put('eWinch', 'bumperF', 'black', wb);
  put('eWinch', 'bumperF', 'steel', [cyl(.055, .055, .26, 'z', [2.76, .865, 0], 24), cyl(.075, .075, .10, 'z', [2.76, .865, .19], 24), rbox(.15, .13, .14, .02, [2.76, .870, -.20]), box(.012, .07, .20, [2.862, .70, 0]), ...[-1, 1].map(s => lathe([[.022, 0], [.040, 0], [.040, .02], [.022, .02], [.022, 0]], 'z', [2.86, .625, s * .40], 20))]);
  put('eWinch', 'bumperF', 'red', [-1, 1].map(s => tube([[2.86, .64, s * .40], [2.90, .60, s * .40], [2.89, .565, s * .40], [2.86, .60, s * .40]], .012, 20)));
  put('eWinch', 'bumperF', 'orange', Array.from({ length: 9 }, (_, i) => lathe([[.055, 0], [.066, .008], [.055, .016]], 'z', [2.76, .865, -.115 + i * .026], 24)));
  put('eWinch', 'bumperF', 'drl', [-1, 1].map(s => cyl(.045, .045, .02, 'x', [2.89, .94, s * .22], 24)));
  put('eWinch', 'bumperF', 'black', [-1, 1].map(s => cyl(.055, .04, .05, 'x', [2.862, .94, s * .22], 24)));
  // bed cap
  const cap = (u, v) => { const x = lerp(-1.19, -2.96, u), a = Math.abs(v), zb = .925, zt = .735, t = clamp((a - .62) / .38), y = a < .62 ? 1.935 - .02 * a * a : lerp(1.915, 1.372, t ** 1.15), z = a < .62 ? v / .62 * zt : Math.sign(v) * lerp(zt, zb, Math.sin(t * Math.PI / 2) ** .8); return [x, y + .015 * Math.sin(u * Math.PI), z]; };
  put('eCanopy', 'box', 'paint', [shell((u, v) => cap(u, v * 2 - 1), 8, 40, { thick: .02, from: [-2, 1.4, 0] })]);
  put('eCanopy', 'box', 'glassDark', [-1, 1].map(s => shell((u, v) => { const p = cap(lerp(.12, .88, u), s * lerp(.72, .93, v)); p[2] += s * .006; p[1] += .004; return p; }, 8, 6, { thick: .004, from: [-2, 1.4, 0] })));
  put('eCanopy', 'box', 'glassDark', [shell((u, v) => { const z = lerp(-1, 1, u) * lerp(.86, .70, v); return [-2.965 + .05 * v, lerp(1.375, 1.90, v), z]; }, 8, 4, { thick: .006, from: [-2, 1.4, 0] })]);
  put('eCanopy', 'box', 'paint', [shell((u, v) => { const z = lerp(-1, 1, u) * lerp(.92, .73, v); return [-1.20, lerp(1.375, 1.92, v), z]; }, 8, 4, { thick: .012, from: [-2, 1.4, 0] })]);
  // roll bar
  const roll = []; for (const x of [-1.33, -1.52]) roll.push(tube([[x, 1.36, -.86], [x, 1.70, -.76], [x, 1.86, -.60], [x, 1.88, 0], [x, 1.86, .60], [x, 1.70, .76], [x, 1.36, .86]], .032, 70, 14));
  for (const s of [-1, 1]) roll.push(tube([[-1.52, 1.80, s * .66], [-2.0, 1.62, s * .80], [-2.45, 1.38, s * .87]], .028, 30, 12)); roll.push(rod([-1.33, 1.88, -.3], [-1.52, 1.88, -.3], .02), rod([-1.33, 1.88, .3], [-1.52, 1.88, .3], .02));
  put('eRoll', 'box', 'black', roll);
  // wide flares
  for (const [xc, parts] of [[FX, ['fenderL', 'fenderR']], [RX, ['box', 'box']]]) [-1, 1].forEach((s, i) => {
    const n = 60, P = []; for (let k = 0; k <= n; k++) { const a = Math.PI * k / n, c = Math.cos(a), q = Math.sin(a), e = 2 / 2.35, x = xc + .475 * Math.sign(c) * Math.abs(c) ** e, y = .47 + .512 * q ** e; if (xc < 0 || x > 1.21 && x < 2.315) P.push([x, y]); }
    const N = P.length - 1, prof = [[-.01, .0], [-.012, .070], [.02, .078], [.09, .060], [.125, .028], [.135, .012]];
    put('eFlares', parts[i], 'black', [shell((u, v) => { const f = u * N, k = Math.min(N - 1, Math.floor(f)), t = f - k, x = lerp(P[k][0], P[k + 1][0], t), y = lerp(P[k][1], P[k + 1][1], t), j = Math.round(v * 5), dx = x - xc, dy = y - .35, l = Math.hypot(dx, dy), X = x + dx / l * prof[j][0], Y = Math.max(.46, y + dy / l * prof[j][0]); return [X, Y, s * (halfW(X, Y) + prof[j][1])]; }, N, 5, { thick: .006, from: [xc, .4, 0] }),
      ...Array.from({ length: 9 }, (_, k) => { const [x, y] = P[Math.round((k + .5) / 9 * N)], dx = x - xc, dy = y - .35, l = Math.hypot(dx, dy), X = x + dx / l * .062, Y = y + dy / l * .062; return cyl(.010, .010, .012, 'z', [X, Y, s * (halfW(X, Y) + .074)], 8); })]);
  });
  put('eHitch', 'hitch', 'steel', [box(.22, .045, .045, [-3.17, .565, 0]), cyl(.014, .018, .07, 'y', [-3.24, .62, 0], 14)]);
  put('eHitch', 'hitch', 'chrome', [ball(.026, [-3.24, .672, 0])]);
}
