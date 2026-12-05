import React from 'react';
import {
  AlertTriangle,
  Ambulance,
  ArrowLeftToLine,
  DoorOpen,
  Eye,
  Hand,
  Handshake,
  MessageSquareWarning,
  Play,
  ShieldAlert,
  Siren,
} from 'lucide-react';
import { AccidentActionType } from '../engine/accidentController';
import { AccidentStateSnapshot } from '../types/game';

interface AccidentControlsHUDProps {
  accident: AccidentStateSnapshot;
  onAction: (action: AccidentActionType) => void;
}

export const AccidentControlsHUD: React.FC<AccidentControlsHUDProps> = ({
  accident,
  onAction,
}) => {
  const isInside =
    accident.phase === 'inside_cab' || accident.phase === 'impact_settling';
  const isReturning = accident.phase === 'returning_to_bus';
  const isVehicleHit = accident.targetKind === 'vehicle';

  const severityColor =
    accident.severity === 'severe'
      ? 'text-rose-400 border-rose-500/60 bg-rose-950/60'
      : accident.severity === 'moderate'
        ? 'text-amber-300 border-amber-500/60 bg-amber-950/50'
        : 'text-sky-300 border-sky-500/60 bg-sky-950/50';

  const btnBase =
    'min-h-[44px] px-3 py-2 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap select-none disabled:opacity-45 disabled:cursor-not-allowed';

  return (
    <div className="fixed inset-x-0 bottom-2.5 sm:bottom-4 z-30 flex justify-center px-2.5 sm:px-4 pointer-events-none">
      <div className="pointer-events-auto w-full max-w-3xl bg-[#0b1015]/[0.96] border border-slate-700 rounded-xl p-3 sm:p-3.5 shadow-2xl">
        {/* Compact Accident Status Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle
              className={`w-4 h-4 shrink-0 ${
                accident.severity === 'severe'
                  ? 'text-rose-400'
                  : accident.severity === 'moderate'
                    ? 'text-amber-400'
                    : 'text-sky-400'
              }`}
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display text-sm font-bold text-white truncate">
                  Collision: {accident.targetLabel}
                </span>
                <span
                  className={`text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded border ${severityColor}`}
                >
                  {accident.severity}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate mt-0.5">
                {accident.headlineNote}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-[11px] text-slate-300 tabular-nums shrink-0">
            <span>
              Impact <strong className="text-white">{accident.impactSpeedKmh} km/h</strong>
            </span>
            <span>
              Damage <strong className="text-rose-400">{accident.busDamagePercent}%</strong>
            </span>
            <span>
              Est. Cost{' '}
              <strong className="text-amber-300">
                ৳{(accident.repairCostBdt + accident.policeFineBdt).toLocaleString()}
              </strong>
            </span>
          </div>
        </div>

        {/* Scene Info Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 py-2 text-[11px] text-slate-400 tabular-nums">
          <div className="flex flex-wrap items-center gap-3">
            <span>Crowd Nearby: {accident.crowdCount}</span>
            {accident.passengersExitedCount > 0 && (
              <span className="text-amber-300">
                Exited Pax: {accident.passengersExitedCount}
              </span>
            )}
            {accident.isFighting && (
              <span className="font-semibold text-rose-400">
                Physical Scuffle Active
              </span>
            )}
            {accident.policeArrived && (
              <span className="font-semibold text-sky-300">
                Highway Police On Scene (Fine ৳{accident.policeFineBdt.toLocaleString()})
              </span>
            )}
            {accident.emergencyCalled && (
              <span className="font-semibold text-emerald-300">
                999 Ambulance Dispatched
              </span>
            )}
          </div>
          <span className="text-slate-400">Hazard Lights Active · Engine Off</span>
        </div>

        {/* Interactive Action Dock */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {isInside ? (
            <>
              <button
                type="button"
                onClick={() => onAction('exit_bus')}
                className={`${btnBase} bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white`}
              >
                <DoorOpen className="w-4 h-4 shrink-0" />
                Exit Bus
              </button>
              <button
                type="button"
                onClick={() => onAction('inspect')}
                className={`${btnBase} bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100`}
              >
                <Eye className="w-4 h-4 shrink-0 text-sky-400" />
                Inspect Accident
              </button>
              <button
                type="button"
                onClick={() => onAction('call_police')}
                disabled={accident.policeArrived}
                className={`${btnBase} bg-sky-900/90 hover:bg-sky-800 border-sky-500/70 text-sky-100`}
              >
                <Siren className="w-4 h-4 shrink-0 text-sky-300" />
                {accident.policeArrived ? 'Police Arrived' : 'Call Police'}
              </button>
              <button
                type="button"
                onClick={() => onAction('call_emergency')}
                disabled={accident.emergencyCalled}
                className={`${btnBase} bg-rose-950/90 hover:bg-rose-900 border-rose-500/70 text-rose-100`}
              >
                <Ambulance className="w-4 h-4 shrink-0 text-rose-300" />
                {accident.emergencyCalled ? '999 Dispatched' : 'Call Emergency Services'}
              </button>
              <button
                type="button"
                onClick={() => onAction('resume_driving')}
                className={`${btnBase} bg-amber-600 hover:bg-amber-500 border-amber-400 text-white ml-auto`}
              >
                <Play className="w-4 h-4 shrink-0" />
                Resume Driving
              </button>
            </>
          ) : isReturning ? (
            <div className="w-full flex items-center justify-between gap-3 py-1 text-xs text-emerald-300">
              <span>Driver &amp; co-driver boarding back into the coach...</span>
              <button
                type="button"
                onClick={() => onAction('resume_driving')}
                className={`${btnBase} bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white`}
              >
                <Play className="w-4 h-4 shrink-0" />
                Resume Driving
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onAction('inspect')}
                className={`${btnBase} ${
                  accident.inspectedDamage
                    ? 'bg-slate-800/80 border-emerald-500/60 text-emerald-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100'
                }`}
              >
                <Eye className="w-4 h-4 shrink-0 text-sky-400" />
                Inspect Accident
              </button>

              {isVehicleHit && (
                <>
                  <button
                    type="button"
                    onClick={() => onAction('talk_driver')}
                    className={`${btnBase} bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-100`}
                  >
                    <MessageSquareWarning className="w-4 h-4 shrink-0 text-amber-400" />
                    Talk to Other Driver
                  </button>

                  <button
                    type="button"
                    onClick={() => onAction('apologize')}
                    className={`${btnBase} bg-emerald-900/90 hover:bg-emerald-800 border-emerald-500/70 text-emerald-100`}
                  >
                    <Handshake className="w-4 h-4 shrink-0 text-emerald-300" />
                    Apologize
                  </button>

                  <button
                    type="button"
                    onClick={() => onAction('argue')}
                    className={`${btnBase} bg-amber-900/90 hover:bg-amber-800 border-amber-500/70 text-amber-100`}
                  >
                    <ShieldAlert className="w-4 h-4 shrink-0 text-amber-300" />
                    Argue
                  </button>
                </>
              )}

              {accident.isFighting && (
                <button
                  type="button"
                  onClick={() => onAction('separate_fight')}
                  className={`${btnBase} bg-rose-600 hover:bg-rose-500 border-rose-300 text-white`}
                >
                  <Hand className="w-4 h-4 shrink-0" />
                  Separate Fighting Drivers
                </button>
              )}

              <button
                type="button"
                onClick={() => onAction('call_police')}
                disabled={accident.policeArrived}
                className={`${btnBase} bg-sky-900/90 hover:bg-sky-800 border-sky-500/70 text-sky-100`}
              >
                <Siren className="w-4 h-4 shrink-0 text-sky-300" />
                {accident.policeArrived ? 'Police Arrived' : 'Call Police'}
              </button>

              <button
                type="button"
                onClick={() => onAction('call_emergency')}
                disabled={accident.emergencyCalled}
                className={`${btnBase} bg-rose-950/90 hover:bg-rose-900 border-rose-500/70 text-rose-100`}
              >
                <Ambulance className="w-4 h-4 shrink-0 text-rose-300" />
                {accident.emergencyCalled ? '999 Dispatched' : 'Call Emergency Services'}
              </button>

              <button
                type="button"
                onClick={() => onAction('return_bus')}
                className={`${btnBase} bg-slate-800 hover:bg-slate-700 border-slate-500 text-white`}
              >
                <ArrowLeftToLine className="w-4 h-4 shrink-0 text-emerald-400" />
                Return to Bus
              </button>

              <button
                type="button"
                onClick={() => onAction('resume_driving')}
                className={`${btnBase} bg-emerald-600 hover:bg-emerald-500 border-emerald-400 text-white ml-auto`}
              >
                <Play className="w-4 h-4 shrink-0" />
                Resume Driving
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
