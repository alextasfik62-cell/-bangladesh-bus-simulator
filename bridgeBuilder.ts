import * as THREE from 'three';
import { BridgeId } from '../types/game';
import { RouteSpline } from './roadCurve';
import { CHUNK_LENGTH } from './roadNetwork';
import { createRiverVessel } from './trafficBuilder';

export interface BridgeChunkBuildResult {
  riverVessels: Array<{ mesh: THREE.Group; baseX: number; baseZ: number; speedMs: number; dir: 1 | -1 }>;
}

// Shared PBR materials for all 13 mega bridges (prevents shader recompilation & GPU bloat)
const CONCRETE_PIER_MAT = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.78, metalness: 0.08 });
const WHITE_PYLON_MAT = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.45, metalness: 0.12 });
const STEEL_DARK_MAT = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.36, metalness: 0.72 });
const HARDINGE_RED_MAT = new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.42, metalness: 0.58 });
const STEEL_SILVER_MAT = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.28, metalness: 0.8 });
const CABLE_STAY_MAT = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.25, metalness: 0.85 });
const RAIL_TRACK_MAT = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.5, metalness: 0.65 });
const NAV_RED_MAT = new THREE.MeshBasicMaterial({ color: '#ef4444' });
const NAV_GREEN_MAT = new THREE.MeshBasicMaterial({ color: '#22c55e' });
const LAMP_HEAD_MAT = new THREE.MeshBasicMaterial({ color: '#fef08a' });

function trackGeo<T extends THREE.BufferGeometry>(geo: T, disposableGeos: THREE.BufferGeometry[]): T {
  disposableGeos.push(geo);
  return geo;
}

/**
 * Adds a parallel elevated river railway bridge beside road bridges (Jamuna, Bhairab, Hardinge beside Lalon Shah).
 */
function addParallelRailwayBridge(
  group: THREE.Group,
  spline: RouteSpline,
  zStart: number,
  lateralOffsetX: number,
  style: 'jamuna_rail' | 'bhairab_arch' | 'hardinge_red_truss',
  disposableGeos: THREE.BufferGeometry[]
): void {
  const mat = style === 'hardinge_red_truss' ? HARDINGE_RED_MAT : style === 'bhairab_arch' ? STEEL_SILVER_MAT : STEEL_DARK_MAT;
  const deckGeo = trackGeo(new THREE.BoxGeometry(5.6, 0.9, 25.5), disposableGeos);
  const pierGeo = trackGeo(new THREE.BoxGeometry(4.8, 12.0, 2.8), disposableGeos);
  const railGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.2, 25.2), disposableGeos);

  for (let lz = 12.5; lz < CHUNK_LENGTH; lz += 25) {
    const s = spline.sampleAt(zStart + lz);
    const rx = s.centerX + Math.cos(s.tangentAngle) * lateralOffsetX;
    const ry = Math.max(2.6, s.elevationY - 0.35);

    const deck = new THREE.Mesh(deckGeo, CONCRETE_PIER_MAT);
    deck.position.set(rx, ry, lz);
    deck.rotation.y = s.tangentAngle;
    group.add(deck);

    for (const rOff of [-0.9, 0.9]) {
      const rail = new THREE.Mesh(railGeo, RAIL_TRACK_MAT);
      rail.position.set(rx + Math.cos(s.tangentAngle) * rOff, ry + 0.52, lz);
      rail.rotation.y = s.tangentAngle;
      group.add(rail);
    }

    if (lz === 12.5 || lz === 62.5) {
      const pier = new THREE.Mesh(pierGeo, CONCRETE_PIER_MAT);
      pier.position.set(rx, ry - 6.0, lz);
      pier.rotation.y = s.tangentAngle;
      group.add(pier);
    }

    // Steel through-truss or arch span profile
    if (style === 'hardinge_red_truss' || style === 'jamuna_rail') {
      const trussH = style === 'hardinge_red_truss' ? 6.8 : 5.2;
      const topChordGeo = trackGeo(new THREE.BoxGeometry(0.45, 0.45, 22), disposableGeos);
      const postGeo = trackGeo(new THREE.BoxGeometry(0.36, trussH, 0.36), disposableGeos);
      const crossTopGeo = trackGeo(new THREE.BoxGeometry(5.2, 0.35, 0.4), disposableGeos);

      for (const side of [-2.4, 2.4]) {
        const topChord = new THREE.Mesh(topChordGeo, mat);
        topChord.position.set(rx + Math.cos(s.tangentAngle) * side, ry + trussH, lz);
        topChord.rotation.y = s.tangentAngle;
        group.add(topChord);

        for (const pz of [-9, -3, 3, 9]) {
          const post = new THREE.Mesh(postGeo, mat);
          post.position.set(rx + Math.cos(s.tangentAngle) * side, ry + trussH * 0.5, lz + pz);
          post.rotation.y = s.tangentAngle;
          if (pz !== -9) {
            post.rotation.x = pz % 2 === 0 ? 0.32 : -0.32;
          }
          group.add(post);
        }
      }
      for (const pz of [-7, 0, 7]) {
        const brace = new THREE.Mesh(crossTopGeo, mat);
        brace.position.set(rx, ry + trussH, lz + pz);
        brace.rotation.y = s.tangentAngle;
        group.add(brace);
      }
    } else if (style === 'bhairab_arch') {
      const archGeo = trackGeo(new THREE.TorusGeometry(10.5, 0.42, 6, 18, Math.PI), disposableGeos);
      for (const side of [-2.4, 2.4]) {
        const arch = new THREE.Mesh(archGeo, mat);
        arch.position.set(rx + Math.cos(s.tangentAngle) * side, ry + 0.4, lz);
        arch.rotation.y = s.tangentAngle + Math.PI / 2;
        group.add(arch);
      }
    }
  }
}

/**
 * Builds one of Bangladesh's 13 iconic Mega Bridges across the active chunk spline,
 * plus navigable river water underneath and river vessels (launches, cargo barges, country boats).
 */
export function buildMegaBridgeChunk(
  group: THREE.Group,
  spline: RouteSpline,
  chunkIdx: number,
  zStart: number,
  bridgeId: BridgeId,
  waterMat: THREE.Material,
  disposableGeos: THREE.BufferGeometry[],
  maxAniso = 4
): BridgeChunkBuildResult {
  void maxAniso;
  const riverVessels: BridgeChunkBuildResult['riverVessels'] = [];
  const midSample = spline.sampleAt(zStart + CHUNK_LENGTH * 0.5);
  const hw = midSample.halfWidth;
  const deckY = midSample.elevationY;
  const cx = midSample.centerX;
  const yaw = midSample.tangentAngle;

  // 1. Wide river surface beneath bridge deck (extends far left/right to horizon feel)
  const riverPlaneGeo = trackGeo(new THREE.PlaneGeometry(480, CHUNK_LENGTH + 4), disposableGeos);
  riverPlaneGeo.rotateX(-Math.PI / 2);
  const riverMesh = new THREE.Mesh(riverPlaneGeo, waterMat);
  riverMesh.position.set(cx, -3.5, CHUNK_LENGTH * 0.5);
  riverMesh.receiveShadow = true;
  group.add(riverMesh);

  // 2. Concrete Deck Under-Slab & Side Crash Guardrails following spline slices
  const girderDepth = bridgeId === 'padma' ? 4.4 : bridgeId === 'meghna_gumti' ? 2.6 : 1.8;
  const girderGeo = trackGeo(new THREE.BoxGeometry(hw * 2.02, girderDepth, 25.5), disposableGeos);
  const railPostGeo = trackGeo(new THREE.BoxGeometry(0.18, 1.15, 0.22), disposableGeos);
  const railBarGeo = trackGeo(new THREE.BoxGeometry(0.14, 0.16, 25.4), disposableGeos);
  const lampPoleGeo = trackGeo(new THREE.CylinderGeometry(0.1, 0.14, 5.2, 6), disposableGeos);
  const lampHeadGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.18, 0.35), disposableGeos);

  for (let lz = 12.5; lz < CHUNK_LENGTH; lz += 25) {
    const s = spline.sampleAt(zStart + lz);
    const girder = new THREE.Mesh(girderGeo, bridgeId === 'padma' ? STEEL_DARK_MAT : CONCRETE_PIER_MAT);
    girder.position.set(s.centerX, s.elevationY - girderDepth * 0.5 - 0.12, lz);
    girder.rotation.y = s.tangentAngle;
    girder.castShadow = true;
    group.add(girder);

    for (const side of [-1, 1]) {
      const rx = s.centerX + Math.cos(s.tangentAngle) * side * (s.halfWidth + 0.35);
      const topBar = new THREE.Mesh(railBarGeo, STEEL_SILVER_MAT);
      topBar.position.set(rx, s.elevationY + 1.05, lz);
      topBar.rotation.y = s.tangentAngle;
      const midBar = new THREE.Mesh(railBarGeo, STEEL_SILVER_MAT);
      midBar.position.set(rx, s.elevationY + 0.58, lz);
      midBar.rotation.y = s.tangentAngle;
      group.add(topBar, midBar);

      for (const pz of [-10, -2, 6]) {
        const post = new THREE.Mesh(railPostGeo, CONCRETE_PIER_MAT);
        post.position.set(rx, s.elevationY + 0.55, lz + pz);
        group.add(post);
      }

      // Bridge Deck Street Lamps + Navigation Lights
      if (lz === 12.5 || lz === 62.5) {
        const pole = new THREE.Mesh(lampPoleGeo, STEEL_SILVER_MAT);
        pole.position.set(rx, s.elevationY + 2.6, lz);
        const lamp = new THREE.Mesh(lampHeadGeo, LAMP_HEAD_MAT);
        lamp.position.set(rx - Math.cos(s.tangentAngle) * side * 0.35, s.elevationY + 5.15, lz);
        group.add(pole, lamp);
      }
    }
  }

  // 3. Bridge-Specific Superstructures & River Piers (All 13 Iconic Bangladesh Bridges)
  if (bridgeId === 'padma') {
    // PADMA BRIDGE: Double-deck dark steel Warren truss underneath & flanking lower rail deck + massive pile-cap piers
    const trussH = 6.2;
    const chordGeo = trackGeo(new THREE.BoxGeometry(0.65, 0.55, 25.4), disposableGeos);
    const diagGeo = trackGeo(new THREE.BoxGeometry(0.45, 7.6, 0.45), disposableGeos);
    const pierGeo = trackGeo(new THREE.BoxGeometry(3.8, 9.5, 4.6), disposableGeos);
    const pileCapGeo = trackGeo(new THREE.BoxGeometry(9.5, 1.4, 7.2), disposableGeos);

    for (let lz = 12.5; lz < CHUNK_LENGTH; lz += 25) {
      const s = spline.sampleAt(zStart + lz);
      for (const side of [-1, 1]) {
        const tx = s.centerX + Math.cos(s.tangentAngle) * side * (s.halfWidth + 0.65);
        const upper = new THREE.Mesh(chordGeo, STEEL_DARK_MAT);
        upper.position.set(tx, s.elevationY + 0.3, lz);
        upper.rotation.y = s.tangentAngle;
        const lower = new THREE.Mesh(chordGeo, STEEL_DARK_MAT);
        lower.position.set(tx, s.elevationY - trussH + 0.8, lz);
        lower.rotation.y = s.tangentAngle;
        group.add(upper, lower);

        for (let d = -9; d <= 9; d += 6) {
          const strut = new THREE.Mesh(diagGeo, STEEL_DARK_MAT);
          strut.position.set(tx, s.elevationY - trussH * 0.45 + 0.5, lz + d);
          strut.rotation.x = d % 12 === 0 ? 0.48 : -0.48;
          group.add(strut);
        }
      }

      if (lz === 12.5 || lz === 62.5) {
        const pier = new THREE.Mesh(pierGeo, CONCRETE_PIER_MAT);
        pier.position.set(s.centerX, s.elevationY - 7.8, lz);
        const cap = new THREE.Mesh(pileCapGeo, CONCRETE_PIER_MAT);
        cap.position.set(s.centerX, -3.0, lz);
        const nav = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.38, 8, 8), disposableGeos), NAV_GREEN_MAT);
        nav.position.set(s.centerX + hw + 1.5, -1.6, lz);
        group.add(pier, cap, nav);
      }
    }
  } else if (bridgeId === 'jamuna') {
    // BANGABANDHU JAMUNA BRIDGE: Concrete box-girder + parallel Jamuna Railway Bridge beside it
    const colGeo = trackGeo(new THREE.CylinderGeometry(1.5, 2.2, 11, 10), disposableGeos);
    for (const lz of [18, 52, 86]) {
      const s = spline.sampleAt(zStart + lz);
      for (const side of [-hw * 0.48, hw * 0.48]) {
        const col = new THREE.Mesh(colGeo, CONCRETE_PIER_MAT);
        col.position.set(s.centerX + Math.cos(s.tangentAngle) * side, s.elevationY - 6.6, lz);
        group.add(col);
      }
    }
    addParallelRailwayBridge(group, spline, zStart, -hw - 19, 'jamuna_rail', disposableGeos);
  } else if (bridgeId === 'lalon_shah' || bridgeId === 'hardinge') {
    // LALON SHAH HIGHWAY BRIDGE + ICONIC PARALLEL 15-SPAN CRIMSON HARDINGE RAILWAY BRIDGE
    const colGeo = trackGeo(new THREE.BoxGeometry(3.4, 11, 3.2), disposableGeos);
    for (const lz of [20, 70]) {
      const s = spline.sampleAt(zStart + lz);
      for (const side of [-hw * 0.5, hw * 0.5]) {
        const pier = new THREE.Mesh(colGeo, CONCRETE_PIER_MAT);
        pier.position.set(s.centerX + Math.cos(s.tangentAngle) * side, s.elevationY - 6.4, lz);
        group.add(pier);
      }
    }
    addParallelRailwayBridge(group, spline, zStart, hw + 22, 'hardinge_red_truss', disposableGeos);
  } else if (bridgeId === 'bhairab') {
    // BHAIRAB SYED NAZRUL ISLAM BRIDGE + PARALLEL ARCH STEEL RAIL BRIDGE
    const colGeo = trackGeo(new THREE.BoxGeometry(3.8, 11, 3.2), disposableGeos);
    for (const lz of [25, 75]) {
      const s = spline.sampleAt(zStart + lz);
      const pier = new THREE.Mesh(colGeo, CONCRETE_PIER_MAT);
      pier.position.set(s.centerX, s.elevationY - 6.4, lz);
      group.add(pier);
    }
    addParallelRailwayBridge(group, spline, zStart, -hw - 20, 'bhairab_arch', disposableGeos);
  } else if (bridgeId === 'shah_amanat') {
    // SHAH AMANAT KARNAPHULI BRIDGE: Tall A-frame white pylons + harp cable stays
    const pylonZ = 50;
    const s = spline.sampleAt(zStart + pylonZ);
    const pylonH = 34;
    const legGeo = trackGeo(new THREE.BoxGeometry(1.6, pylonH, 2.2), disposableGeos);
    const crossBeamGeo = trackGeo(new THREE.BoxGeometry(hw * 2.1, 1.8, 2.0), disposableGeos);

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(legGeo, WHITE_PYLON_MAT);
      leg.position.set(s.centerX + Math.cos(s.tangentAngle) * side * (s.halfWidth + 1.2), s.elevationY + pylonH * 0.36, pylonZ);
      leg.rotation.z = side * 0.08;
      group.add(leg);

      // Anchor fan cables forward & backward along the bridge deck
      for (let c = 1; c <= 5; c++) {
        for (const dir of [-1, 1]) {
          const anchorZ = pylonZ + dir * (c * 8.5);
          const anchorS = spline.sampleAt(zStart + anchorZ);
          const pTop = new THREE.Vector3(
            s.centerX + Math.cos(s.tangentAngle) * side * (s.halfWidth + 0.6),
            s.elevationY + pylonH * 0.72 - c * 1.3,
            pylonZ
          );
          const pBot = new THREE.Vector3(
            anchorS.centerX + Math.cos(anchorS.tangentAngle) * side * (anchorS.halfWidth + 0.3),
            anchorS.elevationY + 0.8,
            anchorZ
          );
          const dist = pTop.distanceTo(pBot);
          const cableGeo = trackGeo(new THREE.CylinderGeometry(0.06, 0.06, dist, 5), disposableGeos);
          const cable = new THREE.Mesh(cableGeo, CABLE_STAY_MAT);
          cable.position.copy(pTop).add(pBot).multiplyScalar(0.5);
          cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pBot.clone().sub(pTop).normalize());
          group.add(cable);
        }
      }
    }
    const crossTop = new THREE.Mesh(crossBeamGeo, WHITE_PYLON_MAT);
    crossTop.position.set(s.centerX, s.elevationY + pylonH * 0.72, pylonZ);
    crossTop.rotation.y = s.tangentAngle;
    group.add(crossTop);
  } else if (bridgeId === 'payra') {
    // PAYRA (LEBUKHALI) BRIDGE: Iconic tall single-plane central white pylon with central fan stays
    const pylonZ = 50;
    const s = spline.sampleAt(zStart + pylonZ);
    const pylonH = 35;
    const towerGeo = trackGeo(new THREE.BoxGeometry(1.5, pylonH, 2.8), disposableGeos);
    const tower = new THREE.Mesh(towerGeo, WHITE_PYLON_MAT);
    tower.position.set(s.centerX, s.elevationY + pylonH * 0.36, pylonZ);
    tower.rotation.y = s.tangentAngle;
    const redNav = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.45, 8, 8), disposableGeos), NAV_RED_MAT);
    redNav.position.set(s.centerX, s.elevationY + pylonH * 0.86, pylonZ);
    group.add(tower, redNav);

    for (let c = 1; c <= 6; c++) {
      for (const dir of [-1, 1]) {
        const anchorZ = pylonZ + dir * (c * 7.5);
        const anchorS = spline.sampleAt(zStart + anchorZ);
        const pTop = new THREE.Vector3(s.centerX, s.elevationY + pylonH * 0.78 - c * 1.1, pylonZ);
        const pBot = new THREE.Vector3(anchorS.centerX, anchorS.elevationY + 0.6, anchorZ);
        const dist = pTop.distanceTo(pBot);
        const cableGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.065, dist, 5), disposableGeos);
        const cable = new THREE.Mesh(cableGeo, CABLE_STAY_MAT);
        cable.position.copy(pTop).add(pBot).multiplyScalar(0.5);
        cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pBot.clone().sub(pTop).normalize());
        group.add(cable);
      }
    }
  } else if (bridgeId === 'khan_jahan_ali') {
    // KHAN JAHAN ALI BRIDGE: Extradosed low white pylons + dense fan stay cables
    for (const pylonZ of [26, 74]) {
      const s = spline.sampleAt(zStart + pylonZ);
      const towerH = 14.5;
      const tGeo = trackGeo(new THREE.BoxGeometry(1.1, towerH, 1.8), disposableGeos);
      const pierGeo = trackGeo(new THREE.BoxGeometry(4.2, 10, 3.2), disposableGeos);
      const pier = new THREE.Mesh(pierGeo, CONCRETE_PIER_MAT);
      pier.position.set(s.centerX, s.elevationY - 6.0, pylonZ);
      group.add(pier);

      for (const side of [-1, 1]) {
        const tx = s.centerX + Math.cos(s.tangentAngle) * side * (s.halfWidth + 0.8);
        const tower = new THREE.Mesh(tGeo, WHITE_PYLON_MAT);
        tower.position.set(tx, s.elevationY + towerH * 0.45, pylonZ);
        group.add(tower);

        for (let c = 1; c <= 3; c++) {
          for (const dir of [-1, 1]) {
            const az = pylonZ + dir * c * 6.2;
            const as = spline.sampleAt(zStart + az);
            const pTop = new THREE.Vector3(tx, s.elevationY + towerH * 0.86 - c * 0.9, pylonZ);
            const pBot = new THREE.Vector3(
              as.centerX + Math.cos(as.tangentAngle) * side * (as.halfWidth + 0.35),
              as.elevationY + 0.7,
              az
            );
            const dist = pTop.distanceTo(pBot);
            const cableGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.055, dist, 5), disposableGeos);
            const cable = new THREE.Mesh(cableGeo, CABLE_STAY_MAT);
            cable.position.copy(pTop).add(pBot).multiplyScalar(0.5);
            cable.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), pBot.clone().sub(pTop).normalize());
            group.add(cable);
          }
        }
      }
    }
  } else if (bridgeId === 'bekutia') {
    // BEKUTIA BRIDGE: Signature V-shaped concrete river piers supporting curved box girder
    const legGeo = trackGeo(new THREE.BoxGeometry(2.1, 12.0, 2.4), disposableGeos);
    const capGeo = trackGeo(new THREE.BoxGeometry(hw * 1.9, 1.4, 3.0), disposableGeos);
    for (const pz of [22, 74]) {
      const s = spline.sampleAt(zStart + pz);
      const basePile = new THREE.Mesh(capGeo, CONCRETE_PIER_MAT);
      basePile.position.set(s.centerX, -2.8, pz);
      basePile.rotation.y = s.tangentAngle;
      group.add(basePile);
      for (const vSide of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, WHITE_PYLON_MAT);
        leg.position.set(s.centerX + Math.cos(s.tangentAngle) * vSide * 3.8, s.elevationY - 5.4, pz);
        leg.rotation.z = vSide * -0.34;
        group.add(leg);
      }
    }
  } else if (bridgeId === 'muktarpur') {
    // MUKTARPUR BRIDGE: Parabolic concrete bow arch + suspender cables over Shitalakshya
    const s = spline.sampleAt(zStart + 50);
    const archGeo = trackGeo(new THREE.TorusGeometry(32, 0.9, 8, 26, Math.PI), disposableGeos);
    for (const side of [-1, 1]) {
      const arch = new THREE.Mesh(archGeo, WHITE_PYLON_MAT);
      arch.position.set(s.centerX + Math.cos(s.tangentAngle) * side * (s.halfWidth + 0.6), s.elevationY - 12, 50);
      arch.rotation.y = s.tangentAngle + Math.PI / 2;
      group.add(arch);
    }
    const pierGeo = trackGeo(new THREE.BoxGeometry(3.6, 11, 3.0), disposableGeos);
    for (const pz of [16, 84]) {
      const ps = spline.sampleAt(zStart + pz);
      const pier = new THREE.Mesh(pierGeo, CONCRETE_PIER_MAT);
      pier.position.set(ps.centerX, ps.elevationY - 6.5, pz);
      group.add(pier);
    }
  } else {
    // Kanchpur 2nd, Meghna-Gumti, Rupsha, & generic highway concrete viaduct piers
    const pierGeo = trackGeo(new THREE.BoxGeometry(3.4, 11, 2.8), disposableGeos);
    const hammerGeo = trackGeo(new THREE.BoxGeometry(hw * 1.9, 1.5, 3.2), disposableGeos);
    for (const pz of [20, 52, 84]) {
      const s = spline.sampleAt(zStart + pz);
      const hammer = new THREE.Mesh(hammerGeo, CONCRETE_PIER_MAT);
      hammer.position.set(s.centerX, s.elevationY - 2.4, pz);
      hammer.rotation.y = s.tangentAngle;
      group.add(hammer);
      for (const side of [-hw * 0.45, hw * 0.45]) {
        const col = new THREE.Mesh(pierGeo, CONCRETE_PIER_MAT);
        col.position.set(s.centerX + Math.cos(s.tangentAngle) * side, s.elevationY - 7.0, pz);
        group.add(col);
      }
    }
  }

  // 4. Spawn live River Launches, Cargo Barges & Country Boats passing under the bridge!
  if (chunkIdx % 2 === 0 || bridgeId === 'padma' || bridgeId === 'jamuna' || bridgeId === 'shah_amanat') {
    const vesselKind =
      bridgeId === 'padma' || bridgeId === 'shah_amanat' || bridgeId === 'rupsha'
        ? 'launch'
        : chunkIdx % 3 === 0
          ? 'cargo_vessel'
          : 'country_boat';
    const side = chunkIdx % 2 === 0 ? 1 : -1;
    const vx = cx + side * (hw + 48 + (chunkIdx % 3) * 18);
    const vz = 35 + ((chunkIdx * 23) % 35);
    const vessel = createRiverVessel(vesselKind, chunkIdx + bridgeId.length);
    vessel.position.set(vx, -3.55, vz);
    vessel.rotation.y = side > 0 ? Math.PI * 0.48 : -Math.PI * 0.48;
    group.add(vessel);
    riverVessels.push({
      mesh: vessel,
      baseX: vx,
      baseZ: vz,
      speedMs: vesselKind === 'launch' ? 4.2 : vesselKind === 'cargo_vessel' ? 2.6 : 1.5,
      dir: side > 0 ? -1 : 1,
    });
  }

  // Keep yaw referenced cleanly
  void deckY;
  void yaw;
  return { riverVessels };
}
