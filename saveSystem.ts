import { BusDocumentRecord, BusDocumentType, SaveState } from '../types/game';

const STORAGE_KEY = 'bd_bus_sim_save_v1';

export const DEFAULT_BUS_DOCUMENTS: BusDocumentRecord[] = [
  {
    type: 'driving_license',
    title: 'Driving License (Heavy PSV)',
    bnTitle: 'ড্রাইভিং লাইসেন্স',
    docNumber: 'BRTA-DL-DHK-049281',
    expiryDate: '18 Dec 2028',
    status: 'valid',
    renewalFeeBdt: 1200,
    fineBdt: 2500,
  },
  {
    type: 'registration',
    title: 'Vehicle Registration (Blue Book)',
    bnTitle: 'গাড়ির রেজিস্ট্রেশন',
    docNumber: 'DHAKA-METRO-BA-14-8824',
    expiryDate: 'Registered · Active',
    status: 'valid',
    renewalFeeBdt: 1500,
    fineBdt: 3000,
  },
  {
    type: 'fitness',
    title: 'Fitness Certificate',
    bnTitle: 'ফিটনেস সার্টিফিকেট',
    docNumber: 'BRTA-FIT-2026-3910',
    expiryDate: '14 Oct 2027',
    status: 'valid',
    renewalFeeBdt: 1400,
    fineBdt: 2500,
  },
  {
    type: 'tax_token',
    title: 'Road Tax Token',
    bnTitle: 'ট্যাক্স টোকেন',
    docNumber: 'BRTA-TAX-2026-7741',
    expiryDate: '30 Jun 2027',
    status: 'valid',
    renewalFeeBdt: 1600,
    fineBdt: 2000,
  },
  {
    type: 'route_permit',
    title: 'Intercity Route Permit',
    bnTitle: 'রুট পারমিট',
    docNumber: 'RP-BD-INTERCITY-519',
    expiryDate: '12 Sep 2027',
    status: 'valid',
    renewalFeeBdt: 1800,
    fineBdt: 3500,
  },
];

export const DEFAULT_SAVE_STATE: SaveState = {
  playerName: 'Tariq Mahmud',
  companyName: 'Padma Bengal Paribahan',
  companyReputation: 100,
  money: 25000,
  xp: 0,
  driverLevel: 1,
  unlockedBusIds: ['hino_ak1j'],
  selectedBusId: 'hino_ak1j',
  completedMissionIds: [],
  completedRoutes: [],
  visitedDistrictIds: ['dhaka'],
  hiredDrivers: [],
  documents: structuredClone(DEFAULT_BUS_DOCUMENTS),
  totalKmDriven: 0,
  totalPassengersCarried: 0,
  busFuelPercent: 100,
  busConditionPercent: 100,
  settings: {
    graphicsQuality: 'High',
    transmission: 'Automatic',
    steeringSensitivity: 1.0,
    masterVolume: 0.75,
    muted: false,
    showTouchControls: true,
    drivingControlsV2: true,
    codriverEnabled: true,
    codriverVolume: 0.9,
    announcementVolume: 0.95,
    codriverFrequency: 'balanced',
    codriverLanguage: 'bn',
    codriverMicEnabled: true,
    codriverAutoAlerts: true,
  },
};

function mergeDocuments(rawDocs: unknown): BusDocumentRecord[] {
  const byType = new Map<BusDocumentType, BusDocumentRecord>();
  if (Array.isArray(rawDocs)) {
    for (const item of rawDocs) {
      if (item && typeof item === 'object' && 'type' in item) {
        const rec = item as BusDocumentRecord;
        byType.set(rec.type, rec);
      }
    }
  }
  return DEFAULT_BUS_DOCUMENTS.map((def) => {
    const existing = byType.get(def.type);
    return existing ? { ...def, ...existing } : { ...def };
  });
}

export function renewDocumentRecord(doc: BusDocumentRecord): BusDocumentRecord {
  const year = doc.type === 'driving_license' ? 2029 : 2028;
  return {
    ...doc,
    status: 'valid',
    expiryDate: doc.type === 'registration' ? 'Registered · Active' : `15 Nov ${year}`,
  };
}

export function loadSaveState(): SaveState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_SAVE_STATE);
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    const migratedV2 = Boolean(parsed.settings?.drivingControlsV2);
    return {
      ...DEFAULT_SAVE_STATE,
      ...parsed,
      settings: {
        ...DEFAULT_SAVE_STATE.settings,
        ...(parsed.settings ?? {}),
        codriverLanguage: 'bn',
        showTouchControls: migratedV2 ? Boolean(parsed.settings?.showTouchControls ?? true) : true,
        drivingControlsV2: true,
      },
      unlockedBusIds: Array.isArray(parsed.unlockedBusIds) && parsed.unlockedBusIds.length > 0
        ? parsed.unlockedBusIds
        : ['hino_ak1j'],
      completedMissionIds: Array.isArray(parsed.completedMissionIds) ? parsed.completedMissionIds : [],
      completedRoutes: Array.isArray(parsed.completedRoutes) ? parsed.completedRoutes : [],
      visitedDistrictIds: Array.isArray(parsed.visitedDistrictIds) && parsed.visitedDistrictIds.length > 0
        ? parsed.visitedDistrictIds
        : ['dhaka'],
      hiredDrivers: Array.isArray(parsed.hiredDrivers) ? parsed.hiredDrivers : [],
      documents: mergeDocuments(parsed.documents),
    };
  } catch {
    return structuredClone(DEFAULT_SAVE_STATE);
  }
}

export function persistSaveState(state: SaveState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore quota errors in restricted environments
  }
}

export function resetSaveState(): SaveState {
  const fresh = structuredClone(DEFAULT_SAVE_STATE);
  persistSaveState(fresh);
  return fresh;
}

export function calculateLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(xp / 180)) + 1);
}
