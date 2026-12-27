import type {
  BikeCategory,
  ChallengeDef,
  Medal,
  RunHistoryEntry,
  TrackId,
} from './types';

export const TRACK_CHALLENGES: ChallengeDef[] = [
  // Sentier des Pins
  { id: 'pins_no_crash', trackId: 'pins', label: 'Zéro chute', kind: 'no_crash', target: 0 },
  { id: 'pins_combo', trackId: 'pins', label: 'Combo Flow ×3', kind: 'combo', target: 3 },
  { id: 'pins_gold', trackId: 'pins', label: 'Médaille d’or', kind: 'gold', target: 1 },

  // Col de Granit
  { id: 'granit_radar', trackId: 'granit', label: 'Pointe à 90 km/h', kind: 'radar_speed', target: 90 },
  { id: 'granit_risk', trackId: 'granit', label: 'Prendre la ligne noire', kind: 'risk_line', target: 1 },
  { id: 'granit_gold', trackId: 'granit', label: 'Médaille d’or', kind: 'gold', target: 1 },

  // Park de Freeride
  { id: 'park_tricks', trackId: 'park', label: '5 figures posées', kind: 'tricks', target: 5 },
  { id: 'park_combo', trackId: 'park', label: 'Combo Flow ×4', kind: 'combo', target: 4 },
  { id: 'park_risk', trackId: 'park', label: 'Prendre la ligne noire', kind: 'risk_line', target: 1 },

  // Vallée des Brumes
  { id: 'brumes_no_crash', trackId: 'brumes', label: 'Zéro chute', kind: 'no_crash', target: 0 },
  { id: 'brumes_radar', trackId: 'brumes', label: 'Pointe à 95 km/h', kind: 'radar_speed', target: 95 },
  { id: 'brumes_gold', trackId: 'brumes', label: 'Médaille d’or', kind: 'gold', target: 1 },
];

export interface RunEvalInput {
  trackId: TrackId;
  victory: boolean;
  crashes: number;
  maxSpeedKmh: number;
  bestCombo: number;
  totalTricks: number;
  riskLinesTaken: number;
  medal: Medal;
}

export function evaluateChallengesForRun(input: RunEvalInput): string[] {
  if (!input.victory) return [];
  const list = TRACK_CHALLENGES.filter((c) => c.trackId === input.trackId);
  const completed: string[] = [];
  for (const ch of list) {
    if (ch.kind === 'no_crash' && input.crashes <= ch.target) completed.push(ch.id);
    if (ch.kind === 'radar_speed' && input.maxSpeedKmh >= ch.target) completed.push(ch.id);
    if (ch.kind === 'combo' && input.bestCombo >= ch.target) completed.push(ch.id);
    if (ch.kind === 'tricks' && input.totalTricks >= ch.target) completed.push(ch.id);
    if (ch.kind === 'risk_line' && input.riskLinesTaken >= ch.target) completed.push(ch.id);
    if (ch.kind === 'gold' && input.medal === 'or') completed.push(ch.id);
  }
  return completed;
}

export function getChallengesForTrack(trackId: TrackId): ChallengeDef[] {
  return TRACK_CHALLENGES.filter((c) => c.trackId === trackId);
}

const CHALLENGES_KEY = 'crete_challenges_v1';

export function loadCompletedChallenges(): string[] {
  try {
    const raw = window.localStorage.getItem(CHALLENGES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function saveCompletedChallenges(ids: string[]): void {
  try {
    const uniq = Array.from(new Set(ids));
    window.localStorage.setItem(CHALLENGES_KEY, JSON.stringify(uniq));
  } catch {
    // Ignore storage errors
  }
}

export function mergeRunHistory(
  existing: RunHistoryEntry[],
  entry: RunHistoryEntry,
  maxEntries = 5,
): RunHistoryEntry[] {
  return [...existing, entry]
    .sort((a, b) => a.elapsedTime - b.elapsedTime || b.score - a.score)
    .slice(0, maxEntries);
}

export function loadTrackHistory(trackId: TrackId): RunHistoryEntry[] {
  try {
    const raw = window.localStorage.getItem(`crete_history_v1_${trackId}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RunHistoryEntry[]).slice(0, 5) : [];
  } catch {
    return [];
  }
}

export function recordTrackHistoryEntry(
  trackId: TrackId,
  elapsedTime: number,
  score: number,
  bikeCategory: BikeCategory,
  medal: Medal,
  crashes: number,
): RunHistoryEntry[] {
  const prev = loadTrackHistory(trackId);
  const next = mergeRunHistory(prev, {
    elapsedTime,
    score,
    bikeCategory,
    medal,
    crashes,
    dateIso: new Date().toISOString().slice(0, 10),
  });
  try {
    window.localStorage.setItem(`crete_history_v1_${trackId}`, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

const CUP_BEST_KEY = 'crete_cup_best_v1';

export interface CupBestRecord {
  totalTime: number;
  totalScore: number;
  dateIso: string;
}

export function loadBestCupRecord(): CupBestRecord | null {
  try {
    const raw = window.localStorage.getItem(CUP_BEST_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<CupBestRecord>;
    if (typeof p.totalTime === 'number' && Number.isFinite(p.totalTime) && p.totalTime > 0) {
      return {
        totalTime: p.totalTime,
        totalScore: typeof p.totalScore === 'number' ? p.totalScore : 0,
        dateIso: typeof p.dateIso === 'string' ? p.dateIso : '',
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveBestCupRecord(totalTime: number, totalScore: number): boolean {
  const prev = loadBestCupRecord();
  if (prev && prev.totalTime <= totalTime) return false;
  try {
    window.localStorage.setItem(
      CUP_BEST_KEY,
      JSON.stringify({
        totalTime,
        totalScore,
        dateIso: new Date().toISOString().slice(0, 10),
      }),
    );
    return true;
  } catch {
    return false;
  }
}

export interface SharedGhostPayload {
  v: 1;
  trackId: TrackId;
  bestTime: number;
  samples: Array<[number, number, number, number, number, number, number]>;
}

export function encodeGhostShareCode(
  trackId: TrackId,
  bestTime: number,
  ghost: Array<{ t: number; x: number; y: number; z: number; yaw: number; pitch: number; roll: number }>,
): string {
  const step = Math.max(1, Math.ceil(ghost.length / 80));
  const samples: SharedGhostPayload['samples'] = [];
  for (let i = 0; i < ghost.length; i += step) {
    const s = ghost[i];
    samples.push([
      Number(s.t.toFixed(2)),
      Number(s.x.toFixed(1)),
      Number(s.y.toFixed(1)),
      Number(s.z.toFixed(1)),
      Number(s.yaw.toFixed(2)),
      Number(s.pitch.toFixed(2)),
      Number(s.roll.toFixed(2)),
    ]);
  }
  const last = ghost[ghost.length - 1];
  if (last && (samples.length === 0 || samples[samples.length - 1][0] !== Number(last.t.toFixed(2)))) {
    samples.push([
      Number(last.t.toFixed(2)),
      Number(last.x.toFixed(1)),
      Number(last.y.toFixed(1)),
      Number(last.z.toFixed(1)),
      Number(last.yaw.toFixed(2)),
      Number(last.pitch.toFixed(2)),
      Number(last.roll.toFixed(2)),
    ]);
  }
  const payload: SharedGhostPayload = { v: 1, trackId, bestTime: Number(bestTime.toFixed(2)), samples };
  const json = JSON.stringify(payload);
  return `CRETE1:${typeof btoa === 'function' ? btoa(json) : Buffer.from(json, 'utf8').toString('base64')}`;
}

export function decodeGhostShareCode(
  code: string,
): {
  trackId: TrackId;
  bestTime: number;
  ghost: Array<{ t: number; x: number; y: number; z: number; yaw: number; pitch: number; roll: number }>;
} | null {
  try {
    const trimmed = code.trim();
    if (!trimmed.startsWith('CRETE1:')) return null;
    const b64 = trimmed.slice(7);
    const json = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('utf8');
    const p = JSON.parse(json) as Partial<SharedGhostPayload>;
    if (
      p.v !== 1 ||
      (p.trackId !== 'pins' && p.trackId !== 'granit' && p.trackId !== 'park' && p.trackId !== 'brumes') ||
      typeof p.bestTime !== 'number' ||
      !Number.isFinite(p.bestTime) ||
      p.bestTime <= 0 ||
      !Array.isArray(p.samples) ||
      p.samples.length < 2
    ) {
      return null;
    }
    const ghost = p.samples
      .filter((a): a is SharedGhostPayload['samples'][number] => Array.isArray(a) && a.length === 7)
      .map(([t, x, y, z, yaw, pitch, roll]) => ({ t, x, y, z, yaw, pitch, roll }));
    if (ghost.length < 2) return null;
    return { trackId: p.trackId, bestTime: p.bestTime, ghost };
  } catch {
    return null;
  }
}
