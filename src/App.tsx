import { useCallback, useEffect, useRef, useState } from 'react';
import type { ElevationProfileData } from './components/ElevationProfile';
import { GamepadModal } from './components/GamepadModal';
import { GarageModal } from './components/GarageModal';
import { HudOverlay, SPEED_ARC_LENGTH, type HudDomRefs } from './components/HudOverlay';
import { PhotoModeOverlay } from './components/PhotoModeOverlay';
import { RecordsModal } from './components/RecordsModal';
import { SettingsModal } from './components/SettingsModal';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay } from './components/TitleOverlay';
import type { TrailMinimapData } from './components/TrailMinimap';
import { loadBikeCustomization, saveBikeCustomization } from './game/bikes';
import { loadGamepadSettings, persistGamepadSettings } from './game/gamepad';
import {
  activateFocusedControl,
  adjustFocusedRange,
  clearPadNavMode,
  ensureInitialFocus,
  navigateFocus,
} from './game/gamepadUiNav';
import {
  evaluateChallengesForRun,
  loadCompletedChallenges,
  recordTrackHistoryEntry,
  saveBestCupRecord,
  saveCompletedChallenges,
  TRACK_CHALLENGES,
} from './game/progression';
import { DownhillGameEngine } from './game/scene';
import { loadGraphicsSettings, saveGraphicsSettings } from './game/settings';
import { formatDelta, formatTime, TRACK_CONFIGS } from './game/tracks';
import type {
  BikeCustomization,
  CameraViewMode,
  CupState,
  GameMode,
  GamePhase,
  GamepadSettings,
  GamepadStatus,
  GhostSample,
  GraphicsSettings,
  InputState,
  LiveHudState,
  RunSnapshot,
  SavedTrackRecord,
  SurfaceType,
  ToastMessage,
  TrackId,
  WeatherMode,
} from './game/types';

const TRACK_IDS: TrackId[] = ['pins'];

function readTrackRecord(trackId: TrackId): SavedTrackRecord | null {
  try {
    const raw = window.localStorage.getItem(`crete_record_v2_${trackId}`);
    if (raw) {
      const parsed = JSON.parse(raw) as SavedTrackRecord;
      if (parsed && Number.isFinite(parsed.bestTime) && parsed.bestTime > 0) {
        return parsed;
      }
    }
    const legacy = window.localStorage.getItem(`crete_best_${trackId}`);
    if (legacy) {
      const val = Number(legacy);
      if (Number.isFinite(val) && val > 0) {
        return { bestTime: val, bestScore: 0, splits: [], ghost: [] };
      }
    }
    return null;
  } catch {
    return null;
  }
}

function writeTrackRecord(trackId: TrackId, record: SavedTrackRecord): boolean {
  try {
    window.localStorage.setItem(`crete_record_v2_${trackId}`, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

function readAllBestTimes(): Record<TrackId, number | null> {
  return {
    pins: readTrackRecord('pins')?.bestTime ?? null,
  };
}

const SURFACE_LABELS: Record<SurfaceType, string> = {
  trail: 'Terre',
  mud: 'Boue',
  roots: 'Racines',
  grass: 'Herbe',
  rock: 'Roche',
  bridge: 'Pont',
  ramp: 'Rampe',
  water: 'Eau',
};

function updateElevationDot(
  el: SVGCircleElement | null,
  frac: number,
  data: ElevationProfileData | null,
): void {
  if (!el || !data || data.elevations.length === 0) return;
  const clamped = Math.max(0, Math.min(1, frac));
  const elevs = data.elevations;
  const minE = Math.min(...elevs);
  const maxE = Math.max(...elevs, minE + 1);
  const idx = Math.max(0, Math.min(elevs.length - 1, Math.round(clamped * (elevs.length - 1))));
  const cx = 5 + clamped * 178;
  const cy = 5 + (1 - (elevs[idx] - minE) / (maxE - minE)) * 24;
  el.setAttribute('cx', cx.toFixed(1));
  el.setAttribute('cy', cy.toFixed(1));
}

function updateMinimapDot(
  el: SVGCircleElement | null,
  frac: number,
  data: TrailMinimapData | null,
): void {
  if (!el || !data || data.points.length < 2) return;
  const clamped = Math.max(0, Math.min(1, frac));
  const scaled = clamped * (data.points.length - 1);
  const idx = Math.min(data.points.length - 2, Math.floor(scaled));
  const t = scaled - idx;
  const a = data.points[idx];
  const b = data.points[idx + 1];
  const cx = a.x + (b.x - a.x) * t;
  const cy = a.y + (b.y - a.y) * t;
  el.setAttribute('cx', cx.toFixed(1));
  el.setAttribute('cy', cy.toFixed(1));
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DownhillGameEngine | null>(null);
  const toastTimerRef = useRef<number>(0);

  const timerRef = useRef<HTMLSpanElement | null>(null);
  const speedRef = useRef<HTMLSpanElement | null>(null);
  const speedArcRef = useRef<SVGPathElement | null>(null);
  const scoreRef = useRef<HTMLSpanElement | null>(null);
  const comboRef = useRef<HTMLSpanElement | null>(null);
  const comboWrapRef = useRef<HTMLDivElement | null>(null);
  const comboBarRef = useRef<HTMLDivElement | null>(null);
  const activeTrickRef = useRef<HTMLDivElement | null>(null);
  const trickFeedRef = useRef<HTMLDivElement | null>(null);
  const splitRef = useRef<HTMLSpanElement | null>(null);
  const surfaceRef = useRef<HTMLSpanElement | null>(null);
  const staminaBarRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const distanceRef = useRef<HTMLSpanElement | null>(null);
  const riderDotRef = useRef<SVGCircleElement | null>(null);
  const ghostDotRef = useRef<SVGCircleElement | null>(null);
  const minimapRiderDotRef = useRef<SVGCircleElement | null>(null);
  const minimapGhostDotRef = useRef<SVGCircleElement | null>(null);
  const forkHintRef = useRef<HTMLDivElement | null>(null);
  const jumpCueRef = useRef<HTMLDivElement | null>(null);
  const tutorialHintRef = useRef<HTMLDivElement | null>(null);
  const dropletsRef = useRef<HTMLDivElement | null>(null);

  const hudRefs: HudDomRefs = {
    timerRef,
    speedRef,
    speedArcRef,
    scoreRef,
    comboRef,
    comboWrapRef,
    comboBarRef,
    activeTrickRef,
    trickFeedRef,
    splitRef,
    surfaceRef,
    staminaBarRef,
    progressBarRef,
    distanceRef,
    riderDotRef,
    ghostDotRef,
    minimapRiderDotRef,
    minimapGhostDotRef,
    forkHintRef,
    jumpCueRef,
    tutorialHintRef,
    dropletsRef,
  };

  const [phase, setPhase] = useState<GamePhase>('title');
  const [selectedTrack, setSelectedTrack] = useState<TrackId>('pins');
  const [gameMode, setGameMode] = useState<GameMode>('race');
  const [bestTimes, setBestTimes] = useState<Record<TrackId, number | null>>(readAllBestTimes);
  const [crashes, setCrashes] = useState(0);
  const [checkpointIndex, setCheckpointIndex] = useState(0);
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('tps');
  const [weather, setWeather] = useState<WeatherMode>('clear');
  const [muted, setMuted] = useState(false);
  const [snapshot, setSnapshot] = useState<RunSnapshot | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [contextError, setContextError] = useState(false);
  const [elevationData, setElevationData] = useState<ElevationProfileData | null>(null);
  const [minimapData, setMinimapData] = useState<TrailMinimapData | null>(null);

  const [bikeCustom, setBikeCustom] = useState<BikeCustomization>(loadBikeCustomization);
  const [gamepadSettings, setGamepadSettings] = useState<GamepadSettings>(loadGamepadSettings);
  const [graphicsSettings, setGraphicsSettings] = useState<GraphicsSettings>(loadGraphicsSettings);
  const [completedChallenges, setCompletedChallenges] = useState<string[]>(loadCompletedChallenges);
  const [gamepadStatus, setGamepadStatus] = useState<GamepadStatus>({
    connected: false,
    name: '',
    profile: 'xbox',
    index: -1,
  });
  const [garageOpen, setGarageOpen] = useState(false);
  const [gamepadOpen, setGamepadOpen] = useState(false);
  const [recordsOpen, setRecordsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [photoMode, setPhotoMode] = useState(false);
  const [cupState, setCupState] = useState<CupState | null>(null);
  const [cupIsNewBest, setCupIsNewBest] = useState(false);

  const modalAnyOpenRef = useRef(false);
  const photoModeRef = useRef(false);
  const phaseRef = useRef<GamePhase>('title');
  const selectedTrackRef = useRef<TrackId>('pins');
  const bikeCategoryRef = useRef<BikeCustomization['category']>(bikeCustom.category);
  const completedChallengesRef = useRef<string[]>(completedChallenges);
  const elevationDataRef = useRef<ElevationProfileData | null>(null);
  const minimapDataRef = useRef<TrailMinimapData | null>(null);
  const cupStateRef = useRef<CupState | null>(null);

  useEffect(() => {
    const anyModal = garageOpen || gamepadOpen || recordsOpen || settingsOpen;
    modalAnyOpenRef.current = anyModal;
    engineRef.current?.setModalOpen(anyModal);
    engineRef.current?.setGarageMode(garageOpen);
    if (!gamepadOpen) {
      engineRef.current?.setGamepadRebinding(false);
    }
    if (gamepadStatus.connected && (anyModal || phase !== 'playing')) {
      const id = window.requestAnimationFrame(() => ensureInitialFocus());
      return () => window.cancelAnimationFrame(id);
    }
  }, [garageOpen, gamepadOpen, recordsOpen, settingsOpen, gamepadStatus.connected, phase]);

  useEffect(() => {
    const onPointerDown = () => clearPadNavMode();
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    return () => window.removeEventListener('pointerdown', onPointerDown);
  }, []);

  useEffect(() => {
    photoModeRef.current = photoMode;
  }, [photoMode]);

  useEffect(() => {
    phaseRef.current = phase;
    if (phase !== 'paused' && photoModeRef.current) {
      setPhotoMode(false);
      engineRef.current?.setPhotoMode(false);
    }
  }, [phase]);

  useEffect(() => {
    selectedTrackRef.current = selectedTrack;
  }, [selectedTrack]);

  useEffect(() => {
    bikeCategoryRef.current = bikeCustom.category;
  }, [bikeCustom.category]);

  useEffect(() => {
    completedChallengesRef.current = completedChallenges;
  }, [completedChallenges]);

  useEffect(() => {
    elevationDataRef.current = elevationData;
  }, [elevationData]);

  useEffect(() => {
    minimapDataRef.current = minimapData;
  }, [minimapData]);

  useEffect(() => {
    cupStateRef.current = cupState;
  }, [cupState]);

  const handleHudUpdate = useCallback((hud: LiveHudState) => {
    if (timerRef.current) timerRef.current.textContent = formatTime(hud.elapsedTime);
    if (speedRef.current) speedRef.current.textContent = String(hud.speedKmh);
    if (speedArcRef.current) {
      const ratio = Math.max(0, Math.min(1, hud.speedKmh / 110));
      speedArcRef.current.setAttribute(
        'stroke-dashoffset',
        String((SPEED_ARC_LENGTH * (1 - ratio)).toFixed(2)),
      );
      speedArcRef.current.setAttribute('stroke-opacity', hud.speedKmh > 0 ? '1' : '0');
    }
    if (activeTrickRef.current) {
      activeTrickRef.current.textContent = hud.activeTrickLine ?? '';
    }
    if (trickFeedRef.current) {
      const items = hud.trickFeed ?? [];
      const nodes = items.map((it) => {
        const row = document.createElement('div');
        row.style.opacity = String(Math.max(0, Math.min(1, 1 - it.age / 3.6)).toFixed(2));
        const label = document.createElement('span');
        label.className = 'text-[#F6F1E7]';
        label.textContent = it.label;
        const pts = document.createElement('span');
        pts.className = 'text-[#45B8FF] ml-1.5';
        pts.textContent = String(it.points);
        row.append(label, pts);
        return row;
      });
      trickFeedRef.current.replaceChildren(...nodes);
    }
    if (scoreRef.current) scoreRef.current.textContent = String(hud.score);
    if (staminaBarRef.current) {
      staminaBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, hud.stamina))})`;
    }
    if (progressBarRef.current) {
      progressBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, hud.progress))})`;
    }
    if (distanceRef.current) distanceRef.current.textContent = String(hud.distance);
    if (surfaceRef.current) {
      surfaceRef.current.textContent = SURFACE_LABELS[hud.surface];
    }
    if (comboWrapRef.current && comboRef.current && comboBarRef.current) {
      if (hud.flowCombo > 0) {
        comboWrapRef.current.classList.remove('hidden');
        comboWrapRef.current.classList.add('flex');
        comboRef.current.textContent = `FLOW ×${hud.flowCombo}`;
        comboBarRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, hud.flowProgress))})`;
      } else {
        comboWrapRef.current.classList.add('hidden');
        comboWrapRef.current.classList.remove('flex');
      }
    }
    if (splitRef.current) {
      if (hud.splitVisible && hud.splitDelta !== null) {
        splitRef.current.classList.remove('hidden');
        splitRef.current.textContent = formatDelta(hud.splitDelta);
        splitRef.current.style.color = hud.splitDelta <= 0 ? '#7ED99D' : '#FF9D7A';
      } else {
        splitRef.current.classList.add('hidden');
      }
    }

    const elevData = elevationDataRef.current;
    const mmData = minimapDataRef.current;
    updateElevationDot(riderDotRef.current, hud.progress, elevData);
    updateMinimapDot(minimapRiderDotRef.current, hud.progress, mmData);
    if (ghostDotRef.current) {
      if (hud.ghostProgress !== null && elevData) {
        updateElevationDot(ghostDotRef.current, hud.ghostProgress, elevData);
        ghostDotRef.current.setAttribute('opacity', '0.95');
      } else {
        ghostDotRef.current.setAttribute('opacity', '0');
      }
    }
    if (minimapGhostDotRef.current) {
      if (hud.ghostProgress !== null && mmData) {
        updateMinimapDot(minimapGhostDotRef.current, hud.ghostProgress, mmData);
        minimapGhostDotRef.current.setAttribute('opacity', '0.9');
      } else {
        minimapGhostDotRef.current.setAttribute('opacity', '0');
      }
    }

    if (forkHintRef.current) {
      if (hud.forkHint) {
        forkHintRef.current.textContent = hud.forkHint;
        forkHintRef.current.classList.remove('hidden');
      } else {
        forkHintRef.current.classList.add('hidden');
      }
    }

    if (jumpCueRef.current) {
      if (hud.jumpCue) {
        jumpCueRef.current.textContent = hud.jumpCue.label;
        jumpCueRef.current.style.color = hud.jumpCue.ok ? '#9CD4B2' : '#FFB36B';
        jumpCueRef.current.classList.remove('hidden');
      } else {
        jumpCueRef.current.classList.add('hidden');
      }
    }

    if (tutorialHintRef.current) {
      if (hud.tutorialHint) {
        tutorialHintRef.current.textContent = hud.tutorialHint;
        tutorialHintRef.current.classList.remove('hidden');
      } else {
        tutorialHintRef.current.classList.add('hidden');
      }
    }

    if (dropletsRef.current) {
      const opacity = hud.cameraMode === 'fps' && hud.wetness > 0.05 ? Math.min(0.9, hud.wetness * 0.9) : 0;
      dropletsRef.current.style.opacity = opacity.toFixed(2);
    }
  }, []);

  const showToast = useCallback((msg: ToastMessage) => {
    setToast(msg);
    window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((curr) => (curr?.id === msg.id ? null : curr));
    }, 1500);
  }, []);

  const handleSelectAndStart = useCallback((trackId: TrackId) => {
    setSelectedTrack(trackId);
    setSnapshot(null);
    setPhotoMode(false);
    engineRef.current?.loadTrack(trackId);
    setElevationData(engineRef.current?.getTrackElevationsSample(42) ?? null);
    engineRef.current?.startRun();
  }, []);

  useEffect(() => {
    document.body.dataset.state = 'title';
    const mount = canvasMountRef.current;
    if (!mount) return;

    const params = new URLSearchParams(window.location.search);
    const paramTrack = params.get('track') as TrackId | null;
    const initialTrack: TrackId =
      paramTrack && TRACK_IDS.includes(paramTrack) ? paramTrack : 'pins';
    setSelectedTrack(initialTrack);

    const engine = new DownhillGameEngine(
      mount,
      initialTrack,
      loadBikeCustomization(),
      loadGamepadSettings(),
      {
        onPhaseChange: (nextPhase) => setPhase(nextPhase),
        onRunEnd: (snap) => {
          const matchedIds = evaluateChallengesForRun({
            trackId: snap.trackId,
            victory: snap.victory,
            crashes: snap.crashes,
            maxSpeedKmh: snap.maxSpeedKmh,
            bestCombo: snap.bestCombo,
            totalTricks: snap.totalTricks,
            riskLinesTaken: snap.riskLinesTaken,
            medal: snap.medal,
          });
          const prevIds = completedChallengesRef.current;
          const newlyUnlockedIds = matchedIds.filter((id) => !prevIds.includes(id));
          let newlyUnlockedLabels: string[] = [];
          if (newlyUnlockedIds.length > 0) {
            const nextIds = [...prevIds, ...newlyUnlockedIds];
            completedChallengesRef.current = nextIds;
            setCompletedChallenges(nextIds);
            saveCompletedChallenges(nextIds);
            newlyUnlockedLabels = newlyUnlockedIds.map(
              (id) => TRACK_CHALLENGES.find((c) => c.id === id)?.label ?? id,
            );
          }

          if (snap.victory && !snap.freeRide) {
            recordTrackHistoryEntry(
              snap.trackId,
              snap.elapsedTime,
              snap.score,
              bikeCategoryRef.current,
              snap.medal,
              snap.crashes,
            );
          }

          const activeCup = cupStateRef.current;
          if (snap.victory && activeCup?.active && !activeCup.finished) {
            const nextResults = [
              ...activeCup.results,
              {
                trackId: snap.trackId,
                elapsedTime: snap.elapsedTime,
                score: snap.score,
                crashes: snap.crashes,
                medal: snap.medal,
              },
            ];
            const isFinished = nextResults.length >= TRACK_IDS.length;
            const nextCup: CupState = {
              active: true,
              trackIndex: Math.min(TRACK_IDS.length - 1, nextResults.length),
              results: nextResults,
              finished: isFinished,
            };
            cupStateRef.current = nextCup;
            setCupState(nextCup);
            if (isFinished) {
              const totalTime = nextResults.reduce((sum, r) => sum + r.elapsedTime, 0);
              const totalScore = nextResults.reduce((sum, r) => sum + r.score, 0);
              setCupIsNewBest(saveBestCupRecord(totalTime, totalScore));
            }
          }

          setSnapshot({ ...snap, newlyCompletedChallenges: newlyUnlockedLabels });
          setBestTimes(readAllBestTimes());
        },
        onHudUpdate: handleHudUpdate,
        onDiscreteUpdate: ({ crashes: c, checkpointIndex: cp, cameraMode: cam, weather: w }) => {
          setCrashes(c);
          setCheckpointIndex(cp);
          setCameraMode(cam);
          setWeather(w);
        },
        onToast: showToast,
        onContextError: () => setContextError(true),
        onGamepadStatusChange: setGamepadStatus,
        onToggleGarage: () => {
          setGamepadOpen(false);
          setRecordsOpen(false);
          setSettingsOpen(false);
          setGarageOpen((o) => !o);
        },
        onCloseModals: () => {
          if (modalAnyOpenRef.current || photoModeRef.current) {
            setGarageOpen(false);
            setGamepadOpen(false);
            setRecordsOpen(false);
            setSettingsOpen(false);
            if (photoModeRef.current) {
              setPhotoMode(false);
              engineRef.current?.setPhotoMode(false);
            }
            return true;
          }
          return false;
        },
        onConfirmModal: () => {
          if (phaseRef.current === 'victory') {
            const activeCup = cupStateRef.current;
            if (activeCup?.active && !activeCup.finished) {
              const nextTrack = TRACK_IDS[Math.min(TRACK_IDS.length - 1, activeCup.results.length)];
              handleSelectAndStart(nextTrack);
            } else if (activeCup?.active && activeCup.finished) {
              const fresh: CupState = { active: true, trackIndex: 0, results: [], finished: false };
              cupStateRef.current = fresh;
              setCupState(fresh);
              setCupIsNewBest(false);
              handleSelectAndStart(TRACK_IDS[0]);
            } else {
              const idx = TRACK_IDS.indexOf(selectedTrackRef.current);
              handleSelectAndStart(TRACK_IDS[(idx + 1) % TRACK_IDS.length]);
            }
          } else if (phaseRef.current === 'gameover') {
            setSnapshot(null);
            engineRef.current?.startRun();
          }
        },
        onGamepadNav: (dir) => {
          if ((dir === 'left' || dir === 'right') && adjustFocusedRange(dir)) {
            return;
          }
          navigateFocus(dir);
        },
        onGamepadConfirm: () => activateFocusedControl(),
        getTrackRecord: readTrackRecord,
        saveTrackRecord: writeTrackRecord,
      },
    );
    engineRef.current = engine;
    engine.setGraphicsSettings(loadGraphicsSettings());
    setElevationData(engine.getTrackElevationsSample(42));
    setMinimapData(engine.getTrackMinimapSample(72));

    if (params.get('autostart') === '1') {
      engine.startRun(false);
    }

    return () => {
      window.clearTimeout(toastTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, [handleHudUpdate, handleSelectAndStart, showToast]);

  const handleSelectTrack = useCallback((trackId: TrackId) => {
    setSelectedTrack(trackId);
    engineRef.current?.loadTrack(trackId);
    setElevationData(engineRef.current?.getTrackElevationsSample(42) ?? null);
  }, []);

  const handleChangeMode = useCallback((mode: GameMode) => {
    setGameMode(mode);
    engineRef.current?.setFreeRideMode(mode === 'freeride');
    if (mode !== 'cup') {
      cupStateRef.current = null;
      setCupState(null);
      setCupIsNewBest(false);
    }
  }, []);

  const handleStart = useCallback(() => {
    setSnapshot(null);
    setPhotoMode(false);
    if (gameMode === 'cup') {
      const fresh: CupState = { active: true, trackIndex: 0, results: [], finished: false };
      cupStateRef.current = fresh;
      setCupState(fresh);
      setCupIsNewBest(false);
      setSelectedTrack(TRACK_IDS[0]);
      engineRef.current?.loadTrack(TRACK_IDS[0]);
      setElevationData(engineRef.current?.getTrackElevationsSample(42) ?? null);
      engineRef.current?.startRun(true, false);
    } else {
      cupStateRef.current = null;
      setCupState(null);
      setCupIsNewBest(false);
      engineRef.current?.startRun(true, gameMode === 'freeride');
    }
  }, [gameMode]);

  const handleAdvanceCup = useCallback(() => {
    const activeCup = cupStateRef.current;
    if (!activeCup || activeCup.finished) {
      const fresh: CupState = { active: true, trackIndex: 0, results: [], finished: false };
      cupStateRef.current = fresh;
      setCupState(fresh);
      setCupIsNewBest(false);
      handleSelectAndStart(TRACK_IDS[0]);
      return;
    }
    const nextTrack = TRACK_IDS[Math.min(TRACK_IDS.length - 1, activeCup.results.length)];
    handleSelectAndStart(nextTrack);
  }, [handleSelectAndStart]);

  const handleImportGhost = useCallback(
    (trackId: TrackId, bestTime: number, ghost: GhostSample[]) => {
      setSelectedTrack(trackId);
      engineRef.current?.loadTrack(trackId);
      setElevationData(engineRef.current?.getTrackElevationsSample(42) ?? null);
      engineRef.current?.setCustomGhost(ghost);
      const existing = readTrackRecord(trackId);
      if (!existing || bestTime < existing.bestTime || existing.ghost.length < 2) {
        writeTrackRecord(trackId, {
          bestTime,
          bestScore: existing?.bestScore ?? 0,
          splits: existing?.splits ?? [],
          ghost,
        });
        setBestTimes(readAllBestTimes());
      }
      showToast({
        id: Date.now(),
        label: `Fantôme importé (${formatTime(bestTime)})`,
        tone: 'gold',
      });
    },
    [showToast],
  );

  const handleBikeChange = useCallback((next: BikeCustomization) => {
    setBikeCustom(next);
    saveBikeCustomization(next);
    engineRef.current?.setBikeCustomization(next);
  }, []);

  const handleGamepadChange = useCallback((next: GamepadSettings) => {
    setGamepadSettings(next);
    persistGamepadSettings(next);
    engineRef.current?.setGamepadSettings(next);
  }, []);

  const handleGraphicsChange = useCallback((next: GraphicsSettings) => {
    setGraphicsSettings(next);
    saveGraphicsSettings(next);
    engineRef.current?.setGraphicsSettings(next);
  }, []);

  const handleEnterPhotoMode = useCallback(() => {
    setPhotoMode(true);
    engineRef.current?.setPhotoMode(true);
  }, []);

  const handleExitPhotoMode = useCallback(() => {
    setPhotoMode(false);
    engineRef.current?.setPhotoMode(false);
  }, []);

  const handleOrbitPhoto = useCallback((dYaw: number, dPitch: number, dZoom = 0) => {
    engineRef.current?.orbitPhotoCamera(dYaw, dPitch, dZoom);
  }, []);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      engineRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleTouchInput = useCallback((key: keyof InputState, value: boolean) => {
    engineRef.current?.setTouchInput(key, value);
  }, []);

  const handleTouchSteer = useCallback((steer: number | undefined) => {
    engineRef.current?.setTouchSteer(steer);
  }, []);

  const getLiveGamepadAxes = useCallback(() => {
    if (!engineRef.current) {
      return { steer: 0, throttle: 0, brakeRear: 0, brakeFront: 0, lean: 0, pressedButtons: [] };
    }
    return engineRef.current.getLiveGamepadAxes();
  }, []);

  const anyModalOpen = garageOpen || gamepadOpen || recordsOpen || settingsOpen;

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#16201C]">
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {contextError && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#16201C] p-6 text-center">
          <div className="max-w-sm rounded-xl border border-white/15 bg-[#1E2A25] p-6">
            <h1 className="font-display text-3xl font-bold text-[#F6F1E7] uppercase">
              Affichage 3D indisponible
            </h1>
            <p className="mt-2 text-sm text-[#CFC5B4]">
              WebGL n’a pas pu s’initialiser dans ce navigateur. Rechargez la page ou activez l’accélération matérielle.
            </p>
          </div>
        </div>
      )}

      {!contextError && phase === 'title' && !anyModalOpen && (
        <TitleOverlay
          selectedTrack={selectedTrack}
          gameMode={gameMode}
          bikeCategory={bikeCustom.category}
          riderId={bikeCustom.riderId}
          bestTimes={bestTimes}
          completedChallengesCount={completedChallenges.length}
          totalChallengesCount={TRACK_CHALLENGES.length}
          muted={muted}
          gamepadConnected={gamepadStatus.connected}
          onSelectTrack={handleSelectTrack}
          onChangeMode={handleChangeMode}
          onStart={handleStart}
          onOpenGarage={() => setGarageOpen(true)}
          onOpenRecords={() => setRecordsOpen(true)}
          onOpenGamepad={() => setGamepadOpen(true)}
          onOpenSettings={() => setSettingsOpen(true)}
          onToggleMute={handleToggleMute}
        />
      )}

      {!contextError && (phase === 'playing' || (phase === 'paused' && !photoMode)) && (
        <HudOverlay
          refs={hudRefs}
          crashes={crashes}
          freeRide={gameMode === 'freeride'}
          cupStep={cupState?.active && !cupState.finished ? cupState.results.length + 1 : null}
          checkpointIndex={checkpointIndex}
          trackLength={TRACK_CONFIGS[selectedTrack].length}
          elevationData={elevationData}
          minimapData={minimapData}
          showElevationProfile={graphicsSettings.showElevationProfile}
          cameraMode={cameraMode}
          weather={weather}
          muted={muted}
          gamepadConnected={gamepadStatus.connected}
          toast={toast}
          onToggleCamera={() => engineRef.current?.toggleCameraMode()}
          onCycleWeather={() => engineRef.current?.cycleWeather()}
          onOpenGamepad={() => setGamepadOpen(true)}
          onToggleMute={handleToggleMute}
          onPause={() => engineRef.current?.togglePause()}
          onResetCheckpoint={() => engineRef.current?.resetToCheckpoint()}
          onTouchInput={handleTouchInput}
          onTouchSteer={handleTouchSteer}
        />
      )}

      {!contextError &&
        (phase === 'paused' || phase === 'victory' || phase === 'gameover') &&
        !anyModalOpen &&
        !photoMode && (
          <StatusModal
            phase={phase}
            snapshot={snapshot}
            currentTrack={selectedTrack}
            cupState={cupState}
            cupIsNewBest={cupIsNewBest}
            weather={weather}
            muted={muted}
            onCycleWeather={() => engineRef.current?.cycleWeather()}
            onToggleMute={handleToggleMute}
            onResume={() => engineRef.current?.togglePause()}
            onRestart={handleStart}
            onResetCheckpoint={() => engineRef.current?.resetToCheckpoint()}
            onOpenGarage={() => setGarageOpen(true)}
            onOpenGamepad={() => setGamepadOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onEnterPhotoMode={handleEnterPhotoMode}
            onTitle={() => {
              cupStateRef.current = null;
              setCupState(null);
              engineRef.current?.returnToTitle();
            }}
            onSelectAndStart={handleSelectAndStart}
            onAdvanceCup={handleAdvanceCup}
          />
        )}

      {!contextError && phase === 'paused' && photoMode && !anyModalOpen && (
        <PhotoModeOverlay onOrbit={handleOrbitPhoto} onExit={handleExitPhotoMode} />
      )}

      {!contextError && garageOpen && (
        <GarageModal
          customization={bikeCustom}
          completedChallengesCount={completedChallenges.length}
          onChange={handleBikeChange}
          onOrbit={(dYaw, dPitch, dZoom = 0) => engineRef.current?.orbitGarageCamera(dYaw, dPitch, dZoom)}
          onCameraPreset={(p) => engineRef.current?.setGarageCameraPreset(p)}
          onClose={() => setGarageOpen(false)}
        />
      )}

      {!contextError && recordsOpen && (
        <RecordsModal
          initialTrack={selectedTrack}
          completedChallenges={completedChallenges}
          getTrackRecord={readTrackRecord}
          onImportGhost={handleImportGhost}
          onClose={() => setRecordsOpen(false)}
        />
      )}

      {!contextError && settingsOpen && (
        <SettingsModal
          settings={graphicsSettings}
          onChange={handleGraphicsChange}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {!contextError && gamepadOpen && (
        <GamepadModal
          status={gamepadStatus}
          settings={gamepadSettings}
          getLiveAxes={getLiveGamepadAxes}
          onChange={handleGamepadChange}
          onRebindingChange={(active) => engineRef.current?.setGamepadRebinding(active)}
          onTestVibration={() => engineRef.current?.testGamepadVibration()}
          onClose={() => setGamepadOpen(false)}
        />
      )}
    </main>
  );
}
