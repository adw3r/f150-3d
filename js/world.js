// Sky, ground, lights and the scrolling off-road terrain.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './geo.js';

export const SCENES = {
  dusk:   { top: 0x1d2540, mid: 0x6d5a78, low: 0xe8a07a, sun: 0xffc9a0, sunI: 2.6, dir: [-6, 3.4, -7], hemi: [0xb3c0ea, 0x6a5145, 1.5], ground: 0x7a6353, fog: 0xa9786c, exp: 1.12, stars: .35, env: 1.5 },
  day:    { top: 0x2f6fb8, mid: 0x86b7dd, low: 0xdfeaf0, sun: 0xfff4e2, sunI: 3.4, dir: [6, 8, -4], hemi: [0xd6e8ff, 0xa89880, 1.7], ground: 0x9a8268, fog: 0xcfdde3, exp: 1.0, stars: 0, env: 1.5 },
  night:  { top: 0x05070f, mid: 0x101a30, low: 0x24375a, sun: 0x9db8ff, sunI: 1.8, dir: [5, 7, -5], hemi: [0x6d86c4, 0x25232a, 1.3], ground: 0x4a4a52, fog: 0x18243c, exp: 1.25, stars: 1, env: 1.1 },
  studio: { top: 0x26292e, mid: 0x3a3e44, low: 0x4c5157, sun: 0xffffff, sunI: 2.0, dir: [3, 9, -4], hemi: [0xe8eef5, 0x555a60, .8], ground: 0x6d7074, fog: 0x3a3e44, exp: 1.0, stars: 0, env: 1.15 },
};

const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(hash(i, j), hash(i + 1, j), u), lerp(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

function groundTexture(size = 256) {
  const d = new Uint8Array(size * size * 4), wrap = (x, y, f) => { // tileable value noise
    const X = x / size * f, Y = y / size * f, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), h = (p, q) => hash(((p % f) + f) % f + f * 7, ((q % f) + f) % f);
    return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), v);
  };
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let n = wrap(x, y, 6) * .35 + wrap(x, y, 17) * .28 + wrap(x, y, 48) * .22 + hash(x, y) * .15;
    if (hash(x * 3.1, y * 1.7) > .994) n += .22;
    const c = clamp(.62 + n * .55) * 255, k = (y * size + x) * 4; d[k] = d[k + 1] = d[k + 2] = c; d[k + 3] = 255;
  }
  const t = new THREE.DataTexture(d, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
const skyMat = () => new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color() }, mid: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, dir: { value: new THREE.Vector3(0, 1, 0) }, stars: { value: 0 }, glow: { value: 1 } },
  vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform vec3 top,mid,low,sun,dir;uniform float stars,glow;varying vec3 v;
  float h(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
  void main(){vec3 d=normalize(v);float y=max(d.y,0.);vec3 c=mix(low,mid,smoothstep(0.,.20,y));c=mix(c,top,smoothstep(.12,.62,y));
  vec3 s=normalize(vec3(dir.x,dir.y*.25,dir.z));float g=max(dot(d,s),0.);c+=sun*glow*(pow(g,6.)*.16+pow(g,60.)*.20);
  if(stars>0.){vec3 q=floor(d*170.);c+=vec3(step(.9975,h(q)))*stars*smoothstep(.12,.5,y)*h(q+3.);}
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  }`,
});

/* terrain heights: x along the road, z across */
export const TERRAIN = {
  trail: (x, z) => .055 * Math.sin(x * 1.5 + Math.sin(z * .9)) + .05 * (noise(x * 1.1 + 40, z * 1.1) - .5) * 2 + .05 * Math.sin(x * .43 + 1) + .035 * Math.max(0, Math.sin(x * 2.3 + (z > 0 ? 1.6 : 0))) - .04 * Math.exp(-((Math.abs(z) - .86) ** 2) / .05),
  rocks: (x, z) => { let h = 0; for (const [f, a, o] of [[.62, .30, 3], [1.15, .20, 17]]) { const n = noise(x * f + o, z * f * 1.1 + o * 2); h += a * smooth(.50, .72, n); } return h + .03 * noise(x * 4, z * 4) - .10; },
  dunes: (x, z) => .62 * Math.sin(x * .46) + .22 * Math.sin(x * .93 + z * .35 + 1.3) + .10 * Math.sin(z * .8 + x * .3),
  ford: (x, z) => { const k = ((x % 26) + 26) % 26; return -.62 * smooth(5, 10, k) * (1 - smooth(17, 22, k)) + .05 * noise(x * 1.7, z * 1.7) + .02 * Math.sin(x * 2.1 + z); },
  side: (x, z) => z * Math.tan(20 * Math.PI / 180) + .04 * (noise(x * 1.3, z * 1.3) - .5),
};

export class World {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer; this.offset = 0; this.type = null; this.k = 0;
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(180, 40, 24), skyMat()); this.sky.frustumCulled = false; this.sky.renderOrder = -10;
    scene.add(this.sky);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -.0004; this.sun.shadow.normalBias = .025;
    Object.assign(this.sun.shadow.camera, { left: -5.5, right: 5.5, top: 5.5, bottom: -5.5, near: 2, far: 34 });
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.fill = new THREE.DirectionalLight(0xffffff, .7); this.fill.position.set(7, 3, 6);
    scene.add(this.sun, this.sun.target, this.hemi, this.fill);
    scene.fog = new THREE.Fog(0xffffff, 24, 150);
    this.tex = groundTexture(); this.texFar = this.tex.clone(); this.texFar.needsUpdate = true;
    // near terrain grid
    const NX = 150, NZ = 64, LX = 44, LZ = 28; this.dim = { NX, NZ, LX, LZ };
    const g = new THREE.PlaneGeometry(LX, LZ, NX, NZ); g.rotateX(-Math.PI / 2); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
    this.gmat = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: .97, map: this.tex, vertexColors: true });
    this.near = new THREE.Mesh(g, this.gmat); this.near.receiveShadow = true; scene.add(this.near);
    const sh = new THREE.Shape(); sh.absarc(0, 0, 175, 0, Math.PI * 2); const ho = new THREE.Path(); ho.moveTo(-LX / 2, -LZ / 2); ho.lineTo(LX / 2, -LZ / 2); ho.lineTo(LX / 2, LZ / 2); ho.lineTo(-LX / 2, LZ / 2); ho.closePath(); sh.holes.push(ho);
    const fg = new THREE.ShapeGeometry(sh, 40); fg.rotateX(-Math.PI / 2);
    this.fmat = new THREE.MeshStandardMaterial({ color: 0x777777, roughness: .97, map: this.tex });
    this.far = new THREE.Mesh(fg, this.fmat); scene.add(this.far);
    this.mapUV(1);
    { const uv = fg.attributes.uv, p = fg.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 7, p.getZ(i) / 7); }
    // mesas
    this.hills = new THREE.Group(); scene.add(this.hills);
    this.hillMats = [0, 1, 2].map(() => new THREE.MeshBasicMaterial({ fog: false }));
    [[150, 26, 11], [125, 17, 37], [100, 8, 71]].forEach(([R, H, seed], k) => {
      const n = 360, pos = [], ix = [];
      const ring = f => { const u = f * 26; let h = 0; for (const [q, a] of [[1, 1], [2.3, .5]]) { const v = noise(u * q + seed, seed * 1.3); h += a * (k === 2 ? v * .8 : smooth(.52, .60, v) * .75 + smooth(.70, .75, v) * .3 + v * .16); } return h * H * .62; };
      for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, f = i / n, h = lerp(ring(f), ring(f - 1), smooth(.93, 1, f)); pos.push(Math.cos(a) * R, -3, Math.sin(a) * R, Math.cos(a) * R, h, Math.sin(a) * R); if (i < n) { const q = i * 2; ix.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } }
      const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mg.setIndex(ix);
      this.hillMats[k].side = THREE.DoubleSide; const m = new THREE.Mesh(mg, this.hillMats[k]); m.renderOrder = -9 + k; this.hills.add(m);
    });
    // garage
    this.garage = new THREE.Group(); scene.add(this.garage); this.garage.visible = false;
    const wall = new THREE.MeshStandardMaterial({ color: 0x59606a, roughness: .9, side: THREE.BackSide }), strip = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const room = new THREE.Mesh(new THREE.BoxGeometry(17, 6.4, 13), wall); room.position.y = 3.19; this.garage.add(room);
    for (const z of [-3.4, 0, 3.4]) { const m = new THREE.Mesh(new THREE.BoxGeometry(9, .06, .22), strip); m.position.set(0, 6.0, z); this.garage.add(m); }
    const dark = new THREE.MeshStandardMaterial({ color: 0x2b3038, roughness: .6, metalness: .3 }), red = new THREE.MeshStandardMaterial({ color: 0x8c2a20, roughness: .45, metalness: .3 }), wood = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: .8 });
    const b = (w, h, d, x, y, z, m) => { const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); q.position.set(x, y, z); q.receiveShadow = true; this.garage.add(q); };
    for (let i = 0; i < 6; i++) b(.10, .95, 5.6, -8.42, .55 + i * .98, 0, dark);             // roll-up door
    b(4.6, .08, .8, 1.5, .95, 6.0, wood); for (const x of [-.6, 3.6]) b(.1, .95, .7, x, .47, 6.0, dark); // bench
    b(1.2, 1.35, .6, 5.6, .68, 6.05, red); for (let i = 0; i < 5; i++) b(1.12, .02, .02, 5.6, .25 + i * .24, 5.74, dark);
    b(3.4, 1.4, .05, 1.5, 2.2, 6.44, dark); for (let i = 0; i < 9; i++) b(.05, .35 + (i % 3) * .14, .04, .2 + i * .33, 2.3, 6.40, i % 2 ? red : wood);
    for (const [x, y] of [[-5.5, .2], [-5.5, .42], [-5.5, .64], [-4.6, .2], [-4.6, .42]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(.30, .11, 10, 28), new THREE.MeshStandardMaterial({ color: 0x17181a, roughness: .95 })); t.rotation.x = Math.PI / 2; t.position.set(x, y, 5.6); this.garage.add(t); }
    // soft contact shadow
    const s = 64, d = new Uint8Array(s * s * 4); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const u = Math.abs(x / (s - 1) * 2 - 1), v = Math.abs(y / (s - 1) * 2 - 1); d[(y * s + x) * 4 + 3] = 200 * (1 - smooth(.55, 1, u)) * (1 - smooth(.35, 1, v)); }
    const ct = new THREE.DataTexture(d, s, s); ct.magFilter = THREE.LinearFilter; ct.needsUpdate = true;
    this.contact = new THREE.Mesh(new THREE.PlaneGeometry(6.6, 3.0), new THREE.MeshBasicMaterial({ map: ct, transparent: true, depthWrite: false, color: 0 })); this.contact.rotation.x = -Math.PI / 2; this.contact.position.y = .006; this.contact.renderOrder = 1; scene.add(this.contact);
    // water and stones
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(LX, LZ, 60, 30).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: 0x35504f, roughness: .08, metalness: .1, transparent: true, opacity: .78 })); this.water.position.y = -.10; this.water.visible = false; scene.add(this.water);
    const st = new THREE.DodecahedronGeometry(1, 0); this.smat = new THREE.MeshStandardMaterial({ color: 0x8a7a6c, roughness: .95, flatShading: true });
    this.stones = new THREE.InstancedMesh(st, this.smat, 150); this.stones.castShadow = this.stones.receiveShadow = true; this.stones.frustumCulled = false; this.stones.visible = false; scene.add(this.stones);
    this.sd = Array.from({ length: 150 }, (_, i) => ({ x: hash(i, 1) * LX, z: (hash(i, 2) > .5 ? 1 : -1) * (1.7 + hash(i, 3) ** 1.5 * 11), s: .05 + hash(i, 4) ** 3 * .42, r: hash(i, 5) * 6 }));
    this.setScene('dusk'); this.refresh();
  }
  mapUV() { const g = this.near.geometry, uv = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 7, p.getZ(i) / 7); uv.needsUpdate = true; }
  setScene(id) {
    const S = SCENES[id]; this.id = id; const u = this.sky.material.uniforms;
    u.top.value.set(S.top); u.mid.value.set(S.mid); u.low.value.set(S.low); u.sun.value.set(S.sun); u.dir.value.set(...S.dir).normalize(); u.stars.value = S.stars; u.glow.value = id === 'dusk' ? 1.6 : id === 'day' ? .7 : id === 'night' ? .3 : 0;
    this.sun.color.set(S.sun); this.sun.intensity = S.sunI; this.sun.position.set(...S.dir).normalize().multiplyScalar(15);
    this.hemi.color.set(S.hemi[0]); this.hemi.groundColor.set(S.hemi[1]); this.hemi.intensity = S.hemi[2]; this.fill.intensity = { night: .3, day: 1.5, dusk: 1.1, studio: 1.2 }[id]; this.fill.color.set(S.mid);
    const st = id === 'studio'; this.gmat.color.set(S.ground); this.fmat.color.set(S.ground); this.smat.color.set(S.ground).multiplyScalar(1.25);
    this.gmat.roughness = this.fmat.roughness = st ? .55 : .97; this.garage.visible = st; this.hills.visible = !st;
    const low = new THREE.Color(S.low), base = new THREE.Color(S.ground).multiplyScalar(.45);
    this.hillMats.forEach((m, k) => m.color.copy(base).lerp(low, [.62, .38, .12][k]).lerp(new THREE.Color(S.mid), .25));
    this.scene.fog.color.set(S.fog); this.scene.fog.near = st ? 60 : 24; this.renderer.toneMappingExposure = S.exp;
    this.makeEnv(S, st);
  }
  makeEnv(S, st) {
    const e = new THREE.Scene(), sky = new THREE.Mesh(this.sky.geometry, this.sky.material); sky.scale.setScalar(.3); e.add(sky);
    const gr = new THREE.Mesh(new THREE.CircleGeometry(50, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(S.ground).multiplyScalar(.55) })); gr.rotation.x = -Math.PI / 2; gr.position.y = -1; e.add(gr);
    const card = (c, i, w, h, p) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...p); m.lookAt(0, 0, 0); e.add(m); };
    const k = S.env;
    if (st) for (const z of [-4, 0, 4]) card(0xffffff, 7, 14, .9, [0, 8, z]);
    else { card(S.sun, 2.4 * k, 9, 3, [-12, 12, -15]); card(0xffffff, 1.6 * k, 26, 3, [4, 20, 4]); card(S.mid, 2.2 * k, 14, 6, [18, 6, 12]); }
    const pm = new THREE.PMREMGenerator(this.renderer), old = this.env; this.env = pm.fromScene(e, .03).texture; this.scene.environment = this.env; if (old) old.dispose(); pm.dispose();
  }
  height(x, z) { return this.type ? TERRAIN[this.type](x + this.offset, z) * this.k : 0; }
  setTerrain(type) { this.type = type; this.water.visible = type === 'ford'; this.stones.visible = !!type && this.id !== 'studio'; this.contact.visible = !type; this.refresh(); }
  refresh(t = 0) {
    const { LX, LZ } = this.dim, p = this.near.geometry.attributes.position, c = this.near.geometry.attributes.color, a = p.array;
    if (this.type || this.dirty) {
      for (let i = 0; i < p.count; i++) {
        const x = a[i * 3], z = a[i * 3 + 2], e = (1 - smooth(LX * .36, LX * .5, Math.abs(x))) * (1 - smooth(LZ * .30, LZ * .5, Math.abs(z)));
        const h = this.height(x, z) * e; a[i * 3 + 1] = h;
        const s = this.type === 'rocks' ? 1 + clamp(h * 1.4, -.25, .45) : this.type === 'ford' ? 1 - .45 * smooth(-.02, -.3, h) : 1; c.array[i * 3] = c.array[i * 3 + 1] = c.array[i * 3 + 2] = s;
      }
      p.needsUpdate = c.needsUpdate = true; this.near.geometry.computeVertexNormals(); this.dirty = !!this.type;
      this.tex.offset.x = this.offset / 7 % 1;
      const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
      this.sd.forEach((s, i) => { const x = ((s.x - this.offset) % LX + LX) % LX - LX / 2, e = (1 - smooth(LX * .36, LX * .5, Math.abs(x))) * (1 - smooth(LZ * .30, LZ * .5, Math.abs(s.z))); M.compose(V.set(x, this.height(x, s.z) * e + s.s * .2, s.z), Q.setFromEuler(E.set(s.r, s.r * 2, 0)), S.set(s.s, s.s * .7, s.s)); this.stones.setMatrixAt(i, M); });
      this.stones.instanceMatrix.needsUpdate = true;
    }
    if (this.water.visible) { const w = this.water.geometry.attributes.position; for (let i = 0; i < w.count; i++) { const x = w.getX(i), z = w.getZ(i); w.setY(i, .012 * Math.sin(x * 2.2 + t * 2.4) + .010 * Math.sin(z * 3 + x + t * 3) + .05 * Math.exp(-((Math.hypot(x - 1, z * 1.4) - 2.6) ** 2) * 1.4) * this.k * (this.speed || 0)); } w.needsUpdate = true; this.water.geometry.computeVertexNormals(); }
  }
}
