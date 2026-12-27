import { formatTime, TRACK_LIST } from '../game/tracks';
import type { CupState, GamePhase, Medal, RunSnapshot, TrackId, WeatherMode } from '../game/types';

interface StatusModalProps {
  phase: Exclude<GamePhase, 'title' | 'playing'>;
  snapshot: RunSnapshot | null;
  currentTrack: TrackId;
  cupState: CupState | null;
  cupIsNewBest: boolean;
  weather?: WeatherMode;
  muted?: boolean;
  onCycleWeather?: () => void;
  onToggleMute?: () => void;
  onResume: () => void;
  onRestart: () => void;
  onResetCheckpoint: () => void;
  onOpenGarage: () => void;
  onOpenGamepad: () => void;
  onOpenSettings: () => void;
  onEnterPhotoMode: () => void;
  onTitle: () => void;
  onSelectAndStart: (trackId: TrackId) => void;
  onAdvanceCup: () => void;
}

const WEATHER_LABEL: Record<WeatherMode, string> = {
  clear: 'Clair',
  mist: 'Brume',
  rain: 'Pluie',
  dusk: 'Crépuscule',
  night: 'Nuit',
};

function MedalLabel({ medal }: { medal: Medal }) {
  const palette =
    medal === 'or'
      ? { color: '#F4C95D', label: 'Or' }
      : medal === 'argent'
        ? { color: '#DCE3E8', label: 'Argent' }
        : medal === 'bronze'
          ? { color: '#D99B66', label: 'Bronze' }
          : { color: '#8E9992', label: 'Terminé' };

  return (
    <span
      className="font-display text-lg font-extrabold tracking-widest uppercase"
      style={{ color: palette.color }}
    >
      {palette.label}
    </span>
  );
}

export function StatusModal({
  phase,
  snapshot,
  currentTrack,
  cupState,
  cupIsNewBest,
  weather = 'clear',
  muted = false,
  onCycleWeather,
  onToggleMute,
  onResume,
  onRestart,
  onResetCheckpoint,
  onOpenGarage,
  onOpenGamepad,
  onOpenSettings,
  onEnterPhotoMode,
  onTitle,
  onSelectAndStart,
  onAdvanceCup,
}: StatusModalProps) {
  const currIdx = TRACK_LIST.findIndex((t) => t.id === currentTrack);
  const nextTrack = TRACK_LIST[(currIdx + 1) % TRACK_LIST.length] ?? TRACK_LIST[0];
  const cupActive = Boolean(cupState?.active);
  const cupFinished = Boolean(cupState?.active && cupState.finished);
  const cupTotalTime = cupState ? cupState.results.reduce((acc, r) => acc + r.elapsedTime, 0) : 0;
  const cupTotalScore = cupState ? cupState.results.reduce((acc, r) => acc + r.score, 0) : 0;
  const cupTotalCrashes = cupState ? cupState.results.reduce((acc, r) => acc + r.crashes, 0) : 0;
  const trackName = TRACK_LIST.find((t) => t.id === currentTrack)?.name ?? currentTrack;

  return (
    <div
      className="fixed inset-0 z-20 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 10, 0.72)' }}
      role="dialog"
      aria-modal="true"
    >
      <div className="game-panel w-full max-w-md rounded-sm p-7">
        {phase === 'paused' && (
          <div className="flex flex-col">
            <div className="border-b border-white/10 pb-4">
              <h2 className="font-display text-4xl leading-none font-extrabold tracking-wide text-[#F6F1E7] uppercase">
                Pause
              </h2>
              <p className="mt-1.5 font-mono text-[11px] tracking-wider text-[#F6F1E7]/55 uppercase">
                {trackName}
              </p>
            </div>

            <div className="flex flex-col gap-3 py-5">
              <button
                type="button"
                onClick={onResume}
                className="w-full cursor-pointer rounded-sm bg-[#E8632B] px-5 py-2.5 font-display text-xl font-bold tracking-[0.1em] text-[#F6F1E7] uppercase transition-colors hover:bg-[#F26F36]"
              >
                Reprendre
              </button>
              <button
                type="button"
                onClick={onResetCheckpoint}
                className="w-full cursor-pointer border-b border-white/10 py-2 text-left text-sm font-semibold text-[#F6F1E7]/90 transition-colors hover:text-[#E8632B]"
              >
                Point de contrôle
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full cursor-pointer border-b border-white/10 py-2 text-left text-sm font-semibold text-[#F6F1E7]/90 transition-colors hover:text-[#E8632B]"
              >
                Recommencer
              </button>
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 border-b border-white/10 py-2.5 text-sm">
                <button
                  type="button"
                  onClick={onOpenGarage}
                  className="cursor-pointer text-left text-[#F6F1E7]/80 transition-colors hover:text-[#F6F1E7]"
                >
                  Garage
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="cursor-pointer text-left text-[#F6F1E7]/80 transition-colors hover:text-[#F6F1E7]"
                >
                  Réglages
                </button>
                <button
                  type="button"
                  onClick={onOpenGamepad}
                  className="cursor-pointer text-left text-[#F6F1E7]/80 transition-colors hover:text-[#F6F1E7]"
                >
                  Manette
                </button>
                <button
                  type="button"
                  onClick={onEnterPhotoMode}
                  className="cursor-pointer text-left text-[#E6B34B] transition-colors hover:text-[#F6CB6B]"
                >
                  Mode photo
                </button>
                {onCycleWeather && (
                  <button
                    type="button"
                    onClick={onCycleWeather}
                    className="cursor-pointer text-left text-[#F6F1E7]/80 transition-colors hover:text-[#F6F1E7]"
                  >
                    Météo · {WEATHER_LABEL[weather]}
                  </button>
                )}
                {onToggleMute && (
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="cursor-pointer text-left text-[#F6F1E7]/80 transition-colors hover:text-[#F6F1E7]"
                  >
                    Son · {muted ? 'Coupé' : 'Actif'}
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={onTitle}
                className="w-full cursor-pointer pt-1 text-left text-xs font-semibold tracking-wider text-[#F6F1E7]/50 uppercase transition-colors hover:text-[#F6F1E7]"
              >
                Quitter vers le menu
              </button>
            </div>
          </div>
        )}

        {phase === 'victory' && snapshot && (
          <div className="flex flex-col">
            <div className="flex items-end justify-between border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display text-4xl leading-none font-extrabold tracking-wide text-[#F6F1E7] uppercase">
                  Arrivée
                </h2>
                <p className="mt-1.5 font-mono text-[11px] tracking-wider text-[#F6F1E7]/55 uppercase">
                  {trackName}
                </p>
              </div>
              <MedalLabel medal={snapshot.medal} />
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-white/10 py-5">
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Temps
                </div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-[#F6F1E7] tabular-nums">
                  {formatTime(snapshot.elapsedTime)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Record
                </div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-[#E6B34B] tabular-nums">
                  {snapshot.bestTime !== null ? formatTime(snapshot.bestTime) : '--:--.-'}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Score
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#F6F1E7] tabular-nums">
                  {snapshot.score} pts · {snapshot.totalTricks} fig.
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Vmax · Combo
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#F6F1E7] tabular-nums">
                  {snapshot.maxSpeedKmh} km/h · ×{Math.max(1, snapshot.bestCombo)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Chutes
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#F6F1E7] tabular-nums">
                  {snapshot.crashes}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Air
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#F6F1E7] tabular-nums">
                  {snapshot.totalAirTime.toFixed(1)} s
                </div>
              </div>
            </div>

            {snapshot.isNewBest && (
              <p className="border-b border-white/10 py-2.5 text-xs font-semibold tracking-wider text-[#E6B34B] uppercase">
                Nouveau record personnel
              </p>
            )}

            {snapshot.newlyCompletedChallenges.length > 0 && (
              <p className="border-b border-white/10 py-2.5 text-xs font-medium text-[#9CD4B2]">
                Défis : {snapshot.newlyCompletedChallenges.join(' · ')}
              </p>
            )}

            {cupFinished && cupState && (
              <div className="border-b border-white/10 py-4">
                <div className="flex items-baseline justify-between">
                  <span className="font-display text-lg font-extrabold tracking-wide text-[#F6CB6B] uppercase">
                    Coupe · {formatTime(cupTotalTime)}
                  </span>
                  <span className="font-mono text-[11px] text-[#F6F1E7]/65 tabular-nums">
                    {cupTotalScore} pts · {cupTotalCrashes} ch.
                  </span>
                </div>
                {cupIsNewBest && (
                  <p className="mt-1 text-[11px] font-semibold text-[#9CD4B2]">
                    Nouveau record de Coupe
                  </p>
                )}
                <div className="mt-2.5 flex flex-col gap-1 text-xs">
                  {cupState.results.map((r, i) => (
                    <div key={r.trackId} className="flex items-center justify-between text-[#F6F1E7]/85">
                      <span>
                        {i + 1}. {TRACK_LIST.find((t) => t.id === r.trackId)?.name ?? r.trackId}
                      </span>
                      <span className="font-mono text-[#E8C99B] tabular-nums">
                        {formatTime(r.elapsedTime)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5 pt-5">
              {cupActive && !cupFinished && cupState ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onAdvanceCup}
                  className="w-full cursor-pointer rounded-sm bg-[#D9A845] px-5 py-2.5 font-display text-xl font-bold tracking-[0.08em] text-[#111614] uppercase hover:bg-[#E6BA5C]"
                >
                  Étape {cupState.results.length + 1}/4
                </button>
              ) : cupFinished ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={onAdvanceCup}
                  className="w-full cursor-pointer rounded-sm bg-[#D9A845] px-5 py-2.5 font-display text-xl font-bold tracking-[0.08em] text-[#111614] uppercase hover:bg-[#E6BA5C]"
                >
                  Nouvelle Coupe
                </button>
              ) : TRACK_LIST.length > 1 ? (
                <button
                  type="button"
                  data-start="true"
                  onClick={() => onSelectAndStart(nextTrack.id)}
                  className="w-full cursor-pointer rounded-sm bg-[#E8632B] px-5 py-2.5 font-display text-xl font-bold tracking-[0.08em] text-[#F6F1E7] uppercase hover:bg-[#F26F36]"
                >
                  Suivante · {nextTrack.name}
                </button>
              ) : (
                <button
                  type="button"
                  data-start="true"
                  onClick={onRestart}
                  className="w-full cursor-pointer rounded-sm bg-[#E8632B] px-5 py-2.5 font-display text-xl font-bold tracking-[0.08em] text-[#F6F1E7] uppercase hover:bg-[#F26F36]"
                >
                  Rejouer
                </button>
              )}
              <div className="flex items-center justify-between pt-1 text-xs font-semibold tracking-wider uppercase">
                {!cupActive && TRACK_LIST.length > 1 ? (
                  <button
                    type="button"
                    onClick={onRestart}
                    className="cursor-pointer text-[#F6F1E7]/78 transition-colors hover:text-[#F6F1E7]"
                  >
                    Rejouer
                  </button>
                ) : (
                  <span />
                )}
                <button
                  type="button"
                  onClick={onTitle}
                  className="cursor-pointer text-[#F6F1E7]/55 transition-colors hover:text-[#F6F1E7]"
                >
                  Menu
                </button>
              </div>
            </div>
          </div>
        )}

        {phase === 'gameover' && snapshot && (
          <div className="flex flex-col">
            <div className="border-b border-white/10 pb-4">
              <h2 className="font-display text-4xl leading-none font-extrabold tracking-wide text-[#FF8C66] uppercase">
                Hors service
              </h2>
              <p className="mt-1.5 font-mono text-[11px] tracking-wider text-[#F6F1E7]/55 uppercase">
                {snapshot.crashes} chutes · {snapshot.trackName}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-white/10 py-5">
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Distance
                </div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-[#F6F1E7] tabular-nums">
                  {snapshot.distance} m
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Progression
                </div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-[#E6B34B] tabular-nums">
                  {Math.round((snapshot.distance / snapshot.trackLength) * 100)}%
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Score
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#F6F1E7] tabular-nums">
                  {snapshot.score} pts
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                  Temps
                </div>
                <div className="mt-0.5 font-mono text-base font-bold text-[#F6F1E7] tabular-nums">
                  {formatTime(snapshot.elapsedTime)}
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-3 pt-5">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="w-full cursor-pointer rounded-sm bg-[#E8632B] px-5 py-2.5 font-display text-xl font-bold tracking-[0.1em] text-[#F6F1E7] uppercase hover:bg-[#F26F36]"
              >
                Réessayer
              </button>
              <button
                type="button"
                onClick={onTitle}
                className="cursor-pointer self-end text-xs font-semibold tracking-wider text-[#F6F1E7]/55 uppercase transition-colors hover:text-[#F6F1E7]"
              >
                Menu
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
