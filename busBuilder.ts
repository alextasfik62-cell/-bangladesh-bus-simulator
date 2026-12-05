import * as THREE from 'three';
import { BusModel } from '../types/game';
import {
  createDriverFigure,
  createSeatedPassenger,
  DriverRig,
  SeatAnchor,
  SeatedPassengerRig,
} from './passengerBuilder';
import {
  createBusLiveryTexture,
  createCoachBrandPlaqueTexture,
  createDestinationBoardTexture,
  createLicensePlateTexture,
  TextureBundle,
} from './textures';

export interface BuiltBus {
  root: THREE.Group;
  bodyRig: THREE.Group;
  frontWheels: THREE.Group[];
  rearWheels: THREE.Object3D[];
  steeringWheel: THREE.Group;
  doorGroup: THREE.Group;
  driverDoorGroup: THREE.Group;
  wiperArms: THREE.Group[];
  reflectiveMaterials: THREE.MeshPhysicalMaterial[];
  headlightMeshes: THREE.Mesh[];
  headlightHalos: THREE.Mesh[];
  headlightSpotLeft: THREE.SpotLight;
  headlightSpotRight: THREE.SpotLight;
  drlMat: THREE.MeshStandardMaterial;
  tailLightMat: THREE.MeshStandardMaterial;
  brakeLightMat: THREE.MeshStandardMaterial;
  brakeLightMeshes: THREE.Mesh[];
  brakeHaloMeshes: THREE.Mesh[];
  brakePointLight: THREE.PointLight;
  reverseLightMat: THREE.MeshStandardMaterial;
  reverseLightMeshes: THREE.Mesh[];
  reversePointLight: THREE.PointLight;
  leftIndicators: THREE.Mesh[];
  rightIndicators: THREE.Mesh[];
  cabinLights: THREE.PointLight[];
  updateLightingPower: (opts: {
    engineRunning: boolean;
    startup01: number;
    headlightsOn: boolean;
    braking: boolean;
    reversing: boolean;
    leftBlink: boolean;
    rightBlink: boolean;
    isNightOrTunnel: boolean;
  }) => void;
  passengers: SeatedPassengerRig[];
  driverRig: DriverRig;
  setPassengerOccupancy: (count: number) => void;
  setDriverSeatedVisible: (visible: boolean) => void;
  setDamageVisuals: (damage01: number, impactSide?: -1 | 0 | 1) => void;
  updateCockpitCluster: (
    speedKmh: number,
    rpm: number,
    gear: number,
    engineRunning?: boolean,
    startup01?: number
  ) => void;
  cockpitCameraPos: THREE.Vector3;
  hoodCameraPos: THREE.Vector3;
  dispose: () => void;
}

/**
 * Builds a smoothly curved, tilted front/rear coach surface panel so windshields,
 * forehead cowls, bumpers, and "bando" dividers wrap aerodynamically into A-pillars.
 */
function createCurvedCoachPanel(
  width: number,
  height: number,
  curveDepth: number,
  tiltTopZ: number,
  archBackZ = 0,
  segX = 16,
  segY = 8
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iy = 0; iy <= segY; iy++) {
    const v = iy / segY;
    const y = (v - 0.5) * height;
    const archFactor = archBackZ !== 0 ? 1 - Math.cos(v * Math.PI * 0.5) : 0;

    for (let ix = 0; ix <= segX; ix++) {
      const u = ix / segX;
      const xNorm = u * 2 - 1; // -1 .. +1
      const x = xNorm * (width * 0.5);
      const z = (1 - xNorm * xNorm) * curveDepth + v * tiltTopZ - archFactor * archBackZ;

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const rowStride = segX + 1;
  for (let iy = 0; iy < segY; iy++) {
    for (let ix = 0; ix < segX; ix++) {
      const a = iy * rowStride + ix;
      const b = a + 1;
      const c = a + rowStride;
      const d = c + 1;
      // Front-facing (+Z outward) CCW triangles
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildBusModel(
  bus: BusModel,
  maxAniso: number,
  textures: Pick<
    TextureBundle,
    | 'contactShadow'
    | 'dashboardGauge'
    | 'tireTread'
    | 'tireTreadNormal'
    | 'tireSidewall'
    | 'coachBodyNormal'
  >,
  routeLabel = 'DHAKA ⇄ CHATTOGRAM',
  isSoftwareGl = false
): BuiltBus {
  const root = new THREE.Group();
  const bodyRig = new THREE.Group();
  root.add(bodyRig);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const L = bus.lengthM;
  const W = bus.widthM;
  const H = bus.heightM;
  const wheelRadius = 0.52;
  const archRadius = 0.61;
  const chassisBottom = 0.34;
  const bodyHeight = H - chassisBottom;

  const frontStyle =
    bus.frontStyle ??
    (bus.id === 'shd_jetliner_3plus' || bus.id === 'scania_k410' || bus.id === 'volvo_b11r_sleeper'
      ? 'shd_double_glass'
      : bus.id === 'hino_ak1j' || bus.id === 'tata_lp1512'
        ? 'classic_split'
        : 'single_panoramic');
  const grilleStyle = bus.grilleStyle ?? 'hino_bar';
  const headlightStyle = bus.headlightStyle ?? 'triple_projector';
  const isAero =
    frontStyle !== 'classic_split' ||
    bus.isAC;
  const isSHD = frontStyle === 'shd_double_glass';
  const isClassicSplit = frontStyle === 'classic_split';
  const isDD = Boolean(bus.isDoubleDecker);
  const isLocalRack = bus.id === 'tata_lp1512';
  const hasTagAxle = bus.lengthM > 13;

  const frontZ = L / 2 - 2.15;
  const rearZ = -L / 2 + 2.38;
  const tagZ = rearZ - 1.32;
  const wheelX = W / 2 - 0.19;

  // Grounding contact shadow plane under coach chassis
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.66,
      depthWrite: false,
    })
  );
  const shadowMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(W + 1.5, L + 1.8)), shadowMat);
  shadowMesh.rotation.x = -Math.PI / 2;
  shadowMesh.position.y = 0.018;
  root.add(shadowMesh);

  // High-resolution procedural coach livery, company logo plaque, license plate & PBR automotive materials
  const liveryTex = track(createBusLiveryTexture(bus, maxAniso, routeLabel, !isSoftwareGl));
  const plaqueTex = track(createCoachBrandPlaqueTexture(bus, maxAniso));
  const destTex = track(createDestinationBoardTexture(routeLabel, maxAniso));
  const plateCode =
    bus.plateNumber ??
    (bus.id === 'shd_jetliner_3plus'
      ? 'DHAKA-BA 15-7708'
      : bus.id === 'scania_k410'
        ? 'DHAKA-BA 14-9041'
        : bus.id === 'volvo_b11r_sleeper'
          ? 'SYLHET-BA 11-4420'
          : bus.id === 'volvo_double_decker'
            ? 'DHAKA-BA 11-0812'
            : 'DHAKA-BA 14-6219');
  const plateTex = track(createLicensePlateTexture(plateCode, maxAniso));

  const reflectiveMaterials: THREE.MeshPhysicalMaterial[] = [];

  const bodyPaintMat = track(
    new THREE.MeshPhysicalMaterial({
      map: liveryTex,
      normalMap: textures.coachBodyNormal,
      normalScale: new THREE.Vector2(0.65, 0.65),
      roughness: 0.19,
      metalness: 0.28,
      clearcoat: isSoftwareGl ? 0 : 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.55,
    })
  );
  const solidPrimaryMat = track(
    new THREE.MeshPhysicalMaterial({
      color: bus.primaryColor,
      roughness: 0.2,
      metalness: 0.3,
      clearcoat: isSoftwareGl ? 0 : 1.0,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.48,
    })
  );
  const accentTrimMat = track(
    new THREE.MeshPhysicalMaterial({
      color: bus.accentColor,
      roughness: 0.22,
      metalness: 0.42,
      clearcoat: isSoftwareGl ? 0 : 0.9,
      clearcoatRoughness: 0.1,
      envMapIntensity: 1.35,
    })
  );
  const roofMat = track(
    new THREE.MeshPhysicalMaterial({
      color: bus.secondaryColor,
      roughness: 0.28,
      metalness: 0.16,
      clearcoat: isSoftwareGl ? 0 : 0.75,
      clearcoatRoughness: 0.14,
      envMapIntensity: 1.25,
    })
  );
  const chromeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#eef2f6',
      roughness: 0.09,
      metalness: 0.96,
      clearcoat: isSoftwareGl ? 0 : 0.4,
      envMapIntensity: 1.65,
    })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: bus.isAC ? '#0d2634' : '#163544',
      roughness: 0.05,
      metalness: 0.1,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
      clearcoat: isSoftwareGl ? 0 : 0.9,
      clearcoatRoughness: 0.04,
      reflectivity: 0.72,
      envMapIntensity: 0.85,
    })
  );
  const mirrorGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#dbeafe',
      roughness: 0.03,
      metalness: 0.98,
      clearcoat: isSoftwareGl ? 0 : 0.6,
      envMapIntensity: 1.85,
    })
  );
  reflectiveMaterials.push(
    bodyPaintMat,
    solidPrimaryMat,
    accentTrimMat,
    roofMat,
    chromeMat,
    glassMat,
    mirrorGlassMat
  );

  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: '#111620',
      roughness: 0.46,
      metalness: 0.72,
    })
  );
  const satinTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: '#181e29',
      roughness: 0.62,
      metalness: 0.22,
    })
  );
  const rubberMat = track(
    new THREE.MeshStandardMaterial({
      color: '#111317',
      roughness: 0.9,
      metalness: 0.04,
    })
  );
  const tireTreadMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.tireTread,
      normalMap: textures.tireTreadNormal,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughness: 0.86,
      metalness: 0.05,
    })
  );
  const tireSidewallMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.tireSidewall,
      roughness: 0.84,
      metalness: 0.04,
    })
  );
  const brakeDiscMat = track(
    new THREE.MeshStandardMaterial({
      color: '#64748b',
      roughness: 0.34,
      metalness: 0.88,
    })
  );
  const caliperMat = track(
    new THREE.MeshStandardMaterial({
      color: '#dc2626',
      roughness: 0.35,
      metalness: 0.45,
    })
  );
  const seatMat = track(
    new THREE.MeshStandardMaterial({
      color: bus.isSleeper ? '#4c1d95' : bus.isAC ? '#1e3a8a' : '#0f766e',
      roughness: 0.76,
      metalness: 0.05,
    })
  );
  const seatTrimMat = track(
    new THREE.MeshStandardMaterial({
      color: bus.accentColor,
      roughness: 0.62,
      metalness: 0.12,
    })
  );
  const curtainMat = track(
    new THREE.MeshPhysicalMaterial({
      color: bus.isAC ? '#e2d7c5' : '#cbd5e1',
      roughness: 0.88,
      metalness: 0.02,
      sheen: 0.7,
      sheenRoughness: 0.6,
      side: THREE.DoubleSide,
    })
  );
  const cabinWoodMat = track(
    new THREE.MeshStandardMaterial({
      color: '#4a3222',
      roughness: 0.58,
      metalness: 0.08,
    })
  );

  // =========================================================================
  // 1. SCULPTED LOWER COACH HULL WITH REAL SEMICIRCULAR WHEEL-ARCH CUTOUTS
  // =========================================================================
  const lowerH = isDD ? bodyHeight * 0.27 : bodyHeight * 0.44;
  const winHeight = isDD ? bodyHeight * 0.27 : bodyHeight * 0.42;
  const winBottom = chassisBottom + lowerH;
  const roofY = isDD ? winBottom + winHeight * 2 + 0.34 : winBottom + winHeight;

  const zRearBody = -L / 2 + 0.2;
  const zFrontBody = L / 2 - 0.32;
  const hullShape = new THREE.Shape();
  hullShape.moveTo(zRearBody, chassisBottom);

  const archAxles = hasTagAxle ? [tagZ, rearZ, frontZ] : [rearZ, frontZ];
  for (const az of archAxles) {
    hullShape.lineTo(az - archRadius, chassisBottom);
    hullShape.absarc(az, wheelRadius - 0.02, archRadius, Math.PI, 0, true);
    hullShape.lineTo(az + archRadius, chassisBottom);
  }
  hullShape.lineTo(zFrontBody, chassisBottom);
  hullShape.lineTo(zFrontBody, winBottom);
  hullShape.lineTo(zRearBody, winBottom);
  hullShape.closePath();

  const hullDepth = W - 0.12;
  const lowerHullGeo = track(
    new THREE.ExtrudeGeometry(hullShape, {
      depth: hullDepth,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.04,
      bevelSegments: 3,
      curveSegments: 16,
    })
  );
  lowerHullGeo.rotateY(-Math.PI / 2);
  lowerHullGeo.translate(hullDepth * 0.5, 0, 0);

  // Re-project clean coach-length UVs onto extruded lower hull for crisp 4K livery + panel normal alignment
  {
    const posAttr = lowerHullGeo.attributes.position;
    const uvAttr = lowerHullGeo.attributes.uv;
    for (let i = 0; i < posAttr.count; i++) {
      const py = posAttr.getY(i);
      const pz = posAttr.getZ(i);
      const u = THREE.MathUtils.clamp((pz + L * 0.5) / L, 0.01, 0.99);
      const v = THREE.MathUtils.clamp((py - chassisBottom) / bodyHeight, 0.01, 0.55);
      uvAttr.setXY(i, u, v);
    }
    uvAttr.needsUpdate = true;
  }

  const lowerHullMesh = new THREE.Mesh(lowerHullGeo, bodyPaintMat);
  lowerHullMesh.castShadow = true;
  lowerHullMesh.receiveShadow = true;
  bodyRig.add(lowerHullMesh);

  // Recessed Wheel-Well Liners, Flared Painted Fender Arches & Rubber Mudflaps
  const archLinerGeo = track(
    new THREE.CylinderGeometry(archRadius - 0.02, archRadius - 0.02, 0.54, 18, 1, true, 0, Math.PI)
  );
  archLinerGeo.rotateZ(Math.PI / 2);
  archLinerGeo.rotateX(Math.PI / 2);

  const fenderFlareGeo = track(new THREE.TorusGeometry(archRadius + 0.015, 0.045, 8, 22, Math.PI));
  fenderFlareGeo.rotateY(Math.PI / 2);

  for (const az of archAxles) {
    for (const side of [-1, 1]) {
      const liner = new THREE.Mesh(archLinerGeo, rubberMat);
      liner.position.set(side * (W / 2 - 0.26), wheelRadius - 0.02, az);
      bodyRig.add(liner);

      const innerTub = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.06, archRadius * 1.1, archRadius * 1.9)),
        rubberMat
      );
      innerTub.position.set(side * (W / 2 - 0.54), wheelRadius + 0.2, az);
      bodyRig.add(innerTub);

      const flare = new THREE.Mesh(fenderFlareGeo, satinTrimMat);
      flare.position.set(side * (W / 2 - 0.015), wheelRadius - 0.02, az);
      bodyRig.add(flare);

      // Rubber mudflap behind each wheel well
      const flap = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.3, 0.035)), rubberMat);
      flap.position.set(side * wheelX, 0.24, az - archRadius - 0.03);
      const flapChrome = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.04, 0.04)), chromeMat);
      flapChrome.position.set(side * wheelX, 0.14, az - archRadius - 0.032);
      bodyRig.add(flap, flapChrome);
    }
  }

  // Chrome & Satin Character Beltline + Lower Skirt Rub-Rails
  for (const side of [-1, 1]) {
    const beltTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.035, 0.055, L - 0.72)), chromeMat);
    beltTrim.position.set(side * (W / 2 + 0.005), winBottom - 0.035, -0.08);
    const skirtTrim = new THREE.Mesh(track(new THREE.BoxGeometry(0.035, 0.06, L * 0.42)), satinTrimMat);
    skirtTrim.position.set(side * (W / 2 + 0.005), chassisBottom + 0.05, (frontZ + rearZ) * 0.5);
    bodyRig.add(beltTrim, skirtTrim);
  }

  // =========================================================================
  // 2. AERODYNAMIC CURVED FRONT NOSE, BUMPER, WINDSHIELD(S) & FOREHEAD CROWN
  // =========================================================================
  const frontCurveDepth = isAero ? 0.16 : 0.11;
  const frontFaceZ = L / 2 - 0.28;

  // Curved lower front mask (from bumper top to windshield base)
  const frontMaskH = lowerH - 0.34;
  const frontMaskGeo = track(
    createCurvedCoachPanel(W - 0.06, frontMaskH, frontCurveDepth, isAero ? -0.14 : -0.06, 0, 18, 6)
  );
  const frontMask = new THREE.Mesh(frontMaskGeo, solidPrimaryMat);
  frontMask.position.set(0, chassisBottom + 0.34 + frontMaskH * 0.5, frontFaceZ + 0.04);
  frontMask.castShadow = true;
  bodyRig.add(frontMask);

  // Curved Sculpted Front Bumper + Aerodynamic Lower Splitter Lip (grouped for collision denting)
  const frontBumperGroup = new THREE.Group();
  const bumperBaseY = chassisBottom + 0.14;
  const bumperBaseZ = frontFaceZ + 0.14;
  frontBumperGroup.position.set(0, bumperBaseY, bumperBaseZ);

  const bumperGeo = track(createCurvedCoachPanel(W + 0.04, 0.36, frontCurveDepth + 0.04, -0.03, 0, 18, 4));
  const frontBumper = new THREE.Mesh(bumperGeo, satinTrimMat);
  frontBumperGroup.add(frontBumper);

  const frontLipGeo = track(createCurvedCoachPanel(W - 0.06, 0.07, frontCurveDepth + 0.06, 0, 0, 16, 2));
  const frontLip = new THREE.Mesh(frontLipGeo, accentTrimMat);
  frontLip.position.set(0, -0.16, 0.03);
  frontBumperGroup.add(frontLip);
  bodyRig.add(frontBumperGroup);

  // Chassis-Specific Lower Radiator Intake & Manufacturer Front Grille Architecture
  const lowerIntake = new THREE.Mesh(
    track(createCurvedCoachPanel(W * 0.44, 0.18, 0.07, 0, 0, 10, 2)),
    darkMetalMat
  );
  lowerIntake.position.set(0, chassisBottom + 0.14, frontFaceZ + 0.25);
  bodyRig.add(lowerIntake);

  const grilleW =
    grilleStyle === 'scania_trap' ? W * 0.58 : grilleStyle === 'hyundai_wing' ? W * 0.62 : W * 0.52;
  const grilleH = grilleStyle === 'scania_trap' ? 0.34 : grilleStyle === 'shd_mesh' ? 0.3 : 0.24;
  const upperGrille = new THREE.Mesh(
    track(createCurvedCoachPanel(grilleW, grilleH, 0.1, -0.02, 0, 12, 3)),
    darkMetalMat
  );
  upperGrille.position.set(0, chassisBottom + 0.57, frontFaceZ + 0.15);
  bodyRig.add(upperGrille);

  if (grilleStyle === 'volvo_diag') {
    // Signature Volvo diagonal chrome slash + outer silver surround
    const topRim = new THREE.Mesh(track(new THREE.BoxGeometry(grilleW, 0.032, 0.04)), chromeMat);
    topRim.position.set(0, chassisBottom + 0.69, frontFaceZ + 0.24);
    const botRim = new THREE.Mesh(track(new THREE.BoxGeometry(grilleW, 0.032, 0.04)), chromeMat);
    botRim.position.set(0, chassisBottom + 0.45, frontFaceZ + 0.24);
    const diagBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.58, 0.036, 0.045)), chromeMat);
    diagBar.position.set(0, chassisBottom + 0.57, frontFaceZ + 0.25);
    diagBar.rotation.z = 0.46;
    bodyRig.add(topRim, botRim, diagBar);
  } else if (grilleStyle === 'scania_trap') {
    // Scania heavy horizontal louver slats + chrome V-trim edge
    for (const [idx, barY] of [0.46, 0.54, 0.62, 0.7].entries()) {
      const barW = W * (0.44 + idx * 0.045);
      const grilleBar = new THREE.Mesh(
        track(createCurvedCoachPanel(barW, 0.032, 0.1, 0, 0, 12, 1)),
        chromeMat
      );
      grilleBar.position.set(0, chassisBottom + barY, frontFaceZ + 0.17);
      bodyRig.add(grilleBar);
    }
  } else if (grilleStyle === 'hyundai_wing' || grilleStyle === 'euro_v') {
    // Swept dual chrome wing blades
    for (const side of [-1, 1]) {
      const wingTop = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.034, 0.045)), chromeMat);
      wingTop.position.set(side * 0.36, chassisBottom + 0.61, frontFaceZ + 0.24);
      wingTop.rotation.z = side * 0.14;
      const wingBot = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.026, 0.045)), chromeMat);
      wingBot.position.set(side * 0.32, chassisBottom + 0.51, frontFaceZ + 0.24);
      wingBot.rotation.z = side * 0.18;
      bodyRig.add(wingTop, wingBot);
    }
  } else {
    // Hino / Classic horizontal chrome ribs
    for (const barY of [0.49, 0.56, 0.63]) {
      const grilleBar = new THREE.Mesh(
        track(createCurvedCoachPanel(W * 0.5, 0.028, 0.1, 0, 0, 12, 1)),
        chromeMat
      );
      grilleBar.position.set(0, chassisBottom + barY, frontFaceZ + 0.165);
      bodyRig.add(grilleBar);
    }
  }

  // Sculpted Chrome Manufacturer Badge + Front Nose Company Name Plaque
  const badgeGroup = new THREE.Group();
  badgeGroup.position.set(0, chassisBottom + 0.78, frontFaceZ + frontCurveDepth + 0.1);
  const badgeRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.085, 0.014, 8, 20)), chromeMat);
  const badgeCore = new THREE.Mesh(track(new THREE.CylinderGeometry(0.065, 0.065, 0.02, 16)), darkMetalMat);
  badgeCore.rotation.x = Math.PI / 2;
  const badgeBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.024, 0.022)), chromeMat);
  badgeGroup.add(badgeRing, badgeCore, badgeBar);
  bodyRig.add(badgeGroup);

  const plaqueMat = track(
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      roughness: 0.28,
      metalness: 0.2,
    })
  );
  const frontNosePlaque = new THREE.Mesh(track(new THREE.PlaneGeometry(1.18, 0.24)), plaqueMat);
  frontNosePlaque.position.set(0, chassisBottom + 0.94, frontFaceZ + frontCurveDepth + 0.08);
  bodyRig.add(frontNosePlaque);

  // Front & Rear Embossed License Plates
  const plateMat = track(new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.4, metalness: 0.25 }));
  const plateFrameGeo = track(new THREE.BoxGeometry(0.54, 0.15, 0.03));
  const plateFaceGeo = track(new THREE.PlaneGeometry(0.5, 0.125));

  const frontPlateFrame = new THREE.Mesh(plateFrameGeo, chromeMat);
  frontPlateFrame.position.set(0, chassisBottom + 0.25, frontFaceZ + frontCurveDepth + 0.155);
  const frontPlate = new THREE.Mesh(plateFaceGeo, plateMat);
  frontPlate.position.set(0, chassisBottom + 0.25, frontFaceZ + frontCurveDepth + 0.172);
  bodyRig.add(frontPlateFrame, frontPlate);

  const rearPlateFrame = new THREE.Mesh(plateFrameGeo, chromeMat);
  rearPlateFrame.position.set(0, chassisBottom + 0.24, -L / 2 - 0.06);
  const rearPlate = new THREE.Mesh(plateFaceGeo, plateMat);
  rearPlate.rotation.y = Math.PI;
  rearPlate.position.set(0, chassisBottom + 0.24, -L / 2 - 0.078);
  bodyRig.add(rearPlateFrame, rearPlate);

  // Curved Panoramic Front Windshield(s) + Ceramic Frit Borders + A-Pillar Cowls
  const wsTiltZ = isAero ? -0.22 : -0.1;
  const wsBaseZ = frontFaceZ + (isAero ? -0.02 : 0.02);

  if (isDD) {
    // Lower deck curved windshield
    const lowerWsGeo = track(
      createCurvedCoachPanel(W - 0.16, winHeight + 0.06, frontCurveDepth, -0.06, 0, 18, 6)
    );
    const lowerWs = new THREE.Mesh(lowerWsGeo, glassMat);
    lowerWs.position.set(0, winBottom + winHeight * 0.5, wsBaseZ + 0.04);
    lowerWs.renderOrder = 6;
    bodyRig.add(lowerWs);

    // Mid-deck curved fascia band
    const midFascia = new THREE.Mesh(
      track(createCurvedCoachPanel(W - 0.04, 0.36, frontCurveDepth, 0, 0, 16, 3)),
      solidPrimaryMat
    );
    midFascia.position.set(0, winBottom + winHeight + 0.17, wsBaseZ + 0.05);
    bodyRig.add(midFascia);

    // Upper deck curved windshield
    const upperWsGeo = track(
      createCurvedCoachPanel(W - 0.16, winHeight + 0.06, frontCurveDepth, -0.1, 0, 18, 6)
    );
    const upperWs = new THREE.Mesh(upperWsGeo, glassMat);
    upperWs.position.set(0, winBottom + winHeight * 1.5 + 0.34, wsBaseZ + 0.03);
    upperWs.renderOrder = 6;
    bodyRig.add(upperWs);
  } else if (isSHD) {
    // Authentic Indonesian SHD Double-Glass Panoramic Front ("Kaca Tumpuk + Bando")
    const mainWsH = winHeight * 0.72;
    const mainWsGeo = track(
      createCurvedCoachPanel(W - 0.14, mainWsH, frontCurveDepth, wsTiltZ * 0.72, 0, 18, 8)
    );
    const mainWs = new THREE.Mesh(mainWsGeo, glassMat);
    mainWs.position.set(0, winBottom + mainWsH * 0.5, wsBaseZ);
    mainWs.renderOrder = 6;

    const bandoY = winBottom + mainWsH + 0.06;
    const bandoZ = wsBaseZ + wsTiltZ * 0.72;
    const bandoGeo = track(
      createCurvedCoachPanel(W - 0.04, 0.14, frontCurveDepth * 0.95, -0.02, 0, 18, 3)
    );
    const bandoMesh = new THREE.Mesh(bandoGeo, solidPrimaryMat);
    bandoMesh.position.set(0, bandoY, bandoZ + 0.02);

    const bandoChrome = new THREE.Mesh(
      track(createCurvedCoachPanel(W - 0.12, 0.035, frontCurveDepth * 0.96, 0, 0, 18, 1)),
      chromeMat
    );
    bandoChrome.position.set(0, bandoY, bandoZ + 0.032);

    const topWsH = winHeight * 0.28;
    const topWsGeo = track(
      createCurvedCoachPanel(W - 0.16, topWsH, frontCurveDepth * 0.92, wsTiltZ * 0.38, 0, 18, 4)
    );
    const topWs = new THREE.Mesh(topWsGeo, glassMat);
    topWs.position.set(0, bandoY + 0.06 + topWsH * 0.5, bandoZ);
    topWs.renderOrder = 6;

    bodyRig.add(mainWs, bandoMesh, bandoChrome, topWs);
  } else {
    // Sleek Single-Piece or Classic Split-Pane Curved Windshield
    const frontWsGeo = track(
      createCurvedCoachPanel(W - 0.14, winHeight + 0.08, frontCurveDepth, wsTiltZ, 0, 18, 8)
    );
    const frontWs = new THREE.Mesh(frontWsGeo, glassMat);
    frontWs.position.set(0, winBottom + winHeight * 0.5, wsBaseZ);
    frontWs.renderOrder = 6;
    bodyRig.add(frontWs);

    if (isClassicSplit) {
      // Traditional Bangladeshi Hino split-windshield center rubber mullion & chrome brow trim
      const centerMullion = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.065, winHeight + 0.1, 0.06)),
        darkMetalMat
      );
      centerMullion.position.set(0, winBottom + winHeight * 0.5, wsBaseZ + frontCurveDepth + wsTiltZ * 0.45);
      centerMullion.rotation.x = -0.06;
      bodyRig.add(centerMullion);
    } else {
      const browChrome = new THREE.Mesh(
        track(createCurvedCoachPanel(W - 0.16, 0.036, frontCurveDepth * 0.9, 0, 0, 16, 1)),
        chromeMat
      );
      browChrome.position.set(0, winBottom + winHeight + 0.02, wsBaseZ + wsTiltZ);
      bodyRig.add(browChrome);
    }
  }

  // Sculpted Curved Front Forehead Crown + Front Header Company Plaque
  const foreheadCrownGeo = track(
    createCurvedCoachPanel(W - 0.06, 0.36, frontCurveDepth * 0.85, -0.14, 0.18, 18, 6)
  );
  const foreheadCrown = new THREE.Mesh(foreheadCrownGeo, solidPrimaryMat);
  foreheadCrown.position.set(0, roofY + 0.08, wsBaseZ + (isDD ? -0.06 : wsTiltZ - 0.02));
  bodyRig.add(foreheadCrown);

  const frontCrownPlaque = new THREE.Mesh(track(new THREE.PlaneGeometry(1.62, 0.24)), plaqueMat);
  frontCrownPlaque.position.set(
    0,
    roofY + 0.1,
    wsBaseZ + (isDD ? 0.05 : wsTiltZ + frontCurveDepth * 0.78)
  );
  frontCrownPlaque.rotation.x = -0.14;
  bodyRig.add(frontCrownPlaque);

  // Curved A-Pillar Rubber/Dark Structural Frames wrapping front corners cleanly
  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.06, 0.065, isDD ? winHeight * 2 + 0.42 : winHeight + 0.1, 10)),
      darkMetalMat
    );
    aPillar.position.set(
      side * (W / 2 - 0.06),
      winBottom + (isDD ? winHeight + 0.18 : winHeight * 0.5),
      wsBaseZ + (isDD ? 0.01 : wsTiltZ * 0.48)
    );
    if (!isDD && isAero) aPillar.rotation.x = -0.12;
    bodyRig.add(aPillar);
  }

  // Procedural Windshield Crack Overlay (hidden when undamaged, progressively reveals on collision)
  const crackCanvas = document.createElement('canvas');
  crackCanvas.width = 512;
  crackCanvas.height = 256;
  const crackCtx = crackCanvas.getContext('2d')!;
  crackCtx.clearRect(0, 0, 512, 256);
  const impactCenters = [
    { cx: 145, cy: 145, r: 105 },
    { cx: 365, cy: 112, r: 95 },
  ];
  for (const ic of impactCenters) {
    crackCtx.strokeStyle = 'rgba(241, 245, 249, 0.92)';
    crackCtx.lineWidth = 2.2;
    for (let ring = 14; ring <= ic.r; ring += 22) {
      crackCtx.beginPath();
      crackCtx.ellipse(ic.cx, ic.cy, ring * 1.15, ring * 0.85, 0.18, 0, Math.PI * 2);
      crackCtx.stroke();
    }
    crackCtx.lineWidth = 1.6;
    for (let ray = 0; ray < 16; ray++) {
      const a = (ray / 16) * Math.PI * 2 + (ray % 2) * 0.12;
      crackCtx.beginPath();
      crackCtx.moveTo(ic.cx, ic.cy);
      const midX = ic.cx + Math.cos(a + 0.08) * ic.r * 0.55;
      const midY = ic.cy + Math.sin(a - 0.08) * ic.r * 0.55;
      crackCtx.lineTo(midX, midY);
      crackCtx.lineTo(ic.cx + Math.cos(a) * ic.r * 1.25, ic.cy + Math.sin(a) * ic.r);
      crackCtx.stroke();
    }
  }
  const crackTex = track(new THREE.CanvasTexture(crackCanvas));
  crackTex.colorSpace = THREE.SRGBColorSpace;
  const crackMat = track(
    new THREE.MeshBasicMaterial({
      map: crackTex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      side: THREE.DoubleSide,
    })
  );
  const crackOverlay = new THREE.Mesh(
    track(createCurvedCoachPanel(W - 0.24, winHeight * 0.78, frontCurveDepth, wsTiltZ * 0.85, 0, 14, 6)),
    crackMat
  );
  crackOverlay.position.set(0, winBottom + winHeight * 0.44, wsBaseZ + 0.025);
  crackOverlay.renderOrder = 8;
  crackOverlay.visible = false;
  bodyRig.add(crackOverlay);

  // Dual Articulated Coach Windshield Wipers (Animated during Monsoon Rain!)
  const wiperArms: THREE.Group[] = [];
  for (const [wx, dir] of [[-0.56, 1], [0.56, -1]] as const) {
    const wiperPivot = new THREE.Group();
    wiperPivot.position.set(wx, winBottom + 0.05, wsBaseZ + frontCurveDepth * 0.72 + 0.04);
    const boss = new THREE.Mesh(track(new THREE.CylinderGeometry(0.026, 0.03, 0.04, 10)), darkMetalMat);
    boss.rotation.x = Math.PI / 2;
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.62, 0.022, 0.022)), darkMetalMat);
    arm.position.set(dir * 0.28, 0.08, 0.015);
    arm.rotation.z = dir * 0.26;
    const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.018, 0.026)), rubberMat);
    blade.position.set(dir * 0.38, 0.16, 0.02);
    blade.rotation.z = dir * 0.14;
    wiperPivot.add(boss, arm, blade);
    bodyRig.add(wiperPivot);
    wiperArms.push(wiperPivot);
  }

  // =========================================================================
  // 3. SIDE PANORAMIC WINDOWS, MULLIONS, PLEATED CURTAINS & ROOF ARCHITECTURE
  // =========================================================================
  const pillarCount = 8;
  const pillarGeo = track(new THREE.BoxGeometry(0.09, isDD ? winHeight * 2 + 0.34 : winHeight, 0.12));
  for (let i = 0; i <= pillarCount; i++) {
    const pz = -L / 2 + 0.22 + (i / pillarCount) * (L - 0.62);
    for (const side of [-1, 1]) {
      // Leave clean doorway span on kerbside front
      if (side === -1 && i === pillarCount - 1) continue;
      const p = new THREE.Mesh(pillarGeo, darkMetalMat);
      p.position.set(side * (W / 2 - 0.05), winBottom + (isDD ? winHeight + 0.17 : winHeight * 0.5), pz);
      bodyRig.add(p);

      // Pleated luxury fabric curtains tucked neatly at every window pillar
      if (i > 0 && i < pillarCount && !(side === -1 && i >= pillarCount - 2)) {
        const curtain = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.035, winHeight * 0.88, 0.22)),
          curtainMat
        );
        curtain.position.set(side * (W / 2 - 0.09), winBottom + winHeight * 0.52, pz - 0.16);
        bodyRig.add(curtain);

        if (isDD) {
          const uCurtain = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.035, winHeight * 0.84, 0.22)),
            curtainMat
          );
          uCurtain.position.set(side * (W / 2 - 0.09), winBottom + winHeight * 1.5 + 0.34, pz - 0.16);
          bodyRig.add(uCurtain);
        }
      }
    }
  }

  // Side Panoramic Tinted Glass
  const sideGlassLen = L - 1.48;
  const sideGlassGeo = track(new THREE.PlaneGeometry(sideGlassLen, winHeight - 0.03));
  for (const side of [-1, 1]) {
    const sg = new THREE.Mesh(sideGlassGeo, glassMat);
    sg.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
    sg.position.set(side * (W / 2 - 0.015), winBottom + winHeight * 0.5, -0.34);
    sg.renderOrder = 6;
    bodyRig.add(sg);

    // Upper side roof cant-rail painted trim band (carries company branding above windows)
    const cantRail = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.08, 0.22, L - 0.36)),
      solidPrimaryMat
    );
    cantRail.position.set(side * (W / 2 - 0.045), roofY + 0.08, -0.1);
    bodyRig.add(cantRail);

    if (isDD) {
      const sgUpper = new THREE.Mesh(sideGlassGeo, glassMat);
      sgUpper.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
      sgUpper.position.set(side * (W / 2 - 0.015), winBottom + winHeight * 1.5 + 0.34, -0.34);
      sgUpper.renderOrder = 6;
      bodyRig.add(sgUpper);
    }
  }

  if (isDD) {
    const midBand = new THREE.Mesh(track(new THREE.BoxGeometry(W + 0.01, 0.34, L - 0.22)), solidPrimaryMat);
    midBand.position.set(0, winBottom + winHeight + 0.17, -0.1);
    bodyRig.add(midBand);
  }

  // Rear Sculpted Engine Fascia, Vent Louvers, Rear Diffuser & Twin Dual Chrome Exhausts
  const rearFullH = isDD ? winHeight * 2 + 0.34 : winHeight;
  const rearUpperPanel = new THREE.Mesh(
    track(createCurvedCoachPanel(W - 0.06, rearFullH, 0.08, -0.05, 0, 12, 4)),
    solidPrimaryMat
  );
  rearUpperPanel.rotation.y = Math.PI;
  rearUpperPanel.position.set(0, winBottom + rearFullH * 0.5, -L / 2 + 0.16);
  bodyRig.add(rearUpperPanel);

  // Rear window glass + Rear Upper Company Brand Plaque
  const rearGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(W * 0.68, winHeight * 0.45)),
    glassMat
  );
  rearGlass.rotation.y = Math.PI;
  rearGlass.position.set(0, winBottom + winHeight * 0.62, -L / 2 + 0.07);
  rearGlass.renderOrder = 6;
  bodyRig.add(rearGlass);

  const rearBrandPlaque = new THREE.Mesh(track(new THREE.PlaneGeometry(1.48, 0.26)), plaqueMat);
  rearBrandPlaque.rotation.y = Math.PI;
  rearBrandPlaque.position.set(0, winBottom + 0.16, -L / 2 + 0.045);
  bodyRig.add(rearBrandPlaque);

  // Rear Engine Cooling Louvers
  for (let lv = 0; lv < 5; lv++) {
    const vent = new THREE.Mesh(track(new THREE.BoxGeometry(W * 0.54, 0.036, 0.04)), darkMetalMat);
    vent.position.set(0, chassisBottom + 0.42 + lv * 0.11, -L / 2 + 0.05);
    bodyRig.add(vent);
  }

  const rearBumper = new THREE.Mesh(
    track(createCurvedCoachPanel(W + 0.02, 0.34, 0.08, 0, 0, 14, 3)),
    satinTrimMat
  );
  rearBumper.rotation.y = Math.PI;
  rearBumper.position.set(0, chassisBottom + 0.15, -L / 2 + 0.05);
  bodyRig.add(rearBumper);

  // Quad/Dual Polished Chrome Exhaust Tips
  for (const ex of [W / 2 - 0.42, W / 2 - 0.58]) {
    const pipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.05, 0.05, 0.36, 12)), chromeMat);
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(ex, chassisBottom + 0.04, -L / 2 - 0.02);
    const pipeHole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.038, 0.038, 0.37, 10)), darkMetalMat);
    pipeHole.rotation.x = Math.PI / 2;
    pipeHole.position.copy(pipe.position);
    bodyRig.add(pipe, pipeHole);
  }

  // Sculpted Rounded Roof Shell + Side Roof Fin Fairings + Rear Spoiler + Marker Lights
  const roofShell = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.12, 0.18, L - 0.35)), roofMat);
  roofShell.position.set(0, roofY + 0.1, -0.1);
  roofShell.castShadow = true;
  bodyRig.add(roofShell);

  const visor = new THREE.Mesh(
    track(createCurvedCoachPanel(W - 0.1, 0.12, frontCurveDepth * 0.8, 0.14, 0, 16, 2)),
    solidPrimaryMat
  );
  visor.position.set(0, roofY + 0.12, frontFaceZ + 0.02);
  bodyRig.add(visor);

  const clearanceAmberMat = track(new THREE.MeshBasicMaterial({ color: '#fbbf24' }));
  const clearanceRedMat = track(new THREE.MeshBasicMaterial({ color: '#ef4444' }));
  for (const cx of [-W / 2 + 0.28, 0, W / 2 - 0.28]) {
    const fm = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.04, 0.05)), clearanceAmberMat);
    fm.position.set(cx, roofY + 0.21, frontFaceZ + 0.06);
    const rm = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.04, 0.05)), clearanceRedMat);
    rm.position.set(cx, roofY + 0.2, -L / 2 + 0.04);
    bodyRig.add(fm, rm);
  }
  // High-mount Center 3rd LED Brake Light Strip (shares dedicated brakeLightMat created below)
  const brakeLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#7f1d1d',
      emissive: '#ff1e1e',
      emissiveIntensity: 0.2,
      roughness: 0.12,
      metalness: 0.1,
    })
  );
  const highBrake = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.052, 0.055)), brakeLightMat);
  highBrake.position.set(0, roofY + 0.12, -L / 2 + 0.025);
  bodyRig.add(highBrake);

  if (isAero && !isDD) {
    const spoiler = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.22, 0.1, 0.42)), accentTrimMat);
    spoiler.position.set(0, roofY + 0.26, -L / 2 + 0.24);
    spoiler.rotation.x = -0.16;
    bodyRig.add(spoiler);
  }

  if (bus.isAC) {
    // Aerodynamic Multi-Fan Roof AC Condenser Pod
    const acPod = new THREE.Mesh(track(new THREE.BoxGeometry(1.72, 0.28, 4.5)), roofMat);
    acPod.position.set(0, roofY + 0.31, -0.45);
    acPod.castShadow = true;
    const acAccent = new THREE.Mesh(track(new THREE.BoxGeometry(1.76, 0.05, 4.2)), accentTrimMat);
    acAccent.position.set(0, roofY + 0.28, -0.45);
    bodyRig.add(acPod, acAccent);

    for (const fz of [-1.7, -0.45, 0.8]) {
      const fanGrid = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.48, 0.06, 16)), darkMetalMat);
      fanGrid.position.set(0, roofY + 0.45, fz);
      bodyRig.add(fanGrid);
    }
  } else if (isLocalRack) {
    // Tubular Roof Luggage Carrier + Strapped Tarpaulin Cargo
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(track(new THREE.CylinderGeometry(0.025, 0.025, L * 0.58, 8)), chromeMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.set(side * (W * 0.38), roofY + 0.34, -0.6);
      bodyRig.add(rail);
    }
    const cargo1 = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.3, 0.38, 1.85)),
      track(new THREE.MeshStandardMaterial({ color: '#0369a1', roughness: 0.86 }))
    );
    cargo1.position.set(-0.18, roofY + 0.38, -0.2);
    const cargo2 = new THREE.Mesh(
      track(new THREE.BoxGeometry(1.08, 0.32, 1.35)),
      track(new THREE.MeshStandardMaterial({ color: '#b45309', roughness: 0.88 }))
    );
    cargo2.position.set(0.22, roofY + 0.35, -1.9);
    bodyRig.add(cargo1, cargo2);
  } else {
    for (const hz of [1.7, -2.2]) {
      const hatch = new THREE.Mesh(track(new THREE.BoxGeometry(0.84, 0.08, 0.84)), satinTrimMat);
      hatch.position.set(0, roofY + 0.22, hz);
      bodyRig.add(hatch);
    }
  }

  // LED Windshield Route Destination Display Board
  const destMat = track(
    new THREE.MeshStandardMaterial({
      map: destTex,
      emissiveMap: destTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.9,
      roughness: 0.3,
    })
  );
  const destSign = new THREE.Mesh(track(new THREE.PlaneGeometry(1.66, 0.24)), destMat);
  destSign.position.set(0, winBottom + winHeight - 0.16, wsBaseZ + (isSHD ? -0.14 : -0.02));
  bodyRig.add(destSign);

  // =========================================================================
  // 4. PHOTOREALISTIC MULTI-ELEMENT LED HEADLIGHTS, DRLS, BRAKE & REVERSE RIG
  // =========================================================================
  // Procedural radial glow texture for crisp LED headlight & brake halos (no external assets)
  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const glowCtx = glowCanvas.getContext('2d')!;
  const glowGrad = glowCtx.createRadialGradient(64, 64, 4, 64, 64, 62);
  glowGrad.addColorStop(0, 'rgba(255,255,255,0.95)');
  glowGrad.addColorStop(0.32, 'rgba(255,255,255,0.45)');
  glowGrad.addColorStop(0.7, 'rgba(255,255,255,0.12)');
  glowGrad.addColorStop(1, 'rgba(255,255,255,0)');
  glowCtx.fillStyle = glowGrad;
  glowCtx.fillRect(0, 0, 128, 128);
  const glowTex = track(new THREE.CanvasTexture(glowCanvas));
  glowTex.colorSpace = THREE.SRGBColorSpace;

  const headMat = track(
    new THREE.MeshStandardMaterial({
      color: '#e2e8f0',
      emissive: '#fef9c3',
      emissiveIntensity: 1.65,
      roughness: 0.06,
      metalness: 0.2,
    })
  );
  const headHaloMat = track(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: '#fef3c7',
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const drlMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: '#e0f2fe',
      emissiveIntensity: 1.45,
      roughness: 0.1,
      metalness: 0.1,
    })
  );
  const tailLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#6b1212',
      emissive: '#dc2626',
      emissiveIntensity: 0.38,
      roughness: 0.14,
    })
  );
  const brakeHaloMat = track(
    new THREE.MeshBasicMaterial({
      map: glowTex,
      color: '#ff2424',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const reverseLightMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: '#f8fafc',
      emissiveIntensity: 0,
      roughness: 0.1,
      metalness: 0.2,
    })
  );
  const indLeftMat = track(
    new THREE.MeshStandardMaterial({
      color: '#92400e',
      emissive: '#f59e0b',
      emissiveIntensity: 0,
      roughness: 0.18,
    })
  );
  const indRightMat = indLeftMat.clone();
  disposables.push(indRightMat);

  const headlightMeshes: THREE.Mesh[] = [];
  const headlightHalos: THREE.Mesh[] = [];
  const brakeLightMeshes: THREE.Mesh[] = [highBrake];
  const brakeHaloMeshes: THREE.Mesh[] = [];
  const reverseLightMeshes: THREE.Mesh[] = [];
  const leftIndicators: THREE.Mesh[] = [];
  const rightIndicators: THREE.Mesh[] = [];

  const highBrakeHalo = new THREE.Mesh(track(new THREE.PlaneGeometry(1.15, 0.36)), brakeHaloMat);
  highBrakeHalo.position.set(0, roofY + 0.12, -L / 2 - 0.01);
  highBrakeHalo.rotation.y = Math.PI;
  bodyRig.add(highBrakeHalo);
  brakeHaloMeshes.push(highBrakeHalo);

  for (const side of [-1, 1]) {
    const clusterX = side * (W / 2 - 0.36);
    const clusterZ = frontFaceZ + frontCurveDepth * 0.56 + 0.04;

    // Dark recessed projector housing bezel tailored per coach headlightStyle
    const housingW = headlightStyle === 'stacked_vertical' ? 0.34 : 0.48;
    const housingH = headlightStyle === 'stacked_vertical' ? 0.34 : 0.22;
    const housing = new THREE.Mesh(track(new THREE.BoxGeometry(housingW, housingH, 0.07)), darkMetalMat);
    housing.position.set(clusterX, chassisBottom + (headlightStyle === 'stacked_vertical' ? 0.52 : 0.47), clusterZ);
    housing.rotation.y = side * -0.22;
    bodyRig.add(housing);

    if (headlightStyle === 'twin_round_hino') {
      // Classic Hino twin large round headlamps inside chrome bezels
      for (const pxOff of [-0.11, 0.11]) {
        const shroud = new THREE.Mesh(track(new THREE.TorusGeometry(0.068, 0.014, 8, 18)), chromeMat);
        shroud.position.set(clusterX + pxOff, chassisBottom + 0.48, clusterZ + 0.036);
        shroud.rotation.y = side * -0.22;
        const lens = new THREE.Mesh(track(new THREE.SphereGeometry(0.058, 12, 10)), headMat);
        lens.scale.set(1, 1, 0.5);
        lens.position.set(clusterX + pxOff, chassisBottom + 0.48, clusterZ + 0.036);
        bodyRig.add(shroud, lens);
        headlightMeshes.push(lens);
      }
    } else if (headlightStyle === 'swept_led_blade') {
      // Swept angular multi-LED matrix bar + inner dual projectors
      const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.075, 0.05)), headMat);
      blade.position.set(clusterX, chassisBottom + 0.49, clusterZ + 0.035);
      blade.rotation.y = side * -0.22;
      blade.rotation.z = side * 0.14;
      bodyRig.add(blade);
      headlightMeshes.push(blade);
    } else if (headlightStyle === 'stacked_vertical') {
      // Stacked vertical dual-tier LED projector pods
      for (const pyOff of [-0.075, 0.075]) {
        const shroud = new THREE.Mesh(track(new THREE.TorusGeometry(0.058, 0.012, 8, 16)), chromeMat);
        shroud.position.set(clusterX, chassisBottom + 0.52 + pyOff, clusterZ + 0.036);
        shroud.rotation.y = side * -0.22;
        const lens = new THREE.Mesh(track(new THREE.SphereGeometry(0.048, 12, 10)), headMat);
        lens.scale.set(1, 1, 0.55);
        lens.position.set(clusterX, chassisBottom + 0.52 + pyOff, clusterZ + 0.036);
        bodyRig.add(shroud, lens);
        headlightMeshes.push(lens);
      }
    } else {
      // 3 Individual Circular LED Projector Lenses + Chrome Shrouds per side
      for (const pxOff of [-0.14, 0, 0.14]) {
        const shroud = new THREE.Mesh(track(new THREE.TorusGeometry(0.044, 0.01, 8, 16)), chromeMat);
        shroud.position.set(clusterX + pxOff, chassisBottom + 0.48, clusterZ + 0.036);
        shroud.rotation.y = side * -0.22;

        const lens = new THREE.Mesh(track(new THREE.SphereGeometry(0.038, 12, 10)), headMat);
        lens.scale.set(1, 1, 0.55);
        lens.position.set(clusterX + pxOff, chassisBottom + 0.48, clusterZ + 0.036);
        bodyRig.add(shroud, lens);
        headlightMeshes.push(lens);
      }
    }

    const hlHalo = new THREE.Mesh(track(new THREE.PlaneGeometry(0.85, 0.52)), headHaloMat);
    hlHalo.position.set(clusterX, chassisBottom + 0.48, clusterZ + 0.09);
    hlHalo.rotation.y = side * -0.22;
    bodyRig.add(hlHalo);
    headlightHalos.push(hlHalo);

    // Sleek Sweeping LED Daytime-Running Light Bar + Outer Vertical Fin
    const drlHoriz = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.028, 0.03)), drlMat);
    drlHoriz.position.set(clusterX, chassisBottom + 0.37, clusterZ + 0.038);
    drlHoriz.rotation.y = side * -0.22;
    const drlVert = new THREE.Mesh(track(new THREE.BoxGeometry(0.03, 0.18, 0.03)), drlMat);
    drlVert.position.set(clusterX + side * 0.22, chassisBottom + 0.45, clusterZ + 0.01);
    drlVert.rotation.y = side * -0.22;
    bodyRig.add(drlHoriz, drlVert);

    // Lower Bumper Fog Lamp with Chrome Surround
    const fogRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.058, 0.012, 8, 16)), chromeMat);
    fogRing.position.set(side * (W / 2 - 0.34), chassisBottom + 0.14, frontFaceZ + frontCurveDepth * 0.52 + 0.16);
    fogRing.rotation.y = side * -0.22;
    const fogLens = new THREE.Mesh(track(new THREE.CylinderGeometry(0.048, 0.048, 0.04, 12)), headMat);
    fogLens.rotation.x = Math.PI / 2;
    fogLens.position.copy(fogRing.position);
    bodyRig.add(fogRing, fogLens);
    headlightMeshes.push(fogLens);

    // Layered Smoked LED Taillight Assembly:
    // - Outer perimeter tail-light guide bars (tailLightMat)
    // - Dedicated bright red LED brake bar + array (brakeLightMat)
    // - Crisp white LED reverse lamp (reverseLightMat)
    const tlZ = -L / 2 + 0.025;
    const tlHousing = new THREE.Mesh(track(new THREE.BoxGeometry(0.52, 0.31, 0.06)), darkMetalMat);
    tlHousing.position.set(clusterX, chassisBottom + 0.54, tlZ);
    const tlUpperBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.042, 0.04)), tailLightMat);
    tlUpperBar.position.set(clusterX, chassisBottom + 0.65, tlZ - 0.02);
    const tlLowerBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.46, 0.042, 0.04)), tailLightMat);
    tlLowerBar.position.set(clusterX, chassisBottom + 0.43, tlZ - 0.02);

    const tlBrakeCore = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.072, 0.045)), brakeLightMat);
    tlBrakeCore.position.set(clusterX, chassisBottom + 0.585, tlZ - 0.024);
    const tlBrakeHalo = new THREE.Mesh(track(new THREE.PlaneGeometry(0.86, 0.48)), brakeHaloMat);
    tlBrakeHalo.position.set(clusterX, chassisBottom + 0.56, tlZ - 0.065);
    tlBrakeHalo.rotation.y = Math.PI;

    const tlReverse = new THREE.Mesh(track(new THREE.BoxGeometry(0.2, 0.055, 0.045)), reverseLightMat);
    tlReverse.position.set(clusterX - side * 0.11, chassisBottom + 0.5, tlZ - 0.024);

    bodyRig.add(tlHousing, tlUpperBar, tlLowerBar, tlBrakeCore, tlBrakeHalo, tlReverse);
    brakeLightMeshes.push(tlBrakeCore);
    brakeHaloMeshes.push(tlBrakeHalo);
    reverseLightMeshes.push(tlReverse);

    // Amber Turn Indicator Strips (Front, Rear & Side Wing Repeater)
    const indMat = side === -1 ? indLeftMat : indRightMat;
    const indF = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.045, 0.04)), indMat);
    indF.position.set(clusterX, chassisBottom + 0.57, clusterZ + 0.036);
    indF.rotation.y = side * -0.22;
    const indR = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.055, 0.045)), indMat);
    indR.position.set(clusterX + side * 0.11, chassisBottom + 0.5, tlZ - 0.024);
    const indSide = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.045, 0.18)), indMat);
    indSide.position.set(side * (W / 2 + 0.01), chassisBottom + 0.48, frontZ + 0.9);
    bodyRig.add(indF, indR, indSide);
    if (side === -1) leftIndicators.push(indF, indR, indSide);
    else rightIndicators.push(indF, indR, indSide);
  }

  // Real-time road illumination SpotLights for left & right projector headlights
  const headlightSpotLeft = new THREE.SpotLight('#fffbeb', 3.2, 105, Math.PI / 4.2, 0.46, 1.1);
  headlightSpotLeft.position.set(-W / 2 + 0.36, chassisBottom + 0.52, frontFaceZ + 0.28);
  headlightSpotLeft.target.position.set(-W / 2 + 0.1, 0, frontFaceZ + 38);
  bodyRig.add(headlightSpotLeft, headlightSpotLeft.target);

  const headlightSpotRight = new THREE.SpotLight('#fffbeb', 3.2, 105, Math.PI / 4.2, 0.46, 1.1);
  headlightSpotRight.position.set(W / 2 - 0.36, chassisBottom + 0.52, frontFaceZ + 0.28);
  headlightSpotRight.target.position.set(W / 2 - 0.1, 0, frontFaceZ + 38);
  bodyRig.add(headlightSpotRight, headlightSpotRight.target);

  // Real-time rear glow PointLights for brake lights & white reverse backup illumination
  const brakePointLight = new THREE.PointLight('#ff2222', 0, 10.5, 1.5);
  brakePointLight.position.set(0, chassisBottom + 0.62, -L / 2 - 0.38);
  bodyRig.add(brakePointLight);

  const reversePointLight = new THREE.PointLight('#f8fafc', 0, 13, 1.45);
  reversePointLight.position.set(0, chassisBottom + 0.58, -L / 2 - 0.42);
  bodyRig.add(reversePointLight);

  // =========================================================================
  // 5. SWAN-NECK ("TANDUK") TUBULAR WING MIRRORS WITH DUAL REFLECTIVE LENSES
  // =========================================================================
  for (const side of [-1, 1]) {
    const mx = side * (W / 2 - 0.04);
    const my = winBottom + 0.92;
    const mz = wsBaseZ - 0.08;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(mx, my, mz),
      new THREE.Vector3(mx + side * 0.18, my + 0.12, mz + 0.18),
      new THREE.Vector3(mx + side * 0.33, my + 0.02, mz + 0.36),
      new THREE.Vector3(mx + side * 0.35, my - 0.14, mz + 0.38),
    ]);
    const armGeo = track(new THREE.TubeGeometry(curve, 12, 0.024, 8, false));
    const armMesh = new THREE.Mesh(armGeo, darkMetalMat);
    const brace = new THREE.Mesh(track(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8)), darkMetalMat);
    brace.rotation.z = Math.PI / 2;
    brace.position.set(mx + side * 0.18, my - 0.28, mz + 0.16);

    const housing = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.46, 0.2)), solidPrimaryMat);
    housing.position.set(mx + side * 0.35, my - 0.28, mz + 0.38);

    const mainLens = new THREE.Mesh(track(new THREE.PlaneGeometry(0.16, 0.28)), mirrorGlassMat);
    mainLens.rotation.y = Math.PI;
    mainLens.position.set(mx + side * 0.35, my - 0.22, mz + 0.275);

    const wideLens = new THREE.Mesh(track(new THREE.PlaneGeometry(0.15, 0.12)), mirrorGlassMat);
    wideLens.rotation.y = Math.PI;
    wideLens.position.set(mx + side * 0.35, my - 0.43, mz + 0.275);

    bodyRig.add(armMesh, brace, housing, mainLens, wideLens);
  }

  // =========================================================================
  // 6. LUXURY INTERIOR CABIN: COCKPIT, TELEMATICS, OVERHEAD RACKS & 2-TONE SEATS
  // =========================================================================
  const aisleFloor = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.24, 0.06, L - 0.48)), darkMetalMat);
  aisleFloor.position.set(0, winBottom - 0.02, -0.08);
  const woodRunner = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.02, L - 1.9)), cabinWoodMat);
  woodRunner.position.set(0, winBottom + 0.02, -0.45);
  bodyRig.add(aisleFloor, woodRunner);

  // Driver Cockpit (+X Right-Hand Drive as in Bangladesh & Indonesia)
  const dashX = 0.62;
  const dashZ = L / 2 - 1.02;

  const dashBody = new THREE.Mesh(track(new THREE.BoxGeometry(1.26, 0.66, 0.64)), satinTrimMat);
  dashBody.position.set(dashX, winBottom + 0.32, dashZ);
  const dashHood = new THREE.Mesh(track(new THREE.BoxGeometry(0.74, 0.12, 0.32)), darkMetalMat);
  dashHood.position.set(dashX, winBottom + 0.68, dashZ - 0.16);
  const centerConsole = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.54, 0.56)), darkMetalMat);
  centerConsole.position.set(dashX + 0.52, winBottom + 0.28, dashZ - 0.45);
  bodyRig.add(dashBody, dashHood, centerConsole);

  // Illuminated LCD + Dual Analog Instrument Cluster with Live 3D Needles
  const clusterMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.dashboardGauge,
      emissiveMap: textures.dashboardGauge,
      emissive: '#ffffff',
      emissiveIntensity: 0.9,
      roughness: 0.25,
    })
  );
  const cluster = new THREE.Mesh(track(new THREE.PlaneGeometry(0.62, 0.22)), clusterMat);
  cluster.position.set(dashX, winBottom + 0.58, dashZ - 0.325);
  cluster.rotation.x = -0.32;
  cluster.rotation.y = Math.PI;
  bodyRig.add(cluster);

  const needleGeo = track(new THREE.BoxGeometry(0.0055, 0.062, 0.004));
  const needleMat = track(
    new THREE.MeshStandardMaterial({ color: '#ef4444', emissive: '#ef4444', emissiveIntensity: 0.9 })
  );
  const needleHubGeo = track(new THREE.CylinderGeometry(0.009, 0.009, 0.006, 12));
  needleHubGeo.rotateX(Math.PI / 2);

  const speedNeedlePivot = new THREE.Group();
  speedNeedlePivot.position.set(-0.1974, 0, 0.006);
  const speedNeedleMesh = new THREE.Mesh(needleGeo, needleMat);
  speedNeedleMesh.position.y = 0.028;
  const speedHubMesh = new THREE.Mesh(needleHubGeo, darkMetalMat);
  speedNeedlePivot.add(speedNeedleMesh, speedHubMesh);
  speedNeedlePivot.rotation.z = 2.26;

  const rpmNeedlePivot = new THREE.Group();
  rpmNeedlePivot.position.set(0.1974, 0, 0.006);
  const rpmNeedleMesh = new THREE.Mesh(needleGeo, needleMat);
  rpmNeedleMesh.position.y = 0.028;
  const rpmHubMesh = new THREE.Mesh(needleHubGeo, darkMetalMat);
  rpmNeedlePivot.add(rpmNeedleMesh, rpmHubMesh);
  rpmNeedlePivot.rotation.z = 2.26;
  cluster.add(speedNeedlePivot, rpmNeedlePivot);

  // Live Digital Cockpit LCD Readout Overlay
  const lcdCanvas = document.createElement('canvas');
  lcdCanvas.width = 256;
  lcdCanvas.height = 128;
  const lcdCtx = lcdCanvas.getContext('2d')!;
  const lcdTex = track(new THREE.CanvasTexture(lcdCanvas));
  lcdTex.colorSpace = THREE.SRGBColorSpace;
  const lcdMat = track(
    new THREE.MeshStandardMaterial({
      map: lcdTex,
      emissiveMap: lcdTex,
      emissive: '#ffffff',
      emissiveIntensity: 0.95,
      roughness: 0.2,
    })
  );
  const lcdMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(0.165, 0.072)), lcdMat);
  lcdMesh.position.set(0, -0.025, 0.005);
  cluster.add(lcdMesh);

  let lastLcdKey = '';
  const updateCockpitCluster = (
    speedKmh: number,
    rpm: number,
    gear: number,
    engineRunning = true,
    startup01 = 1
  ): void => {
    // Perform realistic ignition needle self-test sweep during startup01 < 0.85
    const sweepBump =
      engineRunning && startup01 < 0.85 ? Math.sin((startup01 / 0.85) * Math.PI) : 0;
    const spdFrac = engineRunning
      ? Math.max(THREE.MathUtils.clamp(speedKmh / 140, 0, 1), sweepBump * 0.92)
      : 0;
    const rpmFrac = engineRunning
      ? Math.max(THREE.MathUtils.clamp(rpm / 3000, 0, 1), sweepBump * 0.95)
      : 0;
    speedNeedlePivot.rotation.z = THREE.MathUtils.lerp(2.26, -2.26, spdFrac);
    rpmNeedlePivot.rotation.z = THREE.MathUtils.lerp(2.26, -2.26, rpmFrac);

    const spdInt = Math.round(speedKmh);
    const gearText = gear === -1 ? 'R' : gear === 0 ? 'N' : `D${gear}`;
    const lcdKey = `${engineRunning ? '1' : '0'}:${spdInt}:${gearText}`;
    if (lcdKey !== lastLcdKey) {
      lastLcdKey = lcdKey;
      lcdCtx.fillStyle = engineRunning ? '#0c1526' : '#05080f';
      lcdCtx.fillRect(0, 0, 256, 128);
      if (engineRunning) {
        lcdCtx.fillStyle = '#38bdf8';
        lcdCtx.font = 'bold 54px monospace';
        lcdCtx.textAlign = 'center';
        lcdCtx.fillText(String(spdInt).padStart(2, '0'), 88, 76);
        lcdCtx.fillStyle = '#94a3b8';
        lcdCtx.font = 'bold 18px monospace';
        lcdCtx.fillText('KM/H', 88, 106);

        lcdCtx.fillStyle = '#1e293b';
        lcdCtx.fillRect(166, 20, 72, 88);
        lcdCtx.fillStyle = gear === -1 ? '#f87171' : '#34d399';
        lcdCtx.font = 'bold 42px monospace';
        lcdCtx.fillText(gearText, 202, 78);
      } else {
        lcdCtx.fillStyle = '#334155';
        lcdCtx.font = 'bold 20px monospace';
        lcdCtx.textAlign = 'center';
        lcdCtx.fillText('IGNITION OFF', 128, 72);
      }
      lcdTex.needsUpdate = true;
    }
  };
  updateCockpitCluster(0, 760, 1, true, 1);

  // Illuminated GPS Tablet + Gear Shifter Lever
  const gpsMat = track(
    new THREE.MeshStandardMaterial({
      color: '#0c4a6e',
      emissive: '#0ea5e9',
      emissiveIntensity: 0.9,
      roughness: 0.15,
    })
  );
  const gpsScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(0.24, 0.16)), gpsMat);
  gpsScreen.position.set(dashX - 0.44, winBottom + 0.62, dashZ - 0.28);
  gpsScreen.rotation.y = Math.PI - 0.28;
  const shifter = new THREE.Mesh(track(new THREE.CylinderGeometry(0.015, 0.018, 0.22, 8)), chromeMat);
  shifter.position.set(dashX + 0.5, winBottom + 0.64, dashZ - 0.38);
  const shiftKnob = new THREE.Mesh(track(new THREE.SphereGeometry(0.032, 10, 8)), darkMetalMat);
  shiftKnob.position.set(dashX + 0.5, winBottom + 0.76, dashZ - 0.38);
  bodyRig.add(gpsScreen, shifter, shiftKnob);

  // High-back Air-Suspended Driver Seat + Visible Uniformed 3D Driver
  const drvBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.54, 0.2, 0.52)), seatMat);
  drvBase.position.set(dashX, winBottom + 0.24, dashZ - 0.86);
  const drvBack = new THREE.Mesh(track(new THREE.BoxGeometry(0.52, 0.76, 0.12)), seatMat);
  drvBack.position.set(dashX, winBottom + 0.66, dashZ - 1.08);
  const drvHead = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.2, 0.1)), seatTrimMat);
  drvHead.position.set(dashX, winBottom + 1.1, dashZ - 1.08);
  bodyRig.add(drvBase, drvBack, drvHead);

  const driverRig = createDriverFigure(new THREE.Vector3(dashX, winBottom + 0.33, dashZ - 0.86));
  bodyRig.add(driverRig.root);

  // Multi-spoke Ergonomic Steering Wheel + Steering Column
  const steeringColumn = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.055, 0.42, 10)), darkMetalMat);
  steeringColumn.position.set(dashX, winBottom + 0.58, dashZ - 0.24);
  steeringColumn.rotation.x = 1.02;
  bodyRig.add(steeringColumn);

  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(dashX, winBottom + 0.7, dashZ - 0.42);
  steeringWheel.rotation.x = -0.55;
  const swRim = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.025, 10, 28)), darkMetalMat);
  const swSpokeH = new THREE.Mesh(track(new THREE.BoxGeometry(0.41, 0.034, 0.022)), chromeMat);
  const swSpokeV = new THREE.Mesh(track(new THREE.BoxGeometry(0.042, 0.2, 0.022)), darkMetalMat);
  swSpokeV.position.y = -0.1;
  const swHub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.06, 0.048, 16)), darkMetalMat);
  swHub.rotation.x = Math.PI / 2;
  steeringWheel.add(swRim, swSpokeH, swSpokeV, swHub);
  bodyRig.add(steeringWheel);

  // Overhead Cabin Luggage Parcel Racks, AC Louvers, Ambient LED Strips & Interior Lighting
  const rackRailGeo = track(new THREE.BoxGeometry(0.44, 0.065, L - 2.4));
  const rackLipGeo = track(new THREE.BoxGeometry(0.045, 0.11, L - 2.4));
  const cabinLedColor = bus.isAC ? '#bae6fd' : '#fef3c7';
  const cabinLedMat = track(
    new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      emissive: cabinLedColor,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    })
  );
  for (const side of [-1, 1]) {
    const rack = new THREE.Mesh(rackRailGeo, satinTrimMat);
    rack.position.set(side * (W / 2 - 0.31), roofY - 0.24, -0.45);
    const lip = new THREE.Mesh(rackLipGeo, chromeMat);
    lip.position.set(side * (W / 2 - 0.52), roofY - 0.2, -0.45);
    const strip = new THREE.Mesh(track(new THREE.BoxGeometry(0.045, 0.025, L - 2.6)), cabinLedMat);
    strip.position.set(side * (W / 2 - 0.5), roofY - 0.27, -0.45);
    bodyRig.add(rack, lip, strip);
  }

  // Warm interior ceiling illumination so seated passengers are clearly visible through crystal glass
  const cabinLights: THREE.PointLight[] = [];
  for (const lz of [L * 0.2, -L * 0.18]) {
    const cabinLight = new THREE.PointLight('#fff7ed', 2.35, 9.5, 1.4);
    cabinLight.position.set(0, (isDD ? winBottom + winHeight : roofY) - 0.18, lz);
    bodyRig.add(cabinLight);
    cabinLights.push(cabinLight);
  }
  if (isDD) {
    const upperCabinLight = new THREE.PointLight('#fff7ed', 2.2, 9.5, 1.4);
    upperCabinLight.position.set(0, roofY - 0.18, 0);
    bodyRig.add(upperCabinLight);
    cabinLights.push(upperCabinLight);
  }

  const updateLightingPower: BuiltBus['updateLightingPower'] = ({
    engineRunning,
    startup01,
    headlightsOn,
    braking,
    reversing,
    leftBlink,
    rightBlink,
    isNightOrTunnel,
  }) => {
    const powerFactor = engineRunning ? THREE.MathUtils.clamp(startup01, 0, 1) : 0;
    const beamFactor = engineRunning
      ? THREE.MathUtils.clamp((startup01 - 0.15) / 0.75, 0, 1)
      : 0;
    const dashFactor = engineRunning
      ? THREE.MathUtils.clamp(startup01 / 0.45, 0, 1)
      : 0;

    // Daytime Running Lights (active whenever engine runs; fade cleanly when engine stops)
    drlMat.emissiveIntensity = engineRunning ? 0.8 + 0.7 * dashFactor : 0;

    // Headlights: illuminate road naturally day & night when engine running & lights active
    const headActive = engineRunning && headlightsOn;
    const spotTarget = headActive ? (isNightOrTunnel ? 5.2 : 3.4) * beamFactor : 0;
    headlightSpotLeft.intensity = spotTarget;
    headlightSpotRight.intensity = spotTarget;
    headMat.emissiveIntensity = headActive ? 2.4 * beamFactor : engineRunning ? 0.18 : 0;
    headHaloMat.opacity = headActive ? (isNightOrTunnel ? 0.62 : 0.34) * beamFactor : 0;

    // Dashboard instruments, needles, LCD, GPS tablet, route board & cabin ambient lights
    clusterMat.emissiveIntensity = dashFactor * 1.15;
    needleMat.emissiveIntensity = dashFactor * 1.1;
    lcdMat.emissiveIntensity = dashFactor * 1.1;
    gpsMat.emissiveIntensity = dashFactor * 1.05;
    destMat.emissiveIntensity = dashFactor * 0.95;
    cabinLedMat.emissiveIntensity = engineRunning ? 0.35 + 0.65 * powerFactor : 0.08;
    for (let i = 0; i < cabinLights.length; i++) {
      const baseInt = isDD && i === cabinLights.length - 1 ? 2.2 : 2.35;
      cabinLights[i].intensity = engineRunning ? baseInt * (0.45 + 0.55 * powerFactor) : 0.35;
    }

    // Separate Rear Tail Lights vs High-Intensity Red LED Brake Lights + Rear Glow
    const tailOn = engineRunning || headlightsOn;
    tailLightMat.emissiveIntensity = tailOn ? (isNightOrTunnel ? 0.72 : 0.42) : 0.08;
    brakeLightMat.emissiveIntensity = braking ? 3.4 : tailOn ? 0.3 : 0.05;
    brakeHaloMat.opacity = braking ? 0.78 : 0;
    brakePointLight.intensity = braking ? 2.4 : 0;

    // White LED Reverse Lights + Rear Road Glow (active strictly in Reverse gear with engine ON)
    const revOn = engineRunning && reversing;
    reverseLightMat.emissiveIntensity = revOn ? 3.1 : 0;
    reversePointLight.intensity = revOn ? 2.5 : 0;

    // Turn Signal / Hazard Indicators
    indLeftMat.emissiveIntensity = leftBlink ? 2.8 : 0;
    indRightMat.emissiveIntensity = rightBlink ? 2.8 : 0;
  };

  // Two-Tone Reclining Luxury Passenger Seats + Seated 3D Passenger Anchors
  const seatBackGeo = track(new THREE.BoxGeometry(0.42, 0.68, 0.1));
  const seatBaseGeo = track(new THREE.BoxGeometry(0.42, 0.12, 0.44));
  const headrestGeo = track(new THREE.BoxGeometry(0.32, 0.19, 0.09));
  const armrestGeo = track(new THREE.BoxGeometry(0.045, 0.06, 0.34));
  const seatRows = Math.floor((L - 3.25) / 0.94);
  const seatAnchors: SeatAnchor[] = [];

  for (let r = 0; r < seatRows; r++) {
    const sz = L / 2 - 2.4 - r * 0.94;
    const seatXs = bus.isSleeper ? [-0.82, 0.82] : [-0.88, -0.43, 0.43, 0.88];
    for (const sx of seatXs) {
      const base = new THREE.Mesh(seatBaseGeo, seatMat);
      base.position.set(sx, winBottom + 0.31, sz);
      const back = new THREE.Mesh(seatBackGeo, seatMat);
      back.position.set(sx, winBottom + 0.65, sz - 0.18);
      back.rotation.x = -0.14;
      const head = new THREE.Mesh(headrestGeo, seatTrimMat);
      head.position.set(sx, winBottom + 1.04, sz - 0.23);
      const arm = new THREE.Mesh(armrestGeo, darkMetalMat);
      arm.position.set(sx + (sx < 0 ? 0.2 : -0.2), winBottom + 0.46, sz - 0.02);
      bodyRig.add(base, back, head, arm);

      seatAnchors.push({
        position: new THREE.Vector3(sx, winBottom + 0.37, sz),
        isUpperDeck: false,
        isWindowSeat: Math.abs(sx) > 0.7,
      });

      if (isDD) {
        const uBase = new THREE.Mesh(seatBaseGeo, seatMat);
        uBase.position.set(sx, winBottom + winHeight + 0.56, sz);
        const uBack = new THREE.Mesh(seatBackGeo, seatMat);
        uBack.position.set(sx, winBottom + winHeight + 0.9, sz - 0.18);
        uBack.rotation.x = -0.14;
        bodyRig.add(uBase, uBack);

        seatAnchors.push({
          position: new THREE.Vector3(sx, winBottom + winHeight + 0.62, sz),
          isUpperDeck: true,
          isWindowSeat: Math.abs(sx) > 0.7,
        });
      }
    }
  }

  // Prioritize window seats first so passengers are clearly visible from exterior cameras
  seatAnchors.sort((a, b) => Number(b.isWindowSeat) - Number(a.isWindowSeat));
  const passengers: SeatedPassengerRig[] = seatAnchors
    .slice(0, bus.seats)
    .map((anchor, idx) => {
      const rig = createSeatedPassenger(idx + bus.seats, anchor.position);
      bodyRig.add(rig.root);
      return rig;
    });

  const setPassengerOccupancy = (count: number): void => {
    const visibleCount = Math.max(0, Math.min(passengers.length, Math.round(count)));
    for (let i = 0; i < passengers.length; i++) {
      passengers[i].root.visible = i < visibleCount;
    }
  };
  setPassengerOccupancy(Math.round(bus.seats * 0.65));

  // =========================================================================
  // 7. ANIMATED KERBSIDE PASSENGER PLUG DOOR & DRIVER CAB DOOR
  // =========================================================================
  const doorGroup = new THREE.Group();
  doorGroup.position.set(-W / 2 + 0.02, winBottom + winHeight * 0.5 - 0.26, L / 2 - 1.2);
  const doorPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.08, lowerH * 0.52 + winHeight - 0.08, 0.98)),
    solidPrimaryMat
  );
  doorPanel.position.set(0, -0.16, 0.49);
  const doorGlass = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.09, winHeight * 0.74, 0.72)),
    glassMat
  );
  doorGlass.position.set(0, 0.32, 0.49);
  doorGlass.renderOrder = 6;
  const doorHandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.14, 0.04)), chromeMat);
  doorHandle.position.set(-0.04, -0.12, 0.12);
  doorGroup.add(doorPanel, doorGlass, doorHandle);
  bodyRig.add(doorGroup);

  // Driver's Side Cab Door (+X Right-Hand Drive) pivoted cleanly at front edge
  const driverDoorGroup = new THREE.Group();
  driverDoorGroup.position.set(W / 2 - 0.02, winBottom + winHeight * 0.5 - 0.26, L / 2 - 1.18);
  const driverDoorPanel = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.08, lowerH * 0.5 + winHeight - 0.12, 0.92)),
    solidPrimaryMat
  );
  driverDoorPanel.position.set(0, -0.16, -0.46);
  const driverDoorGlass = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.09, winHeight * 0.68, 0.68)),
    glassMat
  );
  driverDoorGlass.position.set(0, 0.3, -0.46);
  driverDoorGlass.renderOrder = 6;
  const driverDoorHandle = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.14, 0.04)), chromeMat);
  driverDoorHandle.position.set(0.04, -0.1, -0.82);
  driverDoorGroup.add(driverDoorPanel, driverDoorGlass, driverDoorHandle);
  bodyRig.add(driverDoorGroup);

  // Kerbside Stepwell Safety Steps + Grab Pole
  const stepYellowMat = track(new THREE.MeshBasicMaterial({ color: '#facc15' }));
  for (let st = 0; st < 2; st++) {
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(0.32, 0.04, 0.88)), stepYellowMat);
    step.position.set(-W / 2 + 0.24 + st * 0.18, chassisBottom + 0.26 + st * 0.26, L / 2 - 0.72);
    bodyRig.add(step);
  }
  const grabPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.02, 0.02, 1.4, 8)), chromeMat);
  grabPole.position.set(-W / 2 + 0.45, winBottom + 0.65, L / 2 - 0.95);
  bodyRig.add(grabPole);

  let damagedHeadlightMask = 0;
  const setDamageVisuals: BuiltBus['setDamageVisuals'] = (damage01, impactSide = 0) => {
    const d = THREE.MathUtils.clamp(damage01, 0, 1);
    frontBumperGroup.position.set(impactSide * 0.08 * d, bumperBaseY - 0.09 * d, bumperBaseZ - 0.11 * d);
    frontBumperGroup.rotation.z = (impactSide !== 0 ? impactSide : 1) * 0.095 * d;
    frontBumperGroup.rotation.x = 0.14 * d;

    crackOverlay.visible = d >= 0.18;
    crackMat.opacity = d >= 0.18 ? THREE.MathUtils.clamp((d - 0.15) * 1.1, 0.18, 0.92) : 0;

    damagedHeadlightMask = d >= 0.48 ? (impactSide < 0 ? 1 : 2) : 0;
    if (damagedHeadlightMask === 1) {
      headlightSpotLeft.intensity = 0;
    } else if (damagedHeadlightMask === 2) {
      headlightSpotRight.intensity = 0;
    }
  };

  const setDriverSeatedVisible: BuiltBus['setDriverSeatedVisible'] = (visible) => {
    driverRig.root.visible = visible;
  };

  // =========================================================================
  // 8. DETAILED COMMERCIAL BUS WHEELS (TREAD + SIDEWALL + DEEP-DISH RIM + 10 LUGS + BRAKE DISC)
  // =========================================================================
  const frontTireW = 0.32;
  const rearTireW = 0.44; // wide twin-tire commercial drive footprint

  const frontTreadGeo = track(
    new THREE.CylinderGeometry(wheelRadius, wheelRadius, frontTireW, 32, 1, true)
  );
  frontTreadGeo.rotateZ(Math.PI / 2);

  const rearTreadGeo = track(
    new THREE.CylinderGeometry(wheelRadius, wheelRadius, rearTireW, 32, 1, true)
  );
  rearTreadGeo.rotateZ(Math.PI / 2);

  const sidewallGeo = track(new THREE.RingGeometry(0.305, wheelRadius, 32));
  const shoulderTorusGeo = track(new THREE.TorusGeometry(wheelRadius - 0.032, 0.035, 10, 32));
  shoulderTorusGeo.rotateY(Math.PI / 2);

  // LatheGeometry sculpted deep-dish commercial alloy rim
  const makeRimGeo = (isRearDeepDish: boolean) => {
    const pts = isRearDeepDish
      ? [
          new THREE.Vector2(0.08, 0.02),
          new THREE.Vector2(0.17, 0.02),
          new THREE.Vector2(0.22, -0.09),
          new THREE.Vector2(0.3, -0.09),
          new THREE.Vector2(0.315, 0.04),
          new THREE.Vector2(0.29, 0.06),
        ]
      : [
          new THREE.Vector2(0.08, 0.09),
          new THREE.Vector2(0.18, 0.09),
          new THREE.Vector2(0.24, 0.04),
          new THREE.Vector2(0.3, 0.05),
          new THREE.Vector2(0.315, 0.07),
          new THREE.Vector2(0.29, 0.03),
        ];
    const g = track(new THREE.LatheGeometry(pts, 28));
    return g;
  };
  const frontRimGeo = makeRimGeo(false);
  const rearRimGeo = makeRimGeo(true);

  const hubCapGeo = track(new THREE.CylinderGeometry(0.09, 0.095, 0.14, 16));
  hubCapGeo.rotateZ(Math.PI / 2);
  const brakeDiscGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.045, 20));
  brakeDiscGeo.rotateZ(Math.PI / 2);
  const caliperGeo = track(new THREE.BoxGeometry(0.06, 0.14, 0.1));
  const lugGeo = track(new THREE.CylinderGeometry(0.015, 0.015, 0.032, 6));
  lugGeo.rotateZ(Math.PI / 2);

  const buildWheelAssembly = (side: -1 | 1, isRear: boolean): THREE.Group => {
    const wg = new THREE.Group();
    const tw = isRear ? rearTireW : frontTireW;

    const tread = new THREE.Mesh(isRear ? rearTreadGeo : frontTreadGeo, tireTreadMat);
    tread.castShadow = true;
    wg.add(tread);

    // Outer & inner sidewalls + rounded tire shoulder beads
    const outerSw = new THREE.Mesh(sidewallGeo, tireSidewallMat);
    outerSw.rotation.y = side === 1 ? Math.PI / 2 : -Math.PI / 2;
    outerSw.position.x = side * (tw * 0.5);

    const innerSw = new THREE.Mesh(sidewallGeo, tireSidewallMat);
    innerSw.rotation.y = side === 1 ? -Math.PI / 2 : Math.PI / 2;
    innerSw.position.x = -side * (tw * 0.5);

    const outerBead = new THREE.Mesh(shoulderTorusGeo, rubberMat);
    outerBead.position.x = side * (tw * 0.45);
    const innerBead = new THREE.Mesh(shoulderTorusGeo, rubberMat);
    innerBead.position.x = -side * (tw * 0.45);
    wg.add(outerSw, innerSw, outerBead, innerBead);

    // Dual-tire center groove shadow ring on rear drive axles
    if (isRear) {
      const dualChannel = new THREE.Mesh(
        track(new THREE.CylinderGeometry(wheelRadius - 0.01, wheelRadius - 0.01, 0.04, 24)),
        darkMetalMat
      );
      dualChannel.rotation.z = Math.PI / 2;
      wg.add(dualChannel);
    }

    // Sculpted Lathe Alloy Rim
    const rim = new THREE.Mesh(isRear ? rearRimGeo : frontRimGeo, chromeMat);
    rim.rotation.z = side === 1 ? -Math.PI / 2 : Math.PI / 2;
    rim.position.x = side * (tw * 0.5 - 0.04);
    wg.add(rim);

    // Center Hub Cap + Ventilated Brake Rotor + Brake Caliper
    const hub = new THREE.Mesh(hubCapGeo, darkMetalMat);
    hub.position.x = side * (isRear ? tw * 0.36 : tw * 0.46);
    const rotor = new THREE.Mesh(brakeDiscGeo, brakeDiscMat);
    rotor.position.x = side * 0.02;
    const calip = new THREE.Mesh(caliperGeo, caliperMat);
    calip.position.set(side * 0.03, 0.18, 0.12);
    wg.add(hub, rotor, calip);

    // 10 Metallic Lug Nuts on a commercial 10-bolt circle
    const lugX = side * (isRear ? tw * 0.32 : tw * 0.5 + 0.02);
    for (let k = 0; k < 10; k++) {
      const ang = (k / 10) * Math.PI * 2;
      const lug = new THREE.Mesh(lugGeo, chromeMat);
      lug.position.set(lugX, Math.cos(ang) * 0.145, Math.sin(ang) * 0.145);
      wg.add(lug);
    }

    return wg;
  };

  const frontWheels: THREE.Group[] = [];
  const rearWheels: THREE.Object3D[] = [];

  for (const side of [-1, 1] as const) {
    const knuckle = new THREE.Group();
    knuckle.position.set(side * wheelX, wheelRadius, frontZ);
    const frontSpinGroup = buildWheelAssembly(side, false);
    knuckle.add(frontSpinGroup);
    root.add(knuckle);
    frontWheels.push(knuckle);

    const rearSpinGroup = buildWheelAssembly(side, true);
    rearSpinGroup.position.set(side * wheelX, wheelRadius, rearZ);
    root.add(rearSpinGroup);
    rearWheels.push(rearSpinGroup);

    if (hasTagAxle) {
      const tagSpinGroup = buildWheelAssembly(side, false);
      tagSpinGroup.position.set(side * wheelX, wheelRadius, tagZ);
      root.add(tagSpinGroup);
      rearWheels.push(tagSpinGroup);
    }
  }

  return {
    root,
    bodyRig,
    frontWheels,
    rearWheels,
    steeringWheel,
    doorGroup,
    driverDoorGroup,
    wiperArms,
    reflectiveMaterials,
    headlightMeshes,
    headlightHalos,
    headlightSpotLeft,
    headlightSpotRight,
    drlMat,
    tailLightMat,
    brakeLightMat,
    brakeLightMeshes,
    brakeHaloMeshes,
    brakePointLight,
    reverseLightMat,
    reverseLightMeshes,
    reversePointLight,
    leftIndicators,
    rightIndicators,
    cabinLights,
    updateLightingPower: (opts) => {
      updateLightingPower(opts);
      if (damagedHeadlightMask === 1) headlightSpotLeft.intensity = 0;
      if (damagedHeadlightMask === 2) headlightSpotRight.intensity = 0;
    },
    passengers,
    driverRig,
    setPassengerOccupancy,
    setDriverSeatedVisible,
    setDamageVisuals,
    updateCockpitCluster,
    cockpitCameraPos: new THREE.Vector3(dashX, winBottom + 1.18, dashZ - 0.78),
    hoodCameraPos: new THREE.Vector3(0, winBottom + 0.85, frontFaceZ + 0.38),
    dispose: () => {
      disposables.forEach((d) => d.dispose());
    },
  };
}
