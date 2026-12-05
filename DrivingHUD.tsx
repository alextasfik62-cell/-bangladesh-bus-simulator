import React, { useState } from 'react';
import {
  AlertTriangle,
  Anchor,
  Camera,
  ChevronDown,
  ChevronUp,
  DoorOpen,
  Flag,
  Fuel,
  Gauge,
  Lightbulb,
  MapPin,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Power,
  ShieldAlert,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BusSimulatorEngine } from '../engine/BusSimulatorEngine';
import { ROAD_TYPE_SPECS } from '../engine/roadNetwork';
import {
  SUPPORTED_VOICE_COMMANDS,
  VoiceCommandItem,
} from '../engine/voiceCodriver';
import {
  ActiveTripState,
  CodriverLanguage,
  TelemetrySnapshot,
  TransmissionType,
} from '../types/game';

interface DrivingHUDProps {
  telemetry: TelemetrySnapshot;
  trip: ActiveTripState;
  transmission: TransmissionType;
  muted: boolean;
  showTouchControls: boolean;
  codriverEnabled: boolean;
  codriverLanguage: CodriverLanguage;
  codriverMicEnabled: boolean;
  isListening: boolean;
  engineRef: React.MutableRefObject<BusSimulatorEngine | null>;
  onOpenTerminal: () => void;
  onOpenMap: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRefuelStop: () => void;
  onDispatchPolice: () => void;
  onTriggerMic: () => void;
  onRunVoiceCommand: (cmd: VoiceCommandItem) => void;
  onBoardFerry?: () => void;
  onSkipFerry?: () => void;
}

const SURFACE_BADGE_LABELS: Record<string, string | null> = {
  asphalt: null,
  regional_two_lane: '2-Lane Regional',
  brick_rural: 'Brick Road',
  concrete_rural: 'Concrete',
  damaged_asphalt: 'Rough / Potholes',
  coastal_marine: 'Marine Drive',
  haor_causeway: 'Haor Causeway',
};

export const DrivingHUD: React.FC<DrivingHUDProps> = ({
  telemetry,
  trip,
  transmission,
  muted,
  showTouchControls,
  codriverEnabled,
  codriverLanguage,
  codriverMicEnabled,
  isListening,
  engineRef,
  onOpenTerminal,
  onOpenMap,
  onToggleMute,
  onPause,
  onRefuelStop,
  onDispatchPolice,
  onTriggerMic,
  onRunVoiceCommand,
  onBoardFerry,
  onSkipFerry,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showVoiceMenu, setShowVoiceMenu] = useState(false);
  const [touchActive, setTouchActive] = useState({
    left: false,
    right: false,
    brake: false,
    throttle: false,
    clutch: false,
  });

  const gearLabel =
    telemetry.gear === -1 ? 'R' : telemetry.gear === 0 ? 'N' : `${telemetry.gear}`;
  const rpmRatio = Math.min(1, telemetry.rpm / telemetry.maxRpm);
  const overspeed = telemetry.speedKmh > telemetry.speedLimitKmh;

  const handleSteerButton = (side: 'left' | 'right', pressed: boolean) => {
    engineRef.current?.setTouchSteer(side, pressed);
    setTouchActive((prev) => (prev[side] === pressed ? prev : { ...prev, [side]: pressed }));
  };
  const setThrottle = (val: number) => {
    engineRef.current?.setTouchInput({ throttle: val });
    const pressed = val > 0;
    setTouchActive((prev) => (prev.throttle === pressed ? prev : { ...prev, throttle: pressed }));
  };
  const setBrake = (val: number) => {
    engineRef.current?.setTouchInput({ brake: val });
    const pressed = val > 0;
    setTouchActive((prev) => (prev.brake === pressed ? prev : { ...prev, brake: pressed }));
  };
  const setClutch = (pressed: boolean) => {
    engineRef.current?.setTouchInput({ clutch: pressed });
    setTouchActive((prev) => (prev.clutch === pressed ? prev : { ...prev, clutch: pressed }));
  };

  const capturePointer = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore synthetic events without active pointerId
    }
  };

  const leftActive = touchActive.left || telemetry.steerAngle > 0.08;
  const rightActive = touchActive.right || telemetry.steerAngle < -0.08;
  const brakeActive = touchActive.brake || telemetry.brake > 0.05;
  const throttleActive = touchActive.throttle || telemetry.throttle > 0.05;
  const clutchActive = touchActive.clutch || telemetry.clutchPressed;
  const accidentActive = Boolean(telemetry.accident?.active);

  return (
    <div className="fixed inset-0 pointer-events-none z-20 flex flex-col justify-between p-2.5 sm:p-4">
      {/* TOP BAR: Top-Left Map/GPS + Top-Center Route Info + Top-Right Utility Controls */}
      <div className="flex flex-wrap sm:flex-nowrap items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: Dynamic GPS / Map Panel */}
        <div className="order-1 pointer-events-auto bg-[#0b1015]/92 backdrop-blur-md border border-slate-700/80 rounded-xl p-1.5 sm:p-2 flex flex-col gap-1 w-[98px] sm:w-[122px] shrink-0 shadow-xl">
          <svg
            width="110"
            height="110"
            viewBox="0 0 114 114"
            className="block rounded w-full h-auto"
            aria-label="Live Route GPS Map"
          >
            <rect x="0" y="0" width="114" height="114" rx="4" fill="#111822" />
            {(() => {
              const pts = telemetry.gpsPathPoints;
              if (!pts || pts.length < 2) return null;
              const toSvgX = (dx: number) => 57 - dx * 1.02;
              const toSvgY = (dz: number) => 92 - dz * 0.39;

              const leftEdge: string[] = [];
              const rightEdge: string[] = [];
              const centerLine: string[] = [];

              for (const p of pts) {
                const cx = toSvgX(p.dx);
                const cy = toSvgY(p.dz);
                const pxHalf = Math.max(4.5, p.halfWidth * 1.02);
                leftEdge.push(`${(cx - pxHalf).toFixed(1)},${cy.toFixed(1)}`);
                rightEdge.unshift(`${(cx + pxHalf).toFixed(1)},${cy.toFixed(1)}`);
                centerLine.push(`${cx.toFixed(1)},${cy.toFixed(1)}`);
              }

              const polyPoints = [...leftEdge, ...rightEdge].join(' ');
              const roadFill =
                telemetry.currentRoadType === 'bridge'
                  ? '#334155'
                  : telemetry.currentRoadType === 'narrow_road' || telemetry.currentRoadType === 'village_road'
                    ? '#3b3732'
                    : '#2a323d';

              return (
                <>
                  {pts.map((p, idx) =>
                    p.isJunction ? (
                      <g key={`j-${idx}`}>
                        <line
                          x1={toSvgX(p.dx) - 28}
                          y1={toSvgY(p.dz)}
                          x2={toSvgX(p.dx) + 28}
                          y2={toSvgY(p.dz)}
                          stroke="#3b4656"
                          strokeWidth="6"
                        />
                        {p.roadType === 'roundabout' && (
                          <circle
                            cx={toSvgX(p.dx)}
                            cy={toSvgY(p.dz)}
                            r="6.2"
                            fill="#14532d"
                            stroke="#94a3b8"
                            strokeWidth="1.2"
                          />
                        )}
                      </g>
                    ) : null
                  )}
                  <polygon points={polyPoints} fill={roadFill} stroke="#475569" strokeWidth="1" />
                  <polyline
                    points={centerLine.join(' ')}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2"
                    strokeDasharray="4 3"
                  />
                </>
              );
            })()}
            {telemetry.trafficPositions.map((t, i) => {
              const mx = 57 - t.x * 1.02;
              const mz = 92 - t.z * 0.39;
              if (mz < 4 || mz > 110 || mx < 4 || mx > 110) return null;
              if (t.type === 'robber') {
                return (
                  <polygon
                    key={i}
                    points={`${mx},${mz - 4} ${mx - 3.5},${mz + 3} ${mx + 3.5},${mz + 3}`}
                    fill="#ef4444"
                    stroke="#fecaca"
                    strokeWidth="0.8"
                  />
                );
              }
              if (t.type === 'police_checkpoint') {
                return (
                  <rect
                    key={i}
                    x={mx - 3}
                    y={mz - 3}
                    width="6"
                    height="6"
                    rx="1.5"
                    fill="#38bdf8"
                    stroke="#ffffff"
                    strokeWidth="0.8"
                  />
                );
              }
              return (
                <rect
                  key={i}
                  x={mx - 2}
                  y={mz - 3}
                  width="4"
                  height="6"
                  rx="1"
                  fill={t.type === 'police' ? '#38bdf8' : t.type === 'cng' ? '#10b981' : '#f59e0b'}
                />
              );
            })}
            {/* Player Bus Marker */}
            <g transform={`translate(57, 92) rotate(${(-telemetry.busHeading * 180) / Math.PI})`}>
              <rect x="-4" y="-7" width="8" height="14" rx="1.5" fill="#34d399" stroke="#ffffff" strokeWidth="1" />
            </g>
          </svg>
          <div className="text-[10px] text-emerald-300 font-medium leading-tight truncate" title={telemetry.nextTurnHint}>
            {telemetry.nextTurnHint}
          </div>
        </div>

        {/* Top-Center: Collapsible Route Information Dashboard & Destination Distance */}
        <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 flex flex-col items-start sm:items-center min-w-0 pr-[82px] sm:pr-0">
          <div className="pointer-events-auto flex flex-col items-start sm:items-center w-full max-w-[350px]">
            {!dockCollapsed ? (
              <div className="w-full bg-[#0b1015]/92 backdrop-blur-md border border-slate-700/80 rounded-xl px-2.5 sm:px-3.5 py-2 shadow-xl">
                <div className="flex items-center justify-between gap-2 text-[10px] sm:text-xs text-slate-300">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="font-semibold text-emerald-400 truncate">{trip.fromDistrict.name}</span>
                    <span className="text-slate-500 shrink-0">→</span>
                    <span className="font-semibold text-amber-400 truncate">{trip.toDistrict.name}</span>
                  </div>
                  <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-950/90 border border-emerald-500/45 text-emerald-300 font-semibold font-mono-num whitespace-nowrap shrink-0">
                    <Flag className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                    <span>{telemetry.distanceRemainingKm.toFixed(1)} km</span>
                  </div>
                </div>

                <div className="mt-1 flex items-center justify-between gap-1.5 text-[10px] text-slate-400">
                  <span className="truncate" title={trip.toDistrict.terminalName}>
                    Dest: <strong className="text-slate-200">{trip.toDistrict.terminalName}</strong>
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800/90 text-amber-300 font-medium whitespace-nowrap shrink-0">
                    {telemetry.currentEnvironmentLabel}
                  </span>
                </div>

                <div className="mt-1 flex items-center gap-1.5 text-[10px] sm:text-[11px] text-slate-300">
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 text-sky-300 font-medium whitespace-nowrap shrink-0">
                    {ROAD_TYPE_SPECS[telemetry.currentRoadType]?.label ?? 'Highway'}
                  </span>
                  {SURFACE_BADGE_LABELS[telemetry.currentRoadSurface] && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-500/40 text-amber-300 font-medium whitespace-nowrap shrink-0">
                      {SURFACE_BADGE_LABELS[telemetry.currentRoadSurface]}
                    </span>
                  )}
                  <span className="truncate text-slate-300" title={telemetry.currentRoadName}>
                    {telemetry.currentDistrictName} · {telemetry.currentLocationName}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 mt-1 text-[10px] sm:text-xs text-slate-400 tabular-nums">
                  <span>
                    Pax <strong className="text-slate-100">{telemetry.passengersOnboard}/{telemetry.maxPassengers}</strong>
                  </span>
                  <span>
                    Fares <strong className="text-emerald-400">৳{telemetry.fareEarned.toLocaleString()}</strong>
                  </span>
                  <span>
                    Limit <strong className={overspeed ? 'text-rose-400' : 'text-slate-200'}>{telemetry.speedLimitKmh}</strong>
                  </span>
                </div>

                <div className="mt-1.5 h-1 w-full bg-slate-800 rounded overflow-hidden">
                  <div
                    className="h-full bg-emerald-500 transition-transform duration-150 origin-left"
                    style={{ transform: `scaleX(${Math.max(0.02, telemetry.progress01)})` }}
                  />
                </div>

                {/* Vehicle Meters (RPM, Fuel, Air Brake) */}
                <div
                  className={`mt-1.5 pt-1.5 border-t border-slate-800 grid grid-cols-3 gap-1.5 sm:gap-2 text-[9px] sm:text-[11px] tabular-nums transition-opacity ${
                    telemetry.engineRunning ? 'opacity-100' : 'opacity-60'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-slate-400">
                      <span className="flex items-center gap-0.5">
                        <Gauge className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-sky-400" /> RPM
                      </span>
                      <span className="text-slate-100 font-semibold">{telemetry.rpm}</span>
                    </div>
                    <div className="h-1 sm:h-1.5 bg-slate-800 rounded overflow-hidden mt-0.5">
                      <div
                        className={`h-full transition-transform duration-75 origin-left ${rpmRatio > 0.85 ? 'bg-rose-500' : 'bg-sky-400'}`}
                        style={{ transform: `scaleX(${rpmRatio})` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-slate-400">
                      <span className="flex items-center gap-0.5">
                        <Fuel className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-400" /> Fuel
                      </span>
                      <span className={`font-semibold ${telemetry.fuelPercent < 20 ? 'text-amber-400' : 'text-slate-100'}`}>
                        {telemetry.fuelPercent.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-1 sm:h-1.5 bg-slate-800 rounded overflow-hidden mt-0.5">
                      <div
                        className={`h-full transition-transform duration-150 origin-left ${telemetry.fuelPercent < 20 ? 'bg-amber-500' : 'bg-emerald-500'}`}
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, telemetry.fuelPercent / 100))})` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-slate-400">
                      <span>Air</span>
                      <span className={`font-semibold ${telemetry.airPressureBar < 5 ? 'text-rose-400' : 'text-emerald-300'}`}>
                        {telemetry.airPressureBar.toFixed(1)}b
                      </span>
                    </div>
                    <div className="h-1 sm:h-1.5 bg-slate-800 rounded overflow-hidden mt-0.5">
                      <div
                        className={`h-full transition-transform duration-150 origin-left ${telemetry.airPressureBar < 5 ? 'bg-rose-500' : 'bg-teal-400'}`}
                        style={{ transform: `scaleX(${Math.max(0, Math.min(1, telemetry.airPressureBar / 10))})` }}
                      />
                    </div>
                  </div>
                </div>

                {(telemetry.nearbyTerminal ||
                  telemetry.nearbyPetrolPump ||
                  telemetry.fuelPercent < 18 ||
                  telemetry.robberEncounterActive) && (
                  <div className="mt-1.5 pt-1.5 border-t border-slate-800 flex flex-wrap items-center gap-1.5">
                    {telemetry.nearbyTerminal && (
                      <button
                        type="button"
                        onClick={onOpenTerminal}
                        className="px-2 py-1 text-[11px] font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Terminal ({telemetry.nearbyStopName ?? 'Bay'})
                      </button>
                    )}
                    {(telemetry.nearbyPetrolPump || telemetry.fuelPercent < 18) && (
                      <button
                        type="button"
                        onClick={onRefuelStop}
                        className="px-2 py-1 text-[11px] font-medium bg-amber-600 hover:bg-amber-500 text-white rounded transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Refuel (৳1,500)
                      </button>
                    )}
                    {telemetry.robberEncounterActive && !telemetry.policeResponseActive && (
                      <button
                        type="button"
                        onClick={onDispatchPolice}
                        className="px-2 py-1 text-[11px] font-medium bg-sky-600 hover:bg-sky-500 text-white rounded flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <ShieldAlert className="w-3 h-3" /> Call 999 Police
                      </button>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="w-full bg-[#0b1015]/92 backdrop-blur-md border border-slate-700/80 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2 text-[11px] shadow-lg">
                <span className="flex items-center gap-1.5 text-slate-200 truncate">
                  <Flag className="w-3 h-3 text-emerald-400 shrink-0" />
                  <strong className="text-amber-300 truncate">{trip.toDistrict.name}</strong>
                  <span className="text-slate-400 truncate hidden sm:inline">({trip.toDistrict.terminalName})</span>
                </span>
                <span className="font-mono-num font-bold text-emerald-300 whitespace-nowrap shrink-0">
                  {telemetry.distanceRemainingKm.toFixed(1)} km left
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setDockCollapsed((c) => !c)}
              className="mt-1 px-3 py-0.5 text-[11px] font-medium text-slate-300 bg-[#0b1015]/90 border border-slate-700/80 rounded-b-md hover:text-white flex items-center gap-1 cursor-pointer whitespace-nowrap shadow-md"
            >
              {dockCollapsed ? (
                <>
                  <ChevronDown className="w-3 h-3" /> Show Route Info
                </>
              ) : (
                <>
                  <ChevronUp className="w-3 h-3" /> Hide Route Info
                </>
              )}
            </button>

            {(telemetry.destinationApproaching || telemetry.arrivedAtDestination) && (
              <div className="mt-1.5 w-full bg-emerald-950/92 border border-emerald-400/70 rounded-xl px-3 py-2 shadow-2xl flex items-center gap-2 text-xs text-emerald-100">
                <Flag className="w-4 h-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="font-bold text-emerald-300 truncate">
                    {telemetry.arrivedAtDestination
                      ? `Arrived at ${trip.toDistrict.name}`
                      : `Approaching ${trip.toDistrict.name} Terminal`}
                  </div>
                  <div className="text-[11px] text-emerald-100/90 truncate">
                    {trip.toDistrict.terminalName} · {telemetry.distanceRemainingKm.toFixed(1)} km remaining
                  </div>
                </div>
              </div>
            )}

            {telemetry.activeBridgeName && (
              <div className="mt-1.5 w-full bg-slate-900/95 border border-sky-400/75 rounded-xl px-3 py-1.5 shadow-xl flex items-center justify-between gap-2 text-xs text-sky-100">
                <span className="font-semibold text-sky-300 truncate">
                  Mega Bridge · {telemetry.activeBridgeName}
                </span>
                <span className="text-[10px] text-slate-300 whitespace-nowrap shrink-0">
                  {telemetry.currentDistrictName}
                </span>
              </div>
            )}

            {telemetry.ferry && (
              <div className="mt-1.5 w-full bg-slate-900/95 border border-amber-400/80 rounded-xl px-3 py-2 shadow-2xl text-xs text-slate-100 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 font-bold text-amber-300 truncate">
                    <Anchor className="w-3.5 h-3.5 shrink-0" />
                    {telemetry.ferry.ferryName}
                  </span>
                  <span className="text-[11px] text-sky-300 font-medium whitespace-nowrap shrink-0">
                    {telemetry.ferry.riverName}
                  </span>
                </div>

                {(telemetry.ferry.stage === 'approaching' ||
                  telemetry.ferry.stage === 'ready_to_board') && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-300 truncate">
                      {telemetry.ferry.stage === 'ready_to_board'
                        ? 'Ferry ramp ready · Board Ro-Ro vessel'
                        : `Ferry Ghat ahead · ${telemetry.ferry.distToGhatM}m`}
                    </span>
                    <button
                      type="button"
                      onClick={onBoardFerry}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                        telemetry.ferry.stage === 'ready_to_board'
                          ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                          : 'bg-amber-600 hover:bg-amber-500 text-white'
                      }`}
                    >
                      Board Ferry (৳{telemetry.ferry.ticketCostBdt})
                    </button>
                  </div>
                )}

                {(telemetry.ferry.stage === 'boarding' ||
                  telemetry.ferry.stage === 'sailing' ||
                  telemetry.ferry.stage === 'unloading') && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-300">
                      <span>
                        {telemetry.ferry.stage === 'boarding'
                          ? 'Loading bus onto BIWTC Ro-Ro Ferry...'
                          : telemetry.ferry.stage === 'unloading'
                            ? 'Unloading onto opposite bank...'
                            : `Sailing across ${telemetry.ferry.riverName} (${Math.round(telemetry.ferry.progress01 * 100)}%)`}
                      </span>
                      <button
                        type="button"
                        onClick={onSkipFerry}
                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-[10px] font-medium text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Skip
                      </button>
                    </div>
                    <div className="h-1.5 w-full bg-slate-800 rounded overflow-hidden">
                      <div
                        className="h-full bg-sky-400 transition-transform duration-150 origin-left"
                        style={{
                          transform: `scaleX(${Math.max(0.05, telemetry.ferry.progress01)})`,
                        }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {telemetry.policeCheckpointAheadM !== null && telemetry.policeCheckpointStage !== 'none' && (
              <div
                className={`mt-1.5 w-full rounded-xl px-3 py-2 shadow-2xl border flex items-center gap-2 text-xs ${
                  telemetry.policeCheckpointStage === 'cleared'
                    ? 'bg-emerald-950/92 border-emerald-400/70 text-emerald-100'
                    : telemetry.policeCheckpointStage === 'stop_requested' ||
                        telemetry.policeCheckpointStage === 'officer_walking'
                      ? 'bg-sky-950/94 border-sky-400/80 text-sky-100'
                      : 'bg-slate-900/92 border-sky-500/55 text-slate-100'
                }`}
              >
                <ShieldAlert
                  className={`w-4 h-4 shrink-0 ${
                    telemetry.policeCheckpointStage === 'cleared'
                      ? 'text-emerald-400'
                      : 'text-sky-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="font-bold text-sky-200 truncate">
                    {telemetry.policeCheckpointLocation ?? 'Police Checkpost'}
                    {telemetry.policeCheckpointStage !== 'cleared' &&
                      telemetry.policeCheckpointAheadM > 0 &&
                      ` · ${telemetry.policeCheckpointAheadM}m`}
                  </div>
                  <div className="text-[11px] text-slate-200/90 truncate">
                    {telemetry.policeCheckpointStage === 'officer_walking'
                      ? 'Traffic officer walking to driver window — please hold'
                      : telemetry.policeCheckpointStage === 'stop_requested'
                        ? 'Officer signaling stop · Pull into yellow bay for document check'
                        : telemetry.policeCheckpointStage === 'cleared'
                          ? 'Documents cleared · Boom barrier open — proceed'
                          : 'Reduce speed for upcoming Bangladesh Traffic Police check'}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Top-Right: Compact Utility & Voice Co-driver Controls */}
        <div className="order-2 sm:order-3 pointer-events-auto relative flex items-center gap-0.5 sm:gap-1 bg-[#0b1015]/92 backdrop-blur-md border border-slate-700/75 rounded-xl p-1 sm:p-1.5 shadow-xl shrink-0">
          {codriverEnabled && (
            <>
              {codriverMicEnabled && (
                <button
                  type="button"
                  onClick={onTriggerMic}
                  title="Speak Bangla/English Voice Command (V)"
                  className={`flex items-center gap-1 px-2 sm:px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    isListening
                      ? 'bg-rose-600 text-white'
                      : 'text-emerald-300 hover:bg-slate-800'
                  }`}
                >
                  {isListening ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
                  <span className="hidden lg:inline">{isListening ? 'Listening...' : 'Voice'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowVoiceMenu((s) => !s)}
                title="Co-driver Quick Commands"
                className={`flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  showVoiceMenu ? 'bg-emerald-700 text-white' : 'text-slate-200 hover:bg-slate-800'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5 text-emerald-400" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => engineRef.current?.triggerAction('camera')}
            title="Switch Camera (C)"
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden lg:inline capitalize">{telemetry.cameraMode}</span>
          </button>
          <button
            type="button"
            onClick={onOpenTerminal}
            title="Passengers & Tickets"
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden lg:inline">Passengers</span>
          </button>
          <button
            type="button"
            onClick={onOpenMap}
            title="64-District Map"
            className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <MapPin className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden lg:inline">Map</span>
          </button>
          <button
            type="button"
            onClick={onToggleMute}
            title="Mute / Unmute Audio"
            className="p-1.5 text-slate-200 hover:bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-slate-200" />}
          </button>
          <button
            type="button"
            onClick={onPause}
            title="Pause Menu (Esc)"
            className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Pause className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Pause</span>
          </button>

          {/* Offline Bangla Voice Command Quick-Palette */}
          {showVoiceMenu && codriverEnabled && (
            <div className="absolute right-0 top-12 w-56 bg-[#0e151d] border border-slate-700 rounded-lg p-2.5 shadow-2xl space-y-1 z-30">
              <div className="text-[11px] font-semibold text-emerald-400 px-1 pb-1 border-b border-slate-800">
                বাংলা ভয়েস কমান্ড (Voice Only)
              </div>
              {SUPPORTED_VOICE_COMMANDS.map((cmd) => (
                <button
                  type="button"
                  key={cmd.id}
                  onClick={() => {
                    onRunVoiceCommand(cmd);
                    setShowVoiceMenu(false);
                  }}
                  className="w-full text-left px-2 py-1.5 rounded hover:bg-slate-800 text-xs text-slate-100 font-medium cursor-pointer"
                >
                  {cmd.bnPhrase}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* BOTTOM SECTION */}
      {!accidentActive && (
      <div className="flex items-end justify-between gap-2 sm:gap-3">
        {/* Bottom-Left: LEFT STEERING BUTTON */}
        <div className="pointer-events-none flex flex-col items-start shrink-0 md:w-[126px]">
          {showTouchControls && (
            <button
              type="button"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                capturePointer(e);
                handleSteerButton('left', true);
              }}
              onPointerUp={() => handleSteerButton('left', false)}
              onPointerCancel={() => handleSteerButton('left', false)}
              onLostPointerCapture={() => handleSteerButton('left', false)}
              title="Steer Left (A / Left Arrow)"
              aria-label="Steer Left"
              className={`pointer-events-auto touch-none select-none w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-xl transition-transform duration-75 cursor-pointer ${
                leftActive
                  ? 'bg-emerald-600/90 border-emerald-300 text-white scale-95 shadow-emerald-950/60'
                  : 'bg-[#0b1015]/92 border-slate-500/80 hover:border-slate-300 text-slate-100'
              }`}
            >
              <svg width="26" height="22" viewBox="0 0 26 22" fill="none" aria-hidden="true">
                <path
                  d="M11 3L3 11L11 19M4 11H23"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="text-[10px] font-bold tracking-wider">LEFT</span>
            </button>
          )}
        </div>

        {/* Bottom-Center: Speedometer Directly Above Midelpoint (BRAKE & ACCEL Pedals) */}
        <div className="pointer-events-none flex flex-col items-center gap-1.5 sm:gap-2 mx-auto min-w-0 max-w-full">
          <div
            className={`pointer-events-auto border rounded-2xl px-2.5 sm:px-3.5 py-1 sm:py-1.5 flex items-center gap-2.5 sm:gap-3 shadow-2xl backdrop-blur-md transition-colors ${
              telemetry.engineRunning
                ? 'bg-[#0b1015]/92 border-slate-700/80'
                : 'bg-[#070a0d]/92 border-slate-800/80'
            }`}
          >
            {/* Analog + Digital Speedometer Dial */}
            <div
              className={`relative flex items-center justify-center transition-opacity ${
                telemetry.engineRunning ? 'opacity-100' : 'opacity-45'
              }`}
            >
              {(() => {
                const maxKmh = 140;
                const clampedSpeed = Math.max(0, Math.min(maxKmh, telemetry.speedKmh));
                const startDeg = -205;
                const sweepDeg = 230;
                const frac = clampedSpeed / maxKmh;
                const limitFrac = Math.max(0, Math.min(1, telemetry.speedLimitKmh / maxKmh));
                const needleDeg = startDeg + frac * sweepDeg;
                const cx = 78;
                const cy = 48;
                const r = 40;

                const polar = (deg: number, radius: number) => {
                  const rad = (deg * Math.PI) / 180;
                  return {
                    x: cx + radius * Math.cos(rad),
                    y: cy + radius * Math.sin(rad),
                  };
                };

                const arcPath = (a0: number, a1: number, radius: number) => {
                  const p0 = polar(a0, radius);
                  const p1 = polar(a1, radius);
                  const largeArc = a1 - a0 > 180 ? 1 : 0;
                  return `M ${p0.x.toFixed(1)} ${p0.y.toFixed(1)} A ${radius} ${radius} 0 ${largeArc} 1 ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
                };

                const activeEndDeg = startDeg + Math.max(0.01, frac) * sweepDeg;
                const needleTip = polar(needleDeg, r - 6);
                const limitOuter = polar(startDeg + limitFrac * sweepDeg, r + 3.5);
                const limitInner = polar(startDeg + limitFrac * sweepDeg, r - 5);

                return (
                  <svg
                    width="156"
                    height="86"
                    viewBox="0 0 156 86"
                    className="block w-[124px] h-[68px] sm:w-[144px] sm:h-[78px]"
                    aria-label={`Speedometer ${telemetry.speedKmh} km/h`}
                  >
                    <path
                      d={arcPath(startDeg, startDeg + sweepDeg, r)}
                      fill="none"
                      stroke="#1e293b"
                      strokeWidth="6"
                      strokeLinecap="round"
                    />
                    {telemetry.speedKmh > 0 && (
                      <path
                        d={arcPath(startDeg, activeEndDeg, r)}
                        fill="none"
                        stroke={overspeed ? '#fb7185' : '#10b981'}
                        strokeWidth="6"
                        strokeLinecap="round"
                      />
                    )}
                    <line
                      x1={limitInner.x}
                      y1={limitInner.y}
                      x2={limitOuter.x}
                      y2={limitOuter.y}
                      stroke="#f59e0b"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    {[0, 20, 40, 60, 80, 100, 120, 140].map((val) => {
                      const tDeg = startDeg + (val / maxKmh) * sweepDeg;
                      const pIn = polar(tDeg, r - 9);
                      const pOut = polar(tDeg, r - 4);
                      return (
                        <line
                          key={val}
                          x1={pIn.x}
                          y1={pIn.y}
                          x2={pOut.x}
                          y2={pOut.y}
                          stroke={val > telemetry.speedLimitKmh ? '#fb7185' : '#64748b'}
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                      );
                    })}
                    <line
                      x1={cx}
                      y1={cy}
                      x2={needleTip.x}
                      y2={needleTip.y}
                      stroke={overspeed ? '#fb7185' : '#f8fafc'}
                      strokeWidth="2.2"
                      strokeLinecap="round"
                    />
                    <circle cx={cx} cy={cy} r="3.5" fill="#334155" stroke="#94a3b8" strokeWidth="1.2" />
                    <text
                      x={cx}
                      y={cy + 21}
                      textAnchor="middle"
                      className={`font-display font-bold tabular-nums ${
                        overspeed ? 'fill-rose-400' : 'fill-slate-50'
                      }`}
                      style={{ fontSize: '18px' }}
                    >
                      {telemetry.speedKmh}
                    </text>
                    <text
                      x={cx}
                      y={cy + 32}
                      textAnchor="middle"
                      className="fill-slate-400"
                      style={{ fontSize: '8px', letterSpacing: '0.08em' }}
                    >
                      KM/H
                    </text>
                  </svg>
                );
              })()}
            </div>

            {/* Gear & Remaining Distance Beside Speedometer */}
            <div className="flex flex-col items-center pl-2 sm:pl-2.5 border-l border-slate-800">
              <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-slate-900 border border-slate-700 flex items-center justify-center font-display text-base sm:text-lg font-bold text-amber-400 tabular-nums">
                {gearLabel}
              </div>
              {transmission === 'Manual' ? (
                <div className="flex items-center gap-1 mt-1">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerAction('gearDown')}
                    className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 cursor-pointer"
                  >
                    -
                  </button>
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerAction('gearUp')}
                    className="px-1.5 py-0.5 text-[10px] bg-slate-800 hover:bg-slate-700 rounded text-slate-200 cursor-pointer"
                  >
                    +
                  </button>
                </div>
              ) : (
                <span className="text-[10px] text-slate-500 mt-1">AUTO</span>
              )}
              <span className="text-[10px] font-mono-num font-semibold text-emerald-400 mt-0.5 whitespace-nowrap">
                {telemetry.distanceRemainingKm.toFixed(1)} KM
              </span>
            </div>
          </div>

          {showTouchControls && (
            <div className="pointer-events-auto flex items-end justify-center gap-2.5 sm:gap-3">
              {transmission === 'Manual' && (
                <button
                  type="button"
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    capturePointer(e);
                    setClutch(true);
                  }}
                  onPointerUp={() => setClutch(false)}
                  onPointerCancel={() => setClutch(false)}
                  onLostPointerCapture={() => setClutch(false)}
                  title="Clutch Pedal (Left Shift)"
                  aria-label="Clutch Pedal"
                  className={`touch-none select-none w-12 h-[60px] sm:w-14 sm:h-[68px] rounded-xl border-2 flex flex-col items-center justify-end pb-2 shadow-xl transition-transform duration-75 cursor-pointer ${
                    clutchActive
                      ? 'bg-sky-700/90 border-sky-300 text-white scale-95'
                      : 'bg-[#121923]/92 border-slate-500/80 text-slate-200'
                  }`}
                >
                  <span className="text-[10px] font-bold tracking-wider">CLU</span>
                </button>
              )}

              {/* Realistic Rubberized Brake Pedal (Middle Left) */}
              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  capturePointer(e);
                  setBrake(1);
                }}
                onPointerUp={() => setBrake(0)}
                onPointerCancel={() => setBrake(0)}
                onLostPointerCapture={() => setBrake(0)}
                title="Brake Pedal (S / Down Arrow)"
                aria-label="Brake Pedal"
                className={`touch-none select-none relative overflow-hidden w-[66px] h-[64px] sm:w-[76px] sm:h-[74px] rounded-xl border-2 flex flex-col items-center justify-between p-2 shadow-2xl transition-transform duration-75 cursor-pointer ${
                  brakeActive
                    ? 'bg-gradient-to-b from-rose-700 via-rose-800 to-rose-950 border-rose-300 text-white scale-95'
                    : 'bg-gradient-to-b from-slate-700 via-slate-800 to-slate-950 border-rose-500/75 hover:border-rose-400 text-rose-100'
                }`}
              >
                <span
                  className={`w-full h-1.5 rounded-full transition-colors ${
                    brakeActive ? 'bg-rose-300' : 'bg-rose-500/70'
                  }`}
                />
                <svg width="46" height="24" viewBox="0 0 46 26" fill="none" aria-hidden="true">
                  <rect x="2" y="2" width="42" height="4" rx="2" fill="currentColor" fillOpacity="0.4" />
                  <rect x="2" y="10" width="42" height="4" rx="2" fill="currentColor" fillOpacity="0.4" />
                  <rect x="2" y="18" width="42" height="4" rx="2" fill="currentColor" fillOpacity="0.4" />
                </svg>
                <span className="text-[10px] font-bold tracking-wider leading-none">BRAKE</span>
              </button>

              {/* Realistic Tall Organ-Style Accelerator Pedal (Middle Right) */}
              <button
                type="button"
                onContextMenu={(e) => e.preventDefault()}
                onPointerDown={(e) => {
                  capturePointer(e);
                  setThrottle(1);
                }}
                onPointerUp={() => setThrottle(0)}
                onPointerCancel={() => setThrottle(0)}
                onLostPointerCapture={() => setThrottle(0)}
                title="Accelerator / Gas Pedal (W / Up Arrow)"
                aria-label="Accelerator Pedal"
                className={`touch-none select-none relative overflow-hidden w-[62px] h-[78px] sm:w-[70px] sm:h-[90px] rounded-xl border-2 flex flex-col items-center justify-between p-2 shadow-2xl transition-transform duration-75 cursor-pointer ${
                  throttleActive
                    ? 'bg-gradient-to-b from-emerald-600 via-emerald-700 to-emerald-950 border-emerald-300 text-white scale-95'
                    : 'bg-gradient-to-b from-slate-700 via-slate-800 to-slate-950 border-emerald-500/75 hover:border-emerald-400 text-emerald-100'
                }`}
              >
                <span
                  className={`w-full h-1.5 rounded-full transition-colors ${
                    throttleActive ? 'bg-emerald-300' : 'bg-emerald-500/70'
                  }`}
                />
                <svg width="36" height="36" viewBox="0 0 36 42" fill="none" aria-hidden="true">
                  <rect x="4" y="2" width="5" height="38" rx="2" fill="currentColor" fillOpacity="0.38" />
                  <rect x="15.5" y="2" width="5" height="38" rx="2" fill="currentColor" fillOpacity="0.38" />
                  <rect x="27" y="2" width="5" height="38" rx="2" fill="currentColor" fillOpacity="0.38" />
                </svg>
                <span className="text-[10px] font-bold tracking-wider leading-none">ACCEL</span>
              </button>
            </div>
          )}
        </div>

        {/* Bottom-Right: RIGHT STEERING BUTTON */}
        <div className="pointer-events-none flex flex-col items-end shrink-0 md:w-[126px]">
          {showTouchControls && (
            <button
              type="button"
              onContextMenu={(e) => e.preventDefault()}
              onPointerDown={(e) => {
                capturePointer(e);
                handleSteerButton('right', true);
              }}
              onPointerUp={() => handleSteerButton('right', false)}
              onPointerCancel={() => handleSteerButton('right', false)}
              onLostPointerCapture={() => handleSteerButton('right', false)}
              title="Steer Right (D / Right Arrow)"
              aria-label="Steer Right"
              className={`pointer-events-auto touch-none select-none w-[68px] h-[68px] sm:w-[76px] sm:h-[76px] rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-xl transition-transform duration-75 cursor-pointer ${
                rightActive
                  ? 'bg-emerald-600/90 border-emerald-300 text-white scale-95 shadow-emerald-950/60'
                  : 'bg-[#0b1015]/92 border-slate-500/80 hover:border-slate-300 text-slate-100'
              }`}
            >
              <svg width="26" height="22" viewBox="0 0 26 22" fill="none" aria-hidden="true">
                <path
                  d="M15 3L23 11L15 19M22 11H3"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="text-[10px] font-bold tracking-wider">RIGHT</span>
            </button>
          )}
        </div>
      </div>
      )}

      {/* RIGHT SIDE VERTICAL DASHBOARD CONTROL RAIL */}
      {!accidentActive && (
      <div className="pointer-events-none fixed right-2.5 sm:right-4 top-[56px] sm:top-[64px] bottom-[88px] sm:bottom-[104px] z-20 flex flex-col justify-center items-end">
        <div
          aria-label="Dashboard Controls"
          className="pointer-events-auto flex flex-col items-stretch gap-1.5 sm:gap-2 w-[74px] sm:w-[92px] max-h-full overflow-y-auto overscroll-contain py-0.5"
        >
          {/* 1. Ignition */}
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => engineRef.current?.triggerAction('ignition')}
            title="Engine Ignition Start / Stop (I)"
            aria-label="Engine Ignition"
            className={`touch-none select-none shrink-0 h-[40px] sm:h-[44px] px-2.5 rounded-xl border backdrop-blur-md shadow-lg flex items-center gap-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              telemetry.engineRunning
                ? 'bg-emerald-950/90 border-emerald-400/90 text-emerald-200'
                : 'bg-[#0b1015]/90 border-rose-500/60 text-rose-300 hover:border-rose-400'
            }`}
          >
            <Power className="w-3.5 h-3.5 shrink-0" />
            <span>Engine</span>
          </button>

          {/* 2. Left Indicator */}
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => engineRef.current?.triggerAction('leftIndicator')}
            title="Left Indicator (Q)"
            aria-label="Left Indicator"
            className={`touch-none select-none shrink-0 h-[40px] sm:h-[44px] px-2.5 rounded-xl border backdrop-blur-md shadow-lg flex items-center gap-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              telemetry.leftIndicator || telemetry.hazardLights
                ? 'bg-amber-950/90 border-amber-400/90 text-amber-200'
                : 'bg-[#0b1015]/90 border-slate-700/85 text-slate-200 hover:border-slate-500'
            }`}
          >
            <span className="w-3.5 text-center text-xs leading-none shrink-0" aria-hidden="true">◀</span>
            <span>Left</span>
          </button>

          {/* 3. Hazard Warning Lights */}
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => engineRef.current?.triggerAction('hazard')}
            title="Hazard Warning Lights (F)"
            aria-label="Hazard Lights"
            className={`touch-none select-none shrink-0 h-[40px] sm:h-[44px] px-2.5 rounded-xl border backdrop-blur-md shadow-lg flex items-center gap-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              telemetry.hazardLights
                ? 'bg-amber-950/90 border-amber-400/90 text-amber-200'
                : 'bg-[#0b1015]/90 border-slate-700/85 text-slate-200 hover:border-slate-500'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>Hazard</span>
          </button>

          {/* 4. Right Indicator */}
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => engineRef.current?.triggerAction('rightIndicator')}
            title="Right Indicator (E)"
            aria-label="Right Indicator"
            className={`touch-none select-none shrink-0 h-[40px] sm:h-[44px] px-2.5 rounded-xl border backdrop-blur-md shadow-lg flex items-center gap-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              telemetry.rightIndicator || telemetry.hazardLights
                ? 'bg-amber-950/90 border-amber-400/90 text-amber-200'
                : 'bg-[#0b1015]/90 border-slate-700/85 text-slate-200 hover:border-slate-500'
            }`}
          >
            <span className="w-3.5 text-center text-xs leading-none shrink-0" aria-hidden="true">▶</span>
            <span>Right</span>
          </button>

          {/* 5. Headlights */}
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => engineRef.current?.triggerAction('headlights')}
            title="Headlights (L)"
            aria-label="Headlights"
            className={`touch-none select-none shrink-0 h-[40px] sm:h-[44px] px-2.5 rounded-xl border backdrop-blur-md shadow-lg flex items-center gap-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
              telemetry.headlights && telemetry.engineRunning
                ? 'bg-sky-950/90 border-sky-400/90 text-sky-200'
                : 'bg-[#0b1015]/90 border-slate-700/85 text-slate-200 hover:border-slate-500'
            }`}
          >
            <Lightbulb className="w-3.5 h-3.5 shrink-0" />
            <span>Lights</span>
          </button>

          {/* 6. Air Horn */}
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => engineRef.current?.triggerAction('horn')}
            title="Air Horn (H)"
            aria-label="Air Horn"
            className="touch-none select-none shrink-0 h-[40px] sm:h-[44px] px-2.5 rounded-xl border border-slate-700/85 bg-[#0b1015]/90 hover:border-slate-500 active:bg-amber-700/90 active:border-amber-300 backdrop-blur-md shadow-lg flex items-center gap-2 text-[11px] font-semibold tracking-tight text-slate-100 transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" className="shrink-0" aria-hidden="true">
              <path
                d="M2.5 9.5V6.5H5.2L10.5 3.5V12.5L5.2 9.5H2.5ZM12.5 5.6C13.3 6.3 13.7 7.1 13.7 8C13.7 8.9 13.3 9.7 12.5 10.4"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>Horn</span>
          </button>

          {/* 7. Passenger Door */}
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => engineRef.current?.triggerAction('door')}
            title="Passenger Door (O)"
            aria-label="Passenger Door"
            className={`touch-none select-none shrink-0 h-[40px] sm:h-[44px] px-2.5 rounded-xl border backdrop-blur-md shadow-lg flex items-center gap-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
              telemetry.doorOpen
                ? 'bg-emerald-950/90 border-emerald-400/90 text-emerald-200'
                : 'bg-[#0b1015]/90 border-slate-700/85 text-slate-200 hover:border-slate-500'
            }`}
          >
            <DoorOpen className="w-3.5 h-3.5 shrink-0" />
            <span>{telemetry.doorOpen ? 'Close' : 'Door'}</span>
          </button>

          {/* 8. Handbrake */}
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => engineRef.current?.triggerAction('handbrake')}
            title="Handbrake (Space)"
            aria-label="Handbrake"
            className={`touch-none select-none shrink-0 h-[40px] sm:h-[44px] px-2.5 rounded-xl border backdrop-blur-md shadow-lg flex items-center gap-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
              telemetry.handbrake
                ? 'bg-rose-950/90 border-rose-400/90 text-rose-200'
                : 'bg-[#0b1015]/90 border-slate-700/85 text-slate-200 hover:border-slate-500'
            }`}
          >
            <span className="w-3.5 text-center font-bold text-xs leading-none shrink-0" aria-hidden="true">P</span>
            <span>Park</span>
          </button>

          {/* 9. Reverse Gear */}
          <button
            type="button"
            onContextMenu={(e) => e.preventDefault()}
            onClick={() => engineRef.current?.triggerAction('reverse')}
            title="Reverse Gear (R)"
            aria-label="Reverse Gear"
            className={`touch-none select-none shrink-0 h-[40px] sm:h-[44px] px-2.5 rounded-xl border backdrop-blur-md shadow-lg flex items-center gap-2 text-[11px] font-semibold tracking-tight transition-colors duration-150 cursor-pointer whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              telemetry.gear === -1
                ? 'bg-amber-950/90 border-amber-400/90 text-amber-200'
                : 'bg-[#0b1015]/90 border-slate-700/85 text-slate-200 hover:border-slate-500'
            }`}
          >
            <span className="w-3.5 text-center font-bold text-xs leading-none shrink-0" aria-hidden="true">R</span>
            <span>Reverse</span>
          </button>
        </div>
      </div>
      )}
    </div>
  );
};
