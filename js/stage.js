// Scene, truck state and every mode. No DOM here, so it can be rendered in tests.
import * as THREE from 'three';
import { buildTruck, FX, RX, glassP, wheelTyre } from './truck.js';
import { addExtras } from './extras.js';
import { World, noise } from './world.js';
import { PARTS } from './texts.js';
import { clamp, lerp, smooth, box, cyl, merge, ball } from './geo.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const FOCUS = { xAll: null, xEngine: ['engine'], xDrive: ['drive'], xChassis: ['chassis'], xInterior: ['interior'] };
export const COLORS = [0x1b4f8f, 0x6b6259, 0xc9ccd0, 0x8f9499, 0x2b2e33, 0x0c0d0f, 0x7d1016, 0x5c6b4a, 0xb35a22];
export const TYRE_R = { stock: .4083, t33: .419, t35: .4445, t37: .470 };
const R0 = TYRE_R.stock, MASS = 2300;

export class Stage {
  constructor(renderer, { aspect = 1.6, quality = 1 } = {}) {
    this.r = renderer; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false; renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.scene = new THREE.Scene(); this.camera = new THREE.PerspectiveCamera(30, aspect, .1, 420);
    this.world = new World(this.scene, renderer); if (quality < 1) this.world.sun.shadow.mapSize.set(1024, 1024);
    this.t = buildTruck(); this.scene.add(this.t.root); addExtras(this.t);
    this.target = V(0, .9, 0);
    this.explode = { v: 0, to: 0 }; this.open = { doors: { v: 0, to: 0 }, hood: { v: 0, to: 0 }, gate: { v: 0, to: 0 } };
    this.sel = null; this.iso = null; this.hidden = new Set(); this.xray = null; this.hl = [];
    this.off = null; this.cr = null; this.time = 0; this.dirty = 4; this.lights = false;
    this.ghost = new THREE.MeshStandardMaterial({ color: 0xa9c6e6, transparent: true, opacity: .07, depthWrite: false, roughness: .4 });
    this.shellMat = new THREE.MeshStandardMaterial({ color: 0x9db9d6, transparent: true, opacity: .2, depthWrite: false, roughness: .25, metalness: .2 });
    this.selMat = new THREE.MeshStandardMaterial({ color: 0x4aa3ff, emissive: 0x1668c4, emissiveIntensity: .55, roughness: .4, metalness: .2 });
    this.beams = [-1, 1].map(s => { const l = new THREE.SpotLight(0xfff3dd, 0, 45, .42, .7, 1.1); l.position.set(2.5, 1.02, s * .74); l.target.position.set(12, -.6, s * 1.2); this.t.body.add(l, l.target); return l; });
    this.dims = this.makeDims(); this.scene.add(this.dims.group); this.dims.group.visible = false;
    this.apply({ color: COLORS[0], rim: 'steel', tyre: 'stock', lift: 0, extras: { eSteps: true }, trim: 'xl' });
  }

  /* ---- configuration ---- */
  apply(c) {
    this.conf = { ...this.conf, ...c, extras: { ...(c.extras || this.conf?.extras || {}) } }; const f = this.conf, T = this.t, M = T.mats;
    M.paint.color.set(f.color); T.setWheels(f.rim, f.tyre);
    for (const k in T.extras) T.extras[k].forEach(m => { m.visible = !!f.extras[k]; });
    T.parts.steps.group.visible = !!f.extras.eSteps;
    for (const m of T.parts.bumperF.meshes) m.userData.off = !!f.extras.eWinch;
    const chrome = f.trim === 'lariat' || f.trim === 'xlt', body = f.trim === 'raptor' || f.trim === 'tremor';
    M.bumper.color.set(chrome ? 0xd5dade : body ? 0x2c2e31 : 0x202225); M.bumper.metalness = chrome ? 1 : .08; M.bumper.roughness = chrome ? .16 : .46;
    this.restPose(); this.refresh(); this.shadow();
  }
  get R() { return TYRE_R[this.conf.tyre]; }
  restPose() { const l = this.conf.lift / 1000; this.t.root.position.set(0, l + this.R - R0, 0); this.t.root.rotation.set(0, 0, 0); this.t.pose([-l, -l, -l, -l], 0, this.spin || 0); }
  geometry() { // clearance and angles: Ford's stock figures, shifted by the change in ride height
    const dR = this.R - R0, l = this.conf.lift / 1000, d = dR + l, deg = 180 / Math.PI, w = this.conf.extras.eWinch;
    const hf = .291 + d + (w ? .19 : 0), df = .291 / Math.tan(24.3 / deg) - dR, hr = .488 + d, dr = .488 / Math.tan(25.3 / deg) - dR;
    return { clear: Math.round(239 + dR * 1000), app: Math.atan(hf / df) * deg, dep: Math.atan(hr / dr) * deg, height: Math.round(1961 + d * 1000 + (this.conf.extras.eRack ? 184 : this.conf.extras.eBar ? 62 : 0)), stock: !dR && !l && !w };
  }

  /* ---- what is drawn and how ---- */
  refresh() {
    const T = this.t, foc = this.xray ? FOCUS[this.xray.focus] : null;
    T.root.traverse(o => {
      if (!o.isMesh || !o.userData.mat) return; const u = o.userData, id = u.part, cat = PARTS[id]?.cat;
      let m = T.mats[u.mat], vis = !this.hidden.has(id) && !u.off && !(u.extra && !this.conf.extras[u.extra]) && !u.broken;
      if (this.iso) { if (id !== this.iso) m = this.ghost; }
      else if (this.xray) { if (foc) { if (!foc.includes(cat)) m = cat === 'body' || cat === 'glass' ? this.shellMat : this.ghost; } else if (cat === 'body' || cat === 'glass') m = this.xray.level > .97 ? m : this.shellMat; }
      else if (this.weakMode && (cat === 'body' || cat === 'glass')) m = this.shellMat;
      if (id === this.sel && !u.extra) m = this.selMat;
      o.material = m; o.visible = vis; o.castShadow = !m.transparent; o.renderOrder = m === this.shellMat ? 3 : m === this.ghost ? 2 : 0;
    });
    this.shellMat.opacity = this.weakMode ? .16 : this.xray ? lerp(.05, .85, this.xray.level ?? .25) : .2;
    this.shadow();
  }
  shadow() { this.r.shadowMap.needsUpdate = true; this.dirty = Math.max(this.dirty, 3); }
  setXray(x) { this.xray = x; this.refresh(); }
  setWeak(on) { this.weakMode = on; this.refresh(); }
  select(id) { this.sel = id; this.refresh(); }
  isolate(id) { this.iso = id; this.refresh(); }
  hide(id) { this.hidden.add(id); if (this.sel === id) this.sel = null; this.refresh(); }
  showAll() { this.hidden.clear(); this.iso = null; this.sel = null; this.refresh(); }
  setLights(on) {
    this.lights = on; const M = this.t.mats; M.lamp.emissiveIntensity = on ? 3.2 : .25; M.guide.emissiveIntensity = on ? 2.2 : .35; M.drl.emissiveIntensity = on ? 2.6 : 1.0; M.red.emissiveIntensity = on ? 1.5 : .25; M.amber.emissiveIntensity = on ? .8 : .12;
    this.beams.forEach(b => { b.intensity = on ? 60 : 0; }); this.dirty = 3;
  }
  setScene(id) { this.world.setScene(id); if (this.off) this.world.stones.visible = id !== 'studio'; this.shadow(); }

  /* ---- picking and anchors ---- */
  pick(x, y) {
    const rc = this.rc ||= new THREE.Raycaster(); rc.setFromCamera({ x, y }, this.camera);
    const L = []; this.t.root.traverse(o => { if (o.isMesh && o.visible && o.userData.part && o.material !== this.ghost && o.material !== this.shellMat) L.push(o); });
    const h = rc.intersectObjects(L, false).filter(q => { let p = q.object; while (p) { if (!p.visible) return false; p = p.parent; } return true; });
    return h[0]?.object.userData.part || null;
  }
  centre(id) { const b = new THREE.Box3(); for (const m of this.t.parts[id].meshes) if (!m.userData.off) b.expandByObject(m); const c = V(); b.getCenter(c); return { c, r: b.getSize(V()).length() / 2 }; }
  world2(p, root = true) { const v = V(...p); if (root) this.t.root.localToWorld(v); return v; }
  project(v) { const p = v.clone().project(this.camera); return { x: p.x, y: p.y, front: p.z < 1 }; }

  /* ---- camera ---- */
  home(portrait) { return portrait ? { p: V(13.4, 4.6, -10.4), t: V(.1, .85, 0) } : { p: V(7.4, 2.7, -7.2), t: V(0, .85, 0) }; }
  fly(p, t, dur = .9) { this.flight = { p0: this.camera.position.clone(), t0: this.target.clone(), p1: p, t1: t, k: 0, dur }; }
  focus(id, portrait) { const { c, r } = this.centre(id); this.flyTo(c, Math.max(1.0, r), portrait); }
  flyTo(c, r, portrait, dir) {
    const d = dir ? V(...dir).normalize() : this.camera.position.clone().sub(this.target).normalize(); if (!dir) { if (c.z > .3) d.z = Math.abs(d.z); if (c.z < -.3) d.z = -Math.abs(d.z); if (c.x < -1.6) d.x = -Math.abs(d.x) - .2; if (c.x > 1.6) d.x = Math.abs(d.x) + .2; d.y = clamp(d.y, .12, .5); d.normalize(); }
    this.fly(c.clone().addScaledVector(d, (portrait ? 7.5 : 4.6) * Math.max(.55, r)), c.clone());
  }

  /* ---- dimensions ---- */
  makeDims() {
    const g = new THREE.Group(), pts = [], a = (p, q) => pts.push(...p, ...q), z = -1.55, x0 = -3.082, x1 = 2.803;
    a([x0, .02, z], [x1, .02, z]); a([x0, 0, -1], [x0, 0, z - .1]); a([x1, 0, -.9], [x1, 0, z - .1]);
    a([RX, .02, -1.28], [FX, .02, -1.28]); a([RX, 0, -1.02], [RX, 0, -1.36]); a([FX, 0, -1.02], [FX, 0, -1.36]);
    a([3.25, .02, -1.015], [3.25, .02, 1.015]); a([2.85, .02, -1.015], [3.35, .02, -1.015]); a([2.85, .02, 1.015], [3.35, .02, 1.015]);
    const h = [-3.45, 0, -1.0]; a(h, [h[0], 1.961, h[2]]); a([h[0] - .1, 1.961, h[2]], [-1.0, 1.961, h[2]]);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    g.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0xffffff })));
    return { group: g, at: { length: [-.1, .02, z], wheelbase: [0, .02, -1.28], width: [3.25, .02, 0], height: [-3.45, 1.0, -1.0] } };
  }
  setDims(on) { this.dims.group.visible = on; this.dirty = 3; }

  /* ---- off-road ---- */
  startOff(type) { this.endCrash(); if (!this.off) this.off = { x: 0, v: 0, y: 0, p: 0, r: 0, vy: 0, vp: 0, vr: 0, speed: 8, travel: [0, 0, 0, 0], k: 0 }; this.off.type = type; this.world.setTerrain(type); }
  stopOff() { if (!this.off) return; this.off = null; this.world.k = 0; this.world.setTerrain(null); this.world.dirty = true; this.world.refresh(); this.restPose(); this.shadow(); }
  stepOff(dt) {
    const o = this.off, W = this.world, R = this.R, l = this.conf.lift / 1000; o.k = Math.min(1, o.k + dt * 1.2); W.k = smooth(0, 1, o.k);
    o.v += (o.speed / 3.6 - o.v) * Math.min(1, dt * 2); W.offset += o.v * dt; W.speed = Math.min(1, o.v / 4); this.spin = (this.spin || 0) + o.v * dt / R;
    const pts = [[FX, -.8625], [FX, .8625], [RX, -.8675], [RX, .8675]], hub = pts.map(([x, z]) => { let m = -9; for (let i = -4; i <= 4; i++) { const d = i / 4.4 * R; for (const q of [-.09, .09]) m = Math.max(m, W.height(x + d, z + q) + Math.sqrt(R * R - d * d) - R); } return m; });
    // body plane that the springs would settle to
    const [a, b, c, d] = hub, y = (a + b + c + d) / 4, p = Math.atan(((a + b) - (c + d)) / 2 / (FX - RX)), r = Math.atan(((a + c) - (b + d)) / 2 / 1.73);
    const n = Math.max(1, Math.ceil(dt / .008)), h = dt / n, k = 95, cd = 11;
    for (let i = 0; i < n; i++) { o.vy += ((y - o.y) * k - o.vy * cd) * h; o.y += o.vy * h; o.vp += ((p - o.p) * k * .8 - o.vp * cd * .8) * h; o.p += o.vp * h; o.vr += ((r - o.r) * k * .8 - o.vr * cd * .8) * h; o.r += o.vr * h; }
    const tr = pts.map(([x, z], i) => hub[i] - (o.y + Math.tan(o.p) * x - Math.tan(o.r) * z)); let push = 0;
    tr.forEach(t => { push = Math.max(push, t - .15); }); if (push > 0) { o.y += push; tr.forEach((t, i) => { tr[i] -= push; }); }
    o.travel = tr.map(t => clamp(t, -.16, .15));
    const T = this.t; T.root.position.set(0, o.y + l + R - R0, 0); T.root.rotation.set(o.r * -1 * -1, 0, o.p); T.root.rotation.x = -o.r * -1; T.root.rotation.x = o.r;
    T.pose(o.travel.map(t => t - l), Math.sin(W.offset * .11) * .10, this.spin); W.refresh(this.time); this.shadow();
  }

  /* ---- crash ---- */
  startCrash(type, kmh, slow) {
    this.endCrash(); this.stopOff(); this.explode.to = this.explode.v = 0; for (const k in this.open) this.open[k].to = this.open[k].v = 0; this.poseOpen(); this.t.explode(0); this.t.root.position.y = this.conf.lift / 1000 + this.R - R0;
    const v = kmh / 3.6, D = { front: Math.min(1.0, .58 * (kmh / 56) ** 1.15), offset: Math.min(1.15, .78 * (kmh / 56) ** 1.15), side: Math.min(.62, .40 * (kmh / 32) ** 1.1), rear: Math.min(.95, .50 * (kmh / 56) ** 1.15) }[type];
    const c = this.cr = { type, v, D, kmh, slow, phase: 'run', t: 0, k: 0, dist: Math.min(13, v * .85) };
    c.info = { e: .5 * MASS * v * v / 1000, h: v * v / 19.62, g: v * v / (2 * D) / 9.81 };
    c.wall = new THREE.Group(); const con = new THREE.MeshStandardMaterial({ color: 0x9a9c9e, roughness: .95 }), yel = new THREE.MeshStandardMaterial({ color: 0xd9a514, roughness: .7 }), blk = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: .8 });
    const add = (g, m, p) => { const q = new THREE.Mesh(g, m); q.position.set(...p); q.castShadow = q.receiveShadow = true; c.wall.add(q); return q; };
    const block = (x, z, w) => { add(new THREE.BoxGeometry(1.3, 1.6, w), con, [x, .8, z]); for (let i = 0; i < Math.round(w / .4); i++) add(new THREE.BoxGeometry(.012, .28, .2), i % 2 ? yel : blk, [x - Math.sign(x) * .652, 1.25, z - w / 2 + .2 + i * .4]); };
    if (type === 'front') block(2.81 + .65, 0, 4); if (type === 'offset') block(2.81 + .65, -1.55, 2.4); if (type === 'rear') { block(-3.09 - .65, 0, 2.4); for (const z of [-.9, .9]) for (const x of [-3.4, -4.1]) add(new THREE.CylinderGeometry(.28, .28, .2, 20).rotateX(Math.PI / 2), blk, [x, .28, z]); }
    if (type === 'side') { add(new THREE.CylinderGeometry(.13, .13, 3.2, 24), con, [.42, 1.6, -1.155]); add(new THREE.CylinderGeometry(.135, .135, .3, 24), yel, [.42, 1.2, -1.155]); }
    this.scene.add(c.wall); this.prepDeform(c); this.shadow();
  }
  prepDeform(c) {
    const { type, D } = c, nz = (x, y, z) => noise(x * 5.3 + z * 3.1 + 9, y * 6.1 - z * 2.3 + 4) - .5, out = [0, 0, 0], ph = { hood: 1, fenderL: .35, fenderR: .35, grille: .2 };
    const F = (x, y, z, id) => {
      let dx = 0, dy = 0, dz = 0;
      if (type === 'side') { const a = Math.exp(-(((x - .42) / (.30 + D * .55)) ** 2)), q = smooth(.75, -1.0, z); dz = D * a * q * q; dx = -(x - .42) * .10 * a * q; const n = nz(x, y, z) * .14 * D * a * q; dz += n; dy = n * .6 + (y > 1.7 ? .10 * D * a * q : 0); }
      else {
        const f = type === 'rear' ? -1 : 1, e = f > 0 ? 2.80 : 3.08, L = D * 1.75 + .30, s = clamp((x * f - (e - L)) / L), w = type === 'offset' ? smooth(.30, -.35, z) : 1; if (s <= 0 || w <= 0) return null;
        dx = -f * D * (.35 * s + .65 * s * s) * w; const b = Math.sin(Math.PI * Math.min(1, s * .95)) * w;
        dy = (ph[id] || (id === 'bumperF' || id === 'bumperR' ? -.18 : .10)) * D * .62 * b * (id === 'hood' ? 1 - .25 * z * z : 1); if (id === 'tailgate' || id === 'box') dy = D * .16 * b;
        dz = Math.sign(z) * Math.min(1, Math.abs(z) * 1.6) * D * .13 * b + (type === 'offset' ? D * .10 * s * w : 0);
        const n = nz(x, y, z) * .20 * D * s * w; dx += n; dy += n * .7; dz += nz(z, x, y) * .16 * D * s * w;
      }
      out[0] = dx; out[1] = dy; out[2] = dz; return out;
    };
    c.F = F; c.items = [];
    this.t.root.traverse(o => {
      const u = o.userData; if (!o.isMesh || !u.part || u.shared || (u.extra && !o.visible)) return; const a = o.geometry.attributes.position, n = a.count; if (!u.orig) { u.orig = a.array.slice(); u.nrm = o.geometry.attributes.normal.array.slice(); }
      const d = new Float32Array(n * 3), [px, py, pz] = u.pivot; let hit = false; for (let i = 0; i < n; i++) { const r = F(u.orig[i * 3] + px, u.orig[i * 3 + 1] + py, u.orig[i * 3 + 2] + pz, u.part); if (r) { d[i * 3] = r[0]; d[i * 3 + 1] = r[1]; d[i * 3 + 2] = r[2]; if (Math.abs(r[0]) + Math.abs(r[1]) + Math.abs(r[2]) > 1e-4) hit = true; } }
      if (hit) c.items.push({ o, d });
    });
    c.wheels = [['wheelFL', FX, -.8625], ['wheelFR', FX, .8625], ['wheelRL', RX, -.8675], ['wheelRR', RX, .8675]].map(([id, x, z]) => { const r = F(x, .5, z, id); return [id, r ? r.map(q => q * .8) : [0, 0, 0]]; });
  }
  deform(k) {
    const c = this.cr; for (const { o, d } of c.items) { const a = o.geometry.attributes.position, s = o.userData.orig, p = a.array; for (let i = 0; i < p.length; i++) p[i] = s[i] + d[i] * k; a.needsUpdate = true; }
    for (const [id, d] of c.wheels) { const st = this.t.parts[id].nodes.steer, pv = st.userData.pivot, l = this.conf.lift / 1000; st.position.set(pv[0] + d[0] * k, pv[1] - l, pv[2] + d[2] * k); st.rotation.y = (id[5] === 'F' && c.type !== 'side' ? (id[6] === 'L' ? .35 : -.18) * Math.min(1, Math.abs(d[0]) * 2) * k : 0); }
  }
  finishNormals() { for (const { o } of this.cr.items) { o.geometry.computeVertexNormals(); o.geometry.computeBoundingSphere(); } }
  burst(c) {
    const n = 420, p = new Float32Array(n * 3), v = [], col = new Float32Array(n * 3), at = { front: [2.6, .95, 0, 1.6], offset: [2.6, .95, -.7, .8], side: [.42, 1.15, -.95, .9], rear: [-3.0, .95, 0, 1.5] }[c.type];
    for (let i = 0; i < n; i++) { const r = Math.random; p[i * 3] = at[0] + (r() - .5) * .4; p[i * 3 + 1] = at[1] + (r() - .5) * .7; p[i * 3 + 2] = at[2] + (r() - .5) * at[3]; const s = 1 + c.v * .22; v.push([(r() - .5) * s * 1.4, r() * s * 1.1, (r() - .5) * s * 1.6]); const g = i % 3; const q = g === 0 ? [.85, .93, 1] : g === 1 ? [.16, .17, .18] : [1, .72, .35]; col.set(q, i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    c.pts = new THREE.Points(g, new THREE.PointsMaterial({ size: .032, vertexColors: true })); c.pts.frustumCulled = false; c.pv = v; this.scene.add(c.pts);
    // cracked windshield
    const L = [], S = (a, h) => { const q = glassP(a, h, .010); return q; }, hub = c.type === 'side' ? [-.7, .5] : [-.35, .45], R = 15;
    for (let i = 0; i < R; i++) { const a = i / R * Math.PI * 2; let q = hub; for (let j = 1; j < 7; j++) { const e = j / 6, w = [hub[0] + Math.cos(a + Math.sin(i * 7 + j) * .08) * e * 1.3, hub[1] + Math.sin(a + Math.sin(i * 5 + j) * .08) * e * 1.0]; if (Math.abs(w[0]) > .95 || w[1] < .04 || w[1] > .97) break; L.push(...S(...q), ...S(...w)); const w2 = [hub[0] + Math.cos(a + .42) * e * 1.2, hub[1] + Math.sin(a + .42) * e * .95]; if (j < 5 && Math.abs(w2[0]) < .95 && w2[1] > .04 && w2[1] < .97) L.push(...S(...w), ...S(...w2)); q = w; } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3)); c.crack = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xe8f1f6, transparent: true, opacity: .7 })); if (c.kmh > 30) this.t.parts.windshield.nodes.main.add(c.crack);
    if (c.type === 'side') for (const m of this.t.parts.doorFL.meshes) if (m.userData.mat === 'glassDark') { m.userData.broken = true; m.visible = false; }
    // airbags
    if (c.kmh > 24 && c.type !== 'rear') { c.bags = new THREE.Group(); const bm = new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: .9 }); const B = c.type === 'side' ? [[.25, 1.45, -.70, 1.0, .42, .12], [-.65, 1.45, -.70, .8, .40, .12]] : [[.42, 1.18, -.40, .5, .62, .62], [.52, 1.22, .42, .62, .72, .74]]; for (const [x, y, z, a, b, d] of B) { const m = new THREE.Mesh(new THREE.SphereGeometry(.5, 24, 16), bm); m.position.set(x, y, c.type === 'side' ? z + c.D * .95 * Math.exp(-(((x - .42) / (.30 + c.D * .55)) ** 2)) : z); m.userData.s = [a, b, d]; c.bags.add(m); } this.t.body.add(c.bags); }
  }
  stepCrash(dt) {
    const c = this.cr, T = this.t, ax = c.type === 'side' ? 'z' : 'x', dir = c.type === 'side' ? -1 : 1, slow = c.slow ? 14 : 3.2; c.t += dt; const rear = c.type === 'rear', mv = rear ? c.wall : T.root;
    if (c.phase === 'run') { const run = c.dist / Math.max(4, c.v), k = Math.min(1, c.t / run), p = c.dist * (1 - k); if (rear) c.wall.position.x = -p; else { T.root.position[ax] = -dir * p; if (ax === 'x') { this.spin = -p / this.R; T.pose(Array(4).fill(-this.conf.lift / 1000), 0, this.spin); } } if (k >= 1) { c.phase = 'hit'; c.t = 0; mv.position[ax] = 0; this.burst(c); } this.shadow(); return; }
    if (c.pts) { const p = c.pts.geometry.attributes.position, s = dt / (c.phase === 'hit' ? slow * .5 : c.slow ? 2 : 1); for (let i = 0; i < c.pv.length; i++) { const v = c.pv[i]; if (p.array[i * 3 + 1] <= .016 && v[1] <= 0) continue; v[1] -= 9.8 * s; p.array[i * 3] += v[0] * s; p.array[i * 3 + 1] = Math.max(.015, p.array[i * 3 + 1] + v[1] * s); p.array[i * 3 + 2] += v[2] * s; } p.needsUpdate = true; this.dirty = 3; }
    if (c.bags) c.bags.children.forEach(m => { const g = smooth(.25, .6, c.k) * (1 - .35 * smooth(1.2, 3, c.phase === 'rest' ? c.t : 0)); m.scale.set(...m.userData.s.map(q => Math.max(.001, q * g))); });
    if (c.phase === 'hit') { const dur = 2 * c.D / c.v * slow, u = Math.min(1, c.t / dur); c.k = 1 - (1 - u) ** 2; this.deform(c.k); const mvd = c.D * c.k; if (rear) { c.wall.position.x = mvd; } else T.root.position[ax] = dir * mvd; T.root.rotation.z = c.type === 'side' ? 0 : (rear ? .5 : -1) * .035 * Math.sin(u * Math.PI) * Math.min(1, c.v / 15); T.root.rotation.x = c.type === 'side' ? -.06 * Math.sin(u * Math.PI) : 0; T.root.rotation.y = c.type === 'offset' ? .10 * c.k * Math.min(1, c.v / 14) : 0; this.shake = .05 * (1 - u) * Math.min(1.4, c.v / 15); if (((c.f = (c.f || 0) + 1) % 4) === 0) this.finishNormals(); if (u >= 1) { c.phase = 'rest'; c.t = 0; this.finishNormals(); } this.shadow(); }
    else if (c.phase === 'rest' && c.t < 1.1) { const u = 1 - (1 - Math.min(1, c.t / 1.0)) ** 3, b = .22 * Math.min(1, c.v / 14) * u; if (rear) T.root.position.x = b * 4; else T.root.position[ax] = dir * (c.D - b); this.shake = 0; this.shadow(); }
  }
  endCrash() {
    const c = this.cr; if (!c) return; for (const { o } of c.items) { const g = o.geometry; g.attributes.position.array.set(o.userData.orig); g.attributes.normal.array.set(o.userData.nrm); g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; g.computeBoundingSphere(); }
    this.scene.remove(c.wall); if (c.pts) this.scene.remove(c.pts); if (c.crack) c.crack.removeFromParent(); if (c.bags) c.bags.removeFromParent(); this.t.root.traverse(o => { if (o.userData.broken) o.userData.broken = false; });
    for (const id of ['wheelFL', 'wheelFR', 'wheelRL', 'wheelRR']) { const s = this.t.parts[id].nodes.steer; s.position.set(...s.userData.pivot); s.rotation.set(0, 0, 0); }
    this.cr = null; this.shake = 0; this.spin = 0; this.restPose(); this.refresh();
  }

  /* ---- frame ---- */
  poseOpen() { const P = this.t.parts, o = this.open; for (const [id, s, m] of [['doorFL', -1, 1.1], ['doorFR', 1, 1.1], ['doorRL', -1, 1.0], ['doorRR', 1, 1.0]]) P[id].nodes.hinge.rotation.y = s * m * o.doors.v; P.hood.nodes.hinge.rotation.z = -.0 + o.hood.v * .95; P.tailgate.nodes.hinge.rotation.z = o.gate.v * 1.52; }
  update(dt) {
    dt = Math.min(dt, .05); this.time += dt; let mv = false; const ease = o => { if (Math.abs(o.to - o.v) < .0005) { if (o.v !== o.to) { o.v = o.to; return true; } return false; } o.v += (o.to - o.v) * Math.min(1, dt * 7); return true; };
    if (ease(this.explode)) { this.t.explode(this.explode.v); if (!this.off && !this.cr) this.t.root.position.y = this.conf.lift / 1000 + this.R - R0 + smooth(.3, .9, this.explode.v) * .85; mv = true; }
    let op = false; for (const k in this.open) op = ease(this.open[k]) || op; if (op) { this.poseOpen(); mv = true; }
    if (this.off) { this.stepOff(dt); mv = true; } if (this.cr) { this.stepCrash(dt); mv = this.cr.phase !== 'rest' || this.cr.t < 4; }
    if (this.flight) { const f = this.flight; f.k = Math.min(1, f.k + dt / f.dur); const e = smooth(0, 1, f.k); this.camera.position.lerpVectors(f.p0, f.p1, e); this.target.lerpVectors(f.t0, f.t1, e); if (f.k >= 1) this.flight = null; this.dirty = 3; }
    if (mv) this.shadow(); return this.dirty-- > 0;
  }
  render() { const s = this.shake || 0, c = this.camera, p = c.position; if (s) { const a = p.y; p.y += Math.sin(this.time * 71) * s; this.r.render(this.scene, c); p.y = a; } else this.r.render(this.scene, c); }
}
