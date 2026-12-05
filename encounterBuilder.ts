import * as THREE from 'three';
import { RobberDifficulty } from '../types/game';
import { createTrafficVehicle } from './trafficBuilder';

export type NpcRole = 'robber' | 'extortionist' | 'police';
export type NpcAnimState =
  | 'idle'
  | 'halting'
  | 'menacing'
  | 'scattering'
  | 'signaling_stop'
  | 'walking'
  | 'inspecting_talk'
  | 'saluting';

export interface AnimatedNpcRig {
  root: THREE.Group;
  torsoGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  role: NpcRole;
  basePos: THREE.Vector3;
  baseRotY: number;
  phase: number;
  scatterDir: number;
}

export interface RobberEncounterRig {
  group: THREE.Group;
  npcs: AnimatedNpcRig[];
  torchFlames: THREE.Mesh[];
  torchLights: THREE.PointLight[];
  barrierCenterOffsetX: number;
  barrierHalfWidth: number;
}

export interface PoliceCheckpointRig {
  group: THREE.Group;
  npcs: AnimatedNpcRig[];
  barrierPivot: THREE.Group;
  redBeaconMat: THREE.MeshBasicMaterial;
  blueBeaconMat: THREE.MeshBasicMaterial;
  floodLight: THREE.PointLight | null;
  dispose: () => void;
}

interface SharedEncounterAssets {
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
  bandanaGeo: THREE.BufferGeometry;
  capCrownGeo: THREE.BufferGeometry;
  capVisorGeo: THREE.BufferGeometry;
  vestGeo: THREE.BufferGeometry;
  stickGeo: THREE.BufferGeometry;
  torchHandleGeo: THREE.BufferGeometry;
  torchBeamGeo: THREE.BufferGeometry;
  skinMats: THREE.MeshStandardMaterial[];
  robberShirtMats: THREE.MeshStandardMaterial[];
  robberPantsMats: THREE.MeshStandardMaterial[];
  bandanaMats: THREE.MeshStandardMaterial[];
  policeShirtMat: THREE.MeshStandardMaterial;
  policeTrouserMat: THREE.MeshStandardMaterial;
  policeVestMat: THREE.MeshStandardMaterial;
  policeReflectiveStripeMat: THREE.MeshStandardMaterial;
  policeCapTopMat: THREE.MeshStandardMaterial;
  policeCapVisorMat: THREE.MeshStandardMaterial;
  policeBrassBadgeMat: THREE.MeshStandardMaterial;
  clipboardMat: THREE.MeshStandardMaterial;
  clipboardPaperMat: THREE.MeshStandardMaterial;
  eyeWhiteMat: THREE.MeshStandardMaterial;
  darkFeatureMat: THREE.MeshStandardMaterial;
  shoeMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  drumOrangeMat: THREE.MeshStandardMaterial;
  drumStripeMat: THREE.MeshStandardMaterial;
  tireMat: THREE.MeshStandardMaterial;
  torchBeamMat: THREE.MeshBasicMaterial;
  flameMat: THREE.MeshBasicMaterial;
  boothWallMat: THREE.MeshStandardMaterial;
  boothRoofMat: THREE.MeshStandardMaterial;
  boothWindowMat: THREE.MeshStandardMaterial;
  barrierRedMat: THREE.MeshStandardMaterial;
  barrierWhiteMat: THREE.MeshStandardMaterial;
  poleMetalMat: THREE.MeshStandardMaterial;
  bayYellowMat: THREE.MeshBasicMaterial;
}

let shared: SharedEncounterAssets | null = null;

function getShared(): SharedEncounterAssets {
  if (shared) return shared;
  const upperArmGeo = new THREE.CylinderGeometry(0.045, 0.038, 0.28, 8);
  upperArmGeo.translate(0, -0.14, 0);
  const forearmGeo = new THREE.CylinderGeometry(0.036, 0.03, 0.25, 8);
  forearmGeo.translate(0, -0.12, 0);
  const legGeo = new THREE.CylinderGeometry(0.068, 0.052, 0.72, 8);
  legGeo.translate(0, -0.36, 0);

  shared = {
    torsoGeo: new THREE.BoxGeometry(0.36, 0.5, 0.2),
    pelvisGeo: new THREE.BoxGeometry(0.33, 0.14, 0.2),
    headGeo: new THREE.SphereGeometry(0.115, 12, 10),
    neckGeo: new THREE.CylinderGeometry(0.045, 0.05, 0.08, 8),
    upperArmGeo,
    forearmGeo,
    legGeo,
    shoeGeo: new THREE.BoxGeometry(0.1, 0.07, 0.22),
    eyeWhiteGeo: new THREE.BoxGeometry(0.028, 0.018, 0.012),
    pupilGeo: new THREE.BoxGeometry(0.014, 0.014, 0.015),
    browGeo: new THREE.BoxGeometry(0.036, 0.011, 0.016),
    noseGeo: new THREE.BoxGeometry(0.022, 0.034, 0.026),
    mouthGeo: new THREE.BoxGeometry(0.045, 0.016, 0.015),
    bandanaGeo: new THREE.CylinderGeometry(0.12, 0.118, 0.07, 12),
    capCrownGeo: new THREE.CylinderGeometry(0.124, 0.128, 0.082, 12),
    capVisorGeo: new THREE.BoxGeometry(0.17, 0.02, 0.1),
    vestGeo: new THREE.BoxGeometry(0.382, 0.36, 0.222),
    stickGeo: new THREE.CylinderGeometry(0.022, 0.028, 0.92, 8),
    torchHandleGeo: new THREE.CylinderGeometry(0.025, 0.022, 0.24, 8),
    torchBeamGeo: new THREE.ConeGeometry(0.55, 2.4, 12, 1, true),
    skinMats: ['#b07243', '#9c6438', '#8d5524', '#c68b59'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.68 })
    ),
    robberShirtMats: ['#1f2937', '#27272a', '#451a03', '#312e81', '#14532d'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })
    ),
    robberPantsMats: ['#111827', '#334155', '#1c1917'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })
    ),
    bandanaMats: ['#dc2626', '#b91c1c', '#0f172a', '#d97706'].map(
      (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 })
    ),
    // Authentic Bangladesh Traffic Police: crisp white shirt sleeves + deep navy trousers + fluorescent reflective traffic vest + white-top peaked cap
    policeShirtMat: new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55 }),
    policeTrouserMat: new THREE.MeshStandardMaterial({ color: '#172554', roughness: 0.72 }),
    policeVestMat: new THREE.MeshStandardMaterial({
      color: '#a3e635',
      emissive: '#3f6212',
      emissiveIntensity: 0.42,
      roughness: 0.38,
    }),
    policeReflectiveStripeMat: new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#94a3b8',
      emissiveIntensity: 0.35,
      metalness: 0.45,
      roughness: 0.22,
    }),
    policeCapTopMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 }),
    policeCapVisorMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.4 }),
    policeBrassBadgeMat: new THREE.MeshStandardMaterial({
      color: '#facc15',
      metalness: 0.75,
      roughness: 0.28,
    }),
    clipboardMat: new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6 }),
    clipboardPaperMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.8 }),
    eyeWhiteMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.35 }),
    darkFeatureMat: new THREE.MeshStandardMaterial({ color: '#090d14', roughness: 0.45 }),
    shoeMat: new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.78 }),
    woodMat: new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.92 }),
    drumOrangeMat: new THREE.MeshStandardMaterial({ color: '#ea580c', roughness: 0.52, metalness: 0.2 }),
    drumStripeMat: new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 }),
    tireMat: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.88 }),
    torchBeamMat: new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
    flameMat: new THREE.MeshBasicMaterial({ color: '#fb923c' }),
    boothWallMat: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.55 }),
    boothRoofMat: new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.48, metalness: 0.15 }),
    boothWindowMat: new THREE.MeshStandardMaterial({
      color: '#0f172a',
      emissive: '#fbbf24',
      emissiveIntensity: 0.35,
      roughness: 0.25,
    }),
    barrierRedMat: new THREE.MeshStandardMaterial({
      color: '#dc2626',
      emissive: '#7f1d1d',
      emissiveIntensity: 0.25,
      roughness: 0.38,
    }),
    barrierWhiteMat: new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: '#475569',
      emissiveIntensity: 0.15,
      roughness: 0.35,
    }),
    poleMetalMat: new THREE.MeshStandardMaterial({ color: '#475569', metalness: 0.65, roughness: 0.35 }),
    bayYellowMat: new THREE.MeshBasicMaterial({ color: '#facc15', transparent: true, opacity: 0.86 }),
  };
  return shared;
}

function createCheckpointSignTexture(titleTop: string, titleSub: string, bgHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = bgHex;
    ctx.fillRect(0, 0, 512, 192);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 8;
    ctx.strokeRect(10, 10, 492, 172);

    ctx.fillStyle = '#facc15';
    ctx.fillRect(14, 14, 484, 24);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('BANGLADESH HIGHWAY TRAFFIC POLICE', 256, 32);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText(titleTop, 256, 98);

    ctx.fillStyle = '#bae6fd';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(titleSub, 256, 145);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAnimatedNpc(role: NpcRole, seed: number): AnimatedNpcRig {
  const a = getShared();
  const root = new THREE.Group();
  const isPolice = role === 'police';
  const skinMat = a.skinMats[seed % a.skinMats.length];
  const shirtMat = isPolice
    ? a.policeShirtMat
    : a.robberShirtMats[seed % a.robberShirtMats.length];
  const pantsMat = isPolice
    ? a.policeTrouserMat
    : a.robberPantsMats[seed % a.robberPantsMats.length];

  // Pelvis at hip height (~0.82m)
  const pelvis = new THREE.Mesh(a.pelvisGeo, pantsMat);
  pelvis.position.set(0, 0.82, 0);
  pelvis.castShadow = true;
  root.add(pelvis);

  // Articulated legs grounded at Y = 0
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.095, 0.78, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.095, 0.78, 0);

  for (const [legGroup] of [[leftLeg], [rightLeg]]) {
    const legMesh = new THREE.Mesh(a.legGeo, pantsMat);
    legMesh.castShadow = true;
    const shoe = new THREE.Mesh(a.shoeGeo, a.shoeMat);
    shoe.position.set(0, -0.74, 0.04);
    legGroup.add(legMesh, shoe);
    root.add(legGroup);
  }

  // Articulated upper torso
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, 0.88, 0);
  const torso = new THREE.Mesh(a.torsoGeo, shirtMat);
  torso.position.set(0, 0.25, 0);
  torso.castShadow = true;
  torsoGroup.add(torso);

  if (isPolice) {
    // High-vis Bangladesh Traffic Police fluorescent vest + reflective bands + shoulder epaulets
    const vest = new THREE.Mesh(a.vestGeo, a.policeVestMat);
    vest.position.set(0, 0.26, 0);
    const reflFront = new THREE.Mesh(new THREE.BoxGeometry(0.388, 0.055, 0.228), a.policeReflectiveStripeMat);
    reflFront.position.set(0, 0.18, 0);
    const reflUpper = new THREE.Mesh(new THREE.BoxGeometry(0.388, 0.04, 0.228), a.policeReflectiveStripeMat);
    reflUpper.position.set(0, 0.34, 0);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.06, 0.22), a.policeCapVisorMat);
    belt.position.set(0, 0.05, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.02), a.policeBrassBadgeMat);
    buckle.position.set(0, 0.05, 0.11);
    torsoGroup.add(vest, reflFront, reflUpper, belt, buckle);
  }

  // Articulated arms + tools (baton/clipboard/stick/flashlight)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.22, 0.46, 0);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.22, 0.46, 0);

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

    if (isRight) {
      if (role === 'robber' || role === 'extortionist') {
        if (seed % 2 === 0) {
          const stick = new THREE.Mesh(a.stickGeo, a.woodMat);
          stick.position.set(0, -0.22, 0.28);
          stick.rotation.x = Math.PI / 2 - 0.35;
          lower.add(stick);
        } else {
          const torch = new THREE.Mesh(a.torchHandleGeo, a.darkFeatureMat);
          torch.position.set(0, -0.22, 0.08);
          torch.rotation.x = Math.PI / 2;
          const beam = new THREE.Mesh(a.torchBeamGeo, a.torchBeamMat);
          beam.position.set(0, -0.22, 1.32);
          beam.rotation.x = -Math.PI / 2;
          lower.add(torch, beam);
        }
      } else if (isPolice) {
        const batonHandle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8),
          a.darkFeatureMat
        );
        batonHandle.position.set(0, -0.24, 0.06);
        batonHandle.rotation.x = Math.PI / 2 - 0.25;
        const batonTip = new THREE.Mesh(
          new THREE.CylinderGeometry(0.021, 0.024, 0.34, 8),
          a.flameMat
        );
        batonTip.position.set(0, -0.24, 0.28);
        batonTip.rotation.x = Math.PI / 2 - 0.25;
        lower.add(batonHandle, batonTip);
      }
    } else if (isPolice && seed % 2 === 0) {
      // Inspecting officer holds official BRTA document inspection clipboard in left hand
      const board = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.3), a.clipboardMat);
      board.position.set(0, -0.25, 0.14);
      const paper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.25), a.clipboardPaperMat);
      paper.position.set(0, -0.245, 0.14);
      lower.add(board, paper);
    }
    torsoGroup.add(armGroup);
  }

  // Articulated head with distinct facial expressions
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

  // Expressive Eyes + Brows + Mouth
  for (const side of [-1, 1]) {
    const eyeW = new THREE.Mesh(a.eyeWhiteGeo, a.eyeWhiteMat);
    eyeW.position.set(side * 0.042, 0.165, 0.106);
    const pupil = new THREE.Mesh(a.pupilGeo, a.darkFeatureMat);
    pupil.position.set(side * 0.042, 0.165, 0.112);
    const brow = new THREE.Mesh(a.browGeo, a.darkFeatureMat);
    brow.position.set(side * 0.043, 0.19, 0.109);
    brow.rotation.z = isPolice ? side * -0.05 : side * 0.34;
    headGroup.add(eyeW, pupil, brow);
  }

  const mouth = new THREE.Mesh(a.mouthGeo, a.darkFeatureMat);
  mouth.position.set(0, 0.1, 0.108);
  if (role === 'robber' || role === 'extortionist') {
    mouth.scale.set(1.15, 1.5, 1);
  } else {
    mouth.scale.set(0.85, 0.75, 1);
  }
  headGroup.add(mouth);

  if (isPolice) {
    // Bangladesh Traffic Police white-top peaked cap with navy band & brass badge
    const capBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.123, 0.124, 0.036, 12),
      a.policeCapVisorMat
    );
    capBand.position.set(0, 0.215, 0);
    const capCrown = new THREE.Mesh(a.capCrownGeo, a.policeCapTopMat);
    capCrown.position.set(0, 0.258, 0);
    const capVisor = new THREE.Mesh(a.capVisorGeo, a.policeCapVisorMat);
    capVisor.position.set(0, 0.204, 0.095);
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.036, 0.015), a.policeBrassBadgeMat);
    badge.position.set(0, 0.245, 0.126);
    headGroup.add(capBand, capCrown, capVisor, badge);
  } else {
    const bandana = new THREE.Mesh(a.bandanaGeo, a.bandanaMats[seed % a.bandanaMats.length]);
    bandana.position.set(0, 0.205, 0);
    const topHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.5),
      a.darkFeatureMat
    );
    topHair.position.set(0, 0.165, 0);
    headGroup.add(bandana, topHair);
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
    role,
    basePos: new THREE.Vector3(),
    baseRotY: 0,
    phase: (seed * 1.47) % (Math.PI * 2),
    scatterDir: seed % 2 === 0 ? -1 : 1,
  };
}

export function animateEncounterNpc(
  rig: AnimatedNpcRig,
  state: NpcAnimState,
  timeSec: number,
  dt: number
): void {
  const t = timeSec + rig.phase;

  if (state === 'scattering') {
    rig.root.position.x += rig.scatterDir * dt * 4.8;
    const stride = Math.sin(t * 14);
    rig.leftLeg.rotation.x = stride * 0.72;
    rig.rightLeg.rotation.x = -stride * 0.72;
    rig.leftArm.rotation.x = -0.9 + Math.sin(t * 12) * 0.35;
    rig.rightArm.rotation.x = -0.9 - Math.sin(t * 12) * 0.35;
    rig.torsoGroup.rotation.x = 0.22;
    rig.headGroup.rotation.y = Math.sin(t * 9) * 0.45;
    return;
  }

  if (state === 'walking') {
    const stride = Math.sin(t * 7.2);
    rig.leftLeg.rotation.x = stride * 0.52;
    rig.rightLeg.rotation.x = -stride * 0.52;
    rig.leftArm.rotation.x = -0.32 - stride * 0.28;
    rig.leftArm.rotation.z = -0.06;
    rig.rightArm.rotation.x = stride * 0.34;
    rig.rightArm.rotation.z = 0.08;
    rig.torsoGroup.rotation.x = 0.05;
    rig.headGroup.rotation.y = Math.sin(t * 2.2) * 0.08;
    rig.headGroup.rotation.z = 0;
    return;
  }

  if (state === 'signaling_stop') {
    // Officer raises luminous baton high & waves bus down into the inspection bay
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -1.65 + Math.sin(t * 5.2) * 0.22;
    rig.leftArm.rotation.z = -0.25;
    rig.rightArm.rotation.x = -2.15 + Math.sin(t * 4.4) * 0.28;
    rig.rightArm.rotation.z = 0.18;
    rig.torsoGroup.rotation.x = 0.04;
    rig.headGroup.rotation.y = Math.sin(t * 1.6) * 0.12;
    rig.headGroup.rotation.z = 0;
    return;
  }

  if (state === 'inspecting_talk') {
    // Officer stands at driver's window checking clipboard and talking naturally with driver
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = -0.78 + Math.sin(t * 2.1) * 0.08;
    rig.leftArm.rotation.z = -0.18;
    rig.rightArm.rotation.x = -0.95 + Math.sin(t * 4.2) * 0.26;
    rig.rightArm.rotation.z = 0.22 + Math.cos(t * 3.1) * 0.12;
    rig.torsoGroup.rotation.x = 0.06 + Math.sin(t * 2.4) * 0.025;
    rig.headGroup.rotation.y = Math.sin(t * 2.3) * 0.14;
    rig.headGroup.rotation.x = -0.16 + Math.sin(t * 3.8) * 0.06;
    rig.headGroup.rotation.z = 0;
    return;
  }

  if (state === 'saluting') {
    // Police officer salutes & waves bus onward after inspection clears
    rig.leftLeg.rotation.x = 0;
    rig.rightLeg.rotation.x = 0;
    rig.leftArm.rotation.x = 0.08;
    rig.leftArm.rotation.z = -0.1;
    rig.rightArm.rotation.x = -1.35 + Math.sin(t * 4.2) * 0.32;
    rig.rightArm.rotation.z = 0.25;
    rig.torsoGroup.rotation.x = 0;
    rig.headGroup.rotation.x = 0;
    rig.headGroup.rotation.y = Math.sin(t * 1.4) * 0.15;
    return;
  }

  if (state === 'halting' || state === 'menacing') {
    const sway = Math.sin(t * 3.8);
    rig.leftLeg.rotation.x = sway * 0.16;
    rig.rightLeg.rotation.x = -sway * 0.16;
    rig.torsoGroup.rotation.x = 0.08 + Math.sin(t * 5.2) * 0.04;
    rig.leftArm.rotation.x = -1.85 + Math.sin(t * 6.5) * 0.32;
    rig.leftArm.rotation.z = -0.35;
    rig.rightArm.rotation.x = state === 'menacing' ? -1.45 + Math.cos(t * 7.2) * 0.42 : -0.95;
    rig.rightArm.rotation.z = 0.28;
    rig.headGroup.rotation.y = Math.sin(t * 3.1) * 0.22;
    rig.headGroup.rotation.z = Math.sin(t * 4.7) * 0.08;
    return;
  }

  // Idle roadside lookout stance
  const breath = Math.sin(t * 2.1);
  rig.leftLeg.rotation.x = 0;
  rig.rightLeg.rotation.x = 0;
  rig.torsoGroup.rotation.x = breath * 0.03;
  rig.leftArm.rotation.x = breath * 0.08;
  rig.leftArm.rotation.z = -0.08;
  rig.rightArm.rotation.x = -0.25 + breath * 0.1;
  rig.rightArm.rotation.z = 0.12;
  rig.headGroup.rotation.y = Math.sin(t * 1.1) * 0.35;
  rig.headGroup.rotation.x = 0;
  rig.headGroup.rotation.z = 0;
}

export function createRobberEncounterRig(
  difficulty: RobberDifficulty,
  isNight: boolean,
  roadHalfWidth: number,
  seed: number
): RobberEncounterRig {
  const a = getShared();
  const group = new THREE.Group();
  const npcs: AnimatedNpcRig[] = [];
  const torchFlames: THREE.Mesh[] = [];
  const torchLights: THREE.PointLight[] = [];

  const barrierX = -roadHalfWidth * (difficulty === 'high' ? 0.25 : 0.36);
  const barrierHalfWidth = difficulty === 'high' ? 2.15 : difficulty === 'medium' ? 1.55 : 1.05;

  if (difficulty !== 'low') {
    const log = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, barrierHalfWidth * 1.9, 8),
      a.woodMat
    );
    log.rotation.z = Math.PI / 2;
    log.rotation.y = 0.12;
    log.position.set(barrierX, 0.24, 0);
    log.castShadow = true;
    group.add(log);
  }

  const drumOffsets =
    difficulty === 'high'
      ? [-1.6, 0, 1.55]
      : difficulty === 'medium'
        ? [-1.1, 1.05]
        : [-0.7, 0.75];
  for (const dx of drumOffsets) {
    const drum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.88, 10),
      a.drumOrangeMat
    );
    drum.position.set(barrierX + dx, 0.44, (dx * 0.2) % 0.6);
    drum.castShadow = true;
    const stripe = new THREE.Mesh(
      new THREE.CylinderGeometry(0.325, 0.325, 0.18, 10),
      a.drumStripeMat
    );
    stripe.position.set(0, 0.14, 0);
    drum.add(stripe);
    group.add(drum);
  }

  if (difficulty === 'high' || isNight) {
    const tire = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.14, 8, 14), a.tireMat);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(barrierX - barrierHalfWidth - 0.35, 0.16, 1.2);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 7), a.flameMat);
    flame.position.set(barrierX - barrierHalfWidth - 0.35, 0.56, 1.2);
    group.add(tire, flame);
    torchFlames.push(flame);

    if (isNight) {
      const fireLight = new THREE.PointLight('#fb923c', 3.4, 24, 1.6);
      fireLight.position.set(barrierX - barrierHalfWidth - 0.35, 1.15, 1.2);
      group.add(fireLight);
      torchLights.push(fireLight);
    }
  }

  const npcCount = difficulty === 'high' ? 4 : difficulty === 'medium' ? 3 : 2;
  const slots: Array<[number, number]> = [
    [barrierX - barrierHalfWidth - 0.55, -2.4],
    [barrierX + barrierHalfWidth + 0.45, -1.8],
    [barrierX - 0.35, -3.6],
    [-roadHalfWidth - 0.8, 3.2],
  ];

  for (let i = 0; i < npcCount; i++) {
    const role: NpcRole = difficulty === 'low' ? 'extortionist' : 'robber';
    const npc = createAnimatedNpc(role, seed + i * 3);
    const [nx, nz] = slots[i];
    npc.root.position.set(nx, 0, nz);
    npc.root.rotation.y = Math.PI + (i % 2 === 0 ? 0.22 : -0.22);
    npc.basePos.copy(npc.root.position);
    npc.baseRotY = npc.root.rotation.y;
    npc.scatterDir = nx <= barrierX ? -1 : 1;
    group.add(npc.root);
    npcs.push(npc);
  }

  return {
    group,
    npcs,
    torchFlames,
    torchLights,
    barrierCenterOffsetX: barrierX,
    barrierHalfWidth,
  };
}

export function createPoliceCheckpointRig(
  roadHalfWidth: number,
  locationLabel: string,
  isNight: boolean,
  seed = 1
): PoliceCheckpointRig {
  const a = getShared();
  const group = new THREE.Group();
  const npcs: AnimatedNpcRig[] = [];
  const disposableTextures: THREE.Texture[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // 1. Police Checkpost Booth on roadside shoulder (-roadHalfWidth - 2.15)
  const boothX = -roadHalfWidth - 2.15;
  const booth = new THREE.Group();
  booth.position.set(boothX, 0, 1.5);

  const boothBody = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 2.55, 3.2)), a.boothWallMat);
  boothBody.position.y = 1.275;
  boothBody.castShadow = true;
  boothBody.receiveShadow = true;
  booth.add(boothBody);

  const boothBlueBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.66, 0.55, 3.26)), a.boothRoofMat);
  boothBlueBand.position.y = 0.35;
  booth.add(boothBlueBand);

  const boothRoof = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(3.2, 0.22, 3.8)), a.boothRoofMat);
  boothRoof.position.y = 2.66;
  boothRoof.castShadow = true;
  booth.add(boothRoof);

  // Inspection counter window facing road (+X)
  const counterWin = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.12, 0.9, 1.85)), a.boothWindowMat);
  counterWin.position.set(1.31, 1.55, 0);
  booth.add(counterWin);

  // Rooftop Checkpoint Signboard ("POLICE CHECKPOST / locationLabel")
  const signTex = createCheckpointSignTexture('POLICE CHECKPOST', locationLabel.toUpperCase(), '#1e3a8a');
  disposableTextures.push(signTex);
  const signMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: '#93c5fd',
      emissiveMap: signTex,
      emissiveIntensity: isNight ? 0.85 : 0.28,
      roughness: 0.4,
    })
  );
  const boothSign = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18, 1.05, 3.1)), signMat);
  boothSign.position.set(0.8, 3.3, 0);
  booth.add(boothSign);
  group.add(booth);

  // 2. Liftable Red-White Boom Barrier Gate spanning the player's approach lane (at z = +7.5)
  const barrierBaseX = -roadHalfWidth - 0.1;
  const stanchion = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.45, 1.25, 0.45)), a.boothRoofMat);
  stanchion.position.set(barrierBaseX, 0.625, 7.5);
  stanchion.castShadow = true;
  group.add(stanchion);

  const barrierPivot = new THREE.Group();
  barrierPivot.position.set(barrierBaseX, 1.05, 7.5);
  const armSpan = Math.max(4.4, roadHalfWidth * 0.82);
  const segments = 6;
  const segLen = armSpan / segments;
  for (let s = 0; s < segments; s++) {
    const bar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(segLen, 0.13, 0.08)),
      s % 2 === 0 ? a.barrierRedMat : a.barrierWhiteMat
    );
    bar.position.set((s + 0.5) * segLen, 0, 0);
    bar.castShadow = true;
    barrierPivot.add(bar);
  }
  group.add(barrierPivot);

  // 3. Roadside Inspection Bay Ground Markings (yellow border box at x = -roadHalfWidth * 0.48)
  const bayX = -roadHalfWidth * 0.48;
  const bayW = 3.4;
  const bayL = 13.5;
  const bayLeft = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.18, bayL)), a.bayYellowMat);
  bayLeft.rotation.x = -Math.PI / 2;
  bayLeft.position.set(bayX + bayW * 0.5, 0.03, -0.8);
  const bayRight = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(0.18, bayL)), a.bayYellowMat);
  bayRight.rotation.x = -Math.PI / 2;
  bayRight.position.set(bayX - bayW * 0.5, 0.03, -0.8);
  const bayFrontStop = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(bayW + 0.18, 0.42)), a.bayYellowMat);
  bayFrontStop.rotation.x = -Math.PI / 2;
  bayFrontStop.position.set(bayX, 0.03, 5.8);
  group.add(bayLeft, bayRight, bayFrontStop);

  // 4. Illuminated STOP Signboard + Reflective Traffic Cones lining the checkpoint approach
  const stopTex = createCheckpointSignTexture('STOP · থামুন', 'DOCUMENT CHECK', '#b91c1c');
  disposableTextures.push(stopTex);
  const stopSignMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: stopTex,
      emissive: '#fca5a5',
      emissiveMap: stopTex,
      emissiveIntensity: isNight ? 0.9 : 0.25,
      roughness: 0.4,
    })
  );
  const stopPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 8)), a.poleMetalMat);
  stopPole.position.set(-roadHalfWidth - 0.35, 1.3, -11.5);
  const stopBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(1.75, 0.85, 0.1)), stopSignMat);
  stopBoard.position.set(-roadHalfWidth - 0.35, 2.35, -11.5);
  stopBoard.rotation.y = Math.PI;
  group.add(stopPole, stopBoard);

  for (let i = 0; i < 6; i++) {
    const cone = new THREE.Group();
    const coneMesh = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(0.28, 0.78, 8)), a.drumOrangeMat);
    coneMesh.position.y = 0.39;
    const band = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.14, 0.19, 0.18, 8)),
      a.policeReflectiveStripeMat
    );
    band.position.y = 0.42;
    cone.add(coneMesh, band);
    cone.position.set(-roadHalfWidth + 0.55, 0, -10.0 + i * 3.5);
    group.add(cone);
  }

  // 5. Parked Highway Police Interceptor behind booth with flashing red/blue beacons
  const cruiser = createTrafficVehicle('police', 7 + seed);
  cruiser.position.set(-roadHalfWidth - 1.55, 0, -6.5);
  cruiser.rotation.y = 0.1;
  group.add(cruiser);

  const redBeaconMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const blueBeaconMat = new THREE.MeshBasicMaterial({ color: '#3b82f6' });
  const redCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.26)), redBeaconMat);
  redCap.position.set(-roadHalfWidth - 1.79, 1.58, -6.3);
  const blueCap = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.42, 0.16, 0.26)), blueBeaconMat);
  blueCap.position.set(-roadHalfWidth - 1.31, 1.58, -6.3);
  group.add(redCap, blueCap);

  // 6. Overhead Floodlight Mast for crisp Day/Night Checkpoint Lighting
  const mastPole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 8)), a.poleMetalMat);
  mastPole.position.set(-roadHalfWidth - 0.55, 2.7, 1.5);
  const mastArm = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 0.1, 0.1)), a.poleMetalMat);
  mastArm.position.set(-roadHalfWidth + 0.65, 5.35, 1.5);
  const lampHeadMat = trackMat(
    new THREE.MeshBasicMaterial({ color: isNight ? '#fef9c3' : '#e2e8f0' })
  );
  const lampHead = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.65, 0.14, 0.35)), lampHeadMat);
  lampHead.position.set(-roadHalfWidth + 1.65, 5.26, 1.5);
  group.add(mastPole, mastArm, lampHead);

  let floodLight: THREE.PointLight | null = null;
  if (isNight) {
    floodLight = new THREE.PointLight('#fef08a', 4.6, 28, 1.5);
    floodLight.position.set(-roadHalfWidth + 1.65, 4.95, 1.5);
    group.add(floodLight);
  }

  // 7. Two Animated Bangladesh Traffic Police Officers:
  //    Officer[0]: Inspecting officer with clipboard & baton — signals stop, walks to driver's window, inspects docs
  //    Officer[1]: Checkpost duty officer standing beside the booth/barrier
  const officerPositions: Array<[number, number]> = [
    [-roadHalfWidth + 0.85, 2.2],
    [-roadHalfWidth - 0.45, 5.8],
  ];
  for (let i = 0; i < officerPositions.length; i++) {
    const officer = createAnimatedNpc('police', 20 + seed + i * 2);
    officer.root.position.set(officerPositions[i][0], 0, officerPositions[i][1]);
    officer.root.rotation.y = Math.PI - 0.25;
    officer.basePos.copy(officer.root.position);
    officer.baseRotY = officer.root.rotation.y;
    group.add(officer.root);
    npcs.push(officer);
  }

  return {
    group,
    npcs,
    barrierPivot,
    redBeaconMat,
    blueBeaconMat,
    floodLight,
    dispose: () => {
      redBeaconMat.dispose();
      blueBeaconMat.dispose();
      disposableTextures.forEach((t) => t.dispose());
      disposableMats.forEach((m) => m.dispose());
      disposableGeos.forEach((g) => g.dispose());
    },
  };
}
