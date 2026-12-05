import React, { useEffect } from 'react';
import {
  BookOpen,
  Building2,
  Code2,
  Compass,
  Map,
  Play,
  Settings,
  Truck,
} from 'lucide-react';
import { BusModel, SaveState } from '../types/game';

interface TitleOverlayProps {
  save: SaveState;
  selectedBus: BusModel;
  onStartCareerDrive: () => void;
  onOpenModal: (
    modal: 'story' | 'map' | 'garage' | 'company' | 'settings' | 'unity'
  ) => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  save,
  selectedBus,
  onStartCareerDrive,
  onOpenModal,
}) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onStartCareerDrive();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onStartCareerDrive]);

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between pointer-events-none">
      {/* Measured left gradient scrim so the live 3D Dhaka terminal bus showcase stays crisp */}
      <div className="absolute inset-y-0 left-0 w-full md:w-[56%] bg-gradient-to-r from-[#070b0f]/95 via-[#070b0f]/75 to-transparent pointer-events-none" />

      {/* Main Content */}
      <div className="relative z-10 flex flex-col justify-between h-full p-6 sm:p-10 max-w-2xl pointer-events-auto">
        {/* Top Driver & Company Summary (clean unboxed metadata) */}
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300 tabular-nums">
          <span className="font-semibold text-emerald-400">{save.companyName}</span>
          <span className="text-slate-600">·</span>
          <span>Driver Lv.{save.driverLevel}</span>
          <span className="text-slate-600">·</span>
          <span className="text-amber-400 font-semibold">৳{save.money.toLocaleString()}</span>
          <span className="text-slate-600">·</span>
          <span>{save.visitedDistrictIds.length}/64 Districts</span>
        </div>

        {/* Hero Title Lockup with Bespoke Inline SVG Crest */}
        <div className="my-auto py-6">
          <div className="flex items-center gap-3 mb-4">
            <svg width="46" height="46" viewBox="0 0 46 46" fill="none" aria-hidden="true">
              <rect x="2" y="2" width="42" height="42" rx="10" fill="#064e3b" stroke="#f59e0b" strokeWidth="2" />
              <circle cx="23" cy="23" r="11" fill="#dc2626" />
              <path d="M12 27h22v6a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2v-6z" fill="#f8fafc" />
              <circle cx="16.5" cy="34.5" r="2.2" fill="#0f172a" />
              <circle cx="29.5" cy="34.5" r="2.2" fill="#0f172a" />
            </svg>
            <div>
              <div className="text-sm font-semibold text-emerald-400 tracking-wide">
                বাংলাদেশ বাস সিমুলেটর
              </div>
              <div className="text-xs text-slate-400">
                8 Divisions · 64 Districts · Intercity Coach Simulation
              </div>
            </div>
          </div>

          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white leading-[1.06] max-w-xl">
            Bangladesh Bus Simulator
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-300 max-w-lg leading-relaxed">
            Command authentic Bangladeshi coaches across the Padma &amp; Jamuna bridges, bustling district terminals, monsoon squalls, and 64 interconnected districts.
          </p>

          {/* Active Vehicle Readout */}
          <div className="mt-5 text-xs text-slate-300 flex flex-wrap items-center gap-2">
            <span className="text-slate-400">Active Coach:</span>
            <span className="font-semibold text-white">{selectedBus.companyName}</span>
            <span className="text-slate-600">·</span>
            <span>{selectedBus.modelName}</span>
            <span className="text-slate-600">·</span>
            <span>{selectedBus.seats} Seats</span>
          </div>

          {/* Primary & Mode Actions */}
          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={onStartCareerDrive}
              className="px-6 py-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Start Driving
            </button>

            <button
              onClick={() => onOpenModal('story')}
              className="px-4 py-3 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-100 font-medium text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-amber-400" />
              Story Mode
            </button>

            <button
              onClick={() => onOpenModal('map')}
              className="px-4 py-3 rounded-lg bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-100 font-medium text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Map className="w-4 h-4 text-sky-400" />
              64-District Map
            </button>
          </div>

          {/* Secondary Menu Row */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              onClick={() => onOpenModal('garage')}
              className="px-3.5 py-2 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Truck className="w-3.5 h-3.5 text-emerald-400" />
              Garage &amp; Bus Shop
            </button>
            <button
              onClick={() => onOpenModal('company')}
              className="px-3.5 py-2 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Building2 className="w-3.5 h-3.5 text-amber-400" />
              Company HQ
            </button>
            <button
              onClick={() => onOpenModal('map')}
              className="px-3.5 py-2 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Compass className="w-3.5 h-3.5 text-sky-400" />
              Free Drive
            </button>
            <button
              onClick={() => onOpenModal('settings')}
              className="px-3.5 py-2 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Settings className="w-3.5 h-3.5 text-slate-400" />
              Settings
            </button>
            <button
              onClick={() => onOpenModal('unity')}
              className="px-3.5 py-2 rounded-md bg-slate-900/80 hover:bg-slate-800 border border-slate-800 text-xs font-medium text-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5 text-violet-400" />
              Unity C# Project
            </button>
          </div>
        </div>

        {/* Single flat control-hint line */}
        <div className="text-xs text-slate-400 tracking-wide">
          WASD / Arrows Drive · Space Handbrake · H Horn · O Door · Q/E Indicators · F Hazard · L Lights · I Engine · Enter Start
        </div>
      </div>
    </div>
  );
};
