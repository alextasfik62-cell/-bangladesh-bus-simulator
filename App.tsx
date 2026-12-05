import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccidentControlsHUD } from './components/AccidentControlsHUD';
import { BangladeshMapModal } from './components/BangladeshMapModal';
import { DrivingHUD } from './components/DrivingHUD';
import {
  ArrivalSummaryModal,
  PauseModal,
  RoadEventModal,
  SettingsModal,
  UnitySourceModal,
} from './components/GameModals';
import { GameViewport } from './components/GameViewport';
import { GarageModal } from './components/GarageModal';
import { PoliceInspectionModal } from './components/PoliceInspectionModal';
import { StoryAndCompanyModal } from './components/StoryAndCompanyModal';
import { TerminalPassengerModal } from './components/TerminalPassengerModal';
import { TitleOverlay } from './components/TitleOverlay';
import { DISTRICT_MAP, DISTRICTS, getRouteDistanceKm } from './data/bangladeshMap';
import { BUS_MAP, BUS_FLEET } from './data/buses';
import { ROAD_EVENTS, STORY_MISSIONS } from './data/missions';
import { AccidentSpeakerRole } from './engine/accidentController';
import { BusAudioEngine } from './engine/audioEngine';
import { BusSimulatorEngine } from './engine/BusSimulatorEngine';
import { buildConnectedRoutePlan } from './engine/roadNetwork';
import {
  BanglaVoiceCodriver,
  VoiceCommandItem,
} from './engine/voiceCodriver';
import {
  calculateLevelFromXp,
  loadSaveState,
  persistSaveState,
  renewDocumentRecord,
  resetSaveState,
} from './services/saveSystem';
import {
  ActiveTripState,
  BusDocumentType,
  BusModel,
  District,
  GameMode,
  PlayMode,
  RoadEventChoice,
  RoadEventDef,
  RoadEventType,
  RobberDifficulty,
  SaveState,
  StoryMission,
  TelemetrySnapshot,
  WeatherType,
} from './types/game';

type ActiveModal =
  | null
  | 'story'
  | 'map'
  | 'garage'
  | 'company'
  | 'settings'
  | 'terminal'
  | 'unity';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  speedKmh: 0,
  rpm: 760,
  maxRpm: 2650,
  gear: 1,
  fuelPercent: 100,
  airPressureBar: 8.6,
  handbrake: false,
  headlights: true,
  leftIndicator: false,
  rightIndicator: false,
  hazardLights: false,
  doorOpen: false,
  clutchPressed: false,
  engineRunning: true,
  steerAngle: 0,
  throttle: 0,
  brake: 0,
  cameraMode: 'chase',
  distanceRemainingKm: 18,
  progress01: 0,
  passengersOnboard: 0,
  maxPassengers: 42,
  fareEarned: 0,
  nearbyTerminal: true,
  nearbyStopName: 'Gabtoli & Sayedabad Central Terminal',
  nearbyPetrolPump: false,
  speedLimitKmh: 85,
  boardingActive: false,
  trafficPositions: [],
  busWorldX: -5.6,
  busWorldZ: 52,
  busHeading: 0,
  frontVehicleDistM: null,
  frontVehicleType: null,
  leftVehicleType: null,
  rightVehicleType: null,
  motorcycleNearby: false,
  upcomingCurveSeverity: 0,
  tollPlazaAheadM: null,
  busStopAheadM: null,
  busStopAheadName: null,
  marketAheadM: null,
  intersectionAheadM: null,
  nearbyParkingBay: null,
  currentRoadType: 'city_road',
  currentRoadName: 'Dhaka City Avenue',
  currentLocationName: 'Dhaka',
  currentEnvironment: 'terminal_market',
  currentEnvironmentLabel: 'Bus Terminal Hub',
  nextTurnHint: 'Follow N1 Highway',
  destinationApproaching: false,
  arrivedAtDestination: false,
  trafficSignalAhead: null,
  gpsPathPoints: [],
  robberAheadM: null,
  robberSeverity: null,
  robberEncounterActive: false,
  policeCheckpointAheadM: null,
  policeCheckpointLocation: null,
  policeCheckpointStage: 'none',
  policeInspectionActive: false,
  policePatrolNearbyM: null,
  policeResponseActive: false,
  busDamagePercent: 0,
  accident: null,
  activeBridgeName: null,
  activeBridgeId: null,
  currentDistrictName: 'Dhaka',
  currentRoadSurface: 'asphalt',
  ferry: null,
  weighStationAheadM: null,
};

export default function App() {
  const [save, setSave] = useState<SaveState>(() => {
    const loaded = loadSaveState();
    if (typeof window !== 'undefined' && 'ontouchstart' in window && !localStorage.getItem('bd_bus_sim_save_v1')) {
      loaded.settings.showTouchControls = true;
    }
    return loaded;
  });

  const [gameMode, setGameMode] = useState<GameMode>('title');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [tripKey, setTripKey] = useState(1);
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [pendingEventModal, setPendingEventModal] = useState<RoadEventDef | null>(null);
  const [pendingCheckpoint, setPendingCheckpoint] = useState<{
    encounterId: string;
    locationLabel: string;
  } | null>(null);
  const [arrivalSummary, setArrivalSummary] = useState<{
    missionReward: number;
    xpEarned: number;
  } | null>(null);
  const [isListening, setIsListening] = useState(false);

  const selectedBus = useMemo(
    () => BUS_MAP[save.selectedBusId] ?? BUS_FLEET[0],
    [save.selectedBusId]
  );

  const [trip, setTrip] = useState<ActiveTripState>(() => {
    const from = DISTRICT_MAP.dhaka ?? DISTRICTS[0];
    const to = DISTRICT_MAP.cumilla ?? DISTRICTS[15];
    const baseFare = Math.round(getRouteDistanceKm(from, to) * from.baseFarePerKm * selectedBus.fareMultiplier);
    const plan = buildConnectedRoutePlan(from, to, 18);
    return {
      playMode: 'career',
      fromDistrict: from,
      toDistrict: to,
      routePathNames: plan.waypointLabels,
      totalDistanceKm: 18,
      distanceRemainingKm: 18,
      progress01: 0,
      passengersOnboard: 0,
      maxPassengers: selectedBus.seats,
      ticketsSold: 0,
      ticketPrice: baseFare,
      fareEarned: 0,
      fuelExpense: 0,
      tollExpense: 450,
      timeOfDay: 8.5,
      weather: 'clear',
      phase: 'at_origin_terminal',
      nextStopName: to.terminalName,
      nextStopDistanceKm: 18,
      activeEvent: null,
      collisionsCount: 0,
      passengerSatisfaction: 100,
    };
  });

  const audioRef = useRef<BusAudioEngine | null>(null);
  if (!audioRef.current) {
    audioRef.current = new BusAudioEngine();
  }
  const engineRef = useRef<BusSimulatorEngine | null>(null);
  const codriverRef = useRef<BanglaVoiceCodriver | null>(null);
  const telemetryRef = useRef<TelemetrySnapshot>(telemetry);
  const tripRef = useRef<ActiveTripState>(trip);

  telemetryRef.current = telemetry;
  tripRef.current = trip;

  // Initialize Offline Voice-Only AI Co-driver
  useEffect(() => {
    const codriver = new BanglaVoiceCodriver(
      undefined,
      (action) => {
        if (action === 'horn') {
          engineRef.current?.triggerAction('horn');
        } else if (action === 'map') {
          setActiveModal('map');
        } else if (action === 'pause') {
          setGameMode('paused');
        }
      },
      (listening) => {
        setIsListening(listening);
      }
    );
    codriverRef.current = codriver;
    return () => {
      codriver.dispose();
      codriverRef.current = null;
    };
  }, []);

  // Persist save changes & sync audio + co-driver settings
  useEffect(() => {
    persistSaveState(save);
    audioRef.current?.setVolume(save.settings.masterVolume, save.settings.muted);
    codriverRef.current?.configure({
      enabled: save.settings.codriverEnabled,
      autoAlerts: save.settings.codriverAutoAlerts,
      volume: save.settings.codriverVolume,
      announcementVolume: save.settings.announcementVolume,
      frequency: save.settings.codriverFrequency,
      language: save.settings.codriverLanguage,
      muted: save.settings.muted,
    });
  }, [save]);

  const handleTriggerMic = useCallback(() => {
    if (!save.settings.codriverEnabled || !save.settings.codriverMicEnabled) return;
    if (isListening) {
      codriverRef.current?.stopListening();
      return;
    }
    codriverRef.current?.startVoiceRecognition(
      () => telemetryRef.current,
      () => tripRef.current
    );
  }, [isListening, save.settings.codriverEnabled, save.settings.codriverMicEnabled]);

  const handleRunVoiceCommand = useCallback((cmd: VoiceCommandItem) => {
    codriverRef.current?.handleCommand(cmd.bnPhrase, telemetryRef.current, tripRef.current);
  }, []);

  // Escape key pause / modal close + V key Voice Co-driver mic shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeModal) {
          setActiveModal(null);
        } else if (pendingEventModal || pendingCheckpoint) {
          // Require resolution on mandatory highway stops
        } else if (gameMode === 'playing') {
          setGameMode('paused');
        } else if (gameMode === 'paused') {
          setGameMode('playing');
        }
      } else if (
        (e.key === 'v' || e.key === 'V') &&
        gameMode === 'playing' &&
        !activeModal &&
        !pendingEventModal &&
        !pendingCheckpoint &&
        save.settings.codriverEnabled &&
        save.settings.codriverMicEnabled
      ) {
        handleTriggerMic();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeModal,
    gameMode,
    pendingEventModal,
    pendingCheckpoint,
    save.settings.codriverEnabled,
    save.settings.codriverMicEnabled,
    handleTriggerMic,
  ]);

  const launchRoute = useCallback(
    (
      from: District,
      to: District,
      distanceKm: number,
      weather: WeatherType,
      timeOfDay: number,
      playMode: PlayMode,
      mission?: StoryMission
    ) => {
      audioRef.current?.init();
      const realDist = getRouteDistanceKm(from, to);
      const farePerTicket = Math.round(realDist * from.baseFarePerKm * selectedBus.fareMultiplier);
      const toll = from.hasMajorBridge || to.hasMajorBridge ? 850 : 400;
      const plan = buildConnectedRoutePlan(from, to, distanceKm);

      const initialPassengers = playMode === 'freedrive' ? Math.round(selectedBus.seats * 0.65) : 0;

      setTrip({
        playMode,
        missionId: mission?.id,
        fromDistrict: from,
        toDistrict: to,
        routePathNames: plan.waypointLabels,
        totalDistanceKm: distanceKm,
        distanceRemainingKm: distanceKm,
        progress01: 0,
        passengersOnboard: initialPassengers,
        maxPassengers: selectedBus.seats,
        ticketsSold: initialPassengers,
        ticketPrice: farePerTicket,
        fareEarned: 0,
        fuelExpense: 0,
        tollExpense: toll,
        timeOfDay,
        weather,
        phase: 'at_origin_terminal',
        nextStopName: to.terminalName,
        nextStopDistanceKm: distanceKm,
        activeEvent: null,
        collisionsCount: 0,
        passengerSatisfaction: 100,
      });
      setArrivalSummary(null);
      setPendingEventModal(null);
      setPendingCheckpoint(null);
      setActiveModal(playMode === 'freedrive' ? null : 'terminal');
      setGameMode('playing');
      setTripKey((k) => k + 1);
      window.setTimeout(() => {
        codriverRef.current?.announceEvent('welcome_aboard');
      }, 900);
    },
    [selectedBus]
  );

  const handleStartCareerDrive = useCallback(() => {
    const from = DISTRICT_MAP.dhaka ?? DISTRICTS[0];
    const to = DISTRICT_MAP.cumilla ?? DISTRICTS[15];
    launchRoute(from, to, 18, 'clear', 8.5, 'career');
  }, [launchRoute]);

  const handleStartMission = useCallback(
    (mission: StoryMission) => {
      const from = DISTRICT_MAP[mission.fromDistrictId] ?? DISTRICTS[0];
      const to = DISTRICT_MAP[mission.toDistrictId] ?? DISTRICTS[15];
      launchRoute(
        from,
        to,
        mission.distanceKm,
        mission.weather,
        mission.timeOfDay,
        'story',
        mission
      );
    },
    [launchRoute]
  );

  const handleBoardPassengers = useCallback(
    (count: number, price: number) => {
      const earned = count * price;
      engineRef.current?.spawnBoardingAnimation(count);
      codriverRef.current?.announceEvent('please_wait_boarding');
      setTrip((prev) => ({
        ...prev,
        passengersOnboard: Math.min(selectedBus.seats, prev.passengersOnboard + count),
        ticketsSold: prev.ticketsSold + count,
        fareEarned: prev.fareEarned + earned,
      }));
    },
    [selectedBus.seats]
  );

  const handleDropPassengers = useCallback(
    (count: number) => {
      engineRef.current?.spawnExitingAnimation(count);
      codriverRef.current?.announceEvent('thank_you_traveling');
      setTrip((prev) => ({
        ...prev,
        passengersOnboard: Math.max(0, prev.passengersOnboard - count),
      }));
    },
    []
  );

  const handleAutoBoardPassenger = useCallback(
    (count: number) => {
      codriverRef.current?.announceEvent('please_wait_boarding');
      setTrip((prev) => {
        const room = Math.max(0, prev.maxPassengers - prev.passengersOnboard);
        const boarded = Math.min(room, count);
        if (boarded <= 0) return prev;
        const stopFare = Math.max(120, Math.round(prev.ticketPrice * 0.45));
        return {
          ...prev,
          passengersOnboard: prev.passengersOnboard + boarded,
          ticketsSold: prev.ticketsSold + boarded,
          fareEarned: prev.fareEarned + boarded * stopFare,
        };
      });
    },
    []
  );

  const handleAutoDropPassenger = useCallback((count: number) => {
    codriverRef.current?.announceEvent('thank_you_traveling');
    setTrip((prev) => ({
      ...prev,
      passengersOnboard: Math.max(0, prev.passengersOnboard - count),
    }));
  }, []);

  const handleParkSuccess = useCallback(
    (zoneName: string, _kind: 'terminal' | 'station' | 'roadside', rewardBdt: number) => {
      codriverRef.current?.announceEvent('parking_bay_reached', zoneName);
      setSave((prev) => {
        const nextXp = prev.xp + 35;
        return {
          ...prev,
          money: prev.money + rewardBdt,
          xp: nextXp,
          driverLevel: calculateLevelFromXp(nextXp),
        };
      });
    },
    []
  );

  const handleRoadEventTrigger = useCallback(() => {
    const mission = trip.missionId ? STORY_MISSIONS.find((m) => m.id === trip.missionId) : null;
    const pool: RoadEventType[] =
      mission?.featuredEvents ?? [
        'traffic_congestion',
        'police_checkpoint',
        'heavy_rain',
        'road_construction',
        'peaceful_procession',
        'security_encounter',
        'festival_traffic',
      ];
    const chosenType = pool[Math.floor(Math.random() * pool.length)];
    const def = ROAD_EVENTS[chosenType];
    if (!def) return;

    setTrip((prev) => {
      let nextWeather = prev.weather;
      if (chosenType === 'heavy_rain') nextWeather = 'monsoon_rain';
      else if (chosenType === 'dense_fog') nextWeather = 'winter_fog';
      return { ...prev, activeEvent: def, weather: nextWeather };
    });

    if (def.requiresStop && def.choices && def.choices.length > 0) {
      setGameMode('paused');
      setPendingEventModal(def);
    } else if (chosenType === 'traffic_congestion' || chosenType === 'festival_traffic') {
      codriverRef.current?.announceEvent('heavy_traffic');
    } else if (chosenType === 'road_construction') {
      codriverRef.current?.announceEvent('road_construction');
    } else if (chosenType === 'heavy_rain' || chosenType === 'dense_fog' || chosenType === 'flooded_road') {
      codriverRef.current?.announceEvent('road_condition');
    } else {
      codriverRef.current?.announceEvent('road_intersection');
    }
  }, [trip.missionId]);

  const handleDispatchPoliceEmergency = useCallback(() => {
    const dispatched = engineRef.current?.dispatchPoliceEmergency();
    if (dispatched) {
      codriverRef.current?.announceEvent('police_dispatched');
    }
  }, []);

  const handleEncounterStop = useCallback(
    (
      kind: 'robber' | 'police_checkpoint',
      severity: RobberDifficulty,
      encounterId: string,
      locationLabel?: string
    ) => {
      setGameMode('paused');
      if (kind === 'police_checkpoint') {
        setPendingCheckpoint({
          encounterId,
          locationLabel: locationLabel ?? 'Highway Police Checkpost',
        });
        codriverRef.current?.speakPoliceOfficer(
          'আসসালামু আলাইকুম, পুলিশ চেকপোস্ট। অনুগ্রহ করে আপনার ড্রাইভিং লাইসেন্স, রেজিস্ট্রেশন, ফিটনেস, ট্যাক্স টোকেন এবং রুট পারমিট দেখান।',
          'info'
        );
        return;
      }

      const base = ROAD_EVENTS.robbery_extortion;
      const extortionCost = severity === 'high' ? -4500 : severity === 'medium' ? -1800 : -500;
      const severityDesc =
        severity === 'high'
          ? 'Armed night highway robbers have blocked the road with burning tires and logs and are demanding ৳4,500.'
          : severity === 'medium'
            ? 'Roadside extortionists have set up drums across the lane and are demanding ৳1,800.'
            : 'Local roadside toll extortionists are waving sticks to stop the bus and demand ৳500.';

      const scaledChoices = (base.choices ?? []).map((c) =>
        c.id === 'pay_extortion'
          ? {
              ...c,
              moneyDelta: extortionCost,
              description: `Pay ৳${Math.abs(extortionCost)} illegal extortion money so the gang moves the barrier without damage.`,
            }
          : c
      );

      setPendingEventModal({
        ...base,
        description: severityDesc,
        choices: scaledChoices,
      });
      codriverRef.current?.announceEvent('robber_ambush_close');
    },
    []
  );

  const handleCompletePoliceInspection = useCallback(
    (result: { passed: boolean; fineBdt: number; expiredOrMissingTypes: BusDocumentType[] }) => {
      setPendingCheckpoint(null);
      setGameMode('playing');
      engineRef.current?.completePoliceInspection();

      if (result.passed) {
        setSave((prev) => {
          const nextXp = prev.xp + 60;
          return {
            ...prev,
            xp: nextXp,
            driverLevel: calculateLevelFromXp(nextXp),
          };
        });
        setTrip((prev) => ({
          ...prev,
          passengerSatisfaction: Math.min(100, prev.passengerSatisfaction + 4),
        }));
      } else {
        setSave((prev) => ({
          ...prev,
          money: Math.max(0, prev.money - result.fineBdt),
        }));
        setTrip((prev) => ({
          ...prev,
          fuelExpense: prev.fuelExpense + result.fineBdt,
          passengerSatisfaction: Math.max(25, prev.passengerSatisfaction - 5),
        }));
      }
    },
    []
  );

  const handleCheckpointSkipped = useCallback((_locationLabel: string, fineBdt: number) => {
    codriverRef.current?.speakPoliceOfficer(
      'আপনি পুলিশ চেকপোস্টে না থামিয়ে গাড়ি চালিয়ে গেছেন! নিয়ম ভঙ্গের কারণে ই-চালান জরিমানা করা হয়েছে।',
      'alert'
    );
    setSave((prev) => ({
      ...prev,
      money: Math.max(0, prev.money - fineBdt),
    }));
    setTrip((prev) => ({
      ...prev,
      fuelExpense: prev.fuelExpense + fineBdt,
      passengerSatisfaction: Math.max(25, prev.passengerSatisfaction - 6),
    }));
  }, []);

  const handleEncounterResolved = useCallback(
    (
      outcome: 'avoided' | 'escaped' | 'police_cleared' | 'checkpoint_passed',
      _severity: RobberDifficulty,
      hitBarrier: boolean
    ) => {
      if (outcome === 'avoided' || outcome === 'escaped') {
        codriverRef.current?.announceEvent('robber_escaped');
        if (!hitBarrier) {
          setSave((prev) => {
            const nextXp = prev.xp + 25;
            return {
              ...prev,
              xp: nextXp,
              driverLevel: calculateLevelFromXp(nextXp),
            };
          });
          setTrip((prev) => ({
            ...prev,
            passengerSatisfaction: Math.min(100, prev.passengerSatisfaction + 4),
          }));
        } else {
          setTrip((prev) => ({
            ...prev,
            passengerSatisfaction: Math.max(20, prev.passengerSatisfaction - 4),
          }));
        }
      } else if (outcome === 'police_cleared') {
        codriverRef.current?.announceEvent('police_cleared');
        setSave((prev) => {
          const nextXp = prev.xp + 45;
          return {
            ...prev,
            money: prev.money + 1200,
            xp: nextXp,
            driverLevel: calculateLevelFromXp(nextXp),
          };
        });
        setTrip((prev) => ({
          ...prev,
          passengerSatisfaction: Math.min(100, prev.passengerSatisfaction + 6),
        }));
      } else if (outcome === 'checkpoint_passed') {
        codriverRef.current?.announceEvent('thank_you_traveling');
      }
    },
    []
  );

  const handleResolveEventChoice = useCallback(
    (choice: RoadEventChoice) => {
      const eventType = pendingEventModal?.type;
      setPendingEventModal(null);
      setGameMode('playing');

      if (eventType === 'robbery_extortion') {
        if (choice.id === 'call_police_999') {
          engineRef.current?.resolveActiveEncounter('police_cleared');
          codriverRef.current?.announceEvent('police_dispatched');
        } else if (choice.id === 'refuse_escape') {
          engineRef.current?.resolveActiveEncounter('escaped');
          codriverRef.current?.announceEvent('robber_escaped');
        } else {
          engineRef.current?.resolveActiveEncounter('paid');
          codriverRef.current?.announceEvent('thank_you_traveling');
        }
      } else {
        codriverRef.current?.announceEvent('thank_you_traveling');
      }

      if (choice.id === 'pay_extortion' && choice.moneyDelta < 0) {
        setSave((prev) => ({
          ...prev,
          money: Math.max(0, prev.money + choice.moneyDelta),
        }));
      }

      setTrip((prev) => ({
        ...prev,
        fareEarned: prev.fareEarned + Math.max(0, choice.moneyDelta),
        fuelExpense: prev.fuelExpense + (choice.moneyDelta < 0 ? Math.abs(choice.moneyDelta) : 0),
        passengerSatisfaction: Math.min(100, prev.passengerSatisfaction + choice.safetyBonus),
        activeEvent: null,
      }));
    },
    [pendingEventModal?.type]
  );

  const handleArriveDestination = useCallback(() => {
    setGameMode('paused');
    codriverRef.current?.announceEvent('thank_you_traveling');
    const mission = trip.missionId ? STORY_MISSIONS.find((m) => m.id === trip.missionId) : null;
    const missionReward = mission ? mission.rewardMoney : Math.round(trip.totalDistanceKm * 280);
    const fuelCost = Math.round(trip.totalDistanceKm * selectedBus.fuelConsumptionPerKm * 109);
    const xpEarned = mission ? mission.xpReward : Math.round(trip.totalDistanceKm * 12 + trip.passengersOnboard * 4);
    const netMoney = trip.fareEarned + missionReward - fuelCost - trip.tollExpense;

    setTrip((prev) => ({ ...prev, fuelExpense: prev.fuelExpense + fuelCost, phase: 'arrived_destination' }));
    setArrivalSummary({ missionReward, xpEarned });

    setSave((prev) => {
      const nextXp = prev.xp + xpEarned;
      const routeKey = `${trip.fromDistrict.id}-${trip.toDistrict.id}`;
      // Occasionally mark a periodic permit/tax/fitness due for renewal after completed journeys
      let updatedDocs = prev.documents;
      if (prev.completedRoutes.length >= 1 && Math.random() < 0.35) {
        const expirableTypes: BusDocumentType[] = ['fitness', 'tax_token', 'route_permit'];
        const targetType = expirableTypes[Math.floor(Math.random() * expirableTypes.length)];
        updatedDocs = prev.documents.map((d) =>
          d.type === targetType && d.status === 'valid'
            ? { ...d, status: 'expired' as const, expiryDate: 'Expired · Renew Due' }
            : d
        );
      }

      return {
        ...prev,
        money: Math.max(0, prev.money + netMoney),
        xp: nextXp,
        driverLevel: calculateLevelFromXp(nextXp),
        completedMissionIds:
          mission && !prev.completedMissionIds.includes(mission.id)
            ? [...prev.completedMissionIds, mission.id]
            : prev.completedMissionIds,
        completedRoutes: prev.completedRoutes.includes(routeKey)
          ? prev.completedRoutes
          : [...prev.completedRoutes, routeKey],
        visitedDistrictIds: prev.visitedDistrictIds.includes(trip.toDistrict.id)
          ? prev.visitedDistrictIds
          : [...prev.visitedDistrictIds, trip.toDistrict.id],
        documents: updatedDocs,
        totalKmDriven: prev.totalKmDriven + trip.totalDistanceKm,
        totalPassengersCarried: prev.totalPassengersCarried + trip.passengersOnboard,
        busFuelPercent: telemetry.fuelPercent,
      };
    });
  }, [trip, selectedBus.fuelConsumptionPerKm, telemetry.fuelPercent]);

  const handleCollision = useCallback(() => {
    setTrip((prev) => ({
      ...prev,
      collisionsCount: prev.collisionsCount + 1,
      passengerSatisfaction: Math.max(20, prev.passengerSatisfaction - 6),
    }));
    setSave((prev) => ({
      ...prev,
      busConditionPercent: Math.max(25, prev.busConditionPercent - 4),
    }));
  }, []);

  const handleAccidentSpeak = useCallback(
    (role: AccidentSpeakerRole, bnText: string, interrupt?: boolean) => {
      codriverRef.current?.speakBanglaCharacter(role, bnText, interrupt);
    },
    []
  );

  const handleAccidentOutcome = useCallback(
    (outcome: {
      moneyDelta: number;
      reputationDelta: number;
      conditionDelta: number;
      satisfactionDelta: number;
      passengersExited: number;
      label: string;
    }) => {
      setSave((prev) => ({
        ...prev,
        money: Math.max(0, prev.money + outcome.moneyDelta),
        companyReputation: Math.max(10, Math.min(100, prev.companyReputation + outcome.reputationDelta)),
        busConditionPercent: Math.max(15, Math.min(100, prev.busConditionPercent + outcome.conditionDelta)),
      }));
      setTrip((prev) => ({
        ...prev,
        fuelExpense: prev.fuelExpense + Math.max(0, -outcome.moneyDelta),
        passengersOnboard: Math.max(0, prev.passengersOnboard - outcome.passengersExited),
        passengerSatisfaction: Math.max(
          15,
          Math.min(100, prev.passengerSatisfaction + outcome.satisfactionDelta)
        ),
      }));
    },
    []
  );

  const handleBuyBus = useCallback(
    (bus: BusModel) => {
      if (save.money < bus.price || save.unlockedBusIds.includes(bus.id)) return;
      setSave((prev) => ({
        ...prev,
        money: prev.money - bus.price,
        unlockedBusIds: [...prev.unlockedBusIds, bus.id],
        selectedBusId: bus.id,
      }));
    },
    [save.money, save.unlockedBusIds]
  );

  const handleNextDistrictRoute = useCallback(() => {
    const currTo = trip.toDistrict;
    const neighborId = currTo.neighbors[0] ?? 'dhaka';
    const nextTo = DISTRICT_MAP[neighborId] ?? DISTRICTS[0];
    const dist = Math.max(15, Math.round(getRouteDistanceKm(currTo, nextTo) * 0.16));
    launchRoute(currTo, nextTo, dist, 'clear', 10.5, 'career');
  }, [trip.toDistrict, launchRoute]);

  const handleRefuelStop = useCallback(() => {
    if (save.money < 1500) return;
    engineRef.current?.triggerAction('refuel');
    setSave((prev) => ({ ...prev, money: prev.money - 1500, busFuelPercent: 100 }));
  }, [save.money]);

  const handleBoardFerry = useCallback(() => {
    const res = engineRef.current?.boardFerry();
    if (!res?.ok) return;
    setSave((prev) => ({
      ...prev,
      money: Math.max(0, prev.money - res.ticketCost),
    }));
    setTrip((prev) => ({
      ...prev,
      tollExpense: prev.tollExpense + res.ticketCost,
    }));
  }, []);

  const handleSkipFerry = useCallback(() => {
    engineRef.current?.skipFerry();
  }, []);

  const effectiveEngineMode: GameMode =
    activeModal || pendingEventModal || pendingCheckpoint || arrivalSummary ? 'paused' : gameMode;

  const handleTelemetry = useCallback(
    (snap: TelemetrySnapshot) => {
      telemetryRef.current = snap;
      setTelemetry(snap);
      if (effectiveEngineMode === 'playing') {
        codriverRef.current?.evaluateRealTimeTelemetry(snap, tripRef.current);
      }
    },
    [effectiveEngineMode]
  );

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#0b1015]">
      {/* Persistent 3D World Viewport */}
      <GameViewport
        bus={selectedBus}
        fromDistrict={trip.fromDistrict}
        toDistrict={trip.toDistrict}
        distanceKm={trip.totalDistanceKm}
        fuelPercent={save.busFuelPercent}
        tripKey={tripKey}
        gameMode={effectiveEngineMode}
        weather={trip.weather}
        timeOfDay={trip.timeOfDay}
        graphicsQuality={save.settings.graphicsQuality}
        transmission={save.settings.transmission}
        steeringSensitivity={save.settings.steeringSensitivity}
        activeEvent={trip.activeEvent?.type ?? null}
        passengersOnboard={trip.passengersOnboard}
        fareEarned={trip.fareEarned}
        audio={audioRef.current}
        engineRef={engineRef}
        onTelemetry={handleTelemetry}
        onCollision={handleCollision}
        onArriveDestination={handleArriveDestination}
        onReachRoadEventTrigger={handleRoadEventTrigger}
        onAutoBoardPassenger={handleAutoBoardPassenger}
        onAutoDropPassenger={handleAutoDropPassenger}
        onParkSuccess={handleParkSuccess}
        onEncounterStop={handleEncounterStop}
        onEncounterResolved={handleEncounterResolved}
        onCheckpointSkipped={handleCheckpointSkipped}
        onAccidentSpeak={handleAccidentSpeak}
        onAccidentOutcome={handleAccidentOutcome}
      />

      {/* Title Screen */}
      {gameMode === 'title' && !activeModal && (
        <TitleOverlay
          save={save}
          selectedBus={selectedBus}
          onStartCareerDrive={handleStartCareerDrive}
          onOpenModal={(m) => setActiveModal(m)}
        />
      )}

      {/* Active Driving HUD */}
      {gameMode === 'playing' && (
        <DrivingHUD
          telemetry={telemetry}
          trip={trip}
          transmission={save.settings.transmission}
          muted={save.settings.muted}
          showTouchControls={save.settings.showTouchControls}
          codriverEnabled={save.settings.codriverEnabled}
          codriverLanguage={save.settings.codriverLanguage}
          codriverMicEnabled={save.settings.codriverMicEnabled}
          isListening={isListening}
          engineRef={engineRef}
          onOpenTerminal={() => setActiveModal('terminal')}
          onOpenMap={() => setActiveModal('map')}
          onToggleMute={() =>
            setSave((prev) => ({
              ...prev,
              settings: { ...prev.settings, muted: !prev.settings.muted },
            }))
          }
          onPause={() => setGameMode('paused')}
          onRefuelStop={handleRefuelStop}
          onDispatchPolice={handleDispatchPoliceEmergency}
          onTriggerMic={handleTriggerMic}
          onRunVoiceCommand={handleRunVoiceCommand}
          onBoardFerry={handleBoardFerry}
          onSkipFerry={handleSkipFerry}
        />
      )}

      {/* Interactive Road Accident, Driver Exit & Crowd Controls */}
      {gameMode === 'playing' &&
        !activeModal &&
        !pendingEventModal &&
        !pendingCheckpoint &&
        !arrivalSummary &&
        telemetry.accident?.active && (
          <AccidentControlsHUD
            accident={telemetry.accident}
            onAction={(action) => engineRef.current?.performAccidentAction(action)}
          />
        )}

      {/* Pause Modal */}
      {gameMode === 'paused' &&
        !activeModal &&
        !pendingEventModal &&
        !pendingCheckpoint &&
        !arrivalSummary && (
        <PauseModal
          onResume={() => setGameMode('playing')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenMap={() => setActiveModal('map')}
          onQuitToTitle={() => setGameMode('title')}
        />
      )}

      {/* Interactive Gameplay Modals */}
      {activeModal === 'map' && (
        <BangladeshMapModal
          currentOriginId={trip.fromDistrict.id}
          currentDestId={trip.toDistrict.id}
          visitedDistrictIds={save.visitedDistrictIds}
          onClose={() => setActiveModal(null)}
          onStartRoute={(from, to, km, weather, hour, mode) =>
            launchRoute(from, to, km, weather, hour, mode)
          }
        />
      )}

      {activeModal === 'garage' && (
        <GarageModal
          save={save}
          onClose={() => setActiveModal(null)}
          onSelectBus={(busId) => {
            setSave((prev) => ({ ...prev, selectedBusId: busId }));
          }}
          onBuyBus={handleBuyBus}
          onRepairAndRefuel={() => {
            if (save.money < 1800) return;
            setSave((prev) => ({
              ...prev,
              money: prev.money - 1800,
              busFuelPercent: 100,
              busConditionPercent: 100,
            }));
            engineRef.current?.triggerAction('refuel');
            engineRef.current?.repairBusVisualDamage();
          }}
          onRenewDocument={(docType) => {
            setSave((prev) => {
              const target = prev.documents.find((d) => d.type === docType);
              if (!target || target.status === 'valid' || prev.money < target.renewalFeeBdt) {
                return prev;
              }
              return {
                ...prev,
                money: prev.money - target.renewalFeeBdt,
                documents: prev.documents.map((d) =>
                  d.type === docType ? renewDocumentRecord(d) : d
                ),
              };
            });
          }}
          onRenewAllDocuments={() => {
            setSave((prev) => {
              const totalCost = prev.documents
                .filter((d) => d.status !== 'valid')
                .reduce((s, d) => s + d.renewalFeeBdt, 0);
              if (totalCost <= 0 || prev.money < totalCost) return prev;
              return {
                ...prev,
                money: prev.money - totalCost,
                documents: prev.documents.map((d) =>
                  d.status !== 'valid' ? renewDocumentRecord(d) : d
                ),
              };
            });
          }}
        />
      )}

      {(activeModal === 'story' || activeModal === 'company') && (
        <StoryAndCompanyModal
          initialTab={activeModal}
          save={save}
          onClose={() => setActiveModal(null)}
          onStartMission={handleStartMission}
          onRenameCompany={(name) => {
            setSave((prev) => ({ ...prev, companyName: name }));
          }}
          onHireDriver={(driverName, busId, routeLabel) => {
            if (save.money < 12000) return;
            setSave((prev) => ({
              ...prev,
              money: prev.money - 12000,
              hiredDrivers: [
                ...prev.hiredDrivers,
                {
                  id: `${Date.now()}`,
                  name: driverName,
                  busId,
                  routeLabel,
                  dailyIncome: 3200,
                  experience: 4,
                },
              ],
            }));
          }}
          onCollectFleetIncome={() => {
            const total = save.hiredDrivers.reduce((s, d) => s + d.dailyIncome, 0);
            if (total <= 0) return;
            setSave((prev) => ({ ...prev, money: prev.money + total }));
          }}
        />
      )}

      {activeModal === 'terminal' && (
        <TerminalPassengerModal
          trip={trip}
          bus={selectedBus}
          doorOpen={telemetry.doorOpen}
          nearbyStopName={telemetry.nearbyStopName}
          onToggleDoor={() => engineRef.current?.triggerAction('door')}
          onBoardPassengers={handleBoardPassengers}
          onDropPassengers={handleDropPassengers}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          settings={save.settings}
          onUpdate={(partial) =>
            setSave((prev) => ({
              ...prev,
              settings: { ...prev.settings, ...partial },
            }))
          }
          onResetSave={() => {
            setSave(resetSaveState());
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'unity' && <UnitySourceModal onClose={() => setActiveModal(null)} />}

      {pendingEventModal && (
        <RoadEventModal event={pendingEventModal} onResolve={handleResolveEventChoice} />
      )}

      {pendingCheckpoint && (
        <PoliceInspectionModal
          locationLabel={pendingCheckpoint.locationLabel}
          bus={selectedBus}
          documents={save.documents}
          playerMoney={save.money}
          onSpeakOfficer={(bnText, urgency) =>
            codriverRef.current?.speakPoliceOfficer(bnText, urgency)
          }
          onComplete={handleCompletePoliceInspection}
        />
      )}

      {arrivalSummary && (
        <ArrivalSummaryModal
          trip={trip}
          missionReward={arrivalSummary.missionReward}
          xpEarned={arrivalSummary.xpEarned}
          onContinueCareer={handleNextDistrictRoute}
          onReturnTitle={() => {
            setArrivalSummary(null);
            setGameMode('title');
          }}
        />
      )}
    </div>
  );
}
