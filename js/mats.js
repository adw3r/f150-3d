import * as THREE from 'three';
/* ---------- materials ---------- */
export function makeMaterials() {
  const S = o => new THREE.MeshStandardMaterial(o);
  const m = {
    paint: new THREE.MeshPhysicalMaterial({ color: 0x1b4f8f, metalness: 0.4, roughness: 0.46, clearcoat: .8, clearcoatRoughness: 0.12 }),
    black: S({ color: 0x101214, roughness: 0.62, metalness: 0.1 }),
    gloss: S({ color: 0x07080a, roughness: 0.16, metalness: 0.4 }),
    trim: S({ color: 0x24272b, roughness: 0.75 }),
    plastic: S({ color: 0x1c1d1f, roughness: 0.62, metalness: 0.05 }),
    bumper: S({ color: 0x202225, roughness: 0.46, metalness: 0.08 }),
    reflector: S({ color: 0xb4bbc2, roughness: 0.14, metalness: 1, envMapIntensity: 1.0, side: THREE.DoubleSide }),
    housing: S({ color: 0x9fa6ad, roughness: 0.42, metalness: 0.5, side: THREE.DoubleSide }),
    guide: S({ color: 0xf4f8fb, roughness: 0.25, emissive: 0xeaf4ff, emissiveIntensity: 0.35 }),
    rubber: S({ color: 0x141414, roughness: 0.94 }),
    chrome: S({ color: 0xdfe3e8, roughness: 0.13, metalness: 1 }),
    alu: S({ color: 0xaeb4ba, roughness: 0.36, metalness: 0.9 }),
    cast: S({ color: 0x80868c, roughness: 0.58, metalness: 0.7 }),
    steel: S({ color: 0x4b5057, roughness: 0.5, metalness: 0.75 }),
    frame: S({ color: 0x1c1e21, roughness: 0.55, metalness: 0.5 }),
    rim: S({ color: 0x8b9095, roughness: 0.42, metalness: 0.55 }),
    rimDark: S({ color: 0x17191c, roughness: 0.4, metalness: 0.7 }),
    barrel: S({ color: 0x3b3f45, roughness: 0.5, metalness: 0.7, side: THREE.DoubleSide }),
    disc: S({ color: 0x9aa0a6, roughness: 0.3, metalness: 1 }),
    caliper: S({ color: 0x5d636a, roughness: 0.5, metalness: 0.6 }),
    spring: S({ color: 0x2f3338, roughness: 0.45, metalness: 0.6 }),
    copper: S({ color: 0x8d5b3c, roughness: 0.45, metalness: 0.8 }),
    heat: S({ color: 0x77706a, roughness: 0.5, metalness: 0.85 }),
    leather: S({ color: 0x2f3236, roughness: 0.72 }),
    cloth: S({ color: 0x3a3d42, roughness: 0.9 }),
    carpet: S({ color: 0x1a1b1d, roughness: 1 }),
    liner: S({ color: 0x1b1d1f, roughness: 0.9 }),
    red: S({ color: 0xa30c14, roughness: 0.16, emissive: 0xff1a1a, emissiveIntensity: 0.12 }),
    amber: S({ color: 0xe06a0c, roughness: 0.3, emissive: 0xff6a00, emissiveIntensity: 0.12 }),
    drl: S({ color: 0xffffff, roughness: 0.3, emissive: 0xeaf4ff, emissiveIntensity: 1.6 }),
    clear: S({ color: 0xe6e9ec, roughness: 0.18, metalness: 0.35, emissive: 0xffffff, emissiveIntensity: 0.05 }),
    lamp: S({ color: 0xdfe8f2, roughness: 0.08, metalness: 0.3, emissive: 0xf2f7ff, emissiveIntensity: 0.25 }),
    screen: S({ color: 0x0a1420, roughness: 0.2, emissive: 0x3f7fb8, emissiveIntensity: 0.7 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x1c2b30, roughness: 0.04, metalness: 0, transparent: true, opacity: 0.42, envMapIntensity: .8, side: THREE.DoubleSide, depthWrite: false }),
    glassDark: new THREE.MeshPhysicalMaterial({ color: 0x0a1012, roughness: 0.05, transparent: true, opacity: 0.78, envMapIntensity: .55, side: THREE.DoubleSide, depthWrite: false }),
    lens: new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.13, envMapIntensity: 1.3, depthWrite: false }),
    orange: S({ color: 0xd8641c, roughness: 0.5 }),
    rope: S({ color: 0x8c2f22, roughness: 0.9 }),
    letters: S({ color: 0xc9cfd6, roughness: 0.25, metalness: 0.9 }),
  };
  for (const k in m) m[k].name = k;
  return m;
}

