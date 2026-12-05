import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  BusModel,
  CameraMode,
  District,
  GameMode,
  GpsPathPoint,
  GraphicsQuality,
  PoliceCheckpointStage,
  RoadEventType,
  RobberDifficulty,
  TelemetrySnapshot,
  TransmissionType,
  WeatherType,
} from '../types/game';
import {
  AccidentActionType,
  AccidentController,
  AccidentSpeakerRole,
} from './accidentController';
import { BusAudioEngine } from './audioEngine';
import { buildBusModel, BuiltBus } from './busBuilder';
import { BusPhysicsState, createInitialPhysicsState, DriveInputs, stepBusPhysics } from './busPhysics';
import {
  animateEncounterNpc,
  AnimatedNpcRig,
  createPoliceCheckpointRig,
  createRobberEncounterRig,
} from './encounterBuilder';
import { FerryController } from './ferrySystem';
import { RouteSpline, setActiveRouteSpline } from './roadCurve';
import {
  buildConnectedRoutePlan,
  CHUNK_LENGTH,
  ENVIRONMENT_LABELS,
  getSegmentForChunk,
  RoadRoutePlan,
} from './roadNetwork';
import { createWorldTextures, TextureBundle } from './textures';
import { attachVehicleLabel, createTrafficVehicle, TrafficActor, TrafficKind } from './trafficBuilder';
import { createVehicleLabelSprite, LabelPlacementEntry, updateWorldVehicleLabels } from './vehicleLabels';
import { BangladeshWorldStreamer } from './worldStreamer';

const _camTargetPos = new THREE.Vector3();
const _camLookAt = new THREE.Vector3();
const _worldPos = new THREE.Vector3();
const _localOffset = new THREE.Vector3();

interface WorldEncounter {
  id: string;
  kind: 'robber' | 'police_checkpoint';
  z: number;
  locationLabel?: string;
  severity: RobberDifficulty;
  state:
    | 'pending'
    | 'active'
    | 'officer_walking'
    | 'stopped_modal'
    | 'avoided'
    | 'escaped'
    | 'police_cleared'
    | 'paid';
  inspectionStage?: PoliceCheckpointStage;
  spawned: boolean;
  group: THREE.Group | null;
  npcs: AnimatedNpcRig[];
  torchFlames: THREE.Mesh[];
  torchLights: THREE.PointLight[];
  redBeaconMat?: THREE.MeshBasicMaterial;
  blueBeaconMat?: THREE.MeshBasicMaterial;
  barrierPivot?: THREE.Group;
  barrierLiftProgress?: number;
  officerWalkProgress?: number;
  officerStartLocal?: THREE.Vector3;
  officerTargetLocal?: THREE.Vector3;
  officerLookLocal?: THREE.Vector3;
  rigDispose?: () => void;
  barrierWorldX: number;
  barrierHalfWidth: number;
  hitBarrier: boolean;
  hornScared: boolean;
}

interface PoliceEmergencyUnit {
  mesh: THREE.Group;
  redMat?: THREE.MeshBasicMaterial;
  blueMat?: THREE.MeshBasicMaterial;
  z: number;
  targetZ: number;
  encounterId: string;
  arrivedTimer: number;
}

export interface EngineCallbacks {
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onCollision: () => void;
  onArriveDestination: () => void;
  onReachRoadEventTrigger: (progress01: number) => void;
  onAutoBoardPassenger?: (count: number) => void;
  onAutoDropPassenger?: (count: number) => void;
  onParkSuccess?: (zoneName: string, kind: 'terminal' | 'station' | 'roadside', rewardBdt: number) => void;
  onEncounterStop?: (
    kind: 'robber' | 'police_checkpoint',
    severity: RobberDifficulty,
    encounterId: string,
    locationLabel?: string
  ) => void;
  onEncounterResolved?: (
    outcome: 'avoided' | 'escaped' | 'police_cleared' | 'checkpoint_passed',
    severity: RobberDifficulty,
    hitBarrier: boolean
  ) => void;
  onCheckpointSkipped?: (locationLabel: string, fineBdt: number) => void;
  onAccidentSpeak?: (role: AccidentSpeakerRole, bnText: string, interrupt?: boolean) => void;
  onAccidentOutcome?: (outcome: {
    moneyDelta: number;
    reputationDelta: number;
    conditionDelta: number;
    satisfactionDelta: number;
    passengersExited: number;
    label: string;
  }) => void;
}

export class BusSimulatorEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private keyLight: THREE.DirectionalLight;
  private fillLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private skyDome: THREE.Mesh;
  private skyMat: THREE.MeshBasicMaterial;
  private textures: TextureBundle;
  private isSoftwareGl: boolean;
  private maxAniso: number;

  private audio: BusAudioEngine;
  private builtBus: BuiltBus | null = null;
  private cubeRenderTarget: THREE.WebGLCubeRenderTarget | null = null;
  private cubeCamera: THREE.CubeCamera | null = null;
  private cubeFrameCounter = 0;
  private wiperPhase = 0;
  private routePlan: RoadRoutePlan | null = null;
  private routeSpline: RouteSpline = new RouteSpline(null);
  private worldStreamer: BangladeshWorldStreamer | null = null;
  private trafficActors: TrafficActor[] = [];
  private rainPoints: THREE.Points | null = null;
  private boardingGroup: THREE.Group;
  private boardingPassengers: Array<{
    mesh: THREE.Group;
    progress: number;
    startPos: THREE.Vector3;
    endPos: THREE.Vector3;
    mode: 'board' | 'exit';
  }> = [];
  private playerLabelSprite: THREE.Sprite | null = null;
  private autoBoardTimer = 0;
  private completedParkingKeys = new Set<string>();
  private parkHoldTimer = 0;
  private currentSignalState: 'red' | 'yellow' | 'green' = 'green';
  private baseSunIntensity = 1.75;
  private baseHemiIntensity = 0.72;
  private tunnelDimFactor = 0;
  private wasPlaying = false;
  private engineStartupTimer = 0;
  private blinkPhaseTimer = 0;
  private prevBlinkOn = false;
  private worldEncounters: WorldEncounter[] = [];
  private policeResponder: PoliceEmergencyUnit | null = null;
  private accidentCtrl: AccidentController;
  private ferryCtrl: FerryController;
  private lastHornMs = 0;
  private lastSplashMs = 0;
  private elapsedSimSec = 0;

  private physics: BusPhysicsState;
  private activeBus: BusModel;
  private fromDistrict: District;
  private toDistrict: District;
  private totalDistanceKm = 18;
  private weather: WeatherType = 'clear';
  private timeOfDay = 9.0;
  private graphicsQuality: GraphicsQuality = 'High';
  private transmission: TransmissionType = 'Automatic';
  private steeringSensitivity = 1.0;
  private gameMode: GameMode = 'title';
  private cameraMode: CameraMode = 'chase';
  private activeEvent: RoadEventType | null = null;

  private heldKeys = new Set<string>();
  private touchInputs: DriveInputs = { throttle: 0, brake: 0, steerInput: 0, clutch: false };
  private touchSteerLeft = false;
  private touchSteerRight = false;
  private doorAnim = 0;
  private passengersOnboard = 0;
  private fareEarned = 0;
  private destinationTriggered = false;
  private eventTriggerMarks = new Set<number>();

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = performance.now();
  private lastHudPushMs = 0;
  private titleAngle = 0;
  private callbacks: EngineCallbacks;

  constructor(
    container: HTMLElement,
    initialBus: BusModel,
    fromDistrict: District,
    toDistrict: District,
    audio: BusAudioEngine,
    callbacks: EngineCallbacks
  ) {
    this.container = container;
    this.activeBus = initialBus;
    this.fromDistrict = fromDistrict;
    this.toDistrict = toDistrict;
    this.audio = audio;
    this.callbacks = callbacks;
    this.physics = createInitialPhysicsState(100);

    this.isSoftwareGl = (() => {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(this.renderer.domElement);
    this.maxAniso = this.renderer.capabilities.getMaxAnisotropy();

    this.scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(58, w / h, 0.15, 560);
    this.camera.position.set(12, 4.5, -14);

    this.hemiLight = new THREE.HemisphereLight('#bae6fd', '#3a4f25', 0.72);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight('#fff8eb', 1.75);
    this.keyLight.position.set(38, 72, -28);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.radius = 2.6;
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 195;
    const d = 52;
    this.keyLight.shadow.camera.left = -d;
    this.keyLight.shadow.camera.right = d;
    this.keyLight.shadow.camera.top = d;
    this.keyLight.shadow.camera.bottom = -d;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight, this.keyLight.target);

    // Subtle sky/ground GI fill light without washing out shadows
    this.fillLight = new THREE.DirectionalLight('#bae6fd', 0.45);
    this.fillLight.position.set(-32, 36, 44);
    this.scene.add(this.fillLight, this.fillLight.target);

    this.textures = createWorldTextures(this.maxAniso);

    // Atmospheric Sky Dome with Volumetric-Look Cumulus Clouds
    this.skyMat = new THREE.MeshBasicMaterial({
      map: this.textures.skyClouds,
      side: THREE.BackSide,
      fog: false,
      color: '#ffffff',
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(430, 28, 18), this.skyMat);
    this.scene.add(this.skyDome);

    this.boardingGroup = new THREE.Group();
    this.scene.add(this.boardingGroup);

    this.accidentCtrl = new AccidentController(this.scene, {
      speakBangla: (role, bnText, interrupt) =>
        this.callbacks.onAccidentSpeak?.(role, bnText, interrupt),
      playCrash: (severity) => this.audio.playHeavyCrashImpact(severity),
      playDoor: (open) => this.audio.playDoorSound(open),
      playWhistle: () => this.audio.playPoliceWhistleTrill(),
      playSiren: (dur) => this.audio.playPoliceSiren(dur),
      playDispatch: () => this.audio.playEmergencyDispatch(),
      onOutcome: (outcome) => this.callbacks.onAccidentOutcome?.(outcome),
    });

    this.ferryCtrl = new FerryController(this.scene);

    this.initRainSystem();
    this.rebuildWorldAndBus(initialBus, fromDistrict, toDistrict, 18, 100);
    this.applyAtmosphere();

    if (!this.isSoftwareGl) {
      this.cubeRenderTarget = new THREE.WebGLCubeRenderTarget(256, {
        generateMipmaps: true,
        minFilter: THREE.LinearMipmapLinearFilter,
      });
      this.cubeCamera = new THREE.CubeCamera(0.6, 260, this.cubeRenderTarget);

      const composer = new EffectComposer(this.renderer);
      composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      composer.setSize(w, h);
      composer.addPass(new RenderPass(this.scene, this.camera));
      const bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.14, 0.35, 1.06);
      composer.addPass(bloom);
      composer.addPass(new OutputPass());
      this.bloomPass = bloom;
      this.composer = composer;
      this.renderer.compile(this.scene, this.camera);
    }

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);

    this.lastTimeMs = performance.now();
    this.tick();
  }

  private initRainSystem(): void {
    const count = 950;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 60;
      pos[i * 3 + 1] = Math.random() * 24;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 60;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: '#cbd5e1',
      size: 0.16,
      transparent: true,
      opacity: 0.65,
    });
    this.rainPoints = new THREE.Points(geo, mat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);
  }

  public rebuildWorldAndBus(
    bus: BusModel,
    from: District,
    to: District,
    distanceKm: number,
    fuelPercent: number
  ): void {
    this.activeBus = bus;
    this.audio.setBusAudioProfile(bus.engineProfile, bus.hornProfile);
    this.fromDistrict = from;
    this.toDistrict = to;
    this.totalDistanceKm = distanceKm;
    this.destinationTriggered = false;
    this.eventTriggerMarks.clear();

    if (this.builtBus) {
      if (this.playerLabelSprite) {
        this.builtBus.root.remove(this.playerLabelSprite);
        (this.playerLabelSprite.material as THREE.SpriteMaterial).dispose();
        this.playerLabelSprite = null;
      }
      this.scene.remove(this.builtBus.root);
      this.builtBus.dispose();
    }
    const routeLabel = `${from.name.toUpperCase()} ⇄ ${to.name.toUpperCase()}`;
    this.builtBus = buildBusModel(
      bus,
      this.maxAniso,
      this.textures,
      routeLabel,
      this.isSoftwareGl
    );
    this.playerLabelSprite = createVehicleLabelSprite(
      bus.companyName,
      bus.modelName,
      bus.accentColor || '#10b981'
    );
    this.playerLabelSprite.position.set(0, bus.heightM + 0.65, 0);
    this.builtBus.root.add(this.playerLabelSprite);
    this.cubeFrameCounter = 0;
    this.scene.add(this.builtBus.root);

    if (this.worldStreamer) {
      this.worldStreamer.dispose();
    }
    this.routePlan = buildConnectedRoutePlan(from, to, distanceKm);
    this.routeSpline = new RouteSpline(this.routePlan);
    setActiveRouteSpline(this.routeSpline);

    this.worldStreamer = new BangladeshWorldStreamer(
      this.scene,
      this.textures,
      this.routePlan,
      this.routeSpline,
      this.maxAniso
    );

    for (const t of this.trafficActors) {
      (t.labelSprite.material as THREE.SpriteMaterial).dispose();
      t.brakeMat?.dispose();
      this.scene.remove(t.mesh);
    }
    this.trafficActors = [];

    this.physics = createInitialPhysicsState(fuelPercent);
    this.engineStartupTimer = 0;
    this.blinkPhaseTimer = 0;
    this.prevBlinkOn = false;
    this.passengersOnboard = 0;
    this.fareEarned = 0;
    this.autoBoardTimer = 0;
    this.parkHoldTimer = 0;
    this.completedParkingKeys.clear();
    this.ferryCtrl.reset();
    this.clearEncountersAndPolice();
    if (this.accidentCtrl.isActive()) {
      this.accidentCtrl.performAction('resume_driving', this.routeSpline);
    }
    this.builtBus.setDamageVisuals(this.accidentCtrl.getCumulativeDamage01(), 0);

    this.worldStreamer.update(this.physics.z, this.activeEvent);
    this.planTripEncounters();
    this.spawnInitialTraffic();
  }

  public boardFerry(): { ok: boolean; ticketCost: number } {
    this.audio.init();
    const res = this.ferryCtrl.boardFerry();
    if (res.ok) {
      this.audio.playFerryHorn();
    }
    return res;
  }

  public skipFerry(): void {
    this.ferryCtrl.skipCrossing();
  }

  public performAccidentAction(action: AccidentActionType): void {
    this.audio.init();
    this.accidentCtrl.performAction(action, this.routeSpline);
  }

  public repairBusVisualDamage(): void {
    this.accidentCtrl.repairDamage();
    this.builtBus?.setDamageVisuals(0, 0);
  }

  private clearEncountersAndPolice(): void {
    for (const enc of this.worldEncounters) {
      enc.rigDispose?.();
      enc.rigDispose = undefined;
      if (enc.group) {
        this.scene.remove(enc.group);
        enc.group = null;
      }
    }
    this.worldEncounters = [];
    if (this.policeResponder) {
      this.scene.remove(this.policeResponder.mesh);
      this.policeResponder = null;
    }
  }

  private planTripEncounters(): void {
    if (!this.routePlan) return;
    const totalChunks = this.routePlan.totalChunks;
    const isNight = this.weather === 'night_clear' || this.timeOfDay >= 19 || this.timeOfDay <= 5.5;

    // Collect isolated candidate chunks suitable for robbers/extortionists
    const isolatedChunks: number[] = [];
    for (let c = 4; c <= totalChunks - 4; c++) {
      const seg = getSegmentForChunk(this.routePlan, c);
      if (
        seg.roadType === 'highway' ||
        seg.roadType === 'village_road' ||
        seg.roadType === 'narrow_road' ||
        seg.roadType === 'expressway'
      ) {
        isolatedChunks.push(c);
      }
    }

    // Unpredictable robber / extortionist spawns (never guaranteed on every journey!)
    const baseAmbushChance = isNight ? 0.56 : 0.34;
    const usedChunks = new Set<number>();

    if (isolatedChunks.length > 0 && Math.random() < baseAmbushChance) {
      const chosenChunk = isolatedChunks[Math.floor(Math.random() * isolatedChunks.length)];
      usedChunks.add(chosenChunk);
      const seg = getSegmentForChunk(this.routePlan, chosenChunk);
      const roll = Math.random();
      const severity: RobberDifficulty =
        isNight || seg.roadType === 'narrow_road'
          ? roll < 0.25
            ? 'low'
            : roll < 0.65
              ? 'medium'
              : 'high'
          : roll < 0.45
            ? 'low'
            : roll < 0.85
              ? 'medium'
              : 'high';

      this.worldEncounters.push({
        id: `rob_${chosenChunk}_${Date.now()}`,
        kind: 'robber',
        z: chosenChunk * CHUNK_LENGTH + 48,
        severity,
        state: 'pending',
        spawned: false,
        group: null,
        npcs: [],
        torchFlames: [],
        torchLights: [],
        barrierWorldX: 0,
        barrierHalfWidth: 1.5,
        hitBarrier: false,
        hornScared: false,
      });

      // Occasional second ambush on long night runs only
      if (isNight && totalChunks >= 65 && Math.random() < 0.28) {
        const farCandidates = isolatedChunks.filter((c) => Math.abs(c - chosenChunk) >= 18);
        if (farCandidates.length > 0) {
          const secondChunk = farCandidates[Math.floor(Math.random() * farCandidates.length)];
          usedChunks.add(secondChunk);
          this.worldEncounters.push({
            id: `rob_${secondChunk}_${Date.now() + 1}`,
            kind: 'robber',
            z: secondChunk * CHUNK_LENGTH + 52,
            severity: Math.random() < 0.5 ? 'medium' : 'high',
            state: 'pending',
            spawned: false,
            group: null,
            npcs: [],
            torchFlames: [],
            torchLights: [],
            barrierWorldX: 0,
            barrierHalfWidth: 1.5,
            hitBarrier: false,
            hornScared: false,
          });
        }
      }
    }

    // Randomized Interactive Bangladeshi Police Checkpoints (highways, bridge approaches, city entrances, rural roads)
    // Not triggered on every journey (~65% of journeys get 1-2 randomized checkposts)
    if (Math.random() < 0.65) {
      const checkpointCandidates: Array<{ chunk: number; label: string }> = [];
      for (let c = 3; c <= totalChunks - 4; c++) {
        let tooClose = false;
        for (const u of usedChunks) {
          if (Math.abs(c - u) < 7) {
            tooClose = true;
            break;
          }
        }
        if (tooClose) continue;
        const seg = getSegmentForChunk(this.routePlan, c);
        if (seg.roadType === 'bridge' && c > 3) {
          checkpointCandidates.push({ chunk: c - 1, label: 'Bridge Approach Checkpost' });
        } else if (seg.roadType === 'city_road') {
          checkpointCandidates.push({ chunk: c, label: 'City Entrance Checkpost' });
        } else if (seg.roadType === 'village_road' || seg.roadType === 'narrow_road') {
          checkpointCandidates.push({ chunk: c, label: 'Rural Road Checkpost' });
        } else if (
          seg.roadType === 'highway' ||
          seg.roadType === 'expressway' ||
          seg.roadType === 'toll_road'
        ) {
          checkpointCandidates.push({ chunk: c, label: 'Highway Police Checkpost' });
        }
      }

      if (checkpointCandidates.length > 0) {
        const firstPick =
          checkpointCandidates[Math.floor(Math.random() * checkpointCandidates.length)];
        usedChunks.add(firstPick.chunk);
        this.worldEncounters.push({
          id: `cp_${firstPick.chunk}_${Date.now()}`,
          kind: 'police_checkpoint',
          z: firstPick.chunk * CHUNK_LENGTH + 48,
          locationLabel: firstPick.label,
          severity: 'low',
          state: 'pending',
          inspectionStage: 'none',
          spawned: false,
          group: null,
          npcs: [],
          torchFlames: [],
          torchLights: [],
          barrierLiftProgress: 0,
          officerWalkProgress: 0,
          barrierWorldX: 0,
          barrierHalfWidth: 0,
          hitBarrier: false,
          hornScared: false,
        });

        // Optional second checkpoint in a different zone on longer routes
        if (totalChunks >= 45 && Math.random() < 0.42) {
          const secondPool = checkpointCandidates.filter(
            (cand) =>
              Math.abs(cand.chunk - firstPick.chunk) >= 16 && cand.label !== firstPick.label
          );
          if (secondPool.length > 0) {
            const secondPick = secondPool[Math.floor(Math.random() * secondPool.length)];
            usedChunks.add(secondPick.chunk);
            this.worldEncounters.push({
              id: `cp_${secondPick.chunk}_${Date.now() + 2}`,
              kind: 'police_checkpoint',
              z: secondPick.chunk * CHUNK_LENGTH + 48,
              locationLabel: secondPick.label,
              severity: 'low',
              state: 'pending',
              inspectionStage: 'none',
              spawned: false,
              group: null,
              npcs: [],
              torchFlames: [],
              torchLights: [],
              barrierLiftProgress: 0,
              officerWalkProgress: 0,
              barrierWorldX: 0,
              barrierHalfWidth: 0,
              hitBarrier: false,
              hornScared: false,
            });
          }
        }
      }
    }
  }

  private spawnInitialTraffic(): void {
    const kinds: TrafficKind[] = [
      'bus',
      'car',
      'minibus',
      'truck',
      'motorcycle',
      'bus',
      'cng',
      'covered_van',
      'microbus',
      'easy_bike',
      'bus',
      'rickshaw',
      'bus',
      'police',
      'ambulance',
    ];
    const count = this.graphicsQuality === 'Low' ? 14 : this.graphicsQuality === 'Medium' ? 20 : 28;
    let busVariantCounter = 0;
    for (let i = 0; i < count; i++) {
      const kind = kinds[i % kinds.length];
      const variantSeed = kind === 'bus' ? busVariantCounter++ : i;
      const mesh = createTrafficVehicle(kind, variantSeed);
      const { sprite: labelSprite, spec } = attachVehicleLabel(mesh, kind, variantSeed);
      const dir: 1 | -1 = i % 2 === 0 ? 1 : -1;
      // 3-lane directional spread on wide multi-lane highways (-0.78 outer slow, -0.50 mid, -0.22 fast)
      const isSlow =
        kind === 'rickshaw' ||
        kind === 'cng' ||
        kind === 'truck' ||
        kind === 'easy_bike' ||
        kind === 'covered_van';
      const isFast =
        kind === 'car' ||
        kind === 'police' ||
        kind === 'ambulance' ||
        kind === 'motorcycle' ||
        kind === 'microbus';
      const baseLaneRatio =
        dir === 1
          ? isSlow
            ? -0.78
            : isFast
              ? i % 4 === 0
                ? -0.22
                : -0.48
              : -0.5
          : isSlow
            ? 0.78
            : isFast
              ? i % 4 === 1
                ? 0.24
                : 0.52
              : 0.54;
      const z = this.physics.z + 45 + i * 34;
      const road = this.routeSpline.sampleAt(z);
      const effectiveRatio =
        road.lanes <= 2 ? (dir === 1 ? -0.52 : 0.52) : baseLaneRatio;
      const laneX = effectiveRatio * road.halfWidth;
      const worldX = road.centerX + laneX;
      mesh.position.set(worldX, road.elevationY, z);
      mesh.rotation.order = 'YXZ';
      mesh.rotation.y = road.tangentAngle + (dir === -1 ? Math.PI : 0);
      mesh.rotation.x = dir === 1 ? -road.pitchAngle : road.pitchAngle;
      this.scene.add(mesh);
      this.trafficActors.push({
        mesh,
        labelSprite,
        labelHeight: spec.labelHeight,
        displayName: spec.displayName,
        modelName: spec.modelName,
        kind,
        x: worldX,
        z,
        laneX,
        laneRatio: baseLaneRatio,
        baseLaneRatio,
        overtakeTimer: 0,
        speedMs: spec.baseSpeedMs,
        baseSpeedMs: spec.baseSpeedMs,
        accelerationMs2: spec.accelerationMs2,
        direction: dir,
        halfW: spec.halfW,
        halfL: spec.halfL,
        brakeMat: mesh.userData.brakeMat as THREE.MeshStandardMaterial | undefined,
        policeRedMat: mesh.userData.policeRedMat as THREE.MeshBasicMaterial | undefined,
        policeBlueMat: mesh.userData.policeBlueMat as THREE.MeshBasicMaterial | undefined,
      });
    }
  }

  public setSimulationParams(params: {
    gameMode: GameMode;
    weather: WeatherType;
    timeOfDay: number;
    graphicsQuality: GraphicsQuality;
    transmission: TransmissionType;
    steeringSensitivity: number;
    activeEvent: RoadEventType | null;
    passengersOnboard: number;
    fareEarned: number;
  }): void {
    const weatherChanged = this.weather !== params.weather || this.timeOfDay !== params.timeOfDay;
    const qualityChanged = this.graphicsQuality !== params.graphicsQuality;

    if (params.gameMode === 'playing' && !this.wasPlaying) {
      if (this.physics.engineRunning) {
        this.engineStartupTimer = 0;
        this.audio.playEngineStart();
      }
    } else if (params.gameMode !== 'playing' && this.wasPlaying) {
      this.handleWindowBlur();
    }
    this.wasPlaying = params.gameMode === 'playing';

    this.gameMode = params.gameMode;
    this.weather = params.weather;
    this.timeOfDay = params.timeOfDay;
    this.graphicsQuality = params.graphicsQuality;
    this.transmission = params.transmission;
    this.steeringSensitivity = params.steeringSensitivity;
    this.activeEvent = params.activeEvent;
    this.passengersOnboard = params.passengersOnboard;
    this.fareEarned = params.fareEarned;

    if (weatherChanged) this.applyAtmosphere();
    if (qualityChanged) this.applyQualitySettings();
  }

  private applyQualitySettings(): void {
    const pr =
      this.isSoftwareGl
        ? 1
        : this.graphicsQuality === 'Low'
          ? 0.9
          : this.graphicsQuality === 'Medium'
            ? 1.25
            : this.graphicsQuality === 'High'
              ? Math.min(window.devicePixelRatio, 1.75)
              : Math.min(window.devicePixelRatio, 2.5);
    this.renderer.setPixelRatio(pr);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.graphicsQuality !== 'Low';
    this.keyLight.castShadow = !this.isSoftwareGl && this.graphicsQuality !== 'Low';
    const shadowRes = this.graphicsQuality === 'Ultra' || this.graphicsQuality === 'High' ? 2048 : 1024;
    if (this.keyLight.shadow.mapSize.width !== shadowRes) {
      this.keyLight.shadow.mapSize.set(shadowRes, shadowRes);
      this.keyLight.shadow.map?.dispose();
      this.keyLight.shadow.map = null;
    }
    if (this.composer) {
      this.composer.setPixelRatio(pr);
    }
    if (this.bloomPass) {
      this.bloomPass.strength = this.graphicsQuality === 'Ultra' ? 0.18 : 0.12;
    }
    if (
      this.builtBus &&
      (this.graphicsQuality === 'Low' || this.graphicsQuality === 'Medium' || this.isSoftwareGl)
    ) {
      for (const mat of this.builtBus.reflectiveMaterials) {
        if (mat.envMap !== null) {
          mat.envMap = null;
          mat.needsUpdate = true;
        }
      }
    }
  }

  private applyAtmosphere(): void {
    let skyHex = '#8bc8f2';
    let domeTint = '#ffffff';
    let fogDensity = 0.00055;
    let sunColor = '#fff8eb';
    let sunInt = 1.75;
    let hemiInt = 0.72;
    let fillInt = 0.45;
    let isWet = false;
    let isNight = false;

    if (this.weather === 'flooded_monsoon') {
      skyHex = '#334155';
      domeTint = '#475569';
      fogDensity = 0.0068;
      sunColor = '#94a3b8';
      sunInt = 0.78;
      hemiInt = 0.55;
      fillInt = 0.3;
      isWet = true;
    } else if (this.weather === 'monsoon_rain') {
      skyHex = '#475569';
      domeTint = '#64748b';
      fogDensity = 0.0052;
      sunColor = '#cbd5e1';
      sunInt = 0.92;
      hemiInt = 0.6;
      fillInt = 0.35;
      isWet = true;
    } else if (this.weather === 'winter_fog') {
      skyHex = '#cbd5e1';
      domeTint = '#cbd5e1';
      fogDensity = 0.015;
      sunColor = '#e2e8f0';
      sunInt = 0.82;
      hemiInt = 0.68;
      fillInt = 0.4;
    } else if (this.weather === 'dusty_summer') {
      skyHex = '#d6b88d';
      domeTint = '#e7d2b0';
      fogDensity = 0.0038;
      sunColor = '#fef08a';
      sunInt = 1.88;
      hemiInt = 0.74;
      fillInt = 0.48;
    } else if (this.weather === 'golden_sunset') {
      skyHex = '#fb923c';
      domeTint = '#fdba74';
      fogDensity = 0.0018;
      sunColor = '#fdba74';
      sunInt = 1.55;
      hemiInt = 0.64;
      fillInt = 0.42;
    } else if (this.weather === 'night_clear' || this.timeOfDay >= 19 || this.timeOfDay <= 5.2) {
      skyHex = '#070b14';
      domeTint = '#0f172a';
      fogDensity = 0.0046;
      sunColor = '#93c5fd';
      sunInt = 0.4;
      hemiInt = 0.28;
      fillInt = 0.2;
      isNight = true;
    }

    this.baseSunIntensity = sunInt;
    this.baseHemiIntensity = hemiInt;

    const col = new THREE.Color(skyHex);
    this.scene.background = col;
    this.scene.fog = new THREE.FogExp2(skyHex, fogDensity);
    this.skyMat.color.set(domeTint);
    this.keyLight.color.set(sunColor);
    this.keyLight.intensity = sunInt;
    this.hemiLight.intensity = hemiInt;
    this.fillLight.intensity = fillInt;

    if (this.rainPoints) {
      this.rainPoints.visible =
        this.weather === 'monsoon_rain' || this.weather === 'flooded_monsoon';
    }
    this.worldStreamer?.setWetRoad(isWet);
    if (isNight && !this.physics.headlights) this.physics.headlights = true;
  }

  public setTouchInput(partial: Partial<DriveInputs>): void {
    Object.assign(this.touchInputs, partial);
  }

  public setTouchSteer(side: 'left' | 'right', pressed: boolean): void {
    if (side === 'left') this.touchSteerLeft = pressed;
    else this.touchSteerRight = pressed;
  }

  public triggerAction(
    action:
      | 'horn'
      | 'headlights'
      | 'handbrake'
      | 'door'
      | 'leftIndicator'
      | 'rightIndicator'
      | 'hazard'
      | 'ignition'
      | 'camera'
      | 'gearUp'
      | 'gearDown'
      | 'reverse'
      | 'refuel'
  ): void {
    this.audio.init();
    switch (action) {
      case 'horn':
        this.lastHornMs = performance.now();
        this.audio.playHorn();
        break;
      case 'headlights':
        if (this.physics.engineRunning) {
          this.physics.headlights = !this.physics.headlights;
        }
        break;
      case 'ignition':
        this.physics.engineRunning = !this.physics.engineRunning;
        if (this.physics.engineRunning) {
          this.engineStartupTimer = 0;
          this.physics.headlights = true;
          this.audio.playEngineStart();
        } else {
          this.audio.playEngineShutdown();
        }
        break;
      case 'handbrake':
        this.physics.handbrake = !this.physics.handbrake;
        this.audio.playAirBrake();
        break;
      case 'door':
        if (Math.abs(this.physics.speedMs) < 1.2) {
          this.physics.doorOpen = !this.physics.doorOpen;
          this.audio.playDoorSound(this.physics.doorOpen);
        }
        break;
      case 'leftIndicator':
        this.physics.leftIndicator = !this.physics.leftIndicator;
        if (this.physics.leftIndicator) {
          this.physics.rightIndicator = false;
          this.physics.hazardLights = false;
          this.blinkPhaseTimer = 0;
        }
        break;
      case 'rightIndicator':
        this.physics.rightIndicator = !this.physics.rightIndicator;
        if (this.physics.rightIndicator) {
          this.physics.leftIndicator = false;
          this.physics.hazardLights = false;
          this.blinkPhaseTimer = 0;
        }
        break;
      case 'hazard':
        this.physics.hazardLights = !this.physics.hazardLights;
        if (this.physics.hazardLights) {
          this.physics.leftIndicator = false;
          this.physics.rightIndicator = false;
          this.blinkPhaseTimer = 0;
        }
        break;
      case 'camera': {
        const order: CameraMode[] = ['chase', 'cockpit', 'hood', 'cinematic'];
        this.cameraMode = order[(order.indexOf(this.cameraMode) + 1) % order.length];
        break;
      }
      case 'gearUp':
        if (this.physics.gear < this.activeBus.gears) {
          this.physics.gear++;
          this.audio.playGearShift();
        }
        break;
      case 'gearDown':
        if (this.physics.gear > -1) {
          this.physics.gear--;
          this.audio.playGearShift();
        }
        break;
      case 'reverse':
        this.physics.gear = this.physics.gear === -1 ? 1 : -1;
        this.audio.playGearShift();
        break;
      case 'refuel':
        this.physics.fuelPercent = 100;
        break;
    }
  }

  private getDoorWorldPosition(): THREE.Vector3 {
    const doorLocal = new THREE.Vector3(-this.activeBus.widthM / 2 - 0.35, 0, this.activeBus.lengthM / 2 - 1.1);
    doorLocal.applyAxisAngle(_worldPos.set(0, 1, 0), this.physics.heading);
    return new THREE.Vector3(this.physics.x + doorLocal.x, this.physics.y, this.physics.z + doorLocal.z);
  }

  private createAnimatedPassengerMesh(seed: number): THREE.Group {
    const person = new THREE.Group();
    const shirt = new THREE.Mesh(
      new THREE.BoxGeometry(0.4, 0.62, 0.22),
      new THREE.MeshStandardMaterial({ color: ['#0ea5e9', '#10b981', '#f59e0b', '#f43f5e'][seed % 4] })
    );
    shirt.position.y = 1.02;
    const pants = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.7, 0.2),
      new THREE.MeshStandardMaterial({ color: '#1e293b' })
    );
    pants.position.y = 0.35;
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 8, 8),
      new THREE.MeshStandardMaterial({ color: '#b47b56' })
    );
    head.position.y = 1.5;
    person.add(pants, shirt, head);
    return person;
  }

  public spawnBoardingAnimation(count: number, startWorldPos?: THREE.Vector3): void {
    const toSpawn = Math.min(6, Math.max(1, count));
    const doorPos = this.getDoorWorldPosition();
    for (let i = 0; i < toSpawn; i++) {
      const person = this.createAnimatedPassengerMesh(i);
      const startPos = startWorldPos
        ? startWorldPos.clone()
        : new THREE.Vector3(doorPos.x - 4.0 - i * 0.55, doorPos.y, doorPos.z + 2.2 + i * 0.45);
      person.position.copy(startPos);
      this.boardingGroup.add(person);
      this.boardingPassengers.push({
        mesh: person,
        progress: startWorldPos ? 0 : -i * 0.22,
        startPos,
        endPos: doorPos.clone(),
        mode: 'board',
      });
    }
  }

  public spawnExitingAnimation(count: number): void {
    const toSpawn = Math.min(4, Math.max(1, count));
    const doorPos = this.getDoorWorldPosition();
    for (let i = 0; i < toSpawn; i++) {
      const person = this.createAnimatedPassengerMesh(i + 2);
      const endPos = new THREE.Vector3(doorPos.x - 3.6 - i * 0.45, doorPos.y, doorPos.z + 1.4 + i * 0.35);
      person.position.copy(doorPos);
      this.boardingGroup.add(person);
      this.boardingPassengers.push({
        mesh: person,
        progress: -i * 0.2,
        startPos: doorPos.clone(),
        endPos,
        mode: 'exit',
      });
    }
  }

  private gatherInputs(): DriveInputs {
    const up = this.heldKeys.has('KeyW') || this.heldKeys.has('ArrowUp');
    const down = this.heldKeys.has('KeyS') || this.heldKeys.has('ArrowDown');
    const left = this.heldKeys.has('KeyA') || this.heldKeys.has('ArrowLeft') || this.touchSteerLeft;
    const right = this.heldKeys.has('KeyD') || this.heldKeys.has('ArrowRight') || this.touchSteerRight;
    const clutch = this.heldKeys.has('ShiftLeft') || this.touchInputs.clutch;

    const throttle = Math.max(up ? 1 : 0, this.touchInputs.throttle);
    const brake = Math.max(down ? 1 : 0, this.touchInputs.brake);
    let steerInput = this.touchInputs.steerInput;
    if (left && !right) steerInput = 1;
    else if (right && !left) steerInput = -1;
    else if (left && right) steerInput = 0;

    return { throttle, brake, steerInput, clutch };
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastTimeMs) / 1000;
    this.lastTimeMs = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsedSimSec += dt;

    const inputs = this.gatherInputs();

    const accidentActive = this.accidentCtrl.isActive();

    if (accidentActive) {
      this.physics.speedMs = 0;
      this.physics.handbrake = true;
      this.physics.hazardLights = true;
      this.physics.engineRunning = false;
      this.physics.rpm = Math.max(0, this.physics.rpm - dt * 1200);
      this.physics.collisionShake = Math.max(0, this.physics.collisionShake - dt * 3.5);
      const forcedDoor = this.accidentCtrl.getPassengerDoorOverride();
      if (forcedDoor !== null) {
        this.physics.doorOpen = forcedDoor;
      }
    } else if (this.physics.engineRunning) {
      this.engineStartupTimer = Math.min(1, this.engineStartupTimer + dt * 0.92);
    } else {
      this.engineStartupTimer = 0;
    }

    let ferryOverriding = false;
    if (this.gameMode === 'playing') {
      if (!accidentActive) {
        const ferryTick = this.ferryCtrl.step(
          dt,
          this.physics.z,
          Math.abs(this.physics.speedMs) * 3.6,
          this.routeSpline
        );
        if (ferryTick.completedNow && ferryTick.exitZ !== undefined && ferryTick.busPos) {
          this.physics.x = ferryTick.busPos.x;
          this.physics.y = ferryTick.busPos.y;
          this.physics.z = ferryTick.exitZ;
          this.physics.heading = ferryTick.busPos.yaw;
          this.physics.speedMs = 4.5;
          this.audio.playFerryHorn();
        } else if (ferryTick.isOverridingBus && ferryTick.busPos) {
          ferryOverriding = true;
          this.physics.x = ferryTick.busPos.x;
          this.physics.y = ferryTick.busPos.y;
          this.physics.z = ferryTick.busPos.z;
          this.physics.heading = ferryTick.busPos.yaw;
          this.physics.speedMs = 0;
          this.physics.rpm = 820;
        } else {
          stepBusPhysics(
            this.physics,
            this.activeBus,
            inputs,
            this.transmission,
            this.weather,
            this.steeringSensitivity,
            dt,
            () => this.audio.playGearShift(),
            () => this.audio.playAirBrake()
          );
        }
      }

      if (
        !accidentActive &&
        !ferryOverriding &&
        (this.weather === 'flooded_monsoon' || this.activeEvent === 'flooded_road') &&
        Math.abs(this.physics.speedMs) > 6.5 &&
        now - this.lastSplashMs > 3200
      ) {
        this.lastSplashMs = now;
        this.audio.playWaterSplash();
      }

      this.updateTraffic(dt, now);
      if (!accidentActive && !ferryOverriding) {
        this.checkWorldObstacleCollisions(now);
      }
      this.updateEncounters(dt, now);
      this.updateBoardingAnimations(dt);
    } else {
      this.audio.updateEngine(750, 0, false, false);
      this.updatePausedCheckpointVisuals(dt, now);
    }

    this.accidentCtrl.update(
      dt,
      now,
      this.physics.x,
      this.physics.y,
      this.physics.z,
      this.physics.heading,
      this.routeSpline
    );

    // Update traffic signal cycle (18s deterministic loop: 9s green, 2.5s yellow, 6.5s red)
    const sigPhase = (now / 1000) % 18;
    this.currentSignalState = sigPhase < 9.0 ? 'green' : sigPhase < 11.5 ? 'yellow' : 'red';
    this.worldStreamer?.setTrafficSignalState(this.currentSignalState);

    const currentChunk = this.worldStreamer?.update(this.physics.z, this.activeEvent) ?? null;
    this.worldStreamer?.animateVessels(dt, this.elapsedSimSec);

    if (this.gameMode === 'playing') {
      this.audio.updateEngine(
        this.physics.rpm,
        accidentActive || ferryOverriding ? 0 : inputs.throttle,
        this.physics.engineRunning,
        this.weather === 'monsoon_rain' || this.weather === 'flooded_monsoon',
        {
          speedKmh: Math.abs(this.physics.speedMs) * 3.6,
          brake: inputs.brake,
          roadType: currentChunk?.roadType ?? 'highway',
          engineBraking: this.physics.engineBraking,
          isShifting: this.physics.shiftTimer > 0,
        }
      );
    }

    // Smoothly adapt ambient lighting inside mountain tunnels & keep GI sun rig centered on bus
    const inTunnel = currentChunk?.roadType === 'tunnel';
    this.tunnelDimFactor = THREE.MathUtils.damp(this.tunnelDimFactor, inTunnel ? 1 : 0, 5, dt);
    this.keyLight.intensity = this.baseSunIntensity * (1 - 0.78 * this.tunnelDimFactor);
    this.hemiLight.intensity = this.baseHemiIntensity * (1 - 0.42 * this.tunnelDimFactor);
    if (inTunnel && !this.physics.headlights) {
      this.physics.headlights = true;
    }

    this.syncBusVisuals(dt, now, inputs);
    this.updateRain(dt);
    this.updateCamera(dt, now, currentChunk?.roadType ?? 'highway');

    this.skyDome.position.set(this.physics.x, this.physics.y, this.physics.z);
    this.keyLight.position.set(this.physics.x + 38, this.physics.y + 72, this.physics.z - 28);
    this.keyLight.target.position.set(this.physics.x, this.physics.y, this.physics.z + 16);
    this.keyLight.target.updateMatrixWorld();
    this.fillLight.position.set(this.physics.x - 32, this.physics.y + 36, this.physics.z + 44);
    this.fillLight.target.position.set(this.physics.x, this.physics.y, this.physics.z + 10);
    this.fillLight.target.updateMatrixWorld();

    const destZ = this.worldStreamer?.getDestinationZ() ?? 3000;
    if (this.physics.z > destZ + 45) {
      this.physics.z = destZ + 45;
      this.physics.speedMs = Math.min(0, this.physics.speedMs);
    }
    const progress01 = Math.max(0, Math.min(1, (this.physics.z - 52) / Math.max(1, destZ - 52)));
    const remainingKm = Math.max(0, Number(((1 - progress01) * this.totalDistanceKm).toFixed(1)));
    const destinationApproaching = !this.destinationTriggered && progress01 >= 0.965;
    const nearbyStop =
      currentChunk?.stopZ !== undefined && Math.abs(this.physics.z - currentChunk.stopZ) < 30;

    // Automated Through-Door Passenger Pickup & Dropoff when stopped with door open
    if (this.gameMode === 'playing' && nearbyStop && this.physics.doorOpen && Math.abs(this.physics.speedMs) < 1.2) {
      this.autoBoardTimer += dt;
      if (this.autoBoardTimer >= 1.05) {
        this.autoBoardTimer = 0;
        if (progress01 >= 0.88 && this.passengersOnboard > 0) {
          this.spawnExitingAnimation(1);
          this.callbacks.onAutoDropPassenger?.(1);
        } else if (this.passengersOnboard < this.activeBus.seats) {
          const waitPos = this.worldStreamer?.consumeWaitingPassengerAt(this.physics.z);
          if (waitPos) {
            this.spawnBoardingAnimation(1, waitPos);
            this.callbacks.onAutoBoardPassenger?.(1);
          }
        }
      }
    } else {
      this.autoBoardTimer = 0;
    }

    // Bus Parking Bay Alignment & Completion Detection
    const nearZone = this.worldStreamer?.getNearestParkingZone(this.physics.z) ?? null;
    let nearbyParkingBay: TelemetrySnapshot['nearbyParkingBay'] = null;
    if (nearZone) {
      const zoneDist = Math.hypot(this.physics.x - nearZone.x, this.physics.z - nearZone.z);
      if (zoneDist < 65) {
        const latOffset = Math.abs(this.physics.x - nearZone.x);
        const longOffset = Math.abs(this.physics.z - nearZone.z);
        const headingDiff = Math.abs(Math.sin(this.physics.heading - nearZone.tangentAngle));
        const aligned = latOffset < 2.6 && longOffset < 7.5 && headingDiff < 0.28;
        const zoneKey = `${nearZone.name}:${Math.round(nearZone.z)}`;
        let parked = this.completedParkingKeys.has(zoneKey);

        if (this.gameMode === 'playing' && aligned && Math.abs(this.physics.speedMs) * 3.6 < 1.5 && !parked) {
          this.parkHoldTimer += dt * (this.physics.handbrake ? 1.25 : 0.7);
          if (this.parkHoldTimer >= 1.0) {
            this.completedParkingKeys.add(zoneKey);
            parked = true;
            const reward = nearZone.kind === 'terminal' ? 950 : nearZone.kind === 'station' ? 750 : 600;
            this.audio.playTerminalChime();
            this.callbacks.onParkSuccess?.(nearZone.name, nearZone.kind, reward);
          }
        } else if (!aligned) {
          this.parkHoldTimer = 0;
        }

        nearbyParkingBay = {
          name: nearZone.name,
          kind: nearZone.kind,
          distM: Math.round(zoneDist),
          aligned,
          parked,
        };
      }
    } else {
      this.parkHoldTimer = 0;
    }

    if (this.gameMode === 'playing') {
      if (
        !this.destinationTriggered &&
        (progress01 >= 0.992 || (progress01 >= 0.985 && Math.abs(this.physics.speedMs) < 5.0))
      ) {
        this.destinationTriggered = true;
        this.audio.playTerminalChime();
        this.callbacks.onArriveDestination();
      }
      for (const mark of [0.32, 0.68]) {
        const key = Math.round(mark * 100);
        if (!this.eventTriggerMarks.has(key) && progress01 >= mark) {
          this.eventTriggerMarks.add(key);
          this.callbacks.onReachRoadEventTrigger(progress01);
        }
      }
    }

    // Update 3D world-space vehicle name labels (billboard scaling, distance cull & overlap avoidance)
    const labelEntries: LabelPlacementEntry[] = [];
    for (const actor of this.trafficActors) {
      const dist = this.camera.position.distanceTo(_worldPos.set(actor.x, actor.mesh.position.y, actor.z));
      labelEntries.push({
        sprite: actor.labelSprite,
        worldPos: actor.mesh.position,
        baseHeight: actor.labelHeight,
        distanceM: dist,
      });
    }
    if (this.playerLabelSprite) {
      const showPlayerLabel =
        this.cameraMode === 'chase' || this.cameraMode === 'cinematic' || this.gameMode === 'title';
      if (showPlayerLabel) {
        const playerDist = this.camera.position.distanceTo(
          _worldPos.set(this.physics.x, this.physics.y, this.physics.z)
        );
        labelEntries.push({
          sprite: this.playerLabelSprite,
          worldPos: this.builtBus!.root.position,
          baseHeight: this.activeBus.heightM + 0.65,
          distanceM: Math.max(4.5, playerDist),
        });
      } else {
        this.playerLabelSprite.visible = false;
      }
    }
    updateWorldVehicleLabels(this.camera, labelEntries, 10);

    // Update real-time CubeCamera environment reflection probe on High/Ultra hardware WebGL
    if (
      !this.isSoftwareGl &&
      this.cubeCamera &&
      this.cubeRenderTarget &&
      this.builtBus &&
      (this.graphicsQuality === 'High' || this.graphicsQuality === 'Ultra')
    ) {
      if (this.cubeFrameCounter % 3 === 0) {
        this.builtBus.root.visible = false;
        this.cubeCamera.position.set(this.physics.x, this.physics.y + 1.9, this.physics.z);
        this.cubeCamera.update(this.renderer, this.scene);
        this.builtBus.root.visible = true;
        for (const mat of this.builtBus.reflectiveMaterials) {
          if (mat.envMap !== this.cubeRenderTarget.texture) {
            mat.envMap = this.cubeRenderTarget.texture;
            mat.needsUpdate = true;
          }
        }
      }
      this.cubeFrameCounter++;
    }

    if (
      !this.isSoftwareGl &&
      this.composer &&
      (this.graphicsQuality === 'High' || this.graphicsQuality === 'Ultra')
    ) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Push real-time Co-driver, GPS Road Network & HUD telemetry at ~16Hz
    if (now - this.lastHudPushMs >= 60) {
      this.lastHudPushMs = now;

      // Compute real-time surrounding traffic sensors for Voice-Only AI Co-driver
      let frontVehicleDistM: number | null = null;
      let frontVehicleType: string | null = null;
      let leftVehicleType: string | null = null;
      let rightVehicleType: string | null = null;
      let motorcycleNearby = false;

      for (const t of this.trafficActors) {
        const dz = t.z - this.physics.z;
        const dx = t.x - this.physics.x;
        if (dz > 5 && dz < 85 && Math.abs(dx) < 2.8) {
          if (frontVehicleDistM === null || dz < frontVehicleDistM) {
            frontVehicleDistM = Math.round(dz);
            frontVehicleType = t.kind;
          }
        }
        if (dz > -10 && dz < 28) {
          if (dx > 1.8 && dx < 6.8 && !leftVehicleType) {
            leftVehicleType = t.kind;
          } else if (dx < -1.8 && dx > -6.8 && !rightVehicleType) {
            rightVehicleType = t.kind;
          }
        }
        if (t.kind === 'motorcycle' && dz > -4 && dz < 42 && Math.abs(dx) < 6.5) {
          motorcycleNearby = true;
        }
      }

      const landmarks = this.worldStreamer?.getUpcomingLandmarks(this.physics.z) ?? {
        tollPlazaAheadM: null,
        busStopAheadM: null,
        busStopAheadName: null,
        marketAheadM: null,
        intersectionAheadM: null,
        weighStationAheadM: null,
        nearbyPetrolPump: false,
        trafficSignalAhead: null,
      };
      const roadNow = this.routeSpline.sampleAt(this.physics.z);
      const ferrySnap = this.ferryCtrl.getSnapshot();
      const upcomingCurveSeverity = this.routeSpline.getUpcomingCurveSeverity(this.physics.z);
      const angAhead = this.routeSpline.getTangentAngle(this.physics.z + 75);
      const turnDelta = angAhead - roadNow.tangentAngle;

      let nextTurnHint = `Continue on ${roadNow.roadCode}`;
      if (ferrySnap?.stage === 'ready_to_board') {
        nextTurnHint = `Board ${ferrySnap.ferryName}`;
      } else if (ferrySnap && ferrySnap.distToGhatM < 180) {
        nextTurnHint = `Ferry Ghat in ${ferrySnap.distToGhatM}m`;
      } else if (landmarks.weighStationAheadM !== null && landmarks.weighStationAheadM < 140) {
        nextTurnHint = `Weigh Station in ${landmarks.weighStationAheadM}m`;
      } else if (landmarks.tollPlazaAheadM !== null && landmarks.tollPlazaAheadM < 140) {
        nextTurnHint = `Toll Plaza in ${landmarks.tollPlazaAheadM}m`;
      } else if (landmarks.busStopAheadM !== null && landmarks.busStopAheadM < 150) {
        nextTurnHint = `Bus Stop in ${landmarks.busStopAheadM}m`;
      } else if (turnDelta > 0.085) {
        nextTurnHint = `Curve Left toward ${roadNow.nextLandmark}`;
      } else if (turnDelta < -0.085) {
        nextTurnHint = `Curve Right toward ${roadNow.nextLandmark}`;
      } else if (roadNow.nextLandmark) {
        nextTurnHint = `Ahead: ${roadNow.nextLandmark}`;
      }

      // Sample real GPS path points ahead & behind along the connected route spline
      const gpsPathPoints: GpsPathPoint[] = [];
      for (let dz = -20; dz <= 220; dz += 20) {
        const wz = this.physics.z + dz;
        const s = this.routeSpline.sampleAt(wz);
        const chunkAtZ = Math.floor(wz / CHUNK_LENGTH);
        const isJunction =
          Boolean(s.segment?.hasJunction) &&
          chunkAtZ === s.segment?.chunkStart &&
          Math.abs((wz % CHUNK_LENGTH) - 50) < 16;
        gpsPathPoints.push({
          dx: Number((s.centerX - this.physics.x).toFixed(2)),
          dz,
          halfWidth: Number(s.halfWidth.toFixed(2)),
          roadType: s.roadType,
          isJunction,
        });
      }

      let robberAheadM: number | null = null;
      let robberSeverity: RobberDifficulty | null = null;
      let robberEncounterActive = false;
      let policeCheckpointAheadM: number | null = null;
      let policeCheckpointLocation: string | null = null;
      let policeCheckpointStage: PoliceCheckpointStage = 'none';
      let policeInspectionActive = false;
      let policePatrolNearbyM: number | null = null;

      const extraRadarPins: Array<{ x: number; z: number; type: string }> = [];
      for (const t of this.trafficActors) {
        if (t.kind === 'police') {
          const d = Math.round(Math.abs(t.z - this.physics.z));
          if (d < 150 && (policePatrolNearbyM === null || d < policePatrolNearbyM)) {
            policePatrolNearbyM = d;
          }
        }
      }

      for (const enc of this.worldEncounters) {
        const dz = enc.z - this.physics.z;
        if (enc.kind === 'robber') {
          const unresolved =
            enc.state === 'pending' || enc.state === 'active' || enc.state === 'stopped_modal';
          if (unresolved && dz > -15 && dz < 210) {
            const distRounded = Math.max(0, Math.round(dz));
            if (robberAheadM === null || distRounded < robberAheadM) {
              robberAheadM = distRounded;
              robberSeverity = enc.severity;
              robberEncounterActive = true;
            }
            extraRadarPins.push({
              x: enc.barrierWorldX - this.physics.x,
              z: dz,
              type: 'robber',
            });
          }
        } else if (enc.kind === 'police_checkpoint') {
          const unresolved =
            enc.state === 'pending' ||
            enc.state === 'active' ||
            enc.state === 'officer_walking' ||
            enc.state === 'stopped_modal';
          if (
            (unresolved && dz > -12 && dz < 205) ||
            (enc.state === 'police_cleared' && dz > -15 && dz < 35)
          ) {
            const distRounded = Math.max(0, Math.round(dz));
            if (policeCheckpointAheadM === null || distRounded < policeCheckpointAheadM) {
              policeCheckpointAheadM = distRounded;
              policeCheckpointLocation = enc.locationLabel ?? 'Highway Police Checkpost';
              policeCheckpointStage = enc.inspectionStage ?? 'approaching';
              policeInspectionActive =
                enc.state === 'officer_walking' || enc.state === 'stopped_modal';
            }
            extraRadarPins.push({
              x: -roadNow.halfWidth * 0.45,
              z: dz,
              type: 'police_checkpoint',
            });
          }
        }
      }

      const activeSpeedLimit = this.activeEvent
        ? Math.min(45, roadNow.speedLimitKmh)
        : roadNow.speedLimitKmh;

      this.callbacks.onTelemetry({
        speedKmh: Math.round(Math.abs(this.physics.speedMs) * 3.6),
        rpm: Math.round(this.physics.rpm),
        maxRpm: 2650,
        gear: this.physics.gear,
        fuelPercent: Number(this.physics.fuelPercent.toFixed(1)),
        airPressureBar: Number(this.physics.airPressureBar.toFixed(1)),
        handbrake: this.physics.handbrake,
        headlights: this.physics.headlights,
        leftIndicator: this.physics.leftIndicator,
        rightIndicator: this.physics.rightIndicator,
        hazardLights: this.physics.hazardLights,
        doorOpen: this.physics.doorOpen,
        clutchPressed: inputs.clutch,
        engineRunning: this.physics.engineRunning,
        steerAngle: this.physics.steerAngle,
        throttle: inputs.throttle,
        brake: inputs.brake,
        cameraMode: this.cameraMode,
        distanceRemainingKm: remainingKm,
        progress01,
        passengersOnboard: this.passengersOnboard,
        maxPassengers: this.activeBus.seats,
        fareEarned: this.fareEarned,
        nearbyTerminal: Boolean(nearbyStop),
        nearbyStopName: nearbyStop ? currentChunk?.stopName ?? null : null,
        nearbyPetrolPump: landmarks.nearbyPetrolPump,
        speedLimitKmh: activeSpeedLimit,
        boardingActive: this.boardingPassengers.length > 0,
        trafficPositions: [
          ...this.trafficActors.slice(0, 14).map((t) => ({
            x: t.x - this.physics.x,
            z: t.z - this.physics.z,
            type: t.kind,
          })),
          ...extraRadarPins,
        ],
        busWorldX: this.physics.x - roadNow.centerX,
        busWorldZ: this.physics.z,
        busHeading: this.physics.heading - roadNow.tangentAngle,
        frontVehicleDistM,
        frontVehicleType,
        leftVehicleType,
        rightVehicleType,
        motorcycleNearby,
        upcomingCurveSeverity,
        tollPlazaAheadM: landmarks.tollPlazaAheadM,
        busStopAheadM: landmarks.busStopAheadM,
        busStopAheadName: landmarks.busStopAheadName,
        marketAheadM: landmarks.marketAheadM,
        intersectionAheadM: landmarks.intersectionAheadM,
        nearbyParkingBay,
        currentRoadType: roadNow.roadType,
        currentRoadName: roadNow.roadName,
        currentLocationName: roadNow.locationName,
        currentEnvironment: roadNow.environment,
        currentEnvironmentLabel:
          ENVIRONMENT_LABELS[roadNow.environment]?.label ?? 'National Highway',
        nextTurnHint,
        destinationApproaching,
        arrivedAtDestination: this.destinationTriggered,
        trafficSignalAhead: landmarks.trafficSignalAhead,
        gpsPathPoints,
        robberAheadM,
        robberSeverity,
        robberEncounterActive,
        policeCheckpointAheadM,
        policeCheckpointLocation,
        policeCheckpointStage,
        policeInspectionActive,
        policePatrolNearbyM,
        policeResponseActive: Boolean(this.policeResponder),
        busDamagePercent: Math.round(this.accidentCtrl.getCumulativeDamage01() * 100),
        accident: this.accidentCtrl.getSnapshot(),
        activeBridgeName: roadNow.roadType === 'bridge' ? roadNow.roadName : null,
        activeBridgeId: roadNow.roadType === 'bridge' ? roadNow.bridgeId : null,
        currentDistrictName: roadNow.districtName,
        currentRoadSurface: roadNow.roadSurface,
        ferry: ferrySnap,
        weighStationAheadM: landmarks.weighStationAheadM,
      });
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private syncBusVisuals(dt: number, nowMs: number, inputs: DriveInputs): void {
    if (!this.builtBus) return;
    const b = this.builtBus;
    b.root.position.set(this.physics.x, this.physics.y, this.physics.z);
    b.root.rotation.order = 'YXZ';
    b.root.rotation.y = this.physics.heading;
    b.root.rotation.x = -this.physics.pitch;

    b.bodyRig.position.y = this.physics.bodyHeave;
    b.bodyRig.rotation.x = this.physics.bodyPitch;
    b.bodyRig.rotation.z = this.physics.bodyRoll;

    const steerVis = this.physics.steerAngle * 0.45;
    for (const fw of b.frontWheels) {
      fw.rotation.y = steerVis;
      fw.children[0].rotation.x = this.physics.wheelSpin;
    }
    for (const rw of b.rearWheels) {
      rw.rotation.x = this.physics.wheelSpin;
    }

    b.steeringWheel.rotation.z = -this.physics.steerAngle * 1.65;

    // Articulated windshield wiper sweep during monsoon rain
    if (this.weather === 'monsoon_rain' || this.weather === 'flooded_monsoon') {
      this.wiperPhase += dt * 4.4;
      const sweep = (Math.sin(this.wiperPhase) * 0.5 + 0.5) * 0.92;
      if (b.wiperArms[0]) b.wiperArms[0].rotation.z = sweep;
      if (b.wiperArms[1]) b.wiperArms[1].rotation.z = -sweep;
    } else if (this.wiperPhase !== 0) {
      this.wiperPhase = 0;
      for (const w of b.wiperArms) w.rotation.z = 0;
    }

    const targetDoor = this.physics.doorOpen ? 1 : 0;
    this.doorAnim += (targetDoor - this.doorAnim) * Math.min(1, dt * 6);
    b.doorGroup.rotation.y = -this.doorAnim * 1.25;
    b.doorGroup.position.x = -this.activeBus.widthM / 2 + 0.02 - this.doorAnim * 0.25;

    const driverDoorAnim = this.accidentCtrl.getDriverDoorAnim();
    b.driverDoorGroup.rotation.y = -driverDoorAnim * 1.25;

    const anySignal =
      this.physics.leftIndicator || this.physics.rightIndicator || this.physics.hazardLights;
    let blinkOn = false;
    if (anySignal) {
      this.blinkPhaseTimer += dt;
      blinkOn = Math.floor(this.blinkPhaseTimer / 0.4) % 2 === 0;
      if (blinkOn !== this.prevBlinkOn && this.gameMode === 'playing') {
        this.audio.playIndicatorRelayTick(blinkOn);
      }
      this.prevBlinkOn = blinkOn;
    } else {
      this.blinkPhaseTimer = 0;
      this.prevBlinkOn = false;
    }

    const leftBlink = (this.physics.leftIndicator || this.physics.hazardLights) && blinkOn;
    const rightBlink = (this.physics.rightIndicator || this.physics.hazardLights) && blinkOn;
    const braking =
      inputs.brake > 0.08 ||
      this.physics.handbrake ||
      this.physics.brakeApplied > 0.08 ||
      (this.gameMode === 'title' && Math.floor(nowMs / 4500) % 2 === 0);
    const reversing = this.physics.gear === -1;
    const isNightOrTunnel =
      this.weather === 'night_clear' ||
      this.timeOfDay >= 18.5 ||
      this.timeOfDay <= 5.5 ||
      this.tunnelDimFactor > 0.25;

    b.updateLightingPower({
      engineRunning: this.physics.engineRunning,
      startup01: this.engineStartupTimer,
      headlightsOn: this.physics.headlights,
      braking,
      reversing,
      leftBlink,
      rightBlink,
      isNightOrTunnel,
    });

    // Update live 3D cockpit speedometer/RPM needles & LCD readout
    b.updateCockpitCluster(
      Math.abs(this.physics.speedMs) * 3.6,
      this.physics.rpm,
      this.physics.gear,
      this.physics.engineRunning,
      this.engineStartupTimer
    );

    // Hide driver figure in first-person cockpit view or once exited onto the road
    const driverVisible = this.cameraMode !== 'cockpit' && !this.accidentCtrl.isDriverOutsideCab();
    b.setDriverSeatedVisible(driverVisible);
    if (driverVisible) {
      b.driverRig.headGroup.rotation.y = this.physics.steerAngle * 0.24;
    }

    // Sync visible seated 3D passengers + gentle breathing, head glances & inertial sway
    const displayPax =
      this.gameMode === 'title'
        ? Math.round(this.activeBus.seats * 0.65)
        : this.passengersOnboard;
    b.setPassengerOccupancy(displayPax);

    if (this.cameraMode !== 'cockpit') {
      const tSec = nowMs * 0.001;
      const swayZ = -this.physics.bodyRoll * 1.45;
      const swayX = -this.physics.bodyPitch * 1.1;
      for (let i = 0; i < b.passengers.length; i++) {
        const pax = b.passengers[i];
        if (!pax.root.visible) continue;
        const p = pax.phase;
        pax.torsoGroup.rotation.z = swayZ + Math.sin(tSec * 1.1 + p) * 0.018;
        pax.torsoGroup.rotation.x = -0.1 + swayX + Math.sin(tSec * 2.1 + p) * 0.014;
        pax.headGroup.rotation.y = Math.sin(tSec * 0.55 + p * 2.1) * 0.14;
        pax.headGroup.position.y = pax.baseHeadY + Math.sin(tSec * 2.1 + p) * 0.005;
      }
    }
  }

  private updateTraffic(dt: number, nowMs: number): void {
    const busHalfW = this.activeBus.widthM * 0.46;
    const busHalfL = this.activeBus.lengthM * 0.48;
    const sigAhead = this.worldStreamer?.getUpcomingLandmarks(this.physics.z).trafficSignalAhead ?? null;
    const beaconPhase = Math.floor(nowMs / 170) % 2 === 0;

    for (let i = 0; i < this.trafficActors.length; i++) {
      const actor = this.trafficActors[i];
      if (actor.policeRedMat && actor.policeBlueMat) {
        actor.policeRedMat.color.set(beaconPhase ? '#ff2424' : '#3b0a0a');
        actor.policeBlueMat.color.set(beaconPhase ? '#172554' : '#38bdf8');
      }

      if (actor.accidentFreezeTimer && actor.accidentFreezeTimer > 0) {
        actor.accidentFreezeTimer = Math.max(0, actor.accidentFreezeTimer - dt);
        actor.speedMs = 0;
        if (actor.brakeMat) {
          actor.brakeMat.emissiveIntensity = actor.damageHazardLights && beaconPhase ? 3.0 : 0.65;
        }
        continue;
      }

      const road = this.routeSpline.sampleAt(actor.z);
      let targetSpd = actor.baseSpeedMs;
      if (road.roadType === 'narrow_road' || road.roadType === 'village_road') {
        targetSpd *= 0.72;
      }
      if (this.activeEvent === 'traffic_congestion' || this.activeEvent === 'festival_traffic') {
        targetSpd *= 0.52;
      }
      // Respect red / yellow traffic signal at intersections
      if (sigAhead && sigAhead.state !== 'green') {
        const sigWorldZ = this.physics.z + sigAhead.distM;
        const distToSig = (sigWorldZ - actor.z) * actor.direction;
        if (distToSig > 2 && distToSig < 28) {
          targetSpd = 0;
        }
      }
      // Match slower lead vehicles & dynamically overtake on multi-lane roads when passing lane is clear
      let blockedAhead = false;
      for (let j = 0; j < this.trafficActors.length; j++) {
        if (i === j) continue;
        const other = this.trafficActors[j];
        if (other.direction !== actor.direction) continue;
        if (Math.abs(other.laneX - actor.laneX) > 1.85) continue;
        const gap = (other.z - actor.z) * actor.direction - (actor.halfL + other.halfL);
        if (gap > 0 && gap < 22) {
          blockedAhead = true;
          targetSpd = Math.min(targetSpd, gap < 6.5 ? 0 : other.speedMs * 0.92);
        }
      }
      if (
        actor.direction === 1 &&
        Math.abs(actor.x - this.physics.x) < 3.1 &&
        actor.z < this.physics.z &&
        this.physics.z - actor.z < 24
      ) {
        // Queue behind stopped/accident player bus cleanly
        if (this.accidentCtrl.isActive() || Math.abs(this.physics.speedMs) < 1.5) {
          targetSpd = this.physics.z - actor.z < 12 ? 0 : Math.min(targetSpd, 4);
        }
      } else if (
        actor.direction === 1 &&
        Math.abs(actor.x - this.physics.x) < 2.5 &&
        actor.z > this.physics.z &&
        actor.z - this.physics.z < 20
      ) {
        targetSpd = Math.max(targetSpd, Math.abs(this.physics.speedMs) * 0.85);
      }

      if (actor.overtakeTimer > 0) {
        actor.overtakeTimer = Math.max(0, actor.overtakeTimer - dt);
      }
      if (
        blockedAhead &&
        road.lanes >= 4 &&
        road.roadType !== 'roundabout' &&
        actor.kind !== 'rickshaw' &&
        actor.kind !== 'cng' &&
        actor.overtakeTimer <= 0 &&
        !this.accidentCtrl.isActive()
      ) {
        const passRatio = actor.direction === 1 ? -0.22 : 0.24;
        const passX = road.centerX + passRatio * road.halfWidth;
        const playerBlocksPass =
          Math.abs(this.physics.x - passX) < 3.2 && Math.abs(this.physics.z - actor.z) < 24;
        let actorBlocksPass = false;
        for (let j = 0; j < this.trafficActors.length; j++) {
          if (i === j) continue;
          const other = this.trafficActors[j];
          if (Math.abs(other.x - passX) < 2.6 && Math.abs(other.z - actor.z) < 22) {
            actorBlocksPass = true;
            break;
          }
        }
        if (!playerBlocksPass && !actorBlocksPass) {
          actor.laneRatio = passRatio;
          actor.overtakeTimer = 4.2;
        }
      } else if (actor.overtakeTimer <= 0 && actor.laneRatio !== actor.baseLaneRatio) {
        const homeX = road.centerX + actor.baseLaneRatio * road.halfWidth;
        const homeBlocked = this.trafficActors.some(
          (other, j) =>
            j !== i && Math.abs(other.x - homeX) < 2.4 && Math.abs(other.z - actor.z) < 18
        );
        if (!homeBlocked) {
          actor.laneRatio = actor.baseLaneRatio;
        }
      }

      const speedDiff = targetSpd - actor.speedMs;
      const accelRate = speedDiff >= 0 ? actor.accelerationMs2 : actor.accelerationMs2 * 1.9;
      actor.speedMs += Math.sign(speedDiff) * Math.min(Math.abs(speedDiff), accelRate * dt);
      actor.z += actor.direction * actor.speedMs * dt;

      // Illuminate AI vehicle rear brake lights when decelerating or stopped
      if (actor.brakeMat) {
        const aiBraking = speedDiff < -0.45 || actor.speedMs < 1.6;
        actor.brakeMat.emissiveIntensity = aiBraking ? 2.85 : 0.36;
      }

      // Adapt lane width dynamically to road class (6-lane highway vs 2-lane hill/forest road vs wide roundabout ring)
      const effectiveRatio =
        road.roadType === 'roundabout'
          ? actor.direction === 1
            ? -0.66
            : 0.66
          : road.lanes <= 2
            ? actor.direction === 1
              ? -0.52
              : 0.52
            : actor.laneRatio;
      const desiredLaneX = effectiveRatio * road.halfWidth;
      actor.laneX += (desiredLaneX - actor.laneX) * Math.min(1, dt * 4.2);

      actor.x = road.centerX + actor.laneX;
      actor.mesh.position.set(actor.x, road.elevationY, actor.z);
      actor.mesh.rotation.order = 'YXZ';
      actor.mesh.rotation.y = road.tangentAngle + (actor.direction === -1 ? Math.PI : 0);
      actor.mesh.rotation.x = actor.direction === 1 ? -road.pitchAngle : road.pitchAngle;

      if (!this.accidentCtrl.isActive()) {
        if (actor.z < this.physics.z - 55) {
          actor.z = this.physics.z + 240 + Math.random() * 140;
        } else if (actor.z > this.physics.z + 390) {
          actor.z = this.physics.z + 180 + Math.random() * 120;
        }
      }

      const dx = Math.abs(actor.x - this.physics.x);
      const dz = Math.abs(actor.z - this.physics.z);
      if (dx < busHalfW + actor.halfW && dz < busHalfL + actor.halfL) {
        const busSpeedKmh = Math.abs(this.physics.speedMs) * 3.6;
        const relSpeedKmh = Math.abs(this.physics.speedMs - actor.direction * actor.speedMs) * 3.6;
        const impactSide: -1 | 0 | 1 = this.physics.x < actor.x ? 1 : -1;

        if ((relSpeedKmh >= 16 || busSpeedKmh >= 16) && this.accidentCtrl.canTriggerCollision(nowMs)) {
          const impactAngleDeg =
            Math.abs(this.physics.heading - road.tangentAngle) * (180 / Math.PI) + 14;
          this.physics.speedMs = 0;
          this.physics.engineRunning = false;
          this.physics.handbrake = true;
          this.physics.hazardLights = true;
          this.physics.collisionShake = 1.0;

          this.accidentCtrl.triggerAccident({
            targetKind: 'vehicle',
            targetLabel: actor.displayName || actor.kind.toUpperCase(),
            impactSpeedKmh: Math.max(relSpeedKmh, busSpeedKmh),
            impactAngleDeg,
            impactSide,
            busX: this.physics.x,
            busY: this.physics.y,
            busZ: this.physics.z,
            busHeading: this.physics.heading,
            busWidthM: this.activeBus.widthM,
            busLengthM: this.activeBus.lengthM,
            passengersOnboard: this.passengersOnboard,
            collidedActor: actor,
          });
          this.builtBus?.setDamageVisuals(this.accidentCtrl.getCumulativeDamage01(), impactSide);
          this.callbacks.onCollision();
          return;
        }

        const pushX = this.physics.x < actor.x ? -0.6 : 0.6;
        this.physics.x += pushX;
        this.physics.speedMs *= 0.42;
        if (this.physics.collisionShake < 0.3) {
          this.physics.collisionShake = 0.85;
          this.audio.playCollisionImpact();
          this.callbacks.onCollision();
        }
        actor.z += actor.direction * 4.5;
      }
    }
  }

  private checkWorldObstacleCollisions(nowMs: number): void {
    if (!this.builtBus || !this.accidentCtrl.canTriggerCollision(nowMs)) return;
    const speedKmh = Math.abs(this.physics.speedMs) * 3.6;
    if (speedKmh < 8) return;

    const colliders = this.worldStreamer?.getNearbyColliders(this.physics.z, 18) ?? [];
    if (colliders.length === 0) return;

    const busHalfW = this.activeBus.widthM * 0.44;
    const busHalfL = this.activeBus.lengthM * 0.47;
    const road = this.routeSpline.sampleAt(this.physics.z);
    const angleRad = Math.abs(this.physics.heading - road.tangentAngle);
    const angleDeg = angleRad * (180 / Math.PI) + 10;

    for (const col of colliders) {
      const dx = Math.abs(col.x - this.physics.x);
      const dz = Math.abs(col.z - this.physics.z);
      if (dx >= busHalfW + col.halfW || dz >= busHalfL + col.halfL) continue;

      if (col.kind === 'barrier' && speedKmh < 28 && !(speedKmh >= 20 && angleRad > 0.28)) {
        // Gentle guardrail graze: push bus cleanly back onto asphalt without triggering full scene
        const pushDir = this.physics.x < col.x ? -0.45 : 0.45;
        this.physics.x += pushDir;
        this.physics.speedMs *= 0.78;
        if (this.physics.collisionShake < 0.2) {
          this.physics.collisionShake = 0.55;
          this.audio.playCollisionImpact();
        }
        continue;
      }

      const minTriggerKmh = col.kind === 'pedestrian' ? 8 : 18;
      if (speedKmh < minTriggerKmh) continue;

      const impactSide: -1 | 0 | 1 = this.physics.x < col.x ? 1 : -1;
      if (col.kind === 'pedestrian' && col.mesh) {
        col.mesh.visible = false;
      }

      this.physics.speedMs = 0;
      this.physics.engineRunning = false;
      this.physics.handbrake = true;
      this.physics.hazardLights = true;
      this.physics.collisionShake = 1.0;

      this.accidentCtrl.triggerAccident({
        targetKind: col.kind,
        targetLabel: col.label,
        impactSpeedKmh: speedKmh,
        impactAngleDeg: angleDeg,
        impactSide,
        busX: this.physics.x,
        busY: this.physics.y,
        busZ: this.physics.z,
        busHeading: this.physics.heading,
        busWidthM: this.activeBus.widthM,
        busLengthM: this.activeBus.lengthM,
        passengersOnboard: this.passengersOnboard,
      });
      this.builtBus.setDamageVisuals(this.accidentCtrl.getCumulativeDamage01(), impactSide);
      this.callbacks.onCollision();
      return;
    }
  }

  public dispatchPoliceEmergency(): boolean {
    if (this.policeResponder) return false;
    const targetEnc = this.worldEncounters.find(
      (e) =>
        e.kind === 'robber' &&
        (e.state === 'pending' || e.state === 'active' || e.state === 'stopped_modal') &&
        e.z - this.physics.z > -15 &&
        e.z - this.physics.z < 240
    );
    if (!targetEnc) return false;

    this.audio.playEmergencyDispatch();
    this.audio.playPoliceSiren(2.8);

    const mesh = createTrafficVehicle('police', 99);
    const spawnZ = this.physics.z - 42;
    const road = this.routeSpline.sampleAt(spawnZ);
    mesh.position.set(road.centerX + road.halfWidth * 0.42, road.elevationY, spawnZ);
    this.scene.add(mesh);

    this.policeResponder = {
      mesh,
      redMat: mesh.userData.policeRedMat as THREE.MeshBasicMaterial | undefined,
      blueMat: mesh.userData.policeBlueMat as THREE.MeshBasicMaterial | undefined,
      z: spawnZ,
      targetZ: targetEnc.z - 7,
      encounterId: targetEnc.id,
      arrivedTimer: 0,
    };
    return true;
  }

  public completePoliceInspection(): void {
    const target = this.worldEncounters.find(
      (e) => e.kind === 'police_checkpoint' && (e.state === 'stopped_modal' || e.state === 'officer_walking')
    );
    if (!target) return;
    target.state = 'police_cleared';
    target.inspectionStage = 'cleared';
  }

  private updatePausedCheckpointVisuals(dt: number, nowMs: number): void {
    const tSec = nowMs * 0.001;
    const beaconPhase = Math.floor(nowMs / 160) % 2 === 0;
    for (const enc of this.worldEncounters) {
      if (enc.kind !== 'police_checkpoint' || !enc.spawned || !enc.group) continue;
      if (enc.redBeaconMat && enc.blueBeaconMat) {
        enc.redBeaconMat.color.set(beaconPhase ? '#ff2424' : '#3b0a0a');
        enc.blueBeaconMat.color.set(beaconPhase ? '#172554' : '#38bdf8');
      }
      if (enc.state === 'stopped_modal') {
        if (enc.npcs[0]) animateEncounterNpc(enc.npcs[0], 'inspecting_talk', tSec, dt);
        if (enc.npcs[1]) animateEncounterNpc(enc.npcs[1], 'idle', tSec, dt);
      }
    }
  }

  public resolveActiveEncounter(outcome: 'paid' | 'escaped' | 'police_cleared'): void {
    const target = this.worldEncounters.find((e) => e.state === 'stopped_modal');
    if (!target) return;
    if (outcome === 'police_cleared') {
      target.state = 'police_cleared';
      if (target.kind === 'robber') {
        this.dispatchPoliceEmergency();
      } else {
        target.inspectionStage = 'cleared';
      }
    } else if (outcome === 'escaped') {
      target.state = 'escaped';
      target.hornScared = true;
      this.audio.playHorn();
    } else {
      target.state = 'paid';
    }
  }

  private updateEncounters(dt: number, nowMs: number): void {
    const tSec = nowMs * 0.001;
    const isNight = this.weather === 'night_clear' || this.timeOfDay >= 19 || this.timeOfDay <= 5.5;
    const busSpeedKmh = Math.abs(this.physics.speedMs) * 3.6;
    const beaconPhase = Math.floor(nowMs / 160) % 2 === 0;
    const hornFresh = nowMs - this.lastHornMs < 650;

    // Update active emergency Highway Police Patrol interceptor
    if (this.policeResponder) {
      const pr = this.policeResponder;
      if (pr.redMat && pr.blueMat) {
        pr.redMat.color.set(beaconPhase ? '#ff2424' : '#3b0a0a');
        pr.blueMat.color.set(beaconPhase ? '#172554' : '#38bdf8');
      }
      if (pr.z < pr.targetZ) {
        pr.z = Math.min(pr.targetZ, pr.z + 34 * dt);
      } else {
        pr.arrivedTimer += dt;
        const matched = this.worldEncounters.find((e) => e.id === pr.encounterId);
        if (matched && matched.state !== 'police_cleared') {
          matched.state = 'police_cleared';
          this.callbacks.onEncounterResolved?.('police_cleared', matched.severity, false);
        }
      }
      const road = this.routeSpline.sampleAt(pr.z);
      pr.mesh.position.set(road.centerX + road.halfWidth * 0.42, road.elevationY, pr.z);
      pr.mesh.rotation.order = 'YXZ';
      pr.mesh.rotation.y = road.tangentAngle;
      pr.mesh.rotation.x = -road.pitchAngle;

      if (pr.arrivedTimer > 8 || this.physics.z - pr.z > 85) {
        this.scene.remove(pr.mesh);
        this.policeResponder = null;
      }
    }

    for (let i = 0; i < this.worldEncounters.length; i++) {
      const enc = this.worldEncounters[i];
      const dz = enc.z - this.physics.z;

      // Lazy spawn when approaching within 260m
      if (!enc.spawned && dz < 260 && dz > -75) {
        enc.spawned = true;
        const road = this.routeSpline.sampleAt(enc.z);
        if (enc.kind === 'robber') {
          const rig = createRobberEncounterRig(enc.severity, isNight, road.halfWidth, i + 1);
          rig.group.position.set(road.centerX, road.elevationY, enc.z);
          rig.group.rotation.y = road.tangentAngle;
          this.scene.add(rig.group);
          enc.group = rig.group;
          enc.npcs = rig.npcs;
          enc.torchFlames = rig.torchFlames;
          enc.torchLights = rig.torchLights;
          enc.barrierWorldX = road.centerX + Math.cos(road.tangentAngle) * rig.barrierCenterOffsetX;
          enc.barrierHalfWidth = rig.barrierHalfWidth;
        } else {
          const rig = createPoliceCheckpointRig(
            road.halfWidth,
            enc.locationLabel ?? 'Highway Checkpost',
            isNight,
            i + 1
          );
          rig.group.position.set(road.centerX, road.elevationY, enc.z);
          rig.group.rotation.y = road.tangentAngle;
          this.scene.add(rig.group);
          enc.group = rig.group;
          enc.npcs = rig.npcs;
          enc.barrierPivot = rig.barrierPivot;
          enc.redBeaconMat = rig.redBeaconMat;
          enc.blueBeaconMat = rig.blueBeaconMat;
          enc.rigDispose = rig.dispose;
        }
      }

      // Despawn well behind bus
      if (enc.spawned && enc.group && dz < -95) {
        enc.rigDispose?.();
        enc.rigDispose = undefined;
        this.scene.remove(enc.group);
        enc.group = null;
        enc.npcs = [];
        enc.barrierPivot = undefined;
      }

      if (enc.spawned && enc.group) {
        // Flicker night fire/torches & flash police checkpoint beacons
        for (const flame of enc.torchFlames) {
          const pulse = 0.85 + Math.sin(tSec * 15 + enc.z) * 0.22;
          flame.scale.set(1, pulse, 1);
        }
        for (const pt of enc.torchLights) {
          pt.intensity = 2.8 + Math.sin(tSec * 14) * 0.8;
        }
        if (enc.redBeaconMat && enc.blueBeaconMat) {
          enc.redBeaconMat.color.set(beaconPhase ? '#ff2424' : '#3b0a0a');
          enc.blueBeaconMat.color.set(beaconPhase ? '#172554' : '#38bdf8');
        }

        // Smoothly lift boom barrier when checkpoint clears
        if (enc.kind === 'police_checkpoint' && enc.barrierPivot) {
          const targetLift = enc.state === 'police_cleared' || enc.state === 'avoided' ? 1 : 0;
          const curLift = enc.barrierLiftProgress ?? 0;
          const nextLift = THREE.MathUtils.damp(curLift, targetLift, 4.8, dt);
          enc.barrierLiftProgress = nextLift;
          enc.barrierPivot.rotation.z = nextLift * 1.28;
        }

        // Animate 3D Robber / Police NPCs
        if (enc.kind === 'police_checkpoint') {
          const inspector = enc.npcs[0];
          const boothGuard = enc.npcs[1];
          if (inspector) {
            if (enc.state === 'officer_walking' && enc.officerStartLocal && enc.officerTargetLocal) {
              const prog = Math.min(1, (enc.officerWalkProgress ?? 0) + dt * 0.92);
              enc.officerWalkProgress = prog;
              inspector.root.position.lerpVectors(enc.officerStartLocal, enc.officerTargetLocal, prog);
              inspector.root.position.y = 0;
              if (enc.officerLookLocal) {
                inspector.root.lookAt(
                  enc.group.localToWorld(_worldPos.copy(enc.officerTargetLocal))
                );
              }
              animateEncounterNpc(inspector, 'walking', tSec, dt);

              if (prog >= 1) {
                if (enc.officerLookLocal) {
                  const lookWorld = enc.group.localToWorld(_worldPos.copy(enc.officerLookLocal));
                  lookWorld.y = enc.group.position.y;
                  inspector.root.lookAt(lookWorld);
                }
                enc.state = 'stopped_modal';
                enc.inspectionStage = 'inspecting';
                this.callbacks.onEncounterStop?.(
                  'police_checkpoint',
                  'low',
                  enc.id,
                  enc.locationLabel
                );
              }
            } else if (enc.state === 'stopped_modal') {
              animateEncounterNpc(inspector, 'inspecting_talk', tSec, dt);
            } else if (enc.state === 'police_cleared') {
              animateEncounterNpc(inspector, 'saluting', tSec, dt);
            } else if (dz < 95 && dz > -14) {
              animateEncounterNpc(inspector, 'signaling_stop', tSec, dt);
            } else {
              animateEncounterNpc(inspector, 'idle', tSec, dt);
            }
          }
          if (boothGuard) {
            animateEncounterNpc(
              boothGuard,
              enc.state === 'police_cleared' ? 'saluting' : 'idle',
              tSec,
              dt
            );
          }
        } else {
          for (const npc of enc.npcs) {
            if (
              enc.state === 'police_cleared' ||
              enc.state === 'escaped' ||
              enc.hornScared
            ) {
              animateEncounterNpc(npc, 'scattering', tSec, dt);
            } else if (dz < 65 && dz > -12) {
              animateEncounterNpc(
                npc,
                enc.severity === 'high' ? 'menacing' : 'halting',
                tSec,
                dt
              );
            } else {
              animateEncounterNpc(npc, 'idle', tSec, dt);
            }
          }
        }
      }

      if (enc.kind === 'robber') {
        if (enc.state === 'pending' && dz < 200 && dz > 15) {
          enc.state = 'active';
        }

        // Loud air horn scatters low/medium extortionists if close
        if (
          hornFresh &&
          dz > -8 &&
          dz < 48 &&
          enc.severity !== 'high' &&
          (enc.state === 'active' || enc.state === 'pending')
        ) {
          enc.hornScared = true;
        }

        // Physical barricade graze check
        if (
          !enc.hitBarrier &&
          !enc.hornScared &&
          enc.state !== 'police_cleared' &&
          enc.state !== 'paid' &&
          Math.abs(dz) < this.activeBus.lengthM * 0.45 + 0.65 &&
          Math.abs(this.physics.x - enc.barrierWorldX) <
            this.activeBus.widthM * 0.4 + enc.barrierHalfWidth * 0.72
        ) {
          enc.hitBarrier = true;
          if (busSpeedKmh > 18) {
            this.physics.speedMs *= 0.65;
            this.physics.collisionShake = 0.72;
            this.audio.playCollisionImpact();
            this.callbacks.onCollision();
          }
        }

        // Stop inside ambush zone -> interactive extortion/police choice modal
        if (
          (enc.state === 'active' || enc.state === 'pending') &&
          dz < 26 &&
          dz > -10 &&
          busSpeedKmh < 3.5 &&
          !enc.hornScared
        ) {
          enc.state = 'stopped_modal';
          this.callbacks.onEncounterStop?.('robber', enc.severity, enc.id);
        }

        // Passed past the ambush zone -> Avoid or Escape outcome
        if ((enc.state === 'active' || enc.state === 'pending') && dz < -20) {
          if (enc.hitBarrier || busSpeedKmh >= 40 || enc.hornScared) {
            enc.state = 'escaped';
            this.callbacks.onEncounterResolved?.('escaped', enc.severity, enc.hitBarrier);
          } else {
            enc.state = 'avoided';
            this.callbacks.onEncounterResolved?.('avoided', enc.severity, false);
          }
        }
      } else if (enc.kind === 'police_checkpoint') {
        if (enc.state === 'pending' && dz < 165 && dz > 15) {
          enc.state = 'active';
          enc.inspectionStage = 'approaching';
        }
        if (enc.state === 'active') {
          if (dz < 60 && dz > -10) {
            enc.inspectionStage = 'stop_requested';
          }
          // Stop in checkpoint inspection bay -> officer walks to driver's right-side window
          if (dz > -12 && dz < 22 && busSpeedKmh < 3.5 && enc.group && enc.npcs[0]) {
            this.physics.speedMs = 0;
            enc.state = 'officer_walking';
            enc.inspectionStage = 'officer_walking';
            enc.officerWalkProgress = 0;

            const bx = this.physics.x;
            const by = enc.group.position.y;
            const bz = this.physics.z;
            const bh = this.physics.heading;

            // Driver window sits on +X side of bus (+bus.widthM/2 + 0.72) near front cab (bus.lengthM/2 - 1.45)
            const standLocalX = this.activeBus.widthM * 0.5 + 0.72;
            const standLocalZ = this.activeBus.lengthM * 0.5 - 1.45;
            const standWorld = new THREE.Vector3(
              bx + standLocalX * Math.cos(bh) + standLocalZ * Math.sin(bh),
              by,
              bz - standLocalX * Math.sin(bh) + standLocalZ * Math.cos(bh)
            );
            const lookWorld = new THREE.Vector3(
              bx + 0.62 * Math.cos(bh) + standLocalZ * Math.sin(bh),
              by,
              bz - 0.62 * Math.sin(bh) + standLocalZ * Math.cos(bh)
            );

            enc.officerStartLocal = enc.npcs[0].root.position.clone();
            enc.officerTargetLocal = enc.group.worldToLocal(standWorld.clone());
            enc.officerTargetLocal.y = 0;
            enc.officerLookLocal = enc.group.worldToLocal(lookWorld.clone());
            enc.officerLookLocal.y = 0;
          } else if (dz < -15 && busSpeedKmh >= 15) {
            // Ran through checkpoint without stopping for inspection -> Highway Police e-Challan!
            enc.state = 'avoided';
            enc.inspectionStage = 'none';
            this.audio.playPoliceSiren(2.0);
            this.callbacks.onCheckpointSkipped?.(
              enc.locationLabel ?? 'Highway Police Checkpost',
              3000
            );
          }
        } else if (enc.state === 'officer_walking') {
          // Hold bus stopped smoothly while officer walks to driver window
          this.physics.speedMs = 0;
        }
      }
    }
  }

  private updateBoardingAnimations(dt: number): void {
    if (this.boardingPassengers.length === 0) return;

    for (let i = this.boardingPassengers.length - 1; i >= 0; i--) {
      const p = this.boardingPassengers[i];
      p.progress += dt * 0.72;
      if (p.progress >= 0 && p.progress <= 1) {
        p.mesh.position.lerpVectors(p.startPos, p.endPos, p.progress);
        p.mesh.position.y += Math.abs(Math.sin(p.progress * Math.PI * 6)) * 0.1;
        p.mesh.lookAt(p.endPos.x, p.mesh.position.y, p.endPos.z);
      } else if (p.progress > 1) {
        this.boardingGroup.remove(p.mesh);
        p.mesh.traverse((c) => {
          if ((c as THREE.Mesh).isMesh) {
            (c as THREE.Mesh).geometry.dispose();
            ((c as THREE.Mesh).material as THREE.Material).dispose();
          }
        });
        this.boardingPassengers.splice(i, 1);
      }
    }
  }

  private updateRain(dt: number): void {
    if (!this.rainPoints || !this.rainPoints.visible) return;
    this.rainPoints.position.set(this.physics.x, 0, this.physics.z + 12);
    const attr = this.rainPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < attr.count; i++) {
      let y = arr[i * 3 + 1] - dt * 26;
      if (y < 0) y = 24;
      arr[i * 3 + 1] = y;
    }
    attr.needsUpdate = true;
  }

  private updateCamera(dt: number, nowMs: number, roadType: string): void {
    if (!this.builtBus) return;
    const bx = this.physics.x;
    const by = this.physics.y;
    const bz = this.physics.z;
    const bh = this.physics.heading;

    if (this.gameMode === 'playing') {
      const framing = this.accidentCtrl.getCameraFraming();
      if (framing && framing.active) {
        this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, framing.targetPos.x, 4.5, dt);
        this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, framing.targetPos.y, 4.5, dt);
        this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, framing.targetPos.z, 4.5, dt);
        this.camera.lookAt(framing.lookAt);
        return;
      }
    }

    if (this.gameMode === 'title') {
      this.titleAngle += dt * 0.18;
      const dist = 14.5;
      _camTargetPos.set(
        bx + Math.sin(this.titleAngle) * dist,
        by + 4.1 + Math.sin(this.titleAngle * 0.7) * 0.6,
        bz + Math.cos(this.titleAngle) * dist
      );
      _camLookAt.set(bx - 1.5, by + 1.9, bz + 1.2);
      this.camera.position.lerp(_camTargetPos, Math.min(1, dt * 4));
      this.camera.lookAt(_camLookAt);
      return;
    }

    const speedRatio = Math.min(1, Math.abs(this.physics.speedMs) / 34);
    const roughScale =
      roadType === 'narrow_road' || roadType === 'village_road' ? 1.8 : 0.8;
    const roadVibY =
      Math.sin(nowMs * 0.023) * speedRatio * roughScale * 0.007 +
      Math.sin(nowMs * 0.041) * speedRatio * 0.003;
    const roadVibX = Math.cos(nowMs * 0.019) * speedRatio * roughScale * 0.004;

    const shake =
      this.physics.collisionShake > 0
        ? (Math.random() - 0.5) * this.physics.collisionShake * 0.35
        : 0;

    const targetFov = this.cameraMode === 'cockpit' ? 64 : 56 + speedRatio * 9;
    if (Math.abs(this.camera.fov - targetFov) > 0.1) {
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
      this.camera.updateProjectionMatrix();
    }

    if (this.cameraMode === 'cockpit') {
      _localOffset.copy(this.builtBus.cockpitCameraPos);
      _localOffset.applyAxisAngle(_worldPos.set(0, 1, 0), bh);
      _camTargetPos.set(
        bx + _localOffset.x + shake + roadVibX,
        by + _localOffset.y + this.physics.bodyHeave + shake + roadVibY,
        bz + _localOffset.z
      );
      _camLookAt.set(
        bx + Math.sin(bh) * 28,
        by + 1.75 + Math.sin(this.physics.pitch) * 28 + this.physics.bodyPitch * 10 + roadVibY * 1.5,
        bz + Math.cos(bh) * 28
      );
      this.camera.position.copy(_camTargetPos);
      this.camera.lookAt(_camLookAt);
    } else if (this.cameraMode === 'hood') {
      _localOffset.copy(this.builtBus.hoodCameraPos);
      _localOffset.applyAxisAngle(_worldPos.set(0, 1, 0), bh);
      _camTargetPos.set(
        bx + _localOffset.x + shake + roadVibX,
        by + _localOffset.y + this.physics.bodyHeave + shake + roadVibY,
        bz + _localOffset.z
      );
      _camLookAt.set(bx + Math.sin(bh) * 32, by + 1.4 + Math.sin(this.physics.pitch) * 32, bz + Math.cos(bh) * 32);
      this.camera.position.copy(_camTargetPos);
      this.camera.lookAt(_camLookAt);
    } else if (this.cameraMode === 'cinematic') {
      _camTargetPos.set(bx - 10.5, by + 5.2, bz + 12.0);
      _camLookAt.set(bx, by + 1.8, bz + 2);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 4, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 4, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 4, dt);
      this.camera.lookAt(_camLookAt);
    } else {
      const chaseDist = 11.8 + speedRatio * 2.2;
      _camTargetPos.set(
        bx - Math.sin(bh) * chaseDist + shake + roadVibX,
        by + 4.4 + shake + roadVibY,
        bz - Math.cos(bh) * chaseDist
      );
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camTargetPos.x, 7.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camTargetPos.y, 7.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camTargetPos.z, 7.5, dt);
      _camLookAt.set(bx + Math.sin(bh) * 14, by + 1.9 + Math.sin(this.physics.pitch) * 14, bz + Math.cos(bh) * 14);
      this.camera.lookAt(_camLookAt);
    }
  }

  private handleResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (this.gameMode !== 'playing') return;
    this.audio.init();
    this.heldKeys.add(e.code);

    if (e.code === 'KeyH') this.triggerAction('horn');
    else if (e.code === 'KeyL') this.triggerAction('headlights');
    else if (e.code === 'KeyF') this.triggerAction('hazard');
    else if (e.code === 'KeyI') this.triggerAction('ignition');
    else if (e.code === 'Space') {
      e.preventDefault();
      this.triggerAction('handbrake');
    } else if (e.code === 'KeyO') this.triggerAction('door');
    else if (e.code === 'KeyQ') this.triggerAction('leftIndicator');
    else if (e.code === 'KeyE') this.triggerAction('rightIndicator');
    else if (e.code === 'KeyC') this.triggerAction('camera');
    else if (e.code === 'KeyR') this.triggerAction('reverse');
    else if (e.code === 'Equal' || e.code === 'NumpadAdd' || e.code === 'KeyX') this.triggerAction('gearUp');
    else if (e.code === 'Minus' || e.code === 'NumpadSubtract' || e.code === 'KeyZ') this.triggerAction('gearDown');
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.heldKeys.delete(e.code);
  };

  private handleWindowBlur = (): void => {
    this.heldKeys.clear();
    this.touchInputs.throttle = 0;
    this.touchInputs.brake = 0;
    this.touchInputs.steerInput = 0;
    this.touchInputs.clutch = false;
    this.touchSteerLeft = false;
    this.touchSteerRight = false;
  };

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);

    for (const t of this.trafficActors) {
      (t.labelSprite.material as THREE.SpriteMaterial).dispose();
      t.brakeMat?.dispose();
      t.policeRedMat?.dispose();
      t.policeBlueMat?.dispose();
    }
    this.clearEncountersAndPolice();
    this.accidentCtrl.dispose();
    this.builtBus?.dispose();
    this.worldStreamer?.dispose();
    this.skyDome.geometry.dispose();
    this.skyMat.dispose();
    if (this.rainPoints) {
      this.rainPoints.geometry.dispose();
      (this.rainPoints.material as THREE.Material).dispose();
    }
    Object.values(this.textures).forEach((t) => t.dispose());
    this.cubeRenderTarget?.dispose();
    this.composer?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
