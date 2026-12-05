import { BusModel, TransmissionType, WeatherType } from '../types/game';
import { sampleRoadAt } from './roadCurve';

export interface BusPhysicsState {
  x: number;
  y: number;
  z: number;
  heading: number; // radians, 0 = moving along +Z
  pitch: number; // radians road slope pitch
  speedMs: number;
  rpm: number;
  gear: number; // -1 = R, 0 = N, 1..gears
  shiftTimer: number; // torque dip & clutch-engage window during gear changes
  brakeApplied: number; // progressive pneumatic brake pressure 0..1
  engineBraking: boolean;
  steerAngle: number; // -1..1 normalized
  fuelPercent: number;
  airPressureBar: number;
  handbrake: boolean;
  headlights: boolean;
  leftIndicator: boolean;
  rightIndicator: boolean;
  hazardLights: boolean;
  doorOpen: boolean;
  engineRunning: boolean;
  bodyPitch: number;
  bodyRoll: number;
  bodyHeave: number;
  bodyHeaveVel: number;
  wheelSpin: number;
  distanceDrivenM: number;
  collisionShake: number;
}

export interface DriveInputs {
  throttle: number;
  brake: number;
  steerInput: number;
  clutch: boolean;
}

const GEAR_RATIOS: Record<number, number[]> = {
  5: [3.85, 2.32, 1.54, 1.1, 0.82],
  6: [4.05, 2.58, 1.78, 1.3, 0.98, 0.78],
  8: [4.25, 3.05, 2.25, 1.72, 1.32, 1.04, 0.85, 0.72],
  12: [4.5, 3.6, 2.85, 2.3, 1.85, 1.5, 1.24, 1.04, 0.9, 0.8, 0.72, 0.66],
};

// Speed thresholds (km/h) matching realistic heavy coach shift points with hysteresis:
// 0-15 (G1), 15-30 (G2), 30-50 (G3), 50-75 (G4), 75+ (G5), plus smooth overdrive for 6/8/12-speed buses
const UPSHIFT_KMH = [15, 30, 50, 75, 92, 106, 118, 128, 138, 148, 158];
const DOWNSHIFT_KMH = [11, 24, 43, 66, 84, 98, 110, 120, 130, 140, 150];

export function createInitialPhysicsState(fuelPercent = 100): BusPhysicsState {
  const startRoad = sampleRoadAt(52);
  return {
    x: startRoad.centerX - Math.min(5.6, startRoad.halfWidth * 0.48),
    y: startRoad.elevationY,
    z: 52,
    heading: startRoad.tangentAngle,
    pitch: startRoad.pitchAngle,
    speedMs: 0,
    rpm: 760,
    gear: 1,
    shiftTimer: 0,
    brakeApplied: 0,
    engineBraking: false,
    steerAngle: 0,
    fuelPercent,
    airPressureBar: 8.6,
    handbrake: false,
    headlights: true,
    leftIndicator: false,
    rightIndicator: false,
    hazardLights: false,
    doorOpen: false,
    engineRunning: true,
    bodyPitch: 0,
    bodyRoll: 0,
    bodyHeave: 0,
    bodyHeaveVel: 0,
    wheelSpin: 0,
    distanceDrivenM: 0,
    collisionShake: 0,
  };
}

export function stepBusPhysics(
  state: BusPhysicsState,
  bus: BusModel,
  inputs: DriveInputs,
  transmission: TransmissionType,
  weather: WeatherType,
  steeringSensitivity: number,
  dt: number,
  onGearShift?: () => void,
  onAirBrake?: () => void
): void {
  const safeDt = Math.min(dt, 0.05);
  const ratios = GEAR_RATIOS[bus.gears] ?? GEAR_RATIOS[6];
  const maxSpeedMs = bus.maxSpeedKmh / 3.6;

  const roadBefore = sampleRoadAt(state.z);
  const weatherGrip =
    weather === 'flooded_monsoon'
      ? 0.62
      : weather === 'monsoon_rain'
        ? 0.76
        : weather === 'winter_fog'
          ? 0.88
          : weather === 'dusty_summer'
            ? 0.94
            : 1.0;
  const surfaceGrip =
    roadBefore.roadSurface === 'damaged_asphalt'
      ? 0.84
      : roadBefore.roadSurface === 'brick_rural'
        ? 0.88
        : roadBefore.roadSurface === 'haor_causeway'
          ? 0.86
          : roadBefore.roadSurface === 'regional_two_lane' || roadBefore.roadType === 'narrow_road'
            ? 0.93
            : 1.0;
  const grip = weatherGrip * surfaceGrip;

  const speedFactor = Math.max(0.32, 1 - Math.abs(state.speedMs) / (maxSpeedMs * 1.35));
  const steerResp = bus.steerResponse ?? 1.0;
  const targetSteer = inputs.steerInput * steeringSensitivity * speedFactor;
  state.steerAngle += (targetSteer - state.steerAngle) * Math.min(1, safeDt * 7.5 * steerResp);

  if (state.shiftTimer > 0) {
    state.shiftTimer = Math.max(0, state.shiftTimer - safeDt);
  }

  const speedKmh = Math.abs(state.speedMs) * 3.6;

  // Realistic 5+ speed Automatic Gearbox based on coach speed bands + hysteresis
  if (transmission === 'Automatic' && !inputs.clutch) {
    if (state.gear === 0 && inputs.throttle > 0.05) {
      state.gear = 1;
      state.shiftTimer = 0.22;
      onGearShift?.();
    } else if (state.gear > 0 && state.shiftTimer <= 0) {
      const upThreshold = UPSHIFT_KMH[state.gear - 1] ?? 999;
      const downThreshold = state.gear > 1 ? (DOWNSHIFT_KMH[state.gear - 2] ?? 0) : -1;

      if (speedKmh >= upThreshold && state.gear < bus.gears && inputs.throttle > 0.08) {
        state.gear++;
        state.shiftTimer = 0.24;
        onGearShift?.();
      } else if (speedKmh < downThreshold && state.gear > 1) {
        state.gear--;
        state.shiftTimer = 0.18;
        onGearShift?.();
      }
    }
  }

  const canDrive = state.engineRunning && state.fuelPercent > 0 && !state.handbrake && !state.doorOpen;
  let driveAccel = 0;
  let engineBrakeDecel = 0;

  if (canDrive && !inputs.clutch && state.gear !== 0) {
    const ratio = state.gear === -1 ? -3.6 : ratios[Math.min(ratios.length - 1, state.gear - 1)];
    const torqueCurve =
      0.66 + 0.44 * Math.sin(Math.min(1, Math.max(0, (state.rpm - 720) / 1720)) * Math.PI);
    const massTons = Math.max(11, bus.massKg / 1000);
    // Brisk yet progressive coach torque-to-mass acceleration (G1 -> G2 -> G3 -> G4 -> G5)
    const engineForce = (bus.horsePower * 1.18 * Math.abs(ratio) * torqueCurve) / massTons;
    const shiftTorqueScale = state.shiftTimer > 0 ? 0.25 : 1.0;
    const dir = state.gear === -1 ? -1 : 1;
    const slopeDrag = Math.sin(roadBefore.pitchAngle) * 1.4;

    driveAccel = inputs.throttle * engineForce * 0.082 * dir * grip * shiftTorqueScale - slopeDrag;

    // Diesel compression engine braking when coasting off-throttle in gear
    if (inputs.throttle < 0.05 && state.gear > 0 && state.speedMs > 1.0) {
      state.engineBraking = true;
      engineBrakeDecel = (0.38 + Math.abs(ratio) * 0.26) * Math.min(1.2, state.speedMs / 10);
    } else {
      state.engineBraking = false;
    }
  } else {
    state.engineBraking = false;
  }

  // Progressive pneumatic air brake ramp
  const prevBrakeApplied = state.brakeApplied;
  if (inputs.brake > 0.05) {
    state.brakeApplied = Math.min(1, state.brakeApplied + safeDt * 4.2 * inputs.brake);
  } else {
    state.brakeApplied = Math.max(0, state.brakeApplied - safeDt * 6.5);
  }

  let brakeDecel = 0;
  if (state.brakeApplied > 0.02) {
    const airEff = Math.min(1, state.airPressureBar / 5.5);
    const brakePower = bus.brakePower ?? 1.0;
    brakeDecel = state.brakeApplied * 11.6 * brakePower * airEff * grip;
    state.airPressureBar = Math.max(3.2, state.airPressureBar - safeDt * 0.28 * state.brakeApplied);
    // Trigger crisp compressed air brake release hiss when lifting off heavy braking or stopping
    if (prevBrakeApplied > 0.45 && inputs.brake <= 0.05 && Math.abs(state.speedMs) > 0.6) {
      onAirBrake?.();
    }
  } else {
    state.airPressureBar = Math.min(9.0, state.airPressureBar + safeDt * 0.55);
    if (prevBrakeApplied > 0.35) {
      onAirBrake?.();
    }
  }

  if (state.handbrake) brakeDecel += 14.0;

  const drag =
    0.00105 * state.speedMs * Math.abs(state.speedMs) + 0.14 * Math.sign(state.speedMs);

  const prevSpeed = state.speedMs;
  state.speedMs += driveAccel * safeDt;

  if (Math.abs(state.speedMs) > 0.02) {
    const sign = Math.sign(state.speedMs);
    const totalDecel = (brakeDecel + engineBrakeDecel + Math.abs(drag)) * safeDt;
    if (totalDecel >= Math.abs(state.speedMs)) state.speedMs = 0;
    else state.speedMs -= sign * totalDecel;
  } else {
    state.speedMs = 0;
  }

  if (state.gear === -1) {
    state.speedMs = Math.max(-6.8, Math.min(0.2, state.speedMs));
  } else {
    state.speedMs = Math.min(maxSpeedMs, Math.max(-6.5, state.speedMs));
  }

  // Natural RPM build within each gear band up toward ~2350 RPM before upshift, dropping cleanly after shift
  const gearMinSpd = state.gear > 1 ? (UPSHIFT_KMH[state.gear - 2] ?? 0) : 0;
  const gearMaxSpd = state.gear > 0 ? (UPSHIFT_KMH[state.gear - 1] ?? bus.maxSpeedKmh) : 25;
  const bandFrac =
    state.gear <= 0
      ? 0
      : Math.max(0, Math.min(1, (Math.abs(state.speedMs) * 3.6 - gearMinSpd) / Math.max(8, gearMaxSpd - gearMinSpd)));
  const shiftRpmDip = state.shiftTimer > 0 ? 0.78 : 1.0;
  const wheelDrivenRpm =
    state.gear === 0 || inputs.clutch
      ? 740 + inputs.throttle * 1650
      : (1080 + bandFrac * 1060 + inputs.throttle * 240) * shiftRpmDip;
  const targetRpm = state.engineRunning ? Math.min(2650, Math.max(720, wheelDrivenRpm)) : 0;
  state.rpm += (targetRpm - state.rpm) * Math.min(1, safeDt * 10.5);

  const wheelbase = bus.lengthM * 0.56;
  const maxSteerRad = 0.54;
  const steerRad = state.steerAngle * maxSteerRad;
  const roadTangent = roadBefore.tangentAngle;

  if (Math.abs(state.speedMs) > 0.05) {
    const angularVel = (state.speedMs / wheelbase) * Math.tan(steerRad);
    state.heading += angularVel * safeDt;
    const rel = state.heading - roadTangent;
    const clampedRel = Math.max(-0.62, Math.min(0.62, rel));
    state.heading = roadTangent + clampedRel;
  }

  const dx = Math.sin(state.heading) * state.speedMs * safeDt;
  const dz = Math.cos(state.heading) * state.speedMs * safeDt;
  state.x += dx;
  state.z += dz;
  state.distanceDrivenM += Math.abs(dz);
  state.wheelSpin += (state.speedMs * safeDt) / 0.52;

  // Dynamic road-width & elevation alignment along the active route spline
  const roadNow = sampleRoadAt(state.z);
  state.y = roadNow.elevationY;
  state.pitch += (roadNow.pitchAngle - state.pitch) * Math.min(1, safeDt * 12);

  const shoulderLimit =
    roadNow.halfWidth + (roadNow.roadType === 'bridge' || roadNow.roadType === 'flyover' ? 0.1 : 3.4);
  const lateralOffset = state.x - roadNow.centerX;
  if (lateralOffset < -shoulderLimit) {
    state.x = roadNow.centerX - shoulderLimit;
    state.heading = roadNow.tangentAngle + Math.max(0, (state.heading - roadNow.tangentAngle) * 0.45);
    state.speedMs *= 0.94;
  } else if (lateralOffset > shoulderLimit) {
    state.x = roadNow.centerX + shoulderLimit;
    state.heading = roadNow.tangentAngle + Math.min(0, (state.heading - roadNow.tangentAngle) * 0.45);
    state.speedMs *= 0.94;
  }

  if (state.engineRunning) {
    const kmStep = Math.abs(state.speedMs * safeDt) / 1000;
    const litersUsed = kmStep * bus.fuelConsumptionPerKm + safeDt * 0.0005;
    state.fuelPercent = Math.max(0, state.fuelPercent - (litersUsed / bus.fuelCapacityL) * 100);
  }

  const accelMs2 = (state.speedMs - prevSpeed) / Math.max(0.001, safeDt);
  const targetPitch = Math.max(-0.036, Math.min(0.036, -accelMs2 * 0.0048));
  const targetRoll = Math.max(-0.048, Math.min(0.048, state.steerAngle * (state.speedMs / 24) * 0.042));
  state.bodyPitch += (targetPitch - state.bodyPitch) * Math.min(1, safeDt * 8);
  state.bodyRoll += (targetRoll - state.bodyRoll) * Math.min(1, safeDt * 8);

  // Air-ride suspension heave spring-damper reacting to vertical road curvature & surface roughness
  const slopeDelta = roadNow.pitchAngle - roadBefore.pitchAngle;
  const roadRoughnessAmp =
    roadNow.roadSurface === 'damaged_asphalt'
      ? 0.034
      : roadNow.roadSurface === 'brick_rural'
        ? 0.024
        : roadNow.roadSurface === 'concrete_rural' || roadNow.roadSurface === 'haor_causeway'
          ? 0.015
          : roadNow.roadType === 'narrow_road' || roadNow.roadType === 'village_road'
            ? 0.016
            : 0.0045;
  const microUndulation =
    Math.abs(state.speedMs) > 1.5
      ? Math.sin(state.z * 0.42) * Math.min(1, Math.abs(state.speedMs) / 14) * roadRoughnessAmp
      : 0;
  const targetHeave = Math.max(-0.045, Math.min(0.045, -slopeDelta * 0.65 + microUndulation));
  const springForce = (targetHeave - state.bodyHeave) * 42 - state.bodyHeaveVel * 8.5;
  state.bodyHeaveVel += springForce * safeDt;
  state.bodyHeave = Math.max(-0.055, Math.min(0.055, state.bodyHeave + state.bodyHeaveVel * safeDt));

  state.collisionShake = Math.max(0, state.collisionShake - safeDt * 3.5);
}
