// Small geometry kit: every helper returns an indexed BufferGeometry with position + normal.
import * as THREE from 'three';

export const clamp = (t, a = 0, b = 1) => Math.min(b, Math.max(a, t));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, t) => { t = clamp((t - a) / (b - a)); return t * t * (3 - 2 * t); };

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler();
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function clean(g) {
  if (!g.index) {
    const n = g.attributes.position.count, a = new Uint32Array(n);
    for (let i = 0; i < n; i++) a[i] = i;
    g.setIndex(new THREE.BufferAttribute(a, 1));
  }
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  g.clearGroups();
  return g;
}

export function place(g, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1]) {
  if (typeof s === 'number') s = [s, s, s];
  M.compose(V(...p), Q.setFromEuler(E.set(...r)), V(...s));
  g.applyMatrix4(M);
  if (s[0] * s[1] * s[2] < 0) flip(g);
  return g;
}

function flip(g) {
  const a = g.index.array;
  for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; }
}

export function merge(list) {
  let nv = 0, ni = 0;
  for (const g of list) { clean(g); nv += g.attributes.position.count; ni += g.index.count; }
  const p = new Float32Array(nv * 3), n = new Float32Array(nv * 3), ix = new Uint32Array(ni);
  let v = 0, i = 0;
  for (const g of list) {
    p.set(g.attributes.position.array, v * 3); n.set(g.attributes.normal.array, v * 3);
    const a = g.index.array;
    for (let k = 0; k < a.length; k++) ix[i + k] = a[k] + v;
    v += g.attributes.position.count; i += a.length;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(p, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(n, 3));
  out.setIndex(new THREE.BufferAttribute(ix, 1));
  return out;
}

export const mirrorZ = g => { const c = g.clone(); c.scale(1, 1, -1); flip(c); return c; };

// Grid surface f(u,v) -> [x,y,z], given thickness so its edges look like real sheet metal.
// us / vs: number of steps or an explicit list of 0..1 stops. Outward side is away from `from`.
export function shell(f, us, vs, { thick = 0.02, from = [0, 0.9, 0], open = false, nrm = null } = {}) {
  const U = Array.isArray(us) ? us : Array.from({ length: us + 1 }, (_, i) => i / us);
  const W = Array.isArray(vs) ? vs : Array.from({ length: vs + 1 }, (_, i) => i / vs);
  const nu = U.length, nv = W.length, pos = [], idx = [];
  for (const u of U) for (const v of W) pos.push(...f(u, v));
  for (let i = 0; i < nu - 1; i++) for (let j = 0; j < nv - 1; j++) {
    const a = i * nv + j, b = a + nv;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const n = g.attributes.normal.array;
  let s = 0;
  for (let i = 0; i < pos.length; i += 3) s += n[i] * (pos[i] - from[0]) + n[i + 1] * (pos[i + 1] - from[1]) + n[i + 2] * (pos[i + 2] - from[2]);
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
  if (s < 0) { flip(g); for (let i = 0; i < n.length; i++) n[i] = -n[i]; }
  if (nrm) { let i = 0; for (const u of U) for (const v of W) { const q = nrm(u, v); if (q) { const l = Math.hypot(...q); n[i] = q[0] / l; n[i + 1] = q[1] / l; n[i + 2] = q[2] / l; } i += 3; } }
  if (open) return g;
  const inner = g.clone(), ip = inner.attributes.position.array, inn = inner.attributes.normal.array;
  for (let i = 0; i < ip.length; i++) { ip[i] = pos[i] - n[i] * thick; inn[i] = -n[i]; }
  flip(inner);
  const rim = [];
  for (let i = 0; i < nu; i++) rim.push(i * nv);
  for (let j = 1; j < nv; j++) rim.push((nu - 1) * nv + j);
  for (let i = nu - 2; i >= 0; i--) rim.push(i * nv + nv - 1);
  for (let j = nv - 2; j > 0; j--) rim.push(j);
  const rp = [], ri = [];
  for (let k = 0; k < rim.length; k++) {
    const a = rim[k], b = rim[(k + 1) % rim.length], q = rp.length / 3;
    for (const [src, id] of [[pos, a], [pos, b], [ip, a], [ip, b]]) rp.push(src[id * 3], src[id * 3 + 1], src[id * 3 + 2]);
    if (s < 0) ri.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); else ri.push(q, q + 2, q + 1, q + 1, q + 2, q + 3);
  }
  const r = new THREE.BufferGeometry();
  r.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); r.setIndex(ri); r.computeVertexNormals();
  return merge([g, inner, r]);
}

export const box = (w, h, d, p, r) => place(clean(new THREE.BoxGeometry(w, h, d)), p, r);

export function rbox(w, h, d, rad, p, r, seg = 3) {
  const n = seg * 2 + 1, g = new THREE.BoxGeometry(1, 1, 1, n, n, n);
  const a = g.attributes.position.array, nn = g.attributes.normal.array;
  const hx = w / 2 - rad, hy = h / 2 - rad, hz = d / 2 - rad, v = V(0, 0, 0);
  const near = t => { const k = Math.round((t + 0.5) * n); return [k <= seg ? -1 : 1, k <= seg ? (seg - k) / seg : (k - seg - 1) / seg]; };
  for (let i = 0; i < a.length; i += 3) {
    const [sx, fx] = near(a[i]), [sy, fy] = near(a[i + 1]), [sz, fz] = near(a[i + 2]);
    v.set(sx * fx, sy * fy, sz * fz);
    if (v.lengthSq() < 1e-6) v.set(nn[i], nn[i + 1], nn[i + 2]);
    v.normalize();
    a[i] = sx * hx + v.x * rad; a[i + 1] = sy * hy + v.y * rad; a[i + 2] = sz * hz + v.z * rad;
    nn[i] = v.x; nn[i + 1] = v.y; nn[i + 2] = v.z;
  }
  return place(clean(g), p, r);
}

const AX = { x: [0, 0, -Math.PI / 2], y: [0, 0, 0], z: [Math.PI / 2, 0, 0] };
export const cyl = (r1, r2, h, axis, p, seg = 24) => place(place(clean(new THREE.CylinderGeometry(r1, r2, h, seg)), [0, 0, 0], AX[axis]), p);
export const ball = (r, p, s = [1, 1, 1], seg = 16) => place(clean(new THREE.SphereGeometry(r, seg, Math.ceil(seg * 0.7))), p, [0, 0, 0], s);
export const torus = (R, r, p, rot, a = 10, b = 36, arc = Math.PI * 2) => place(clean(new THREE.TorusGeometry(R, r, a, b, arc)), p, rot);
export function lathe(pts, axis, p, seg = 40) {
  const g = clean(new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), seg));
  return place(place(g, [0, 0, 0], AX[axis]), p);
}
export function tube(pts, r, seg, rad = 8, closed = false) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p)), closed, 'centripetal');
  return clean(new THREE.TubeGeometry(c, seg || pts.length * 6, r, rad, closed));
}
export const rod = (a, b, r, seg = 10) => {
  const A = V(...a), B = V(...b), d = B.clone().sub(A), L = d.length();
  const g = clean(new THREE.CylinderGeometry(r, r, L, seg));
  M.compose(A.add(B).multiplyScalar(0.5), Q.setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1));
  return g.applyMatrix4(M);
};
// Coil spring between two heights, axis from a to b.
export function coil(a, b, R, r, turns, seg = 90) {
  const A = V(...a), B = V(...b), d = B.clone().sub(A).normalize();
  const s = V(1, 0, 0).cross(d).normalize(), t = d.clone().cross(s), pts = [];
  for (let i = 0; i <= seg; i++) {
    const k = i / seg, w = k * turns * Math.PI * 2;
    pts.push(A.clone().lerp(B, k).addScaledVector(s, Math.cos(w) * R).addScaledVector(t, Math.sin(w) * R));
  }
  return clean(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg * 2, r, 6));
}
// Rectangular section (w across z, h across the path) swept along points.
export function beam(pts, w, h, seg = 30) {
  const c = new THREE.CatmullRomCurve3(pts.map(p => V(...p)), false, 'centripetal');
  const at = (u, a, b) => {
    const p = c.getPoint(u), t = c.getTangent(u), side = V(-t.z, 0, t.x).normalize(), up = side.clone().cross(t).normalize();
    p.addScaledVector(side, a * w / 2).addScaledVector(up, b * h / 2);
    return [p.x, p.y, p.z];
  };
  const K = [[-1, -1], [1, -1], [1, 1], [-1, 1]], out = [];
  for (let k = 0; k < 4; k++) {
    const [a, b] = K[k], [a2, b2] = K[(k + 1) % 4];
    const m = c.getPoint(0.5);
    out.push(orient(shell((u, v) => at(u, lerp(a, a2, v), lerp(b, b2, v)), seg, 1, { open: true }), c));
  }
  for (const u of [0, 1]) out.push(orient(shell((i, j) => at(u, i * 2 - 1, j * 2 - 1), 1, 1, { open: true }), c, true));
  return merge(out);
}
function orient(g, c, cap) { // face away from the path
  const p = g.attributes.position.array, n = g.attributes.normal.array, q = V(0, 0, 0);
  const k = Math.floor(p.length / 6) * 3; q.set(p[k], p[k + 1], p[k + 2]);
  let best = null, bd = 1e9;
  for (let i = 0; i <= 40; i++) { const s = c.getPoint(cap ? 0.5 : i / 40), d = s.distanceTo(q); if (d < bd) { bd = d; best = s; } }
  let mid = V(0, 0, 0); for (let i = 0; i < p.length; i += 3) mid.add(V(p[i], p[i + 1], p[i + 2])); mid.multiplyScalar(3 / p.length);
  if (!cap) { bd = 1e9; for (let i = 0; i <= 40; i++) { const s = c.getPoint(i / 40), d = s.distanceTo(q); if (d < bd) { bd = d; best = s; } } mid = q; }
  if (n[k] * (mid.x - best.x) + n[k + 1] * (mid.y - best.y) + n[k + 2] * (mid.z - best.z) < 0) { flip(g); for (let i = 0; i < n.length; i++) n[i] = -n[i]; }
  return g;
}
export function extrude(pts, depth, holes = [], bevel = 0) {
  const s = new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1])));
  for (const h of holes) s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(p[0], p[1]))));
  return clean(new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 6 }));
}
// "F-150" as plain drawn letters, height 1, starting at x=0 in the xy plane.
export function f150(depth) {
  const r = [], w = 0.62, t = 0.2;
  const L = (pts, x, holes) => r.push(place(extrude(pts, depth, holes), [x, 0, 0]));
  L([[0, 0], [t, 0], [t, .4], [.5, .4], [.5, .58], [t, .58], [t, .82], [w, .82], [w, 1], [0, 1]], 0);
  L([[0, .4], [.32, .4], [.32, .58], [0, .58]], .74);
  L([[.12, 0], [.32, 0], [.32, 1], [.16, 1], [0, .84], [0, .68], [.12, .74]], 1.2);
  L([[0, 0], [.5, 0], [w, .12], [w, .5], [.5, .62], [t, .62], [t, .82], [w, .82], [w, 1], [0, 1], [0, .45], [.42, .45], [.42, .18], [0, .18]], 1.66);
  L([[.1, 0], [.54, 0], [.64, .1], [.64, .9], [.54, 1], [.1, 1], [0, .9], [0, .1]], 2.42, [[[t, .18], [t, .82], [.44, .82], [.44, .18]]]);
  return merge(r); // total width about 3.06
}
