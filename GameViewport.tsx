import React, { useEffect, useRef, useState } from 'react';
import { BusAudioEngine } from '../engine/audioEngine';
import { AccidentSpeakerRole } from '../engine/accidentController';
import { BusSimulatorEngine } from '../engine/BusSimulatorEngine';
import {
  BusModel,
  District,
  GameMode,
  GraphicsQuality,
  RoadEventType,
  RobberDifficulty,
  TelemetrySnapshot,
  TransmissionType,
  WeatherType,
} from '../types/game';

interface GameViewportProps {
  bus: BusModel;
  fromDistrict: District;
  toDistrict: District;
  distanceKm: number;
  fuelPercent: number;
  tripKey: number;
  gameMode: GameMode;
  weather: WeatherType;
  timeOfDay: number;
  graphicsQuality: GraphicsQuality;
  transmission: TransmissionType;
  steeringSensitivity: number;
  activeEvent: RoadEventType | null;
  passengersOnboard: number;
  fareEarned: number;
  audio: BusAudioEngine;
  engineRef: React.MutableRefObject<BusSimulatorEngine | null>;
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

export const GameViewport: React.FC<GameViewportProps> = ({
  bus,
  fromDistrict,
  toDistrict,
  distanceKm,
  fuelPercent,
  tripKey,
  gameMode,
  weather,
  timeOfDay,
  graphicsQuality,
  transmission,
  steeringSensitivity,
  activeEvent,
  passengersOnboard,
  fareEarned,
  audio,
  engineRef,
  onTelemetry,
  onCollision,
  onArriveDestination,
  onReachRoadEventTrigger,
  onAutoBoardPassenger,
  onAutoDropPassenger,
  onParkSuccess,
  onEncounterStop,
  onEncounterResolved,
  onCheckpointSkipped,
  onAccidentSpeak,
  onAccidentOutcome,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const callbacksRef = useRef({
    onTelemetry,
    onCollision,
    onArriveDestination,
    onReachRoadEventTrigger,
    onAutoBoardPassenger,
    onAutoDropPassenger,
    onParkSuccess,
    onEncounterStop,
    onEncounterResolved,
    onCheckpointSkipped,
    onAccidentSpeak,
    onAccidentOutcome,
  });
  callbacksRef.current = {
    onTelemetry,
    onCollision,
    onArriveDestination,
    onReachRoadEventTrigger,
    onAutoBoardPassenger,
    onAutoDropPassenger,
    onParkSuccess,
    onEncounterStop,
    onEncounterResolved,
    onCheckpointSkipped,
    onAccidentSpeak,
    onAccidentOutcome,
  };

  // Mount WebGL canvas once in isolated container
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new BusSimulatorEngine(el, bus, fromDistrict, toDistrict, audio, {
      onTelemetry: (s) => callbacksRef.current.onTelemetry(s),
      onCollision: () => callbacksRef.current.onCollision(),
      onArriveDestination: () => callbacksRef.current.onArriveDestination(),
      onReachRoadEventTrigger: (p) => callbacksRef.current.onReachRoadEventTrigger(p),
      onAutoBoardPassenger: (c) => callbacksRef.current.onAutoBoardPassenger?.(c),
      onAutoDropPassenger: (c) => callbacksRef.current.onAutoDropPassenger?.(c),
      onParkSuccess: (name, kind, reward) => callbacksRef.current.onParkSuccess?.(name, kind, reward),
      onEncounterStop: (kind, sev, id, loc) => callbacksRef.current.onEncounterStop?.(kind, sev, id, loc),
      onEncounterResolved: (outcome, sev, hit) =>
        callbacksRef.current.onEncounterResolved?.(outcome, sev, hit),
      onCheckpointSkipped: (loc, fine) => callbacksRef.current.onCheckpointSkipped?.(loc, fine),
      onAccidentSpeak: (role, bnText, interrupt) =>
        callbacksRef.current.onAccidentSpeak?.(role, bnText, interrupt),
      onAccidentOutcome: (outcome) => callbacksRef.current.onAccidentOutcome?.(outcome),
    });
    engineRef.current = engine;

    const canvas = el.querySelector('canvas');
    const onLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onRestored = () => setContextLost(false);
    canvas?.addEventListener('webglcontextlost', onLost);
    canvas?.addEventListener('webglcontextrestored', onRestored);

    return () => {
      canvas?.removeEventListener('webglcontextlost', onLost);
      canvas?.removeEventListener('webglcontextrestored', onRestored);
      engine.dispose();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild world & bus when route or selected bus changes
  useEffect(() => {
    engineRef.current?.rebuildWorldAndBus(bus, fromDistrict, toDistrict, distanceKm, fuelPercent);
  }, [tripKey, bus, fromDistrict, toDistrict, distanceKm, engineRef]);

  // Sync live simulation parameters without tearing down canvas
  useEffect(() => {
    engineRef.current?.setSimulationParams({
      gameMode,
      weather,
      timeOfDay,
      graphicsQuality,
      transmission,
      steeringSensitivity,
      activeEvent,
      passengersOnboard,
      fareEarned,
    });
  }, [
    gameMode,
    weather,
    timeOfDay,
    graphicsQuality,
    transmission,
    steeringSensitivity,
    activeEvent,
    passengersOnboard,
    fareEarned,
    engineRef,
  ]);

  return (
    <div className="fixed inset-0 w-full h-full bg-[#0b1015]">
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0b1015] text-slate-200 z-50">
          <div className="text-center p-6 border border-slate-700 bg-slate-900 rounded-lg max-w-sm">
            <h2 className="font-display text-xl font-bold text-amber-400">3D Graphics Paused</h2>
            <p className="text-sm text-slate-300 mt-2">
              Restoring WebGL graphics context for Bangladesh Bus Simulator...
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
