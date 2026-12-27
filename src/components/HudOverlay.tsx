import { useRef, type PointerEvent } from 'react';
import type { RefObject } from 'react';
import { MAX_CRASHES } from '../game/physics';
import type { CameraViewMode, InputState, ToastMessage, WeatherMode } from '../game/types';
import { ElevationProfile, type ElevationProfileData } from './ElevationProfile';
import { TrailMinimap, type TrailMinimapData } from './TrailMinimap';

export interface HudDomRefs {
  timerRef: RefObject<HTMLSpanElement | null>;
  speedRef: RefObject<HTMLSpanElement | null>;
  speedArcRef: RefObject<SVGPathElement | null>;
  scoreRef: RefObject<HTMLSpanElement | null>;
  comboRef: RefObject<HTMLSpanElement | null>;
  comboWrapRef: RefObject<HTMLDivElement | null>;
  comboBarRef: RefObject<HTMLDivElement | null>;
  activeTrickRef: RefObject<HTMLDivElement | null>;
  trickFeedRef: RefObject<HTMLDivElement | null>;
  splitRef: RefObject<HTMLSpanElement | null>;
  surfaceRef: RefObject<HTMLSpanElement | null>;
  staminaBarRef: RefObject<HTMLDivElement | null>;
  progressBarRef: RefObject<HTMLDivElement | null>;
  distanceRef: RefObject<HTMLSpanElement | null>;
  riderDotRef: RefObject<SVGCircleElement | null>;
  ghostDotRef: RefObject<SVGCircleElement | null>;
  minimapRiderDotRef: RefObject<SVGCircleElement | null>;
  minimapGhostDotRef: RefObject<SVGCircleElement | null>;
  forkHintRef: RefObject<HTMLDivElement | null>;
  jumpCueRef: RefObject<HTMLDivElement | null>;
  tutorialHintRef: RefObject<HTMLDivElement | null>;
  dropletsRef: RefObject<HTMLDivElement | null>;
}

interface HudOverlayProps {
  refs: HudDomRefs;
  crashes: number;
  freeRide: boolean;
  cupStep: number | null;
  checkpointIndex: number;
  trackLength: number;
  elevationData: ElevationProfileData | null;
  minimapData: TrailMinimapData | null;
  showElevationProfile: boolean;
  cameraMode: CameraViewMode;
  weather?: WeatherMode;
  muted?: boolean;
  gamepadConnected?: boolean;
  toast: ToastMessage | null;
  onToggleCamera: () => void;
  onCycleWeather?: () => void;
  onOpenGamepad?: () => void;
  onToggleMute?: () => void;
  onPause: () => void;
  onResetCheckpoint?: () => void;
  onTouchInput: (key: keyof InputState, value: boolean) => void;
  onTouchSteer?: (steer: number | undefined) => void;
}

function HelmetPip({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-3.5 w-3.5 shrink-0" aria-hidden="true">
      <path
        d="M5 13.5C5 8.8 8.3 5 12.8 5c4 0 6.8 2.8 7 6.8l-1.9 5.4c-.3.8-1 1.3-1.9 1.3h-4.6L8.2 17c-1.8-.6-3.2-1.8-3.2-3.5z"
        fill={filled ? '#E8632B' : 'rgba(15, 20, 18, 0.35)'}
        stroke={filled ? '#F6F1E7' : 'rgba(246, 241, 231, 0.32)'}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

// Normalized pathLength for the semi-circular radial speedometer arc
export const SPEED_ARC_LENGTH = 100;

export function HudOverlay({
  refs,
  crashes,
  freeRide,
  cupStep,
  checkpointIndex,
  trackLength,
  elevationData,
  minimapData,
  showElevationProfile,
  cameraMode,
  toast,
  onToggleCamera,
  onPause,
  onTouchInput,
  onTouchSteer,
}: HudOverlayProps) {
  const remaining = Math.max(0, MAX_CRASHES - crashes);
  const knobRef = useRef<HTMLDivElement | null>(null);
  const stickDragRef = useRef<{ id: number; cx: number } | null>(null);

  const handleStickDown = (e: PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    stickDragRef.current = { id: e.pointerId, cx };
    e.currentTarget.setPointerCapture(e.pointerId);
    const maxR = 26;
    const dx = Math.max(-maxR, Math.min(maxR, e.clientX - cx));
    if (knobRef.current) knobRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
    onTouchSteer?.(dx / maxR);
  };

  const handleStickMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!stickDragRef.current || stickDragRef.current.id !== e.pointerId) return;
    const maxR = 26;
    const dx = Math.max(-maxR, Math.min(maxR, e.clientX - stickDragRef.current.cx));
    if (knobRef.current) knobRef.current.style.transform = `translate3d(${dx.toFixed(1)}px, 0, 0)`;
    onTouchSteer?.(dx / maxR);
  };

  const handleStickUp = (e: PointerEvent<HTMLDivElement>) => {
    if (stickDragRef.current && stickDragRef.current.id === e.pointerId) {
      stickDragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (knobRef.current) knobRef.current.style.transform = 'translate3d(0px, 0, 0)';
      onTouchSteer?.(undefined);
    }
  };

  const toastColor =
    toast?.tone === 'danger'
      ? 'text-[#FF8C66]'
      : toast?.tone === 'gold'
        ? 'text-[#F6CB6B]'
        : toast?.tone === 'spruce'
          ? 'text-[#9CD4B2]'
          : 'text-[#F6F1E7]';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-7">
      {/* Lightweight FPS rain/mud droplet vignette (opacity 0 unless FPS & wet) */}
      <div
        ref={refs.dropletsRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
        style={{ opacity: 0 }}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-full w-full">
          <circle cx="14" cy="22" r="1.4" fill="rgba(220,238,248,0.42)" />
          <circle cx="24" cy="68" r="1.1" fill="rgba(182,162,130,0.34)" />
          <circle cx="82" cy="18" r="1.6" fill="rgba(220,238,248,0.45)" />
          <circle cx="89" cy="48" r="1.2" fill="rgba(220,238,248,0.38)" />
          <circle cx="76" cy="76" r="1.5" fill="rgba(182,162,130,0.32)" />
          <circle cx="10" cy="46" r="0.9" fill="rgba(220,238,248,0.35)" />
          <circle cx="64" cy="14" r="0.8" fill="rgba(220,238,248,0.34)" />
          <circle cx="36" cy="84" r="1.2" fill="rgba(220,238,248,0.32)" />
          <ellipse cx="18" cy="80" rx="1.0" ry="2.2" fill="rgba(220,238,248,0.28)" />
          <ellipse cx="86" cy="34" rx="0.9" ry="2.0" fill="rgba(220,238,248,0.30)" />
        </svg>
      </div>

      {/* Top row: bare whisper-quiet chrono (left) + TPS & pause (right) */}
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div className="flex flex-col items-start gap-1">
          <span
            ref={refs.timerRef}
            data-testid="hud-timer"
            className="hud-stroke font-mono text-xl leading-none font-bold tracking-tight text-[#F6F1E7] tabular-nums sm:text-2xl"
          >
            00:00.0
          </span>
          <div className="hud-stroke flex items-center gap-2 text-[10px] font-semibold tracking-wider text-[#F6F1E7]/78 uppercase">
            <span>
              PC <span className="font-mono tabular-nums text-[#F6F1E7]">{checkpointIndex}/5</span>
            </span>
            {cupStep !== null && (
              <span className="font-display text-xs font-bold tracking-wider text-[#F6CB6B]">
                Coupe {cupStep}/4
              </span>
            )}
            {freeRide ? (
              <span className="font-display text-xs font-bold tracking-wider text-[#9CD4B2]">
                Libre
              </span>
            ) : (
              <span className="flex items-center gap-0.5" aria-label={`Intégrité ${remaining} sur ${MAX_CRASHES}`}>
                {Array.from({ length: MAX_CRASHES }).map((_, idx) => (
                  <HelmetPip key={idx} filled={idx < remaining} />
                ))}
              </span>
            )}
          </div>
          <span
            ref={refs.splitRef}
            className="hud-stroke hidden font-mono text-xs font-bold tabular-nums"
          />
        </div>

        {/* Center-top subtle fork / jump / toast */}
        <div className="pointer-events-none fixed top-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1">
          <div
            ref={refs.forkHintRef}
            data-testid="fork-hint"
            className="hud-stroke hidden font-display text-sm font-bold tracking-widest text-[#9CD4B2] uppercase"
          />
          <div
            ref={refs.jumpCueRef}
            data-testid="jump-cue"
            className="hud-stroke hidden font-display text-xs font-bold tracking-widest uppercase"
          />
          {toast && (
            <div
              key={toast.id}
              className={`hud-stroke font-display text-lg font-extrabold tracking-wider uppercase ${toastColor}`}
            >
              {toast.label}
            </div>
          )}
        </div>

        {/* Minimal 2-control top-right cluster */}
        <div className="pointer-events-auto flex items-center gap-4">
          <button
            type="button"
            tabIndex={-1}
            aria-label="Changer de caméra"
            title="Caméra TPS / FPS (C)"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleCamera();
            }}
            className="hud-stroke cursor-pointer font-mono text-xs font-bold tracking-widest text-[#F6F1E7] uppercase transition-colors hover:text-[#45B8FF]"
          >
            {cameraMode}
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause"
            title="Pause (P / Échap)"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="flex h-8 w-8 cursor-pointer items-center justify-center text-[#F6F1E7] transition-colors hover:text-[#45B8FF]"
            style={{ filter: 'drop-shadow(0 2px 6px rgba(8, 12, 10, 0.85))' }}
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
              <rect x="6" y="4" width="4" height="16" />
              <rect x="14" y="4" width="4" height="16" />
            </svg>
          </button>
        </div>
      </div>

      {/* Bottom row: Descenders-inspired layout */}
      <div className="relative z-10 flex items-end justify-between gap-4">
        <div
          ref={refs.tutorialHintRef}
          data-testid="tutorial-hint"
          className="hud-stroke pointer-events-none hidden text-center text-xs font-semibold tracking-wide text-[#F6F1E7]/90 sm:fixed sm:bottom-20 sm:left-1/2 sm:-translate-x-1/2"
        />

        {/* Bottom-left: live minimal trick feed + ultra-thin progress line */}
        <div className="flex flex-col items-start gap-2">
          <div
            ref={refs.trickFeedRef}
            className="hud-stroke flex flex-col items-start gap-0.5 font-mono text-[11px] font-bold tracking-wider uppercase"
          />
          <div className="flex items-end gap-2">
            {showElevationProfile && elevationData && (
              <ElevationProfile
                data={elevationData}
                riderDotRef={refs.riderDotRef}
                ghostDotRef={refs.ghostDotRef}
              />
            )}
            {minimapData && (
              <TrailMinimap
                data={minimapData}
                riderDotRef={refs.minimapRiderDotRef}
                ghostDotRef={refs.minimapGhostDotRef}
              />
            )}
          </div>
          <div className="flex items-center gap-2">
            <div className="h-[2px] w-20 overflow-hidden bg-white/25 sm:w-28">
              <div
                ref={refs.progressBarRef}
                className="h-full origin-left bg-[#45B8FF]"
                style={{ transform: 'scaleX(0)' }}
              />
            </div>
            <span className="hud-stroke font-mono text-[10px] font-medium text-[#F6F1E7]/72 tabular-nums">
              <span ref={refs.distanceRef}>0</span>/{trackLength}m
            </span>
          </div>
        </div>

        {/* Bottom-center: live trick line + iconic [R] rep counter */}
        <div className="pointer-events-none fixed bottom-5 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-6">
          <div
            ref={refs.activeTrickRef}
            className="hud-stroke font-mono text-sm font-bold tracking-wider text-[#F6F1E7] uppercase sm:text-base"
          />
          <div
            ref={refs.comboWrapRef}
            className="hidden items-center gap-2"
          >
            <span
              ref={refs.comboRef}
              className="hud-stroke font-mono text-xs font-bold tracking-wider text-[#F6CB6B] uppercase tabular-nums"
            >
              FLOW ×1
            </span>
            <div className="h-[2px] w-14 overflow-hidden bg-white/25">
              <div
                ref={refs.comboBarRef}
                className="h-full origin-left bg-[#F6CB6B]"
                style={{ transform: 'scaleX(0)' }}
              />
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <span
              aria-label="Points de réputation"
              className="flex h-5 w-5 items-center justify-center rounded-[2px] bg-[#F6F1E7] font-display text-sm leading-none font-black text-[#12181B] shadow-md"
            >
              R
            </span>
            <span
              ref={refs.scoreRef}
              className="hud-stroke font-mono text-lg leading-none font-bold text-[#45B8FF] tabular-nums sm:text-xl"
            >
              0
            </span>
          </div>
        </div>

        {/* Bottom-right: Descenders-style curved radial speedometer arc */}
        <div className="relative flex h-20 w-28 flex-col items-end justify-end sm:h-28 sm:w-36">
          <svg
            viewBox="0 0 150 112"
            className="pointer-events-none absolute right-0 bottom-0 h-full w-full overflow-visible"
            aria-hidden="true"
            style={{ filter: 'drop-shadow(0 2px 6px rgba(8, 12, 10, 0.72))' }}
          >
            {/* Subtle base arc track */}
            <path
              d="M 18 102 A 78 78 0 0 1 138 18"
              fill="none"
              stroke="rgba(226, 232, 236, 0.36)"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            {/* Active green sweeping speed arc */}
            <path
              ref={refs.speedArcRef}
              d="M 18 102 A 78 78 0 0 1 138 18"
              pathLength={SPEED_ARC_LENGTH}
              fill="none"
              stroke="#4FE05E"
              strokeWidth="4.5"
              strokeLinecap="round"
              strokeDasharray={SPEED_ARC_LENGTH}
              strokeDashoffset={SPEED_ARC_LENGTH}
              strokeOpacity="0"
            />
          </svg>
          <div className="relative flex flex-col items-end pr-2 pb-1">
            <span
              ref={refs.speedRef}
              data-testid="hud-speed"
              className="hud-stroke font-mono text-3xl leading-none font-bold text-[#45B8FF] tabular-nums sm:text-5xl"
            >
              0
            </span>
            <span className="hud-stroke mt-0.5 font-sans text-xs font-semibold text-[#F6F1E7] sm:text-sm">
              km/h
            </span>
            <div className="mt-1 flex items-center gap-2">
              <div className="h-[2px] w-12 overflow-hidden bg-white/25">
                <div
                  ref={refs.staminaBarRef}
                  className="h-full origin-right bg-[#E6B34B]"
                  style={{ transform: 'scaleX(1)' }}
                />
              </div>
              <span
                ref={refs.surfaceRef}
                className="hud-stroke font-mono text-[9px] font-semibold tracking-widest text-[#F6F1E7]/78 uppercase"
              >
                Terre
              </span>
            </div>
          </div>
        </div>

        {/* Touch controls on mobile/narrow screens only */}
        <div className="pointer-events-auto fixed bottom-[9.25rem] left-4 right-4 flex items-center justify-between gap-2 md:hidden">
          <div
            role="slider"
            aria-label="Direction analogique"
            aria-valuemin={-1}
            aria-valuemax={1}
            aria-valuenow={0}
            tabIndex={-1}
            onPointerDown={handleStickDown}
            onPointerMove={handleStickMove}
            onPointerUp={handleStickUp}
            onPointerCancel={handleStickUp}
            className="hud-plate relative flex h-16 w-24 touch-none items-center justify-center rounded-full"
          >
            <div className="h-[2px] w-14 rounded-full bg-white/25" />
            <div
              ref={knobRef}
              className="pointer-events-none absolute flex h-10 w-10 items-center justify-center rounded-full border border-[#F6F1E7]/70 bg-[#E8632B]/90 shadow-md"
              style={{ transform: 'translate3d(0px, 0, 0)' }}
            >
              <span className="h-2.5 w-2.5 rounded-full bg-[#F6F1E7]" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Accélérer"
              onPointerDown={() => onTouchInput('accelerate', true)}
              onPointerUp={() => onTouchInput('accelerate', false)}
              onPointerLeave={() => onTouchInput('accelerate', false)}
              onPointerCancel={() => onTouchInput('accelerate', false)}
              className="hud-plate flex h-11 w-12 items-center justify-center rounded-sm text-xs font-bold text-[#4FE05E] active:bg-[#E8632B]"
            >
              Gaz
            </button>
            <button
              type="button"
              aria-label="Freiner"
              onPointerDown={() => onTouchInput('brake', true)}
              onPointerUp={() => onTouchInput('brake', false)}
              onPointerLeave={() => onTouchInput('brake', false)}
              onPointerCancel={() => onTouchInput('brake', false)}
              className="hud-plate flex h-11 w-12 items-center justify-center rounded-sm text-xs font-bold text-[#F6F1E7] active:bg-[#E8632B]"
            >
              Frein
            </button>
            <button
              type="button"
              aria-label="Sauter"
              onPointerDown={() => {
                onTouchInput('jumpPressed', true);
                onTouchInput('jumpHeld', true);
              }}
              onPointerUp={() => onTouchInput('jumpHeld', false)}
              onPointerLeave={() => onTouchInput('jumpHeld', false)}
              onPointerCancel={() => onTouchInput('jumpHeld', false)}
              className="flex h-11 w-14 items-center justify-center rounded-sm bg-[#E8632B] text-xs font-bold text-[#F6F1E7] active:bg-[#CE511D]"
            >
              Saut
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
