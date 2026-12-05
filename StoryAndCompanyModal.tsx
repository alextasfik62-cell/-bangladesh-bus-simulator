import React, { useState } from 'react';
import { Award, Building2, CheckCircle2, Play, UserPlus, X } from 'lucide-react';
import { BUS_FLEET } from '../data/buses';
import { STORY_MISSIONS } from '../data/missions';
import { SaveState, StoryMission } from '../types/game';

interface StoryAndCompanyModalProps {
  initialTab: 'story' | 'company';
  save: SaveState;
  onClose: () => void;
  onStartMission: (mission: StoryMission) => void;
  onRenameCompany: (name: string) => void;
  onHireDriver: (driverName: string, busId: string, routeLabel: string) => void;
  onCollectFleetIncome: () => void;
}

const HIRE_CANDIDATES = [
  { name: 'Kamrul Hasan', route: 'Dhaka ⇄ Cumilla', exp: 3 },
  { name: 'Rafiqul Islam', route: 'Dhaka ⇄ Barishal', exp: 5 },
  { name: 'Shafiq Mia', route: 'Dhaka ⇄ Sylhet', exp: 4 },
  { name: 'Nurul Amin', route: 'Chattogram ⇄ Cox’s Bazar', exp: 6 },
];

export const StoryAndCompanyModal: React.FC<StoryAndCompanyModalProps> = ({
  initialTab,
  save,
  onClose,
  onStartMission,
  onRenameCompany,
  onHireDriver,
  onCollectFleetIncome,
}) => {
  const [tab, setTab] = useState<'story' | 'company'>(initialTab);
  const [companyInput, setCompanyInput] = useState(save.companyName);

  const passiveTotal = save.hiredDrivers.reduce((sum, d) => sum + d.dailyIncome, 0);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-[#0e151d] border border-slate-700 rounded-xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header & Segmented Tabs */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div className="flex items-center gap-2 bg-[#0b1015] p-1 rounded-lg border border-slate-800">
            <button
              onClick={() => setTab('story')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                tab === 'story' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Story Mode (6 Chapters)
            </button>
            <button
              onClick={() => setTab('company')}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                tab === 'company' ? 'bg-emerald-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Transport Company HQ
            </button>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-4">
          {tab === 'story' ? (
            <div className="space-y-3">
              {STORY_MISSIONS.map((m) => {
                const completed = save.completedMissionIds.includes(m.id);
                return (
                  <div
                    key={m.id}
                    className="bg-slate-900/75 border border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-amber-400">
                          Chapter {m.chapter}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="text-xs text-slate-400">{m.subtitle}</span>
                        {completed && (
                          <span className="text-xs text-emerald-400 flex items-center gap-1 font-medium">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-base font-bold text-white">
                        {m.title}
                      </h3>
                      <div className="text-xs text-emerald-400/90">{m.bnTitle}</div>
                      <p className="text-xs text-slate-300 max-w-2xl leading-relaxed">
                        {m.briefing}
                      </p>
                      <div className="text-xs text-slate-400 tabular-nums pt-1">
                        Run: {m.distanceKm} km · Target Pax: {m.targetPassengers} · Reward:{' '}
                        <strong className="text-amber-400">৳{m.rewardMoney.toLocaleString()}</strong> · +{m.xpReward} XP
                      </div>
                    </div>
                    <button
                      onClick={() => onStartMission(m)}
                      className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      {completed ? 'Replay Chapter' : 'Start Chapter'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-5">
              {/* Career Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs tabular-nums">
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
                  <div className="text-slate-400">Driver Level</div>
                  <div className="font-display text-xl font-bold text-white mt-0.5 flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-amber-400" /> Lv.{save.driverLevel}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
                  <div className="text-slate-400">Company Capital</div>
                  <div className="font-display text-xl font-bold text-emerald-400 mt-0.5">
                    ৳{save.money.toLocaleString()}
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
                  <div className="text-slate-400">Total Distance</div>
                  <div className="font-display text-xl font-bold text-white mt-0.5">
                    {save.totalKmDriven.toFixed(1)} km
                  </div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-lg p-3">
                  <div className="text-slate-400">Passengers Carried</div>
                  <div className="font-display text-xl font-bold text-sky-400 mt-0.5">
                    {save.totalPassengersCarried}
                  </div>
                </div>
              </div>

              {/* Company Rename */}
              <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <Building2 className="w-5 h-5 text-emerald-400" />
                  <div>
                    <div className="text-xs font-semibold text-white">Transport Company Name</div>
                    <div className="text-xs text-slate-400">Printed on tickets and coach routes</div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={companyInput}
                    onChange={(e) => setCompanyInput(e.target.value)}
                    maxLength={32}
                    className="bg-[#0b1015] border border-slate-700 rounded-md px-3 py-1.5 text-xs text-white"
                  />
                  <button
                    onClick={() => onRenameCompany(companyInput.trim() || save.companyName)}
                    className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white cursor-pointer"
                  >
                    Save Name
                  </button>
                </div>
              </div>

              {/* Active Hired Drivers */}
              <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-white">
                      Fleet Drivers ({save.hiredDrivers.length})
                    </h3>
                    <p className="text-xs text-slate-400">
                      Hire drivers to run extra coaches and collect route revenue (৳{passiveTotal.toLocaleString()} per dispatch)
                    </p>
                  </div>
                  {save.hiredDrivers.length > 0 && (
                    <button
                      onClick={onCollectFleetIncome}
                      className="px-3.5 py-2 rounded-md bg-amber-600 hover:bg-amber-500 text-xs font-semibold text-white cursor-pointer"
                    >
                      Collect Fleet Profit (+৳{passiveTotal.toLocaleString()})
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {HIRE_CANDIDATES.map((cand, idx) => {
                    const alreadyHired = save.hiredDrivers.some((d) => d.name === cand.name);
                    const assignBus = BUS_FLEET[idx % save.unlockedBusIds.length] ?? BUS_FLEET[0];
                    return (
                      <div
                        key={cand.name}
                        className="bg-[#0b1015] border border-slate-800 rounded-md p-3 flex items-center justify-between"
                      >
                        <div>
                          <div className="text-xs font-semibold text-white">{cand.name}</div>
                          <div className="text-[11px] text-slate-400">
                            {cand.route} · {cand.exp} yrs exp · +৳{1800 + cand.exp * 450}/dispatch
                          </div>
                        </div>
                        {alreadyHired ? (
                          <span className="text-xs text-emerald-400 font-medium">On Duty</span>
                        ) : (
                          <button
                            disabled={save.money < 12000}
                            onClick={() => onHireDriver(cand.name, assignBus.id, cand.route)}
                            className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-xs text-white flex items-center gap-1 cursor-pointer"
                          >
                            <UserPlus className="w-3 h-3" /> Hire (৳12,000)
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
