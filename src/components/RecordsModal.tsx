import { useState } from 'react';
import { BIKE_PRESETS } from '../game/bikes';
import {
  decodeGhostShareCode,
  encodeGhostShareCode,
  getChallengesForTrack,
  loadBestCupRecord,
  loadTrackHistory,
  TRACK_CHALLENGES,
} from '../game/progression';
import { formatTime, TRACK_LIST } from '../game/tracks';
import type { GhostSample, SavedTrackRecord, TrackId } from '../game/types';

interface RecordsModalProps {
  initialTrack: TrackId;
  completedChallenges: string[];
  getTrackRecord: (trackId: TrackId) => SavedTrackRecord | null;
  onImportGhost: (trackId: TrackId, bestTime: number, ghost: GhostSample[]) => void;
  onClose: () => void;
}

export function RecordsModal({
  initialTrack,
  completedChallenges,
  getTrackRecord,
  onImportGhost,
  onClose,
}: RecordsModalProps) {
  const [tab, setTab] = useState<TrackId>(initialTrack);
  const [shareInput, setShareInput] = useState('');
  const [shareStatus, setShareStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const challenges = getChallengesForTrack(tab);
  const history = loadTrackHistory(tab);
  const bestCup = loadBestCupRecord();
  const trackRecord = getTrackRecord(tab);

  const handleCopyGhost = async () => {
    if (!trackRecord || trackRecord.ghost.length < 2) {
      setShareStatus({ text: 'Aucun fantôme enregistré sur cette piste.', ok: false });
      return;
    }
    const code = encodeGhostShareCode(tab, trackRecord.bestTime, trackRecord.ghost);
    try {
      await navigator.clipboard.writeText(code);
      setShareStatus({ text: 'Code fantôme copié.', ok: true });
    } catch {
      setShareInput(code);
      setShareStatus({ text: 'Code généré ci-dessous.', ok: true });
    }
  };

  const handleImportGhost = () => {
    const decoded = decodeGhostShareCode(shareInput);
    if (!decoded) {
      setShareStatus({ text: 'Code invalide (CRETE1:…).', ok: false });
      return;
    }
    onImportGhost(decoded.trackId, decoded.bestTime, decoded.ghost);
    setTab(decoded.trackId);
    setShareInput('');
    const trackName = TRACK_LIST.find((t) => t.id === decoded.trackId)?.name ?? decoded.trackId;
    setShareStatus({
      text: `Importé sur ${trackName} (${formatTime(decoded.bestTime)}).`,
      ok: true,
    });
  };

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 10, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Défis et classements"
    >
      <div className="game-panel flex max-h-[88vh] w-full max-w-xl flex-col overflow-hidden rounded-sm">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-baseline gap-4">
            <h2 className="font-display text-3xl leading-none font-extrabold tracking-wide text-[#F6F1E7] uppercase">
              Défis &amp; Top 5
            </h2>
            <span className="font-mono text-xs text-[#E6B34B] tabular-nums">
              {completedChallenges.length}/{TRACK_CHALLENGES.length}
            </span>
          </div>
          <button
            type="button"
            aria-label="Fermer les défis"
            onClick={onClose}
            className="cursor-pointer px-2 py-1 font-mono text-sm text-[#F6F1E7]/60 transition-colors hover:text-[#F6F1E7]"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6">
          {bestCup && (
            <div className="border-b border-white/10 py-2.5 font-mono text-[11px] text-[#9CD4B2] tabular-nums">
              Coupe · {formatTime(bestCup.totalTime)} · {bestCup.totalScore} pts
            </div>
          )}

          {/* Track underline tabs (only shown when multiple maps exist) */}
          {TRACK_LIST.length > 1 ? (
            <div className="grid grid-cols-2 gap-3 border-b border-white/10 py-3 sm:grid-cols-4">
              {TRACK_LIST.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => {
                    setTab(tr.id);
                    setShareStatus(null);
                  }}
                  className={`cursor-pointer border-b-2 pb-1 text-left font-display text-sm font-bold tracking-wide uppercase transition-colors ${
                    tab === tr.id
                      ? 'border-[#E8632B] text-[#F6F1E7]'
                      : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                  }`}
                >
                  {tr.name}
                </button>
              ))}
            </div>
          ) : (
            <div className="border-b border-white/10 py-2.5 font-display text-base font-bold tracking-wide text-[#E8C99B] uppercase">
              {TRACK_LIST[0].name} · {TRACK_LIST[0].length} m
            </div>
          )}

          {/* Challenges */}
          <div className="border-b border-white/10 py-4">
            <div className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
              Objectifs
            </div>
            <div className="flex flex-col divide-y divide-white/8">
              {challenges.map((ch) => {
                const done = completedChallenges.includes(ch.id);
                return (
                  <div
                    key={ch.id}
                    className={`flex items-center justify-between py-2 text-sm ${
                      done ? 'text-[#9CD4B2]' : 'text-[#F6F1E7]/85'
                    }`}
                  >
                    <span>{ch.label}</span>
                    <span className="font-mono text-[10px] font-bold tracking-wider uppercase">
                      {done ? 'OK' : '—'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Top 5 run history */}
          <div className="border-b border-white/10 py-4">
            <div className="mb-2 text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
              Meilleurs runs
            </div>
            {history.length === 0 ? (
              <p className="py-2 text-xs text-[#F6F1E7]/45">Aucun chrono enregistré.</p>
            ) : (
              <div className="flex flex-col divide-y divide-white/8">
                {history.map((entry, idx) => (
                  <div
                    key={`${entry.dateIso}-${idx}`}
                    className="grid grid-cols-5 items-center py-2 text-xs text-[#F6F1E7]"
                  >
                    <span className="font-mono font-bold text-[#E6B34B]">#{idx + 1}</span>
                    <span className="font-mono font-bold tabular-nums">{formatTime(entry.elapsedTime)}</span>
                    <span className="text-[#F6F1E7]/65">{BIKE_PRESETS[entry.bikeCategory].name}</span>
                    <span className="font-mono text-[#E8C99B] tabular-nums">{entry.score}</span>
                    <span className="text-right text-[#F6F1E7]/55 capitalize">
                      {entry.medal === 'aucune' ? '—' : entry.medal}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ghost share code */}
          <div className="py-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/50 uppercase">
                Partage fantôme
              </span>
              <button
                type="button"
                onClick={handleCopyGhost}
                className="cursor-pointer font-mono text-[11px] font-semibold text-[#E6B34B] transition-colors hover:text-[#F6CB6B]"
              >
                Copier
              </button>
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={shareInput}
                onChange={(e) => setShareInput(e.target.value)}
                placeholder="CRETE1:…"
                aria-label="Code fantôme à importer"
                className="min-w-0 flex-1 border-b border-white/20 bg-transparent px-1 py-1.5 font-mono text-xs text-[#F6F1E7] placeholder:text-[#F6F1E7]/30 focus:border-[#E8632B] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleImportGhost}
                className="shrink-0 cursor-pointer px-2 py-1.5 text-xs font-semibold tracking-wider text-[#F6F1E7]/85 uppercase hover:text-[#E8632B]"
              >
                Importer
              </button>
            </div>
            {shareStatus && (
              <p
                className={`mt-1.5 text-[11px] ${
                  shareStatus.ok ? 'text-[#9CD4B2]' : 'text-[#FF8C66]'
                }`}
              >
                {shareStatus.text}
              </p>
            )}
          </div>
        </div>

        <div className="shrink-0 border-t border-white/10 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full cursor-pointer rounded-sm bg-[#E8632B] px-5 py-2.5 font-display text-xl font-bold tracking-[0.1em] text-[#F6F1E7] uppercase hover:bg-[#F26F36]"
          >
            Fermer
          </button>
        </div>
      </div>
    </div>
  );
}
