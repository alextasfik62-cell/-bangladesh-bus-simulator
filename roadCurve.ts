import { BiomeType, BridgeId, EnvironmentZone, RoadSurfaceKind, RoadType } from '../types/game';
import {
  CHUNK_LENGTH,
  getSegmentForChunk,
  ROAD_TYPE_SPECS,
  RoadRoutePlan,
  RouteSegmentSpec,
} from './roadNetwork';

export interface RoadSample {
  z: number;
  centerX: number;
  tangentAngle: number; // radians in XZ (+X right/left, +Z forward -> dx/dz)
  elevationY: number;
  pitchAngle: number; // radians dy/dz
  halfWidth: number;
  hillIntensity: number;
  lanes: number;
  speedLimitKmh: number;
  roadType: RoadType;
  roadSurface: RoadSurfaceKind;
  bridgeId: BridgeId | null;
  roadName: string;
  roadCode: string;
  locationName: string;
  districtName: string;
  nextLandmark: string;
  biome: BiomeType;
  environment: EnvironmentZone;
  segment: RouteSegmentSpec | null;
}

const SAMPLE_STEP = 10;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(0.0001, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Continuous, C1-smooth parametric spline for the active Bangladesh route.
 * Guarantees seamless transitions across curves, bridges, flyovers, toll plazas,
 * highways, city avenues, village roads, and narrow feeder roads.
 */
export class RouteSpline {
  public readonly plan: RoadRoutePlan | null;
  private zMin: number;
  private zMax: number;
  private sampleCount: number;
  private xs: Float64Array;
  private ys: Float64Array;
  private widths: Float64Array;
  private hillIntensities: Float64Array;

  constructor(plan: RoadRoutePlan | null = null) {
    this.plan = plan;
    this.zMin = -120;
    const totalLen = plan ? (plan.totalChunks + 3) * CHUNK_LENGTH : 6400;
    this.zMax = totalLen;
    this.sampleCount = Math.ceil((this.zMax - this.zMin) / SAMPLE_STEP) + 1;
    this.xs = new Float64Array(this.sampleCount);
    this.ys = new Float64Array(this.sampleCount);
    this.widths = new Float64Array(this.sampleCount);
    this.hillIntensities = new Float64Array(this.sampleCount);

    this.bakeSpline();
  }

  private rawHalfWidthAt(z: number): number {
    if (!this.plan) return 12.2;
    const idx = Math.max(0, Math.floor(z / CHUNK_LENGTH));
    return getSegmentForChunk(this.plan, idx).targetHalfWidth;
  }

  private rawHillIntensityAt(z: number): number {
    if (!this.plan) return 0.25;
    const idx = Math.max(0, Math.floor(z / CHUNK_LENGTH));
    const seg = getSegmentForChunk(this.plan, idx);
    if (seg.environment === 'mountain_hills' || seg.biome === 'tea_hills' || seg.roadType === 'tunnel') {
      return 1.0;
    }
    if (seg.environment === 'forest_road' || seg.biome === 'coastal_bay') return 0.58;
    if (seg.environment === 'rice_countryside' || seg.environment === 'village_market') return 0.24;
    if (seg.environment === 'riverside_highway') return 0.14;
    return 0.08;
  }

  private rawElevationAt(z: number): number {
    if (!this.plan) return 0;
    const idx = Math.max(0, Math.floor(z / CHUNK_LENGTH));
    const seg = getSegmentForChunk(this.plan, idx);

    // Bridge / flyover elevated deck ramps inside segment
    let structElev = 0;
    if (seg.targetElevationY > 0.01) {
      const segStartZ = seg.chunkStart * CHUNK_LENGTH;
      const segEndZ = (seg.chunkEnd + 1) * CHUNK_LENGTH;
      const rampLen = Math.min(48, (segEndZ - segStartZ) * 0.34);
      const up = smoothstep(segStartZ, segStartZ + rampLen, z);
      const down = 1 - smoothstep(segEndZ - rampLen, segEndZ, z);
      structElev = seg.targetElevationY * Math.min(up, down);
    }

    // Natural rolling hills & gentle mountain passes on open highways, village & hill roads
    const isFlatFeature =
      seg.roadType === 'city_road' ||
      seg.roadType === 'toll_road' ||
      seg.roadType === 'roundabout' ||
      seg.roadType === 'bridge' ||
      seg.roadType === 'flyover' ||
      Boolean(seg.ferryCrossing) ||
      Boolean(seg.isSubmersibleHaor) ||
      seg.environment === 'riverside_highway' ||
      seg.environment === 'industrial_zone';

    if (isFlatFeature) {
      return structElev;
    }

    const segStartZ = seg.chunkStart * CHUNK_LENGTH;
    const segEndZ = (seg.chunkEnd + 1) * CHUNK_LENGTH;
    const edgeFade = Math.min(
      smoothstep(segStartZ, segStartZ + 38, z),
      1 - smoothstep(segEndZ - 38, segEndZ, z)
    );
    const amp =
      seg.environment === 'mountain_hills' || seg.biome === 'tea_hills'
        ? 7.4
        : seg.biome === 'coastal_bay'
          ? 4.2
          : seg.environment === 'forest_road'
            ? 4.0
            : seg.roadType === 'tunnel'
              ? 2.2
              : 2.6;
    const hillWave =
      0.55 +
      0.45 * Math.sin(z * 0.0115) * Math.cos(z * 0.0042 + 0.8);
    return structElev + amp * Math.max(0, hillWave) * edgeFade;
  }

  private bakeSpline(): void {
    const rawW = new Float64Array(this.sampleCount);
    const rawY = new Float64Array(this.sampleCount);
    const rawH = new Float64Array(this.sampleCount);
    for (let i = 0; i < this.sampleCount; i++) {
      const z = this.zMin + i * SAMPLE_STEP;
      rawW[i] = this.rawHalfWidthAt(z);
      rawY[i] = this.rawElevationAt(z);
      rawH[i] = this.rawHillIntensityAt(z);
    }

    for (let i = 0; i < this.sampleCount; i++) {
      let sumW = 0;
      let sumY = 0;
      let sumH = 0;
      let count = 0;
      for (let k = -2; k <= 2; k++) {
        const j = Math.max(0, Math.min(this.sampleCount - 1, i + k));
        sumW += rawW[j];
        sumY += rawY[j];
        sumH += rawH[j];
        count++;
      }
      this.widths[i] = sumW / count;
      this.ys[i] = sumY / count;
      this.hillIntensities[i] = sumH / count;
    }

    const destZ = this.plan ? this.plan.destinationChunkIdx * CHUNK_LENGTH : 5800;
    let x = 0;
    let angle = 0;
    const routeHash = this.plan
      ? (this.plan.fromDistrict.name.charCodeAt(0) * 13 + this.plan.toDistrict.name.charCodeAt(0) * 7) % 100
      : 17;

    for (let i = 0; i < this.sampleCount; i++) {
      const z = this.zMin + i * SAMPLE_STEP;
      this.xs[i] = x;

      if (z < 95 || z > destZ - 40) {
        angle *= 0.85;
      } else {
        const idx = Math.max(0, Math.floor(z / CHUNK_LENGTH));
        const seg = this.plan ? getSegmentForChunk(this.plan, idx) : null;
        // Keep bridges, ferry terminals, weigh stations, and toll plazas clean & straight-ish
        if (seg && (seg.ferryCrossing || seg.hasWeighStation || seg.roadType === 'toll_road')) {
          angle *= 0.72;
        } else {
          const segBias = seg ? seg.curveStrength : 0;
          const wave =
            Math.sin((z - 95) * 0.0042 + routeHash * 0.1) * 0.28 +
            Math.sin((z - 95) * 0.0017 + routeHash * 0.23) * 0.18;
          const targetAngle = Math.max(-0.46, Math.min(0.46, wave + segBias * 0.24));
          angle += (targetAngle - angle) * 0.095;
        }
      }

      x += Math.tan(angle) * SAMPLE_STEP;
    }
  }

  private sampleScalar(arr: Float64Array, z: number): number {
    const fIdx = (z - this.zMin) / SAMPLE_STEP;
    const i0 = Math.max(0, Math.min(this.sampleCount - 2, Math.floor(fIdx)));
    const i1 = i0 + 1;
    const t = Math.max(0, Math.min(1, fIdx - i0));
    return arr[i0] * (1 - t) + arr[i1] * t;
  }

  public getCenterX(z: number): number {
    return this.sampleScalar(this.xs, z);
  }

  public getElevationY(z: number): number {
    return this.sampleScalar(this.ys, z);
  }

  public getHalfWidth(z: number): number {
    return this.sampleScalar(this.widths, z);
  }

  public getHillIntensity(z: number): number {
    return this.sampleScalar(this.hillIntensities, z);
  }

  public getTangentAngle(z: number): number {
    const dz = 2.0;
    const dx = this.getCenterX(z + dz) - this.getCenterX(z - dz);
    return Math.atan2(dx, 2 * dz);
  }

  public getPitchAngle(z: number): number {
    const dz = 2.0;
    const dy = this.getElevationY(z + dz) - this.getElevationY(z - dz);
    return Math.atan2(dy, 2 * dz);
  }

  public getUpcomingCurveSeverity(z: number): number {
    const angNow = this.getTangentAngle(z + 8);
    const angAhead = this.getTangentAngle(z + 75);
    const diff = Math.abs(angAhead - angNow);
    return Math.min(1, diff / 0.16);
  }

  public sampleAt(z: number): RoadSample {
    const idx = Math.max(0, Math.floor(z / CHUNK_LENGTH));
    const seg = this.plan ? getSegmentForChunk(this.plan, idx) : null;
    const roadType: RoadType = seg?.roadType ?? 'highway';
    const spec = ROAD_TYPE_SPECS[roadType];

    return {
      z,
      centerX: this.getCenterX(z),
      tangentAngle: this.getTangentAngle(z),
      elevationY: this.getElevationY(z),
      pitchAngle: this.getPitchAngle(z),
      halfWidth: this.getHalfWidth(z),
      hillIntensity: this.getHillIntensity(z),
      lanes: seg?.lanes ?? spec.lanes,
      speedLimitKmh: seg?.speedLimitKmh ?? spec.speedLimitKmh,
      roadType,
      roadSurface: seg?.roadSurface ?? 'asphalt',
      bridgeId: seg?.bridgeId ?? null,
      roadName: seg?.roadName ?? 'National Highway',
      roadCode: seg?.roadCode ?? 'N8',
      locationName: seg?.locationName ?? 'Bangladesh Corridor',
      districtName: seg?.districtName ?? this.plan?.fromDistrict.name ?? 'Dhaka',
      nextLandmark: seg?.nextLandmark ?? 'Terminal',
      biome: seg?.biome ?? 'delta_river',
      environment: seg?.environment ?? 'rice_countryside',
      segment: seg,
    };
  }
}

let activeSpline = new RouteSpline(null);

export function setActiveRouteSpline(spline: RouteSpline): void {
  activeSpline = spline;
}

export function getActiveRouteSpline(): RouteSpline {
  return activeSpline;
}

export function sampleRoadAt(z: number): RoadSample {
  return activeSpline.sampleAt(z);
}

export function getRoadCenterX(z: number): number {
  return activeSpline.getCenterX(z);
}

export function getRoadElevationY(z: number): number {
  return activeSpline.getElevationY(z);
}

export function getRoadTangentAngle(z: number): number {
  return activeSpline.getTangentAngle(z);
}

export function getUpcomingCurveSeverity(z: number): number {
  return activeSpline.getUpcomingCurveSeverity(z);
}
