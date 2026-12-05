import * as THREE from 'three';
import { DHAKA_BARISHAL_COACHES } from '../data/buses';
import { BusModel } from '../types/game';
import {
  createBusLiveryTexture,
  createCoachBrandPlaqueTexture,
  createDestinationBoardTexture,
  createLicensePlateTexture,
} from './textures';
import { createVehicleLabelSprite } from './vehicleLabels';

export type TrafficKind =
  | 'cng'
  | 'rickshaw'
  | 'easy_bike'
  | 'minibus'
  | 'covered_van'
  | 'microbus'
  | 'truck'
  | 'bus'
  | 'car'
  | 'police'
  | 'ambulance'
  | 'motorcycle';

export interface TrafficActor {
  mesh: THREE.Group;
  labelSprite: THREE.Sprite;
  labelHeight: number;
  displayName: string;
  modelName: string;
  kind: TrafficKind;
  x: number;
  z: number;
  laneX: number;
  laneRatio: number; // normalized lateral fraction of halfWidth (-1..1)
  baseLaneRatio: number;
  overtakeTimer: number;
  speedMs: number;
  baseSpeedMs: number;
  accelerationMs2: number;
  direction: 1 | -1; // +1 = same dir as player, -1 = oncoming opposite lane
  halfW: number;
  halfL: number;
  brakeMat?: THREE.MeshStandardMaterial;
  policeRedMat?: THREE.MeshBasicMaterial;
  policeBlueMat?: THREE.MeshBasicMaterial;
  damaged?: boolean;
  damageHazardLights?: boolean;
  accidentFreezeTimer?: number;
}

const WHEEL_MAT = new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.88, metalness: 0.05 });
const RIM_MAT = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.22, metalness: 0.88 });
const DARK_TRIM_MAT = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.55, metalness: 0.5 });
const GLASS_MAT = new THREE.MeshPhysicalMaterial({
  color: '#0f2533',
  roughness: 0.06,
  metalness: 0.22,
  clearcoat: 0.8,
  envMapIntensity: 1.35,
});
const AI_BUS_GLASS_MAT = new THREE.MeshPhysicalMaterial({
  color: '#0d2634',
  roughness: 0.05,
  metalness: 0.12,
  transparent: true,
  opacity: 0.26,
  depthWrite: false,
  side: THREE.DoubleSide,
  clearcoat: 0.85,
  envMapIntensity: 1.1,
});
const HEADLIGHT_MAT = new THREE.MeshBasicMaterial({ color: '#fef08a' });
const DRL_MAT = new THREE.MeshBasicMaterial({ color: '#e0f2fe' });
const CABIN_GLOW_MAT = new THREE.MeshBasicMaterial({ color: '#fef3c7' });
const TAILLIGHT_MAT = new THREE.MeshStandardMaterial({
  color: '#7f1d1d',
  emissive: '#dc2626',
  emissiveIntensity: 0.42,
  roughness: 0.18,
});

// Shared lightweight passenger materials & cached company texture bundles (zero GPU leak on chunk despawn)
const AI_PAX_SKIN_MATS = [
  new THREE.MeshStandardMaterial({ color: '#a16c49', roughness: 0.72 }),
  new THREE.MeshStandardMaterial({ color: '#8c5a3c', roughness: 0.72 }),
  new THREE.MeshStandardMaterial({ color: '#b57e58', roughness: 0.72 }),
];
const AI_PAX_SHIRT_MATS = [
  new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.8 }),
  new THREE.MeshStandardMaterial({ color: '#2563eb', roughness: 0.8 }),
  new THREE.MeshStandardMaterial({ color: '#059669', roughness: 0.8 }),
  new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.8 }),
  new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.8 }),
  new THREE.MeshStandardMaterial({ color: '#7c3aed', roughness: 0.8 }),
];
const AI_PAX_HAIR_MAT = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.85 });
const AI_PAX_SEAT_MAT = new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.78 });

interface CachedAiCoachVisuals {
  liveryTex: THREE.CanvasTexture;
  plaqueTex: THREE.CanvasTexture;
  plateTex: THREE.CanvasTexture;
  destTex: THREE.CanvasTexture;
}
const AI_COACH_TEX_CACHE = new Map<string, CachedAiCoachVisuals>();

function getAiCoachVisuals(coach: BusModel): CachedAiCoachVisuals {
  const existing = AI_COACH_TEX_CACHE.get(coach.id);
  if (existing) return existing;
  const routeText = coach.routeCorridor ?? 'DHAKA ⇄ BARISHAL';
  const entry: CachedAiCoachVisuals = {
    liveryTex: createBusLiveryTexture(coach, 4, routeText, false),
    plaqueTex: createCoachBrandPlaqueTexture(coach, 4),
    plateTex: createLicensePlateTexture(coach.plateNumber ?? 'DHAKA-BA 14-7022', 4),
    destTex: createDestinationBoardTexture(routeText, 4),
  };
  AI_COACH_TEX_CACHE.set(coach.id, entry);
  return entry;
}

function addAiCoachPassengers(g: THREE.Group, coachLen: number, seed: number, winBottom: number): void {
  const torsoGeo = new THREE.BoxGeometry(0.32, 0.38, 0.18);
  const headGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const hairGeo = new THREE.SphereGeometry(0.115, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.58);
  const seatGeo = new THREE.BoxGeometry(0.36, 0.52, 0.12);

  // Uniformed right-hand driver silhouette
  const drvTorso = new THREE.Mesh(torsoGeo, AI_PAX_SHIRT_MATS[0]);
  drvTorso.position.set(0.6, winBottom + 0.58, coachLen * 0.5 - 1.48);
  const drvHead = new THREE.Mesh(headGeo, AI_PAX_SKIN_MATS[0]);
  drvHead.position.set(0.6, winBottom + 0.88, coachLen * 0.5 - 1.48);
  const drvHair = new THREE.Mesh(hairGeo, AI_PAX_HAIR_MAT);
  drvHair.position.set(0.6, winBottom + 0.9, coachLen * 0.5 - 1.48);
  g.add(drvTorso, drvHead, drvHair);

  const rowStart = coachLen * 0.5 - 2.35;
  const rowCount = coachLen > 13 ? 8 : 7;
  for (let r = 0; r < rowCount; r++) {
    const rz = rowStart - r * 1.05;
    for (const [colIdx, sx] of [-0.84, -0.45, 0.45, 0.84].entries()) {
      const seat = new THREE.Mesh(seatGeo, AI_PAX_SEAT_MAT);
      seat.position.set(sx, winBottom + 0.54, rz - 0.14);
      g.add(seat);

      // Occupy ~78% of window seats & ~55% of aisle seats for natural full highway load
      const hash = (seed * 31 + r * 17 + colIdx * 13) % 10;
      const occupied = Math.abs(sx) > 0.7 ? hash < 8 : hash < 5;
      if (!occupied) continue;

      const skin = AI_PAX_SKIN_MATS[(r + colIdx + seed) % AI_PAX_SKIN_MATS.length];
      const shirt = AI_PAX_SHIRT_MATS[(r * 3 + colIdx + seed) % AI_PAX_SHIRT_MATS.length];

      const torso = new THREE.Mesh(torsoGeo, shirt);
      torso.position.set(sx, winBottom + 0.56, rz);
      const head = new THREE.Mesh(headGeo, skin);
      head.position.set(sx, winBottom + 0.86, rz);
      const hair = new THREE.Mesh(hairGeo, AI_PAX_HAIR_MAT);
      hair.position.set(sx, winBottom + 0.88, rz);
      g.add(torso, head, hair);
    }
  }
}

function addWheelPair(
  g: THREE.Group,
  radius: number,
  width: number,
  wx: number,
  wz: number
): void {
  const tGeo = new THREE.CylinderGeometry(radius, radius, width, 16);
  tGeo.rotateZ(Math.PI / 2);
  const rGeo = new THREE.CylinderGeometry(radius * 0.58, radius * 0.58, width + 0.02, 12);
  rGeo.rotateZ(Math.PI / 2);
  for (const side of [-1, 1]) {
    const tire = new THREE.Mesh(tGeo, WHEEL_MAT);
    tire.position.set(side * wx, radius, wz);
    tire.castShadow = true;
    const rim = new THREE.Mesh(rGeo, RIM_MAT);
    tire.add(rim);
    g.add(tire);
  }
}

export function createTrafficVehicle(kind: TrafficKind, busVariantSeed?: number): THREE.Group {
  const g = new THREE.Group();
  const seed = Math.abs(busVariantSeed ?? 0);
  const brakeMat = new THREE.MeshStandardMaterial({
    color: '#7f1d1d',
    emissive: '#ff1e1e',
    emissiveIntensity: 0.35,
    roughness: 0.14,
  });
  g.userData.brakeMat = brakeMat;

  if (kind === 'cng') {
    const greenMat = new THREE.MeshPhysicalMaterial({ color: '#059669', roughness: 0.35, metalness: 0.25, clearcoat: 0.4 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.7 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.72, 2.45), greenMat);
    body.position.y = 0.58;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 2.2), canopyMat);
    roof.position.set(0, 1.52, -0.05);
    const shield = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 0.08), GLASS_MAT);
    shield.position.set(0, 1.15, 1.05);
    const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.08, 10), HEADLIGHT_MAT);
    hl.rotation.x = Math.PI / 2;
    hl.position.set(0, 0.64, 1.24);
    g.add(body, roof, shield, hl);
    for (const side of [-1, 1]) {
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.05), brakeMat);
      tl.position.set(side * 0.46, 0.58, -1.24);
      g.add(tl);
    }

    const wGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.14, 12);
    wGeo.rotateZ(Math.PI / 2);
    const fw = new THREE.Mesh(wGeo, WHEEL_MAT);
    fw.position.set(0, 0.24, 0.95);
    g.add(fw);
    addWheelPair(g, 0.24, 0.14, 0.58, -0.82);
  } else if (kind === 'rickshaw') {
    const hoodMat = new THREE.MeshStandardMaterial({ color: '#e11d48', roughness: 0.55 });
    const trimMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.38 });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.48, 1.05), trimMat);
    seat.position.set(0, 0.62, -0.35);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.62, 0.85), hoodMat);
    hood.position.set(0, 1.18, -0.45);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 1.65), WHEEL_MAT);
    frame.position.set(0, 0.52, 0.35);
    const rearReflector = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.04), brakeMat);
    rearReflector.position.set(0, 0.46, -0.89);
    const wGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.06, 14);
    wGeo.rotateZ(Math.PI / 2);
    const fw = new THREE.Mesh(wGeo, WHEEL_MAT);
    fw.position.set(0, 0.34, 0.98);
    g.add(seat, hood, frame, rearReflector, fw);
    addWheelPair(g, 0.34, 0.06, 0.56, -0.45);
  } else if (kind === 'truck') {
    const cabMat = new THREE.MeshPhysicalMaterial({ color: '#0284c7', roughness: 0.28, metalness: 0.25, clearcoat: 0.55 });
    const cargoMat = new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.62 });
    const artMat = new THREE.MeshStandardMaterial({ color: '#ef4444', roughness: 0.45 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.95, 2.2), cabMat);
    cab.position.set(0, 1.45, 2.55);
    cab.castShadow = true;
    const cargo = new THREE.Mesh(new THREE.BoxGeometry(2.45, 2.25, 5.4), cargoMat);
    cargo.position.set(0, 1.7, -1.3);
    cargo.castShadow = true;
    const crown = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.45, 0.9), artMat);
    crown.position.set(0, 2.65, 2.45);
    const ws = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.74, 0.08), GLASS_MAT);
    ws.position.set(0, 1.88, 3.66);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.08), RIM_MAT);
    grille.position.set(0, 1.0, 3.66);
    g.add(cab, cargo, crown, ws, grille);

    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), HEADLIGHT_MAT);
      hl.position.set(side * 0.92, 0.88, 3.67);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.15, 0.06), brakeMat);
      tl.position.set(side * 0.96, 0.72, -4.01);
      g.add(hl, tl);
    }
    for (const wz of [2.5, -0.8, -2.9]) addWheelPair(g, 0.48, 0.32, 1.05, wz);
  } else if (kind === 'bus') {
    // 10 Authentic Dhaka–Barishal Bangladeshi Intercity Bus Models
    const seed = Math.abs(busVariantSeed ?? Math.floor(Math.random() * DHAKA_BARISHAL_COACHES.length));
    const coach = DHAKA_BARISHAL_COACHES[seed % DHAKA_BARISHAL_COACHES.length];
    const visuals = getAiCoachVisuals(coach);

    const L = Math.min(13.2, Math.max(11.4, coach.lengthM));
    const halfL = L * 0.5;
    const W = coach.widthM;
    const H = coach.heightM;
    const chassisBottom = 0.36;
    const lowerTop = H * 0.5;
    const winH = H * 0.33;
    const roofY = lowerTop + winH;
    const isSHD = coach.frontStyle === 'shd_double_glass';
    const isClassicSplit = coach.frontStyle === 'classic_split';
    const hasTagAxle = coach.lengthM > 13.0;
    const frontAxleZ = halfL - 2.15;
    const rearAxleZ = -halfL + 2.35;
    const tagAxleZ = rearAxleZ - 1.25;

    const liveryMat = new THREE.MeshPhysicalMaterial({
      map: visuals.liveryTex,
      roughness: 0.22,
      metalness: 0.24,
      clearcoat: 0.85,
      envMapIntensity: 1.35,
    });
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: coach.primaryColor,
      roughness: 0.22,
      metalness: 0.28,
      clearcoat: 0.88,
      envMapIntensity: 1.4,
    });
    const stripeMat = new THREE.MeshPhysicalMaterial({
      color: coach.accentColor,
      roughness: 0.24,
      metalness: 0.35,
      clearcoat: 0.7,
    });
    const roofMat = new THREE.MeshStandardMaterial({ color: coach.secondaryColor, roughness: 0.32 });
    const plaqueMat = new THREE.MeshBasicMaterial({ map: visuals.plaqueTex });
    const plateMat = new THREE.MeshBasicMaterial({ map: visuals.plateTex });
    const destMat = new THREE.MeshBasicMaterial({ map: visuals.destTex });

    // Lower hull extruded with semicircular wheel-arch cutouts (supports 4x2 and tri-axle 6x2!)
    const hullShape = new THREE.Shape();
    hullShape.moveTo(-halfL + 0.1, chassisBottom);
    const axles = hasTagAxle ? [tagAxleZ, rearAxleZ, frontAxleZ] : [rearAxleZ, frontAxleZ];
    for (const az of axles) {
      hullShape.lineTo(az - 0.58, chassisBottom);
      hullShape.absarc(az, 0.48, 0.58, Math.PI, 0, true);
      hullShape.lineTo(az + 0.58, chassisBottom);
    }
    hullShape.lineTo(halfL - 0.1, chassisBottom);
    hullShape.lineTo(halfL - 0.1, lowerTop);
    hullShape.lineTo(-halfL + 0.1, lowerTop);
    hullShape.closePath();

    const hullDepth = W - 0.1;
    const lowerGeo = new THREE.ExtrudeGeometry(hullShape, {
      depth: hullDepth,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.035,
      bevelSegments: 2,
      curveSegments: 12,
    });
    lowerGeo.rotateY(-Math.PI / 2);
    lowerGeo.translate(hullDepth * 0.5, 0, 0);

    // Project coach-length UVs onto extruded hull for full company livery graphics
    {
      const posAttr = lowerGeo.attributes.position;
      const uvAttr = lowerGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i++) {
        const py = posAttr.getY(i);
        const pz = posAttr.getZ(i);
        const u = THREE.MathUtils.clamp((pz + halfL) / L, 0.01, 0.99);
        const v = THREE.MathUtils.clamp((py - chassisBottom) / (H - chassisBottom), 0.01, 0.54);
        uvAttr.setXY(i, u, v);
      }
      uvAttr.needsUpdate = true;
    }

    const lowerHull = new THREE.Mesh(lowerGeo, liveryMat);
    lowerHull.castShadow = true;
    g.add(lowerHull);

    // Side company banner strips above & below window line + chrome beltline
    const beltChrome = new THREE.Mesh(new THREE.BoxGeometry(W + 0.03, 0.04, L - 0.35), RIM_MAT);
    beltChrome.position.set(0, lowerTop - 0.02, 0);
    const cantRail = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, 0.22, L - 0.3), bodyMat);
    cantRail.position.set(0, roofY + 0.04, 0);
    g.add(beltChrome, cantRail);

    // Side company nameplate decals on left & right flanks for crisp mid-distance recognition
    for (const side of [-1, 1]) {
      const sideSign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.52), plaqueMat);
      sideSign.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
      sideSign.position.set(side * (W * 0.5 + 0.028), lowerTop - 0.34, 0.2);
      g.add(sideSign);
    }

    // Translucent panoramic cabin glass + pillars + interior ceiling glow + visible passengers!
    const sideWin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, winH, L - 0.9), AI_BUS_GLASS_MAT);
    sideWin.position.set(0, lowerTop + winH * 0.5, -0.15);
    sideWin.renderOrder = 6;
    g.add(sideWin);

    const pillarCount = 7;
    for (let i = 0; i <= pillarCount; i++) {
      const pz = -halfL + 0.35 + (i / pillarCount) * (L - 0.9);
      const mul = new THREE.Mesh(new THREE.BoxGeometry(W - 0.01, winH, 0.09), DARK_TRIM_MAT);
      mul.position.set(0, lowerTop + winH * 0.5, pz);
      g.add(mul);
    }

    const cabinFloor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.25, 0.05, L - 0.6), DARK_TRIM_MAT);
    cabinFloor.position.set(0, lowerTop + 0.02, 0);
    const ceilingStrip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.025, L - 1.8), CABIN_GLOW_MAT);
    ceilingStrip.position.set(0, roofY - 0.08, -0.2);
    g.add(cabinFloor, ceilingStrip);

    // Visible seated 3D passengers & driver inside every AI coach
    addAiCoachPassengers(g, L, seed, lowerTop);

    // Roof structure: AC multi-fan pod vs Non-AC roof hatches
    const roof = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.2, L - 0.3), roofMat);
    roof.position.y = roofY + 0.14;
    const roofCrown = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 0.24, 0.45), bodyMat);
    roofCrown.position.set(0, roofY + 0.1, halfL - 0.15);
    roofCrown.rotation.x = -0.2;
    g.add(roof, roofCrown);

    if (coach.isAC) {
      const acPod = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.25, 4.1), roofMat);
      acPod.position.set(0, roofY + 0.35, -0.4);
      const acTrim = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 3.85), stripeMat);
      acTrim.position.set(0, roofY + 0.32, -0.4);
      g.add(acPod, acTrim);
    } else {
      for (const hz of [1.6, -2.0]) {
        const hatch = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.07, 0.82), DARK_TRIM_MAT);
        hatch.position.set(0, roofY + 0.26, hz);
        g.add(hatch);
      }
    }

    if (isSHD) {
      const spoiler = new THREE.Mesh(new THREE.BoxGeometry(W - 0.24, 0.1, 0.4), stripeMat);
      spoiler.position.set(0, roofY + 0.28, -halfL + 0.25);
      spoiler.rotation.x = -0.16;
      g.add(spoiler);
    }

    // Front Windshield Variant (SHD double-glass + bando vs classic split-pane vs single panoramic)
    const frontWin = new THREE.Mesh(new THREE.BoxGeometry(W - 0.18, winH + 0.06, 0.07), AI_BUS_GLASS_MAT);
    frontWin.position.set(0, lowerTop + winH * 0.5, halfL - 0.02);
    frontWin.rotation.x = isClassicSplit ? -0.04 : -0.1;
    frontWin.renderOrder = 6;
    g.add(frontWin);

    if (isSHD) {
      const bando = new THREE.Mesh(new THREE.BoxGeometry(W - 0.06, 0.13, 0.12), bodyMat);
      bando.position.set(0, lowerTop + winH * 0.72, halfL + 0.01);
      g.add(bando);
    } else if (isClassicSplit) {
      const centerBar = new THREE.Mesh(new THREE.BoxGeometry(0.065, winH + 0.08, 0.08), DARK_TRIM_MAT);
      centerBar.position.set(0, lowerTop + winH * 0.5, halfL + 0.01);
      g.add(centerBar);
    }

    // Front destination LED board + front & rear company branding plaques + plates
    const frontDest = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.22), destMat);
    frontDest.position.set(0, lowerTop + winH - 0.14, halfL + 0.03);
    const frontLogo = new THREE.Mesh(new THREE.PlaneGeometry(1.46, 0.24), plaqueMat);
    frontLogo.position.set(0, roofY + 0.12, halfL + 0.09);
    const rearLogo = new THREE.Mesh(new THREE.PlaneGeometry(1.42, 0.26), plaqueMat);
    rearLogo.rotation.y = Math.PI;
    rearLogo.position.set(0, lowerTop + 0.14, -halfL - 0.02);

    // Distinct Manufacturer Front Grille (Scania Trap / Volvo Diagonal / Hyundai Wing / Hino Bars)
    const grilleDark = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.28, 0.06), DARK_TRIM_MAT);
    grilleDark.position.set(0, chassisBottom + 0.58, halfL + 0.03);
    g.add(frontDest, frontLogo, rearLogo, grilleDark);

    if (coach.grilleStyle === 'volvo_diag') {
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.036, 0.05), RIM_MAT);
      diag.position.set(0, chassisBottom + 0.58, halfL + 0.06);
      diag.rotation.z = 0.45;
      g.add(diag);
    } else if (coach.grilleStyle === 'scania_trap') {
      for (const gy of [0.49, 0.58, 0.67]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.032, 0.05), RIM_MAT);
        bar.position.set(0, chassisBottom + gy, halfL + 0.06);
        g.add(bar);
      }
    } else {
      for (const gy of [0.52, 0.62]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.03, 0.05), RIM_MAT);
        bar.position.set(0, chassisBottom + gy, halfL + 0.06);
        g.add(bar);
      }
    }

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.32, 0.2), DARK_TRIM_MAT);
    bumper.position.set(0, chassisBottom + 0.15, halfL + 0.05);
    const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(W + 0.04, 0.32, 0.18), DARK_TRIM_MAT);
    rearBumper.position.set(0, chassisBottom + 0.15, -halfL - 0.02);
    const fPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.12), plateMat);
    fPlate.position.set(0, chassisBottom + 0.18, halfL + 0.16);
    const rPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.12), plateMat);
    rPlate.rotation.y = Math.PI;
    rPlate.position.set(0, chassisBottom + 0.18, -halfL - 0.12);
    g.add(bumper, rearBumper, fPlate, rPlate);

    // Wheel-arch fender flares, swan-neck mirrors, coach-specific headlights, DRLs & brake bars
    const flareGeo = new THREE.TorusGeometry(0.6, 0.04, 6, 16, Math.PI);
    flareGeo.rotateY(Math.PI / 2);
    for (const side of [-1, 1]) {
      for (const az of axles) {
        const flare = new THREE.Mesh(flareGeo, DARK_TRIM_MAT);
        flare.position.set(side * (W * 0.5 - 0.01), 0.48, az);
        g.add(flare);
      }

      const mArm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.28), DARK_TRIM_MAT);
      mArm.position.set(side * (W * 0.5 + 0.12), lowerTop + 0.55, halfL - 0.04);
      mArm.rotation.y = side * -0.45;
      const mHead = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.38, 0.17), bodyMat);
      mHead.position.set(side * (W * 0.5 + 0.28), lowerTop + 0.4, halfL + 0.1);

      const hlBezel = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.18, 0.07), DARK_TRIM_MAT);
      hlBezel.position.set(side * (W * 0.5 - 0.36), chassisBottom + 0.52, halfL + 0.04);
      if (coach.headlightStyle === 'swept_led_blade') {
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.065, 0.05), HEADLIGHT_MAT);
        blade.position.set(side * (W * 0.5 - 0.36), chassisBottom + 0.53, halfL + 0.075);
        blade.rotation.z = side * 0.12;
        g.add(blade);
      } else {
        for (const px of [-0.11, 0.11]) {
          const proj = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), HEADLIGHT_MAT);
          proj.position.set(side * (W * 0.5 - 0.36) + px, chassisBottom + 0.53, halfL + 0.07);
          g.add(proj);
        }
      }
      const drl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.03, 0.05), DRL_MAT);
      drl.position.set(side * (W * 0.5 - 0.36), chassisBottom + 0.43, halfL + 0.072);

      const tlUpper = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.06), TAILLIGHT_MAT);
      tlUpper.position.set(side * (W * 0.5 - 0.36), chassisBottom + 0.68, -halfL - 0.02);
      const tlLower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.075, 0.065), brakeMat);
      tlLower.position.set(side * (W * 0.5 - 0.36), chassisBottom + 0.53, -halfL - 0.025);
      g.add(mArm, mHead, hlBezel, drl, tlUpper, tlLower);
    }
    const aiHighBrake = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.048, 0.055), brakeMat);
    aiHighBrake.position.set(0, roofY + 0.12, -halfL - 0.01);
    g.add(aiHighBrake);

    for (const wz of axles) addWheelPair(g, 0.49, 0.36, W * 0.5 - 0.18, wz);
  } else if (kind === 'motorcycle') {
    const bikeMat = new THREE.MeshPhysicalMaterial({ color: '#dc2626', roughness: 0.25, metalness: 0.5, clearcoat: 0.7 });
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.58, 1.65), bikeMat);
    frame.position.y = 0.65;
    const fairing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.45), bikeMat);
    fairing.position.set(0, 0.95, 0.56);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.06), HEADLIGHT_MAT);
    hl.position.set(0, 0.92, 0.8);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.09, 0.06), brakeMat);
    tl.position.set(0, 0.82, -0.84);
    const rider = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.78, 0.42), new THREE.MeshStandardMaterial({ color: '#1e293b' }));
    rider.position.set(0, 1.18, -0.05);
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 10), RIM_MAT);
    helmet.position.set(0, 1.68, -0.02);
    g.add(frame, fairing, hl, tl, rider, helmet);

    const wGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.12, 12);
    wGeo.rotateZ(Math.PI / 2);
    const fw = new THREE.Mesh(wGeo, WHEEL_MAT);
    fw.position.set(0, 0.32, 0.68);
    const rw = new THREE.Mesh(wGeo, WHEEL_MAT);
    rw.position.set(0, 0.32, -0.68);
    g.add(fw, rw);
  } else if (kind === 'minibus') {
    const colors = ['#0284c7', '#16a34a', '#dc2626', '#d97706'];
    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: colors[seed % colors.length],
      roughness: 0.32,
      metalness: 0.28,
      clearcoat: 0.6,
    });
    const creamMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.9, 6.8), bodyMat);
    body.position.y = 1.42;
    body.castShadow = true;
    const upperBand = new THREE.Mesh(new THREE.BoxGeometry(2.17, 0.72, 6.72), creamMat);
    upperBand.position.y = 1.85;
    const winBand = new THREE.Mesh(new THREE.BoxGeometry(2.19, 0.56, 6.4), AI_BUS_GLASS_MAT);
    winBand.position.y = 1.85;
    const roofRack = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 4.6), DARK_TRIM_MAT);
    roofRack.position.set(0, 2.44, -0.3);
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), HEADLIGHT_MAT);
    hlL.position.set(-0.72, 0.9, 3.42);
    const hlR = hlL.clone();
    hlR.position.x = 0.72;
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), brakeMat);
    tlL.position.set(-0.72, 0.95, -3.42);
    const tlR = tlL.clone();
    tlR.position.x = 0.72;
    g.add(body, upperBand, winBand, roofRack, hlL, hlR, tlL, tlR);
    addWheelPair(g, 0.39, 0.24, 0.95, 2.05);
    addWheelPair(g, 0.39, 0.24, 0.95, -1.95);
  } else if (kind === 'covered_van') {
    const cabMat = new THREE.MeshPhysicalMaterial({
      color: seed % 2 === 0 ? '#0369a1' : '#b91c1c',
      roughness: 0.32,
      metalness: 0.4,
      clearcoat: 0.5,
    });
    const boxMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.55, metalness: 0.25 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#0284c7', roughness: 0.4 });
    const cab = new THREE.Mesh(new THREE.BoxGeometry(2.18, 1.85, 1.95), cabMat);
    cab.position.set(0, 1.38, 2.45);
    cab.castShadow = true;
    const cabWin = new THREE.Mesh(new THREE.BoxGeometry(2.02, 0.68, 0.08), GLASS_MAT);
    cabWin.position.set(0, 1.66, 3.43);
    const cargoBox = new THREE.Mesh(new THREE.BoxGeometry(2.26, 2.38, 5.15), boxMat);
    cargoBox.position.set(0, 1.85, -1.15);
    cargoBox.castShadow = true;
    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.28, 5.0), stripeMat);
    sideStripe.position.set(0, 1.85, -1.15);
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), brakeMat);
    tlL.position.set(-0.78, 0.85, -3.74);
    const tlR = tlL.clone();
    tlR.position.x = 0.78;
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.06), HEADLIGHT_MAT);
    hlL.position.set(-0.76, 0.78, 3.44);
    const hlR = hlL.clone();
    hlR.position.x = 0.76;
    g.add(cab, cabWin, cargoBox, sideStripe, tlL, tlR, hlL, hlR);
    addWheelPair(g, 0.44, 0.28, 1.0, 2.35);
    addWheelPair(g, 0.44, 0.28, 1.0, -2.0);
  } else if (kind === 'microbus') {
    const vanColors = ['#f8fafc', '#cbd5e1', '#1e293b', '#e2e8f0'];
    const vanMat = new THREE.MeshPhysicalMaterial({
      color: vanColors[seed % vanColors.length],
      roughness: 0.22,
      metalness: 0.42,
      clearcoat: 0.85,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.86, 1.48, 4.7), vanMat);
    body.position.y = 1.08;
    body.castShadow = true;
    const glassBand = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.56, 3.7), GLASS_MAT);
    glassBand.position.set(0, 1.38, -0.1);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.24, 0.06), RIM_MAT);
    grille.position.set(0, 0.68, 2.36);
    const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.16, 0.06), brakeMat);
    tlL.position.set(-0.68, 0.88, -2.36);
    const tlR = tlL.clone();
    tlR.position.x = 0.68;
    const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.06), HEADLIGHT_MAT);
    hlL.position.set(-0.68, 0.74, 2.36);
    const hlR = hlL.clone();
    hlR.position.x = 0.68;
    g.add(body, glassBand, grille, tlL, tlR, hlL, hlR);
    addWheelPair(g, 0.34, 0.22, 0.84, 1.45);
    addWheelPair(g, 0.34, 0.22, 0.84, -1.45);
  } else if (kind === 'easy_bike') {
    const ebMat = new THREE.MeshPhysicalMaterial({
      color: seed % 2 === 0 ? '#15803d' : '#eab308',
      roughness: 0.35,
      metalness: 0.25,
      clearcoat: 0.55,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.62, 2.55), ebMat);
    base.position.y = 0.56;
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.1, 2.35), new THREE.MeshStandardMaterial({ color: '#0f172a', roughness: 0.7 }));
    canopy.position.set(0, 1.72, -0.05);
    for (const px of [-0.56, 0.56]) {
      for (const pz of [-1.05, 0.15, 1.05]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 6), DARK_TRIM_MAT);
        post.position.set(px, 1.16, pz);
        g.add(post);
      }
    }
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.52, 0.05), GLASS_MAT);
    windshield.position.set(0, 1.32, 1.16);
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), HEADLIGHT_MAT);
    hl.position.set(0, 0.68, 1.29);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.1, 0.06), brakeMat);
    tl.position.set(0, 0.66, -1.29);
    g.add(base, canopy, windshield, hl, tl);
    addWheelPair(g, 0.26, 0.14, 0.6, -0.95);
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.12, 12), WHEEL_MAT);
    fw.rotation.z = Math.PI / 2;
    fw.position.set(0, 0.25, 1.05);
    g.add(fw);
  } else {
    // Detailed Car / SUV / Highway Police / Ambulance
    const isPolice = kind === 'police';
    const isAmb = kind === 'ambulance';
    const paintColor = isPolice
      ? '#0f172a'
      : isAmb
        ? '#f8fafc'
        : ['#e2e8f0', '#2563eb', '#dc2626', '#059669', '#475569'][Math.floor(Math.random() * 5)];
    const carMat = new THREE.MeshPhysicalMaterial({
      color: paintColor,
      roughness: 0.2,
      metalness: 0.38,
      clearcoat: 0.9,
      envMapIntensity: 1.35,
    });
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.72, 4.35), carMat);
    base.position.y = 0.62;
    base.castShadow = true;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.68, isAmb ? 0.95 : 0.62, isAmb ? 2.8 : 2.15),
      carMat
    );
    cabin.position.set(0, isAmb ? 1.35 : 1.18, isAmb ? -0.35 : -0.15);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.45, 1.9), GLASS_MAT);
    win.position.set(0, 1.2, -0.12);
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.06), RIM_MAT);
    grille.position.set(0, 0.56, 2.19);
    g.add(base, cabin, win, grille);

    for (const side of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.06), HEADLIGHT_MAT);
      hl.position.set(side * 0.66, 0.66, 2.19);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.065), brakeMat);
      tl.position.set(side * 0.66, 0.72, -2.195);
      g.add(hl, tl);
    }
    const carHighBrake = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.05), brakeMat);
    carHighBrake.position.set(0, isAmb ? 1.76 : 1.44, isAmb ? -1.76 : -1.24);
    g.add(carHighBrake);

    if (isPolice || isAmb) {
      const redBeaconMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
      const blueBeaconMat = new THREE.MeshBasicMaterial({ color: '#3b82f6' });
      const barRed = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.24), redBeaconMat);
      barRed.position.set(-0.24, isAmb ? 1.88 : 1.56, 0.2);
      const barBlue = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 0.24), blueBeaconMat);
      barBlue.position.set(0.24, isAmb ? 1.88 : 1.56, 0.2);
      g.userData.policeRedMat = redBeaconMat;
      g.userData.policeBlueMat = blueBeaconMat;
      g.add(barRed, barBlue);
    }

    addWheelPair(g, 0.33, 0.22, 0.85, 1.35);
    addWheelPair(g, 0.33, 0.22, 0.85, -1.35);
  }

  return g;
}

export interface TrafficVehicleSpec {
  halfW: number;
  halfL: number;
  baseSpeedMs: number;
  accelerationMs2: number;
  labelHeight: number;
  displayName: string;
  modelName: string;
  badgeColor: string;
}

const CAR_TRAFFIC_MODELS = [
  { name: 'Toyota Corolla', model: 'Axio Hybrid Sedan' },
  { name: 'Honda Civic', model: 'RS Turbo 1.5' },
  { name: 'Toyota Premio', model: 'F EX Executive' },
  { name: 'Mitsubishi Pajero', model: 'Sport 4WD SUV' },
  { name: 'Toyota Allion', model: 'A15 Touring' },
];

const BIKE_TRAFFIC_MODELS = [
  { name: 'Yamaha R15', model: 'V4 Racing 155cc' },
  { name: 'Suzuki Gixxer', model: 'SF 250 Fi' },
  { name: 'Honda CBR', model: '150R Street' },
  { name: 'Bajaj Pulsar', model: 'NS160 Twin Disc' },
];

export function getTrafficBounds(kind: TrafficKind, variantSeed = 0): TrafficVehicleSpec {
  const seed = Math.abs(variantSeed);
  switch (kind) {
    case 'cng':
      return {
        halfW: 0.72,
        halfL: 1.35,
        baseSpeedMs: 11.8 + (seed % 3) * 0.7,
        accelerationMs2: 2.3,
        labelHeight: 2.15,
        displayName: 'Bajaj RE CNG',
        modelName: 'Auto-Rickshaw 205cc',
        badgeColor: '#10b981',
      };
    case 'rickshaw':
      return {
        halfW: 0.62,
        halfL: 1.1,
        baseSpeedMs: 5.4 + (seed % 2) * 0.5,
        accelerationMs2: 1.1,
        labelHeight: 1.95,
        displayName: 'Bangla Rickshaw',
        modelName: 'Classic 3-Wheeler',
        badgeColor: '#f43f5e',
      };
    case 'truck':
      return {
        halfW: 1.3,
        halfL: 4.1,
        baseSpeedMs: 14.5 + (seed % 3) * 1.1,
        accelerationMs2: 1.35,
        labelHeight: 3.45,
        displayName: 'Tata Prima Cargo',
        modelName: '4928.S Heavy Truck',
        badgeColor: '#f59e0b',
      };
    case 'bus': {
      const coach = DHAKA_BARISHAL_COACHES[seed % DHAKA_BARISHAL_COACHES.length];
      const clampedHalfL = Math.min(6.6, Math.max(5.7, coach.lengthM * 0.5));
      return {
        halfW: coach.widthM * 0.52,
        halfL: clampedHalfL,
        baseSpeedMs: coach.isAC ? 21.5 + (seed % 3) * 1.1 : 19.2 + (seed % 3) * 0.8,
        accelerationMs2: coach.horsePower >= 400 ? 2.1 : 1.75,
        labelHeight: coach.heightM + 0.55,
        displayName: coach.companyName,
        modelName: `${coach.chassis} · Dhaka–Barishal`,
        badgeColor: coach.accentColor,
      };
    }
    case 'motorcycle': {
      const m = BIKE_TRAFFIC_MODELS[seed % BIKE_TRAFFIC_MODELS.length];
      return {
        halfW: 0.35,
        halfL: 0.95,
        baseSpeedMs: 19.5 + (seed % 4) * 1.6,
        accelerationMs2: 5.4,
        labelHeight: 2.1,
        displayName: m.name,
        modelName: m.model,
        badgeColor: '#ef4444',
      };
    }
    case 'police':
      return {
        halfW: 1.0,
        halfL: 2.25,
        baseSpeedMs: 23.0,
        accelerationMs2: 4.2,
        labelHeight: 2.15,
        displayName: 'Highway Police',
        modelName: 'Patrol Interceptor',
        badgeColor: '#60a5fa',
      };
    case 'ambulance':
      return {
        halfW: 1.0,
        halfL: 2.25,
        baseSpeedMs: 23.8,
        accelerationMs2: 4.0,
        labelHeight: 2.35,
        displayName: 'Emergency Care',
        modelName: 'HiAce Ambulance',
        badgeColor: '#f87171',
      };
    case 'easy_bike':
      return {
        halfW: 0.65,
        halfL: 1.3,
        baseSpeedMs: 8.6 + (seed % 3) * 0.6,
        accelerationMs2: 1.8,
        labelHeight: 2.05,
        displayName: 'Bangla Easy-Bike',
        modelName: 'Battery Auto-Loader',
        badgeColor: '#22c55e',
      };
    case 'minibus':
      return {
        halfW: 1.12,
        halfL: 3.45,
        baseSpeedMs: 16.5 + (seed % 3) * 1.1,
        accelerationMs2: 1.8,
        labelHeight: 2.95,
        displayName: 'Local Minibus',
        modelName: 'Mofussil City Express',
        badgeColor: '#38bdf8',
      };
    case 'covered_van':
      return {
        halfW: 1.16,
        halfL: 3.75,
        baseSpeedMs: 15.8 + (seed % 3) * 0.9,
        accelerationMs2: 1.55,
        labelHeight: 3.35,
        displayName: 'BD Cargo Van',
        modelName: 'Isuzu Enclosed Box Van',
        badgeColor: '#e2e8f0',
      };
    case 'microbus':
      return {
        halfW: 0.96,
        halfL: 2.4,
        baseSpeedMs: 20.4 + (seed % 4) * 1.2,
        accelerationMs2: 3.4,
        labelHeight: 2.25,
        displayName: 'Toyota HiAce / Noah',
        modelName: 'Executive Microbus',
        badgeColor: '#cbd5e1',
      };
    default: {
      const m = CAR_TRAFFIC_MODELS[seed % CAR_TRAFFIC_MODELS.length];
      return {
        halfW: 1.0,
        halfL: 2.25,
        baseSpeedMs: 19.8 + (seed % 5) * 1.4,
        accelerationMs2: 3.9,
        labelHeight: 2.0,
        displayName: m.name,
        modelName: m.model,
        badgeColor: '#a78bfa',
      };
    }
  }
}

/**
 * Procedural Bangladesh River Vessels (Passenger Launch, Sand/Cargo Barge, Country Boat)
 * spawned beneath mega bridges, haor wetlands, and near ferry terminals.
 */
export function createRiverVessel(
  kind: 'launch' | 'cargo_vessel' | 'country_boat',
  seed = 0
): THREE.Group {
  const g = new THREE.Group();
  const s = Math.abs(seed);

  if (kind === 'launch') {
    // Classic multi-deck Bangladeshi River Passenger Launch (e.g., Sundarban / Suravi / Green Line)
    const hullMat = new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? '#0f172a' : '#1e3a8a', roughness: 0.6 });
    const deckMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.45 });
    const trimMat = new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? '#dc2626' : '#059669', roughness: 0.4 });
    const glowWin = new THREE.MeshBasicMaterial({ color: '#fef08a' });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.4, 42), hullMat);
    hull.position.y = 0.8;
    const bow = new THREE.Mesh(new THREE.ConeGeometry(5.2, 7.5, 4), hullMat);
    bow.rotation.x = Math.PI / 2;
    bow.rotation.y = Math.PI / 4;
    bow.position.set(0, 1.0, 24.5);

    const deck1 = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.3, 35), deckMat);
    deck1.position.set(0, 3.0, -1.2);
    const deck2 = new THREE.Mesh(new THREE.BoxGeometry(8.8, 2.1, 30), deckMat);
    deck2.position.set(0, 5.2, -1.8);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(9.7, 0.45, 35.1), trimMat);
    stripe.position.set(0, 4.15, -1.2);

    const bridgeCabin = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.0, 8.5), deckMat);
    bridgeCabin.position.set(0, 7.2, 8.5);
    const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 2.6, 10), trimMat);
    funnel.position.set(0, 7.4, -7.5);

    g.add(hull, bow, deck1, deck2, stripe, bridgeCabin, funnel);
    for (let z = -14; z <= 12; z += 4.5) {
      const win1 = new THREE.Mesh(new THREE.BoxGeometry(9.68, 0.72, 2.4), glowWin);
      win1.position.set(0, 3.1, z);
      const win2 = new THREE.Mesh(new THREE.BoxGeometry(8.88, 0.65, 2.2), glowWin);
      win2.position.set(0, 5.25, z - 0.5);
      g.add(win1, win2);
    }
    return g;
  }

  if (kind === 'cargo_vessel') {
    const hullMat = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.75 });
    const sandMat = new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? '#a18868' : '#b45309', roughness: 0.92 });
    const cabinMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 });

    const hull = new THREE.Mesh(new THREE.BoxGeometry(8.2, 2.0, 32), hullMat);
    hull.position.y = 0.6;
    const cargoHold = new THREE.Mesh(new THREE.BoxGeometry(6.2, 1.5, 19), sandMat);
    cargoHold.position.set(0, 1.85, 2.5);
    const wheelHouse = new THREE.Mesh(new THREE.BoxGeometry(5.4, 2.6, 5.2), cabinMat);
    wheelHouse.position.set(0, 2.8, -11.5);
    g.add(hull, cargoHold, wheelHouse);
    return g;
  }

  // Wooden Bengali Country Boat (Nouka)
  const woodMat = new THREE.MeshStandardMaterial({ color: '#5c3d24', roughness: 0.88 });
  const canopyMat = new THREE.MeshStandardMaterial({ color: s % 2 === 0 ? '#85603f' : '#1e293b', roughness: 0.9 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.55, 6.2), woodMat);
  hull.position.y = 0.2;
  const canopy = new THREE.Mesh(
    new THREE.CylinderGeometry(0.78, 0.78, 2.4, 8, 1, false, 0, Math.PI),
    canopyMat
  );
  canopy.rotation.z = Math.PI / 2;
  canopy.rotation.y = Math.PI / 2;
  canopy.position.set(0, 0.45, -0.3);
  g.add(hull, canopy);
  return g;
}

export function attachVehicleLabel(
  mesh: THREE.Group,
  kind: TrafficKind,
  variantSeed = 0
): { sprite: THREE.Sprite; spec: TrafficVehicleSpec } {
  const spec = getTrafficBounds(kind, variantSeed);
  const sprite = createVehicleLabelSprite(spec.displayName, spec.modelName, spec.badgeColor);
  sprite.position.set(0, spec.labelHeight, 0);
  mesh.add(sprite);
  return { sprite, spec };
}

export function applyTrafficVehicleDamage(
  actor: TrafficActor,
  impactAngleRad: number,
  severity: 'minor' | 'moderate' | 'severe'
): void {
  actor.damaged = true;
  actor.damageHazardLights = severity !== 'minor';
  actor.accidentFreezeTimer = severity === 'severe' ? 36 : 24;
  actor.speedMs = 0;

  const tilt = severity === 'severe' ? 0.08 : severity === 'moderate' ? 0.045 : 0.02;
  actor.mesh.rotation.z += Math.sin(impactAngleRad || 0.7) * tilt;
  actor.mesh.rotation.x += (severity === 'severe' ? 0.05 : 0.025);
  if (actor.brakeMat) {
    actor.brakeMat.emissiveIntensity = 1.6;
  }
}
