import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  FileCheck2,
  FileWarning,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import { BusDocumentRecord, BusDocumentType, BusModel } from '../types/game';

interface PoliceInspectionModalProps {
  locationLabel: string;
  bus: BusModel;
  documents: BusDocumentRecord[];
  playerMoney: number;
  onSpeakOfficer: (bnText: string, urgency?: 'info' | 'caution' | 'alert') => void;
  onComplete: (result: { passed: boolean; fineBdt: number; expiredOrMissingTypes: BusDocumentType[] }) => void;
}

type DocInspectionStep = 'pending' | 'checking' | 'verified' | 'violation';

export const PoliceInspectionModal: React.FC<PoliceInspectionModalProps> = ({
  locationLabel,
  bus,
  documents,
  playerMoney,
  onSpeakOfficer,
  onComplete,
}) => {
  const [docStates, setDocStates] = useState<Record<BusDocumentType, DocInspectionStep>>({
    driving_license: 'pending',
    registration: 'pending',
    fitness: 'pending',
    tax_token: 'pending',
    route_permit: 'pending',
  });
  const spokenSummaryRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((id) => window.clearTimeout(id));
      timersRef.current = [];
    };
  }, []);

  const inspectSingleDocument = (doc: BusDocumentRecord, withheld = false) => {
    setDocStates((prev) => {
      if (prev[doc.type] !== 'pending') return prev;
      return { ...prev, [doc.type]: 'checking' };
    });

    const delayMs = withheld ? 220 : 420;
    const tId = window.setTimeout(() => {
      const isOk = !withheld && doc.status === 'valid';
      setDocStates((prev) => ({
        ...prev,
        [doc.type]: isOk ? 'verified' : 'violation',
      }));
    }, delayMs);
    timersRef.current.push(tId);
  };

  const handlePresentAll = () => {
    const pendingDocs = documents.filter((d) => docStates[d.type] === 'pending');
    if (pendingDocs.length === 0) return;

    onSpeakOfficer('সবগুলো কাগজপত্র একসাথে যাচাই করা হচ্ছে, একটু অপেক্ষা করুন।', 'info');
    pendingDocs.forEach((doc, idx) => {
      setDocStates((prev) => ({ ...prev, [doc.type]: 'checking' }));
      const tId = window.setTimeout(() => {
        setDocStates((prev) => ({
          ...prev,
          [doc.type]: doc.status === 'valid' ? 'verified' : 'violation',
        }));
      }, 360 + idx * 240);
      timersRef.current.push(tId);
    });
  };

  const allCompleted = useMemo(
    () =>
      documents.every(
        (d) => docStates[d.type] === 'verified' || docStates[d.type] === 'violation'
      ),
    [documents, docStates]
  );

  const violations = useMemo(
    () => documents.filter((d) => docStates[d.type] === 'violation'),
    [documents, docStates]
  );

  const totalFineBdt = useMemo(
    () => violations.reduce((sum, d) => sum + d.fineBdt, 0),
    [violations]
  );

  useEffect(() => {
    if (!allCompleted || spokenSummaryRef.current) return;
    spokenSummaryRef.current = true;
    if (violations.length === 0) {
      onSpeakOfficer(
        'সব কাগজপত্র বৈধ ও সঠিক আছে। ধন্যবাদ, নিরাপদে গাড়ি চালান। সামনে এগিয়ে যেতে পারেন।',
        'info'
      );
    } else {
      onSpeakOfficer(
        'আপনার কাগজপত্রে মেয়াদোত্তীর্ণ বা অসম্পূর্ণ তথ্য পাওয়া গেছে। নিয়ম অনুযায়ী জরিমানা করা হলো, দ্রুত কাগজ নবায়ন করে নেবেন।',
        'alert'
      );
    }
  }, [allCompleted, violations.length, onSpeakOfficer]);

  const verifiedCount = documents.filter((d) => docStates[d.type] === 'verified').length;
  const anyPending = documents.some((d) => docStates[d.type] === 'pending');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center sm:justify-end bg-black/45 p-3 sm:p-6">
      <div className="bg-[#0b1118]/96 backdrop-blur-md border border-sky-500/50 rounded-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-sky-950/65 border-b border-sky-800/60 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-sky-900/80 border border-sky-400/40 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5 text-sky-300" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                Bangladesh Traffic Police · Document Inspection
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-white truncate">
                {locationLabel}
              </h2>
              <p className="text-xs text-slate-300 truncate">
                {bus.companyName} · {bus.plateNumber ?? 'DHAKA METRO-BA-14-8824'}
              </p>
            </div>
          </div>
          <div className="text-right shrink-0 tabular-nums">
            <div className="text-[11px] text-slate-400">Checked</div>
            <div className="text-sm font-bold text-emerald-300">
              {verifiedCount + violations.length} / {documents.length}
            </div>
          </div>
        </div>

        {/* Document List */}
        <div className="p-3.5 sm:p-4 overflow-y-auto space-y-2.5">
          {documents.map((doc) => {
            const step = docStates[doc.type];
            const isValid = doc.status === 'valid';

            return (
              <div
                key={doc.type}
                className={`rounded-xl border p-3 transition-colors ${
                  step === 'verified'
                    ? 'bg-emerald-950/35 border-emerald-500/60'
                    : step === 'violation'
                      ? 'bg-rose-950/40 border-rose-500/60'
                      : 'bg-slate-900/85 border-slate-700/80'
                }`}
              >
                <div className="flex items-center justify-between gap-2.5">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      {step === 'verified' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : step === 'violation' ? (
                        <FileWarning className="w-4 h-4 text-rose-400 shrink-0" />
                      ) : step === 'checking' ? (
                        <Loader2 className="w-4 h-4 text-sky-400 animate-spin shrink-0" />
                      ) : (
                        <FileCheck2 className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                      <span className="font-semibold text-sm text-white truncate">
                        {doc.title}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5 pl-6 tabular-nums">
                      {doc.bnTitle} · {doc.docNumber} · {doc.expiryDate}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {step === 'pending' && (
                      <>
                        <button
                          type="button"
                          onClick={() => inspectSingleDocument(doc, false)}
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
                        >
                          Show Document
                        </button>
                        <button
                          type="button"
                          onClick={() => inspectSingleDocument(doc, true)}
                          className="min-h-[38px] px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-medium text-slate-300 cursor-pointer whitespace-nowrap"
                        >
                          Skip
                        </button>
                      </>
                    )}
                    {step === 'checking' && (
                      <span className="text-xs font-semibold text-sky-300 px-2">
                        Inspecting...
                      </span>
                    )}
                    {step === 'verified' && (
                      <span className="text-xs font-bold text-emerald-400 px-2">
                        Valid · Verified
                      </span>
                    )}
                    {step === 'violation' && (
                      <span className="text-xs font-bold text-rose-400 px-2 tabular-nums">
                        {isValid ? 'Not Shown' : doc.status === 'expired' ? 'Expired' : 'Missing'} · Fine ৳{doc.fineBdt.toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Result & Action Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-800 bg-[#080d13] space-y-2.5">
          {allCompleted ? (
            <>
              {violations.length === 0 ? (
                <div className="flex items-center gap-2.5 text-emerald-300 text-xs sm:text-sm font-medium bg-emerald-950/40 border border-emerald-600/45 rounded-xl p-3">
                  <BadgeCheck className="w-5 h-5 text-emerald-400 shrink-0" />
                  <span>
                    All 5 coach documents verified. Officer cleared the boom barrier (+60 XP).
                  </span>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 text-rose-200 text-xs sm:text-sm font-medium bg-rose-950/45 border border-rose-500/50 rounded-xl p-3">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                    <span>
                      BRTA E-Challan issued for {violations.length} invalid or withheld document{violations.length > 1 ? 's' : ''}.
                    </span>
                  </div>
                  <strong className="text-rose-300 tabular-nums whitespace-nowrap">
                    -৳{totalFineBdt.toLocaleString()}
                  </strong>
                </div>
              )}

              <button
                type="button"
                onClick={() =>
                  onComplete({
                    passed: violations.length === 0,
                    fineBdt: totalFineBdt,
                    expiredOrMissingTypes: violations.map((v) => v.type),
                  })
                }
                className={`w-full min-h-[44px] py-2.5 px-4 rounded-xl font-semibold text-sm text-white cursor-pointer transition-colors ${
                  violations.length === 0
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : 'bg-rose-600 hover:bg-rose-500'
                }`}
              >
                {violations.length === 0
                  ? 'Drive Through Checkpoint'
                  : `Pay E-Challan Fine (৳${Math.min(playerMoney, totalFineBdt).toLocaleString()}) & Continue`}
              </button>
            </>
          ) : (
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs text-slate-400">
                Present each document to the inspecting officer at your window.
              </span>
              {anyPending && (
                <button
                  type="button"
                  onClick={handlePresentAll}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs sm:text-sm font-semibold text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  Present All Documents
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
