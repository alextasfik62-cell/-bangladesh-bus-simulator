import * as THREE from 'three';
import { BiomeType, EnvironmentZone, RoadEventType, RoadSurfaceKind, RoadType } from '../types/game';
import { buildMegaBridgeChunk } from './bridgeBuilder';
import { buildFerryGhatChunk } from './ferrySystem';
import { RouteSpline } from './roadCurve';
import { CHUNK_LENGTH, getSegmentForChunk, RoadRoutePlan } from './roadNetwork';
import {
  createBilingualHighwaySignTexture,
  createDirectionalSignTexture,
  createDistrictGateTexture,
  TextureBundle,
} from './textures';
import { createRiverVessel, createTrafficVehicle } from './trafficBuilder';

export interface SignalMeshSet {
  red: THREE.Mesh;
  yellow: THREE.Mesh;
  green: THREE.Mesh;
}

export interface ParkingZoneInfo {
  x: number;
  z: number;
  tangentAngle: number;
  name: string;
  kind: 'terminal' | 'station' | 'roadside';
}

export type WorldColliderKind = 'barrier' | 'tree' | 'pole' | 'building' | 'pedestrian';

export interface WorldCollider {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  kind: WorldColliderKind;
  label: string;
  mesh?: THREE.Object3D;
}

export interface RiverVesselActor {
  mesh: THREE.Group;
  baseX: number;
  baseZ: number;
  speedMs: number;
  dir: 1 | -1;
}

export interface WorldChunk {
  index: number;
  group: THREE.Group;
  roadType: RoadType;
  roadSurface: RoadSurfaceKind;
  locationName: string;
  roadName: string;
  stopZ?: number;
  stopName?: string;
  parkingZone?: ParkingZoneInfo;
  waitingPassengers: THREE.Group[];
  colliders: WorldCollider[];
  riverVessels: RiverVesselActor[];
  tollZ?: number;
  petrolZ?: number;
  junctionZ?: number;
  marketZ?: number;
  weighZ?: number;
  hasTrafficSignal?: boolean;
  signalMeshes: SignalMeshSet[];
  disposableGeos: THREE.BufferGeometry[];
  disposableMats: THREE.Material[];
  disposableTexs: THREE.Texture[];
}

export class BangladeshWorldStreamer {
  private scene: THREE.Scene;
  private textures: TextureBundle;
  private plan: RoadRoutePlan;
  private spline: RouteSpline;
  private maxAniso: number;
  private chunks = new Map<number, WorldChunk>();
  private isWet = false;
  private signalState: 'red' | 'yellow' | 'green' = 'green';

  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];

  private highwayMat: THREE.MeshStandardMaterial;
  private highwayWetMat: THREE.MeshStandardMaterial;
  private cityRoadMat: THREE.MeshStandardMaterial;
  private villageRoadMat: THREE.MeshStandardMaterial;
  private narrowRoadMat: THREE.MeshStandardMaterial;
  private brickRoadMat: THREE.MeshStandardMaterial;
  private concreteRoadMat: THREE.MeshStandardMaterial;
  private damagedAsphaltMat: THREE.MeshStandardMaterial;
  private coastalRoadMat: THREE.MeshStandardMaterial;
  private haorRoadMat: THREE.MeshStandardMaterial;
  private sandMat: THREE.MeshStandardMaterial;
  private crossRoadMat: THREE.MeshStandardMaterial;
  private bridgeMat: THREE.MeshStandardMaterial;
  private tunnelWallMat: THREE.MeshStandardMaterial;
  private terrainMat: THREE.MeshStandardMaterial;
  private riceFieldMat: THREE.MeshStandardMaterial;
  private waterMat: THREE.MeshPhysicalMaterial;
  private concreteMat: THREE.MeshStandardMaterial;
  private ditchMat: THREE.MeshStandardMaterial;
  private grateMat: THREE.MeshStandardMaterial;
  private steelMat: THREE.MeshStandardMaterial;
  private buildingMat: THREE.MeshStandardMaterial;
  private villageWallMat: THREE.MeshStandardMaterial;
  private roofTileMat: THREE.MeshStandardMaterial;
  private tinMat: THREE.MeshStandardMaterial;
  private trunkMat: THREE.MeshStandardMaterial;
  private palmTrunkMat: THREE.MeshStandardMaterial;
  private palmFrondMat: THREE.MeshStandardMaterial;
  private foliageMat: THREE.MeshStandardMaterial;
  private hillMat: THREE.MeshStandardMaterial;
  private markingMat: THREE.MeshBasicMaterial;
  private shopSignMat: THREE.MeshBasicMaterial;
  private petrolSignMat: THREE.MeshBasicMaterial;
  private tollSignMat: THREE.MeshBasicMaterial;
  private highwaySignMat: THREE.MeshBasicMaterial;
  private weighSignMat: THREE.MeshBasicMaterial;
  private hotelSignMat: THREE.MeshBasicMaterial;
  private coneMat: THREE.MeshStandardMaterial;
  private lampGlowMat: THREE.MeshBasicMaterial;
  private hazardYellowMat: THREE.MeshStandardMaterial;
  private industrialMat: THREE.MeshStandardMaterial;
  private containerMat: THREE.MeshStandardMaterial;
  private containerRedMat: THREE.MeshStandardMaterial;
  private containerTealMat: THREE.MeshStandardMaterial;
  private rockMat: THREE.MeshStandardMaterial;
  private marketAwningMat: THREE.MeshStandardMaterial;
  private gravelMat: THREE.MeshStandardMaterial;
  private glassAccentMat: THREE.MeshStandardMaterial;
  private forestDarkMat: THREE.MeshStandardMaterial;
  private bambooMat: THREE.MeshStandardMaterial;
  private woodMat: THREE.MeshStandardMaterial;
  private creamWallMat: THREE.MeshStandardMaterial;
  private brickWallMat: THREE.MeshStandardMaterial;
  private tankMetalMat: THREE.MeshStandardMaterial;
  private paxShirtMats: THREE.MeshStandardMaterial[];
  private paxPantsMat: THREE.MeshStandardMaterial;
  private paxSkinMat: THREE.MeshStandardMaterial;

  constructor(
    scene: THREE.Scene,
    textures: TextureBundle,
    plan: RoadRoutePlan,
    spline: RouteSpline,
    maxAniso = 4
  ) {
    this.scene = scene;
    this.textures = textures;
    this.plan = plan;
    this.spline = spline;
    this.maxAniso = maxAniso;

    this.highwayMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.asphalt,
        normalMap: textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.55, 0.55),
        roughnessMap: textures.asphaltRoughness,
        roughness: 0.78,
        metalness: 0.06,
      })
    );
    this.highwayWetMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.asphaltWet,
        normalMap: textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.25, 0.25),
        roughnessMap: textures.asphaltWetRoughness,
        roughness: 0.56,
        metalness: 0.28,
        envMapIntensity: 1.5,
      })
    );
    this.cityRoadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.cityAsphalt,
        normalMap: textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.72,
        metalness: 0.08,
      })
    );
    this.villageRoadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.villageAsphalt,
        normalMap: textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.85,
        metalness: 0.03,
      })
    );
    this.narrowRoadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.narrowAsphalt,
        normalMap: textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.65, 0.65),
        roughness: 0.88,
        metalness: 0.02,
      })
    );
    this.brickRoadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.brickRuralRoad,
        roughness: 0.92,
        metalness: 0.01,
      })
    );
    this.concreteRoadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.concreteRuralRoad,
        roughness: 0.84,
        metalness: 0.04,
      })
    );
    this.damagedAsphaltMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.damagedAsphalt,
        normalMap: textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    this.coastalRoadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.coastalRoad,
        normalMap: textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughness: 0.78,
        metalness: 0.04,
      })
    );
    this.haorRoadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.haorRoad,
        roughness: 0.8,
        metalness: 0.05,
      })
    );
    this.sandMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#dfca9a',
        roughness: 0.95,
        metalness: 0.0,
      })
    );
    this.crossRoadMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.crossRoadAsphalt,
        roughness: 0.78,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      })
    );
    this.bridgeMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.bridgeDeck,
        normalMap: textures.asphaltNormal,
        normalScale: new THREE.Vector2(0.35, 0.35),
        roughness: 0.7,
        metalness: 0.1,
      })
    );
    this.tunnelWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.tunnelWall,
        roughness: 0.72,
        metalness: 0.08,
        side: THREE.DoubleSide,
      })
    );
    this.terrainMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.terrain,
        normalMap: textures.terrainNormal,
        normalScale: new THREE.Vector2(0.6, 0.6),
        roughness: 0.92,
        metalness: 0.02,
      })
    );
    this.riceFieldMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.riceField,
        normalMap: textures.terrainNormal,
        normalScale: new THREE.Vector2(0.4, 0.4),
        roughness: 0.68,
        metalness: 0.06,
      })
    );
    this.waterMat = this.trackMat(
      new THREE.MeshPhysicalMaterial({
        map: textures.water,
        normalMap: textures.waterNormal,
        normalScale: new THREE.Vector2(0.5, 0.5),
        roughness: 0.14,
        metalness: 0.18,
        clearcoat: 0.85,
        envMapIntensity: 1.45,
      })
    );
    this.concreteMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        roughness: 0.84,
        metalness: 0.06,
      })
    );
    this.ditchMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#475569',
        roughness: 0.9,
        metalness: 0.08,
      })
    );
    this.grateMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#1e293b',
        roughness: 0.45,
        metalness: 0.75,
      })
    );
    this.steelMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#cbd5e1',
        roughness: 0.3,
        metalness: 0.85,
      })
    );
    this.buildingMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.buildingFacade,
        normalMap: textures.buildingNormal,
        roughness: 0.7,
        metalness: 0.1,
      })
    );
    this.villageWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.villageWall,
        roughness: 0.84,
        metalness: 0.03,
      })
    );
    this.roofTileMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.roofTiles,
        roughness: 0.68,
        metalness: 0.06,
      })
    );
    this.tinMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.5,
        metalness: 0.62,
      })
    );
    this.trunkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#4e3524',
        roughness: 0.94,
      })
    );
    this.palmTrunkMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#6b4f35',
        roughness: 0.92,
      })
    );
    this.palmFrondMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#2d7a2b',
        roughness: 0.72,
        side: THREE.DoubleSide,
      })
    );
    this.foliageMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#256024',
        roughness: 0.84,
      })
    );
    this.hillMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        color: '#284a2a',
        roughness: 0.94,
      })
    );
    this.markingMat = this.trackMat(
      new THREE.MeshBasicMaterial({
        color: '#f8fafc',
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      })
    );
    this.shopSignMat = this.trackMat(new THREE.MeshBasicMaterial({ map: textures.shopSign }));
    this.petrolSignMat = this.trackMat(new THREE.MeshBasicMaterial({ map: textures.petrolSign }));
    this.tollSignMat = this.trackMat(new THREE.MeshBasicMaterial({ map: textures.tollSign }));
    this.highwaySignMat = this.trackMat(new THREE.MeshBasicMaterial({ map: textures.highwaySign }));
    this.weighSignMat = this.trackMat(new THREE.MeshBasicMaterial({ map: textures.weighStationSign }));
    this.hotelSignMat = this.trackMat(new THREE.MeshBasicMaterial({ map: textures.hotelSign }));
    this.coneMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.45 })
    );
    this.lampGlowMat = this.trackMat(new THREE.MeshBasicMaterial({ color: '#fef3c7' }));
    this.hazardYellowMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.45, metalness: 0.2 })
    );
    this.industrialMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.industrialFacade,
        roughness: 0.72,
        metalness: 0.22,
      })
    );
    this.containerMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.containerTex,
        roughness: 0.56,
        metalness: 0.3,
      })
    );
    this.containerRedMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.54, metalness: 0.34 })
    );
    this.containerTealMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#0f766e', roughness: 0.54, metalness: 0.34 })
    );
    this.rockMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.rockCliff,
        normalMap: textures.terrainNormal,
        normalScale: new THREE.Vector2(0.85, 0.85),
        roughness: 0.94,
        metalness: 0.04,
      })
    );
    this.marketAwningMat = this.trackMat(
      new THREE.MeshStandardMaterial({
        map: textures.marketAwning,
        roughness: 0.72,
        metalness: 0.04,
      })
    );
    this.gravelMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.95, metalness: 0.02 })
    );
    this.glassAccentMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#38bdf8', roughness: 0.16, metalness: 0.65 })
    );
    this.forestDarkMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1b4322', roughness: 0.88 })
    );
    this.bambooMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#4d7c0f', roughness: 0.78 })
    );
    this.woodMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.88 })
    );
    this.creamWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.8 })
    );
    this.brickWallMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.86 })
    );
    this.tankMetalMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#d4d4d8', roughness: 0.32, metalness: 0.78 })
    );
    this.paxShirtMats = ['#0ea5e9', '#f59e0b', '#10b981', '#e11d48', '#f8fafc'].map((col) =>
      this.trackMat(new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 }))
    );
    this.paxPantsMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.9 })
    );
    this.paxSkinMat = this.trackMat(
      new THREE.MeshStandardMaterial({ color: '#b47b56', roughness: 0.72 })
    );
  }

  private trackGeo<T extends THREE.BufferGeometry>(g: T): T {
    this.sharedGeos.push(g);
    return g;
  }

  private trackMat<T extends THREE.Material>(m: T): T {
    this.sharedMats.push(m);
    return m;
  }

  private getMaterialForRoad(
    roadType: RoadType,
    roadSurface: RoadSurfaceKind
  ): THREE.MeshStandardMaterial {
    if (this.isWet && (roadType === 'expressway' || roadType === 'highway' || roadType === 'toll_road') && roadSurface === 'asphalt') {
      return this.highwayWetMat;
    }
    if (roadType === 'bridge') return this.bridgeMat;
    if (roadSurface === 'brick_rural') return this.brickRoadMat;
    if (roadSurface === 'concrete_rural') return this.concreteRoadMat;
    if (roadSurface === 'damaged_asphalt') return this.damagedAsphaltMat;
    if (roadSurface === 'coastal_marine') return this.coastalRoadMat;
    if (roadSurface === 'haor_causeway') return this.haorRoadMat;
    switch (roadType) {
      case 'city_road':
      case 'roundabout':
        return this.cityRoadMat;
      case 'village_road':
        return this.villageRoadMat;
      case 'narrow_road':
        return this.narrowRoadMat;
      default:
        return this.highwayMat;
    }
  }

  public setWetRoad(wet: boolean): void {
    if (this.isWet === wet) return;
    this.isWet = wet;
    for (const chunk of this.chunks.values()) {
      chunk.group.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh && obj.name === 'asphalt_road') {
          (obj as THREE.Mesh).material = this.getMaterialForRoad(chunk.roadType, chunk.roadSurface);
        }
      });
    }
  }

  public animateVessels(dt: number, elapsedSec: number): void {
    for (const chunk of this.chunks.values()) {
      for (const v of chunk.riverVessels) {
        v.mesh.position.z = v.baseZ + Math.sin(elapsedSec * 0.18 + v.baseX) * 26 * v.dir;
        v.mesh.position.y = -3.55 + Math.sin(elapsedSec * 1.4 + v.baseZ) * 0.08;
        void dt;
      }
    }
  }

  public setTrafficSignalState(state: 'red' | 'yellow' | 'green'): void {
    if (this.signalState === state) return;
    this.signalState = state;
    for (const chunk of this.chunks.values()) {
      for (const s of chunk.signalMeshes) {
        (s.red.material as THREE.MeshBasicMaterial).color.set(state === 'red' ? '#ef4444' : '#3b1111');
        (s.yellow.material as THREE.MeshBasicMaterial).color.set(state === 'yellow' ? '#facc15' : '#3a2d0a');
        (s.green.material as THREE.MeshBasicMaterial).color.set(state === 'green' ? '#22c55e' : '#0f361e');
      }
    }
  }

  public getDestinationZ(): number {
    return this.plan.destinationChunkIdx * CHUNK_LENGTH + CHUNK_LENGTH * 0.55;
  }

  public getActiveChunkCount(): number {
    return this.chunks.size;
  }

  public getUpcomingLandmarks(busZ: number): {
    tollPlazaAheadM: number | null;
    busStopAheadM: number | null;
    busStopAheadName: string | null;
    marketAheadM: number | null;
    intersectionAheadM: number | null;
    weighStationAheadM: number | null;
    nearbyPetrolPump: boolean;
    trafficSignalAhead: { distM: number; state: 'red' | 'yellow' | 'green' } | null;
  } {
    let tollPlazaAheadM: number | null = null;
    let busStopAheadM: number | null = null;
    let busStopAheadName: string | null = null;
    let marketAheadM: number | null = null;
    let intersectionAheadM: number | null = null;
    let weighStationAheadM: number | null = null;
    let nearbyPetrolPump = false;
    let trafficSignalAhead: { distM: number; state: 'red' | 'yellow' | 'green' } | null = null;

    for (const c of this.chunks.values()) {
      if (c.tollZ !== undefined) {
        const dz = c.tollZ - busZ;
        if (dz > 10 && dz < 190 && (tollPlazaAheadM === null || dz < tollPlazaAheadM)) {
          tollPlazaAheadM = Math.round(dz);
        }
      }
      if (c.stopZ !== undefined) {
        const dz = c.stopZ - busZ;
        if (dz > 8 && dz < 220 && (busStopAheadM === null || dz < busStopAheadM)) {
          busStopAheadM = Math.round(dz);
          busStopAheadName = c.stopName ?? c.locationName;
        }
      }
      if (c.marketZ !== undefined) {
        const dz = c.marketZ - busZ;
        if (dz > 10 && dz < 165 && (marketAheadM === null || dz < marketAheadM)) {
          marketAheadM = Math.round(dz);
        }
      }
      if (c.junctionZ !== undefined) {
        const dz = c.junctionZ - busZ;
        if (dz > 8 && dz < 150 && (intersectionAheadM === null || dz < intersectionAheadM)) {
          intersectionAheadM = Math.round(dz);
        }
      }
      if (c.weighZ !== undefined) {
        const dz = c.weighZ - busZ;
        if (dz > 8 && dz < 200 && (weighStationAheadM === null || dz < weighStationAheadM)) {
          weighStationAheadM = Math.round(dz);
        }
      }
      if (c.petrolZ !== undefined && Math.abs(c.petrolZ - busZ) < 35) {
        nearbyPetrolPump = true;
      }
      if (c.hasTrafficSignal && c.junctionZ !== undefined) {
        const dz = c.junctionZ - busZ;
        if (dz > 6 && dz < 140 && (trafficSignalAhead === null || dz < trafficSignalAhead.distM)) {
          trafficSignalAhead = { distM: Math.round(dz), state: this.signalState };
        }
      }
    }
    return {
      tollPlazaAheadM,
      busStopAheadM,
      busStopAheadName,
      marketAheadM,
      intersectionAheadM,
      weighStationAheadM,
      nearbyPetrolPump,
      trafficSignalAhead,
    };
  }

  public getNearestParkingZone(busZ: number): ParkingZoneInfo | null {
    let best: ParkingZoneInfo | null = null;
    let bestDist = Infinity;
    for (const c of this.chunks.values()) {
      if (!c.parkingZone) continue;
      const d = Math.abs(c.parkingZone.z - busZ);
      if (d < 85 && d < bestDist) {
        bestDist = d;
        best = c.parkingZone;
      }
    }
    return best;
  }

  public consumeWaitingPassengerAt(busZ: number): THREE.Vector3 | null {
    for (const c of this.chunks.values()) {
      if (c.stopZ === undefined || Math.abs(c.stopZ - busZ) > 30) continue;
      const person = c.waitingPassengers.find((p) => p.visible);
      if (person) {
        person.updateWorldMatrix(true, false);
        const wp = new THREE.Vector3();
        person.getWorldPosition(wp);
        person.visible = false;
        return wp;
      }
    }
    return null;
  }

  public getNearbyColliders(worldZ: number, radiusM = 20): WorldCollider[] {
    const res: WorldCollider[] = [];
    for (const c of this.chunks.values()) {
      const chunkMinZ = c.index * CHUNK_LENGTH;
      const chunkMaxZ = chunkMinZ + CHUNK_LENGTH;
      if (chunkMaxZ < worldZ - radiusM || chunkMinZ > worldZ + radiusM) continue;
      for (const col of c.colliders) {
        if (Math.abs(col.z - worldZ) <= radiusM + col.halfL) {
          if (col.mesh && !col.mesh.visible) continue;
          res.push(col);
        }
      }
    }
    return res;
  }

  public update(busZ: number, activeEvent: RoadEventType | null): WorldChunk | null {
    const currentIdx = Math.floor(busZ / CHUNK_LENGTH);
    const keepBehind = 2;
    const keepAhead = 5;

    const minChunk = Math.max(-1, currentIdx - keepBehind);
    const maxChunk = Math.min(this.plan.totalChunks + 2, currentIdx + keepAhead);

    for (let i = minChunk; i <= maxChunk; i++) {
      if (!this.chunks.has(i)) {
        const chunk = this.buildChunk(i, activeEvent);
        this.chunks.set(i, chunk);
        this.scene.add(chunk.group);
      }
    }

    for (const [idx, chunk] of this.chunks.entries()) {
      if (idx < minChunk || idx > maxChunk) {
        this.scene.remove(chunk.group);
        chunk.disposableGeos.forEach((g) => g.dispose());
        chunk.disposableMats.forEach((m) => m.dispose());
        chunk.disposableTexs.forEach((t) => t.dispose());
        this.chunks.delete(idx);
      }
    }

    return this.chunks.get(currentIdx) ?? null;
  }

  /**
   * Mathematically vertex-stitched BufferGeometry strip spanning localZ = 0..CHUNK_LENGTH.
   * Boundary vertices at localZ = 0 and localZ = CHUNK_LENGTH match adjacent chunks identically.
   */
  private buildStitchedRoadStrip(
    zStart: number,
    slices: number,
    yOffset = 0,
    widthMultiplier = 1.0,
    extraHalfWidth = 0
  ): THREE.BufferGeometry {
    const sliceLen = CHUNK_LENGTH / slices;
    const vertCount = (slices + 1) * 2;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let s = 0; s <= slices; s++) {
      const localZ = s * sliceLen;
      const worldZ = zStart + localZ;
      const sample = this.spline.sampleAt(worldZ);
      const hw = sample.halfWidth * widthMultiplier + extraHalfWidth;
      const px = Math.cos(sample.tangentAngle);
      const pz = -Math.sin(sample.tangentAngle);

      const lx = sample.centerX - px * hw;
      const lz = localZ - pz * hw;
      const rx = sample.centerX + px * hw;
      const rz = localZ + pz * hw;
      const y = sample.elevationY + yOffset;

      const vIdx = s * 2;
      positions[vIdx * 3] = lx;
      positions[vIdx * 3 + 1] = y;
      positions[vIdx * 3 + 2] = lz;

      positions[(vIdx + 1) * 3] = rx;
      positions[(vIdx + 1) * 3 + 1] = y;
      positions[(vIdx + 1) * 3 + 2] = rz;

      const vCoord = worldZ / 36;
      uvs[vIdx * 2] = 0;
      uvs[vIdx * 2 + 1] = vCoord;
      uvs[(vIdx + 1) * 2] = 1;
      uvs[(vIdx + 1) * 2 + 1] = vCoord;

      if (s < slices) {
        const a = vIdx;
        const b = vIdx + 1;
        const c = vIdx + 2;
        const d = vIdx + 3;
        indices.push(a, c, b);
        indices.push(b, c, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /**
   * Contoured roadside terrain ribbon stitched cleanly to the road elevation along inner edge
   * with a recessed drainage swale and smoothly blended rolling hills out to ±260m.
   */
  private buildStitchedTerrainWing(
    zStart: number,
    slices: number,
    side: -1 | 1
  ): THREE.BufferGeometry {
    const offsets = [0.2, 2.5, 5.2, 30, 98, 250];
    const cols = offsets.length;
    const vertCount = (slices + 1) * cols;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let s = 0; s <= slices; s++) {
      const localZ = (s / slices) * CHUNK_LENGTH;
      const worldZ = zStart + localZ;
      const sample = this.spline.sampleAt(worldZ);
      const px = Math.cos(sample.tangentAngle);
      const pz = -Math.sin(sample.tangentAngle);
      const hillGain = 2.0 + sample.hillIntensity * 12.5;

      for (let c = 0; c < cols; c++) {
        const off = offsets[c];
        const lat = side * (sample.halfWidth + off);
        const vx = sample.centerX + px * lat;
        const vz = localZ + pz * lat;

        // Profile: flush road shoulder -> recessed roadside drainage ditch -> smoothly blended ridges
        let vy = sample.elevationY - 0.06;
        if (c === 1) {
          vy = sample.elevationY - 0.38;
        } else if (c === 2) {
          vy = sample.elevationY - 0.04;
        } else if (c === 3) {
          vy = sample.elevationY * 0.72 - 0.08 + sample.hillIntensity * 1.4;
        } else if (c >= 4) {
          const ridge =
            (0.5 + 0.5 * Math.sin(worldZ * 0.018 + side * 1.4)) *
            (c === 5 ? hillGain : hillGain * 0.44);
          vy = Math.max(-0.2, sample.elevationY * 0.38 + ridge);
        }

        const idx = s * cols + c;
        positions[idx * 3] = vx;
        positions[idx * 3 + 1] = vy;
        positions[idx * 3 + 2] = vz;

        uvs[idx * 2] = (off / 250) * 6;
        uvs[idx * 2 + 1] = worldZ / 30;
      }

      if (s < slices) {
        for (let c = 0; c < cols - 1; c++) {
          const a = s * cols + c;
          const b = a + 1;
          const d = (s + 1) * cols + c;
          const e = d + 1;
          if (side === 1) {
            indices.push(a, d, b, b, d, e);
          } else {
            indices.push(a, b, d, b, e, d);
          }
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /** Continuous raised curb / sidewalk / parapet / drainage channel along left or right edge */
  private buildStitchedEdgeStrip(
    zStart: number,
    slices: number,
    side: -1 | 1,
    offsetFromEdge: number,
    stripWidth: number,
    height: number,
    baseYOffset: number
  ): THREE.BufferGeometry {
    const sliceLen = CHUNK_LENGTH / slices;
    const vertCount = (slices + 1) * 4;
    const positions = new Float32Array(vertCount * 3);
    const indices: number[] = [];

    for (let s = 0; s <= slices; s++) {
      const localZ = s * sliceLen;
      const worldZ = zStart + localZ;
      const sample = this.spline.sampleAt(worldZ);
      const px = Math.cos(sample.tangentAngle);
      const pz = -Math.sin(sample.tangentAngle);

      const dInner = side * (sample.halfWidth + offsetFromEdge);
      const dOuter = side * (sample.halfWidth + offsetFromEdge + stripWidth);
      const dLow = Math.min(dInner, dOuter);
      const dHigh = Math.max(dInner, dOuter);

      const yBot = sample.elevationY + baseYOffset;
      const yTop = yBot + height;

      const base = s * 4;
      positions[base * 3] = sample.centerX + px * dLow;
      positions[base * 3 + 1] = yBot;
      positions[base * 3 + 2] = localZ + pz * dLow;

      positions[(base + 1) * 3] = sample.centerX + px * dLow;
      positions[(base + 1) * 3 + 1] = yTop;
      positions[(base + 1) * 3 + 2] = localZ + pz * dLow;

      positions[(base + 2) * 3] = sample.centerX + px * dHigh;
      positions[(base + 2) * 3 + 1] = yTop;
      positions[(base + 2) * 3 + 2] = localZ + pz * dHigh;

      positions[(base + 3) * 3] = sample.centerX + px * dHigh;
      positions[(base + 3) * 3 + 1] = yBot;
      positions[(base + 3) * 3 + 2] = localZ + pz * dHigh;

      if (s < slices) {
        const n = base + 4;
        indices.push(base + 1, n + 1, base + 2, base + 2, n + 1, n + 2);
        indices.push(base, n, base + 1, base + 1, n, n + 1);
        indices.push(base + 2, n + 2, base + 3, base + 3, n + 2, n + 3);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  /** Continuous horseshoe concrete tunnel arch stitched smoothly along RouteSpline */
  private buildStitchedTunnelArch(zStart: number, slices: number): THREE.BufferGeometry {
    const arcSteps = 10;
    const cols = arcSteps + 1;
    const vertCount = (slices + 1) * cols;
    const positions = new Float32Array(vertCount * 3);
    const uvs = new Float32Array(vertCount * 2);
    const indices: number[] = [];

    for (let s = 0; s <= slices; s++) {
      const localZ = (s / slices) * CHUNK_LENGTH;
      const worldZ = zStart + localZ;
      const sample = this.spline.sampleAt(worldZ);
      const px = Math.cos(sample.tangentAngle);
      const pz = -Math.sin(sample.tangentAngle);
      const radiusX = sample.halfWidth + 0.95;
      const archH = 7.8;

      for (let a = 0; a <= arcSteps; a++) {
        const theta = (a / arcSteps) * Math.PI; // 0 (right base) .. PI (left base)
        const lat = Math.cos(theta) * radiusX;
        const vy = sample.elevationY - 0.1 + Math.sin(theta) * archH;

        const idx = s * cols + a;
        positions[idx * 3] = sample.centerX + px * lat;
        positions[idx * 3 + 1] = vy;
        positions[idx * 3 + 2] = localZ + pz * lat;

        uvs[idx * 2] = a / arcSteps;
        uvs[idx * 2 + 1] = worldZ / 18;
      }

      if (s < slices) {
        for (let a = 0; a < arcSteps; a++) {
          const i0 = s * cols + a;
          const i1 = i0 + 1;
          const i2 = (s + 1) * cols + a;
          const i3 = i2 + 1;
          indices.push(i0, i1, i2, i1, i3, i2);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  private buildChunk(idx: number, activeEvent: RoadEventType | null): WorldChunk {
    const group = new THREE.Group();
    const zStart = idx * CHUNK_LENGTH;
    group.position.set(0, 0, zStart);

    const seg = getSegmentForChunk(this.plan, Math.max(0, idx));
    const roadType = seg.roadType;
    const roadSurface = seg.roadSurface ?? 'asphalt';
    const biome: BiomeType = seg.biome;
    const env: EnvironmentZone = seg.environment;
    const isFirstChunkOfSeg = idx === seg.chunkStart;
    const isMidSegChunk = idx === Math.floor((seg.chunkStart + seg.chunkEnd) / 2);

    const disposableGeos: THREE.BufferGeometry[] = [];
    const disposableMats: THREE.Material[] = [];
    const disposableTexs: THREE.Texture[] = [];
    const signalMeshes: SignalMeshSet[] = [];
    const riverVessels: RiverVesselActor[] = [];

    let stopZ: number | undefined;
    let stopName: string | undefined;
    let parkingZone: ParkingZoneInfo | undefined;
    const waitingPassengers: THREE.Group[] = [];
    const colliders: WorldCollider[] = [];
    let tollZ: number | undefined;
    let petrolZ: number | undefined;
    let junctionZ: number | undefined;
    let marketZ: number | undefined;
    let weighZ: number | undefined;
    let hasTrafficSignal = false;

    const slices = 20;
    const midWorldZ = zStart + CHUNK_LENGTH * 0.5;
    const midSample = this.spline.sampleAt(midWorldZ);

    // 1. Continuous Vertex-Stitched Road Surface (for Ferry Ghat chunk, shorten road strip to meet pontoon at z=34)
    const isFerryGhatChunk = Boolean(seg.ferryCrossing && isMidSegChunk);
    const roadGeo = this.buildStitchedRoadStrip(zStart, slices, 0, 1.0, 0);
    disposableGeos.push(roadGeo);
    const roadMesh = new THREE.Mesh(roadGeo, this.getMaterialForRoad(roadType, roadSurface));
    roadMesh.name = 'asphalt_road';
    roadMesh.receiveShadow = true;
    if (isFerryGhatChunk) {
      // Keep approach road visible up to pontoon dock; ferry water channel renders cleanly above/around it
      roadMesh.visible = false;
      const approachGeo = this.buildStitchedRoadStrip(zStart, 8, 0.02, 1.0, 0);
      // Scale approach road down into first 38m leading onto the Ro-Ro Ferry Pontoon
      approachGeo.scale(1, 1, 0.42);
      disposableGeos.push(approachGeo);
      const appMesh = new THREE.Mesh(approachGeo, this.getMaterialForRoad(roadType, roadSurface));
      appMesh.receiveShadow = true;
      group.add(appMesh);
    }
    group.add(roadMesh);

    // 2. Ground Terrain, 13 Iconic Mega Bridges, Ferry Ghats, Tunnels, Sidewalks & Drainage
    if (isFerryGhatChunk && seg.ferryCrossing) {
      buildFerryGhatChunk(
        group,
        this.spline,
        idx,
        zStart,
        seg.ferryCrossing,
        this.textures,
        this.waterMat,
        disposableGeos,
        disposableMats
      );
    } else if (roadType === 'bridge') {
      for (let bz = 10; bz < CHUNK_LENGTH; bz += 14) {
        const s = this.spline.sampleAt(zStart + bz);
        for (const side of [-1, 1] as const) {
          colliders.push({
            x: s.centerX + side * (s.halfWidth + 0.35),
            z: zStart + bz,
            halfW: 0.35,
            halfL: 7.0,
            kind: 'barrier',
            label: 'Bridge Guardrail',
          });
        }
      }
      const bridgeRes = buildMegaBridgeChunk(
        group,
        this.spline,
        idx,
        zStart,
        seg.bridgeId ?? 'generic',
        this.waterMat,
        disposableGeos,
        this.maxAniso
      );
      riverVessels.push(...bridgeRes.riverVessels);
    } else {
      // Contoured Roadside Terrain Wings (watertight & smoothly blended across all environments)
      for (const side of [-1, 1] as const) {
        const wingGeo = this.buildStitchedTerrainWing(zStart, slices, side);
        disposableGeos.push(wingGeo);
        const wingMesh = new THREE.Mesh(wingGeo, this.terrainMat);
        wingMesh.receiveShadow = true;
        group.add(wingMesh);
      }

      if (roadType === 'tunnel') {
        // Stitched Concrete Horseshoe Mountain Tunnel Vault + Ceiling LEDs + Safety Sidewalks
        const archGeo = this.buildStitchedTunnelArch(zStart, slices);
        disposableGeos.push(archGeo);
        group.add(new THREE.Mesh(archGeo, this.tunnelWallMat));

        for (const side of [-1, 1] as const) {
          const walkGeo = this.buildStitchedEdgeStrip(zStart, slices, side, -0.5, 0.9, 0.45, 0);
          disposableGeos.push(walkGeo);
          group.add(new THREE.Mesh(walkGeo, this.concreteMat));
        }

        // Dual emissive tunnel ceiling LED strips & wide portal frames
        for (let lz = 8; lz < CHUNK_LENGTH; lz += 14) {
          const s = this.spline.sampleAt(zStart + lz);
          for (const side of [-1, 1]) {
            const led = new THREE.Mesh(
              this.trackGeo(new THREE.BoxGeometry(1.5, 0.14, 2.4)),
              this.lampGlowMat
            );
            led.position.set(s.centerX + side * 3.8, s.elevationY + 7.15, lz);
            led.rotation.y = s.tangentAngle;
            group.add(led);
          }
        }

        if (isFirstChunkOfSeg) {
          const ps = this.spline.sampleAt(zStart + 2);
          const portal = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(ps.halfWidth * 2 + 8.5, 9.6, 2.6)),
            this.concreteMat
          );
          portal.position.set(ps.centerX, ps.elevationY + 7.8, 2);
          portal.rotation.y = ps.tangentAngle;
          group.add(portal);
        }
      } else if (roadType === 'flyover') {
        const lowerGeo = this.buildStitchedRoadStrip(zStart, 10, 0.01, 1.0, 0.4);
        disposableGeos.push(lowerGeo);
        group.add(new THREE.Mesh(lowerGeo, this.cityRoadMat));

        const deckBottomGeo = this.buildStitchedRoadStrip(zStart, slices, -0.7, 1.0, 0.45);
        disposableGeos.push(deckBottomGeo);
        group.add(new THREE.Mesh(deckBottomGeo, this.concreteMat));

        for (const side of [-1, 1] as const) {
          const paraGeo = this.buildStitchedEdgeStrip(zStart, slices, side, 0.05, 0.45, 1.08, -0.1);
          disposableGeos.push(paraGeo);
          group.add(new THREE.Mesh(paraGeo, this.concreteMat));
        }

        for (const pz of [25, 55, 85]) {
          const s = this.spline.sampleAt(zStart + pz);
          if (s.elevationY > 1.4) {
            const pier = new THREE.Mesh(
              this.trackGeo(new THREE.CylinderGeometry(1.25, 1.55, s.elevationY + 0.2, 10)),
              this.concreteMat
            );
            pier.position.set(s.centerX, s.elevationY * 0.5 - 0.1, pz);
            group.add(pier);
          }
        }
      } else if (roadType === 'city_road' || roadType === 'roundabout') {
        // Raised Concrete Sidewalks + Recessed Drainage Gutter + Storm Drain Grates
        for (const side of [-1, 1] as const) {
          const curbGeo = this.buildStitchedEdgeStrip(zStart, slices, side, 0.25, 2.9, 0.24, -0.04);
          disposableGeos.push(curbGeo);
          group.add(new THREE.Mesh(curbGeo, this.concreteMat));

          const drainGeo = this.buildStitchedEdgeStrip(zStart, slices, side, 0.0, 0.3, 0.06, -0.06);
          disposableGeos.push(drainGeo);
          group.add(new THREE.Mesh(drainGeo, this.ditchMat));

          for (let gz = 14; gz < CHUNK_LENGTH; gz += 18) {
            const gs = this.spline.sampleAt(zStart + gz);
            const grate = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.34, 0.04, 0.9)), this.grateMat);
            grate.position.set(
              gs.centerX + side * (gs.halfWidth + 0.15),
              gs.elevationY + 0.015,
              gz
            );
            grate.rotation.y = gs.tangentAngle;
            group.add(grate);
          }
        }
      } else if (roadType === 'expressway' || roadType === 'highway') {
        // Paved Roadside Shoulders + Divided Multi-Lane Median + Steel Guardrails
        for (const side of [-1, 1] as const) {
          const shoulderGeo = this.buildStitchedEdgeStrip(zStart, slices, side, 0.0, 2.2, 0.04, -0.02);
          disposableGeos.push(shoulderGeo);
          group.add(new THREE.Mesh(shoulderGeo, this.gravelMat));

          const guardGeo = this.buildStitchedEdgeStrip(zStart, slices, side, 2.2, 0.15, 0.62, 0.12);
          disposableGeos.push(guardGeo);
          group.add(new THREE.Mesh(guardGeo, this.steelMat));
        }
        for (let gz = 10; gz < CHUNK_LENGTH; gz += 16) {
          const gs = this.spline.sampleAt(zStart + gz);
          for (const side of [-1, 1] as const) {
            colliders.push({
              x: gs.centerX + side * (gs.halfWidth + 2.28),
              z: zStart + gz,
              halfW: 0.2,
              halfL: 8.0,
              kind: 'barrier',
              label: 'Highway Guardrail',
            });
          }
        }

        const hasJunctionHere = seg.hasJunction && isFirstChunkOfSeg;
        const medGeo = this.trackGeo(new THREE.BoxGeometry(0.52, 0.56, 9.6));
        for (let s = 0; s < 10; s++) {
          const localZ = s * 10 + 5;
          if (hasJunctionHere && Math.abs(localZ - 50) < 18) continue;
          const sample = this.spline.sampleAt(zStart + localZ);
          if (sample.halfWidth < 5.0) continue;
          const med = new THREE.Mesh(medGeo, this.concreteMat);
          med.position.set(sample.centerX, sample.elevationY + 0.28, localZ);
          med.rotation.y = sample.tangentAngle;
          med.castShadow = true;
          group.add(med);
          colliders.push({
            x: sample.centerX,
            z: zStart + localZ,
            halfW: 0.34,
            halfL: 4.8,
            kind: 'barrier',
            label: 'Highway Divider',
          });
        }
      } else {
        // Wide Road Shoulders for Village, Hill/Forest & Toll approaches
        for (const side of [-1, 1] as const) {
          const shoulderW = roadType === 'narrow_road' ? 1.5 : 2.1;
          const shoulderGeo = this.buildStitchedEdgeStrip(zStart, slices, side, 0.0, shoulderW, 0.035, -0.02);
          disposableGeos.push(shoulderGeo);
          group.add(new THREE.Mesh(shoulderGeo, this.gravelMat));
        }
      }

      // Realistic Wide Roundabout Central Landscaped Island + Radial Cross-Roads
      if (roadType === 'roundabout' && isFirstChunkOfSeg) {
        const rz = CHUNK_LENGTH * 0.5;
        const rs = this.spline.sampleAt(zStart + rz);
        junctionZ = zStart + rz;

        const crossRoad = new THREE.Mesh(
          this.trackGeo(new THREE.PlaneGeometry(180, 18.0)),
          this.crossRoadMat
        );
        crossRoad.rotation.order = 'YXZ';
        crossRoad.rotation.y = rs.tangentAngle;
        crossRoad.rotation.x = -Math.PI / 2;
        crossRoad.position.set(rs.centerX, rs.elevationY + 0.016, rz);
        crossRoad.receiveShadow = true;
        group.add(crossRoad);

        // Central Landscaped Roundabout Island (r = 5.4m inside halfWidth 18.6m -> 13m multi-lane loop!)
        const islandCurb = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(5.2, 5.6, 0.34, 28)),
          this.concreteMat
        );
        islandCurb.position.set(rs.centerX, rs.elevationY + 0.17, rz);
        islandCurb.receiveShadow = true;
        const islandLawn = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(4.85, 4.95, 0.38, 28)),
          this.foliageMat
        );
        islandLawn.position.set(rs.centerX, rs.elevationY + 0.2, rz);
        const monument = new THREE.Mesh(
          this.trackGeo(new THREE.CylinderGeometry(0.55, 1.05, 5.2, 8)),
          this.steelMat
        );
        monument.position.set(rs.centerX, rs.elevationY + 2.8, rz);
        monument.castShadow = true;
        const monumentRing = new THREE.Mesh(
          this.trackGeo(new THREE.TorusGeometry(1.3, 0.14, 8, 24)),
          this.hazardYellowMat
        );
        monumentRing.position.set(rs.centerX, rs.elevationY + 5.2, rz);
        group.add(islandCurb, islandLawn, monument, monumentRing);
      }

      // Flooded monsoon section
      if (activeEvent === 'flooded_road' && idx % 2 === 0 && roadType !== 'tunnel') {
        const floodGeo = this.buildStitchedRoadStrip(zStart, 10, 0.04, 0.96, 0);
        disposableGeos.push(floodGeo);
        const flood = new THREE.Mesh(floodGeo, this.waterMat);
        flood.name = 'flood_water';
        group.add(flood);
      }

      // Skip outdoor scenery props inside covered tunnel bore
      if (roadType !== 'tunnel') {
        // Distant Mountain Silhouettes (for scenic horizon depth across hills, forests & coastal passes)
        if (env === 'mountain_hills' || biome === 'tea_hills' || biome === 'coastal_bay' || idx % 2 === 0) {
          for (const side of [-1, 1]) {
            const mh = env === 'mountain_hills' ? 42 : biome === 'tea_hills' ? 30 : 18;
            const hill = new THREE.Mesh(
              this.trackGeo(new THREE.ConeGeometry(48, mh, 7)),
              env === 'mountain_hills' ? this.rockMat : this.hillMat
            );
            hill.position.set(midSample.centerX + side * 136, mh * 0.4, CHUNK_LENGTH * 0.5);
            group.add(hill);
          }
        }
        if (biome === 'coastal_bay' || env === 'riverside_highway') {
          const sea = new THREE.Mesh(
            this.trackGeo(new THREE.PlaneGeometry(185, CHUNK_LENGTH + 4)),
            this.waterMat
          );
          sea.rotation.x = -Math.PI / 2;
          sea.position.set(
            midSample.centerX + (env === 'riverside_highway' ? midSample.halfWidth + 98 : 138),
            Math.min(-0.08, midSample.elevationY - 0.14),
            CHUNK_LENGTH / 2
          );
          group.add(sea);
        }

        // InstancedMesh Tropical Coconut Palms + Broad-Canopy Rainforest / Forest Trees
        const treeCount =
          env === 'forest_road'
            ? 32
            : env === 'rice_countryside' || env === 'mountain_hills'
              ? 18
              : env === 'industrial_zone'
                ? 5
                : roadType === 'city_road' || roadType === 'roundabout'
                  ? 8
                  : 15;
        const palmFrac = env === 'forest_road' ? 0.18 : env === 'mountain_hills' ? 0.25 : 0.55;
        const palmCount = Math.max(1, Math.ceil(treeCount * palmFrac));
        const canopyCount = Math.max(1, treeCount - palmCount);

        const palmTrunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.14, 0.28, 7.6, 7));
        const frondGeo = this.trackGeo(new THREE.PlaneGeometry(3.4, 0.85));
        const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, this.palmTrunkMat, palmCount);
        const palmFronds = new THREE.InstancedMesh(frondGeo, this.palmFrondMat, palmCount * 4);
        palmTrunks.castShadow = true;

        const treeTrunkGeo = this.trackGeo(new THREE.CylinderGeometry(0.22, 0.4, 4.8, 7));
        const crownGeo = this.trackGeo(new THREE.DodecahedronGeometry(2.75, 1));
        const treeTrunks = new THREE.InstancedMesh(treeTrunkGeo, this.trunkMat, canopyCount);
        const treeCrowns = new THREE.InstancedMesh(
          crownGeo,
          env === 'forest_road' ? this.forestDarkMat : this.foliageMat,
          canopyCount
        );
        treeTrunks.castShadow = true;
        treeCrowns.castShadow = true;

        const dummy = new THREE.Object3D();
        const tint = new THREE.Color();
        let pIdx = 0;
        let cIdx = 0;

        for (let t = 0; t < treeCount; t++) {
          const tz = 5 + (t / treeCount) * (CHUNK_LENGTH - 10);
          let side: -1 | 1 = t % 2 === 0 ? -1 : 1;
          if (env === 'riverside_highway') side = -1; // keep right river vista unobstructed
          const s = this.spline.sampleAt(zStart + tz);
          const minMargin =
            env === 'forest_road'
              ? 4.4
              : roadType === 'narrow_road'
                ? 4.8
                : roadType === 'village_road'
                  ? 5.6
                  : 7.4;
          const depthSpread = env === 'forest_road' ? 24 : 15;
          const tx = s.centerX + side * (s.halfWidth + minMargin + ((idx * 13 + t * 7) % depthSpread));
          const baseGroundY = Math.max(-0.1, s.elevationY * 0.85);
          const sc = (env === 'forest_road' ? 1.05 : 0.85) + ((t * 17) % 30) / 100;
          if (Math.abs(tx - s.centerX) <= s.halfWidth + 7.2) {
            colliders.push({
              x: tx,
              z: zStart + tz,
              halfW: 0.42 * sc,
              halfL: 0.42 * sc,
              kind: 'tree',
              label: 'Roadside Tree',
            });
          }

          if (pIdx < palmCount && (t % 2 === 0 || cIdx >= canopyCount)) {
            const lean = side * 0.1;
            dummy.position.set(tx, baseGroundY + 3.7 * sc, tz);
            dummy.scale.set(sc, sc, sc);
            dummy.rotation.set(0, t * 0.8, lean);
            dummy.updateMatrix();
            palmTrunks.setMatrixAt(pIdx, dummy.matrix);

            for (let f = 0; f < 4; f++) {
              const yaw = f * (Math.PI / 2) + t * 0.5;
              dummy.position.set(
                tx - Math.sin(lean) * 1.4 + Math.cos(yaw) * 1.15 * sc,
                baseGroundY + 7.2 * sc,
                tz + Math.sin(yaw) * 1.15 * sc
              );
              dummy.scale.set(sc, sc, sc);
              dummy.rotation.set(0.45, yaw, 0.35);
              dummy.updateMatrix();
              palmFronds.setMatrixAt(pIdx * 4 + f, dummy.matrix);
              tint.setHSL(0.28 + ((f + t) % 3) * 0.02, 0.52, 0.32 + (f % 2) * 0.05);
              palmFronds.setColorAt(pIdx * 4 + f, tint);
            }
            pIdx++;
          } else if (cIdx < canopyCount) {
            dummy.position.set(tx, baseGroundY + 2.2 * sc, tz);
            dummy.scale.set(sc, sc, sc);
            dummy.rotation.set(0, t * 0.7, 0);
            dummy.updateMatrix();
            treeTrunks.setMatrixAt(cIdx, dummy.matrix);

            dummy.position.set(tx, baseGroundY + 5.1 * sc, tz);
            dummy.scale.set(sc * 1.22, sc * 0.95, sc * 1.22);
            dummy.updateMatrix();
            treeCrowns.setMatrixAt(cIdx, dummy.matrix);

            tint.setHSL(0.31 + ((t % 4) - 2) * 0.02, 0.48, 0.26 + (t % 3) * 0.05);
            treeCrowns.setColorAt(cIdx, tint);
            cIdx++;
          }
        }
        palmTrunks.computeBoundingSphere();
        palmFronds.computeBoundingSphere();
        if (palmFronds.instanceColor) palmFronds.instanceColor.needsUpdate = true;
        treeTrunks.computeBoundingSphere();
        treeCrowns.computeBoundingSphere();
        if (treeCrowns.instanceColor) treeCrowns.instanceColor.needsUpdate = true;
        group.add(palmTrunks, palmFronds, treeTrunks, treeCrowns);

        // Streetlights on city, expressway, toll, flyover, roundabout
        if (
          roadType === 'city_road' ||
          roadType === 'expressway' ||
          roadType === 'toll_road' ||
          roadType === 'flyover' ||
          roadType === 'roundabout'
        ) {
          for (let lz = 18; lz < CHUNK_LENGTH; lz += 32) {
            const s = this.spline.sampleAt(zStart + lz);
            const px = s.centerX - s.halfWidth - 1.15;
            const pole = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.1, 0.15, 7.6, 8)), this.steelMat);
            pole.position.set(px, s.elevationY + 3.8, lz);
            const arm = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.2, 0.12, 0.12)), this.steelMat);
            arm.position.set(px + 1.0, s.elevationY + 7.5, lz);
            const lamp = new THREE.Mesh(
              this.trackGeo(new THREE.BoxGeometry(0.6, 0.16, 0.32)),
              this.lampGlowMat
            );
            lamp.position.set(px + 1.9, s.elevationY + 7.4, lz);
            group.add(pole, arm, lamp);
            colliders.push({
              x: px,
              z: zStart + lz,
              halfW: 0.28,
              halfL: 0.28,
              kind: 'pole',
              label: 'Electric Light Pole',
            });
          }
        }

        // 3. Intersections, Cross-Roads & Live Traffic Signals
        if (seg.hasJunction && isFirstChunkOfSeg && roadType !== 'toll_road' && roadType !== 'roundabout') {
          const jz = CHUNK_LENGTH * 0.5;
          const js = this.spline.sampleAt(zStart + jz);
          if (js.elevationY < 0.8) {
            junctionZ = zStart + jz;

            const crossW = roadType === 'narrow_road' ? 10.2 : 16.4;
            const crossRoad = new THREE.Mesh(
              this.trackGeo(new THREE.PlaneGeometry(165, crossW)),
              this.crossRoadMat
            );
            crossRoad.rotation.order = 'YXZ';
            crossRoad.rotation.y = js.tangentAngle;
            crossRoad.rotation.x = -Math.PI / 2;
            crossRoad.position.set(js.centerX, js.elevationY + 0.018, jz);
            crossRoad.receiveShadow = true;
            group.add(crossRoad);

            for (let sx = -js.halfWidth + 1.2; sx <= js.halfWidth - 1.2; sx += 1.65) {
              const stripe = new THREE.Mesh(
                this.trackGeo(new THREE.PlaneGeometry(0.7, 3.0)),
                this.markingMat
              );
              stripe.rotation.order = 'YXZ';
              stripe.rotation.y = js.tangentAngle;
              stripe.rotation.x = -Math.PI / 2;
              stripe.position.set(
                js.centerX + Math.cos(js.tangentAngle) * sx - Math.sin(js.tangentAngle) * (crossW * 0.5 + 1.8),
                js.elevationY + 0.028,
                jz - Math.sin(js.tangentAngle) * sx - Math.cos(js.tangentAngle) * (crossW * 0.5 + 1.8)
              );
              group.add(stripe);
            }

            if (seg.hasTrafficSignal) {
              hasTrafficSignal = true;
              const sigZ = jz - crossW * 0.5 - 2.6;
              const ss = this.spline.sampleAt(zStart + sigZ);
              const postX = ss.centerX - ss.halfWidth - 1.1;
              const mast = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.16, 0.22, 7.2, 8)), this.steelMat);
              mast.position.set(postX, ss.elevationY + 3.6, sigZ);
              const armLen = ss.halfWidth + 2.4;
              const arm = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(armLen, 0.24, 0.24)), this.steelMat);
              arm.position.set(postX + armLen * 0.5, ss.elevationY + 6.9, sigZ);
              const headX = ss.centerX - ss.halfWidth * 0.42;
              const box = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.95, 0.8, 0.5)), this.tinMat);
              box.position.set(headX, ss.elevationY + 6.8, sigZ);
              group.add(mast, arm, box);

              const makeBulb = (ox: number, col: string) => {
                const bMat = new THREE.MeshBasicMaterial({ color: col });
                disposableMats.push(bMat);
                const bulb = new THREE.Mesh(this.trackGeo(new THREE.SphereGeometry(0.2, 10, 10)), bMat);
                bulb.position.set(headX + ox, ss.elevationY + 6.8, sigZ - 0.28);
                group.add(bulb);
                return bulb;
              };
              signalMeshes.push({
                red: makeBulb(-0.58, this.signalState === 'red' ? '#ef4444' : '#3b1111'),
                yellow: makeBulb(0, this.signalState === 'yellow' ? '#facc15' : '#3a2d0a'),
                green: makeBulb(0.58, this.signalState === 'green' ? '#22c55e' : '#0f361e'),
              });
            }
          }
        }

        // 4. Dynamic Highway Directional Gantry / Curve Warning & Route Signboards
        if (isFirstChunkOfSeg && idx >= 0) {
          const signZ = CHUNK_LENGTH * 0.22;
          const ss = this.spline.sampleAt(zStart + signZ);
          const signTex = createDirectionalSignTexture(
            seg.roadCode,
            seg.locationName,
            seg.nextLandmark,
            this.maxAniso
          );
          const signMat = new THREE.MeshBasicMaterial({ map: signTex });
          disposableTexs.push(signTex);
          disposableMats.push(signMat);

          if (roadType === 'highway' || roadType === 'expressway' || roadType === 'city_road') {
            for (const side of [-1, 1]) {
              const leg = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.56, 8.2, 0.56)), this.steelMat);
              leg.position.set(ss.centerX + side * (ss.halfWidth + 1.1), ss.elevationY + 4.1, signZ);
              group.add(leg);
            }
            const boardW = Math.max(13.2, ss.halfWidth * 1.15);
            const board = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(boardW, 2.7, 0.34)), signMat);
            board.position.set(ss.centerX, ss.elevationY + 7.2, signZ);
            board.rotation.y = ss.tangentAngle + Math.PI;
            group.add(board);
          } else {
            const post = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.09, 0.11, 4.4, 6)), this.steelMat);
            post.position.set(ss.centerX - ss.halfWidth - 1.3, ss.elevationY + 2.2, signZ);
            const board = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.4, 1.7, 0.16)), signMat);
            board.position.set(ss.centerX - ss.halfWidth - 1.3, ss.elevationY + 3.8, signZ);
            board.rotation.y = ss.tangentAngle + Math.PI;
            group.add(post, board);
          }
        } else if (Math.abs(seg.curveStrength) > 0.35 && idx % 2 === 1) {
          // Yellow Diamond Curve Warning Sign on winding highway/village bends
          const cz = 34;
          const cs = this.spline.sampleAt(zStart + cz);
          const post = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 3.2, 6)), this.steelMat);
          post.position.set(cs.centerX - cs.halfWidth - 1.0, cs.elevationY + 1.6, cz);
          const diamond = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.9, 0.9, 0.08)), this.hazardYellowMat);
          diamond.position.set(cs.centerX - cs.halfWidth - 1.0, cs.elevationY + 3.0, cz);
          diamond.rotation.z = Math.PI / 4;
          group.add(post, diamond);
        }

        // 5. Landmarks: Terminals, Bus Stops, Marked Parking Bays, Toll Plazas, Fuel Stations & Villages
        const addMarkedParkingBay = (
          bayX: number,
          bayY: number,
          bayLocalZ: number,
          tangentAngle: number,
          name: string,
          kind: 'terminal' | 'station' | 'roadside'
        ) => {
          parkingZone = {
            x: bayX,
            z: zStart + bayLocalZ,
            tangentAngle,
            name,
            kind,
          };

          // Marked yellow parking boundary lines + wheel stop block + blue "P" parking sign
          const bayGroup = new THREE.Group();
          bayGroup.position.set(bayX, bayY, bayLocalZ);
          bayGroup.rotation.y = tangentAngle;

          const lineLen = 14.8;
          const lineW = 3.8;
          for (const side of [-1, 1]) {
            const sideStripe = new THREE.Mesh(
              this.trackGeo(new THREE.PlaneGeometry(0.18, lineLen)),
              this.hazardYellowMat
            );
            sideStripe.rotation.x = -Math.PI / 2;
            sideStripe.position.set(side * (lineW * 0.5), 0.03, 0);
            bayGroup.add(sideStripe);
          }
          for (const endZ of [-lineLen * 0.5, lineLen * 0.5]) {
            const endStripe = new THREE.Mesh(
              this.trackGeo(new THREE.PlaneGeometry(lineW + 0.18, 0.22)),
              this.hazardYellowMat
            );
            endStripe.rotation.x = -Math.PI / 2;
            endStripe.position.set(0, 0.03, endZ);
            bayGroup.add(endStripe);
          }

          // Wheel-stop curb at front of parking bay
          const curbStop = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(2.6, 0.14, 0.28)),
            this.hazardYellowMat
          );
          curbStop.position.set(0, 0.08, lineLen * 0.5 - 0.6);
          bayGroup.add(curbStop);

          // Blue "P" Bus Parking Pole Sign
          const pPost = new THREE.Mesh(
            this.trackGeo(new THREE.CylinderGeometry(0.06, 0.08, 3.6, 8)),
            this.steelMat
          );
          pPost.position.set(-lineW * 0.5 - 0.45, 1.8, lineLen * 0.5 - 0.5);
          const pMat = new THREE.MeshBasicMaterial({ color: '#1d4ed8' });
          disposableMats.push(pMat);
          const pBoard = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(0.95, 0.95, 0.1)),
            pMat
          );
          pBoard.position.set(-lineW * 0.5 - 0.45, 3.25, lineLen * 0.5 - 0.5);
          const pLetter = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(0.45, 0.55, 0.12)),
            this.markingMat
          );
          pLetter.position.copy(pBoard.position);
          bayGroup.add(pPost, pBoard, pLetter);

          group.add(bayGroup);
        };

        if (seg.isTerminalStop && (idx === 0 || idx === this.plan.destinationChunkIdx || isMidSegChunk)) {
          const tz = CHUNK_LENGTH * 0.55;
          const ts = this.spline.sampleAt(zStart + tz);
          stopZ = zStart + tz;
          stopName = seg.stopName ?? seg.locationName;

          const bay = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(9.6, 0.24, 38)), this.concreteMat);
          bay.position.set(ts.centerX - ts.halfWidth - 5.2, ts.elevationY + 0.12, tz);
          const canopy = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(7.6, 0.26, 30)), this.tinMat);
          canopy.position.set(ts.centerX - ts.halfWidth - 5.6, ts.elevationY + 4.5, tz);
          canopy.castShadow = true;
          const counter = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.8, 3.6, 8.6)), this.buildingMat);
          counter.position.set(ts.centerX - ts.halfWidth - 7.6, ts.elevationY + 1.8, tz);
          counter.castShadow = true;
          const signBoard = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(7.8, 1.8)), this.shopSignMat);
          signBoard.rotation.y = Math.PI / 2;
          signBoard.position.set(ts.centerX - ts.halfWidth - 1.8, ts.elevationY + 4.6, tz);
          group.add(bay, canopy, counter, signBoard);

          // Dedicated Bus Parking Bay along the terminal kerbside
          addMarkedParkingBay(
            ts.centerX - ts.halfWidth + 1.6,
            ts.elevationY,
            tz + 2,
            ts.tangentAngle,
            `${stopName} Bay`,
            idx === 0 || idx === this.plan.destinationChunkIdx ? 'terminal' : 'station'
          );

          // Parked Luxury Intercity Bus resting in adjacent terminal bay
          const parkedBus = createTrafficVehicle('bus', idx + 2);
          parkedBus.position.set(ts.centerX - ts.halfWidth - 4.2, ts.elevationY + 0.24, tz - 13);
          parkedBus.rotation.y = ts.tangentAngle;
          parkedBus.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) disposableGeos.push((c as THREE.Mesh).geometry);
          });
          group.add(parkedBus);

          for (let p = 0; p < 6; p++) {
            const person = this.createWaitingPassenger(p);
            const px = ts.centerX - ts.halfWidth - 2.8 - (p % 2) * 0.8;
            const pzLocal = tz - 5 + p * 2.2;
            person.position.set(px, ts.elevationY + 0.24, pzLocal);
            group.add(person);
            waitingPassengers.push(person);
            colliders.push({
              x: px,
              z: zStart + pzLocal,
              halfW: 0.4,
              halfL: 0.4,
              kind: 'pedestrian',
              label: 'Waiting Passenger',
              mesh: person,
            });
          }
        } else if (
          idx > 0 &&
          idx % 2 === 1 &&
          roadType !== 'flyover' &&
          roadType !== 'toll_road' &&
          roadType !== 'roundabout'
        ) {
          // Intermediate Roadside Bus Stop + Passenger Shelter + Designated Roadside Bus Parking Bay
          const sz = CHUNK_LENGTH * 0.56;
          const ss = this.spline.sampleAt(zStart + sz);
          stopZ = zStart + sz;
          stopName = `${seg.locationName} Bus Stand`;

          const laybyPad = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(5.6, 0.14, 24)),
            this.concreteMat
          );
          laybyPad.position.set(ss.centerX - ss.halfWidth - 2.8, ss.elevationY + 0.07, sz);
          const shelterRoof = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(3.2, 0.16, 8.4)),
            this.tinMat
          );
          shelterRoof.position.set(ss.centerX - ss.halfWidth - 4.4, ss.elevationY + 3.1, sz);
          const shelterBack = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(0.2, 2.9, 8.2)),
            this.buildingMat
          );
          shelterBack.position.set(ss.centerX - ss.halfWidth - 5.8, ss.elevationY + 1.5, sz);
          const stopSign = new THREE.Mesh(
            this.trackGeo(new THREE.PlaneGeometry(4.8, 1.15)),
            this.shopSignMat
          );
          stopSign.rotation.y = Math.PI / 2;
          stopSign.position.set(ss.centerX - ss.halfWidth - 2.8, ss.elevationY + 3.15, sz);
          group.add(laybyPad, shelterRoof, shelterBack, stopSign);
          colliders.push({
            x: ss.centerX - ss.halfWidth - 5.8,
            z: zStart + sz,
            halfW: 0.25,
            halfL: 4.1,
            kind: 'building',
            label: 'Bus Stop Shelter',
          });

          addMarkedParkingBay(
            ss.centerX - ss.halfWidth - 1.2,
            ss.elevationY + 0.14,
            sz,
            ss.tangentAngle,
            `${seg.locationName} Stop Parking`,
            'roadside'
          );

          for (let p = 0; p < 5; p++) {
            const person = this.createWaitingPassenger(idx * 5 + p);
            const px = ss.centerX - ss.halfWidth - 3.6 - (p % 2) * 0.7;
            const pzLocal = sz - 3.5 + p * 1.6;
            person.position.set(px, ss.elevationY + 0.14, pzLocal);
            group.add(person);
            waitingPassengers.push(person);
            colliders.push({
              x: px,
              z: zStart + pzLocal,
              halfW: 0.4,
              halfL: 0.4,
              kind: 'pedestrian',
              label: 'Waiting Passenger',
              mesh: person,
            });
          }
        } else if (roadType === 'toll_road' && isMidSegChunk) {
          const tz = CHUNK_LENGTH * 0.52;
          const ts = this.spline.sampleAt(zStart + tz);
          tollZ = zStart + tz;

          const canopy = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(33.5, 1.3, 11.5)), this.steelMat);
          canopy.position.set(ts.centerX, ts.elevationY + 6.4, tz);
          canopy.castShadow = true;
          const sign = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(21, 2.8)), this.tollSignMat);
          sign.position.set(ts.centerX, ts.elevationY + 6.5, tz - 5.8);
          sign.rotation.y = Math.PI;
          group.add(canopy, sign);

          for (const bx of [-12.6, -7.6, -2.6, 2.6, 7.6, 12.6]) {
            const booth = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.5, 3.2, 4.6)), this.buildingMat);
            booth.position.set(ts.centerX + bx, ts.elevationY + 1.6, tz);
            group.add(booth);
          }
        } else if (seg.hasPetrolPump && isMidSegChunk) {
          const pz = CHUNK_LENGTH * 0.52;
          const ps = this.spline.sampleAt(zStart + pz);
          petrolZ = zStart + pz;

          const apron = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(11.5, 0.16, 30)), this.concreteMat);
          apron.position.set(ps.centerX - ps.halfWidth - 5.6, ps.elevationY + 0.08, pz);
          const canopy = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(8.6, 0.55, 16)), this.petrolSignMat);
          canopy.position.set(ps.centerX - ps.halfWidth - 5.6, ps.elevationY + 5.2, pz);
          canopy.castShadow = true;
          group.add(apron, canopy);

          for (const dz of [-4.2, 4.2]) {
            const pump = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(0.9, 1.8, 1.1)), this.coneMat);
            pump.position.set(ps.centerX - ps.halfWidth - 4.4, ps.elevationY + 0.9, pz + dz);
            group.add(pump);
          }
          addMarkedParkingBay(
            ps.centerX - ps.halfWidth - 2.2,
            ps.elevationY + 0.16,
            pz + 4,
            ps.tangentAngle,
            `${seg.locationName} Fuel Station Parking`,
            'roadside'
          );
          const parkedCoach = createTrafficVehicle('bus', idx + 1);
          parkedCoach.position.set(ps.centerX - ps.halfWidth - 7.8, ps.elevationY + 0.16, pz - 8);
          parkedCoach.rotation.y = ps.tangentAngle;
          parkedCoach.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) disposableGeos.push((c as THREE.Mesh).geometry);
          });
          group.add(parkedCoach);
        }

        // 6. Nine Distinct Realistic 3D Environments (buildings, terrain props, roadside markets, factories, boats & NPCs)
        if (env === 'modern_city') {
          for (let bz = 14; bz < CHUNK_LENGTH; bz += 26) {
            const s = this.spline.sampleAt(zStart + bz);
            for (const side of [-1, 1] as const) {
              const h = 18 + ((idx * 3 + bz + (side > 0 ? 5 : 0)) % 5) * 6;
              const bw = 11 + ((idx + bz) % 3) * 2;
              const bx = s.centerX + side * (s.halfWidth + 9.8);
              const tower = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(bw, h, 14)), this.buildingMat);
              tower.position.set(bx, s.elevationY + h / 2, bz);
              tower.castShadow = true;
              tower.receiveShadow = true;
              const glassCrown = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(bw + 0.3, 1.6, 14.3)),
                this.glassAccentMat
              );
              glassCrown.position.set(bx, s.elevationY + h - 1.2, bz);
              const penthouse = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(bw * 0.55, 3.2, 7.5)),
                this.concreteMat
              );
              penthouse.position.set(bx, s.elevationY + h + 1.6, bz);
              const awning = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(2.4, 0.25, 11.5)),
                this.tinMat
              );
              awning.position.set(bx - side * (bw * 0.5 + 1.1), s.elevationY + 3.6, bz);
              group.add(tower, glassCrown, penthouse, awning);

              // City sidewalk pedestrians
              if (bz % 52 === 14) {
                const ped = this.createWaitingPassenger(idx + bz + (side > 0 ? 2 : 0));
                const pedX = s.centerX + side * (s.halfWidth + 1.8);
                ped.position.set(pedX, s.elevationY + 0.2, bz + 4);
                group.add(ped);
                colliders.push({
                  x: pedX,
                  z: zStart + bz + 4,
                  halfW: 0.42,
                  halfL: 0.42,
                  kind: 'pedestrian',
                  label: 'Pedestrian',
                  mesh: ped,
                });
              }
              colliders.push({
                x: bx,
                z: zStart + bz,
                halfW: bw * 0.5,
                halfL: 7.0,
                kind: 'building',
                label: 'City Building',
              });
            }
          }
        } else if (env === 'terminal_market') {
          marketZ = marketZ ?? zStart + CHUNK_LENGTH * 0.45;
          for (let bz = 14; bz < CHUNK_LENGTH; bz += 24) {
            const s = this.spline.sampleAt(zStart + bz);
            for (const side of [-1, 1] as const) {
              if (stopZ !== undefined && side === -1 && Math.abs(bz - CHUNK_LENGTH * 0.55) < 22) continue;
              const bx = s.centerX + side * (s.halfWidth + 6.4);
              const stall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.6, 3.1, 7.4)), this.creamWallMat);
              stall.position.set(bx, s.elevationY + 1.55, bz);
              stall.castShadow = true;
              const awning = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.4, 0.16, 7.8)), this.marketAwningMat);
              awning.position.set(bx - side * 3.1, s.elevationY + 2.75, bz);
              awning.rotation.z = side * 0.22;
              const counter = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.1, 0.9, 6.2)), this.woodMat);
              counter.position.set(bx - side * 2.9, s.elevationY + 0.45, bz);
              group.add(stall, awning, counter);

              const shopper = this.createWaitingPassenger(idx * 3 + bz + (side > 0 ? 1 : 0));
              const shopperX = bx - side * 3.9;
              shopper.position.set(shopperX, s.elevationY + 0.05, bz + 1.2);
              group.add(shopper);
              colliders.push({
                x: shopperX,
                z: zStart + bz + 1.2,
                halfW: 0.42,
                halfL: 0.42,
                kind: 'pedestrian',
                label: 'Market Shopper',
                mesh: shopper,
              });
              colliders.push({
                x: bx - side * 2.9,
                z: zStart + bz,
                halfW: 0.7,
                halfL: 3.1,
                kind: 'building',
                label: 'Roadside Market Stall',
              });
            }
          }
        } else if (env === 'village_market') {
          for (let bz = 18; bz < CHUNK_LENGTH; bz += 32) {
            const isLeft = (bz + idx) % 2 === 0;
            const s = this.spline.sampleAt(zStart + bz);
            const bx = s.centerX + (isLeft ? -(s.halfWidth + 7.2) : s.halfWidth + 7.2);
            const by = s.elevationY;
            const h = 3.2 + ((idx + bz) % 2) * 0.8;

            const walls = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(6.6, h, 8.6)), this.villageWallMat);
            walls.position.set(bx, by + h / 2, bz);
            walls.castShadow = true;
            walls.receiveShadow = true;

            const pitchedRoof = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(6.0, 2.3, 4)), this.roofTileMat);
            pitchedRoof.position.set(bx, by + h + 1.1, bz);
            pitchedRoof.rotation.y = Math.PI / 4;
            pitchedRoof.castShadow = true;

            const porch = new THREE.Mesh(
              this.trackGeo(new THREE.BoxGeometry(3.6, 0.14, 8.0)),
              bz === 18 ? this.marketAwningMat : this.tinMat
            );
            porch.position.set(isLeft ? bx + 3.8 : bx - 3.8, by + 2.55, bz);
            porch.rotation.z = isLeft ? -0.18 : 0.18;
            group.add(walls, pitchedRoof, porch);

            const villager = this.createWaitingPassenger(idx + bz);
            const villagerX = isLeft ? bx + 4.3 : bx - 4.3;
            villager.position.set(villagerX, by, bz - 1.5);
            group.add(villager);
            colliders.push({
              x: villagerX,
              z: zStart + bz - 1.5,
              halfW: 0.42,
              halfL: 0.42,
              kind: 'pedestrian',
              label: 'Roadside Villager',
              mesh: villager,
            });
            colliders.push({
              x: bx,
              z: zStart + bz,
              halfW: 3.3,
              halfL: 4.3,
              kind: 'building',
              label: 'Village Building',
            });

            if (bz === 18) {
              marketZ = zStart + bz;
              const sign = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(5.4, 1.35)), this.shopSignMat);
              sign.rotation.y = isLeft ? Math.PI / 2 : -Math.PI / 2;
              sign.position.set(isLeft ? bx + 3.7 : bx - 3.7, by + 3.35, bz);
              const table = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(1.2, 0.85, 5.2)), this.woodMat);
              table.position.set(isLeft ? bx + 3.8 : bx - 3.8, by + 0.42, bz);
              group.add(sign, table);

              const parkedBike = createTrafficVehicle('motorcycle');
              parkedBike.position.set(isLeft ? bx + 4.9 : bx - 4.9, by, bz + 2.8);
              parkedBike.rotation.y = isLeft ? 0.5 : -0.5;
              parkedBike.traverse((c) => {
                if ((c as THREE.Mesh).isMesh) disposableGeos.push((c as THREE.Mesh).geometry);
              });
              group.add(parkedBike);
            }
          }
        } else if (env === 'rice_countryside') {
          for (const side of [-1, 1]) {
            for (let pz = 16; pz < CHUNK_LENGTH; pz += 32) {
              const s = this.spline.sampleAt(zStart + pz);
              const px = s.centerX + side * (s.halfWidth + 26);
              const paddy = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(40, 0.18, 29)),
                this.riceFieldMat
              );
              paddy.position.set(px, Math.max(-0.02, s.elevationY * 0.65 - 0.05), pz);
              paddy.receiveShadow = true;
              const bund = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(40.5, 0.28, 0.7)),
                this.terrainMat
              );
              bund.position.set(px, Math.max(0.02, s.elevationY * 0.65), pz + 14.8);
              group.add(paddy, bund);

              if (pz === 16) {
                const canal = new THREE.Mesh(
                  this.trackGeo(new THREE.PlaneGeometry(3.8, CHUNK_LENGTH - 6)),
                  this.waterMat
                );
                canal.rotation.x = -Math.PI / 2;
                canal.position.set(
                  s.centerX + side * (s.halfWidth + 6.8),
                  Math.max(0.01, s.elevationY * 0.7 - 0.14),
                  CHUNK_LENGTH * 0.5
                );
                const haystack = new THREE.Mesh(
                  this.trackGeo(new THREE.ConeGeometry(2.1, 2.6, 8)),
                  this.hazardYellowMat
                );
                haystack.position.set(s.centerX + side * (s.halfWidth + 11.5), s.elevationY + 1.2, 24);
                group.add(canal, haystack);
              }
            }
          }
        } else if (env === 'mountain_hills') {
          for (let rz = 12; rz < CHUNK_LENGTH; rz += 22) {
            const s = this.spline.sampleAt(zStart + rz);
            for (const side of [-1, 1] as const) {
              const ch = 12 + ((idx * 5 + rz + (side > 0 ? 7 : 0)) % 4) * 5;
              const crag = new THREE.Mesh(
                this.trackGeo(new THREE.DodecahedronGeometry(8.5, 1)),
                this.rockMat
              );
              crag.scale.set(1.3, ch / 10, 1.5);
              crag.position.set(s.centerX + side * (s.halfWidth + 15.5), s.elevationY + ch * 0.36, rz);
              crag.rotation.y = (rz + side) * 0.7;
              crag.castShadow = true;
              const wall = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(0.65, 1.15, 18)),
                this.rockMat
              );
              const wallX = s.centerX + side * (s.halfWidth + 2.4);
              wall.position.set(wallX, s.elevationY + 0.55, rz);
              group.add(crag, wall);
              colliders.push({
                x: wallX,
                z: zStart + rz,
                halfW: 0.45,
                halfL: 9.0,
                kind: 'barrier',
                label: 'Mountain Road Barrier',
              });
            }
          }
        } else if (env === 'forest_road') {
          for (let fz = 10; fz < CHUNK_LENGTH; fz += 18) {
            const s = this.spline.sampleAt(zStart + fz);
            for (const side of [-1, 1] as const) {
              const bx = s.centerX + side * (s.halfWidth + 6.5 + ((fz + idx) % 6));
              // Bamboo cluster + mossy forest boulder
              for (let b = 0; b < 3; b++) {
                const bamboo = new THREE.Mesh(
                  this.trackGeo(new THREE.CylinderGeometry(0.08, 0.12, 8.5, 5)),
                  this.bambooMat
                );
                bamboo.position.set(bx + b * 0.45, s.elevationY + 4.1, fz + b * 0.35);
                bamboo.rotation.z = side * -0.09;
                group.add(bamboo);
              }
              if (fz % 36 === 10) {
                const boulder = new THREE.Mesh(
                  this.trackGeo(new THREE.DodecahedronGeometry(1.6, 0)),
                  this.rockMat
                );
                boulder.scale.set(1.4, 0.75, 1.1);
                boulder.position.set(s.centerX + side * (s.halfWidth + 4.6), s.elevationY + 0.45, fz + 5);
                group.add(boulder);
              }
            }
          }
        } else if (env === 'riverside_highway') {
          // River riprap embankment + docked Bangladeshi wooden river boats on +1 water side + palms on -1
          for (let bz = 14; bz < CHUNK_LENGTH; bz += 26) {
            const s = this.spline.sampleAt(zStart + bz);
            const bank = new THREE.Mesh(
              this.trackGeo(new THREE.BoxGeometry(3.8, 1.2, 25)),
              this.concreteMat
            );
            bank.position.set(s.centerX + s.halfWidth + 4.4, s.elevationY - 0.15, bz);
            group.add(bank);

            if (bz === 14 || bz === 66) {
              const boatGroup = new THREE.Group();
              const hull = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(2.8, 1.1, 9.6)), this.woodMat);
              hull.position.y = 0.35;
              const canopy = new THREE.Mesh(
                this.trackGeo(new THREE.CylinderGeometry(1.3, 1.3, 4.4, 8, 1, false, 0, Math.PI)),
                this.marketAwningMat
              );
              canopy.rotation.z = Math.PI / 2;
              canopy.rotation.y = Math.PI / 2;
              canopy.position.set(0, 1.05, -0.5);
              boatGroup.add(hull, canopy);
              boatGroup.position.set(
                s.centerX + s.halfWidth + 22 + (bz % 12),
                Math.min(-0.04, s.elevationY - 0.12),
                bz
              );
              boatGroup.rotation.y = 0.08 * (bz % 3 === 0 ? -1 : 1);
              group.add(boatGroup);
            }
          }
        } else if (env === 'industrial_zone') {
          for (let iz = 18; iz < CHUNK_LENGTH; iz += 40) {
            const s = this.spline.sampleAt(zStart + iz);
            for (const side of [-1, 1] as const) {
              const fx = s.centerX + side * (s.halfWidth + 13.5);
              const hall = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(16, 8.5, 24)),
                this.industrialMat
              );
              hall.position.set(fx, s.elevationY + 4.25, iz);
              hall.castShadow = true;
              const roof = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(16.6, 0.8, 24.6)),
                this.tinMat
              );
              roof.position.set(fx, s.elevationY + 8.9, iz);
              group.add(hall, roof);

              if (side === -1) {
                // Tall factory smokestack & cylindrical storage silos
                const stack = new THREE.Mesh(
                  this.trackGeo(new THREE.CylinderGeometry(0.85, 1.45, 22, 12)),
                  this.brickWallMat
                );
                stack.position.set(fx - 6.5, s.elevationY + 11.0, iz + 6);
                stack.castShadow = true;
                const silo = new THREE.Mesh(
                  this.trackGeo(new THREE.CylinderGeometry(2.6, 2.6, 11, 14)),
                  this.tankMetalMat
                );
                silo.position.set(fx + 6.2, s.elevationY + 5.5, iz - 15);
                group.add(stack, silo);
              } else {
                // Stacked shipping containers beside warehouse apron
                const c1 = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.2, 2.8, 8.5)), this.containerMat);
                c1.position.set(fx - 5.5, s.elevationY + 1.4, iz - 13);
                const c2 = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.2, 2.8, 8.5)), this.containerRedMat);
                c2.position.set(fx - 5.5, s.elevationY + 4.2, iz - 13);
                const c3 = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.2, 2.8, 8.5)), this.containerTealMat);
                c3.position.set(fx - 1.9, s.elevationY + 1.4, iz - 13);
                group.add(c1, c2, c3);
              }
            }
          }
        } else {
          // rural_residential: 1-2 story brick/cream residential houses, boundary walls, rooftop tanks & roadside kiosks
          for (let rz = 16; rz < CHUNK_LENGTH; rz += 30) {
            const s = this.spline.sampleAt(zStart + rz);
            for (const side of [-1, 1] as const) {
              const bx = s.centerX + side * (s.halfWidth + 9.2);
              const stories = (idx + rz + (side > 0 ? 1 : 0)) % 2 === 0 ? 2 : 1;
              const h = stories === 2 ? 6.4 : 3.5;
              const house = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(8.2, h, 10.5)),
                stories === 2 ? this.creamWallMat : this.brickWallMat
              );
              house.position.set(bx, s.elevationY + h / 2, rz);
              house.castShadow = true;
              const parapet = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(8.5, 0.55, 10.8)),
                this.concreteMat
              );
              parapet.position.set(bx, s.elevationY + h + 0.25, rz);
              const tank = new THREE.Mesh(
                this.trackGeo(new THREE.CylinderGeometry(0.65, 0.65, 1.3, 10)),
                this.tankMetalMat
              );
              tank.position.set(bx, s.elevationY + h + 1.15, rz + 2.2);
              const yardWall = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(0.35, 1.4, 15.5)),
                this.concreteMat
              );
              const wallX = bx - side * 5.2;
              yardWall.position.set(wallX, s.elevationY + 0.7, rz);
              group.add(house, parapet, tank, yardWall);
              colliders.push({
                x: wallX,
                z: zStart + rz,
                halfW: 0.35,
                halfL: 7.7,
                kind: 'building',
                label: 'Residential Compound Wall',
              });
            }
          }
        }

        if (activeEvent === 'road_construction' && idx % 2 === 1) {
          for (let cz = 20; cz < 88; cz += 14) {
            const s = this.spline.sampleAt(zStart + cz);
            const cone = new THREE.Mesh(this.trackGeo(new THREE.ConeGeometry(0.32, 0.85, 8)), this.coneMat);
            cone.position.set(s.centerX - s.halfWidth * 0.35, s.elevationY + 0.42, cz);
            group.add(cone);
          }
        }

        // District Entry Welcome Arch Gate (Bilingual Bangla + English)
        if (seg.districtGate && isFirstChunkOfSeg) {
          const gs = this.spline.sampleAt(zStart + 18);
          const gateTex = createDistrictGateTexture(
            seg.districtGate.name,
            seg.districtGate.bnName,
            seg.districtGate.division,
            this.maxAniso
          );
          const gateMat = new THREE.MeshBasicMaterial({ map: gateTex });
          disposableTexs.push(gateTex);
          disposableMats.push(gateMat);

          const pillarGeo = this.trackGeo(new THREE.BoxGeometry(1.1, 8.6, 1.1));
          for (const side of [-1, 1]) {
            const p = new THREE.Mesh(pillarGeo, this.concreteMat);
            p.position.set(gs.centerX + side * (gs.halfWidth + 1.4), gs.elevationY + 4.3, 18);
            p.castShadow = true;
            group.add(p);
          }
          const spanBeam = new THREE.Mesh(
            this.trackGeo(new THREE.BoxGeometry(gs.halfWidth * 2 + 4.4, 2.9, 0.7)),
            this.steelMat
          );
          spanBeam.position.set(gs.centerX, gs.elevationY + 7.6, 18);
          spanBeam.rotation.y = gs.tangentAngle;
          const banner = new THREE.Mesh(
            this.trackGeo(new THREE.PlaneGeometry(gs.halfWidth * 1.9, 2.5)),
            gateMat
          );
          banner.position.set(gs.centerX, gs.elevationY + 7.6, 17.6);
          banner.rotation.y = Math.PI + gs.tangentAngle;
          group.add(spanBeam, banner);
        }

        // Highway Axle Weigh Station (Truck Weight Control Scale)
        if (seg.hasWeighStation && isMidSegChunk) {
          const wz = CHUNK_LENGTH * 0.34;
          const ws = this.spline.sampleAt(zStart + wz);
          weighZ = zStart + wz;
          const scalePad = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(6.8, 0.14, 18)), this.concreteMat);
          scalePad.position.set(ws.centerX - ws.halfWidth - 3.6, ws.elevationY + 0.08, wz);
          const weighPlate = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.2, 0.18, 9.5)), this.grateMat);
          weighPlate.position.set(ws.centerX - ws.halfWidth - 3.4, ws.elevationY + 0.09, wz);
          const weighBooth = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(3.2, 2.8, 4.4)), this.buildingMat);
          weighBooth.position.set(ws.centerX - ws.halfWidth - 7.8, ws.elevationY + 1.4, wz);
          const sign = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(7.2, 1.8)), this.weighSignMat);
          sign.position.set(ws.centerX - ws.halfWidth - 4.4, ws.elevationY + 4.2, wz - 6);
          sign.rotation.y = Math.PI;
          group.add(scalePad, weighPlate, weighBooth, sign);
        }

        // Highway Food-Village Hotel & Rest Area
        if (seg.hasHighwayHotel && isMidSegChunk) {
          const hz = CHUNK_LENGTH * 0.68;
          const hs = this.spline.sampleAt(zStart + hz);
          const apron = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(14, 0.12, 28)), this.concreteMat);
          apron.position.set(hs.centerX + hs.halfWidth + 7.2, hs.elevationY + 0.06, hz);
          const hall = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(10, 4.2, 18)), this.creamWallMat);
          hall.position.set(hs.centerX + hs.halfWidth + 11.4, hs.elevationY + 2.1, hz);
          hall.castShadow = true;
          const awning = new THREE.Mesh(this.trackGeo(new THREE.BoxGeometry(4.4, 0.2, 18.2)), this.marketAwningMat);
          awning.position.set(hs.centerX + hs.halfWidth + 5.8, hs.elevationY + 3.2, hz);
          const sign = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(8.2, 2.0)), this.hotelSignMat);
          sign.position.set(hs.centerX + hs.halfWidth + 6.2, hs.elevationY + 4.6, hz);
          sign.rotation.y = -Math.PI / 2;
          group.add(apron, hall, awning, sign);
          const parkedTruck = createTrafficVehicle('covered_van', idx + 5);
          parkedTruck.position.set(hs.centerX + hs.halfWidth + 3.6, hs.elevationY + 0.12, hz - 7);
          parkedTruck.rotation.y = hs.tangentAngle;
          parkedTruck.traverse((c) => {
            if ((c as THREE.Mesh).isMesh) disposableGeos.push((c as THREE.Mesh).geometry);
          });
          group.add(parkedTruck);
        }

        // Bilingual Bangla + English Distance Signboards on Highways
        if (idx > 0 && idx % 3 === 1 && (roadType === 'highway' || roadType === 'expressway')) {
          const s = this.spline.sampleAt(zStart + 78);
          const remKm = Math.max(2, Math.round((this.plan.destinationChunkIdx - idx) * 1.4));
          const bSignTex = createBilingualHighwaySignTexture(
            `${this.plan.toDistrict.name} ${remKm} KM`,
            `${this.plan.toDistrict.bnName} ${remKm} কিমি`,
            `${seg.roadCode} · ${seg.districtName}`,
            this.maxAniso
          );
          const bSignMat = new THREE.MeshBasicMaterial({ map: bSignTex });
          disposableTexs.push(bSignTex);
          disposableMats.push(bSignMat);
          const post = new THREE.Mesh(this.trackGeo(new THREE.CylinderGeometry(0.12, 0.14, 4.4, 6)), this.steelMat);
          post.position.set(s.centerX - s.halfWidth - 3.0, s.elevationY + 2.2, 78);
          const board = new THREE.Mesh(this.trackGeo(new THREE.PlaneGeometry(4.4, 2.2)), bSignMat);
          board.position.set(s.centerX - s.halfWidth - 3.0, s.elevationY + 3.9, 77.9);
          board.rotation.y = Math.PI;
          group.add(post, board);
        }

        // Submersible Haor Causeway Water Wetlands + Wooden Boats on BOTH sides (Sunamganj / Kishoreganj / Netrokona)
        if (seg.isSubmersibleHaor || biome === 'haor_wetlands') {
          for (const side of [-1, 1] as const) {
            const haorWater = new THREE.Mesh(
              this.trackGeo(new THREE.PlaneGeometry(200, CHUNK_LENGTH + 4)),
              this.waterMat
            );
            haorWater.rotation.x = -Math.PI / 2;
            haorWater.position.set(
              midSample.centerX + side * (midSample.halfWidth + 104),
              Math.max(-0.22, midSample.elevationY - 0.35),
              CHUNK_LENGTH * 0.5
            );
            group.add(haorWater);

            if (side === 1 && idx % 2 === 0) {
              const boat = createRiverVessel('country_boat', idx);
              boat.position.set(
                midSample.centerX + midSample.halfWidth + 24,
                Math.max(-0.22, midSample.elevationY - 0.35),
                42
              );
              group.add(boat);
            }
          }
        }

        // Cox's Bazar & Patuakhali Coastal Marine Drive Sand Beach + Sea Horizon
        if (seg.isCoastalMarine || biome === 'coastal_bay') {
          const beach = new THREE.Mesh(
            this.trackGeo(new THREE.PlaneGeometry(24, CHUNK_LENGTH + 4)),
            this.sandMat
          );
          beach.rotation.x = -Math.PI / 2;
          beach.position.set(midSample.centerX + midSample.halfWidth + 13, Math.min(-0.04, midSample.elevationY - 0.08), 50);
          group.add(beach);
        }

        // Sylhet Terraced Tea Garden Hedges along tea_hills corridors
        if (biome === 'tea_hills') {
          for (let tz = 10; tz < CHUNK_LENGTH; tz += 20) {
            const s = this.spline.sampleAt(zStart + tz);
            for (const tier of [0, 1, 2]) {
              const teaRow = new THREE.Mesh(
                this.trackGeo(new THREE.BoxGeometry(5.5, 1.3, 18)),
                this.foliageMat
              );
              teaRow.position.set(
                s.centerX - (s.halfWidth + 11 + tier * 6.5),
                s.elevationY + 0.7 + tier * 1.4,
                tz
              );
              group.add(teaRow);
            }
          }
        }

        // Flooded Monsoon Standing Water Pools on road surface when flooded road active
        if (this.isWet && idx % 3 === 0) {
          const puddle = new THREE.Mesh(
            this.trackGeo(new THREE.PlaneGeometry(midSample.halfWidth * 1.4, 22)),
            this.waterMat
          );
          puddle.rotation.x = -Math.PI / 2;
          puddle.position.set(midSample.centerX, midSample.elevationY + 0.035, 50);
          puddle.name = 'flood_water';
          group.add(puddle);
        }
      }
    }

    return {
      index: idx,
      group,
      roadType,
      roadSurface,
      locationName: seg.locationName,
      roadName: seg.roadName,
      stopZ,
      stopName,
      parkingZone,
      waitingPassengers,
      colliders,
      riverVessels,
      tollZ,
      petrolZ,
      junctionZ,
      marketZ,
      weighZ,
      hasTrafficSignal,
      signalMeshes,
      disposableGeos,
      disposableMats,
      disposableTexs,
    };
  }

  private createWaitingPassenger(seed: number): THREE.Group {
    const g = new THREE.Group();
    const shirt = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.42, 0.65, 0.24)),
      this.paxShirtMats[Math.abs(seed) % this.paxShirtMats.length]
    );
    shirt.position.y = 1.05;
    const pants = new THREE.Mesh(
      this.trackGeo(new THREE.BoxGeometry(0.38, 0.72, 0.22)),
      this.paxPantsMat
    );
    pants.position.y = 0.36;
    const head = new THREE.Mesh(
      this.trackGeo(new THREE.SphereGeometry(0.16, 10, 10)),
      this.paxSkinMat
    );
    head.position.y = 1.56;
    g.add(pants, shirt, head);
    return g;
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.scene.remove(chunk.group);
      chunk.disposableGeos.forEach((g) => g.dispose());
      chunk.disposableMats.forEach((m) => m.dispose());
      chunk.disposableTexs.forEach((t) => t.dispose());
    }
    this.chunks.clear();
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
  }
}
