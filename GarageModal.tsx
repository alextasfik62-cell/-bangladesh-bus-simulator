import React, { useState } from 'react';
import { Check, FileCheck2, FileWarning, Fuel, Lock, ShieldCheck, Wrench, X } from 'lucide-react';
import { BUS_FLEET } from '../data/buses';
import { BusDocumentType, BusModel, SaveState } from '../types/game';

interface GarageModalProps {
  save: SaveState;
  onClose: () => void;
  onSelectBus: (busId: string) => void;
  onBuyBus: (bus: BusModel) => void;
  onRepairAndRefuel: () => void;
  onRenewDocument: (docType: BusDocumentType) => void;
  onRenewAllDocuments: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  save,
  onClose,
  onSelectBus,
  onBuyBus,
  onRepairAndRefuel,
  onRenewDocument,
  onRenewAllDocuments,
}) => {
  const [tab, setTab] = useState<'fleet' | 'documents'>('fleet');
  const dueDocs = save.documents.filter((d) => d.status !== 'valid');
  const totalRenewCost = dueDocs.reduce((s, d) => s + d.renewalFeeBdt, 0);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
      <div className="bg-[#0e151d] border border-slate-700 rounded-xl w-full max-w-5xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-slate-800">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Bus Garage &amp; BRTA Coach Operations
            </h2>
            <p className="text-xs text-slate-400 tabular-nums">
              Balance: <strong className="text-amber-400">৳{save.money.toLocaleString()}</strong> · Fleet Owned: {save.unlockedBusIds.length}/{BUS_FLEET.length} · Fuel: {save.busFuelPercent.toFixed(0)}% · Condition: {save.busConditionPercent.toFixed(0)}%
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center bg-slate-900 border border-slate-700 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setTab('fleet')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  tab === 'fleet' ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Bus Fleet ({BUS_FLEET.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('documents')}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer flex items-center gap-1.5 ${
                  tab === 'documents' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                BRTA Documents
                {dueDocs.length > 0 && (
                  <span className="text-[10px] font-bold text-amber-300">({dueDocs.length} Due)</span>
                )}
              </button>
            </div>
            <button
              type="button"
              onClick={onRepairAndRefuel}
              className="px-3 py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-100 flex items-center gap-1.5 cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5 text-emerald-400" />
              <Fuel className="w-3.5 h-3.5 text-amber-400" />
              Service &amp; Diesel (৳1,800)
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {tab === 'fleet' ? (
          <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-4">
            {BUS_FLEET.map((bus) => {
              const owned = save.unlockedBusIds.includes(bus.id);
              const selected = save.selectedBusId === bus.id;
              const canAfford = save.money >= bus.price;

              return (
                <div
                  key={bus.id}
                  className={`rounded-lg border p-4 flex flex-col justify-between transition-colors ${
                    selected
                      ? 'bg-emerald-950/35 border-emerald-500'
                      : 'bg-slate-900/70 border-slate-800'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-3">
                        <div
                          className="w-12 h-8 rounded border border-white/20 flex items-center justify-center text-[10px] font-bold text-white"
                          style={{
                            background: `linear-gradient(135deg, ${bus.primaryColor} 60%, ${bus.accentColor} 100%)`,
                          }}
                        >
                          {bus.isSleeper ? 'SLP' : bus.isAC ? 'AC' : 'EXP'}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="font-display text-base font-bold text-white leading-tight">
                              {bus.companyName} · {bus.modelName}
                            </h3>
                            {bus.routeCorridor && (
                              <span className="text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-emerald-900/70 border border-emerald-600/40 text-emerald-300">
                                {bus.routeCorridor}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-400">
                            {bus.bnCompanyName} · {bus.chassis} · {bus.category}
                          </div>
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed mb-3">
                      {bus.description}
                    </p>

                    <div className="grid grid-cols-4 gap-2 text-xs bg-[#0b1015] border border-slate-800 rounded-md p-2.5 tabular-nums">
                      <div>
                        <div className="text-slate-500">Seats</div>
                        <div className="font-semibold text-slate-100">{bus.seats}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Power</div>
                        <div className="font-semibold text-slate-100">{bus.horsePower} HP</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Top Speed</div>
                        <div className="font-semibold text-slate-100">{bus.maxSpeedKmh} km/h</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Fare Rate</div>
                        <div className="font-semibold text-emerald-400">{bus.fareMultiplier}x</div>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between">
                    <div className="text-xs font-semibold tabular-nums">
                      {owned ? (
                        <span className="text-emerald-400">Owned in Garage</span>
                      ) : (
                        <span className={canAfford ? 'text-amber-400' : 'text-rose-400'}>
                          Price: ৳{bus.price.toLocaleString()}
                        </span>
                      )}
                    </div>

                    {owned ? (
                      <button
                        type="button"
                        onClick={() => onSelectBus(bus.id)}
                        className={`px-4 py-1.5 rounded-md text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                          selected
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-800 hover:bg-slate-700 text-slate-100'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                        {selected ? 'Selected Coach' : 'Select Coach'}
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={!canAfford}
                        onClick={() => onBuyBus(bus)}
                        className="px-4 py-1.5 rounded-md text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white flex items-center gap-1.5 cursor-pointer"
                      >
                        {!canAfford && <Lock className="w-3.5 h-3.5" />}
                        Purchase Coach
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="p-5 overflow-y-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#0b1015] border border-slate-800 rounded-xl p-4">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Coach Permits &amp; Highway Police Compliance Wallet
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Bangladesh Traffic Police checkposts verify these 5 documents during random highway, bridge, and city entrance inspections.
                </p>
              </div>
              {dueDocs.length > 0 && (
                <button
                  type="button"
                  disabled={save.money < totalRenewCost}
                  onClick={onRenewAllDocuments}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  Renew All Due (৳{totalRenewCost.toLocaleString()})
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {save.documents.map((doc) => {
                const isValid = doc.status === 'valid';
                const canAfford = save.money >= doc.renewalFeeBdt;
                return (
                  <div
                    key={doc.type}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                      isValid
                        ? 'bg-slate-900/75 border-slate-800'
                        : 'bg-rose-950/30 border-rose-500/60'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          {isValid ? (
                            <FileCheck2 className="w-4 h-4 text-emerald-400 shrink-0" />
                          ) : (
                            <FileWarning className="w-4 h-4 text-rose-400 shrink-0" />
                          )}
                          <h4 className="font-semibold text-sm text-white">{doc.title}</h4>
                        </div>
                        <div className="text-xs text-slate-400 mt-1">
                          {doc.bnTitle} · {doc.docNumber}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          isValid ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {isValid ? 'Valid' : doc.status === 'expired' ? 'Expired' : 'Missing'}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-2.5 border-t border-slate-800/90 text-xs tabular-nums">
                      <div className="text-slate-400">
                        Expiry: <strong className={isValid ? 'text-slate-200' : 'text-rose-300'}>{doc.expiryDate}</strong>
                        <span className="mx-1.5 text-slate-600">·</span>
                        Fine risk: <strong className="text-amber-300">৳{doc.fineBdt.toLocaleString()}</strong>
                      </div>
                      {!isValid && (
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onRenewDocument(doc.type)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                        >
                          Renew (৳{doc.renewalFeeBdt.toLocaleString()})
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
