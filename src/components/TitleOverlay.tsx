import { BIKE_PRESETS } from '../game/bikes';
import { formatTime, TRACK_LIST } from '../game/tracks';
import type { BikeCategory, GameMode, TrackId } from '../game/types';

interface TitleOverlayProps {
  selectedTrack: TrackId;
  gameMode: GameMode;
  bikeCategory: BikeCategory;
  bestTimes: Record<TrackId, number | null>;
  completedChallengesCount: number;
  totalChallengesCount: number;
  muted: boolean;
  gamepadConnected: boolean;
  onSelectTrack: (trackId: TrackId) => void;
  onChangeMode: (mode: GameMode) => void;
  onStart: () => void;
  onOpenGarage: () => void;
  onOpenRecords: () => void;
  onOpenGamepad: () => void;
  onOpenSettings: () => void;
  onToggleMute: () => void;
}

const MODE_LABELS: Array<{ id: GameMode; label: string }> = [
  { id: 'race', label: 'Chrono' },
  { id: 'freeride', label: 'Libre' },
  { id: 'cup', label: 'Coupe' },
];

export function TitleOverlay({
  selectedTrack,
  gameMode,
  bikeCategory,
  bestTimes,
  completedChallengesCount,
  totalChallengesCount,
  muted,
  gamepadConnected,
  onSelectTrack,
  onChangeMode,
  onStart,
  onOpenGarage,
  onOpenRecords,
  onOpenGamepad,
  onOpenSettings,
  onToggleMute,
}: TitleOverlayProps) {
  const activeTrack = TRACK_LIST.find((t) => t.id === selectedTrack) ?? TRACK_LIST[0];
  const best = bestTimes[selectedTrack];

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between">
      {/* Subtle left-edge atmospheric scrim to keep bare typography sharp over bright skies */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(95deg, rgba(11, 16, 14, 0.72) 0%, rgba(11, 16, 14, 0.34) 36%, rgba(11, 16, 14, 0) 68%)',
        }}
      />

      {/* Top row: bare wordmark + vertical game menu (left), mute toggle (right) */}
      <div className="relative flex items-start justify-between px-7 pt-8 sm:px-12 sm:pt-11">
        <div className="pointer-events-auto flex flex-col items-start gap-7">
          {/* Brand wordmark */}
          <div className="flex flex-col items-start">
            <h1 className="hud-stroke font-display text-7xl leading-[0.86] font-extrabold tracking-[0.04em] text-[#F6F1E7] uppercase sm:text-8xl">
              Crête
            </h1>
            <div className="mt-2 h-[3px] w-12 bg-[#E8632B]" />
          </div>

          {/* Primary launch action */}
          <div className="flex flex-col items-start gap-3">
            <button
              type="button"
              data-start="true"
              onClick={(e) => {
                e.currentTarget.blur();
                onStart();
              }}
              className="inline-flex cursor-pointer items-center gap-3 rounded-sm bg-[#E8632B] px-9 py-2.5 font-display text-2xl font-bold tracking-[0.12em] text-[#F6F1E7] uppercase transition-colors hover:bg-[#F26F36] active:bg-[#CE511D]"
            >
              <span>
                {gameMode === 'cup'
                  ? 'Coupe'
                  : gameMode === 'freeride'
                    ? 'Rouler'
                    : 'Jouer'}
              </span>
              <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
                <path d="M6 4.5v15l13-7.5z" />
              </svg>
            </button>

            {/* Plain underlined mode switch */}
            <div className="flex items-center gap-5" role="group" aria-label="Mode de jeu">
              {MODE_LABELS.map((mode) => {
                const active = gameMode === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onChangeMode(mode.id)}
                    className={`menu-link cursor-pointer border-b-2 pb-0.5 font-display text-sm font-bold tracking-[0.14em] uppercase transition-colors ${
                      active
                        ? 'border-[#E8632B] text-[#F6F1E7]'
                        : 'border-transparent text-[#F6F1E7]/60 hover:text-[#F6F1E7]'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Minimal vertical track list */}
          <div className="flex flex-col items-start gap-1.5" role="group" aria-label="Choix de la piste">
            {TRACK_LIST.map((track) => {
              const isActive = track.id === selectedTrack;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    onSelectTrack(track.id);
                  }}
                  className={`menu-link group flex cursor-pointer items-center gap-3 border-l-2 py-0.5 pl-3 text-left transition-colors ${
                    isActive
                      ? 'border-[#E8632B] text-[#F6F1E7]'
                      : 'border-transparent text-[#F6F1E7]/58 hover:border-white/35 hover:text-[#F6F1E7]'
                  }`}
                >
                  <span className="font-display text-xl leading-tight font-bold tracking-wide uppercase">
                    {track.name}
                  </span>
                  {isActive && (
                    <span className="font-mono text-[11px] font-medium text-[#E8C99B] tabular-nums">
                      {track.difficulty}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="menu-link mt-1 pl-3.5 font-mono text-[11px] text-[#F6F1E7]/78 tabular-nums">
              {activeTrack.length} m · -{activeTrack.maxDrop} m · {BIKE_PRESETS[bikeCategory].name}
              {best !== null && (
                <span className="text-[#E6B34B]"> · {formatTime(best)}</span>
              )}
            </div>
          </div>

          {/* Quiet text-link secondary navigation */}
          <nav
            aria-label="Menus secondaires"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-1 font-display text-sm font-bold tracking-[0.12em] text-[#F6F1E7]/78 uppercase"
          >
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenGarage();
              }}
              className="menu-link cursor-pointer transition-colors hover:text-[#E8632B]"
            >
              Garage
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenRecords();
              }}
              className="menu-link cursor-pointer transition-colors hover:text-[#E8632B]"
            >
              Défis <span className="font-mono text-[11px] text-[#E6B34B]">{completedChallengesCount}/{totalChallengesCount}</span>
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenGamepad();
              }}
              className={`menu-link cursor-pointer transition-colors hover:text-[#E8632B] ${
                gamepadConnected ? 'text-[#9CD4B2]' : ''
              }`}
            >
              Manette
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenSettings();
              }}
              className="menu-link cursor-pointer transition-colors hover:text-[#E8632B]"
            >
              Réglages
            </button>
          </nav>
        </div>

        {/* Single bare sound icon button */}
        <button
          type="button"
          tabIndex={-1}
          aria-label={muted ? 'Activer le son' : 'Couper le son'}
          title={muted ? 'Son (M)' : 'Muet (M)'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="menu-link pointer-events-auto flex h-10 w-10 cursor-pointer items-center justify-center text-[#F6F1E7]/80 transition-colors hover:text-[#F6F1E7]"
        >
          {muted ? (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <line x1="23" y1="9" x2="17" y2="15" />
              <line x1="17" y1="9" x2="23" y2="15" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M11 5L6 9H2v6h4l5 4V5z" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          )}
        </button>
      </div>

      {/* Single discreet bottom-left control line */}
      <div className="relative px-7 pb-6 sm:px-12 sm:pb-8">
        <p className="menu-link font-mono text-[11px] tracking-wide text-[#F6F1E7]/55">
          ZQSD · X Frein av. · Espace · C
        </p>
      </div>
    </div>
  );
}
