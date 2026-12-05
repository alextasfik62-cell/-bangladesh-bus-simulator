import * as THREE from 'three';
import { FerryCrossingStage, FerrySnapshot } from '../types/game';
import { RouteSpline } from './roadCurve';
import { CHUNK_LENGTH, RouteSegmentSpec } from './roadNetwork';
import { TextureBundle } from './textures';
import { createRiverVessel, createTrafficVehicle } from './trafficBuilder';

export interface FerryTickResult {
  isOverridingBus: boolean;
  busPos?: { x: number; y: number; z: number; yaw: number };
  completedNow?: boolean;
  exitZ?: number;
}

const STEEL_RAMP_MAT = new THREE.MeshStandardMaterial({ color: '#475569', roughness: 0.65, metalness: 0.45 });
const FERRY_HULL_MAT = new THREE.MeshStandardMaterial({ color: '#1e3a8a', roughness: 0.52, metalness: 0.25 });
const FERRY_DECK_MAT = new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.85, metalness: 0.1 });
const FERRY_WHITE_MAT = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.4 });
const FERRY_STRIPE_MAT = new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.4 });
const FERRY_STRIPE_YELLOW = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.45 });
const FERRY_GLASS_MAT = new THREE.MeshStandardMaterial({ color: '#0ea5e9', roughness: 0.15, metalness: 0.5 });

function trackGeo<T extends THREE.BufferGeometry>(geo: T, list: THREE.BufferGeometry[]): T {
  list.push(geo);
  return geo;
}

/**
 * Builds the BIWTC Ro-Ro Ferry Ghat Terminal scenery inside a route chunk:
 * River water channel, steel loading pontoon barge, hinged dock ramp, ticket booth,
 * BIWTC signboard, dock bollards, queued vehicles, and moored/crossing vessels.
 */
export function buildFerryGhatChunk(
  group: THREE.Group,
  spline: RouteSpline,
  chunkIdx: number,
  zStart: number,
  ferryInfo: NonNullable<RouteSegmentSpec['ferryCrossing']>,
  textures: TextureBundle,
  waterMat: THREE.Material,
  disposableGeos: THREE.BufferGeometry[],
  disposableMats: THREE.Material[]
): void {
  const midS = spline.sampleAt(zStart + 50);
  const hw = midS.halfWidth;
  const cx = midS.centerX;
  const yaw = midS.tangentAngle;

  // Wide river channel spanning across the ferry ghat
  const riverGeo = trackGeo(new THREE.PlaneGeometry(520, CHUNK_LENGTH + 18), disposableGeos);
  riverGeo.rotateX(-Math.PI / 2);
  const river = new THREE.Mesh(riverGeo, waterMat);
  river.position.set(cx, -1.65, 50);
  river.receiveShadow = true;
  group.add(river);

  // Approach concrete pontoon dock at local Z = 42
  const pontoonS = spline.sampleAt(zStart + 42);
  const pontoonGeo = trackGeo(new THREE.BoxGeometry(hw * 2.2, 1.5, 22), disposableGeos);
  const pontoon = new THREE.Mesh(pontoonGeo, STEEL_RAMP_MAT);
  pontoon.position.set(pontoonS.centerX, pontoonS.elevationY - 0.58, 42);
  pontoon.rotation.y = pontoonS.tangentAngle;
  group.add(pontoon);

  // Yellow hazard edge & BIWTC Ferry Ghat Overhead Gantry Sign
  const barGeo = trackGeo(new THREE.BoxGeometry(hw * 2.1, 0.14, 0.9), disposableGeos);
  const hazardEdge = new THREE.Mesh(barGeo, FERRY_STRIPE_YELLOW);
  hazardEdge.position.set(pontoonS.centerX, pontoonS.elevationY + 0.16, 52.5);
  hazardEdge.rotation.y = pontoonS.tangentAngle;
  group.add(hazardEdge);

  const postGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.28, 7.6, 8), disposableGeos);
  const signGeo = trackGeo(new THREE.PlaneGeometry(14.5, 3.6), disposableGeos);
  const signMat = new THREE.MeshStandardMaterial({ map: textures.ferryGhatSign, roughness: 0.35 });
  disposableMats.push(signMat);

  for (const side of [-1, 1]) {
    const p = new THREE.Mesh(postGeo, STEEL_RAMP_MAT);
    p.position.set(pontoonS.centerX + side * (hw + 1.1), pontoonS.elevationY + 3.8, 30);
    group.add(p);
  }
  const signMesh = new THREE.Mesh(signGeo, signMat);
  signMesh.position.set(pontoonS.centerX, pontoonS.elevationY + 6.4, 30);
  signMesh.rotation.y = Math.PI;
  group.add(signMesh);

  // BIWTC Ferry Ticket Booth on right dock edge
  const boothGeo = trackGeo(new THREE.BoxGeometry(3.6, 2.8, 4.4), disposableGeos);
  const boothRoofGeo = trackGeo(new THREE.BoxGeometry(4.2, 0.35, 5.0), disposableGeos);
  const booth = new THREE.Mesh(boothGeo, FERRY_WHITE_MAT);
  booth.position.set(pontoonS.centerX + hw + 2.8, pontoonS.elevationY + 1.4, 24);
  const boothRoof = new THREE.Mesh(boothRoofGeo, FERRY_HULL_MAT);
  boothRoof.position.set(pontoonS.centerX + hw + 2.8, pontoonS.elevationY + 2.95, 24);
  group.add(booth, boothRoof);

  // Waiting traffic queue at ghat shoulder (CNG & cargo truck)
  const truckQ = createTrafficVehicle('truck', chunkIdx + 3);
  truckQ.position.set(pontoonS.centerX + hw * 0.56, pontoonS.elevationY + 0.05, 16);
  truckQ.rotation.y = yaw;
  const cngQ = createTrafficVehicle('cng', chunkIdx + 7);
  cngQ.position.set(pontoonS.centerX + hw * 0.56, pontoonS.elevationY + 0.05, 28);
  cngQ.rotation.y = yaw;
  group.add(truckQ, cngQ);

  // Opposite bank mooring bollards & passing river launch nearby
  const launch = createRiverVessel('country_boat', chunkIdx);
  launch.position.set(cx - hw - 32, -1.65, 68);
  launch.rotation.y = Math.PI * 0.52;
  group.add(launch);

  void ferryInfo;
}

/**
 * Creates a detailed drive-on 3D BIWTC Ro-Ro Ferry vessel that carries the player bus across rivers.
 */
export function createRoRoFerryBoat(): THREE.Group {
  const g = new THREE.Group();

  // Wide flat-bottom Ro-Ro hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(15.5, 2.2, 46), FERRY_HULL_MAT);
  hull.position.y = -0.35;
  hull.castShadow = true;
  hull.receiveShadow = true;

  // Main vehicle deck (flush loading height y = 0.85 above water)
  const deck = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.35, 44), FERRY_DECK_MAT);
  deck.position.y = 0.85;
  deck.receiveShadow = true;

  // Front & rear steel loading flaps
  const frontRamp = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.24, 5.4), STEEL_RAMP_MAT);
  frontRamp.position.set(0, 0.72, 24.4);
  frontRamp.rotation.x = 0.14;
  const rearRamp = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.24, 5.4), STEEL_RAMP_MAT);
  rearRamp.position.set(0, 0.72, -24.4);
  rearRamp.rotation.x = -0.14;

  // Side gangways & passenger bridge superstructure raised cleanly OVER bus roof clearance
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(1.1, 4.4, 34), FERRY_WHITE_MAT);
    sideWall.position.set(side * 6.9, 3.05, 0);
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.45, 34.1), FERRY_STRIPE_MAT);
    stripe.position.set(side * 6.9, 4.7, 0);
    const guardRail = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.1, 43), FERRY_STRIPE_YELLOW);
    guardRail.position.set(side * 7.55, 1.45, 0);
    g.add(sideWall, stripe, guardRail);
  }

  // Elevated upper passenger lounge bridge spanning across high clearance (y = 5.4m -> bus fits cleanly underneath!)
  const upperDeck = new THREE.Mesh(new THREE.BoxGeometry(14.8, 2.1, 16), FERRY_WHITE_MAT);
  upperDeck.position.set(0, 6.2, -3.5);
  const wheelHouse = new THREE.Mesh(new THREE.BoxGeometry(9.6, 2.0, 6.8), FERRY_WHITE_MAT);
  wheelHouse.position.set(0, 8.2, 1.0);
  const bridgeGlass = new THREE.Mesh(new THREE.BoxGeometry(9.7, 0.9, 5.2), FERRY_GLASS_MAT);
  bridgeGlass.position.set(0, 8.4, 1.2);
  const funnelL = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 2.4, 8), FERRY_STRIPE_MAT);
  funnelL.position.set(-4.6, 8.3, -8.5);
  const funnelR = funnelL.clone();
  funnelR.position.x = 4.6;

  g.add(hull, deck, frontRamp, rearRamp, upperDeck, wheelHouse, bridgeGlass, funnelL, funnelR);
  return g;
}

/**
 * Interactive controller managing Ro-Ro Ferry approach, boarding, live water sailing, and unloading.
 */
export class FerryController {
  public readonly vesselMesh: THREE.Group;
  private companionLaunch: THREE.Group;
  private stage: FerryCrossingStage = 'none';
  private activeSegmentId: string | null = null;
  private completedSegments = new Set<string>();
  private ferryName = '';
  private bnFerryName = '';
  private riverName = '';
  private ticketCostBdt = 600;
  private ghatZ = 0;
  private exitZ = 0;
  private baseCenterX = 0;
  private baseYaw = 0;
  private waterBaseY = -1.65;
  private sailTimer = 0;
  private readonly sailDuration = 12.0; // seconds of scenic crossing (can skip anytime)
  private boardTimer = 0;
  private distToGhatM = 9999;

  constructor(scene: THREE.Scene) {
    this.vesselMesh = createRoRoFerryBoat();
    this.vesselMesh.visible = false;
    scene.add(this.vesselMesh);

    this.companionLaunch = createRiverVessel('launch', 2);
    this.companionLaunch.visible = false;
    scene.add(this.companionLaunch);
  }

  public reset(): void {
    this.stage = 'none';
    this.activeSegmentId = null;
    this.completedSegments.clear();
    this.vesselMesh.visible = false;
    this.companionLaunch.visible = false;
    this.sailTimer = 0;
    this.boardTimer = 0;
    this.distToGhatM = 9999;
  }

  public getSnapshot(): FerrySnapshot | null {
    if (this.stage === 'none' || this.stage === 'completed') return null;
    const progress01 =
      this.stage === 'sailing'
        ? Math.min(1, this.sailTimer / this.sailDuration)
        : this.stage === 'unloading'
          ? 1
          : 0;
    return {
      stage: this.stage,
      ferryName: this.ferryName,
      bnFerryName: this.bnFerryName,
      riverName: this.riverName,
      progress01,
      ticketCostBdt: this.ticketCostBdt,
      distToGhatM: Math.max(0, Math.round(this.distToGhatM)),
    };
  }

  public isOverridingBus(): boolean {
    return this.stage === 'boarding' || this.stage === 'sailing' || this.stage === 'unloading';
  }

  public isReadyToBoard(): boolean {
    return this.stage === 'ready_to_board';
  }

  public boardFerry(): { ok: boolean; ticketCost: number } {
    if (this.stage !== 'ready_to_board' && this.stage !== 'approaching') {
      return { ok: false, ticketCost: 0 };
    }
    this.stage = 'boarding';
    this.boardTimer = 0;
    return { ok: true, ticketCost: this.ticketCostBdt };
  }

  public skipCrossing(): void {
    if (this.stage === 'boarding' || this.stage === 'sailing') {
      this.stage = 'unloading';
      this.boardTimer = 0;
    }
  }

  public step(
    dt: number,
    busZ: number,
    busSpeedKmh: number,
    spline: RouteSpline
  ): FerryTickResult {
    const plan = spline.plan;
    if (!plan) return { isOverridingBus: false };

    // Handle active crossing animation first
    if (this.stage === 'boarding' || this.stage === 'sailing' || this.stage === 'unloading') {
      const deckY = this.waterBaseY + 1.02;

      if (this.stage === 'boarding') {
        this.boardTimer += dt;
        const t = Math.min(1, this.boardTimer / 2.0);
        const startZ = this.ghatZ - 6;
        const targetZ = this.ghatZ + 22;
        const z = startZ + (targetZ - startZ) * t;
        this.vesselMesh.position.set(this.baseCenterX, this.waterBaseY, this.ghatZ + 22);
        this.vesselMesh.rotation.set(0, this.baseYaw, 0);
        if (t >= 1) {
          this.stage = 'sailing';
          this.sailTimer = 0;
        }
        return {
          isOverridingBus: true,
          busPos: { x: this.baseCenterX, y: deckY, z, yaw: this.baseYaw },
        };
      }

      if (this.stage === 'sailing') {
        this.sailTimer += dt;
        const p = Math.min(1, this.sailTimer / this.sailDuration);
        const startBoatZ = this.ghatZ + 22;
        const endBoatZ = this.exitZ - 18;
        const curBoatZ = startBoatZ + (endBoatZ - startBoatZ) * p;
        const curS = spline.sampleAt(curBoatZ);
        const wavePitch = Math.sin(this.sailTimer * 1.4) * 0.012;
        const waveRoll = Math.cos(this.sailTimer * 1.1) * 0.015;
        const bobY = this.waterBaseY + Math.sin(this.sailTimer * 1.6) * 0.14;

        this.vesselMesh.position.set(curS.centerX, bobY, curBoatZ);
        this.vesselMesh.rotation.set(wavePitch, curS.tangentAngle, waveRoll);

        // Animate companion BIWTC passenger launch passing alongside the ferry!
        this.companionLaunch.visible = true;
        this.companionLaunch.position.set(
          curS.centerX - 38,
          this.waterBaseY + 0.1,
          curBoatZ + 70 - p * 145
        );
        this.companionLaunch.rotation.y = Math.PI;

        if (p >= 1) {
          this.stage = 'unloading';
          this.boardTimer = 0;
        }
        return {
          isOverridingBus: true,
          busPos: { x: curS.centerX, y: bobY + 1.02, z: curBoatZ, yaw: curS.tangentAngle },
        };
      }

      if (this.stage === 'unloading') {
        this.boardTimer += dt;
        const t = Math.min(1, this.boardTimer / 1.8);
        const endBoatZ = this.exitZ - 18;
        const landZ = this.exitZ + 12;
        const endS = spline.sampleAt(landZ);
        const z = endBoatZ + (landZ - endBoatZ) * t;
        const y = (this.waterBaseY + 1.02) * (1 - t) + endS.elevationY * t;

        if (t >= 1) {
          if (this.activeSegmentId) {
            this.completedSegments.add(this.activeSegmentId);
          }
          this.stage = 'completed';
          this.vesselMesh.visible = false;
          this.companionLaunch.visible = false;
          return {
            isOverridingBus: false,
            completedNow: true,
            exitZ: landZ,
            busPos: { x: endS.centerX, y: endS.elevationY, z: landZ, yaw: endS.tangentAngle },
          };
        }
        return {
          isOverridingBus: true,
          busPos: { x: endS.centerX, y, z, yaw: endS.tangentAngle },
        };
      }
    }

    // Otherwise check if a ferry ghat segment is nearby ahead of busZ
    let foundSeg: RouteSegmentSpec | null = null;
    for (const seg of plan.segments) {
      if (!seg.ferryCrossing || this.completedSegments.has(seg.id)) continue;
      const ghatWorldZ = seg.chunkStart * CHUNK_LENGTH + 42;
      const dist = ghatWorldZ - busZ;
      if (dist > -25 && dist < 240) {
        foundSeg = seg;
        this.ghatZ = ghatWorldZ;
        this.exitZ = (seg.chunkEnd + 1) * CHUNK_LENGTH;
        this.distToGhatM = dist;
        break;
      }
    }

    if (!foundSeg || !foundSeg.ferryCrossing) {
      this.stage = 'none';
      this.vesselMesh.visible = false;
      return { isOverridingBus: false };
    }

    this.activeSegmentId = foundSeg.id;
    this.ferryName = foundSeg.ferryCrossing.name;
    this.bnFerryName = foundSeg.ferryCrossing.bnName;
    this.riverName = foundSeg.ferryCrossing.riverName;
    this.ticketCostBdt = foundSeg.ferryCrossing.ticketCostBdt;

    const ghatS = spline.sampleAt(this.ghatZ);
    this.baseCenterX = ghatS.centerX;
    this.baseYaw = ghatS.tangentAngle;
    this.waterBaseY = ghatS.elevationY - 1.65;

    // Position awaiting Ro-Ro Ferry docked cleanly against pontoon barge
    this.vesselMesh.visible = true;
    this.vesselMesh.position.set(this.baseCenterX, this.waterBaseY, this.ghatZ + 22);
    this.vesselMesh.rotation.set(0, this.baseYaw, 0);

    if (this.distToGhatM <= 26) {
      this.stage = 'ready_to_board';
      // Auto-board smoothly if bus slowly rolls right onto the pontoon ramp!
      if (this.distToGhatM <= 4 && busSpeedKmh < 24) {
        // Leave ready_to_board active so HUD button OR ramp touch triggers cleanly; let BusSimulatorEngine decide money deduction
      }
    } else {
      this.stage = 'approaching';
    }

    return { isOverridingBus: false };
  }
}
