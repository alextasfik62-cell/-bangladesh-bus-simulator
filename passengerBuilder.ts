import * as THREE from 'three';

export interface SeatAnchor {
  position: THREE.Vector3;
  isUpperDeck: boolean;
  isWindowSeat: boolean;
}

export interface SeatedPassengerRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  phase: number;
  baseHeadY: number;
}

export interface DriverRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
}

const SKIN_TONES = ['#c68b59', '#b07243', '#8d5524', '#d8a47f', '#9c6438'];
const SHIRT_COLORS = [
  '#1e40af',
  '#0f766e',
  '#9f1239',
  '#374151',
  '#b45309',
  '#4338ca',
  '#047857',
  '#7c2d12',
  '#0369a1',
  '#6d28d9',
];
const PANTS_COLORS = ['#1e293b', '#111827', '#334155', '#27272a', '#1f2937'];
const HAIR_COLORS = ['#0f1115', '#1c1917', '#292524'];
const HIJAB_COLORS = ['#f8fafc', '#0f766e', '#be123c', '#1e3a8a', '#d97706', '#475569'];

interface SharedPassengerAssets {
  torsoGeo: THREE.BufferGeometry;
  pelvisGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  neckGeo: THREE.BufferGeometry;
  hairCapGeo: THREE.BufferGeometry;
  hairBunGeo: THREE.BufferGeometry;
  hijabGeo: THREE.BufferGeometry;
  noseGeo: THREE.BufferGeometry;
  eyeGeo: THREE.BufferGeometry;
  upperArmGeo: THREE.BufferGeometry;
  forearmGeo: THREE.BufferGeometry;
  thighGeo: THREE.BufferGeometry;
  calfGeo: THREE.BufferGeometry;
  shoeGeo: THREE.BufferGeometry;
  eyeMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  skinMats: THREE.MeshStandardMaterial[];
  shirtMats: THREE.MeshStandardMaterial[];
  pantsMats: THREE.MeshStandardMaterial[];
  hairMats: THREE.MeshStandardMaterial[];
  hijabMats: THREE.MeshStandardMaterial[];
  driverShirtMat: THREE.MeshStandardMaterial;
  driverCapMat: THREE.MeshStandardMaterial;
}

let cachedAssets: SharedPassengerAssets | null = null;

function getSharedAssets(): SharedPassengerAssets {
  if (cachedAssets) return cachedAssets;

  const torsoGeo = new THREE.BoxGeometry(0.32, 0.42, 0.18);
  const pelvisGeo = new THREE.BoxGeometry(0.31, 0.12, 0.24);
  const headGeo = new THREE.SphereGeometry(0.102, 12, 10);
  const neckGeo = new THREE.CylinderGeometry(0.042, 0.048, 0.08, 8);
  const hairCapGeo = new THREE.SphereGeometry(0.107, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const hairBunGeo = new THREE.SphereGeometry(0.052, 8, 8);
  const hijabGeo = new THREE.CylinderGeometry(0.108, 0.145, 0.24, 12);
  const noseGeo = new THREE.BoxGeometry(0.022, 0.03, 0.026);
  const eyeGeo = new THREE.BoxGeometry(0.02, 0.014, 0.012);

  const upperArmGeo = new THREE.CylinderGeometry(0.042, 0.036, 0.24, 8);
  const forearmGeo = new THREE.CylinderGeometry(0.034, 0.028, 0.23, 8);
  const thighGeo = new THREE.CylinderGeometry(0.062, 0.052, 0.36, 8);
  thighGeo.rotateX(Math.PI / 2);
  const calfGeo = new THREE.CylinderGeometry(0.048, 0.038, 0.38, 8);
  const shoeGeo = new THREE.BoxGeometry(0.09, 0.055, 0.19);

  cachedAssets = {
    torsoGeo,
    pelvisGeo,
    headGeo,
    neckGeo,
    hairCapGeo,
    hairBunGeo,
    hijabGeo,
    noseGeo,
    eyeGeo,
    upperArmGeo,
    forearmGeo,
    thighGeo,
    calfGeo,
    shoeGeo,
    eyeMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.3 }),
    shoeMat: new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.72 }),
    skinMats: SKIN_TONES.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68 })),
    shirtMats: SHIRT_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.78 })),
    pantsMats: PANTS_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.84 })),
    hairMats: HAIR_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.76 })),
    hijabMats: HIJAB_COLORS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.82 })),
    driverShirtMat: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.72 }),
    driverCapMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.75 }),
  };

  return cachedAssets;
}

/**
 * Creates a naturally proportioned seated 3D human figure (male or female)
 * positioned so root (0,0,0) aligns cleanly with the seat cushion center.
 */
export function createSeatedPassenger(seed: number, seatPos: THREE.Vector3): SeatedPassengerRig {
  const a = getSharedAssets();
  const isFemale = seed % 2 === 1;
  const wearsHijab = isFemale && seed % 3 === 1;

  const skinMat = a.skinMats[(seed * 3) % a.skinMats.length];
  const shirtMat = a.shirtMats[(seed * 5 + 2) % a.shirtMats.length];
  const pantsMat = a.pantsMats[(seed * 7) % a.pantsMats.length];
  const hairMat = a.hairMats[seed % a.hairMats.length];
  const hijabMat = a.hijabMats[(seed * 2) % a.hijabMats.length];

  const root = new THREE.Group();
  root.position.copy(seatPos);

  // Pelvis & seated thighs + lower legs + shoes
  const pelvis = new THREE.Mesh(a.pelvisGeo, pantsMat);
  pelvis.position.set(0, 0.06, -0.02);
  root.add(pelvis);

  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(a.thighGeo, pantsMat);
    thigh.position.set(side * 0.092, 0.07, 0.16);
    const calf = new THREE.Mesh(a.calfGeo, pantsMat);
    calf.position.set(side * 0.092, -0.11, 0.32);
    const shoe = new THREE.Mesh(a.shoeGeo, a.shoeMat);
    shoe.position.set(side * 0.092, -0.3, 0.37);
    root.add(thigh, calf, shoe);
  }

  // Animated upper torso + arms
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.12, -0.06);
  torsoGroup.rotation.x = -0.1; // Natural relaxed recline against backrest

  const torso = new THREE.Mesh(a.torsoGeo, shirtMat);
  torso.position.set(0, 0.21, 0);
  if (isFemale) torso.scale.set(0.91, 0.95, 0.92);
  torsoGroup.add(torso);

  for (const side of [-1, 1]) {
    const upperArm = new THREE.Mesh(a.upperArmGeo, shirtMat);
    upperArm.position.set(side * (isFemale ? 0.18 : 0.2), 0.28, 0.04);
    upperArm.rotation.x = -0.32;
    upperArm.rotation.z = side * 0.08;

    const forearm = new THREE.Mesh(a.forearmGeo, skinMat);
    forearm.position.set(side * (isFemale ? 0.16 : 0.18), 0.14, 0.16);
    forearm.rotation.x = -1.18;
    forearm.rotation.z = side * -0.14;
    torsoGroup.add(upperArm, forearm);
  }

  // Animated head group (eyes, nose, hair or hijab)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.45, 0.01);

  const neck = new THREE.Mesh(a.neckGeo, skinMat);
  neck.position.set(0, 0.03, 0);
  const head = new THREE.Mesh(a.headGeo, skinMat);
  head.position.set(0, 0.13, 0.01);
  headGroup.add(neck, head);

  // Subtle facial features (eyes + nose facing +Z forward)
  const nose = new THREE.Mesh(a.noseGeo, skinMat);
  nose.position.set(0, 0.125, 0.11);
  headGroup.add(nose);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(a.eyeGeo, a.eyeMat);
    eye.position.set(side * 0.038, 0.145, 0.102);
    headGroup.add(eye);
  }

  if (wearsHijab) {
    const scarf = new THREE.Mesh(a.hijabGeo, hijabMat);
    scarf.position.set(0, 0.1, -0.01);
    const scarfTop = new THREE.Mesh(a.hairCapGeo, hijabMat);
    scarfTop.position.set(0, 0.14, 0.01);
    headGroup.add(scarf, scarfTop);
  } else {
    const hairCap = new THREE.Mesh(a.hairCapGeo, hairMat);
    hairCap.position.set(0, 0.138, 0.005);
    hairCap.rotation.x = -0.22;
    headGroup.add(hairCap);
    if (isFemale) {
      const bun = new THREE.Mesh(a.hairBunGeo, hairMat);
      bun.position.set(0, 0.12, -0.105);
      headGroup.add(bun);
    }
  }

  torsoGroup.add(headGroup);
  root.add(torsoGroup);

  return {
    root,
    torsoGroup,
    headGroup,
    phase: (seed * 1.73) % (Math.PI * 2),
    baseHeadY: 0.45,
  };
}

/**
 * Creates the seated uniformed bus driver at the RHD cockpit station.
 */
export function createDriverFigure(seatPos: THREE.Vector3): DriverRig {
  const a = getSharedAssets();
  const root = new THREE.Group();
  root.position.copy(seatPos);

  const skinMat = a.skinMats[1];
  const pantsMat = a.pantsMats[0];

  const pelvis = new THREE.Mesh(a.pelvisGeo, pantsMat);
  pelvis.position.set(0, 0.06, 0);
  root.add(pelvis);

  for (const side of [-1, 1]) {
    const thigh = new THREE.Mesh(a.thighGeo, pantsMat);
    thigh.position.set(side * 0.095, 0.07, 0.17);
    const calf = new THREE.Mesh(a.calfGeo, pantsMat);
    calf.position.set(side * 0.095, -0.11, 0.34);
    const shoe = new THREE.Mesh(a.shoeGeo, a.shoeMat);
    shoe.position.set(side * 0.095, -0.3, 0.39);
    root.add(thigh, calf, shoe);
  }

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.12, -0.04);
  torsoGroup.rotation.x = -0.05;

  const torso = new THREE.Mesh(a.torsoGeo, a.driverShirtMat);
  torso.position.set(0, 0.22, 0);
  torsoGroup.add(torso);

  // Arms reaching forward toward the steering wheel
  for (const side of [-1, 1]) {
    const upperArm = new THREE.Mesh(a.upperArmGeo, a.driverShirtMat);
    upperArm.position.set(side * 0.2, 0.32, 0.09);
    upperArm.rotation.x = -0.82;
    const forearm = new THREE.Mesh(a.forearmGeo, skinMat);
    forearm.position.set(side * 0.18, 0.28, 0.28);
    forearm.rotation.x = -1.35;
    torsoGroup.add(upperArm, forearm);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.46, 0.01);
  const neck = new THREE.Mesh(a.neckGeo, skinMat);
  neck.position.set(0, 0.03, 0);
  const head = new THREE.Mesh(a.headGeo, skinMat);
  head.position.set(0, 0.13, 0.01);
  const hair = new THREE.Mesh(a.hairCapGeo, a.hairMats[0]);
  hair.position.set(0, 0.138, 0.005);
  hair.rotation.x = -0.22;
  const visorCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.09), a.driverCapMat);
  visorCap.position.set(0, 0.18, 0.09);
  headGroup.add(neck, head, hair, visorCap);

  torsoGroup.add(headGroup);
  root.add(torsoGroup);

  return { root, torsoGroup, headGroup };
}
