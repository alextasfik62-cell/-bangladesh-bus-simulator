import React, { useMemo, useState } from 'react';
import { X, Navigation, Anchor, ShieldCheck } from 'lucide-react';
import { DISTRICTS, DIVISIONS, FEATURED_HIGHWAYS, getRouteDistanceKm } from '../data/bangladeshMap';
import { buildConnectedRoutePlan, findConnectedDistrictPath } from '../engine/roadNetwork';
import { District, DivisionId, WeatherType } from '../types/game';

interface BangladeshMapModalProps {
  currentOriginId: string;
  currentDestId: string;
  visitedDistrictIds: string[];
  onClose: () => void;
  onStartRoute: (
    from: District,
    to: District,
    distanceKm: number,
    weather: WeatherType,
    timeOfDay: number,
    mode: 'career' | 'freedrive'
  ) => void;
}

export const BangladeshMapModal: React.FC<BangladeshMapModalProps> = ({
  currentOriginId,
  currentDestId,
  visitedDistrictIds,
  onClose,
  onStartRoute,
}) => {
  const [selectedDiv, setSelectedDiv] = useState<DivisionId | 'all'>('all');
  const [fromId, setFromId] = useState(currentOriginId);
  const [toId, setToId] = useState(currentDestId);
  const [inspectId, setInspectId] = useState(currentDestId);
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [timeOfDay, setTimeOfDay] = useState<number>(9.0);

  const fromDistrict = useMemo(
    () => DISTRICTS.find((d) => d.id === fromId) ?? DISTRICTS[0],
    [fromId]
  );
  const toDistrict = useMemo(
    () => DISTRICTS.find((d) => d.id === toId) ?? DISTRICTS[13],
    [toId]
  );
  const inspectDistrict = useMemo(
    () => DISTRICTS.find((d) => d.id === inspectId) ?? toDistrict,
    [inspectId, toDistrict]
  );

  const filteredDistricts = useMemo(
    () => (selectedDiv === 'all' ? DISTRICTS : DISTRICTS.filter((d) => d.division === selectedDiv)),
    [selectedDiv]
  );

  const realKm = getRouteDistanceKm(fromDistrict, toDistrict);
  // Scaled playable km so every route across all 64 districts is crisp and fun
  const playableKm = Math.max(14, Math.min(48, Math.round(realKm * 0.14)));

  const connectedPath = useMemo(
    () => findConnectedDistrictPath(fromDistrict, toDistrict),
    [fromDistrict, toDistrict]
  );

  const routePlan = useMemo(
    () => buildConnectedRoutePlan(fromDistrict, toDistrict, playableKm),
    [fromDistrict, toDistrict, playableKm]
  );

  const activeEdgeKeys = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < connectedPath.length - 1; i++) {
      set.add([connectedPath[i].id, connectedPath[i + 1].id].sort().join('--'));
    }
    return set;
  }, [connectedPath]);

  const pathNodeIds = useMemo(() => new Set(connectedPath.map((d) => d.id)), [connectedPath]);

  // Build unique neighbor edges for highway network rendering
  const highwayEdges = useMemo(() => {
    const edges: Array<{ a: District; b: District; key: string }> = [];
    const seen = new Set<string>();
    for (const d of DISTRICTS) {
      for (const nId of d.neighbors) {
        const key = [d.id, nId].sort().join('--');
        if (seen.has(key)) continue;
        seen.add(key);
        const target = DISTRICTS.find((x) => x.id === nId);
        if (target) edges.push({ a: d, b: target, key });
      }
    }
    return edges;
  }, []);

  const divColorMap = useMemo(
    () => Object.fromEntries(DIVISIONS.map((d) => [d.id, d.color])),
    []
  );

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-[#0e151d] border border-slate-700 rounded-xl w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Bangladesh National Highway Network · 64 Districts
            </h2>
            <p className="text-xs text-slate-400">
              All 8 Divisions · {visitedDistrictIds.length}/64 Districts Visited · Click any district pin to set route
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Division Filter Bar */}
        <div className="flex items-center gap-1.5 px-5 py-2.5 border-b border-slate-800 overflow-x-auto bg-[#0b1015]">
          <button
            onClick={() => setSelectedDiv('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
              selectedDiv === 'all'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-slate-300 hover:bg-slate-800'
            }`}
          >
            All 8 Divisions (64)
          </button>
          {DIVISIONS.map((div) => (
            <button
              key={div.id}
              onClick={() => setSelectedDiv(div.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors flex items-center gap-1.5 ${
                selectedDiv === div.id
                  ? 'bg-slate-800 text-white border border-slate-600'
                  : 'bg-slate-900/60 text-slate-400 hover:text-slate-200'
              }`}
            >
              <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: div.color }} />
              {div.name}
            </button>
          ))}
        </div>

        {/* Body Split: Interactive SVG Map + Route Planner */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Interactive Map Canvas */}
          <div className="lg:col-span-7 bg-[#090e14] relative overflow-auto flex items-center justify-center p-3">
            <svg viewBox="80 50 860 930" className="w-full h-full max-h-[62vh]">
              {/* Subtle Bengal Delta River Silhouettes (Padma, Jamuna, Meghna) */}
              <path
                d="M 120 440 Q 340 490 480 580 T 620 860"
                fill="none"
                stroke="#0f3443"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <path
                d="M 410 90 Q 400 320 430 530"
                fill="none"
                stroke="#0f3443"
                strokeWidth="13"
                strokeLinecap="round"
              />
              <path
                d="M 750 280 Q 650 480 580 720"
                fill="none"
                stroke="#0f3443"
                strokeWidth="12"
                strokeLinecap="round"
              />

              {/* Intercity Highway Edges */}
              {highwayEdges.map(({ a, b, key }) => {
                const isSelected = activeEdgeKeys.has(key);
                return (
                  <line
                    key={key}
                    x1={a.mapX}
                    y1={a.mapY}
                    x2={b.mapX}
                    y2={b.mapY}
                    stroke={isSelected ? '#10b981' : '#263344'}
                    strokeWidth={isSelected ? 4.2 : 1.6}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Connected Multi-Hop GPS Polyline */}
              {connectedPath.length >= 2 && (
                <polyline
                  points={connectedPath.map((d) => `${d.mapX},${d.mapY}`).join(' ')}
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                />
              )}

              {/* 64 District Nodes */}
              {filteredDistricts.map((d) => {
                const isFrom = d.id === fromId;
                const isTo = d.id === toId;
                const isOnPath = pathNodeIds.has(d.id);
                const isInspected = d.id === inspectId;
                const col = divColorMap[d.division] || '#94a3b8';
                return (
                  <g
                    key={d.id}
                    className="cursor-pointer"
                    onClick={() => {
                      setInspectId(d.id);
                      if (d.id !== fromId) setToId(d.id);
                    }}
                  >
                    <circle
                      cx={d.mapX}
                      cy={d.mapY}
                      r={isFrom || isTo ? 10 : isOnPath || isInspected ? 7.5 : 5.5}
                      fill={isFrom ? '#10b981' : isTo ? '#f59e0b' : isOnPath ? '#38bdf8' : col}
                      stroke={isFrom || isTo || isOnPath || isInspected ? '#ffffff' : '#0b1015'}
                      strokeWidth={isFrom || isTo ? 2.5 : 1.5}
                    />
                    <text
                      x={d.mapX + 10}
                      y={d.mapY + 4}
                      fontSize={isFrom || isTo || isOnPath || isInspected ? '14' : '11'}
                      fontWeight={isFrom || isTo || isOnPath ? '700' : '500'}
                      fill={isFrom || isTo || isOnPath ? '#ffffff' : '#cbd5e1'}
                    >
                      {d.name}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Right Panel: District Inspector & Route Launch */}
          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-slate-800 p-5 overflow-y-auto flex flex-col justify-between gap-4">
            <div className="space-y-4">
              {/* Inspected District Details */}
              <div className="bg-slate-900/70 border border-slate-800 rounded-lg p-3.5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      {inspectDistrict.name} · {inspectDistrict.bnName}
                    </h3>
                    <div className="text-xs text-slate-400 capitalize">
                      {inspectDistrict.division} Division · {inspectDistrict.biome.replace('_', ' ')}
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      onClick={() => setFromId(inspectDistrict.id)}
                      className="px-2.5 py-1 text-xs font-medium bg-emerald-700 hover:bg-emerald-600 text-white rounded cursor-pointer"
                    >
                      Set Origin
                    </button>
                    <button
                      onClick={() => setToId(inspectDistrict.id)}
                      className="px-2.5 py-1 text-xs font-medium bg-amber-600 hover:bg-amber-500 text-white rounded cursor-pointer"
                    >
                      Set Dest
                    </button>
                  </div>
                </div>

                <div className="mt-2.5 text-xs text-slate-300 space-y-1">
                  <div>
                    <span className="text-slate-400">Terminal:</span> {inspectDistrict.terminalName}
                  </div>
                  <div>
                    <span className="text-slate-400">Landmarks:</span> {inspectDistrict.landmarks.join(' · ')}
                  </div>
                  {inspectDistrict.hasMajorBridge && (
                    <div className="text-sky-400 flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" /> Major Crossing: {inspectDistrict.hasMajorBridge}
                    </div>
                  )}
                  {inspectDistrict.hasFerry && (
                    <div className="text-amber-300 flex items-center gap-1">
                      <Anchor className="w-3.5 h-3.5" /> River Ferry Ghat Connection
                    </div>
                  )}
                </div>
              </div>

              {/* Quick Highway Presets */}
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">Featured National Highways</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                  {FEATURED_HIGHWAYS.map((hw) => (
                    <button
                      key={hw.id}
                      onClick={() => {
                        setFromId(hw.fromId);
                        setToId(hw.toId);
                        setInspectId(hw.toId);
                      }}
                      className="text-left px-2.5 py-2 rounded bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs cursor-pointer transition-colors"
                    >
                      <div className="font-semibold text-emerald-400">
                        {hw.code} · {hw.name}
                      </div>
                      <div className="text-slate-400 tabular-nums">
                        {hw.distanceKm} km · {hw.difficulty}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Origin / Destination Selectors + Weather/Time */}
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Origin District</label>
                  <select
                    value={fromId}
                    onChange={(e) => setFromId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-2 text-slate-100"
                  >
                    {DISTRICTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.division})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Destination District</label>
                  <select
                    value={toId}
                    onChange={(e) => setToId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-2 text-slate-100"
                  >
                    {DISTRICTS.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name} ({d.division})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Weather</label>
                  <select
                    value={weather}
                    onChange={(e) => setWeather(e.target.value as WeatherType)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-2 text-slate-100"
                  >
                    <option value="clear">Clear Daylight</option>
                    <option value="golden_sunset">Golden Sunset</option>
                    <option value="monsoon_rain">Monsoon Rain</option>
                    <option value="flooded_monsoon">Flooded Monsoon</option>
                    <option value="winter_fog">Winter River Fog</option>
                    <option value="dusty_summer">Dusty Summer</option>
                    <option value="night_clear">Night Highway</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Departure Hour</label>
                  <select
                    value={timeOfDay}
                    onChange={(e) => setTimeOfDay(Number(e.target.value))}
                    className="w-full bg-slate-900 border border-slate-700 rounded-md px-2.5 py-2 text-slate-100"
                  >
                    <option value={8.5}>08:30 AM (Morning)</option>
                    <option value={14.0}>02:00 PM (Afternoon)</option>
                    <option value={17.5}>05:30 PM (Sunset)</option>
                    <option value={22.5}>10:30 PM (Night Coach)</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Dispatch Summary & Launch Buttons */}
            <div className="pt-3 border-t border-slate-800 space-y-2.5">
              <div className="text-[11px] text-slate-300 bg-slate-900/80 border border-slate-800 rounded px-2.5 py-1.5">
                <span className="text-emerald-400 font-semibold">GPS Corridor: </span>
                <span>{routePlan.waypointLabels.join(' → ')}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-300 tabular-nums">
                <span>
                  Route: <strong className="text-white">{fromDistrict.name} → {toDistrict.name}</strong>
                </span>
                <span>
                  Real: {realKm} km · Sim Run: <strong className="text-emerald-400">{playableKm} km</strong>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  disabled={fromId === toId}
                  onClick={() => onStartRoute(fromDistrict, toDistrict, playableKm, weather, timeOfDay, 'career')}
                  className="py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Career Passenger Run
                </button>
                <button
                  disabled={fromId === toId}
                  onClick={() => onStartRoute(fromDistrict, toDistrict, playableKm, weather, timeOfDay, 'freedrive')}
                  className="py-2.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-600 text-slate-100 font-semibold text-xs cursor-pointer"
                >
                  Free Drive
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
