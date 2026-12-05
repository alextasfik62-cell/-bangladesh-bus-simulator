export type DivisionId =
  | 'dhaka'
  | 'chattogram'
  | 'khulna'
  | 'rajshahi'
  | 'sylhet'
  | 'barishal'
  | 'rangpur'
  | 'mymensingh';

export type BiomeType =
  | 'urban_metro'
  | 'delta_river'
  | 'coastal_bay'
  | 'tea_hills'
  | 'barind_plains'
  | 'haor_wetlands'
  | 'sundarbans_edge';

export type EnvironmentZone =
  | 'modern_city'
  | 'village_market'
  | 'rice_countryside'
  | 'mountain_hills'
  | 'forest_road'
  | 'riverside_highway'
  | 'industrial_zone'
  | 'terminal_market'
  | 'rural_residential';

export interface District {
  id: string;
  name: string;
  bnName: string;
  division: DivisionId;
  /** Normalized map position (0..1000) for 2D vector map & route projection */
  mapX: number;
  mapY: number;
  terminalName: string;
  biome: BiomeType;
  landmarks: string[];
  hasFerry?: boolean;
  hasMajorBridge?: string;
  neighbors: string[];
  baseFarePerKm: number;
}

export interface HighwayRoute {
  id: string;
  code: string;
  name: string;
  fromId: string;
  toId: string;
  distanceKm: number;
  estimatedMinutes: number;
  majorBridge?: string;
  hasFerry?: boolean;
  difficulty: 'Easy' | 'Moderate' | 'Challenging' | 'Expert';
}

export type BusCategory =
  | 'Non-AC Intercity'
  | 'Local Express'
  | 'AC Luxury Coach'
  | 'AC Business Multi-Axle'
  | 'AC Sleeper Coach'
  | 'Double-Decker';

export type TransmissionType = 'Manual' | 'Automatic';

export type CoachLiveryPattern =
  | 'jetbus_swoosh'
  | 'hanif_classic_arc'
  | 'sakura_blossom'
  | 'labiba_emerald_ribbon'
  | 'shohagh_star_slash'
  | 'icon_navy_chevron'
  | 'green_line_racing'
  | 'eagle_flame_wing'
  | 'tisha_sky_wave'
  | 'saintmartin_ocean_horizon'
  | 'imperial_royal_crown';

export type CoachFrontStyle = 'single_panoramic' | 'shd_double_glass' | 'classic_split';
export type CoachGrilleStyle = 'hino_bar' | 'scania_trap' | 'volvo_diag' | 'hyundai_wing' | 'shd_mesh' | 'euro_v';
export type CoachHeadlightStyle = 'triple_projector' | 'twin_round_hino' | 'swept_led_blade' | 'stacked_vertical';
export type CoachEngineProfile = 'hino_6cyl' | 'scania_v8' | 'volvo_d11' | 'hyundai_turbo' | 'classic_diesel';
export type CoachHornProfile = 'hino_dual' | 'scania_airchord' | 'volvo_brass' | 'melodic_dhaka' | 'classic_bass';

export interface BusModel {
  id: string;
  chassis: string;
  companyName: string;
  bnCompanyName: string;
  modelName: string;
  category: BusCategory;
  price: number;
  seats: number;
  maxSpeedKmh: number;
  horsePower: number;
  massKg: number;
  gears: number;
  transmissionDefault: TransmissionType;
  fuelCapacityL: number;
  fuelConsumptionPerKm: number;
  fareMultiplier: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  isDoubleDecker?: boolean;
  isSleeper?: boolean;
  isAC: boolean;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  description: string;
  liveryPattern?: CoachLiveryPattern;
  frontStyle?: CoachFrontStyle;
  grilleStyle?: CoachGrilleStyle;
  headlightStyle?: CoachHeadlightStyle;
  engineProfile?: CoachEngineProfile;
  hornProfile?: CoachHornProfile;
  brakePower?: number;
  steerResponse?: number;
  plateNumber?: string;
  routeCorridor?: string;
}

export type BridgeId =
  | 'padma'
  | 'jamuna'
  | 'meghna_gumti'
  | 'muktarpur'
  | 'bhairab'
  | 'kanchpur'
  | 'shah_amanat'
  | 'lalon_shah'
  | 'hardinge'
  | 'rupsha'
  | 'khan_jahan_ali'
  | 'payra'
  | 'bekutia'
  | 'generic';

export type RoadSurfaceKind =
  | 'asphalt'
  | 'regional_two_lane'
  | 'brick_rural'
  | 'concrete_rural'
  | 'damaged_asphalt'
  | 'coastal_marine'
  | 'haor_causeway';

export type FerryCrossingStage =
  | 'none'
  | 'approaching'
  | 'ready_to_board'
  | 'boarding'
  | 'sailing'
  | 'unloading'
  | 'completed';

export interface FerrySnapshot {
  stage: FerryCrossingStage;
  ferryName: string;
  bnFerryName: string;
  riverName: string;
  progress01: number;
  ticketCostBdt: number;
  distToGhatM: number;
}

export type WeatherType =
  | 'clear'
  | 'monsoon_rain'
  | 'flooded_monsoon'
  | 'winter_fog'
  | 'golden_sunset'
  | 'night_clear'
  | 'dusty_summer';
export type GraphicsQuality = 'Low' | 'Medium' | 'High' | 'Ultra';
export type CameraMode = 'chase' | 'cockpit' | 'hood' | 'cinematic';
export type GameMode = 'title' | 'playing' | 'paused';
export type PlayMode = 'career' | 'story' | 'freedrive';

export type RoadEventType =
  | 'traffic_congestion'
  | 'heavy_rain'
  | 'dense_fog'
  | 'flooded_road'
  | 'road_construction'
  | 'police_checkpoint'
  | 'traffic_diversion'
  | 'peaceful_procession'
  | 'festival_traffic'
  | 'roadside_emergency'
  | 'security_encounter'
  | 'robbery_extortion';

export type RobberDifficulty = 'low' | 'medium' | 'high';

export interface RoadEventChoice {
  id: string;
  label: string;
  description: string;
  moneyDelta: number;
  timePenaltySec: number;
  safetyBonus: number;
  outcomeText: string;
}

export interface RoadEventDef {
  type: RoadEventType;
  title: string;
  bnTitle: string;
  description: string;
  requiresStop: boolean;
  speedLimitKmh?: number;
  choices?: RoadEventChoice[];
}

export interface StoryMission {
  id: string;
  chapter: number;
  title: string;
  bnTitle: string;
  subtitle: string;
  fromDistrictId: string;
  toDistrictId: string;
  requiredBusId?: string;
  weather: WeatherType;
  timeOfDay: number; // 0..24
  distanceKm: number;
  targetPassengers: number;
  rewardMoney: number;
  xpReward: number;
  featuredEvents: RoadEventType[];
  briefing: string;
}

export interface HiredDriver {
  id: string;
  name: string;
  busId: string;
  routeLabel: string;
  dailyIncome: number;
  experience: number;
}

export type CodriverFrequency = 'minimal' | 'balanced' | 'frequent';
export type CodriverLanguage = 'bn' | 'en';

export type BusDocumentType =
  | 'driving_license'
  | 'registration'
  | 'fitness'
  | 'tax_token'
  | 'route_permit';

export type BusDocumentStatus = 'valid' | 'expired' | 'missing';

export interface BusDocumentRecord {
  type: BusDocumentType;
  title: string;
  bnTitle: string;
  docNumber: string;
  expiryDate: string;
  status: BusDocumentStatus;
  renewalFeeBdt: number;
  fineBdt: number;
}

export type PoliceCheckpointStage =
  | 'none'
  | 'approaching'
  | 'stop_requested'
  | 'officer_walking'
  | 'inspecting'
  | 'cleared';

export type AccidentSeverity = 'minor' | 'moderate' | 'severe';

export type AccidentTargetKind =
  | 'vehicle'
  | 'barrier'
  | 'tree'
  | 'pole'
  | 'building'
  | 'pedestrian';

export type AccidentPhase =
  | 'none'
  | 'impact_settling'
  | 'inside_cab'
  | 'exiting'
  | 'scene_outside'
  | 'arguing'
  | 'fighting'
  | 'peaceful_settlement'
  | 'police_investigating'
  | 'returning_to_bus';

export interface AccidentStateSnapshot {
  id: string;
  active: boolean;
  phase: AccidentPhase;
  severity: AccidentSeverity;
  targetKind: AccidentTargetKind;
  targetLabel: string;
  impactSpeedKmh: number;
  impactAngleDeg: number;
  busDamagePercent: number;
  otherDriverOut: boolean;
  canFight: boolean;
  isFighting: boolean;
  fightSeparated: boolean;
  policeArrived: boolean;
  emergencyCalled: boolean;
  crowdCount: number;
  passengersExitedCount: number;
  inspectedDamage: boolean;
  talkedToDriver: boolean;
  resolvedOutcome: 'pending' | 'apologized' | 'argued_settled' | 'fined_by_police' | 'repaired_cleared';
  repairCostBdt: number;
  policeFineBdt: number;
  headlineNote: string;
}

export interface SaveState {
  playerName: string;
  companyName: string;
  companyReputation: number;
  money: number;
  xp: number;
  driverLevel: number;
  unlockedBusIds: string[];
  selectedBusId: string;
  completedMissionIds: string[];
  completedRoutes: string[];
  visitedDistrictIds: string[];
  hiredDrivers: HiredDriver[];
  documents: BusDocumentRecord[];
  totalKmDriven: number;
  totalPassengersCarried: number;
  busFuelPercent: number;
  busConditionPercent: number;
  settings: {
    graphicsQuality: GraphicsQuality;
    transmission: TransmissionType;
    steeringSensitivity: number;
    masterVolume: number;
    muted: boolean;
    showTouchControls: boolean;
    drivingControlsV2?: boolean;
    codriverEnabled: boolean;
    codriverVolume: number;
    announcementVolume: number;
    codriverFrequency: CodriverFrequency;
    codriverLanguage: CodriverLanguage;
    codriverMicEnabled: boolean;
    codriverAutoAlerts: boolean;
  };
}

export type RoadType =
  | 'city_road'
  | 'expressway'
  | 'highway'
  | 'flyover'
  | 'toll_road'
  | 'bridge'
  | 'tunnel'
  | 'roundabout'
  | 'village_road'
  | 'narrow_road';

export interface GpsPathPoint {
  dx: number;
  dz: number;
  halfWidth: number;
  roadType: RoadType;
  isJunction?: boolean;
}

export interface ActiveTripState {
  playMode: PlayMode;
  missionId?: string;
  fromDistrict: District;
  toDistrict: District;
  routePathNames?: string[];
  totalDistanceKm: number;
  distanceRemainingKm: number;
  progress01: number;
  passengersOnboard: number;
  maxPassengers: number;
  ticketsSold: number;
  ticketPrice: number;
  fareEarned: number;
  fuelExpense: number;
  tollExpense: number;
  timeOfDay: number; // 0..24
  weather: WeatherType;
  phase: 'at_origin_terminal' | 'en_route' | 'at_stop' | 'arrived_destination';
  nextStopName: string;
  nextStopDistanceKm: number;
  activeEvent: RoadEventDef | null;
  collisionsCount: number;
  passengerSatisfaction: number; // 0..100
}

export interface TelemetrySnapshot {
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number; // -1 = R, 0 = N, 1..12
  fuelPercent: number;
  airPressureBar: number;
  handbrake: boolean;
  headlights: boolean;
  leftIndicator: boolean;
  rightIndicator: boolean;
  hazardLights: boolean;
  doorOpen: boolean;
  clutchPressed: boolean;
  engineRunning: boolean;
  steerAngle: number; // -1..1
  throttle: number; // 0..1
  brake: number; // 0..1
  cameraMode: CameraMode;
  distanceRemainingKm: number;
  progress01: number;
  passengersOnboard: number;
  maxPassengers: number;
  fareEarned: number;
  nearbyTerminal: boolean;
  nearbyStopName: string | null;
  nearbyPetrolPump: boolean;
  speedLimitKmh: number;
  boardingActive: boolean;
  trafficPositions: Array<{ x: number; z: number; type: string }>;
  busWorldZ: number;
  busWorldX: number;
  busHeading: number;
  // Real-time Co-driver & GPS Road Network telemetry
  frontVehicleDistM: number | null;
  frontVehicleType: string | null;
  leftVehicleType: string | null;
  rightVehicleType: string | null;
  motorcycleNearby: boolean;
  upcomingCurveSeverity: number; // 0..1
  tollPlazaAheadM: number | null;
  busStopAheadM: number | null;
  busStopAheadName: string | null;
  marketAheadM: number | null;
  intersectionAheadM: number | null;
  nearbyParkingBay: {
    name: string;
    kind: 'terminal' | 'station' | 'roadside';
    distM: number;
    aligned: boolean;
    parked: boolean;
  } | null;
  currentRoadType: RoadType;
  currentRoadName: string;
  currentLocationName: string;
  currentEnvironment: EnvironmentZone;
  currentEnvironmentLabel: string;
  nextTurnHint: string;
  destinationApproaching: boolean;
  arrivedAtDestination: boolean;
  trafficSignalAhead: { distM: number; state: 'red' | 'yellow' | 'green' } | null;
  gpsPathPoints: GpsPathPoint[];
  robberAheadM: number | null;
  robberSeverity: RobberDifficulty | null;
  robberEncounterActive: boolean;
  policeCheckpointAheadM: number | null;
  policeCheckpointLocation: string | null;
  policeCheckpointStage: PoliceCheckpointStage;
  policeInspectionActive: boolean;
  policePatrolNearbyM: number | null;
  policeResponseActive: boolean;
  busDamagePercent: number;
  accident: AccidentStateSnapshot | null;
  activeBridgeName: string | null;
  activeBridgeId: BridgeId | null;
  currentDistrictName: string;
  currentRoadSurface: RoadSurfaceKind;
  ferry: FerrySnapshot | null;
  weighStationAheadM: number | null;
}
