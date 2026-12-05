import * as THREE from 'three';

export type AccidentNpcRole =
  | 'main_driver'
  | 'codriver'
  | 'other_driver'
  | 'crowd'
  | 'crowd_filmer'
  | 'passenger_exited'
  | 'police'
  | 'paramedic';

export type AccidentNpcAnim =
  | 'idle'
  | 'unbuckle'
  | 'step_down'
  | 'walk'
  | 'inspect'
  | 'argue'
  | 'fight_push'
  | 'fight_block'
  | 'separate'
  | 'film_phone'
  | 'crowd_react'
  | 'apologize'
  | 'police_whistle'
  | 'police_inspect';

export type AccidentMood = 'calm' | 'shocked' | 'angry' | 'apologetic';

export interface AccidentNpcRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouth: THREE.Mesh;
  seatbeltSash?: THREE.Mesh;
  phoneScreen?: THREE.Mesh;
  role: AccidentNpcRole;
  phase: number;
  targetPos: THREE.Vector3;
  lookTarget: THREE.Vector3;
  anim: AccidentNpcAnim;
}

interface SharedAccidentAssets {
  torsoGeo: THREE.BufferGeometry;
  pelvisGeo: THREE.BufferGeometry;
  headGeo: THREE.BufferGeometry;
  neckGeo: THREE.BufferGeometry;
  upperArmGeo: THREE.BufferGeometry;
  forearmGeo: THREE.BufferGeometry;
  legGeo: THREE.BufferGeometry;
  shoeGeo: THREE.BufferGeometry;
  eyeWhiteGeo: THREE.BufferGeometry;
  pupilGeo: THREE.BufferGeometry;
  browGeo: THREE.BufferGeometry;
  noseGeo: THREE.BufferGeometry;
  mouthGeo: THREE.BufferGeometry;
  hairGeo: THREE.BufferGeometry;
  capCrownGeo: THREE.BufferGeometry;
  capVisorGeo: THREE.BufferGeometry;
  gamchaGeo: THREE.BufferGeometry;
  vestGeo: THREE.BufferGeometry;
  phoneGeo: THREE.BufferGeometry;
  phoneScreenGeo: THREE.BufferGeometry;
  medKitGeo: THREE.BufferGeometry;
  skinMats: THREE.MeshStandardMaterial[];
  shirtMats: THREE.MeshStandardMaterial[];
  pantsMats: THREE.MeshStandardMaterial[];
  driverShirtMat: THREE.MeshStandardMaterial;
  driverCapMat: THREE.MeshStandardMaterial;
  codriverShirtMat: THREE.MeshStandardMaterial;
  gamchaMat: THREE.MeshStandardMaterial;
  otherDriverJacketMat: THREE.MeshStandardMaterial;
  policeShirtMat: THREE.MeshStandardMaterial;
  policeVestMat: THREE.MeshStandardMaterial;
  policeTrouserMat: THREE.MeshStandardMaterial;
  policeCapTopMat: THREE.MeshStandardMaterial;
  paramedicShirtMat: THREE.MeshStandardMaterial;
  paramedicVestMat: THREE.MeshStandardMaterial;
  eyeWhiteMat: THREE.MeshStandardMaterial;
  darkFeatureMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  phoneBodyMat: THREE.MeshStandardMaterial;
  phoneGlowMat: THREE.MeshBasicMaterial;
  medKitMat: THREE.MeshStandardMaterial;
  seatbeltMat: THREE.MeshStandardMaterial;
}

let sharedAccidentAssets: SharedAccidentAssets | null = null;

function getSharedAccidentAssets(): SharedAccidentAssets {
  if (sharedAccidentAssets) return sharedAccidentAssets;

  const upperArmGeo = new THREE.CylinderGeometry(0.044, 0.037, 0.27, 8);
  upperArmGeo.translate(0, -0.135, 0);
  const forearmGeo = new THREE.CylinderGeometry(0.035, 0.029, 0.24, 8);
  forearmGeo.translate(0, -0.12, 0);
  const legGeo = new THREE.CylinderGeometry(0.066, 0.05, 0.72, 8);
  legGeo.translate(0, -0.36, 0);

  sharedAccidentAssets = {
    torsoGeo: new THREE.BoxGeometry(0.36, 0.5, 0.2),
    pelvisGeo: new THREE.BoxGeometry(0.33, 0.14, 0.2),
    headGeo: new THREE.SphereGeometry(0.114, 12, 10),
    neckGeo: new THREE.CylinderGeometry(0.044, 0.049, 0.08, 8),
    upperArmGeo,
    forearmGeo,
    legGeo,
    shoeGeo: new THREE.BoxGeometry(0.1, 0.068, 0.21),
    eyeWhiteGeo: new THREE.BoxGeometry(0.027, 0.017, 0.012),
    pupilGeo: new THREE.BoxGeometry(0.014, 0.014, 0.015),
    browGeo: new THREE.BoxGeometry(0.038, 0.012, 0.016),
    noseGeo: new THREE.BoxGeometry(0.022, 0.032, 0.025),
    mouthGeo: new THREE.BoxGeometry(0.046, 0.016, 0.015),
    hairGeo: new THREE.SphereGeometry(0.118, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
    capCrownGeo: new THREE.CylinderGeometry(0.122, 0.125, 0.075, 12),
    capVisorGeo: new THREE.BoxGeometry(0.165, 0.018, 0.095),
    gamchaGeo: new THREE.BoxGeometry(0.13, 0.44, 0.23),
    vestGeo: new THREE.BoxGeometry(0.382, 0.36, 0.222),
    phoneGeo: new THREE.BoxGeometry(0.08, 0.145, 0.014),
    phoneScreenGeo: new THREE.PlaneGeometry(0.068, 0.125),
    medKitGeo: new THREE.BoxGeometry(0.32, 0.24, 0.12),
    skinMats: ['#b07243', '#9c6438', '#c68b59', '#8d5524'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68 })
    ),
    shirtMats: ['#0369a1', '#0f766e', '#b45309', '#be123c', '#334155', '#4338ca'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })
    ),
    pantsMats: ['#1e293b', '#111827', '#334155', '#1c1917'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88 })
    ),
    driverShirtMat: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.66 }),
    driverCapMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.72 }),
    codriverShirtMat: new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.74 }),
    gamchaMat: new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.86 }),
    otherDriverJacketMat: new THREE.MeshStandardMaterial({ color: '#7c2d12', roughness: 0.76 }),
    policeShirtMat: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 }),
    policeVestMat: new THREE.MeshStandardMaterial({
      color: '#a3e635',
      emissive: '#3f6212',
      emissiveIntensity: 0.38,
      roughness: 0.38,
    }),
    policeTrouserMat: new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.72 }),
    policeCapTopMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 }),
    paramedicShirtMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.52 }),
    paramedicVestMat: new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#7f1d1d',
      emissiveIntensity: 0.3,
      roughness: 0.42,
    }),
    eyeWhiteMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
    darkFeatureMat: new THREE.MeshStandardMaterial({ color: '#090d14', roughness: 0.45 }),
    shoeMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78 }),
    phoneBodyMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.3, metalness: 0.6 }),
    phoneGlowMat: new THREE.MeshBasicMaterial({ color: '#38bdf8' }),
    medKitMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }),
    seatbeltMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.7 }),
  };
  return sharedAccidentAssets;
}

export function createAccidentNpc(role: AccidentNpcRole, seed: number): AccidentNpcRig {
  const a = getSharedAccidentAssets();
  const root = new THREE.Group();

  const skinMat = a.skinMats[seed % a.skinMats.length];
  const shirtMat =
    role === 'main_driver'
      ? a.driverShirtMat
      : role === 'codriver'
        ? a.codriverShirtMat
        : role === 'other_driver'
          ? a.otherDriverJacketMat
          : role === 'police'
            ? a.policeShirtMat
            : role === 'paramedic'
              ? a.paramedicShirtMat
              : a.shirtMats[seed % a.shirtMats.length];
  const pantsMat =
    role === 'police' ? a.policeTrouserMat : a.pantsMats[seed % a.pantsMats.length];

  const pelvis = new THREE.Mesh(a.pelvisGeo, pantsMat);
  pelvis.position.set(0, 0.82, 0);
  pelvis.castShadow = true;
  root.add(pelvis);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.095, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.095, 0.78, 0);

  for (const legGroup of [leftLeg, rightLeg]) {
    const legMesh = new THREE.Mesh(a.legGeo, pantsMat);
    legMesh.castShadow = true;
    const shoe = new THREE.Mesh(a.shoeGeo, a.shoeMat);
    shoe.position.set(0, -0.74, 0.04);
    legGroup.add(legMesh, shoe);
    root.add(legGroup);
  }

  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.88, 0);
  const torso = new THREE.Mesh(a.torsoGeo, shirtMat);
  torso.position.set(0, 0.25, 0);
  torso.castShadow = true;
  torsoGroup.add(torso);

  let seatbeltSash: THREE.Mesh | undefined;
  if (role === 'main_driver') {
    seatbeltSash = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.48, 0.215), a.seatbeltMat);
    seatbeltSash.position.set(0, 0.25, 0);
    seatbeltSash.rotation.z = 0.52;
    torsoGroup.add(seatbeltSash);
  } else if (role === 'codriver') {
    // Traditional Bangladeshi bus helper gamcha towel over left shoulder
    const gamcha = new THREE.Mesh(a.gamchaGeo, a.gamchaMat);
    gamcha.position.set(-0.12, 0.28, 0);
    torsoGroup.add(gamcha);
  } else if (role === 'police') {
    const vest = new THREE.Mesh(a.vestGeo, a.policeVestMat);
    vest.position.set(0, 0.26, 0);
    torsoGroup.add(vest);
  } else if (role === 'paramedic') {
    const vest = new THREE.Mesh(a.vestGeo, a.paramedicVestMat);
    vest.position.set(0, 0.26, 0);
    torsoGroup.add(vest);
  }

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.22, 0.46, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.22, 0.46, 0);

  let phoneScreen: THREE.Mesh | undefined;
  for (const [armGroup, isRight] of [
    [leftArm, false],
    [rightArm, true],
  ] as const) {
    const upper = new THREE.Mesh(a.upperArmGeo, shirtMat);
    upper.castShadow = true;
    const lower = new THREE.Mesh(a.forearmGeo, skinMat);
    lower.position.set(0, -0.27, 0);
    lower.rotation.x = -0.35;
    armGroup.add(upper, lower);

    if (isRight && role === 'crowd_filmer') {
      const phone = new THREE.Mesh(a.phoneGeo, a.phoneBodyMat);
      phone.position.set(0, -0.22, 0.08);
      phone.rotation.x = 0.45;
      phoneScreen = new THREE.Mesh(a.phoneScreenGeo, a.phoneGlowMat);
      phoneScreen.position.set(0, 0, -0.008);
      phoneScreen.rotation.y = Math.PI;
      phone.add(phoneScreen);
      lower.add(phone);
    } else if (isRight && role === 'paramedic') {
      const kit = new THREE.Mesh(a.medKitGeo, a.medKitMat);
      kit.position.set(0, -0.26, 0.02);
      lower.add(kit);
    }

    torsoGroup.add(armGroup);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.52, 0);
  const neck = new THREE.Mesh(a.neckGeo, skinMat);
  neck.position.set(0, 0.04, 0);
  const head = new THREE.Mesh(a.headGeo, skinMat);
  head.position.set(0, 0.15, 0);
  head.castShadow = true;
  const nose = new THREE.Mesh(a.noseGeo, skinMat);
  nose.position.set(0, 0.14, 0.118);
  headGroup.add(neck, head, nose);

  let leftBrow!: THREE.Mesh;
  let rightBrow!: THREE.Mesh;
  for (const side of [-1, 1] as const) {
    const eyeW = new THREE.Mesh(a.eyeWhiteGeo, a.eyeWhiteMat);
    eyeW.position.set(side * 0.042, 0.165, 0.106);
    const pupil = new THREE.Mesh(a.pupilGeo, a.darkFeatureMat);
    pupil.position.set(side * 0.042, 0.165, 0.112);
    const brow = new THREE.Mesh(a.browGeo, a.darkFeatureMat);
    brow.position.set(side * 0.043, 0.19, 0.109);
    if (side === -1) leftBrow = brow;
    else rightBrow = brow;
    headGroup.add(eyeW, pupil, brow);
  }

  const mouth = new THREE.Mesh(a.mouthGeo, a.darkFeatureMat);
  mouth.position.set(0, 0.1, 0.108);
  headGroup.add(mouth);

  if (role === 'police') {
    const capCrown = new THREE.Mesh(a.capCrownGeo, a.policeCapTopMat);
    capCrown.position.set(0, 0.252, 0);
    const capVisor = new THREE.Mesh(a.capVisorGeo, a.driverCapMat);
    capVisor.position.set(0, 0.21, 0.09);
    headGroup.add(capCrown, capVisor);
  } else if (role === 'main_driver') {
    const hair = new THREE.Mesh(a.hairGeo, a.darkFeatureMat);
    hair.position.set(0, 0.162, 0);
    const capCrown = new THREE.Mesh(a.capCrownGeo, a.driverCapMat);
    capCrown.position.set(0, 0.24, 0);
    const capVisor = new THREE.Mesh(a.capVisorGeo, a.driverCapMat);
    capVisor.position.set(0, 0.205, 0.09);
    headGroup.add(hair, capCrown, capVisor);
  } else {
    const hair = new THREE.Mesh(a.hairGeo, a.darkFeatureMat);
    hair.position.set(0, 0.162, 0);
    headGroup.add(hair);
  }

  torsoGroup.add(headGroup);
  root.add(torsoGroup);

  return {
    root,
    torsoGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    leftBrow,
    rightBrow,
    mouth,
    seatbeltSash,
    phoneScreen,
    role,
    phase: (seed * 1.61) % (Math.PI * 2),
    targetPos: new THREE.Vector3(),
    lookTarget: new THREE.Vector3(),
    anim: 'idle',
  };
}

export function setAccidentNpcMood(rig: AccidentNpcRig, mood: AccidentMood): void {
  if (mood === 'angry') {
    rig.leftBrow.rotation.z = -0.36;
    rig.rightBrow.rotation.z = 0.36;
    rig.mouth.scale.set(1.25, 1.75, 1);
  } else if (mood === 'shocked') {
    rig.leftBrow.rotation.z = 0.2;
    rig.rightBrow.rotation.z = -0.2;
    rig.mouth.scale.set(0.85, 2.0, 1);
  } else if (mood === 'apologetic') {
    rig.leftBrow.rotation.z = 0.26;
    rig.rightBrow.rotation.z = -0.26;
    rig.mouth.scale.set(0.8, 0.8, 1);
  } else {
    rig.leftBrow.rotation.z = 0;
    rig.rightBrow.rotation.z = 0;
    rig.mouth.scale.set(0.9, 0.85, 1);
  }
}

export function animateAccidentNpc(
  rig: AccidentNpcRig,
  timeSec: number,
  _dt: number
): void {
  const t = timeSec + rig.phase;
  const anim = rig.anim;

  if (anim === 'unbuckle') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.torsoGroup.rotation.x = 0.12;
    rig.leftArm.rotation.x = -0.75;
    rig.leftArm.rotation.z = 0.45;
    rig.rightArm.rotation.x = -0.82 + Math.sin(t * 7) * 0.16;
    rig.rightArm.rotation.z = -0.45;
    rig.headGroup.rotation.x = 0.22;
    return;
  }

  if (anim === 'step_down') {
    const step = Math.sin(t * 6.5);
    rig.leftLeg.rotation.x = step * 0.48;
    rig.rightLeg.rotation.x = -step * 0.48;
    rig.leftArm.rotation.x = -0.45;
    rig.rightArm.rotation.x = -0.6; // holding cab door/rail while stepping down
    rig.torsoGroup.rotation.x = 0.12;
    rig.headGroup.rotation.x = 0.18;
    return;
  }

  if (anim === 'walk') {
    const stride = Math.sin(t * 7.6);
    rig.leftLeg.rotation.x = stride * 0.56;
    rig.rightLeg.rotation.x = -stride * 0.56;
    rig.leftArm.rotation.x = -stride * 0.42;
    rig.leftArm.rotation.z = -0.06;
    rig.rightArm.rotation.x = stride * 0.42;
    rig.rightArm.rotation.z = 0.06;
    rig.torsoGroup.rotation.x = 0.06;
    rig.torsoGroup.rotation.y = Math.sin(t * 3.8) * 0.05;
    rig.headGroup.rotation.x = 0;
    rig.headGroup.rotation.y = Math.sin(t * 2.1) * 0.08;
    return;
  }

  if (anim === 'inspect') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.torsoGroup.rotation.x = 0.28 + Math.sin(t * 2.4) * 0.05;
    rig.leftArm.rotation.x = -0.55;
    rig.leftArm.rotation.z = -0.15;
    rig.rightArm.rotation.x = -1.05 + Math.sin(t * 3.2) * 0.24;
    rig.rightArm.rotation.z = 0.18;
    rig.headGroup.rotation.x = 0.14;
    rig.headGroup.rotation.y = Math.sin(t * 1.9) * 0.35;
    return;
  }

  if (anim === 'argue') {
    const pulse = Math.sin(t * 6.8);
    rig.leftLeg.rotation.x = pulse * 0.08;
    rig.rightLeg.rotation.x = -pulse * 0.08;
    rig.torsoGroup.rotation.x = 0.12 + Math.abs(pulse) * 0.08;
    rig.torsoGroup.rotation.y = Math.sin(t * 4.5) * 0.18;
    rig.leftArm.rotation.x = -1.25 + Math.sin(t * 7.4) * 0.42;
    rig.leftArm.rotation.z = -0.35 + Math.cos(t * 5.2) * 0.16;
    rig.rightArm.rotation.x = -1.45 + Math.cos(t * 8.1) * 0.46;
    rig.rightArm.rotation.z = 0.32 + Math.sin(t * 6.1) * 0.18;
    rig.headGroup.rotation.x = -0.06 + Math.sin(t * 9.0) * 0.1;
    rig.headGroup.rotation.y = Math.sin(t * 5.2) * 0.2;
    return;
  }

  if (anim === 'fight_push') {
    // Non-graphic chest shove & heated scuffle lunge (no gore/strikes)
    const shove = Math.sin(t * 8.2);
    rig.leftLeg.rotation.x = 0.35 + shove * 0.18;
    rig.rightLeg.rotation.x = -0.32 - shove * 0.18;
    rig.torsoGroup.rotation.x = 0.24 + shove * 0.14;
    rig.torsoGroup.rotation.y = Math.cos(t * 6.5) * 0.28;
    rig.leftArm.rotation.x = -1.38 + shove * 0.55;
    rig.leftArm.rotation.z = -0.18;
    rig.rightArm.rotation.x = -1.42 + shove * 0.55;
    rig.rightArm.rotation.z = 0.18;
    rig.headGroup.rotation.x = 0.1;
    rig.headGroup.rotation.y = Math.sin(t * 7.0) * 0.18;
    return;
  }

  if (anim === 'fight_block') {
    // Defensive guard & push-back stagger
    const guard = Math.sin(t * 7.4);
    rig.leftLeg.rotation.x = -0.22;
    rig.rightLeg.rotation.x = 0.24;
    rig.torsoGroup.rotation.x = -0.08 + guard * 0.08;
    rig.torsoGroup.rotation.y = -0.22;
    rig.leftArm.rotation.x = -1.55 + guard * 0.22;
    rig.leftArm.rotation.z = 0.32;
    rig.rightArm.rotation.x = -1.52 - guard * 0.22;
    rig.rightArm.rotation.z = -0.28;
    rig.headGroup.rotation.y = Math.sin(t * 4.8) * 0.24;
    return;
  }

  if (anim === 'separate') {
    // Co-driver / bystander spreads both arms wide trying to break up the scuffle
    const sway = Math.sin(t * 5.5);
    rig.leftLeg.rotation.x = sway * 0.18;
    rig.rightLeg.rotation.x = -sway * 0.18;
    rig.torsoGroup.rotation.x = 0.08;
    rig.torsoGroup.rotation.y = sway * 0.24;
    rig.leftArm.rotation.x = -1.2;
    rig.leftArm.rotation.z = -0.95 + sway * 0.18;
    rig.rightArm.rotation.x = -1.2;
    rig.rightArm.rotation.z = 0.95 + sway * 0.18;
    rig.headGroup.rotation.y = Math.sin(t * 6.2) * 0.42;
    return;
  }

  if (anim === 'film_phone') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.torsoGroup.rotation.x = 0.02;
    rig.leftArm.rotation.x = -0.1;
    rig.leftArm.rotation.z = -0.08;
    rig.rightArm.rotation.x = -1.52 + Math.sin(t * 1.8) * 0.04;
    rig.rightArm.rotation.z = 0.12;
    rig.headGroup.rotation.y = Math.sin(t * 1.4) * 0.12;
    return;
  }

  if (anim === 'apologize') {
    const bow = Math.sin(t * 2.6);
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.torsoGroup.rotation.x = 0.16 + bow * 0.04;
    rig.leftArm.rotation.x = -1.15;
    rig.leftArm.rotation.z = 0.42;
    rig.rightArm.rotation.x = -1.15;
    rig.rightArm.rotation.z = -0.42;
    rig.headGroup.rotation.x = 0.16;
    return;
  }

  if (anim === 'police_whistle') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.torsoGroup.rotation.x = 0.03;
    rig.leftArm.rotation.x = -1.65;
    rig.leftArm.rotation.z = 0.45; // whistle to mouth
    rig.rightArm.rotation.x = -1.75 + Math.sin(t * 5.8) * 0.42; // waving traffic clear
    rig.rightArm.rotation.z = 0.55;
    rig.headGroup.rotation.y = Math.sin(t * 3.2) * 0.35;
    return;
  }

  if (anim === 'police_inspect') {
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.torsoGroup.rotation.x = 0.08;
    rig.leftArm.rotation.x = -0.82;
    rig.leftArm.rotation.z = -0.2;
    rig.rightArm.rotation.x = -1.15 + Math.sin(t * 3.8) * 0.25;
    rig.rightArm.rotation.z = 0.22;
    rig.headGroup.rotation.y = Math.sin(t * 2.4) * 0.28;
    return;
  }

  if (anim === 'crowd_react') {
    const wave = Math.sin(t * 5.2);
    rig.leftLeg.rotation.x = wave * 0.05;
    rig.rightLeg.rotation.x = -wave * 0.05;
    rig.torsoGroup.rotation.x = 0.05;
    rig.leftArm.rotation.x = -0.85 + Math.sin(t * 4.4) * 0.35;
    rig.leftArm.rotation.z = -0.25;
    rig.rightArm.rotation.x = -1.25 + Math.cos(t * 5.1) * 0.38;
    rig.rightArm.rotation.z = 0.28;
    rig.headGroup.rotation.y = Math.sin(t * 3.1) * 0.35;
    return;
  }

  // Idle standing breath
  const breath = Math.sin(t * 2.2);
  rig.leftLeg.rotation.x = 0;
  rig.rightLeg.rotation.x = 0;
  rig.torsoGroup.rotation.x = breath * 0.025;
  rig.torsoGroup.rotation.y = 0;
  rig.leftArm.rotation.x = breath * 0.06;
  rig.leftArm.rotation.z = -0.06;
  rig.rightArm.rotation.x = -0.08 + breath * 0.06;
  rig.rightArm.rotation.z = 0.06;
  rig.headGroup.rotation.x = 0;
  rig.headGroup.rotation.y = Math.sin(t * 1.1) * 0.16;
}

interface SmokePuff {
  mesh: THREE.Mesh;
  mat: THREE.MeshStandardMaterial;
  vel: THREE.Vector3;
  age: number;
  life: number;
}

export class AccidentSmokePool {
  private group = new THREE.Group();
  private geo: THREE.SphereGeometry;
  private puffs: SmokePuff[] = [];
  private emitAccum = 0;

  constructor(scene: THREE.Scene, count = 18) {
    this.geo = new THREE.SphereGeometry(0.28, 7, 6);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: '#64748b',
        roughness: 0.96,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.geo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.puffs.push({
        mesh,
        mat,
        vel: new THREE.Vector3(),
        age: 99,
        life: 1.5,
      });
    }
    scene.add(this.group);
  }

  public update(dt: number, emitOrigin: THREE.Vector3 | null, intensity: number): void {
    const safeDt = Math.min(dt, 0.05);

    if (emitOrigin && intensity > 0.05) {
      this.emitAccum += safeDt * (4.5 + intensity * 7.5);
      while (this.emitAccum >= 1) {
        this.emitAccum -= 1;
        const slot = this.puffs.find((p) => !p.mesh.visible);
        if (slot) {
          slot.mesh.visible = true;
          slot.mesh.position.set(
            emitOrigin.x + (Math.random() - 0.5) * 0.55,
            emitOrigin.y + 0.1,
            emitOrigin.z + (Math.random() - 0.5) * 0.55
          );
          slot.mesh.scale.setScalar(0.55 + Math.random() * 0.45);
          slot.vel.set((Math.random() - 0.5) * 0.5, 1.35 + Math.random() * 0.9, (Math.random() - 0.5) * 0.4);
          slot.age = 0;
          slot.life = 1.4 + Math.random() * 0.9;
          slot.mat.color.set(intensity > 0.65 ? '#334155' : '#94a3b8');
        }
      }
    }

    for (const p of this.puffs) {
      if (!p.mesh.visible) continue;
      p.age += safeDt;
      if (p.age >= p.life) {
        p.mesh.visible = false;
        continue;
      }
      const frac = p.age / p.life;
      p.mesh.position.addScaledVector(p.vel, safeDt);
      p.mesh.scale.setScalar(0.65 + frac * (2.2 + intensity * 1.4));
      p.mat.opacity = Math.sin(frac * Math.PI) * (0.42 + intensity * 0.25);
    }
  }

  public clear(): void {
    for (const p of this.puffs) {
      p.mesh.visible = false;
    }
  }

  public dispose(): void {
    this.group.parent?.remove(this.group);
    this.geo.dispose();
    for (const p of this.puffs) {
      p.mat.dispose();
    }
  }
}
