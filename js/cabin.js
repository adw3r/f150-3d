// Cabin of the XL SuperCrew: dashboard, wheel, front bench, rear bench, floor, trims. Metres, driver at -z.
//
// MEASURED (Ford's published figures and the NHTSA crash test report v11490):
//   seat H-point sits 311 mm above and 317 mm behind the front seat bolt, seat track slopes 2.5 deg (Body Builders Layout Book, p. 11);
//   steering column angle 23.2 deg, chest to dashboard 586 mm; head room 40.8 / 40.4 in, leg room 43.9 / 43.6 in;
//   screens by their diagonal: 8 in in the centre (177 x 100 mm), 4.2 in in the cluster (93 x 52 mm).
// ESTIMATED from the owner's manual pictures (scaled by the size of the screen in the picture):
//   everything else, i.e. dashboard outline, vents, knobs, gloveboxes, wheel spokes, levers, seat shapes, pedals, visors, mirror.
import * as THREE from 'three';
import { shell, box, rbox, cyl, ball, torus, lathe, tube, rod, beam, extrude, merge, mirrorZ, place, clamp, lerp, smooth } from './geo.js';
import { halfW, glassP, roofP, pillarX, backX } from './surf.js';

const PI = Math.PI, bell = (t, c, s) => Math.exp(-(((t - c) / s) ** 2));

/* --- helpers --- */
// Work on a tilted panel as if it were a sheet of paper facing the driver: x right, y up, z towards the driver.
const sheet = (o, tilt = 0, yaw = 0) => g => (Array.isArray(g) ? g : [g]).map(q => place(place(q, [0, 0, 0], [0, -PI / 2 + yaw, 0]), o, [0, 0, -tilt]));
// Polygon with rounded corners. Each corner may carry its own radius as a third number.
function round(pts, r, n = 5) {
  const out = [], N = pts.length;
  for (let i = 0; i < N; i++) {
    const p = pts[i], a = pts[(i + N - 1) % N], b = pts[(i + 1) % N], la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const k = Math.min(p[2] ?? r, la * .48, lb * .48), A = [p[0] + (a[0] - p[0]) * k / la, p[1] + (a[1] - p[1]) * k / la], B = [p[0] + (b[0] - p[0]) * k / lb, p[1] + (b[1] - p[1]) * k / lb];
    for (let j = 0; j <= n; j++) { const t = j / n, u = 1 - t; out.push([u * u * A[0] + 2 * u * t * p[0] + t * t * B[0], u * u * A[1] + 2 * u * t * p[1] + t * t * B[1]]); }
  }
  return out;
}
const rect = (w, h, r, x = 0, y = 0) => round([[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]], r);
const sym = pts => [...pts, ...pts.slice().reverse().map(p => [-p[0], p[1], p[2]])]; // right half given, left half mirrored
// Flat plate with a soft edge; z = its front face.
const plate = (pts, z, d, holes = [], bev = .003) => place(extrude(pts, d - bev * 2, holes, bev), [0, 0, z - d + bev]);
// Pillow over an outline: flat in the middle, falling off softly to the edge.
const dome = (pts, z, h, pw = 3) => {
  let cx = 0, cy = 0; for (const p of pts) { cx += p[0] / pts.length; cy += p[1] / pts.length; }
  const P = [...pts, pts[0]];
  return shell((u, v) => { const p = P[Math.round(v * pts.length)], r = Math.sin(u * PI / 2); return [lerp(cx, p[0], r), lerp(cy, p[1], r), z + h * Math.pow(Math.max(0, 1 - r ** pw), 1 / 2)]; }, 9, pts.length, { open: true, from: [cx, cy, z - 1] });
};
const btn = (w, h, x, y, z, d = .008) => rbox(w, h, d, Math.min(w, h, d) * .3, [x, y, z], [0, 0, 0], 1);
const knob = (r, x, y, z, h) => [lathe([[0, h], [r * .80, h], [r * .92, h - .002], [r, h * .45], [r, -.004]], 'z', [x, y, z], 28), torus(r * .97, .0012, [x, y, z + h - .002], [0, 0, 0], 6, 28)];

// Upholstered block: a finely divided rounded box that a function then bends. Remembers where each point was, so that it can be cut into cloth and vinyl.
function soft(w, h, d, r, n, bend) {
  const b = new THREE.BoxGeometry(w, h, d, ...n), src = b.attributes.position.array, map = new Map(), id = [], pos = [], o = [];
  for (let i = 0; i < src.length; i += 3) {
    const k = [0, 1, 2].map(j => Math.round(src[i + j] * 1e5)).join();
    if (!map.has(k)) {
      map.set(k, pos.length / 3);
      const p = [src[i], src[i + 1], src[i + 2]], H = [w / 2, h / 2, d / 2], c = p.map((t, j) => clamp(t, -(H[j] - r), H[j] - r)), v = p.map((t, j) => t - c[j]), l = Math.hypot(...v) || 1;
      const m = Math.max(...v.map(Math.abs)), q = m > 0 ? c.map((t, j) => t + v[j] / l * m) : p, nn = p.map((t, j) => t / H[j]);
      o.push(...nn); pos.push(...(bend ? bend(q, nn) : q));
    }
    id.push(map.get(k));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(b.index.array, i => id[i]), 1)); g.computeVertexNormals();
  g.userData.o = o; return g;
}
// Cut by a rule on the original position: [where the rule holds, the rest].
function cut(g, rule) {
  const a = g.index.array, o = g.userData.o, A = [], B = [];
  for (let i = 0; i < a.length; i += 3) { const m = [0, 1, 2].map(j => (o[a[i] * 3 + j] + o[a[i + 1] * 3 + j] + o[a[i + 2] * 3 + j]) / 3); (rule(...m) ? A : B).push(a[i], a[i + 1], a[i + 2]); }
  return [A, B].map(ix => { const q = new THREE.BufferGeometry(); q.setAttribute('position', g.attributes.position.clone()); q.setAttribute('normal', g.attributes.normal.clone()); q.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); return q; });
}
const SEAM = .625; // where the cloth insert meets the vinyl side, as a share of the half width
const cushion = (L, T, W, bol = .026) => cut(soft(L, T, W, .045, [24, 6, 32], ([x, y, z], [a, b, c]) => {
  const t = smooth(-.3, .9, b), k = Math.abs(c);
  y += t * (bol * smooth(.60, .84, k) * (1 - .5 * smooth(.4, 1, a)) - .008 * bell(k, SEAM, .035) + .008 * (1 - (c / SEAM) ** 2) * (k < SEAM ? 1 : 0));
  if (k < SEAM - .01) y -= t * .005 * (bell(a, -.333, .03) + bell(a, .083, .03) + bell(a, .5, .03));
  y -= .040 * smooth(.45, 1, a) ** 2 * t; x -= .030 * smooth(.2, -1, b) * smooth(.3, 1, a);
  return [x, y, z];
}), (a, b, c) => b > .7 && Math.abs(c) < SEAM || a > .9 && Math.abs(c) < SEAM && b > -.35);
const backrest = (T, H, W, bol = .030, taper = .13) => cut(soft(T, H, W, .042, [5, 26, 32], ([x, y, z], [a, b, c]) => {
  const f = smooth(-.2, .9, a), k = Math.abs(c);
  x += f * (bol * smooth(.60, .84, k) * (1 - .75 * smooth(.3, 1, b)) + .014 * bell(b, -.45, .4) - .008 * bell(k, SEAM, .035));
  if (k < SEAM - .01) x -= f * .005 * (bell(b, -.385, .03) + bell(b, .077, .03) + bell(b, .538, .03));
  z *= 1 - taper * smooth(.2, 1, b) ** 1.5; x -= .012 * smooth(.5, 1, b) * f;
  return [x, y, z];
}), (a, b, c) => a > .7 && Math.abs(c) < SEAM);
const headrest = W => soft(.095, .165, W, .040, [6, 8, 12], ([x, y, z], [a, b, c]) => [x + .012 * bell(b, .1, .6) * smooth(0, 1, a) - .012 * c * c, y, z * (1 - .10 * smooth(0, 1, b))]);
const ribbon = (pts, w, dir, seg = 16) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p)), false, 'centripetal'); return shell((u, v) => { const p = c.getPoint(u), k = (v - .5) * w; return [p.x + dir[0] * k, p.y + dir[1] * k, p.z + dir[2] * k]; }, seg, 1, { thick: .002 }); };

export function buildCabin(c) {
  const { def, add, both } = c;
  dash(def, add, both); wheel(def, add); front(def, add, both); rear(def, add, both); floor(def, add, both); trims(add, both);
}

/* --- dashboard. Outline read off the manual's picture, depth set by the 586 mm chest-to-dash figure --- */
// Lower face: x for every height, top to bottom, then under the knees to the firewall.
const FACE = [[.905, 1.318], [.868, 1.302], [.862, 1.24], [.856, 1.175], [.848, 1.152], [.822, 1.138], [.814, 1.117], [.822, 1.096], [.843, 1.080], [.848, 1.0], [.856, .925], [.880, .888], [.95, .900], [1.08, .965], [1.19, 1.03]];
const endX = z => .045 * smooth(.76, .84, Math.abs(z)) ** 2;
const faceX = (y, z) => { let i = 1; while (i < 11 && FACE[i + 1][1] > y) i++; const [a, b] = [FACE[i], FACE[i + 1]]; return lerp(a[0], b[0], clamp((a[1] - y) / (a[1] - b[1]))) + endX(z); };
const patch = (z0, z1, y0, y1, off = .007) => shell((u, v) => { // door or cover that follows the face, with rolled edges
  const z = lerp(z0, z1, u), y = lerp(y0, y1, v), e = Math.min(u * (z1 - z0), (1 - u) * (z1 - z0), v * (y1 - y0), (1 - v) * (y1 - y0));
  return [faceX(y, z) - off * smooth(-.004, .010, e), y, z];
}, [0, .008, .018, .1, .25, .4, .55, .7, .8, .85, .9, .94, .982, .992, 1], [0, .03, .07, .25, .45, .65, .8, .93, .97, 1], { thick: .010, from: [1.2, 1.1, 0] });
const smoothRow = (P, n) => { const k = new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(p[0], p[1], 0)), false, 'centripetal'); return Array.from({ length: n + 1 }, (_, i) => k.getPoint(i / n)); };

function dash(def, add, both) {
  def('dash', [.25, .75, 0], .52, .74);
  const Z = Array.from({ length: 57 }, (_, i) => Math.sin((i / 56 - .5) * PI) * .30 + (i / 56 - .5) * 1.08).map(z => z / .84 / 2 + .5), cache = {};
  const loft = (row, n, from) => shell((u, v) => { const z = (u * 2 - 1) * .84, k = row.name + z.toFixed(5), p = (cache[k] ||= smoothRow(row(z), n))[Math.round(v * n)]; return [p.x, p.y, z]; }, Z, n, { open: true, from });
  // broad upper pad, running up to the glass; it swells into a hood over the cluster
  const hood = z => smooth(-.695, -.615, z) * (1 - smooth(-.235, -.165, z));
  const pad = z => { const g = glassP(clamp(z / .80, -1, 1), 0), h = hood(z), e = .010 * smooth(.70, .84, Math.abs(z)), E = endX(z);
    return [[g[0] - .035, 1.364 - e], [1.12, 1.374 - e], [.99 - .02 * h, 1.371 - e + .012 * h], [.895 - .055 * h + E, 1.358 - e + .026 * h], [.868 - .068 * h + E, 1.338 - e + .026 * h], [.878 - .062 * h + E, 1.319 - e + .026 * h], [.925, 1.314 - e + .020 * h], [.940, 1.280]]; };
  const face = z => FACE.map(p => [p[0] + endX(z), p[1]]);
  add('dash', 'trim', [loft(pad, 30, [1.1, 1.0, 0]), loft(face, 60, [1.1, 1.1, 0])]);
  for (const s of [-1, 1]) { // closed ends beside the doors
    const o = [...smoothRow(pad(s * .84), 14).map(p => [p.x, p.y]), ...smoothRow(face(s * .84), 24).map(p => [p.x, p.y])];
    add('dash', 'trim', place(extrude(o, .008), [0, 0, s > 0 ? .834 : -.842]));
  }
  add('dash', 'black', [rbox(.028, .008, 1.16, .003, [1.17, 1.3725, 0], [0, 0, 0], 1), rbox(.130, .008, .250, .0035, [1.03, 1.3695, 0], [0, 0, .02], 2)]); // defroster slot, tray on top
  add('dash', 'plastic', [-.60, -.45, -.3, -.15, 0, .15, .3, .45, .60].map(z => box(.030, .003, .006, [1.17, 1.3765, z * .95])));

  // passenger side: two gloveboxes, a bright line between them; driver side: knee cover
  add('dash', 'plastic', [patch(.250, .800, 1.166, 1.292), patch(.250, .800, .912, 1.074), patch(-.800, -.245, .912, 1.074), patch(-.800, -.660, 1.090, 1.130, .004)]);
  add('dash', 'cast', [rbox(.007, .006, .565, .0025, [.814, 1.136, .525], [0, 0, 0], 1), rbox(.007, .005, .050, .002, [.826, 1.004, .398], [0, 0, 0], 1)]);
  add('dash', 'black', [rbox(.010, .030, .115, .006, [.841, 1.004, .355], [0, 0, 0], 2)]);
  add('dash', 'trim', rbox(.010, .022, .055, .005, [.835, 1.006, .338], [0, 0, 0], 2)); // latch flap

  // tall corner vents
  const vent = (S, x, y, w, h, n) => {
    add('dash', 'black', S(plate(rect(w, h, .008, x, y), .001, .02)));
    add('dash', 'plastic', S([...Array.from({ length: n }, (_, i) => rbox(w - .004, .0045, .016, .0018, [x, y - h / 2 + h * (i + .5) / n, .002], [.45, 0, 0], 1)), rbox(.005, h - .008, .010, .002, [x, y, -.002], [0, 0, 0], 1)]));
    add('dash', 'cast', S(rbox(.012, .012, .008, .003, [x, y, .011], [0, 0, 0], 1)));
  };
  for (const s of [-1, 1]) {
    const S = sheet([.838, 1.222, s * .752], .06, s * -.10), o = round([[-.056, -.092], [.056, -.092], [.056, .078], [-.056, .078]].map(p => [p[0] + (p[1] > 0 ? -s * .006 : 0), p[1]]), .022);
    add('dash', 'caliper', S(plate(o, .008, .055, [rect(.074, .134, .012, 0, -.006)], .005)));
    vent(S, 0, -.006, .076, .136, 7);
  }
  { // lamp switch and dimmer left of the wheel
    const S = sheet([.843, 1.015, -.715], .03);
    add('dash', 'black', S([plate(rect(.105, .056, .008, 0, .022), .010, .03), plate(rect(.105, .042, .008, 0, -.036), .010, .03)]));
    add('dash', 'plastic', S([...knob(.019, -.022, .022, .010, .013), btn(.022, .016, .028, .030, .011), btn(.022, .016, .028, .012, .011), btn(.040, .022, -.024, -.036, .011), btn(.040, .022, .024, -.036, .011)]));
    add('dash', 'letters', S(btn(.002, .010, -.022, .031, .0235, .002)));
  }

  // cluster: hooded frame, two big dials, 4.2-inch display, four small gauges above it
  { const S = sheet([.846, 1.246, -.42], .13), o = round(sym([[.150, .086, .04], [.186, .030, .03], [.178, -.066, .03], [.120, -.092, .02]]), .02), i = round(sym([[.136, .072, .035], [.168, .026, .03], [.160, -.054, .025], [.112, -.077, .02]]), .02);
    add('dash', 'caliper', S(plate(o, .040, .075, [i], .005)));
    add('dash', 'black', S(plate(i, .004, .02)));
    const dial = (x, y, r, n, a) => {
      add('dash', 'gloss', S(cyl(r, r, .004, 'z', [x, y, .004], 40)));
      add('dash', 'alu', S(torus(r, r * .035, [x, y, .006], [0, 0, 0], 6, 40)));
      add('dash', 'letters', S(Array.from({ length: n }, (_, k) => { const t = lerp(PI * 1.25, -PI * .25, k / (n - 1)), L = k % 2 ? .10 : .17; return place(box(r * L, r * .035, .001), [x + Math.cos(t) * r * (.90 - L / 2), y + Math.sin(t) * r * (.90 - L / 2), .0068], [0, 0, t]); })));
      add('dash', 'red', S([place(box(r * .80, r * .04, .0015), [x + Math.cos(a) * r * .36, y + Math.sin(a) * r * .36, .008], [0, 0, a]), cyl(r * .10, r * .12, .004, 'z', [x, y, .008], 14)]));
    };
    dial(-.106, -.008, .051, 17, PI * 1.2); dial(.106, -.008, .051, 21, PI * 1.25);
    [-.048, -.016, .016, .048].forEach((x, k) => dial(x, .049, .0135, 5, [.55, .5, .7, .5][k] * PI));
    add('dash', 'gloss', S(plate(rect(.104, .064, .005, 0, -.010), .0065, .006, [], .001)));
    add('dash', 'screen', S(rbox(.093, .052, .002, .0008, [0, -.010, .007], [0, 0, 0], 1)));
    add('dash', 'letters', S([btn(.034, .012, 0, -.004, .0085, .001), btn(.060, .003, 0, -.024, .0085, .001)]));
  }

  // centre stack, upper half: silver-grey surround, 8-inch screen between tall vents
  { const S = sheet([.798, 1.215, 0], .12), o = round(sym([[.165, .124, .05], [.222, .078, .05], [.232, -.128, .02]]), .02), i = round(sym([[.156, .106, .045], [.205, .066, .04], [.212, -.102, .02]]), .02);
    add('dash', 'caliper', S(plate(o, .006, .10, [i], .006)));
    add('dash', 'plastic', S(plate(i, -.006, .06)));
    add('dash', 'gloss', S([plate(rect(.242, .150, .010, 0, -.018), .003, .02), plate(rect(.170, .016, .005, 0, .080), .000, .02)])); // screen bezel, button strip
    add('dash', 'screen', S(rbox(.177, .100, .003, .001, [0, -.012, .003], [0, 0, 0], 1)));
    add('dash', 'black', S([-.044, .015, .062].map((x, k) => btn([.076, .034, .046][k], .062, x, -.006, .0045, .002)))); // tiles on the screen
    add('dash', 'letters', S([...[-.066, -.052, -.038].map((x, k) => btn(.008, .010 + k * .006, x, -.018 + k * .003, .0060, .001)), btn(.018, .004, .015, .006, .006, .001), btn(.024, .003, .015, -.006, .006, .001), btn(.026, .026, .062, -.002, .006, .001), ...[-.068, -.041, -.014, .014, .041, .068].map(x => btn(.009, .007, x, -.052, .0055, .001))]));
    add('dash', 'plastic', S([-.064, -.032, 0, .032, .064].map(x => btn(.026, .010, x, .080, .001, .004))));
    add('dash', 'red', S(btn(.010, .006, 0, .080, .0035, .001)));
    for (const s of [-1, 1]) vent(S, s * .168, .014, .050, .108, 7);
    add('dash', 'black', S([plate(rect(.054, .050, .008, -.170, -.070), -.001, .02), plate(rect(.054, .036, .008, .170, -.070), -.001, .02)])); // 4x4 dial left, glovebox release right
    add('dash', 'plastic', S([...knob(.019, -.170, -.070, -.001, .014), btn(.036, .018, .170, -.070, .001)]));
    add('dash', 'letters', S(btn(.002, .010, -.170, -.061, .0135, .002)));
  }
  // ledge between the halves
  add('dash', 'caliper', soft(.075, .034, .474, .015, [4, 4, 24], ([x, y, z], [a, b, k]) => [x + .018 * k * k, y - .006 * (1 - k * k), z]).translate(.785, 1.086, 0));
  // lower half: radio row, climate row, switches and sockets at the sides, open pocket below
  { const S = sheet([.777, .985, 0], .05), o = round(sym([[.230, .092, .01], [.222, -.090, .03], [.196, -.150, .02]]), .02), i = round(sym([[.212, .078, .012], [.204, -.082, .02], [.168, -.092, .02]]), .02);
    add('dash', 'caliper', S(plate(o, .004, .10, [i], .006)));
    add('dash', 'plastic', S([plate(i, -.006, .05), plate(round(sym([[.150, -.092, .01], [.150, -.142, .02]]), .02), .005, .02)]));
    add('dash', 'black', S([plate(round(sym([[.126, .066, .012], [.140, .004, .02], [.118, -.052, .02]]), .02), -.001, .02), ...[-1, 1].flatMap(s => [plate(rect(.050, .040, .006, s * .174, .044), -.001, .02), plate(rect(.050, .062, .006, s * .174, -.022), -.001, .02)]), plate(rect(.270, .034, .008, 0, -.117), .008, .02)]));
    for (const s of [-1, 1]) {
      const a = knob(.0165, s * .052, .042, -.001, .018), b = knob(.0225, s * .094, -.006, -.001, .020);
      add('dash', 'black', S([a[0], b[0]])); add('dash', 'chrome', S([a[1], b[1]]));
      add('dash', 'letters', S([btn(.0018, .007, s * .052, .050, .0175, .001), btn(.002, .009, s * .094, .005, .0195, .001)]));
      add('dash', 'gloss', S([btn(.034, .012, s * .174, .053, .001), btn(.034, .012, s * .174, .035, .001)]));
      add('dash', 'plastic', S(s < 0 ? [rbox(.030, .026, .022, .006, [-.174, -.016, .006], [.3, 0, 0], 2), btn(.034, .008, -.174, -.044, .001)] : [plate(rect(.036, .036, .010, .174, -.020), .003, .01), btn(.034, .007, .174, -.046, .001)]));
    }
    add('dash', 'gloss', S([btn(.056, .013, 0, .042, .001), ...[-.054, -.0325, -.011, .011, .0325, .054].flatMap(x => [btn(.0185, .011, x, .005, .001), btn(.0185, .011, x, -.012, .001)]), btn(.110, .012, 0, -.034, .000)]));
    add('dash', 'letters', S([-.054, -.0325, -.011, .011, .0325, .054].flatMap(x => [btn(.007, .002, x, .005, .0053, .001), btn(.007, .002, x, -.012, .0053, .001)])));
    add('dash', 'amber', S([btn(.004, .0015, -.054, .0085, .0053, .001), btn(.004, .0015, .011, -.0085, .0053, .001)]));
    add('dash', 'black', rbox(.24, .13, .33, .03, [.945, .855, 0], [0, 0, .08], 3)); // foot of the stack, meets the floor hump
  }

  // pedals hang from under the panel
  add('dash', 'steel', [tube([[1.13, 1.02, -.40], [1.09, .93, -.40], [1.035, .855, -.40]], .010, 12, 8), tube([[1.15, 1.00, -.255], [1.12, .92, -.255], [1.075, .85, -.255]], .008, 12, 8), rod([1.12, .99, -.46], [1.12, .99, -.22], .012)]);
  add('dash', 'rubber', [rbox(.018, .070, .125, .008, [1.025, .850, -.40], [0, 0, -.45], 2), rbox(.016, .150, .058, .007, [1.070, .800, -.255], [0, 0, -.50], 2)]);
  add('dash', 'black', [-.02, 0, .02].map(k => rbox(.006, .006, .105, .002, [1.016 + k * .44, .855 + k * .9, -.40], [0, 0, -.45], 1)));
}

/* --- steering wheel: tilted 23.2 deg as measured; 385 mm across, estimated --- */
function wheel(def, add) {
  def('steerwheel', [-.25, 1.0, 0], .50, .70);
  const O = [.488, 1.180, -.42], W = sheet(O, .405);
  add('steerwheel', 'black', W(place(torus(.1755, .0165, [0, 0, 0], [0, 0, 0], 16, 72), [0, 0, 0], [0, 0, 0], [1, 1, 1.12])));
  add('steerwheel', 'plastic', W([[.42, 1.15], [1.99, 1.15]].map(([a]) => torus(.1755, .0180, [0, 0, 0], [0, 0, a - .24], 12, 10, .48)))); // thumb grips
  const pad = round(sym([[.066, .062, .03], [.086, .030, .03], [.080, -.052, .03], [.052, -.078, .02]]), .02, 6);
  add('steerwheel', 'plastic', W([dome(pad, -.010, .040, 4), plate(pad, -.008, .045), cyl(.055, .048, .07, 'z', [0, 0, -.060], 28)])); // airbag pad, no badge
  for (const s of [-1, 1]) {
    const m = p => p.map(q => [q[0] * s, q[1], q[2]]);
    add('steerwheel', 'cast', W(plate(round(m([[.078, .032], [.176, .044], [.176, -.030], [.128, -.046], [.078, -.050]]), .012), -.002, .020)));
    add('steerwheel', 'black', W(plate(round(m([[.092, .024], [.146, .030], [.144, -.028], [.092, -.038]]), .008), .004, .012)));
    add('steerwheel', 'plastic', W([[.106, .012], [.131, .014], [.106, -.006], [.131, -.005], [.106, -.024], [.129, -.021]].map(([x, y]) => btn(.021, .014, x * s, y, .006, .006))));
    add('steerwheel', 'letters', W([[.106, .012], [.131, .014], [.106, -.006], [.131, -.005]].map(([x, y]) => btn(.007, .0018, x * s, y, .0092, .001))));
  }
  // open lower spoke
  add('steerwheel', 'cast', W(plate(round(sym([[.080, -.066, .015], [.064, -.128, .02], [.056, -.172, .01]]), .01), -.004, .018, [round(sym([[.050, -.090, .01], [.040, -.140, .012]]), .01)])));
  add('steerwheel', 'black', W(plate(round(sym([[.054, -.086, .01], [.044, -.144, .012]]), .01), -.014, .006)));
  // column cover, right along the 23.2 deg line into the panel
  add('steerwheel', 'trim', [...W([soft(.124, .100, .20, .035, [8, 8, 8], ([x, y, z], [a, b, k]) => [x * (1 + .10 * -k), y * (1 - .12 * k) - .022, z]).translate(0, 0, -.170), cyl(.046, .046, .03, 'z', [0, -.012, -.080], 28)])]);
  add('steerwheel', 'steel', W(rod([0, 0, -.25], [0, 0, -.46], .022)));
  // shift lever: out of the right side of the column, then up towards the driver's hand
  add('steerwheel', 'black', W([tube([[.050, .010, -.135], [.105, .016, -.132], [.165, .022, -.120], [.212, .036, -.106]], .0085, 24, 10), ball(.017, [.060, .012, -.134], [1, 1, 1], 14)]));
  add('steerwheel', 'plastic', W([place(lathe([[0, .052], [.009, .050], [.0145, .038], [.0155, .012], [.012, -.016], [.0085, -.034]], 'y', [0, 0, 0], 20), [.236, .046, -.099], [.25, 0, -1.12])]));
  add('steerwheel', 'cast', W(place(btn(.014, .007, 0, 0, 0, .004), [.246, .050, -.0835], [.25, 0, .4])));
  // indicator stalk left, wiper stalk right, tilt lever below, key barrel
  add('steerwheel', 'black', W([tube([[-.050, .012, -.120], [-.120, .022, -.112], [-.180, .034, -.104]], .0068, 16, 8), rod([-.172, .032, -.105], [-.222, .043, -.099], .0105, 14), tube([[.052, -.018, -.112], [.115, -.022, -.106], [.160, -.026, -.102]], .0060, 14, 8), rod([.152, -.025, -.103], [.192, -.030, -.099], .0092, 14), rod([-.046, -.050, -.150], [-.096, -.066, -.130], .0065)]));
  add('steerwheel', 'cast', W([cyl(.0135, .0135, .010, 'z', [.072, -.036, -.098], 20)]));
}

/* --- front bench 40/20/40. H-point at x .10, y .96: height from Ford's figure above the bolts, x from leg room --- */
function front(def, add, both) {
  def('seatsF', [.1, .70, 0], .54, .78);
  const Z = .42, [ci, co] = cushion(.53, .165, .525), at = g => place(g, [.205, .822, Z], [0, 0, .06]);
  both('seatsF', 'cloth', at(ci)); both('seatsF', 'plastic', at(co));
  const [bi, bo] = backrest(.128, .640, .515), B = g => place(g, [-.062, .845, Z], [0, 0, .37]);
  both('seatsF', 'cloth', B(place(bi, [0, .32, 0]))); both('seatsF', 'plastic', B(place(bo, [0, .32, 0])));
  both('seatsF', 'plastic', B(place(headrest(.275), [.010, .765, 0], [0, 0, -.12])));
  both('seatsF', 'steel', [B(rod([0, .60, -.065], [.004, .72, -.065], .006)), B(rod([0, .60, .065], [.004, .72, .065], .006))]);
  both('seatsF', 'black', [B(rbox(.016, .27, .36, .007, [-.066, .27, 0], [0, 0, 0], 3)), // map pocket behind
    rbox(.46, .075, .035, .015, [.19, .765, .672], [0, 0, .05], 3), rbox(.090, .11, .030, .014, [-.045, .845, .690], [0, 0, .37], 3)]); // side covers, recliner cover
  both('seatsF', 'plastic', [rbox(.13, .018, .014, .006, [.29, .775, .695], [0, 0, .10], 2), rbox(.05, .02, .014, .006, [.02, .80, .697], [0, 0, .9], 2)]);
  // tracks sloping 2.5 deg, bolted to the floor
  both('seatsF', 'steel', [.285, .64].flatMap(z => [rbox(.56, .030, .045, .006, [.17, .725, z], [0, 0, .0436], 1), box(.05, .040, .055, [.417, .712, z]), box(.05, .030, .055, [-.09, .702, z])]));
  both('seatsF', 'steel', [box(.42, .02, .40, [.19, .752, .46], [0, 0, .05])]);
  // buckles beside the centre place
  both('seatsF', 'black', [rod([-.03, .80, .150], [-.005, .905, .150], .006), rbox(.026, .060, .020, .006, [.000, .925, .150], [0, 0, -.2], 2)]);
  both('seatsF', 'red', rbox(.016, .004, .013, .0015, [.006, .955, .150], [0, 0, -.2], 1));
  // centre place: cushion below
  const [mi, mo] = cushion(.50, .150, .262, .006), M = g => place(g, [.215, .815, 0], [0, 0, .06]);
  add('seatsF', 'cloth', M(mi)); add('seatsF', 'plastic', M(mo));
  add('seatsF', 'black', rbox(.42, .06, .20, .015, [.20, .735, 0], [0, 0, 0], 2));

  // the middle backrest folded forward: armrest with a lid and two cup holders
  def('console', [0, .55, 0], .50, .72);
  const C = g => place(g, [.13, .965, 0], [0, 0, .05]);
  add('console', 'plastic', [C(soft(.52, .115, .256, .032, [20, 6, 14], ([x, y, z], [a]) => [x, y - .012 * smooth(.3, 1, a) * smooth(-1, 1, y / .0575), z]))]);
  add('console', 'cloth', C(soft(.285, .030, .226, .012, [16, 4, 14], ([x, y, z], [a, b, k]) => [x, y + .006 * (1 - k * k) * smooth(0, 1, b), z]).translate(-.095, .062, 0)));
  add('console', 'trim', C(rbox(.170, .016, .216, .007, [.148, .050, 0], [0, 0, -.03], 3)));
  add('console', 'black', C(merge([...[-.052, .052].flatMap(z => [lathe([[0, .006], [.036, .006], [.038, .0068], [.038, 0]], 'y', [.142, .054, z], 32)]), rbox(.022, .010, .060, .004, [.060, .062, 0], [0, 0, 0], 2)])));
  add('console', 'cast', C(merge([-.052, .052].map(z => torus(.0385, .0022, [.142, .0605, z], [PI / 2, 0, 0], 8, 36)))));
  add('console', 'steel', rod([-.115, .925, -.135], [-.115, .925, .135], .010));
}

/* --- rear bench, split 60/40. H-point about .92 m behind the front one, from the rear leg room --- */
function rear(def, add, both) {
  def('seatsR', [-.3, .75, 0], .56, .80);
  for (const [z, w] of [[-.285, .834], [.422, .558]]) { // which side is the wide one is an assumption
    const [ci, co] = cushion(.50, .150, w, .012), at = g => place(g, [-.705, .838, z], [0, 0, .05]);
    add('seatsR', 'cloth', at(ci)); add('seatsR', 'plastic', at(co));
    const [bi, bo] = backrest(.105, .60, w, .014, .05), B = g => place(g, [-.992, .858, z], [0, 0, .085]);
    add('seatsR', 'cloth', B(place(bi, [0, .30, 0]))); add('seatsR', 'plastic', B(place(bo, [0, .30, 0])));
    add('seatsR', 'black', rbox(.40, .065, w - .05, .012, [-.71, .752, z], [0, 0, 0], 2));
    add('seatsR', 'steel', [-.4, .4].map(k => rbox(.36, .040, .040, .006, [-.71, .708, z + k * w], [0, 0, 0], 1)));
  }
  for (const z of [-.47, 0, .47]) {
    const h = z ? .245 : .215;
    add('seatsR', 'plastic', place(headrest(h), [-1.028, z ? 1.535 : 1.515, z], [0, 0, .04], [.86, .92, 1]));
    add('seatsR', 'steel', [-.055, .055].map(k => rod([-1.030, 1.40, z + k], [-1.034, 1.50, z + k], .006)));
  }
  for (const z of [-.20, -.09, .20]) { // buckles in the seat crease
    add('seatsR', 'black', rbox(.024, .060, .020, .006, [-.905, .940, z], [0, 0, -.5], 2));
    add('seatsR', 'red', rbox(.014, .004, .013, .0015, [-.890, .968, z], [0, 0, -.5], 1));
  }
}

/* --- floor: height given by the body; the hump is as tall as the gearbox and transfer case under it need; mats estimated --- */
function floor(def, add, both) {
  def('floor', [0, .35, 0], .58, .80);
  const top = (x, z) => .690 + .235 * smooth(.99, 1.22, x) + (.142 * smooth(-.18, .30, x) + .010) * (1 - smooth(.155, .270, Math.abs(z)))
    + .024 * smooth(.10, .25, x) * (1 - smooth(.56, .72, x)) * smooth(-.40, -.32, z) * smooth(-.10, -.25, z); // small bulge on the driver's side over the transfer case
  const X = [-1.115, -.8, -.5, -.3, -.18, -.12, -.06, 0, .06, .12, .18, .24, .30, .5, .7, .85, .97, 1.02, 1.06, 1.10, 1.14, 1.17, 1.20].map(x => (x + 1.115) / 2.315), ZZ = [-.85, -.6, -.4, -.30, -.27, -.25, -.235, -.22, -.205, -.19, -.175, -.155, -.10, 0].flatMap(z => z ? [z, -z] : [0]).sort((a, b) => a - b).map(z => z / 1.7 + .5);
  add('floor', 'carpet', shell((u, v) => { const x = -1.115 + 2.315 * u, z = (v - .5) * 1.7; return [x, top(x, z), z]; }, X, ZZ, { thick: .012, from: [0, 0, 0] }));
  add('floor', 'carpet', box(2.10, .035, 1.70, [-.06, .659, 0]));
  add('floor', 'steel', [.7, .2, -.3, -.85].map(x => box(.08, .05, 1.5, [x, .625, 0])));
  // rubber mats with a raised lip and ribs, front one climbing the toe board
  const mat = (x0, x1, z0, z1, n) => {
    const P = (x, z, h) => [x, top(x, z) + h, z];
    both('floor', 'rubber', shell((u, v) => { const x = lerp(x0, x1, u), z = lerp(z0, z1, v), e = Math.min(x - x0, x1 - x, z - z0, z1 - z); return P(x, z, .008 + .006 * bell(e, .012, .010)); }, 26, 18, { thick: .006, from: [0, 0, .5] }));
    both('floor', 'black', Array.from({ length: n }, (_, i) => { const z = lerp(z0 + .06, z1 - .06, i / (n - 1)); return shell((u, v) => P(lerp(x0 + .05, x1 - .05, u), z + (v - .5) * .012, .0105 + .002 * Math.sin(v * PI)), 14, 2, { open: true, from: [0, 0, .5] }); }));
  };
  mat(.50, 1.13, .235, .760, 9); mat(-.44, -.16, .10, .760, 11);
  both('floor', 'trim', [rbox(2.02, .035, .045, .012, [-.02, .702, .822], [0, 0, 0], 2), rbox(.16, .30, .016, .007, [1.09, .90, .842], [0, 0, 0], 2)]); // sill strip, kick panel
  add('floor', 'rubber', rbox(.13, .012, .075, .005, [1.075, .765, -.70], [0, 0, .75], 2)); // foot rest
}

/* --- trims fixed to the cab body: they belong to its part, so they lift off together with the roof --- */
function trims(add, both) {
  // windshield pillar cover and the roof rail behind it
  both('cab', 'trim', shell((t, k) => { const a = glassP(.955, lerp(0, .985, t), -.022), y = lerp(1.352, 1.850, t), X = pillarX(y) - .015, Z = halfW(X, y) - .055, m = Math.sin(k * PI) * .012; return [lerp(a[0], X, k) - m, lerp(a[1], y, k) - m * .4, lerp(a[2], Z, k) - m]; }, 16, 6, { thick: .006, from: [.3, 1.2, 0] }));
  both('cab', 'trim', beam([[1.16, 1.30, .833], [.80, 1.597, .725], [.45, 1.795, .665], [.1, 1.826, .655], [-1.03, 1.816, .655]], .062, .062, 36));
  // roof lining carried on to the glass and the side rails, so that no painted metal is left in sight
  add('cab', 'cloth', shell((u, v) => { const p = roofP(lerp(.006, .985, u), (v * 2 - 1) * .965); return [p[0], p[1] - .053 - .010 * smooth(.12, 0, u), p[2]]; }, [0, .02, .05, .09, .14, .2, .35, .5, .65, .8, .92, 1], 20, { thick: .004, from: [-.3, 1, 0] }));
  // middle pillar cover, narrow at the top; rear corner cover
  const pillar = (xa, xb, y0, y1, d, wrap) => shell((u, v) => { const y = lerp(y0, y1, v), w = lerp(1.15, 1.02, smooth(.4, .9, v)), xm = (xa + xb) / 2, x = xm + (u - .5) * (xb - xa) * w; return [x, y, halfW(xm, y) - d + wrap * Math.abs(u * 2 - 1) ** 9]; }, [0, .015, .035, .06, .1, .2, .5, .8, .9, .94, .965, .985, 1], 16, { thick: .008, from: [0, 1.2, 3] });
  both('cab', 'trim', [pillar(-.100, .040, .712, 1.815, .130, .072), pillar(-1.062, -.945, .712, 1.800, .120, .050)]);
  // belts: loop on the pillar, webbing down to the reel, tongue
  const hang = (x, y0, y1, d) => {
    const Zi = y => halfW(x, y) - d - .010;
    both('cab', 'liner', ribbon([y1, lerp(y0, y1, .75), lerp(y0, y1, .5), lerp(y0, y1, .25), y0].map(y => [x, y, Zi(y)]), .046, [1, 0, 0], 20));
    both('cab', 'black', [rbox(.062, .036, .018, .008, [x, y1, Zi(y1) + .002], [.32, 0, 0], 2), rbox(.070, .050, .020, .008, [x, y0, Zi(y0) + .004], [0, 0, 0], 2)]);
    both('cab', 'steel', rbox(.054, .026, .006, .002, [x, lerp(y0, y1, .36), Zi(lerp(y0, y1, .36)) - .005], [0, 0, 0], 1));
  };
  hang(-.030, .80, 1.60, .130); hang(-1.012, .98, 1.56, .120);
  // rear wall below the glass
  add('cab', 'trim', shell((u, v) => { const y = lerp(.70, 1.375, v), z = lerp(-.84, .84, u); return [backX(y) + .030, y, z]; }, 8, 6, { thick: .006, from: [-3, 1, 0] }));
  // visors, their pivots, header strip
  both('cab', 'cloth', soft(.165, .020, .400, .009, [8, 3, 14]).applyMatrix4(new THREE.Matrix4().makeRotationZ(-.20).setPosition(.605, 1.800, .375)));
  both('cab', 'plastic', [rod([.672, 1.795, .16], [.672, 1.795, .60], .005), rbox(.03, .020, .03, .006, [.672, 1.806, .60], [0, 0, 0], 2), rbox(.024, .020, .02, .006, [.672, 1.806, .155], [0, 0, 0], 2)]);
  // mirror on a stalk from the glass
  { const R = sheet([.672, 1.708, 0], .10, .26), o = round(sym([[.112, .030, .022], [.118, -.018, .02], [.060, -.033, .02]]), .02);
    add('cab', 'black', [...R([plate(o, .004, .026, [], .006)]), tube([[.690, 1.715, 0], [.745, 1.765, 0], [.830, 1.838, 0]], .008, 14, 8), rbox(.05, .045, .05, .012, [.832, 1.828, 0], [0, 0, .55], 2)]);
    add('cab', 'disc', R(plate(o.map(p => [p[0] * .93, p[1] * .84]), .0055, .003, [], .0008))); }
  // overhead console: glasses bin, two lamps, switches
  const H = (x, y, z) => [.415 + x, 1.852 + y - x * .14, z];
  add('cab', 'trim', rbox(.300, .050, .235, .020, H(0, 0, 0), [0, 0, -.14], 4));
  add('cab', 'plastic', [rbox(.120, .012, .160, .005, H(-.07, -.023, 0), [0, 0, -.14], 2), ...[-.05, -.017, .017, .05].map(z => rbox(.022, .008, .026, .003, H(.105, -.025, z), [0, 0, -.14], 1))]);
  add('cab', 'clear', [-.062, .062].map(z => rbox(.055, .008, .055, .003, H(.045, -.024, z), [0, 0, -.14], 2)));
  // grab handles on the front pillars and over the rear doors
  both('cab', 'plastic', [tube([[.905, 1.512, .752], [.865, 1.515, .700], [.775, 1.590, .672], [.700, 1.640, .668], [.665, 1.677, .700]], .0105, 28, 10), tube([[-.36, 1.812, .640], [-.38, 1.785, .612], [-.48, 1.778, .606], [-.58, 1.785, .612], [-.60, 1.812, .640]], .0095, 24, 8)]);
}
