import * as THREE from 'three';
import {
  AccidentSeverity,
  AccidentStateSnapshot,
  AccidentTargetKind,
} from '../types/game';
import {
  AccidentMood,
  AccidentNpcAnim,
  AccidentNpcRig,
  AccidentSmokePool,
  animateAccidentNpc,
  createAccidentNpc,
  setAccidentNpcMood,
} from './accidentBuilder';
import { RouteSpline } from './roadCurve';
import { applyTrafficVehicleDamage, createTrafficVehicle, TrafficActor } from './trafficBuilder';

export type AccidentActionType =
  | 'exit_bus'
  | 'inspect'
  | 'talk_driver'
  | 'apologize'
  | 'argue'
  | 'separate_fight'
  | 'call_police'
  | 'call_emergency'
  | 'return_bus'
  | 'resume_driving';

export type AccidentSpeakerRole =
  | 'driver'
  | 'codriver'
  | 'other_driver'
  | 'crowd'
  | 'police'
  | 'emergency';

export interface AccidentEngineHooks {
  speakBangla: (role: AccidentSpeakerRole, bnText: string, interrupt?: boolean) => void;
  playCrash: (severity: AccidentSeverity) => void;
  playDoor: (open: boolean) => void;
  playWhistle: () => void;
  playSiren: (durationSec?: number) => void;
  playDispatch: () => void;
  onOutcome: (outcome: {
    moneyDelta: number;
    reputationDelta: number;
    conditionDelta: number;
    satisfactionDelta: number;
    passengersExited: number;
    label: string;
  }) => void;
}

interface TrackedNpc {
  rig: AccidentNpcRig;
  waypoints: THREE.Vector3[];
  moveSpeed: number;
  stayAnim: AccidentNpcAnim;
  stayMood?: AccidentMood;
  stepMode?: 'none' | 'unbuckle' | 'step_down' | 'climb_up';
  stepTimer: number;
  stepDuration: number;
  stepStart: THREE.Vector3;
  stepEnd: THREE.Vector3;
  lookAtAfter?: THREE.Vector3;
  onArrival?: () => void;
}

interface ResponderUnit {
  mesh: THREE.Group;
  redMat?: THREE.MeshBasicMaterial;
  blueMat?: THREE.MeshBasicMaterial;
  z: number;
  targetZ: number;
  sideOffset: number;
  arrived: boolean;
}

const _tmpVec = new THREE.Vector3();
const _busForward = new THREE.Vector3();

function busLocalToWorld(
  bx: number,
  by: number,
  bz: number,
  bh: number,
  lx: number,
  ly: number,
  lz: number
): THREE.Vector3 {
  return new THREE.Vector3(
    bx + lx * Math.cos(bh) + lz * Math.sin(bh),
    by + ly,
    bz - lx * Math.sin(bh) + lz * Math.cos(bh)
  );
}

export class AccidentController {
  private scene: THREE.Scene;
  private hooks: AccidentEngineHooks;
  private smokePool: AccidentSmokePool;
  private group = new THREE.Group();

  private active = false;
  private snapshot: AccidentStateSnapshot | null = null;
  private cumulativeDamage01 = 0;
  private impactSide: -1 | 0 | 1 = 0;

  private driverDoorOpen = false;
  private driverDoorAnim = 0;
  private driverExitedCab = false;
  private passengerDoorForcedOpen: boolean | null = null;

  private busX = 0;
  private busY = 0;
  private busZ = 0;
  private busHeading = 0;
  private busW = 2.55;
  private busL = 12.2;

  private collidedActor: TrafficActor | null = null;
  private trackedNpcs: TrackedNpc[] = [];
  private mainDriverNpc: TrackedNpc | null = null;
  private codriverNpc: TrackedNpc | null = null;
  private otherDriverNpc: TrackedNpc | null = null;
  private policeNpc: TrackedNpc | null = null;
  private paramedicNpc: TrackedNpc | null = null;
  private crowdNpcs: TrackedNpc[] = [];

  private policeUnit: ResponderUnit | null = null;
  private ambulanceUnit: ResponderUnit | null = null;

  private crowdChatterTimer = 0;
  private chatterIdx = 0;
  private outcomeApplied = false;
  private cooldownUntilMs = 0;

  constructor(scene: THREE.Scene, hooks: AccidentEngineHooks) {
    this.scene = scene;
    this.hooks = hooks;
    this.smokePool = new AccidentSmokePool(scene, 20);
    this.scene.add(this.group);
  }

  public isActive(): boolean {
    return this.active;
  }

  public isDriverOutsideCab(): boolean {
    return this.driverExitedCab;
  }

  public getDriverDoorAnim(): number {
    return this.driverDoorAnim;
  }

  public getPassengerDoorOverride(): boolean | null {
    return this.passengerDoorForcedOpen;
  }

  public getCumulativeDamage01(): number {
    return this.cumulativeDamage01;
  }

  public getSnapshot(): AccidentStateSnapshot | null {
    return this.snapshot ? { ...this.snapshot } : null;
  }

  public canTriggerCollision(nowMs: number): boolean {
    return !this.active && nowMs >= this.cooldownUntilMs;
  }

  public repairDamage(): void {
    this.cumulativeDamage01 = 0;
    this.smokePool.clear();
  }

  public getCameraFraming(): {
    active: boolean;
    targetPos: THREE.Vector3;
    lookAt: THREE.Vector3;
  } | null {
    if (!this.active || !this.snapshot) return null;
    const phase = this.snapshot.phase;
    if (
      phase === 'impact_settling' ||
      phase === 'inside_cab' ||
      phase === 'none'
    ) {
      return null;
    }

    const frontCenter = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      0,
      1.35,
      this.busL * 0.5 + 1.85
    );

    if (phase === 'returning_to_bus' || phase === 'exiting') {
      const driverAnchor = this.mainDriverNpc
        ? this.mainDriverNpc.rig.root.position
        : frontCenter;
      const camPos = busLocalToWorld(
        this.busX,
        this.busY,
        this.busZ,
        this.busHeading,
        this.busW * 0.5 + 3.4,
        2.15,
        this.busL * 0.5 + 0.6
      );
      return {
        active: true,
        targetPos: camPos,
        lookAt: new THREE.Vector3(driverAnchor.x, driverAnchor.y + 1.15, driverAnchor.z),
      };
    }

    // Outside scene: frame main driver, co-driver, other driver & crowd beside front bumper
    const camPos = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      this.busW * 0.5 + 4.3,
      2.35,
      this.busL * 0.5 + 5.2
    );
    return {
      active: true,
      targetPos: camPos,
      lookAt: frontCenter,
    };
  }

  public triggerAccident(params: {
    targetKind: AccidentTargetKind;
    targetLabel: string;
    impactSpeedKmh: number;
    impactAngleDeg: number;
    impactSide: -1 | 0 | 1;
    busX: number;
    busY: number;
    busZ: number;
    busHeading: number;
    busWidthM: number;
    busLengthM: number;
    passengersOnboard: number;
    collidedActor?: TrafficActor | null;
  }): void {
    this.clearSceneProps();

    this.busX = params.busX;
    this.busY = params.busY;
    this.busZ = params.busZ;
    this.busHeading = params.busHeading;
    this.busW = params.busWidthM;
    this.busL = params.busLengthM;
    this.impactSide = params.impactSide;
    this.collidedActor = params.collidedActor ?? null;
    this.outcomeApplied = false;
    this.driverDoorOpen = false;
    this.driverExitedCab = false;
    this.passengerDoorForcedOpen = null;
    this.crowdChatterTimer = 0;

    const spd = Math.max(8, params.impactSpeedKmh);
    const severity: AccidentSeverity =
      params.targetKind === 'pedestrian' || spd >= 48
        ? 'severe'
        : spd >= 27
          ? 'moderate'
          : 'minor';

    const dmgStep = severity === 'severe' ? 0.54 : severity === 'moderate' ? 0.34 : 0.16;
    this.cumulativeDamage01 = Math.min(1, this.cumulativeDamage01 + dmgStep);

    const repairCostBdt =
      severity === 'severe'
        ? 4500 + Math.round(spd * 45)
        : severity === 'moderate'
          ? 2100 + Math.round(spd * 25)
          : 750 + Math.round(spd * 12);

    const exitedCount =
      params.passengersOnboard <= 0
        ? 0
        : severity === 'severe'
          ? Math.min(3, params.passengersOnboard)
          : severity === 'moderate'
            ? Math.min(2, params.passengersOnboard)
            : 0;

    const crowdCount =
      severity === 'severe' ? 5 : severity === 'moderate' ? 4 : 2;

    if (this.collidedActor) {
      applyTrafficVehicleDamage(
        this.collidedActor,
        (params.impactAngleDeg * Math.PI) / 180,
        severity
      );
      // Park collided actor directly ahead / skewed near impact so scene feels grounded
      const frontTarget = busLocalToWorld(
        this.busX,
        this.busY,
        this.busZ,
        this.busHeading,
        this.impactSide * 0.75,
        0,
        this.busL * 0.5 + this.collidedActor.halfL + 0.55
      );
      this.collidedActor.x = frontTarget.x;
      this.collidedActor.z = frontTarget.z;
      this.collidedActor.mesh.position.set(frontTarget.x, this.busY, frontTarget.z);
    }

    this.hooks.playCrash(severity);

    this.active = true;
    this.snapshot = {
      id: `acc_${Date.now()}`,
      active: true,
      phase: 'inside_cab',
      severity,
      targetKind: params.targetKind,
      targetLabel: params.targetLabel,
      impactSpeedKmh: Math.round(spd),
      impactAngleDeg: Math.round(Math.abs(params.impactAngleDeg)),
      busDamagePercent: Math.round(this.cumulativeDamage01 * 100),
      otherDriverOut: params.targetKind === 'vehicle',
      canFight: params.targetKind === 'vehicle',
      isFighting: false,
      fightSeparated: false,
      policeArrived: false,
      emergencyCalled: false,
      crowdCount,
      passengersExitedCount: exitedCount,
      inspectedDamage: false,
      talkedToDriver: false,
      resolvedOutcome: 'pending',
      repairCostBdt,
      policeFineBdt: 0,
      headlineNote:
        severity === 'severe'
          ? `Severe impact with ${params.targetLabel} at ${Math.round(spd)} km/h`
          : severity === 'moderate'
            ? `Collision with ${params.targetLabel} — check damage & road situation`
            : `Minor contact with ${params.targetLabel}`,
    };

    // Spawn outside crowd & other vehicle driver immediately so scene looks alive through windshield
    this.spawnOutsideCrowdAndOtherDriver(crowdCount, severity);

    // Co-driver inside the bus reacts immediately in Bangla
    const codriverLine =
      severity === 'severe'
        ? 'ওস্তাদ! বড় দুর্ঘটনা হয়ে গেছে! ইঞ্জিন বন্ধ করে তাড়াতাড়ি নিচে নেমে দেখুন!'
        : params.targetKind === 'vehicle'
          ? 'ওস্তাদ, সামনের গাড়িতে ধাক্কা লেগেছে! দরজা খুলে নেমে কথা বলুন।'
          : 'ওস্তাদ, গাড়িতে ধাক্কা লেগেছে! চলুন নেমে ক্ষয়ক্ষতি দেখে আসি।';
    this.hooks.speakBangla('codriver', codriverLine, true);
  }

  private spawnOutsideCrowdAndOtherDriver(
    crowdCount: number,
    severity: AccidentSeverity
  ): void {
    const spotCenter = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      0,
      0,
      this.busL * 0.5 + 1.9
    );

    if (this.snapshot?.targetKind === 'vehicle') {
      const rig = createAccidentNpc('other_driver', 11);
      setAccidentNpcMood(rig, severity === 'minor' ? 'shocked' : 'angry');
      const start = busLocalToWorld(
        this.busX,
        this.busY,
        this.busZ,
        this.busHeading,
        this.impactSide * 0.8 + 1.4,
        0,
        this.busL * 0.5 + 3.4
      );
      const stand = busLocalToWorld(
        this.busX,
        this.busY,
        this.busZ,
        this.busHeading,
        0.35,
        0,
        this.busL * 0.5 + 2.65
      );
      rig.root.position.copy(start);
      rig.root.lookAt(spotCenter.x, this.busY, spotCenter.z);
      this.group.add(rig.root);

      this.otherDriverNpc = {
        rig,
        waypoints: [stand],
        moveSpeed: 1.75,
        stayAnim: 'argue',
        stayMood: severity === 'minor' ? 'shocked' : 'angry',
        stepMode: 'none',
        stepTimer: 0,
        stepDuration: 0,
        stepStart: start.clone(),
        stepEnd: stand.clone(),
        lookAtAfter: busLocalToWorld(
          this.busX,
          this.busY,
          this.busZ,
          this.busHeading,
          0.95,
          0,
          this.busL * 0.5 + 1.25
        ),
      };
      this.trackedNpcs.push(this.otherDriverNpc);
    }

    // Gather Bangladeshi roadside spectators & smartphone filmer around the collision
    for (let i = 0; i < crowdCount; i++) {
      const isFilmer = i === 0 || (i === 3 && crowdCount >= 4);
      const rig = createAccidentNpc(isFilmer ? 'crowd_filmer' : 'crowd', i * 3 + 2);
      setAccidentNpcMood(rig, 'shocked');
      const sideSign = i % 2 === 0 ? -1 : 1;
      const start = busLocalToWorld(
        this.busX,
        this.busY,
        this.busZ,
        this.busHeading,
        sideSign * (this.busW * 0.5 + 3.8 + i * 0.9),
        0,
        this.busL * 0.5 + 1.0 + (i - 1) * 1.4
      );
      const stand = busLocalToWorld(
        this.busX,
        this.busY,
        this.busZ,
        this.busHeading,
        sideSign * (1.85 + (i % 3) * 0.72),
        0,
        this.busL * 0.5 + 1.25 + (i % 2) * 1.2
      );
      rig.root.position.copy(start);
      rig.root.lookAt(spotCenter.x, this.busY, spotCenter.z);
      this.group.add(rig.root);

      const npc: TrackedNpc = {
        rig,
        waypoints: [stand],
        moveSpeed: 1.5 + (i % 3) * 0.18,
        stayAnim: isFilmer ? 'film_phone' : 'crowd_react',
        stayMood: 'shocked',
        stepMode: 'none',
        stepTimer: 0,
        stepDuration: 0,
        stepStart: start.clone(),
        stepEnd: stand.clone(),
        lookAtAfter: spotCenter.clone(),
      };
      this.crowdNpcs.push(npc);
      this.trackedNpcs.push(npc);
    }
  }

  public performAction(action: AccidentActionType, routeSpline: RouteSpline): void {
    if (!this.active || !this.snapshot) return;
    const snap = this.snapshot;

    switch (action) {
      case 'exit_bus': {
        if (snap.phase !== 'inside_cab' && snap.phase !== 'impact_settling') return;
        this.beginCrewAndPassengerExit();
        break;
      }

      case 'inspect': {
        snap.inspectedDamage = true;
        if (snap.phase === 'inside_cab') {
          this.beginCrewAndPassengerExit();
          return;
        }
        if (this.mainDriverNpc) {
          const inspPos = busLocalToWorld(
            this.busX,
            this.busY,
            this.busZ,
            this.busHeading,
            0.35,
            0,
            this.busL * 0.5 + 0.95
          );
          this.mainDriverNpc.waypoints = [inspPos];
          this.mainDriverNpc.stayAnim = 'inspect';
          this.mainDriverNpc.lookAtAfter = busLocalToWorld(
            this.busX,
            this.busY,
            this.busZ,
            this.busHeading,
            0,
            0,
            this.busL * 0.5
          );
        }
        if (this.codriverNpc) {
          const coPos = busLocalToWorld(
            this.busX,
            this.busY,
            this.busZ,
            this.busHeading,
            -0.65,
            0,
            this.busL * 0.5 + 1.05
          );
          this.codriverNpc.waypoints = [coPos];
          this.codriverNpc.stayAnim = 'inspect';
        }
        const dmgLine =
          snap.severity === 'severe'
            ? 'সামনের বাম্পার বেঁকে গেছে, উইন্ডশিল্ডেও ফাটল ধরেছে, ওস্তাদ! ইঞ্জিন থেকে ধোঁয়া বের হচ্ছে।'
            : 'সামনের বাম্পার আর হেডলাইটে একটু দাগ পড়েছে, তবে বড় কোনো যান্ত্রিক ক্ষতি হয়নি।';
        snap.headlineNote = 'Inspecting front bumper, windshield & casualty status';
        this.hooks.speakBangla('codriver', dmgLine, true);
        break;
      }

      case 'talk_driver': {
        if (snap.targetKind !== 'vehicle') return;
        snap.talkedToDriver = true;
        snap.phase = 'arguing';
        this.moveDriversFaceToFace('argue');
        snap.headlineNote = 'Talking to the other vehicle driver';
        this.hooks.speakBangla(
          'other_driver',
          'ভাই, গাড়ি এভাবে চালান কেন? আপনার দোষে আমার গাড়ির ক্ষতি হয়েছে!',
          true
        );
        break;
      }

      case 'apologize': {
        snap.phase = 'peaceful_settlement';
        snap.isFighting = false;
        snap.resolvedOutcome = 'apologized';
        snap.headlineNote = 'Apologized calmly — situation de-escalated';

        if (this.mainDriverNpc) {
          setAccidentNpcMood(this.mainDriverNpc.rig, 'apologetic');
          this.mainDriverNpc.stayAnim = 'apologize';
        }
        if (this.otherDriverNpc) {
          setAccidentNpcMood(this.otherDriverNpc.rig, 'calm');
          this.otherDriverNpc.stayAnim = 'idle';
        }
        if (this.codriverNpc) {
          this.codriverNpc.stayAnim = 'idle';
        }
        this.hooks.speakBangla(
          'driver',
          'দুঃখিত ভাই, অসাবধানতাবশত হয়ে গেছে। আমি ক্ষতির ব্যবস্থা করছি, মাফ করবেন।',
          true
        );
        break;
      }

      case 'argue': {
        snap.talkedToDriver = true;
        const shouldEscalateFight =
          snap.targetKind === 'vehicle' &&
          !snap.fightSeparated &&
          !snap.policeArrived &&
          (snap.severity === 'severe' || snap.phase === 'arguing');

        if (shouldEscalateFight) {
          snap.phase = 'fighting';
          snap.isFighting = true;
          snap.headlineNote = 'Heated road-rage scuffle! Separate the drivers or call police';
          this.moveDriversFaceToFace('fight');
          this.hooks.speakBangla(
            'other_driver',
            'কী বললেন?! নিজের দোষ ঢাকছেন! গাড়ি সাইড করেন এখনই!',
            true
          );
          if (this.codriverNpc) {
            const midPos = busLocalToWorld(
              this.busX,
              this.busY,
              this.busZ,
              this.busHeading,
              0.55,
              0,
              this.busL * 0.5 + 1.85
            );
            this.codriverNpc.waypoints = [midPos];
            this.codriverNpc.stayAnim = 'separate';
          }
          window.setTimeout(() => {
            if (this.active && this.snapshot?.isFighting) {
              this.hooks.speakBangla('crowd', 'ভাই, মারামারি বন্ধ করেন! রাস্তায় জ্যাম হয়ে যাচ্ছে!', false);
            }
          }, 1900);
        } else {
          snap.phase = 'arguing';
          this.moveDriversFaceToFace('argue');
          snap.headlineNote = 'Arguing over fault at collision scene';
          this.hooks.speakBangla(
            'driver',
            'ভাই, আপনি হঠাৎ ব্রেক করেছেন! সম্পূর্ণ দোষ আমার না!',
            true
          );
        }
        break;
      }

      case 'separate_fight': {
        if (!snap.isFighting) return;
        snap.isFighting = false;
        snap.fightSeparated = true;
        snap.phase = 'scene_outside';
        snap.headlineNote = 'Co-driver & bystanders separated the scuffle';

        if (this.mainDriverNpc) {
          setAccidentNpcMood(this.mainDriverNpc.rig, 'calm');
          this.mainDriverNpc.stayAnim = 'idle';
          this.mainDriverNpc.waypoints = [
            busLocalToWorld(
              this.busX,
              this.busY,
              this.busZ,
              this.busHeading,
              1.1,
              0,
              this.busL * 0.5 + 1.15
            ),
          ];
        }
        if (this.otherDriverNpc) {
          setAccidentNpcMood(this.otherDriverNpc.rig, 'shocked');
          this.otherDriverNpc.stayAnim = 'idle';
          this.otherDriverNpc.waypoints = [
            busLocalToWorld(
              this.busX,
              this.busY,
              this.busZ,
              this.busHeading,
              -0.3,
              0,
              this.busL * 0.5 + 3.05
            ),
          ];
        }
        if (this.codriverNpc) {
          this.codriverNpc.stayAnim = 'separate';
        }
        this.hooks.speakBangla(
          'codriver',
          'ভাই থামেন, থামেন! হাতাহাতি করে কোনো লাভ নেই, আগে গাড়ি সরিয়ে রাস্তার জ্যাম কমান!',
          true
        );
        break;
      }

      case 'call_police': {
        if (this.policeUnit) return;
        snap.policeArrived = true;
        snap.isFighting = false;
        snap.phase = 'police_investigating';
        snap.policeFineBdt =
          snap.severity === 'severe' ? 3500 : snap.severity === 'moderate' ? 1800 : 800;
        snap.resolvedOutcome = 'fined_by_police';
        snap.headlineNote = 'Highway Police arrived — checking license & issuing report';

        this.hooks.playDispatch();
        this.hooks.playSiren(2.6);
        this.hooks.playWhistle();

        const spawnZ = this.busZ - 34;
        const r = routeSpline.sampleAt(spawnZ);
        const pMesh = createTrafficVehicle('police', 77);
        pMesh.position.set(r.centerX + r.halfWidth * 0.45, r.elevationY, spawnZ);
        this.scene.add(pMesh);

        this.policeUnit = {
          mesh: pMesh,
          redMat: pMesh.userData.policeRedMat as THREE.MeshBasicMaterial | undefined,
          blueMat: pMesh.userData.policeBlueMat as THREE.MeshBasicMaterial | undefined,
          z: spawnZ,
          targetZ: this.busZ - this.busL * 0.5 - 5.5,
          sideOffset: 0.45,
          arrived: false,
        };

        // Police officer steps up right away beside the front bumper
        const officerRig = createAccidentNpc('police', 1);
        setAccidentNpcMood(officerRig, 'calm');
        const offStart = busLocalToWorld(
          this.busX,
          this.busY,
          this.busZ,
          this.busHeading,
          this.busW * 0.5 + 3.6,
          0,
          this.busL * 0.2
        );
        const offStand = busLocalToWorld(
          this.busX,
          this.busY,
          this.busZ,
          this.busHeading,
          0.95,
          0,
          this.busL * 0.5 + 2.25
        );
        officerRig.root.position.copy(offStart);
        this.group.add(officerRig.root);
        this.policeNpc = {
          rig: officerRig,
          waypoints: [offStand],
          moveSpeed: 2.25,
          stayAnim: 'police_inspect',
          stepMode: 'none',
          stepTimer: 0,
          stepDuration: 0,
          stepStart: offStart,
          stepEnd: offStand,
          lookAtAfter: busLocalToWorld(
            this.busX,
            this.busY,
            this.busZ,
            this.busHeading,
            0.5,
            0,
            this.busL * 0.5 + 1.0
          ),
        };
        this.trackedNpcs.push(this.policeNpc);

        if (this.mainDriverNpc) {
          setAccidentNpcMood(this.mainDriverNpc.rig, 'calm');
          this.mainDriverNpc.stayAnim = 'idle';
        }
        if (this.otherDriverNpc) {
          setAccidentNpcMood(this.otherDriverNpc.rig, 'calm');
          this.otherDriverNpc.stayAnim = 'idle';
        }
        this.hooks.speakBangla(
          'police',
          'এই, সবাই সরে দাঁড়ান! রাস্তায় জ্যাম করবেন না। ড্রাইভার সাহেব, লাইসেন্স ও কাগজপত্র দেখান।',
          true
        );
        break;
      }

      case 'call_emergency': {
        if (this.ambulanceUnit) return;
        snap.emergencyCalled = true;
        snap.headlineNote = '999 Emergency Ambulance & Paramedic dispatched';
        this.hooks.playDispatch();
        this.hooks.playSiren(2.0);

        const spawnZ = this.busZ - 38;
        const r = routeSpline.sampleAt(spawnZ);
        const aMesh = createTrafficVehicle('ambulance', 55);
        aMesh.position.set(r.centerX - r.halfWidth * 0.55, r.elevationY, spawnZ);
        this.scene.add(aMesh);

        this.ambulanceUnit = {
          mesh: aMesh,
          z: spawnZ,
          targetZ: this.busZ - this.busL * 0.5 - 6.5,
          sideOffset: -0.58,
          arrived: false,
        };

        const medicRig = createAccidentNpc('paramedic', 3);
        setAccidentNpcMood(medicRig, 'calm');
        const mStart = busLocalToWorld(
          this.busX,
          this.busY,
          this.busZ,
          this.busHeading,
          -this.busW * 0.5 - 3.6,
          0,
          this.busL * 0.2
        );
        const mStand = busLocalToWorld(
          this.busX,
          this.busY,
          this.busZ,
          this.busHeading,
          -1.2,
          0,
          this.busL * 0.5 + 1.5
        );
        medicRig.root.position.copy(mStart);
        this.group.add(medicRig.root);
        this.paramedicNpc = {
          rig: medicRig,
          waypoints: [mStand],
          moveSpeed: 2.1,
          stayAnim: 'inspect',
          stepMode: 'none',
          stepTimer: 0,
          stepDuration: 0,
          stepStart: mStart,
          stepEnd: mStand,
          lookAtAfter: busLocalToWorld(
            this.busX,
            this.busY,
            this.busZ,
            this.busHeading,
            0,
            0,
            this.busL * 0.5 + 1.2
          ),
        };
        this.trackedNpcs.push(this.paramedicNpc);

        this.hooks.speakBangla(
          'emergency',
          '৯৯৯ জরুরি মেডিকেল টিম পৌঁছেছে। কেউ গুরুতর আহত হননি, প্রাথমিক চিকিৎসা দেওয়া হয়েছে।',
          true
        );
        break;
      }

      case 'return_bus': {
        if (snap.phase === 'inside_cab' || snap.phase === 'returning_to_bus') return;
        snap.isFighting = false;
        snap.phase = 'returning_to_bus';
        snap.headlineNote = 'Returning to driver cab and helper seat';

        const cabDoorGround = busLocalToWorld(
          this.busX,
          this.busY,
          this.busZ,
          this.busHeading,
          this.busW * 0.5 + 0.65,
          0,
          this.busL * 0.5 - 1.35
        );
        const cabSeat = busLocalToWorld(
          this.busX,
          this.busY,
          this.busZ,
          this.busHeading,
          this.busW * 0.5 - 0.5,
          1.05,
          this.busL * 0.5 - 1.5
        );

        if (this.mainDriverNpc) {
          setAccidentNpcMood(this.mainDriverNpc.rig, 'calm');
          this.mainDriverNpc.waypoints = [cabDoorGround];
          this.mainDriverNpc.moveSpeed = 2.15;
          this.mainDriverNpc.onArrival = () => {
            if (!this.mainDriverNpc) return;
            this.mainDriverNpc.stepMode = 'climb_up';
            this.mainDriverNpc.stepTimer = 0;
            this.mainDriverNpc.stepDuration = 0.65;
            this.mainDriverNpc.stepStart.copy(cabDoorGround);
            this.mainDriverNpc.stepEnd.copy(cabSeat);
          };
        }

        const paxDoorGround = busLocalToWorld(
          this.busX,
          this.busY,
          this.busZ,
          this.busHeading,
          -this.busW * 0.5 - 0.68,
          0,
          this.busL * 0.5 - 1.05
        );
        const paxStepInside = busLocalToWorld(
          this.busX,
          this.busY,
          this.busZ,
          this.busHeading,
          -this.busW * 0.5 + 0.35,
          0.95,
          this.busL * 0.5 - 1.1
        );

        if (this.codriverNpc) {
          setAccidentNpcMood(this.codriverNpc.rig, 'calm');
          this.codriverNpc.waypoints = [paxDoorGround];
          this.codriverNpc.moveSpeed = 2.15;
          this.codriverNpc.onArrival = () => {
            if (!this.codriverNpc) return;
            this.codriverNpc.stepMode = 'climb_up';
            this.codriverNpc.stepTimer = 0;
            this.codriverNpc.stepDuration = 0.65;
            this.codriverNpc.stepStart.copy(paxDoorGround);
            this.codriverNpc.stepEnd.copy(paxStepInside);
          };
        }

        this.hooks.speakBangla(
          'codriver',
          'চলুন ওস্তাদ, এখন গাড়িতে উঠে আবার যাত্রা শুরু করি।',
          true
        );
        break;
      }

      case 'resume_driving': {
        this.finalizeAndClose(routeSpline);
        break;
      }
    }
  }

  private beginCrewAndPassengerExit(): void {
    if (!this.snapshot) return;
    this.snapshot.phase = 'exiting';
    this.snapshot.headlineNote = 'Unbuckling seatbelt, opening doors & stepping out to inspect';

    this.driverDoorOpen = true;
    this.passengerDoorForcedOpen = true;
    this.driverExitedCab = true;
    this.hooks.playDoor(true);

    // 1. Main Driver: starts inside right-hand cab seat -> unbuckle -> step down -> walk to bumper
    const cabSeat = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      this.busW * 0.5 - 0.48,
      1.05,
      this.busL * 0.5 - 1.5
    );
    const cabDoorStep = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      this.busW * 0.5 + 0.65,
      0,
      this.busL * 0.5 - 1.35
    );
    const frontRightStand = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      1.0,
      0,
      this.busL * 0.5 + 1.35
    );

    const driverRig = createAccidentNpc('main_driver', 0);
    setAccidentNpcMood(driverRig, 'shocked');
    driverRig.root.position.copy(cabSeat);
    driverRig.root.lookAt(cabDoorStep.x, cabSeat.y, cabDoorStep.z);
    this.group.add(driverRig.root);

    this.mainDriverNpc = {
      rig: driverRig,
      waypoints: [frontRightStand],
      moveSpeed: 1.95,
      stayAnim: 'inspect',
      stayMood: 'shocked',
      stepMode: 'unbuckle',
      stepTimer: 0,
      stepDuration: 0.52,
      stepStart: cabSeat,
      stepEnd: cabDoorStep,
      lookAtAfter: busLocalToWorld(
        this.busX,
        this.busY,
        this.busZ,
        this.busHeading,
        0.1,
        0,
        this.busL * 0.5 + 2.4
      ),
      onArrival: () => {
        if (this.snapshot && this.snapshot.phase === 'exiting') {
          this.snapshot.phase = 'scene_outside';
          this.snapshot.headlineNote =
            this.snapshot.targetKind === 'vehicle'
              ? 'Driver & co-driver outside — talk, inspect or handle crowd'
              : 'Driver & co-driver inspecting vehicle damage outside';
        }
      },
    };
    this.trackedNpcs.push(this.mainDriverNpc);

    // 2. Co-Driver: exits kerbside passenger door (-W/2) -> steps down -> meets main driver at front
    const coSeat = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      -this.busW * 0.5 + 0.35,
      0.95,
      this.busL * 0.5 - 1.12
    );
    const coDoorStep = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      -this.busW * 0.5 - 0.68,
      0,
      this.busL * 0.5 - 1.05
    );
    const frontLeftStand = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      -0.85,
      0,
      this.busL * 0.5 + 1.45
    );

    const codriverRig = createAccidentNpc('codriver', 5);
    setAccidentNpcMood(codriverRig, 'shocked');
    codriverRig.root.position.copy(coSeat);
    codriverRig.root.lookAt(coDoorStep.x, coSeat.y, coDoorStep.z);
    this.group.add(codriverRig.root);

    this.codriverNpc = {
      rig: codriverRig,
      waypoints: [frontLeftStand],
      moveSpeed: 2.05,
      stayAnim: 'inspect',
      stayMood: 'shocked',
      stepMode: 'step_down',
      stepTimer: 0,
      stepDuration: 0.65,
      stepStart: coSeat,
      stepEnd: coDoorStep,
      lookAtAfter: busLocalToWorld(
        this.busX,
        this.busY,
        this.busZ,
        this.busHeading,
        0.1,
        0,
        this.busL * 0.5 + 2.2
      ),
    };
    this.trackedNpcs.push(this.codriverNpc);

    // 3. Frightened Passengers exiting on moderate/severe impacts
    const exitPaxCount = this.snapshot.passengersExitedCount;
    for (let i = 0; i < exitPaxCount; i++) {
      const paxRig = createAccidentNpc('passenger_exited', i + 4);
      setAccidentNpcMood(paxRig, 'shocked');
      paxRig.root.position.copy(coSeat);
      this.group.add(paxRig.root);

      const safeSide = busLocalToWorld(
        this.busX,
        this.busY,
        this.busZ,
        this.busHeading,
        -this.busW * 0.5 - 1.75 - i * 0.55,
        0,
        this.busL * 0.5 - 2.2 + i * 1.05
      );
      const paxNpc: TrackedNpc = {
        rig: paxRig,
        waypoints: [safeSide],
        moveSpeed: 1.7,
        stayAnim: 'crowd_react',
        stayMood: 'shocked',
        stepMode: 'step_down',
        stepTimer: -i * 0.35,
        stepDuration: 0.65,
        stepStart: coSeat.clone(),
        stepEnd: coDoorStep.clone(),
        lookAtAfter: frontRightStand.clone(),
      };
      this.crowdNpcs.push(paxNpc);
      this.trackedNpcs.push(paxNpc);
    }

    this.hooks.speakBangla(
      'codriver',
      'ওস্তাদ, সাবধানে নামুন! দেখি গাড়ির কী অবস্থা হয়েছে আর কেউ আহত হয়েছে কি না।',
      true
    );
  }

  private moveDriversFaceToFace(mode: 'argue' | 'fight'): void {
    const faceDriver = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      0.72,
      0,
      this.busL * 0.5 + 1.85
    );
    const faceOther = busLocalToWorld(
      this.busX,
      this.busY,
      this.busZ,
      this.busHeading,
      0.18,
      0,
      this.busL * 0.5 + 2.45
    );

    if (this.mainDriverNpc) {
      setAccidentNpcMood(this.mainDriverNpc.rig, 'angry');
      this.mainDriverNpc.waypoints = [faceDriver];
      this.mainDriverNpc.stayAnim = mode === 'fight' ? 'fight_push' : 'argue';
      this.mainDriverNpc.lookAtAfter = faceOther;
    }
    if (this.otherDriverNpc) {
      setAccidentNpcMood(this.otherDriverNpc.rig, 'angry');
      this.otherDriverNpc.waypoints = [faceOther];
      this.otherDriverNpc.stayAnim = mode === 'fight' ? 'fight_block' : 'argue';
      this.otherDriverNpc.lookAtAfter = faceDriver;
    }
  }

  private applyPenaltiesOnce(): void {
    if (this.outcomeApplied || !this.snapshot) return;
    this.outcomeApplied = true;
    const s = this.snapshot;

    const totalCost = s.repairCostBdt + s.policeFineBdt;
    const condLoss =
      s.severity === 'severe' ? -14 : s.severity === 'moderate' ? -8 : -3;
    const repDelta =
      s.resolvedOutcome === 'apologized'
        ? -1
        : s.isFighting || s.resolvedOutcome === 'fined_by_police'
          ? -5
          : -3;
    const satLoss =
      s.severity === 'severe' ? -14 : s.severity === 'moderate' ? -8 : -3;

    this.hooks.onOutcome({
      moneyDelta: -totalCost,
      reputationDelta: repDelta,
      conditionDelta: condLoss,
      satisfactionDelta: satLoss,
      passengersExited: s.passengersExitedCount,
      label: s.headlineNote,
    });
  }

  private finalizeAndClose(routeSpline: RouteSpline): void {
    this.applyPenaltiesOnce();

    if (this.collidedActor) {
      // Nudge damaged vehicle smoothly out to the shoulder so the player bus can clear the lane
      const r = routeSpline.sampleAt(this.collidedActor.z);
      const shoulderX = r.centerX - r.halfWidth * 0.85;
      this.collidedActor.x = shoulderX;
      this.collidedActor.mesh.position.x = shoulderX;
      this.collidedActor.mesh.rotation.z = 0;
      this.collidedActor.mesh.rotation.x = 0;
      this.collidedActor.accidentFreezeTimer = 0;
      this.collidedActor.damaged = false;
      this.collidedActor.damageHazardLights = false;
      this.collidedActor = null;
    }

    this.clearSceneProps();
    this.active = false;
    this.snapshot = null;
    this.driverDoorOpen = false;
    this.driverExitedCab = false;
    this.passengerDoorForcedOpen = null;
    this.cooldownUntilMs = performance.now() + 4500;
  }

  public update(
    dt: number,
    nowMs: number,
    busX: number,
    busY: number,
    busZ: number,
    busHeading: number,
    routeSpline: RouteSpline
  ): void {
    this.busX = busX;
    this.busY = busY;
    this.busZ = busZ;
    this.busHeading = busHeading;

    // Update front hood smoke pool whenever bus has active or residual structural damage >= 25%
    if (this.cumulativeDamage01 >= 0.25) {
      _busForward.set(Math.sin(busHeading), 0, Math.cos(busHeading));
      _tmpVec.set(
        busX + _busForward.x * (this.busL * 0.45),
        busY + 1.35,
        busZ + _busForward.z * (this.busL * 0.45)
      );
      this.smokePool.update(dt, _tmpVec, Math.min(1, (this.cumulativeDamage01 - 0.15) * 1.15));
    } else {
      this.smokePool.update(dt, null, 0);
    }

    const targetDriverDoor = this.driverDoorOpen ? 1 : 0;
    this.driverDoorAnim += (targetDriverDoor - this.driverDoorAnim) * Math.min(1, dt * 6);

    if (!this.active || !this.snapshot) return;
    const tSec = nowMs * 0.001;
    const beaconOn = Math.floor(nowMs / 160) % 2 === 0;

    // Glide responding Police & Emergency vehicles smoothly along road behind bus
    for (const unit of [this.policeUnit, this.ambulanceUnit]) {
      if (!unit) continue;
      if (unit.redMat && unit.blueMat) {
        unit.redMat.color.set(beaconOn ? '#ff2424' : '#3b0a0a');
        unit.blueMat.color.set(beaconOn ? '#172554' : '#38bdf8');
      }
      if (!unit.arrived) {
        unit.z += 18.5 * dt;
        if (unit.z >= unit.targetZ) {
          unit.z = unit.targetZ;
          unit.arrived = true;
        }
        const r = routeSpline.sampleAt(unit.z);
        unit.mesh.position.set(r.centerX + r.halfWidth * unit.sideOffset, r.elevationY, unit.z);
        unit.mesh.rotation.order = 'YXZ';
        unit.mesh.rotation.y = r.tangentAngle;
        unit.mesh.rotation.x = -r.pitchAngle;
      }
    }

    // Update every articulated NPC (unbuckle -> step down -> walk -> react/argue/fight/climb up)
    for (const npc of this.trackedNpcs) {
      const rig = npc.rig;

      if (npc.stepMode && npc.stepMode !== 'none') {
        npc.stepTimer += dt;
        if (npc.stepTimer < 0) {
          rig.anim = 'idle';
          animateAccidentNpc(rig, tSec, dt);
          continue;
        }
        const p = Math.min(1, npc.stepTimer / Math.max(0.1, npc.stepDuration));
        if (npc.stepMode === 'unbuckle') {
          rig.anim = 'unbuckle';
          animateAccidentNpc(rig, tSec, dt);
          if (p >= 1) {
            if (rig.seatbeltSash) rig.seatbeltSash.visible = false;
            npc.stepMode = 'step_down';
            npc.stepTimer = 0;
            npc.stepDuration = 0.68;
          }
        } else if (npc.stepMode === 'step_down') {
          rig.anim = 'step_down';
          rig.root.position.lerpVectors(npc.stepStart, npc.stepEnd, p);
          animateAccidentNpc(rig, tSec, dt);
          if (p >= 1) {
            rig.root.position.copy(npc.stepEnd);
            npc.stepMode = 'none';
          }
        } else if (npc.stepMode === 'climb_up') {
          rig.anim = 'step_down';
          rig.root.position.lerpVectors(npc.stepStart, npc.stepEnd, p);
          animateAccidentNpc(rig, tSec, dt);
          if (p >= 1) {
            npc.stepMode = 'none';
            if (npc === this.mainDriverNpc) {
              this.driverExitedCab = false;
              this.driverDoorOpen = false;
              this.passengerDoorForcedOpen = false;
              this.hooks.playDoor(false);
              rig.root.visible = false;
              this.finalizeAndClose(routeSpline);
              return;
            } else if (npc === this.codriverNpc) {
              rig.root.visible = false;
            }
          }
        }
        continue;
      }

      if (npc.waypoints.length > 0) {
        const dest = npc.waypoints[0];
        const dx = dest.x - rig.root.position.x;
        const dz = dest.z - rig.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.14) {
          const step = Math.min(dist, npc.moveSpeed * dt);
          rig.root.position.x += (dx / dist) * step;
          rig.root.position.z += (dz / dist) * step;
          rig.root.position.y = busY;
          rig.root.lookAt(dest.x, busY, dest.z);
          rig.anim = 'walk';
          animateAccidentNpc(rig, tSec, dt);
        } else {
          rig.root.position.set(dest.x, busY, dest.z);
          npc.waypoints.shift();
          if (npc.waypoints.length === 0) {
            if (npc.lookAtAfter) {
              rig.root.lookAt(npc.lookAtAfter.x, busY, npc.lookAtAfter.z);
            }
            npc.onArrival?.();
            npc.onArrival = undefined;
          }
        }
      } else {
        if (npc.lookAtAfter) {
          rig.root.lookAt(npc.lookAtAfter.x, busY, npc.lookAtAfter.z);
        }
        // Swap attacker/defender animations naturally during scuffle
        if (this.snapshot.isFighting && (npc === this.mainDriverNpc || npc === this.otherDriverNpc)) {
          const alt = Math.floor(tSec * 1.4) % 2 === 0;
          if (npc === this.mainDriverNpc) {
            rig.anim = alt ? 'fight_push' : 'fight_block';
          } else {
            rig.anim = alt ? 'fight_block' : 'fight_push';
          }
        } else {
          rig.anim = npc.stayAnim;
        }
        animateAccidentNpc(rig, tSec, dt);
      }
    }

    // Periodic ambient Bangla crowd & road-jam reactions while stopped outside
    if (
      this.snapshot.phase === 'scene_outside' ||
      this.snapshot.phase === 'arguing' ||
      this.snapshot.phase === 'fighting'
    ) {
      this.crowdChatterTimer += dt;
      if (this.crowdChatterTimer >= 7.5) {
        this.crowdChatterTimer = 0;
        const lines: Array<{ role: AccidentSpeakerRole; text: string }> = [
          { role: 'crowd', text: 'আগে গাড়ি সরান, রাস্তায় জ্যাম হয়ে যাচ্ছে!' },
          { role: 'codriver', text: 'ওস্তাদ, মানুষজন জমে যাচ্ছে, বিষয়টা তাড়াতাড়ি মীমাংসা করুন।' },
          { role: 'crowd', text: 'দূর্ঘটনা তো হয়েছে, এখন ঝগড়া না করে রাস্তা পরিষ্কার করেন ভাই!' },
        ];
        const pick = lines[this.chatterIdx % lines.length];
        this.chatterIdx++;
        this.hooks.speakBangla(pick.role, pick.text, false);
      }
    }
  }

  private clearSceneProps(): void {
    for (const npc of this.trackedNpcs) {
      this.group.remove(npc.rig.root);
    }
    this.trackedNpcs = [];
    this.mainDriverNpc = null;
    this.codriverNpc = null;
    this.otherDriverNpc = null;
    this.policeNpc = null;
    this.paramedicNpc = null;
    this.crowdNpcs = [];

    if (this.policeUnit) {
      this.scene.remove(this.policeUnit.mesh);
      this.policeUnit = null;
    }
    if (this.ambulanceUnit) {
      this.scene.remove(this.ambulanceUnit.mesh);
      this.ambulanceUnit = null;
    }
  }

  public dispose(): void {
    this.clearSceneProps();
    this.group.parent?.remove(this.group);
    this.smokePool.dispose();
  }
}
