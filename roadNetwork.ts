import { DISTRICT_MAP, DISTRICTS, getRouteDistanceKm } from '../data/bangladeshMap';
import { BiomeType, BridgeId, District, EnvironmentZone, RoadSurfaceKind, RoadType } from '../types/game';

export const CHUNK_LENGTH = 100;

export const ENVIRONMENT_LABELS: Record<EnvironmentZone, { label: string; bnLabel: string }> = {
  modern_city: { label: 'Modern City', bnLabel: 'আধুনিক শহর' },
  village_market: { label: 'Village & Market', bnLabel: 'গ্রাম ও বাজার' },
  rice_countryside: { label: 'Rice Countryside', bnLabel: 'সবুজ ধানক্ষেত' },
  mountain_hills: { label: 'Mountain & Hills', bnLabel: 'পাহাড়ি সড়ক' },
  forest_road: { label: 'Forest Highway', bnLabel: 'বনভূমি সড়ক' },
  riverside_highway: { label: 'Riverside & Bridge', bnLabel: 'নদীতীর ও সেতু' },
  industrial_zone: { label: 'Industrial Zone', bnLabel: 'শিল্পাঞ্চল ও কারখানা' },
  terminal_market: { label: 'Bus Terminal Hub', bnLabel: 'বাস টার্মিনাল ও বাজার' },
  rural_residential: { label: 'Rural Residential', bnLabel: 'আবাসিক ও মফস্বল' },
};

export interface RoadNodeSummary {
  id: string;
  name: string;
  bnName: string;
  hubLabel: string;
  district: District;
}

export interface RouteSegmentSpec {
  id: string;
  chunkStart: number;
  chunkEnd: number; // inclusive
  roadType: RoadType;
  roadSurface: RoadSurfaceKind;
  bridgeId?: BridgeId;
  roadName: string;
  roadCode: string;
  locationName: string;
  districtName: string;
  nextLandmark: string;
  biome: BiomeType;
  environment: EnvironmentZone;
  targetHalfWidth: number;
  lanes: number;
  speedLimitKmh: number;
  targetElevationY: number;
  curveStrength: number; // -1..1 deterministic bend bias
  hasJunction: boolean;
  junctionName?: string;
  hasTrafficSignal?: boolean;
  hasPetrolPump?: boolean;
  isTerminalStop?: boolean;
  stopName?: string;
  districtGate?: { name: string; bnName: string; division: string };
  ferryCrossing?: { name: string; bnName: string; riverName: string; ticketCostBdt: number };
  hasWeighStation?: boolean;
  hasHighwayHotel?: boolean;
  isSubmersibleHaor?: boolean;
  isCoastalMarine?: boolean;
}

export interface RoadRoutePlan {
  fromDistrict: District;
  toDistrict: District;
  districtPath: District[];
  waypointLabels: string[];
  totalChunks: number;
  destinationChunkIdx: number;
  segments: RouteSegmentSpec[];
}

export const ROAD_TYPE_SPECS: Record<
  RoadType,
  {
    label: string;
    bnLabel: string;
    halfWidth: number;
    lanes: number;
    speedLimitKmh: number;
    elevationY: number;
  }
> = {
  city_road: {
    label: '6-Lane City Avenue',
    bnLabel: '৬-লেন শহর সড়ক',
    halfWidth: 12.4,
    lanes: 6,
    speedLimitKmh: 55,
    elevationY: 0,
  },
  expressway: {
    label: '6-Lane Expressway',
    bnLabel: '৬-লেন এক্সপ্রেসওয়ে',
    halfWidth: 13.8,
    lanes: 6,
    speedLimitKmh: 95,
    elevationY: 0,
  },
  highway: {
    label: '6-Lane National Highway',
    bnLabel: 'প্রশস্ত জাতীয় মহাসড়ক',
    halfWidth: 12.2,
    lanes: 6,
    speedLimitKmh: 85,
    elevationY: 0,
  },
  flyover: {
    label: '4-Lane Elevated Flyover',
    bnLabel: 'উড়ালসড়ক / ফ্লাইওভার',
    halfWidth: 10.8,
    lanes: 4,
    speedLimitKmh: 70,
    elevationY: 5.6,
  },
  toll_road: {
    label: '8-Lane Toll Plaza',
    bnLabel: '৮-লেন টোল প্লাজা',
    halfWidth: 16.0,
    lanes: 8,
    speedLimitKmh: 35,
    elevationY: 0,
  },
  bridge: {
    label: '4-Lane River Bridge',
    bnLabel: 'প্রশস্ত মহাসড়ক সেতু',
    halfWidth: 11.4,
    lanes: 4,
    speedLimitKmh: 75,
    elevationY: 4.2,
  },
  tunnel: {
    label: '4-Lane Mountain Tunnel',
    bnLabel: 'পাহাড়ি টানেল',
    halfWidth: 10.6,
    lanes: 4,
    speedLimitKmh: 65,
    elevationY: 0,
  },
  roundabout: {
    label: '6-Lane Roundabout Plaza',
    bnLabel: 'প্রশস্ত গোলচত্বর',
    halfWidth: 18.6,
    lanes: 6,
    speedLimitKmh: 40,
    elevationY: 0,
  },
  village_road: {
    label: 'Wide Village Highway',
    bnLabel: 'প্রশস্ত গ্রামীণ বাজার সড়ক',
    halfWidth: 8.6,
    lanes: 4,
    speedLimitKmh: 60,
    elevationY: 0,
  },
  narrow_road: {
    label: '2-Lane Hill & Forest Road',
    bnLabel: '২-লেন পাহাড়ি ও বন সড়ক',
    halfWidth: 7.4,
    lanes: 2,
    speedLimitKmh: 50,
    elevationY: 0,
  },
};

/** Symmetric adjacency graph over all 64 districts with realistic highway corridor weights */
function buildAdjacencyGraph(): Map<string, Array<{ to: string; weight: number }>> {
  const graph = new Map<string, Array<{ to: string; weight: number }>>();
  for (const d of DISTRICTS) {
    graph.set(d.id, []);
  }

  const fastExpressEdges = new Set([
    'dhaka--munshiganj',
    'faridpur--munshiganj',
    'faridpur--gopalganj',
    'gopalganj--narail',
    'khulna--narail',
    'dhaka--narayanganj',
    'cumilla--narayanganj',
    'cumilla--feni',
    'chattogram--feni',
    'dhaka--gazipur',
    'gazipur--tangail',
    'sirajganj--tangail',
    'bogura--sirajganj',
    'bogura--gaibandha',
    'gaibandha--rangpur',
  ]);

  const addEdge = (aId: string, bId: string) => {
    const a = DISTRICT_MAP[aId];
    const b = DISTRICT_MAP[bId];
    if (!a || !b) return;
    const dist = getRouteDistanceKm(a, b);
    const key = [aId, bId].sort().join('--');
    const ferryPenalty = (a.hasFerry || b.hasFerry) && !fastExpressEdges.has(key) ? 45 : 0;
    const expressDiscount = fastExpressEdges.has(key) ? 0.72 : 1.0;
    const weight = Math.max(10, dist * expressDiscount + ferryPenalty);

    const listA = graph.get(aId)!;
    if (!listA.some((e) => e.to === bId)) listA.push({ to: bId, weight });
    const listB = graph.get(bId)!;
    if (!listB.some((e) => e.to === aId)) listB.push({ to: aId, weight });
  };

  for (const d of DISTRICTS) {
    for (const nId of d.neighbors) {
      addEdge(d.id, nId);
    }
  }
  return graph;
}

const DISTRICT_GRAPH = buildAdjacencyGraph();

/**
 * Finds the shortest connected district path via Dijkstra across all 64 Bangladesh districts.
 * Example: Dhaka -> Khulna resolves cleanly through Dhaka -> Munshiganj (Mawa) -> Faridpur (Bhanga) -> Gopalganj -> Narail -> Khulna.
 */
export function findConnectedDistrictPath(from: District, to: District): District[] {
  if (from.id === to.id) return [from];

  const dist = new Map<string, number>();
  const prev = new Map<string, string | null>();
  const unvisited = new Set<string>();

  for (const d of DISTRICTS) {
    dist.set(d.id, d.id === from.id ? 0 : Infinity);
    prev.set(d.id, null);
    unvisited.add(d.id);
  }

  while (unvisited.size > 0) {
    let u: string | null = null;
    let best = Infinity;
    for (const id of unvisited) {
      const val = dist.get(id) ?? Infinity;
      if (val < best) {
        best = val;
        u = id;
      }
    }
    if (!u || best === Infinity || u === to.id) break;
    unvisited.delete(u);

    const edges = DISTRICT_GRAPH.get(u) ?? [];
    for (const edge of edges) {
      if (!unvisited.has(edge.to)) continue;
      const alt = best + edge.weight;
      if (alt < (dist.get(edge.to) ?? Infinity)) {
        dist.set(edge.to, alt);
        prev.set(edge.to, u);
      }
    }
  }

  const path: District[] = [];
  let curr: string | null = to.id;
  while (curr) {
    const d = DISTRICT_MAP[curr];
    if (d) path.unshift(d);
    curr = prev.get(curr) ?? null;
  }

  if (path.length === 0 || path[0].id !== from.id) {
    return [from, to];
  }
  return path;
}

interface CorridorTemplateStep {
  roadType: RoadType;
  roadSurface?: RoadSurfaceKind;
  bridgeId?: BridgeId;
  roadName: string;
  roadCode: string;
  locationName: string;
  districtName?: string;
  environment?: EnvironmentZone;
  hasJunction?: boolean;
  junctionName?: string;
  hasTrafficSignal?: boolean;
  hasPetrolPump?: boolean;
  isTerminalStop?: boolean;
  stopName?: string;
  curveBias?: number;
  districtGate?: { name: string; bnName: string; division: string };
  ferryCrossing?: { name: string; bnName: string; riverName: string; ticketCostBdt: number };
  hasWeighStation?: boolean;
  hasHighwayHotel?: boolean;
  isSubmersibleHaor?: boolean;
  isCoastalMarine?: boolean;
}

function getEdgeKey(aId: string, bId: string): string {
  return `${aId}->${bId}`;
}

function inferSurfaceForStep(st: CorridorTemplateStep, biome: BiomeType, seed: number): RoadSurfaceKind {
  if (st.roadSurface) return st.roadSurface;
  if (st.isCoastalMarine) return 'coastal_marine';
  if (st.isSubmersibleHaor || biome === 'haor_wetlands') return 'haor_causeway';
  if (st.roadType === 'village_road') {
    return seed % 3 === 0 ? 'brick_rural' : seed % 3 === 1 ? 'concrete_rural' : 'damaged_asphalt';
  }
  if (st.roadType === 'narrow_road') {
    if (biome === 'tea_hills') return 'regional_two_lane';
    return seed % 2 === 0 ? 'damaged_asphalt' : 'regional_two_lane';
  }
  return 'asphalt';
}

function inferBridgeIdForDistrict(d: District): BridgeId {
  const txt = `${d.hasMajorBridge ?? ''} ${d.landmarks.join(' ')}`.toLowerCase();
  if (txt.includes('padma')) return 'padma';
  if (txt.includes('jamuna') || txt.includes('bangabandhu')) return 'jamuna';
  if (txt.includes('meghna-gumti') || txt.includes('gumti')) return 'meghna_gumti';
  if (txt.includes('kanchpur')) return 'kanchpur';
  if (txt.includes('muktarpur')) return 'muktarpur';
  if (txt.includes('nazrul') || txt.includes('bhairab') || txt.includes('ashuganj')) return 'bhairab';
  if (txt.includes('shah amanat') || txt.includes('karnaphuli')) return 'shah_amanat';
  if (txt.includes('lalon')) return 'lalon_shah';
  if (txt.includes('hardinge')) return 'hardinge';
  if (txt.includes('khan jahan')) return 'khan_jahan_ali';
  if (txt.includes('rupsha')) return 'rupsha';
  if (txt.includes('payra')) return 'payra';
  if (txt.includes('bekutia')) return 'bekutia';
  return 'generic';
}

function resolveEnvironmentForStep(
  st: CorridorTemplateStep,
  biome: BiomeType,
  hopIndex: number,
  seed: number
): EnvironmentZone {
  if (st.environment) return st.environment;
  if (st.isTerminalStop) return 'terminal_market';
  if (st.roadType === 'city_road' || st.roadType === 'roundabout' || st.roadType === 'flyover') {
    return 'modern_city';
  }
  if (st.roadType === 'bridge' || st.roadType === 'toll_road' || st.ferryCrossing) {
    return 'riverside_highway';
  }
  if (st.roadType === 'tunnel') {
    return 'mountain_hills';
  }
  if (st.roadType === 'village_road') {
    return seed % 2 === 0 ? 'village_market' : 'rural_residential';
  }
  if (st.roadType === 'narrow_road') {
    if (biome === 'tea_hills' || biome === 'coastal_bay') return 'mountain_hills';
    if (biome === 'sundarbans_edge' || seed % 2 === 0) return 'forest_road';
    return 'rice_countryside';
  }
  if (biome === 'urban_metro') return hopIndex % 2 === 0 ? 'industrial_zone' : 'rural_residential';
  if (biome === 'tea_hills') return 'mountain_hills';
  if (biome === 'sundarbans_edge') return 'forest_road';
  if (biome === 'delta_river' || biome === 'haor_wetlands') {
    return seed % 2 === 0 ? 'riverside_highway' : 'rice_countryside';
  }
  return 'rice_countryside';
}

function buildStepsForDistrictHop(a: District, b: District, hopIndex: number, totalHops: number): CorridorTemplateStep[] {
  const key = getEdgeKey(a.id, b.id);
  const revKey = getEdgeKey(b.id, a.id);
  const gate: { name: string; bnName: string; division: string } = {
    name: b.name,
    bnName: b.bnName,
    division: b.division.toUpperCase(),
  };

  // === N8: DHAKA -> MUNSHIGANJ -> PADMA BRIDGE -> BHANGA (FARIDPUR/MADARIPUR/SHARIATPUR) ===
  if (key === 'dhaka->munshiganj' || revKey === 'munshiganj->dhaka') {
    const forward = key === 'dhaka->munshiganj';
    const steps: CorridorTemplateStep[] = [
      {
        roadType: 'flyover',
        roadSurface: 'asphalt',
        roadName: 'Mayor Hanif / Jatrabari Flyover',
        roadCode: 'N8',
        locationName: 'Jatrabari–Postogola Elevated Link',
        districtName: forward ? 'Dhaka' : 'Munshiganj',
        environment: 'modern_city',
        curveBias: 0.25,
      },
      {
        roadType: 'expressway',
        roadSurface: 'asphalt',
        roadName: 'Dhaka–Mawa Bangabandhu Expressway',
        roadCode: 'N8',
        locationName: 'Keraniganj Industrial & Nimtola Belt',
        districtName: 'Munshiganj',
        environment: 'industrial_zone',
        hasPetrolPump: true,
        hasWeighStation: true,
        hasJunction: true,
        junctionName: 'Nimtola Interchange',
        districtGate: gate,
        curveBias: -0.3,
      },
      {
        roadType: 'highway',
        roadSurface: 'asphalt',
        roadName: 'Sreenagar Highway Hotel & Countryside',
        roadCode: 'N8',
        locationName: 'Sreenagar Rice Plains',
        districtName: 'Munshiganj',
        environment: 'rice_countryside',
        hasHighwayHotel: true,
        curveBias: 0.2,
      },
      {
        roadType: 'toll_road',
        roadSurface: 'asphalt',
        roadName: 'Mawa Padma Bridge Toll Plaza',
        roadCode: 'N8',
        locationName: 'Mawa Riverside Toll Approach',
        districtName: 'Munshiganj',
        environment: 'riverside_highway',
        isTerminalStop: true,
        stopName: 'Mawa Padma Toll & Bus Bay',
        curveBias: 0,
      },
    ];
    return forward ? steps : steps.reverse();
  }

  if (
    key === 'munshiganj->faridpur' ||
    revKey === 'faridpur->munshiganj' ||
    key === 'munshiganj->madaripur' ||
    revKey === 'madaripur->munshiganj' ||
    key === 'munshiganj->shariatpur' ||
    revKey === 'shariatpur->munshiganj'
  ) {
    const forward = key.startsWith('munshiganj->');
    const steps: CorridorTemplateStep[] = [
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'padma',
        roadName: 'Padma Multipurpose Bridge (6.15 km)',
        roadCode: 'N8',
        locationName: 'Padma River Double-Deck Span',
        districtName: b.name,
        environment: 'riverside_highway',
        curveBias: 0.08,
      },
      {
        roadType: 'expressway',
        roadSurface: 'asphalt',
        roadName: `Jajira–${b.name} Expressway`,
        roadCode: 'N8',
        locationName: 'Shibchar–Bhanga Express Corridor',
        districtName: b.name,
        environment: 'rural_residential',
        districtGate: gate,
        hasJunction: true,
        junctionName: 'Bhanga Cloverleaf Interchange',
        isTerminalStop: true,
        stopName: b.id === 'faridpur' ? 'Bhanga Expressway Interchange' : `${b.name} Express Plaza`,
        curveBias: -0.35,
      },
    ];
    return forward ? steps : steps.reverse();
  }

  // === NARAYANGANJ <-> MUNSHIGANJ: MUKTARPUR BRIDGE ===
  if (key === 'narayanganj->munshiganj' || revKey === 'munshiganj->narayanganj') {
    return [
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'muktarpur',
        roadName: 'Muktarpur Shitalakshya Bridge',
        roadCode: 'R812',
        locationName: 'Shitalakshya River Arch Crossing',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        curveBias: 0.12,
      },
      {
        roadType: 'village_road',
        roadSurface: 'brick_rural',
        roadName: `${b.name} Cold Storage & Bazar Road`,
        roadCode: 'R812',
        locationName: 'Munshiganj Potato Plains & Market',
        districtName: b.name,
        environment: 'village_market',
        hasHighwayHotel: true,
        curveBias: -0.32,
      },
    ];
  }

  // === N1: DHAKA <-> NARAYANGANJ (KANCHPUR 2ND BRIDGE) <-> CUMILLA (MEGHNA-GUMTI BRIDGE) ===
  if (key === 'dhaka->narayanganj' || revKey === 'narayanganj->dhaka') {
    return [
      {
        roadType: 'flyover',
        roadSurface: 'asphalt',
        roadName: 'Signboard–Kanchpur Urban Corridor',
        roadCode: 'N1',
        locationName: 'Signboard Garments & Industrial Zone',
        districtName: b.name,
        environment: 'industrial_zone',
        districtGate: gate,
        hasWeighStation: true,
        curveBias: 0.14,
      },
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'kanchpur',
        roadName: 'Kanchpur 2nd Shitalakshya Bridge',
        roadCode: 'N1',
        locationName: 'Shitalakshya Urban Multi-Lane Bridge',
        districtName: b.name,
        environment: 'riverside_highway',
        isTerminalStop: true,
        stopName: 'Kanchpur Bus Stand',
        curveBias: 0,
      },
    ];
  }

  if (key === 'narayanganj->cumilla' || revKey === 'cumilla->narayanganj') {
    return [
      {
        roadType: 'toll_road',
        roadSurface: 'asphalt',
        roadName: 'Meghna Bridge Toll Plaza',
        roadCode: 'N1',
        locationName: 'Daudkandi–Meghna Toll Plaza',
        districtName: b.name,
        environment: 'riverside_highway',
        curveBias: 0,
      },
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'meghna_gumti',
        roadName: 'Meghna–Gumti 2nd Bridge',
        roadCode: 'N1',
        locationName: 'Daudkandi Meghna-Gumti Span',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        curveBias: 0.08,
      },
      {
        roadType: 'highway',
        roadSurface: 'asphalt',
        roadName: 'Cumilla N1 Highway & Food Village',
        roadCode: 'N1',
        locationName: 'Eliotganj–Mainamati 4-Lane Highway',
        districtName: b.name,
        environment: 'rice_countryside',
        hasHighwayHotel: true,
        hasPetrolPump: true,
        curveBias: -0.25,
      },
    ];
  }

  // === N1 SOUTH: CHATTOGRAM <-> COX'S BAZAR (SHAH AMANAT BRIDGE + MARINE DRIVE) ===
  if (key === 'chattogram->coxsbazar' || revKey === 'coxsbazar->chattogram') {
    const forward = key === 'chattogram->coxsbazar';
    const steps: CorridorTemplateStep[] = [
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'shah_amanat',
        roadName: 'Shah Amanat (Karnaphuli) Cable Bridge',
        roadCode: 'N1',
        locationName: 'Karnaphuli River Crossing',
        districtName: forward ? 'Chattogram' : 'Chattogram',
        environment: 'riverside_highway',
        curveBias: 0.08,
      },
      {
        roadType: 'highway',
        roadSurface: 'regional_two_lane',
        roadName: 'Lohagara–Chakaria Forest Hill Highway',
        roadCode: 'N1',
        locationName: 'Chunati Wildlife Forest & Highway Hotel',
        districtName: b.name,
        environment: 'forest_road',
        districtGate: gate,
        hasHighwayHotel: true,
        curveBias: 0.45,
      },
      {
        roadType: 'highway',
        roadSurface: 'coastal_marine',
        roadName: "Cox's Bazar Marine Drive Coastal Highway",
        roadCode: 'N1',
        locationName: 'Himchari Hills & Bay of Bengal Surf',
        districtName: "Cox's Bazar",
        environment: 'mountain_hills',
        isCoastalMarine: true,
        curveBias: -0.38,
      },
    ];
    return forward ? steps : steps.reverse();
  }

  // === N2: NARSINGDI/KISHOREGANJ <-> BRAHMANBARIA (BHAIRAB SYED NAZRUL ISLAM BRIDGE) ===
  if (
    key === 'narsingdi->brahmanbaria' ||
    revKey === 'brahmanbaria->narsingdi' ||
    key === 'kishoreganj->brahmanbaria' ||
    revKey === 'brahmanbaria->kishoreganj'
  ) {
    return [
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'bhairab',
        roadName: 'Bhairab (Syed Nazrul Islam) Bridge',
        roadCode: 'N2',
        locationName: 'Bhairab Meghna Rail & Road Twin Crossing',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        curveBias: 0.08,
      },
      {
        roadType: 'highway',
        roadSurface: 'asphalt',
        roadName: 'Ashuganj–Sarail Sylhet Corridor',
        roadCode: 'N2',
        locationName: 'Sarail Biswaroad Highway Hotel',
        districtName: b.name,
        environment: 'rice_countryside',
        hasHighwayHotel: true,
        hasJunction: true,
        junctionName: 'Sarail Biswaroad More',
        curveBias: 0.3,
      },
    ];
  }

  // === N4/N5: TANGAIL <-> SIRAJGANJ (BANGABANDHU JAMUNA BRIDGE) ===
  if (key === 'tangail->sirajganj' || revKey === 'sirajganj->tangail') {
    return [
      {
        roadType: 'toll_road',
        roadSurface: 'asphalt',
        roadName: 'Jamuna Bridge Approach Toll Plaza',
        roadCode: 'N405',
        locationName: 'Elenga–Jamuna East Approach',
        districtName: a.name,
        environment: 'riverside_highway',
        hasWeighStation: true,
        curveBias: 0,
      },
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'jamuna',
        roadName: 'Bangabandhu Jamuna Multipurpose Bridge (4.8 km)',
        roadCode: 'N405',
        locationName: 'Jamuna River Road & Rail Bridge',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        curveBias: 0.04,
      },
      {
        roadType: 'roundabout',
        roadSurface: 'asphalt',
        roadName: 'Hatikumrul North Bengal Gateway',
        roadCode: 'N5',
        locationName: 'Hatikumrul Highway Food Village',
        districtName: 'Sirajganj',
        environment: 'terminal_market',
        hasHighwayHotel: true,
        hasJunction: true,
        junctionName: 'Hatikumrul Golchattar',
        curveBias: 0,
      },
    ];
  }

  // === PABNA <-> KUSHTIA: LALON SHAH + PARALLEL HARDINGE RAILWAY BRIDGE ===
  if (key === 'pabna->kushtia' || revKey === 'kushtia->pabna') {
    return [
      {
        roadType: 'toll_road',
        roadSurface: 'asphalt',
        roadName: 'Paksey Lalon Shah Toll Gate',
        roadCode: 'N704',
        locationName: 'Paksey Padma Bank',
        districtName: b.name,
        environment: 'riverside_highway',
        curveBias: 0,
      },
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'lalon_shah',
        roadName: 'Lalon Shah Bridge & Hardinge Red Rail Bridge',
        roadCode: 'N704',
        locationName: 'Paksey Padma Twin Bridges',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        curveBias: 0.1,
      },
      {
        roadType: 'highway',
        roadSurface: 'regional_two_lane',
        roadName: 'Bheramara–Kushtia Highway',
        roadCode: 'N704',
        locationName: 'Bheramara Rice & Sugarcane Plains',
        districtName: b.name,
        environment: 'rice_countryside',
        hasPetrolPump: true,
        curveBias: -0.3,
      },
    ];
  }

  // === KHULNA BRIDGES: RUPSHA BRIDGE & KHAN JAHAN ALI BRIDGE ===
  if (key === 'narail->khulna' || revKey === 'khulna->narail' || key === 'jashore->khulna' || revKey === 'khulna->jashore') {
    return [
      {
        roadType: 'highway',
        roadSurface: 'asphalt',
        roadName: 'Fultala–Noapara Industrial Highway',
        roadCode: 'N7',
        locationName: 'Noapara River Port & Mills',
        districtName: b.name,
        environment: 'industrial_zone',
        hasWeighStation: true,
        districtGate: gate,
        curveBias: -0.25,
      },
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'rupsha',
        roadName: 'Rupsha Ship-Channel Viaduct Bridge',
        roadCode: 'N7',
        locationName: 'Rupsha River Shipping Channel',
        districtName: 'Khulna',
        environment: 'riverside_highway',
        curveBias: 0.1,
      },
    ];
  }

  if (key === 'khulna->bagerhat' || revKey === 'bagerhat->khulna' || key === 'gopalganj->bagerhat' || revKey === 'bagerhat->gopalganj') {
    return [
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'khan_jahan_ali',
        roadName: 'Khan Jahan Ali (Rupsha) Cable-Stayed Bridge',
        roadCode: 'N7',
        locationName: 'Khan Jahan Ali Extradosed Span',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        curveBias: 0.08,
      },
      {
        roadType: 'highway',
        roadSurface: 'regional_two_lane',
        roadName: 'Katakhali–Mongla Sundarbans Highway',
        roadCode: 'N7',
        locationName: 'Shat Gambuj & Mangrove Belt',
        districtName: b.name,
        environment: 'forest_road',
        hasHighwayHotel: true,
        curveBias: 0.35,
      },
    ];
  }

  // === BARISHAL DIVISION: PAYRA BRIDGE & BEKUTIA BRIDGE ===
  if (key === 'barishal->patuakhali' || revKey === 'patuakhali->barishal') {
    return [
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'payra',
        roadName: 'Payra (Lebukhali) Cable-Stayed Bridge',
        roadCode: 'N8',
        locationName: 'Payra River Tall Single-Pylon Span',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        curveBias: 0.06,
      },
      {
        roadType: 'highway',
        roadSurface: 'coastal_marine',
        roadName: 'Patuakhali–Kuakata Sea Beach Highway',
        roadCode: 'N8',
        locationName: 'Kuakata Coastal Palm & Beach Drive',
        districtName: 'Patuakhali',
        environment: 'rice_countryside',
        isCoastalMarine: true,
        hasHighwayHotel: true,
        curveBias: -0.3,
      },
    ];
  }

  if (
    key === 'pirojpuri->jhalokati' ||
    revKey === 'jhalokati->pirojpuri' ||
    key === 'bagerhat->pirojpuri' ||
    revKey === 'pirojpuri->bagerhat'
  ) {
    return [
      {
        roadType: 'bridge',
        roadSurface: 'asphalt',
        bridgeId: 'bekutia',
        roadName: 'Bekutia 8th Bangladesh–China V-Pier Bridge',
        roadCode: 'R870',
        locationName: 'Kocha River Curved Box-Girder Span',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        curveBias: 0.22,
      },
      {
        roadType: 'village_road',
        roadSurface: 'brick_rural',
        roadName: `${b.name} Guava Canal Brick Feeder Road`,
        roadCode: 'Z8702',
        locationName: `${b.name} Rural Village Market`,
        districtName: b.name,
        environment: 'village_market',
        curveBias: -0.45,
      },
    ];
  }

  // === INTERACTIVE RO-RO FERRY GHAT CROSSINGS ===
  if (key === 'manikganj->rajbari' || revKey === 'rajbari->manikganj') {
    return [
      {
        roadType: 'highway',
        roadSurface: 'damaged_asphalt',
        roadName: 'Aricha–Paturia Ghat Approach Road',
        roadCode: 'N5',
        locationName: 'Paturia Heavy Truck & Bus Queue',
        districtName: a.name,
        environment: 'riverside_highway',
        hasWeighStation: true,
        curveBias: 0.1,
      },
      {
        roadType: 'highway',
        roadSurface: 'concrete_rural',
        roadName: 'Paturia–Daulatdia Ro-Ro Ferry Crossing',
        roadCode: 'FERRY',
        locationName: 'Padma River Ferry Pontoon Terminal',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        ferryCrossing: {
          name: 'Paturia–Daulatdia Ro-Ro Ferry',
          bnName: 'পাটুরিয়া–দৌলতদিয়া রো-রো ফেরি',
          riverName: 'Padma River',
          ticketCostBdt: 650,
        },
        curveBias: 0,
      },
    ];
  }

  if (key === 'shariatpur->chandpur' || revKey === 'chandpur->shariatpur') {
    return [
      {
        roadType: 'village_road',
        roadSurface: 'concrete_rural',
        roadName: 'Alubazar–Horina Ferry Ghat Road',
        roadCode: 'FERRY',
        locationName: 'Chandpur Padma–Meghna Confluence Ghat',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        ferryCrossing: {
          name: 'Chandpur–Shariatpur Ferry',
          bnName: 'চাঁদপুর–শরীয়তপুর মেঘনা ফেরি',
          riverName: 'Meghna River',
          ticketCostBdt: 600,
        },
        curveBias: 0,
      },
    ];
  }

  if (key === 'lakshmipur->bhola' || revKey === 'bhola->lakshmipur') {
    return [
      {
        roadType: 'village_road',
        roadSurface: 'concrete_rural',
        roadName: 'Maju Chowdhury–Ilisha Ferry Ghat',
        roadCode: 'FERRY',
        locationName: 'Bhola–Lakshmipur Lower Meghna Ghat',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        ferryCrossing: {
          name: 'Ilisha–Lakshmipur Ro-Ro Ferry',
          bnName: 'ইলিশা–লক্ষ্মীপুর রো-রো ফেরি',
          riverName: 'Lower Meghna',
          ticketCostBdt: 750,
        },
        curveBias: 0,
      },
    ];
  }

  if (
    key === 'patuakhali->barguna' ||
    revKey === 'barguna->patuakhali' ||
    key === 'jhalokati->barguna' ||
    revKey === 'barguna->jhalokati'
  ) {
    return [
      {
        roadType: 'village_road',
        roadSurface: 'brick_rural',
        roadName: 'Mirzaganj–Bishkhali Ferry Ghat Approach',
        roadCode: 'FERRY',
        locationName: 'Bishkhali River Ferry Crossing',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        ferryCrossing: {
          name: 'Bishkhali River Bus Ferry',
          bnName: 'বিষখালী নদী ফেরি পারাপার',
          riverName: 'Bishkhali River',
          ticketCostBdt: 450,
        },
        curveBias: 0,
      },
    ];
  }

  // === SYLHET HAOR SUBMERSIBLE CAUSEWAYS ===
  if (
    a.biome === 'haor_wetlands' ||
    b.biome === 'haor_wetlands'
  ) {
    return [
      {
        roadType: 'highway',
        roadSurface: 'haor_causeway',
        roadName: `${b.name} Submersible Haor Causeway`,
        roadCode: 'R280',
        locationName: 'Open Haor Wetland & Fishing Boats',
        districtName: b.name,
        environment: 'riverside_highway',
        districtGate: gate,
        isSubmersibleHaor: true,
        curveBias: 0.14,
      },
      {
        roadType: 'village_road',
        roadSurface: 'concrete_rural',
        roadName: `${b.name} Tea & Haor Bazar Road`,
        roadCode: 'Z2801',
        locationName: `${b.name} Local Haat & Bazar`,
        districtName: b.name,
        environment: 'village_market',
        hasHighwayHotel: true,
        curveBias: -0.35,
      },
    ];
  }

  // === GENERIC REALISTIC BANGLADESHI REGIONAL SEQUENCE ===
  const steps: CorridorTemplateStep[] = [];
  const seed = (a.name.charCodeAt(0) + b.name.charCodeAt(0) + hopIndex * 17) % 12;

  if (a.biome === 'urban_metro' && hopIndex === 0) {
    steps.push({
      roadType: 'roundabout',
      roadSurface: 'asphalt',
      roadName: `${a.name} Metro Roundabout`,
      roadCode: 'N1/N8',
      locationName: `${a.name} Commercial Skyline`,
      districtName: a.name,
      environment: 'modern_city',
      hasJunction: true,
      junctionName: `${a.name} Ring Circle`,
      curveBias: 0,
    });
  }

  const industrialPair =
    a.id === 'dhaka' ||
    a.id === 'narayanganj' ||
    a.id === 'gazipur' ||
    b.id === 'narayanganj' ||
    b.id === 'gazipur' ||
    b.id === 'chattogram' ||
    b.id === 'khulna' ||
    b.id === 'narsingdi';

  if (industrialPair) {
    steps.push({
      roadType: 'expressway',
      roadSurface: 'asphalt',
      roadName: `${a.name}–${b.name} Industrial Expressway`,
      roadCode: `N${(seed % 8) + 1}`,
      locationName: `${a.name} Garment & Mills Zone`,
      districtName: b.name,
      environment: 'industrial_zone',
      hasJunction: true,
      junctionName: `${a.name} Factory Gate`,
      hasWeighStation: hopIndex % 2 === 0,
      hasPetrolPump: true,
      districtGate: gate,
      curveBias: -0.22,
    });
  }

  steps.push({
    roadType: a.hasMajorBridge || b.hasMajorBridge ? 'expressway' : 'highway',
    roadSurface: b.biome === 'coastal_bay' ? 'coastal_marine' : seed % 5 === 0 ? 'damaged_asphalt' : 'asphalt',
    roadName: `${a.name}–${b.name} National Highway`,
    roadCode: `N${(seed % 8) + 1}`,
    locationName: `${b.name} Green Rice Plains`,
    districtName: b.name,
    environment: 'rice_countryside',
    districtGate: !industrialPair ? gate : undefined,
    hasJunction: !industrialPair,
    junctionName: `${b.name} Approach Junction`,
    hasTrafficSignal: hopIndex % 2 === 0,
    hasPetrolPump: hopIndex % 2 === 1,
    hasHighwayHotel: hopIndex % 2 === 0,
    isCoastalMarine: b.biome === 'coastal_bay',
    curveBias: (seed % 2 === 0 ? 1 : -1) * 0.42,
  });

  if (a.hasMajorBridge || b.hasMajorBridge || a.biome === 'delta_river' || b.biome === 'delta_river') {
    const inferredBridge = inferBridgeIdForDistrict(b.hasMajorBridge ? b : a);
    steps.push({
      roadType: 'bridge',
      roadSurface: 'asphalt',
      bridgeId: inferredBridge,
      roadName: b.hasMajorBridge ?? a.hasMajorBridge ?? `${b.name} River Bridge`,
      roadCode: 'BRIDGE',
      locationName: `${b.name} River Crossing`,
      districtName: b.name,
      environment: 'riverside_highway',
      curveBias: 0.08,
    });
  }

  steps.push({
    roadType: 'village_road',
    roadSurface: seed % 3 === 0 ? 'brick_rural' : seed % 3 === 1 ? 'concrete_rural' : 'damaged_asphalt',
    roadName: `${b.name} Market & Brick Link Road`,
    roadCode: `R${100 + seed * 11}`,
    locationName: `${b.name} Village & Local Bazar`,
    districtName: b.name,
    environment: 'village_market',
    isTerminalStop: hopIndex > 0 && hopIndex < totalHops - 1,
    stopName: `${b.name} Bazar Counter`,
    curveBias: (seed % 2 === 0 ? -1 : 1) * 0.5,
  });

  if (b.biome === 'tea_hills' || b.biome === 'coastal_bay' || b.biome === 'sundarbans_edge') {
    steps.push({
      roadType: 'narrow_road',
      roadSurface: 'regional_two_lane',
      roadName: b.biome === 'tea_hills' ? `${b.name} Hill & Tea Pass` : `${b.name} Reserve Highway`,
      roadCode: `H${300 + seed * 7}`,
      locationName: b.biome === 'tea_hills' ? `${b.name} Winding Hills` : `${b.name} Forest Canopy`,
      districtName: b.name,
      environment: b.biome === 'tea_hills' ? 'mountain_hills' : 'forest_road',
      isCoastalMarine: b.biome === 'coastal_bay',
      curveBias: -0.52,
    });
  }

  steps.push({
    roadType: 'highway',
    roadSurface: 'asphalt',
    roadName: `${b.name} Town Approach Highway`,
    roadCode: `N${(seed % 8) + 1}`,
    locationName: `${b.name} Residential Neighborhood`,
    districtName: b.name,
    environment: 'rural_residential',
    hasJunction: true,
    junctionName: `${b.name} Town Outskirts`,
    curveBias: 0.2,
  });

  return steps;
}

/**
 * Generates a full, continuous chunk-aligned RoadRoutePlan between any two of Bangladesh's 64 districts.
 */
export function buildConnectedRoutePlan(
  fromDistrict: District,
  toDistrict: District,
  totalDistanceKm: number
): RoadRoutePlan {
  const districtPath = findConnectedDistrictPath(fromDistrict, toDistrict);
  const totalChunks = Math.max(24, Math.round((totalDistanceKm * 320) / CHUNK_LENGTH));
  const destinationChunkIdx = totalChunks - 1;

  const rawSteps: Array<
    CorridorTemplateStep & {
      biome: BiomeType;
      environment: EnvironmentZone;
      districtName: string;
      nextLandmark: string;
    }
  > = [];

  rawSteps.push({
    roadType: 'city_road',
    roadSurface: 'asphalt',
    roadName: `${fromDistrict.name} Central Terminal Avenue`,
    roadCode: 'METRO',
    locationName: `${fromDistrict.name} Bus Terminal`,
    districtName: fromDistrict.name,
    environment: 'terminal_market',
    hasJunction: true,
    junctionName: `${fromDistrict.name} Central Chowrasta`,
    hasTrafficSignal: true,
    isTerminalStop: true,
    stopName: fromDistrict.terminalName,
    curveBias: 0,
    biome: fromDistrict.biome,
    nextLandmark: `${fromDistrict.name} Downtown`,
  });

  rawSteps.push({
    roadType: 'city_road',
    roadSurface: 'asphalt',
    roadName: `${fromDistrict.name} Metro Boulevard`,
    roadCode: 'CITY',
    locationName: `${fromDistrict.name} Modern Skyline`,
    districtName: fromDistrict.name,
    environment: 'modern_city',
    hasJunction: true,
    junctionName: `${fromDistrict.name} Commercial Square`,
    hasTrafficSignal: true,
    curveBias: 0.12,
    biome: fromDistrict.biome,
    nextLandmark: districtPath[1]?.name ?? toDistrict.name,
  });

  const hops = Math.max(1, districtPath.length - 1);
  for (let i = 0; i < hops; i++) {
    const a = districtPath[i];
    const b = districtPath[i + 1] ?? toDistrict;
    const hopSteps = buildStepsForDistrictHop(a, b, i, hops);
    for (let sIdx = 0; sIdx < hopSteps.length; sIdx++) {
      const st = hopSteps[sIdx];
      rawSteps.push({
        ...st,
        biome: b.biome,
        districtName: st.districtName ?? b.name,
        environment: resolveEnvironmentForStep(st, b.biome, i, sIdx + i),
        nextLandmark: b.name,
      });
    }
  }

  // Guarantee landscape variety on short single-hop trips while keeping route authentic
  const presentEnvs = new Set(rawSteps.map((s) => s.environment));
  const guaranteedDiversity: Array<{ env: EnvironmentZone; step: CorridorTemplateStep }> = [
    {
      env: 'rice_countryside',
      step: {
        roadType: 'highway',
        roadSurface: 'asphalt',
        roadName: `${toDistrict.name} Green Paddy Highway`,
        roadCode: 'N1',
        locationName: 'Lush Green Rice Countryside',
        environment: 'rice_countryside',
        hasHighwayHotel: true,
        curveBias: 0.28,
      },
    },
    {
      env: 'village_market',
      step: {
        roadType: 'village_road',
        roadSurface: 'brick_rural',
        roadName: `${toDistrict.name} Brick Village Bazar Road`,
        roadCode: 'R108',
        locationName: `${toDistrict.name} Village Market`,
        environment: 'village_market',
        hasJunction: true,
        junctionName: `${toDistrict.name} Bazar Crossing`,
        curveBias: -0.32,
      },
    },
  ];

  for (const item of guaranteedDiversity) {
    if (!presentEnvs.has(item.env)) {
      rawSteps.push({
        ...item.step,
        biome: toDistrict.biome,
        districtName: toDistrict.name,
        environment: item.env,
        nextLandmark: toDistrict.name,
      });
      presentEnvs.add(item.env);
    }
  }

  rawSteps.push({
    roadType: 'city_road',
    roadSurface: 'asphalt',
    roadName: `${toDistrict.name} City Center Avenue`,
    roadCode: 'CITY',
    locationName: `${toDistrict.name} Modern City`,
    districtName: toDistrict.name,
    environment: 'modern_city',
    districtGate: { name: toDistrict.name, bnName: toDistrict.bnName, division: toDistrict.division.toUpperCase() },
    hasJunction: true,
    junctionName: `${toDistrict.name} City Plaza`,
    hasTrafficSignal: true,
    curveBias: 0,
    biome: toDistrict.biome,
    nextLandmark: toDistrict.terminalName,
  });

  rawSteps.push({
    roadType: 'city_road',
    roadSurface: 'asphalt',
    roadName: `${toDistrict.name} Terminal Road`,
    roadCode: 'METRO',
    locationName: `${toDistrict.name} Bus Terminal`,
    districtName: toDistrict.name,
    environment: 'terminal_market',
    hasJunction: true,
    junctionName: `${toDistrict.name} Terminal Gate`,
    hasTrafficSignal: true,
    isTerminalStop: true,
    stopName: toDistrict.terminalName,
    curveBias: 0,
    biome: toDistrict.biome,
    nextLandmark: toDistrict.terminalName,
  });

  const segments: RouteSegmentSpec[] = [];
  const interiorChunks = Math.max(1, totalChunks - 2);
  const interiorSteps = rawSteps.slice(1, rawSteps.length - 1);

  const originSpec = ROAD_TYPE_SPECS[rawSteps[0].roadType];
  segments.push({
    id: 'seg_0_origin',
    chunkStart: 0,
    chunkEnd: totalChunks >= 24 ? 1 : 0,
    roadType: 'city_road',
    roadSurface: 'asphalt',
    roadName: rawSteps[0].roadName,
    roadCode: rawSteps[0].roadCode,
    locationName: rawSteps[0].locationName,
    districtName: fromDistrict.name,
    nextLandmark: rawSteps[1]?.locationName ?? toDistrict.name,
    biome: fromDistrict.biome,
    environment: 'terminal_market',
    targetHalfWidth: originSpec.halfWidth,
    lanes: originSpec.lanes,
    speedLimitKmh: originSpec.speedLimitKmh,
    targetElevationY: originSpec.elevationY,
    curveStrength: 0,
    hasJunction: true,
    junctionName: rawSteps[0].junctionName,
    hasTrafficSignal: true,
    isTerminalStop: true,
    stopName: fromDistrict.terminalName,
  });

  let cursor = segments[0].chunkEnd + 1;
  const usableInterior = Math.max(1, destinationChunkIdx - cursor);
  const stepWeights = interiorSteps.map((s) =>
    s.ferryCrossing
      ? 1.5
      : s.bridgeId
        ? 1.8
        : s.roadType === 'expressway' || s.roadType === 'highway'
          ? 2.0
          : s.roadType === 'bridge' || s.roadType === 'village_road' || s.roadType === 'city_road'
            ? 1.4
            : 1.0
  );
  const totalWeight = stepWeights.reduce((acc, w) => acc + w, 0) || 1;

  for (let i = 0; i < interiorSteps.length && cursor < destinationChunkIdx; i++) {
    const st = interiorSteps[i];
    const remainingChunks = destinationChunkIdx - cursor;
    const remainingSteps = interiorSteps.length - i;
    let span = Math.max(1, Math.round((stepWeights[i] / totalWeight) * usableInterior));
    if (remainingChunks - span < remainingSteps - 1) {
      span = Math.max(1, remainingChunks - (remainingSteps - 1));
    }
    if (i === interiorSteps.length - 1) {
      span = remainingChunks;
    }

    const spec = ROAD_TYPE_SPECS[st.roadType];
    const chunkStart = cursor;
    const chunkEnd = Math.min(destinationChunkIdx - 1, cursor + span - 1);
    cursor = chunkEnd + 1;

    segments.push({
      id: `seg_${i + 1}_${st.roadType}`,
      chunkStart,
      chunkEnd,
      roadType: st.roadType,
      roadSurface: inferSurfaceForStep(st, st.biome, i),
      bridgeId: st.bridgeId,
      roadName: st.roadName,
      roadCode: st.roadCode,
      locationName: st.locationName,
      districtName: st.districtName,
      nextLandmark: interiorSteps[i + 1]?.locationName ?? toDistrict.name,
      biome: st.biome,
      environment: st.environment,
      targetHalfWidth: spec.halfWidth,
      lanes: spec.lanes,
      speedLimitKmh: spec.speedLimitKmh,
      targetElevationY: spec.elevationY,
      curveStrength: st.curveBias ?? 0,
      hasJunction: Boolean(st.hasJunction),
      junctionName: st.junctionName,
      hasTrafficSignal: Boolean(st.hasTrafficSignal),
      hasPetrolPump: Boolean(st.hasPetrolPump),
      isTerminalStop: Boolean(st.isTerminalStop),
      stopName: st.stopName,
      districtGate: st.districtGate,
      ferryCrossing: st.ferryCrossing,
      hasWeighStation: Boolean(st.hasWeighStation),
      hasHighwayHotel: Boolean(st.hasHighwayHotel),
      isSubmersibleHaor: Boolean(st.isSubmersibleHaor),
      isCoastalMarine: Boolean(st.isCoastalMarine),
    });
  }

  const destSpec = ROAD_TYPE_SPECS.city_road;
  const destStart = Math.min(destinationChunkIdx, cursor);
  segments.push({
    id: `seg_dest_${toDistrict.id}`,
    chunkStart: destStart,
    chunkEnd: destinationChunkIdx + 1,
    roadType: 'city_road',
    roadSurface: 'asphalt',
    roadName: `${toDistrict.name} Terminal Avenue`,
    roadCode: 'METRO',
    locationName: `${toDistrict.name} Terminal`,
    districtName: toDistrict.name,
    nextLandmark: toDistrict.terminalName,
    biome: toDistrict.biome,
    environment: 'terminal_market',
    targetHalfWidth: destSpec.halfWidth,
    lanes: destSpec.lanes,
    speedLimitKmh: destSpec.speedLimitKmh,
    targetElevationY: destSpec.elevationY,
    curveStrength: 0,
    hasJunction: true,
    junctionName: `${toDistrict.name} Terminal Junction`,
    hasTrafficSignal: true,
    isTerminalStop: true,
    stopName: toDistrict.terminalName,
  });

  // Build readable waypoint labels including iconic bridges & ferries along the corridor
  const waypointLabels: string[] = [];
  for (let i = 0; i < districtPath.length; i++) {
    const d = districtPath[i];
    waypointLabels.push(d.name);
    const next = districtPath[i + 1];
    if (next) {
      const k = getEdgeKey(d.id, next.id);
      if (k === 'munshiganj->faridpur' || k === 'faridpur->munshiganj' || k === 'munshiganj->madaripur' || k === 'munshiganj->shariatpur') {
        waypointLabels.push('Padma Bridge');
      } else if (k === 'tangail->sirajganj' || k === 'sirajganj->tangail') {
        waypointLabels.push('Jamuna Bridge');
      } else if (k === 'narayanganj->cumilla' || k === 'cumilla->narayanganj') {
        waypointLabels.push('Meghna–Gumti Bridge');
      } else if (k === 'dhaka->narayanganj' || k === 'narayanganj->dhaka') {
        waypointLabels.push('Kanchpur Bridge');
      } else if (k === 'chattogram->coxsbazar' || k === 'coxsbazar->chattogram') {
        waypointLabels.push('Shah Amanat Bridge');
      } else if (k === 'pabna->kushtia' || k === 'kushtia->pabna') {
        waypointLabels.push('Lalon Shah & Hardinge Bridges');
      } else if (k === 'khulna->bagerhat' || k === 'bagerhat->khulna') {
        waypointLabels.push('Khan Jahan Ali Bridge');
      } else if (k === 'narail->khulna' || k === 'khulna->narail') {
        waypointLabels.push('Rupsha Bridge');
      } else if (k === 'barishal->patuakhali' || k === 'patuakhali->barishal') {
        waypointLabels.push('Payra Bridge');
      } else if (k === 'pirojpuri->jhalokati' || k === 'jhalokati->pirojpuri' || k === 'bagerhat->pirojpuri') {
        waypointLabels.push('Bekutia Bridge');
      } else if (k === 'manikganj->rajbari' || k === 'rajbari->manikganj') {
        waypointLabels.push('Paturia–Daulatdia Ferry');
      } else if (k === 'lakshmipur->bhola' || k === 'bhola->lakshmipur') {
        waypointLabels.push('Ilisha–Lakshmipur Ferry');
      } else if (k === 'shariatpur->chandpur' || k === 'chandpur->shariatpur') {
        waypointLabels.push('Chandpur Ferry');
      }
    }
  }

  void interiorChunks;
  return {
    fromDistrict,
    toDistrict,
    districtPath,
    waypointLabels,
    totalChunks,
    destinationChunkIdx,
    segments,
  };
}

export function getSegmentForChunk(plan: RoadRoutePlan, chunkIdx: number): RouteSegmentSpec {
  for (const seg of plan.segments) {
    if (chunkIdx >= seg.chunkStart && chunkIdx <= seg.chunkEnd) {
      return seg;
    }
  }
  return chunkIdx <= 0 ? plan.segments[0] : plan.segments[plan.segments.length - 1];
}
