// Ford F-150, 14th generation, SuperCrew 5.5-ft box, 4x4. Own procedural model, metres.
// Axes: x forward, y up, z to the right (passenger side). Origin: ground, middle of the wheelbase.
// Fixed points come from Ford's Body Builders Layout Book and 2021 technical specifications:
// wheelbase 3694, front overhang 955, rear overhang 1235, front axle to back of cab 3002, box gap 16,
// body width 2030, bumper width 1970, height 1961, windshield 56.5 deg, box floor 1130 below the roof,
// box 1705 x 1285/1656 x 543, rear frame width 972, rail width 72, frame end 1031 behind the axle, track 1725/1735.
import * as THREE from 'three';
import { merge, mirrorZ, clamp, smooth } from './geo.js';
import { FX, RX, TF, TR, HUB } from './surf.js';
import { makeMaterials } from './mats.js';
import { TYRES, wheelTyre, wheelRim } from './wheels.js';
import { buildFront } from './front.js';
import { buildCab } from './cab.js';
import { buildRear } from './rear.js';
import { buildCabin } from './cabin.js';
import { buildMech } from './mech.js';
export * from './surf.js';
export { TYRES, wheelTyre, wheelRim, makeMaterials };

/* ---------- the truck ---------- */
export function buildTruck() {
  const mats = makeMaterials(), root = new THREE.Group(), body = new THREE.Group(), parts = {}, bin = {};
  root.add(body);
  // explode: direction, distance, window of the slider
  const def = (id, vec, t0, t1, carrier = body) => {
    const g = new THREE.Group(); g.name = id; carrier.add(g);
    parts[id] = { id, group: g, vec: new THREE.Vector3(...vec), t0, t1, nodes: {}, meshes: [] };
    node(id, 'main', [0, 0, 0]);
  };
  const node = (id, name, pivot) => { const g = new THREE.Group(); g.position.set(...pivot); g.userData.pivot = pivot; parts[id].group.add(g); parts[id].nodes[name] = g; return g; };
  const add = (id, mat, geo, n = 'main') => { const k = id + '|' + n + '|' + mat; (bin[k] ||= []).push(...(Array.isArray(geo) ? geo : [geo])); };
  const both = (id, mat, geo, n) => { for (const g of Array.isArray(geo) ? geo : [geo]) add(id, mat, [g, mirrorZ(g)], n); };

  const chassis = new THREE.Group(); root.add(chassis);

  const ctx = { def, node, add, both, parts, chassis };
  for (const f of [buildFront, buildCab, buildRear, buildCabin, buildMech]) f(ctx);

  /* wheels */
  for (const [id, x, z, vz] of [['wheelFL', FX, -TF, -1], ['wheelFR', FX, TF, 1], ['wheelRL', RX, -TR, -1], ['wheelRR', RX, TR, 1]]) {
    def(id, [0, 0, vz * 1.0], .08, .38, chassis);
    const st = node(id, 'steer', [x, HUB, z]), sp = new THREE.Group(); st.add(sp); parts[id].spin = sp; parts[id].s = vz;
  }

  /* merge */
  for (const k in bin) {
    const [id, n, mat] = k.split('|'), P = parts[id], nd = P.nodes[n], g = merge(bin[k]);
    g.translate(-nd.userData.pivot[0], -nd.userData.pivot[1], -nd.userData.pivot[2]);
    const m = new THREE.Mesh(g, mats[mat]); m.userData = { part: id, mat, pivot: nd.userData.pivot };
    m.castShadow = !/glass|lens/.test(mat); m.receiveShadow = true; nd.add(m); P.meshes.push(m);
  }
  const truck = { root, body, chassis, parts, mats, conf: {}, extras: {} };
  truck.setWheels = (rim, tyreKey) => {
    for (const id of ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']) {
      const P = parts[id]; P.spin.clear(); P.meshes.length = 0;
      const [r, nuts, barrel] = wheelRim(rim), dark = rim === 'sport' || rim === 'bead';
      for (const [g, m] of [[wheelTyre(tyreKey), 'rubber'], [r, dark ? 'rimDark' : 'rim'], [nuts, 'chrome'], [barrel, 'barrel']]) {
        const me = new THREE.Mesh(g, mats[m]); me.userData = { part: id, mat: m, shared: true }; me.castShadow = me.receiveShadow = true;
        if (P.s < 0) me.rotation.y = Math.PI; P.spin.add(me); P.meshes.push(me);
      }
    }
    truck.R = TYRES[tyreKey].d / 2000;
  };
  // travel: wheel movement relative to the body (up positive), metres
  truck.pose = (tr = [0, 0, 0, 0], steer = 0, spin = null) => {
    const [fl, fr, rl, rr] = tr, N = (p, n) => parts[p].nodes[n];
    const fw = (id, w, s, d) => {
      const st = N(id, 'steer'); st.position.y = HUB + d; st.rotation.y = steer;
      const br = N('brakesF', w); br.position.y = HUB + d; br.rotation.y = steer;
      N('armsF', 'lo' + w).rotation.x = -s * Math.asin(clamp(d / .335, -.8, .8));
      N('armsF', 'up' + w).rotation.x = -s * Math.asin(clamp(d / .30, -.8, .8));
      const kn = N('armsF', 'kn' + w); kn.position.y = HUB + d; kn.rotation.y = steer;
      N('coilovers', w).scale.y = clamp(1 - d * .55 / .56, .6, 1.5);
      N('halfshafts', w).rotation.x = -s * Math.atan(d / .44);
    };
    fw('wheelFL', 'L', -1, fl); fw('wheelFR', 'R', 1, fr);
    const mid = (rl + rr) / 2, roll = Math.atan((rl - rr) / (2 * TR));
    const ax = N('axleR', 'axle'); ax.position.y = HUB + mid; ax.rotation.x = roll;
    for (const [w, s, id] of [['L', -1, 'wheelRL'], ['R', 1, 'wheelRR']]) {
      const y = mid - Math.sin(roll) * s * TR;
      for (const n of [N(id, 'steer'), N('brakesR', w)]) { n.position.y = HUB + y; n.rotation.x = roll; }
      const ly = mid - Math.sin(roll) * s * .52;
      const lf = N('leaf', w); lf.scale.y = clamp(1 - ly * 5.5, -.6, 2.4); lf.position.y = .60 + ly * .28;
      N('shocksR', w).scale.y = clamp(1 - ly / .44, .5, 1.6);
    }
    N('axleR', 'axle');
    parts.shaftR.nodes.main.rotation.z = 0; parts.shaftR.nodes.main.position.y = mid * .5;
    if (spin != null) for (const id of ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']) parts[id].spin.rotation.z = -spin;
  };
  truck.explode = t => { for (const id in parts) { const p = parts[id]; p.group.position.copy(p.vec).multiplyScalar(smooth(p.t0, p.t1, t)); splitLR(p, smooth(p.t0, p.t1, t)); } };
  // pairs move apart sideways as well
  const spread = { mirrors: .55, liners: .55, turbos: .35, armsF: .45, coilovers: .45, brakesF: .55, brakesR: .55, leaf: .40, shocksR: .35, halfshafts: .30 };
  function splitLR(p, k) { const d = spread[p.id]; if (!d) return; for (const n in p.nodes) { const s = n.endsWith('R') ? 1 : n.endsWith('L') ? -1 : 0; if (s) p.nodes[n].position.z = p.nodes[n].userData.pivot[2] + s * d * k; } }
  truck.setWheels('steel', 'stock'); truck.pose();
  return truck;
}