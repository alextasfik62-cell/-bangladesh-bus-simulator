import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Code2,
  Copy,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import { UNITY_CSHARP_PROJECT_FILES } from '../services/unityExporter';
import {
  ActiveTripState,
  CodriverFrequency,
  GraphicsQuality,
  RoadEventChoice,
  RoadEventDef,
  SaveState,
  TransmissionType,
} from '../types/game';

/* ================= ROAD EVENT ENCOUNTER MODAL ================= */
export const RoadEventModal: React.FC<{
  event: RoadEventDef;
  onResolve: (choice: RoadEventChoice) => void;
}> = ({ event, onResolve }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-[#0e151d] border border-amber-500/60 rounded-xl w-full max-w-lg p-5 space-y-4 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-lg bg-amber-500/15 text-amber-400">
            {event.type === 'security_encounter' || event.type === 'robbery_extortion' ? (
              <ShieldAlert className="w-6 h-6" />
            ) : (
              <AlertTriangle className="w-6 h-6" />
            )}
          </div>
          <div>
            <div className="text-xs font-semibold text-amber-400">{event.bnTitle}</div>
            <h2 className="font-display text-lg font-bold text-white">{event.title}</h2>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{event.description}</p>
          </div>
        </div>

        <div className="space-y-2.5">
          {(event.choices ?? []).map((c) => (
            <button
              key={c.id}
              onClick={() => onResolve(c)}
              className="w-full text-left p-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 hover:border-emerald-500 transition-colors cursor-pointer"
            >
              <div className="text-xs font-semibold text-white">{c.label}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{c.description}</div>
              <div className="text-[11px] text-emerald-400 mt-1 tabular-nums">
                {c.moneyDelta >= 0 ? `+৳${c.moneyDelta}` : `-৳${Math.abs(c.moneyDelta)}`} · +{c.safetyBonus}% Safety
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ================= ROUTE ARRIVAL / SUMMARY MODAL ================= */
export const ArrivalSummaryModal: React.FC<{
  trip: ActiveTripState;
  missionReward: number;
  xpEarned: number;
  onContinueCareer: () => void;
  onReturnTitle: () => void;
}> = ({ trip, missionReward, xpEarned, onContinueCareer, onReturnTitle }) => {
  const netProfit = trip.fareEarned + missionReward - trip.fuelExpense - trip.tollExpense;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-[#0e151d] border border-emerald-500/60 rounded-xl w-full max-w-md p-6 space-y-4 shadow-2xl">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="w-8 h-8 text-emerald-400 shrink-0" />
          <div>
            <div className="text-xs font-semibold text-emerald-400">Route Completed</div>
            <h2 className="font-display text-xl font-bold text-white">
              Arrived at {trip.toDistrict.name} Terminal
            </h2>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-lg p-4 space-y-2 text-xs tabular-nums">
          <div className="flex justify-between text-slate-300">
            <span>Route Driven</span>
            <span className="font-semibold text-white">
              {trip.fromDistrict.name} → {trip.toDistrict.name} ({trip.totalDistanceKm} km)
            </span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Passengers Transported</span>
            <span className="font-semibold text-white">{trip.passengersOnboard}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Passenger Ticket Revenue</span>
            <span className="text-emerald-400">+৳{trip.fareEarned.toLocaleString()}</span>
          </div>
          {missionReward > 0 && (
            <div className="flex justify-between text-slate-300">
              <span>Chapter Completion Bonus</span>
              <span className="text-amber-400">+৳{missionReward.toLocaleString()}</span>
            </div>
          )}
          <div className="flex justify-between text-slate-300">
            <span>Bridge Toll &amp; Diesel Expense</span>
            <span className="text-rose-400">
              -৳{(trip.fuelExpense + trip.tollExpense).toLocaleString()}
            </span>
          </div>
          <div className="pt-2 border-t border-slate-800 flex justify-between text-sm font-bold">
            <span className="text-white">Net Earnings</span>
            <span className="text-emerald-400">
              {netProfit >= 0 ? `+৳${netProfit.toLocaleString()}` : `-৳${Math.abs(netProfit).toLocaleString()}`}
            </span>
          </div>
          <div className="flex justify-between text-slate-400 pt-1">
            <span>Driver Experience Earned</span>
            <span className="text-sky-400">+{xpEarned} XP</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <button
            onClick={onContinueCareer}
            className="py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
          >
            Next District Route
          </button>
          <button
            onClick={onReturnTitle}
            className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
};

/* ================= PAUSE MODAL ================= */
export const PauseModal: React.FC<{
  onResume: () => void;
  onOpenSettings: () => void;
  onOpenMap: () => void;
  onQuitToTitle: () => void;
}> = ({ onResume, onOpenSettings, onOpenMap, onQuitToTitle }) => (
  <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
    <div className="bg-[#0e151d] border border-slate-700 rounded-xl w-full max-w-sm p-6 space-y-4 shadow-2xl">
      <div className="flex items-center gap-2.5">
        <Pause className="w-5 h-5 text-amber-400" />
        <h2 className="font-display text-xl font-bold text-white">Journey Paused</h2>
      </div>
      <div className="space-y-2.5">
        <button
          onClick={onResume}
          className="w-full py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" /> Resume Driving
        </button>
        <button
          onClick={onOpenMap}
          className="w-full py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold cursor-pointer"
        >
          Change Route (64-District Map)
        </button>
        <button
          onClick={onOpenSettings}
          className="w-full py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Settings className="w-4 h-4" /> Graphics &amp; Controls Settings
        </button>
        <button
          onClick={onQuitToTitle}
          className="w-full py-2.5 px-4 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800 text-rose-200 text-xs font-semibold cursor-pointer"
        >
          Exit to Main Menu
        </button>
      </div>
    </div>
  </div>
);

/* ================= SETTINGS MODAL ================= */
export const SettingsModal: React.FC<{
  settings: SaveState['settings'];
  onUpdate: (partial: Partial<SaveState['settings']>) => void;
  onResetSave: () => void;
  onClose: () => void;
}> = ({ settings, onUpdate, onResetSave, onClose }) => {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-[#0e151d] border border-slate-700 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <h2 className="font-display text-lg font-bold text-white">Game &amp; Co-driver Settings</h2>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs overflow-y-auto">
          {/* Graphics Quality */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Graphics Preset</label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['Low', 'Medium', 'High', 'Ultra'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  onClick={() => onUpdate({ graphicsQuality: q })}
                  className={`py-2 rounded-md font-semibold cursor-pointer ${
                    settings.graphicsQuality === q
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-slate-300 border border-slate-800'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          {/* Transmission */}
          <div>
            <label className="block text-slate-300 font-semibold mb-1.5">Transmission Mode</label>
            <div className="grid grid-cols-2 gap-2">
              {(['Automatic', 'Manual'] as TransmissionType[]).map((t) => (
                <button
                  key={t}
                  onClick={() => onUpdate({ transmission: t })}
                  className={`py-2 rounded-md font-semibold cursor-pointer ${
                    settings.transmission === t
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-900 text-slate-300 border border-slate-800'
                  }`}
                >
                  {t} Gearbox
                </button>
              ))}
            </div>
          </div>

          {/* Touch Controls Toggle */}
          <div className="flex items-center justify-between py-2 border-y border-slate-800">
            <div>
              <div className="font-semibold text-slate-200">On-Screen Driving Controls</div>
              <div className="text-slate-400">Show Left/Right steering, Brake, Accelerator &amp; Clutch pedals</div>
            </div>
            <button
              onClick={() => onUpdate({ showTouchControls: !settings.showTouchControls })}
              className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                settings.showTouchControls
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {settings.showTouchControls ? 'Visible' : 'Hidden'}
            </button>
          </div>

          {/* Steering Sensitivity & Engine Volume */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex justify-between text-slate-300 font-semibold mb-1">
                <span>Steering Sensitivity</span>
                <span className="tabular-nums">{settings.steeringSensitivity.toFixed(1)}x</span>
              </div>
              <input
                type="range"
                min="0.6"
                max="1.6"
                step="0.1"
                value={settings.steeringSensitivity}
                onChange={(e) => onUpdate({ steeringSensitivity: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
            </div>
            <div>
              <div className="flex justify-between text-slate-300 font-semibold mb-1">
                <span>Engine &amp; Ambience</span>
                <span className="tabular-nums">{Math.round(settings.masterVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min="0"
                max="1"
                step="0.05"
                value={settings.masterVolume}
                onChange={(e) => onUpdate({ masterVolume: Number(e.target.value) })}
                className="w-full accent-emerald-500"
              />
            </div>
          </div>

          {/* AI VOICE CO-DRIVER SETTINGS */}
          <div className="pt-3 border-t border-slate-800 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-emerald-400">Bangla AI Voice Co-driver</div>
                  <div className="text-slate-400">Fluent Bangladeshi Bengali voice-only companion</div>
                </div>
                <button
                  onClick={() => onUpdate({ codriverEnabled: !settings.codriverEnabled })}
                  className={`px-3 py-1.5 rounded font-semibold cursor-pointer ${
                    settings.codriverEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-300'
                  }`}
                >
                  {settings.codriverEnabled ? 'Enabled' : 'Disabled'}
                </button>
              </div>

              {settings.codriverEnabled && (
                <div className="space-y-3 bg-[#0b1015] border border-slate-800 rounded-lg p-3">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-400 mb-1">Voice Language</label>
                      <div className="py-1.5 px-2.5 rounded font-semibold bg-emerald-600/90 text-white text-center">
                        বাংলা (Bangla Voice Only)
                      </div>
                    </div>

                    <div>
                    <label className="block text-slate-400 mb-1">Speaking Frequency</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(['minimal', 'balanced', 'frequent'] as CodriverFrequency[]).map((f) => (
                        <button
                          key={f}
                          onClick={() => onUpdate({ codriverFrequency: f })}
                          className={`py-1.5 rounded font-medium capitalize cursor-pointer ${
                            settings.codriverFrequency === f
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-900 text-slate-300'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <div className="flex justify-between text-slate-300 font-semibold mb-1">
                      <span>Co-driver Voice Volume</span>
                      <span className="tabular-nums">{Math.round(settings.codriverVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={settings.codriverVolume}
                      onChange={(e) => onUpdate({ codriverVolume: Number(e.target.value) })}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-slate-300 font-semibold mb-1">
                      <span>Announcement Volume</span>
                      <span className="tabular-nums">{Math.round(settings.announcementVolume * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={settings.announcementVolume}
                      onChange={(e) => onUpdate({ announcementVolume: Number(e.target.value) })}
                      className="w-full accent-emerald-500"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <span className="text-slate-300">Automatic Safety &amp; Traffic Alerts</span>
                  <button
                    onClick={() => onUpdate({ codriverAutoAlerts: !settings.codriverAutoAlerts })}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      settings.codriverAutoAlerts ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {settings.codriverAutoAlerts ? 'On' : 'Off'}
                  </button>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-slate-300">Voice Command Microphone (V)</span>
                  <button
                    onClick={() => onUpdate({ codriverMicEnabled: !settings.codriverMicEnabled })}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      settings.codriverMicEnabled ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {settings.codriverMicEnabled ? 'On' : 'Off'}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Reset Save */}
          <div className="pt-2 border-t border-slate-800">
            {!confirmReset ? (
              <button
                onClick={() => setConfirmReset(true)}
                className="text-rose-400 hover:text-rose-300 flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Offline Career Progress
              </button>
            ) : (
              <div className="flex items-center justify-between bg-rose-950/50 border border-rose-800 rounded p-2.5">
                <span className="text-rose-200">Erase all buses &amp; money?</span>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      onResetSave();
                      setConfirmReset(false);
                    }}
                    className="px-2.5 py-1 bg-rose-600 text-white rounded font-semibold cursor-pointer"
                  >
                    Confirm
                  </button>
                  <button
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1 bg-slate-800 text-slate-200 rounded cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ================= UNITY C# SOURCE ARCHITECTURE MODAL ================= */
export const UnitySourceModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [copied, setCopied] = useState(false);
  const file = UNITY_CSHARP_PROJECT_FILES[activeIdx];

  const handleCopy = () => {
    navigator.clipboard?.writeText(file.code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-[#0e151d] border border-slate-700 rounded-xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <Code2 className="w-5 h-5 text-violet-400" />
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Unity 3D URP C# Architecture Reference
              </h2>
              <p className="text-xs text-slate-400">
                Ready-to-import C# scripts mirroring the live Three.js simulator systems
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex border-b border-slate-800 bg-[#0b1015] overflow-x-auto px-4 gap-1.5 py-2">
          {UNITY_CSHARP_PROJECT_FILES.map((f, i) => (
            <button
              key={f.path}
              onClick={() => setActiveIdx(i)}
              className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap cursor-pointer ${
                activeIdx === i ? 'bg-violet-600 text-white' : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
              }`}
            >
              {f.path.split('/').pop()}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto p-4 bg-[#070b0f]">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-mono text-slate-400">
              {file.path} — {file.title}
            </span>
            <button
              onClick={handleCopy}
              className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" /> {copied ? 'Copied' : 'Copy C#'}
            </button>
          </div>
          <pre className="text-xs font-mono text-emerald-300/95 leading-relaxed overflow-x-auto">
            {file.code}
          </pre>
        </div>
      </div>
    </div>
  );
};
