import type {
  BonusGateDef,
  BridgeDef,
  CheckpointDef,
  ChevronSignDef,
  FlowerDef,
  ForkDef,
  GhostSample,
  Medal,
  ObstacleDef,
  PebbleDef,
  PuddleDef,
  RampDef,
  ShrubDef,
  SurfaceType,
  SurfaceZoneDef,
  TrackConfig,
  TrackData,
  TrackId,
  TrailFlagDef,
} from './types';

export const SUMMIT_CHALET_POS = {
  x: 16.5,
  z: 3.5,
  clearRadius: 7.4,
} as const;

export const TRACK_CONFIGS: Record<TrackId, TrackConfig> = {
  pins: {
    id: 'pins',
    name: 'Sentier des Pins',
    subtitle: 'Forêt alpine · Soleil couchant',
    difficulty: 'Facile',
    difficultyColor: '#3FA35C',
    defaultWeather: 'clear',
    length: 1420,
    maxDrop: 278,
    goldTime: 64,
    silverTime: 86,
    bronzeTime: 118,
    curveAmpA: 36,
    curveFreqA: 0.0135,
    curveAmpB: 16,
    curveFreqB: 0.028,
    curvePhase: 0.45,
    steepness: 0.205,
    narrowFactor: 0.9,
    palette: {
      skyZenith: '#2E5378',
      skyMid: '#799BB5',
      skyHorizon: '#F2C99A',
      fogColor: '#E8C39C',
      fogDensity: 0.0044,
      sunColor: '#FFE0B0',
      sunIntensity: 2.35,
      hemiSky: '#9DC0DE',
      hemiGround: '#5A4A35',
      hemiIntensity: 0.96,
      trailColor: '#B57B4C',
      mudColor: '#5B3E2B',
      grassColor: '#4B6B47',
      grassAltColor: '#3B583B',
      rockColor: '#767772',
      pineDark: '#264232',
      pineLight: '#3B6146',
      accentColor: '#E8632B',
    },
  },
  granit: {
    id: 'granit',
    name: 'Col de Granit',
    subtitle: 'Crête rocheuse · Brume d’aube',
    difficulty: 'Technique',
    difficultyColor: '#3C88C3',
    defaultWeather: 'mist',
    length: 1680,
    maxDrop: 360,
    goldTime: 78,
    silverTime: 106,
    bronzeTime: 142,
    curveAmpA: 44,
    curveFreqA: 0.0148,
    curveAmpB: 19,
    curveFreqB: 0.031,
    curvePhase: 1.15,
    steepness: 0.235,
    narrowFactor: 0.84,
    palette: {
      skyZenith: '#273D59',
      skyMid: '#6E8EA8',
      skyHorizon: '#DCE4EB',
      fogColor: '#CFD8E0',
      fogDensity: 0.0056,
      sunColor: '#FFF0D4',
      sunIntensity: 2.15,
      hemiSky: '#A8C4DE',
      hemiGround: '#5C5B5A',
      hemiIntensity: 1.0,
      trailColor: '#A27B5C',
      mudColor: '#564336',
      grassColor: '#5B6E52',
      grassAltColor: '#4B5B46',
      rockColor: '#6D7278',
      pineDark: '#2A3F3B',
      pineLight: '#3F5D55',
      accentColor: '#E8632B',
    },
  },
  park: {
    id: 'park',
    name: 'Park de Freeride',
    subtitle: 'Gros sauts · Modules en bois',
    difficulty: 'Freeride',
    difficultyColor: '#E6B34B',
    defaultWeather: 'dusk',
    length: 1560,
    maxDrop: 318,
    goldTime: 68,
    silverTime: 92,
    bronzeTime: 126,
    curveAmpA: 32,
    curveFreqA: 0.012,
    curveAmpB: 15,
    curveFreqB: 0.025,
    curvePhase: 2.05,
    steepness: 0.218,
    narrowFactor: 0.96,
    palette: {
      skyZenith: '#243554',
      skyMid: '#6D6888',
      skyHorizon: '#F29F6D',
      fogColor: '#D99B78',
      fogDensity: 0.0042,
      sunColor: '#FFC98B',
      sunIntensity: 2.45,
      hemiSky: '#A6A2C4',
      hemiGround: '#5B3F2D',
      hemiIntensity: 0.92,
      trailColor: '#C2824F',
      mudColor: '#63412D',
      grassColor: '#526541',
      grassAltColor: '#3E5132',
      rockColor: '#756F6B',
      pineDark: '#273A2C',
      pineLight: '#405E3E',
      accentColor: '#E8632B',
    },
  },
  brumes: {
    id: 'brumes',
    name: 'Vallée des Brumes',
    subtitle: 'Boue, ruisseaux · Pluie alpine',
    difficulty: 'Expert',
    difficultyColor: '#E05B47',
    defaultWeather: 'rain',
    length: 1840,
    maxDrop: 398,
    goldTime: 88,
    silverTime: 118,
    bronzeTime: 156,
    curveAmpA: 48,
    curveFreqA: 0.0152,
    curveAmpB: 20,
    curveFreqB: 0.032,
    curvePhase: 0.85,
    steepness: 0.246,
    narrowFactor: 0.82,
    palette: {
      skyZenith: '#425565',
      skyMid: '#607280',
      skyHorizon: '#8A9AA6',
      fogColor: '#7E8E99',
      fogDensity: 0.0068,
      sunColor: '#CBD8E6',
      sunIntensity: 1.55,
      hemiSky: '#7C93A6',
      hemiGround: '#3E3830',
      hemiIntensity: 0.94,
      trailColor: '#7D6048',
      mudColor: '#3D2B1F',
      grassColor: '#3A513E',
      grassAltColor: '#2B3E31',
      rockColor: '#545B61',
      pineDark: '#1E312B',
      pineLight: '#2E493F',
      accentColor: '#E8632B',
    },
  },
};

export const TRACK_LIST: TrackConfig[] = [
  TRACK_CONFIGS.pins,
  TRACK_CONFIGS.granit,
  TRACK_CONFIGS.park,
  TRACK_CONFIGS.brumes,
];

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getBridgesForTrack(trackId: TrackId): BridgeDef[] {
  if (trackId === 'pins') {
    return [
      { id: 0, startZ: -290, endZ: -332, width: 5.5 },
      { id: 1, startZ: -740, endZ: -784, width: 5.3 },
      { id: 2, startZ: -1150, endZ: -1192, width: 5.4 },
    ];
  }
  if (trackId === 'park') {
    return [
      { id: 0, startZ: -360, endZ: -402, width: 5.9 },
      { id: 1, startZ: -860, endZ: -904, width: 5.8 },
      { id: 2, startZ: -1270, endZ: -1312, width: 5.8 },
    ];
  }
  if (trackId === 'brumes') {
    return [
      { id: 0, startZ: -240, endZ: -282, width: 5.0 },
      { id: 1, startZ: -640, endZ: -684, width: 4.9 },
      { id: 2, startZ: -1080, endZ: -1124, width: 4.9 },
      { id: 3, startZ: -1510, endZ: -1554, width: 4.9 },
    ];
  }
  return [
    { id: 0, startZ: -260, endZ: -302, width: 5.1 },
    { id: 1, startZ: -690, endZ: -734, width: 4.9 },
    { id: 2, startZ: -1120, endZ: -1162, width: 4.9 },
    { id: 3, startZ: -1440, endZ: -1482, width: 5.0 },
  ];
}

export function getSurfaceZonesForTrack(trackId: TrackId): SurfaceZoneDef[] {
  if (trackId === 'pins') {
    return [
      { startZ: -175, endZ: -225, kind: 'roots' },
      { startZ: -445, endZ: -505, kind: 'mud' },
      { startZ: -880, endZ: -935, kind: 'roots' },
      { startZ: -1045, endZ: -1105, kind: 'mud' },
    ];
  }
  if (trackId === 'granit') {
    return [
      { startZ: -180, endZ: -235, kind: 'roots' },
      { startZ: -490, endZ: -555, kind: 'roots' },
      { startZ: -860, endZ: -925, kind: 'mud' },
      { startZ: -1240, endZ: -1310, kind: 'roots' },
    ];
  }
  if (trackId === 'park') {
    return [
      { startZ: -495, endZ: -545, kind: 'roots' },
      { startZ: -1020, endZ: -1068, kind: 'mud' },
    ];
  }
  return [
    { startZ: -110, endZ: -185, kind: 'mud' },
    { startZ: -340, endZ: -415, kind: 'roots' },
    { startZ: -510, endZ: -595, kind: 'mud' },
    { startZ: -760, endZ: -855, kind: 'roots' },
    { startZ: -930, endZ: -1020, kind: 'mud' },
    { startZ: -1220, endZ: -1310, kind: 'roots' },
    { startZ: -1370, endZ: -1455, kind: 'mud' },
    { startZ: -1620, endZ: -1715, kind: 'mud' },
  ];
}

export function getForkZonesForTrack(trackId: TrackId): ForkDef[] {
  const cfg = TRACK_CONFIGS[trackId];
  const rawDefs: Array<{ d: number; len: number; riskSide: -1 | 1; riskLabel: string; safeLabel: string }> =
    trackId === 'pins'
      ? [
          { d: 575, len: 82, riskSide: 1, riskLabel: 'Ligne freeride', safeLabel: 'Ligne verte' },
          { d: 1090, len: 80, riskSide: -1, riskLabel: 'Ligne rapide', safeLabel: 'Ligne sûre' },
        ]
      : trackId === 'granit'
        ? [
            { d: 440, len: 88, riskSide: 1, riskLabel: 'Ligne noire', safeLabel: 'Ligne bleue' },
            { d: 995, len: 90, riskSide: -1, riskLabel: 'Couloir rocheux', safeLabel: 'Contournement' },
          ]
        : trackId === 'park'
          ? [
              { d: 560, len: 92, riskSide: 1, riskLabel: 'Gros kickers', safeLabel: 'Flow facile' },
              { d: 1120, len: 92, riskSide: -1, riskLabel: 'Ligne Pro', safeLabel: 'Tables' },
            ]
          : [
              { d: 455, len: 86, riskSide: -1, riskLabel: 'Ruisseau noir', safeLabel: 'Sentier haut' },
              { d: 1190, len: 92, riskSide: 1, riskLabel: 'Racines directes', safeLabel: 'Berms' },
            ];

  return rawDefs
    .filter((f) => f.d + f.len < cfg.length - 80)
    .map((f, idx) => {
      const startZ = -f.d;
      const endZ = -(f.d + f.len);
      return {
        id: idx,
        startZ,
        endZ,
        x: getTrackCenterX(startZ, trackId),
        y: getTrackElevation(startZ, trackId),
        yaw: getTrackTangentYaw(startZ, trackId),
        riskSide: f.riskSide,
        riskLabel: f.riskLabel,
        safeLabel: f.safeLabel,
      };
    });
}

export function getSurfaceZoneAtZ(z: number, trackId: TrackId): SurfaceZoneDef | null {
  const zones = getSurfaceZonesForTrack(trackId);
  for (let i = 0; i < zones.length; i++) {
    const zn = zones[i];
    if (z <= zn.startZ && z >= zn.endZ) return zn;
  }
  return null;
}

export function getTrackCenterX(z: number, trackId: TrackId): number {
  const cfg = TRACK_CONFIGS[trackId];
  const d = Math.max(0, -z);
  // Smooth launch straightaway rolling organically into sweeping alpine turns
  const startBlend = smoothstep(20, 68, d);
  const endBlend = 1 - smoothstep(cfg.length - 64, cfg.length - 10, d);
  const env = startBlend * endBlend;
  // Combine broad valley sweeps, tighter S-bends, and rhythmic switchback hairpins
  const waveA = Math.sin(d * cfg.curveFreqA + cfg.curvePhase) * cfg.curveAmpA;
  const waveB = Math.sin(d * cfg.curveFreqB - 0.55) * cfg.curveAmpB;
  const chicane =
    Math.sin(d * (cfg.curveFreqB * 1.8) + cfg.curvePhase * 1.7) *
    (trackId === 'park' ? 5.5 : trackId === 'pins' ? 7.0 : 9.0);
  // Dramatic hairpin lobes spaced along the mountain flank
  const switchbackPhase = d * 0.0092 + cfg.curvePhase * 0.6;
  const s = Math.sin(switchbackPhase);
  const hairpin = Math.sign(s) * Math.pow(Math.abs(s), 0.76) * (trackId === 'park' ? 11 : 16);
  return (waveA + waveB + chicane + hairpin) * env;
}

export function getTrackTangentYaw(z: number, trackId: TrackId): number {
  const eps = 1.0;
  const x0 = getTrackCenterX(z + eps, trackId);
  const x1 = getTrackCenterX(z - eps, trackId);
  return Math.atan2(x1 - x0, eps * 2);
}

export function getTrailHalfWidth(z: number, trackId: TrackId): number {
  const cfg = TRACK_CONFIGS[trackId];
  const d = Math.max(0, -z);
  if (d < 28) return 4.9;
  if (d > cfg.length - 40) return 5.8;

  // Widen the trail organically across fork split sections so both lines read clearly
  const forks = getForkZonesForTrack(trackId);
  for (let i = 0; i < forks.length; i++) {
    const f = forks[i];
    if (z <= f.startZ + 12 && z >= f.endZ - 12) {
      const span = Math.abs(f.startZ - f.endZ) + 24;
      const t = (f.startZ + 12 - z) / span;
      const flare = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI);
      return 4.6 + flare * 2.8;
    }
  }

  const pulse = Math.sin(d * 0.032 + cfg.curvePhase) * 0.55;
  const base = (4.35 + pulse) * cfg.narrowFactor;
  return Math.max(3.2, Math.min(5.6, base));
}

export function getTrackElevation(z: number, trackId: TrackId): number {
  const cfg = TRACK_CONFIGS[trackId];
  const d = Math.max(0, -z);
  const clampedD = Math.min(d, cfg.length + 55);

  const runLength = cfg.length;
  const t = Math.min(1, clampedD / runLength);
  // Real mountain profile: steeper chutes, bench cuts, and fast lower valley
  const baseDrop = -cfg.maxDrop * (0.82 * t + 0.18 * Math.sin(t * Math.PI * 0.5));

  const env = smoothstep(4, 24, clampedD) * (1 - smoothstep(runLength - 38, runLength - 2, clampedD));
  const rollers =
    Math.sin(clampedD * 0.048) * (trackId === 'park' ? 4.1 : 2.9) +
    Math.sin(clampedD * 0.11 + 0.8) * (trackId === 'brumes' ? 1.55 : 1.05) +
    (trackId === 'granit' ? Math.sin(clampedD * 0.028) * 4.2 : 0) +
    Math.sin(clampedD * 0.019 + 1.4) * 3.4;

  const extraAfterFinish = d > runLength ? -(d - runLength) * 0.02 : 0;
  const behindSpawn = z > 0 ? z * 0.08 : 0;

  return 260 + baseDrop + rollers * env + extraAfterFinish + behindSpawn;
}

export function getBridgeAtZ(z: number, trackId: TrackId): BridgeDef | null {
  const bridges = getBridgesForTrack(trackId);
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    if (z <= b.startZ && z >= b.endZ) return b;
  }
  return null;
}

export function getGroundInfo(
  x: number,
  z: number,
  trackId: TrackId,
  ramps?: RampDef[],
  puddles?: PuddleDef[],
): { height: number; surface: SurfaceType; bankSlope: number; distFromCenter: number; halfWidth: number } {
  const centerX = getTrackCenterX(z, trackId);
  const halfWidth = getTrailHalfWidth(z, trackId);
  const slopeDxDz = (getTrackCenterX(z - 1.0, trackId) - getTrackCenterX(z + 1.0, trackId)) * 0.5;
  const perpScale = Math.min(2.6, Math.hypot(1, slopeDxDz));
  const rawDx = x - centerX;
  const dx = rawDx / perpScale;
  const absDx = Math.abs(dx);
  const baseElev = getTrackElevation(z, trackId);

  const bridge = getBridgeAtZ(z, trackId);
  if (bridge && absDx <= bridge.width * 0.55) {
    return {
      height: baseElev + 0.18,
      surface: 'bridge',
      bankSlope: 0,
      distFromCenter: absDx,
      halfWidth: bridge.width * 0.5,
    };
  }

  if (ramps) {
    for (let i = 0; i < ramps.length; i++) {
      const r = ramps[i];
      const cos = Math.cos(r.yaw);
      const sin = Math.sin(r.yaw);
      const relX = x - r.x;
      const relZ = z - r.z;
      const localRight = relX * cos + relZ * sin;
      const localFwd = relX * sin - relZ * cos;
      const halfL = r.length * 0.5;
      if (Math.abs(localRight) <= r.width * 0.52 && localFwd >= -halfL && localFwd <= halfL) {
        const u = (localFwd + halfL) / r.length;
        const rampLift = Math.pow(u, 1.32) * r.height;
        return {
          height: r.y + rampLift,
          surface: 'ramp',
          bankSlope: 0,
          distFromCenter: absDx,
          halfWidth,
        };
      }
    }
  }

  // Natural banked dirt berms in curves (realistic height, smooth fade near spawn)
  const curveNext = getTrackCenterX(z - 4.5, trackId);
  const curvePrev = getTrackCenterX(z + 4.5, trackId);
  const curvature = (curveNext - 2 * centerX + curvePrev) / 20.25;
  const gateBermFade = smoothstep(14, 34, Math.max(0, -z));
  const bermSlope = Math.max(-0.34, Math.min(0.34, -curvature * 32)) * gateBermFade;
  const bermLip = 0.42;

  if (absDx <= halfWidth) {
    const bankLift = Math.max(-1.2, Math.min(1.4, -dx * bermSlope * 0.68));
    const edgeFactor = Math.max(0, (absDx / halfWidth - 0.62) / 0.38);
    const lip = edgeFactor * edgeFactor * bermLip;

    let surface: SurfaceType = getSurfaceZoneAtZ(z, trackId)?.kind ?? 'trail';
    if (puddles) {
      for (let i = 0; i < puddles.length; i++) {
        const pd = puddles[i];
        const rx = (x - pd.x) / pd.radiusX;
        const rz = (z - pd.z) / pd.radiusZ;
        if (rx * rx + rz * rz <= 1.0) {
          surface = 'water';
          break;
        }
      }
    }

    return {
      height: baseElev + bankLift + lip,
      surface,
      bankSlope: bermSlope,
      distFromCenter: absDx,
      halfWidth,
    };
  }

  const overflow = absDx - halfWidth;
  const edgeBankLift = Math.max(-1.2, Math.min(1.4, -Math.sign(dx) * halfWidth * bermSlope * 0.68)) + bermLip;
  let hillRise: number;
  if (bridge) {
    hillRise = -Math.min(7.5, overflow * 0.65);
  } else {
    const valleyAmp = trackId === 'granit' || trackId === 'brumes' ? 0.52 : 0.34;
    const ridgeNoise =
      Math.sin(x * 0.09 + z * 0.07) * 1.15 + Math.cos(x * 0.045 - z * 0.05) * 2.1;
    hillRise = Math.pow(overflow, 1.22) * valleyAmp + smoothstep(2, 18, overflow) * ridgeNoise;
  }

  const surface: SurfaceType =
    (trackId === 'granit' || trackId === 'brumes') && overflow > 3.2
      ? 'rock'
      : overflow > 8.5
        ? 'rock'
        : 'grass';

  return {
    height: baseElev + edgeBankLift + hillRise,
    surface,
    bankSlope: 0,
    distFromCenter: absDx,
    halfWidth,
  };
}

export function buildTrackData(trackId: TrackId): TrackData {
  const config = TRACK_CONFIGS[trackId];
  const seedMap: Record<TrackId, number> = {
    pins: 42109,
    granit: 88721,
    park: 55193,
    brumes: 91733,
  };
  const rand = mulberry32(seedMap[trackId]);
  const bridges = getBridgesForTrack(trackId);
  const surfaceZones = getSurfaceZonesForTrack(trackId);
  const forks = getForkZonesForTrack(trackId);

  const obstacles: ObstacleDef[] = [];
  const scenicTrees: ObstacleDef[] = [];
  const scenicRocks: ObstacleDef[] = [];
  const ramps: RampDef[] = [];
  const bonusGates: BonusGateDef[] = [];
  const puddles: PuddleDef[] = [];
  const checkpoints: CheckpointDef[] = [];
  const flags: TrailFlagDef[] = [];

  // 5 well-spaced checkpoints along the longer descent
  const checkpointCount = 5;
  for (let i = 1; i <= checkpointCount; i++) {
    const z = -Math.round((config.length / (checkpointCount + 1)) * i);
    const adjZ = getBridgeAtZ(z, trackId) ? z + 34 : z;
    checkpoints.push({
      index: i,
      x: getTrackCenterX(adjZ, trackId),
      z: adjZ,
      y: getTrackElevation(adjZ, trackId),
      halfWidth: getTrailHalfWidth(adjZ, trackId) + 0.6,
      yaw: getTrackTangentYaw(adjZ, trackId),
    });
  }

  // Wet puddles inside mud zones + shallow splash spots near stream crossings
  surfaceZones.forEach((zn) => {
    if (zn.kind !== 'mud') return;
    const count = trackId === 'brumes' ? 2 : 1;
    for (let k = 0; k < count; k++) {
      const z = zn.startZ - (zn.startZ - zn.endZ) * ((k + 0.5) / count);
      const cx = getTrackCenterX(z, trackId);
      const off = (rand() - 0.5) * 3.0;
      const px = cx + off;
      const py = getGroundInfo(px, z, trackId).height;
      puddles.push({
        id: puddles.length,
        x: px,
        z,
        y: py + 0.04,
        radiusX: 1.9 + rand() * 0.9,
        radiusZ: 2.8 + rand() * 1.4,
        yaw: getTrackTangentYaw(z, trackId),
      });
    }
  });

  // Hand-paced kickers & freeride doubles across the entire descent
  const rampStep = trackId === 'park' ? 88 : 138;
  let rampId = 0;
  for (let d = 76; d < config.length - 68; d += rampStep) {
    const z = -d;
    if (getBridgeAtZ(z, trackId)) continue;
    if (checkpoints.some((c) => Math.abs(c.z - z) < 20)) continue;
    const hw = getTrailHalfWidth(z, trackId);
    const offset =
      trackId === 'park'
        ? rampId % 3 === 0
          ? 0
          : rampId % 2 === 0
            ? -1.1
            : 1.1
        : rampId % 2 === 0
          ? -0.45
          : 0.45;
    const x = getTrackCenterX(z, trackId) + offset;
    const y = getGroundInfo(x, z, trackId).height;
    const isBigParkJump = trackId === 'park' && rampId % 2 === 1;
    ramps.push({
      id: rampId++,
      x,
      z,
      y,
      width: Math.min(isBigParkJump ? 3.5 : 2.9, hw * 0.65),
      length: isBigParkJump ? 6.6 : 5.4,
      height: isBigParkJump ? 1.95 : trackId === 'granit' ? 1.45 : 1.25,
      yaw: getTrackTangentYaw(z, trackId),
      kind: isBigParkJump ? 'double' : 'kicker',
    });
  }

  // Extra risk-line kickers inside each fork split
  forks.forEach((f) => {
    const midZ = Math.round((f.startZ + f.endZ) * 0.5);
    const cx = getTrackCenterX(midZ, trackId);
    const rx = cx + f.riskSide * 4.2;
    const ry = getGroundInfo(rx, midZ, trackId).height;
    ramps.push({
      id: rampId++,
      x: rx,
      z: midZ,
      y: ry,
      width: 2.9,
      length: 5.8,
      height: 1.72,
      yaw: getTrackTangentYaw(midZ, trackId),
      kind: 'double',
    });
  });

  // Slalom bonus gates & radar speed traps spaced cleanly midway between checkpoints
  const gateFracs: Array<{ frac: number; kind: 'slalom' | 'radar'; off: number }> = [
    { frac: 0.08, kind: 'slalom', off: -1.6 },
    { frac: 0.24, kind: 'radar', off: 0 },
    { frac: 0.41, kind: 'slalom', off: 1.6 },
    { frac: 0.57, kind: 'radar', off: 0 },
    { frac: 0.74, kind: 'slalom', off: -1.6 },
    { frac: 0.90, kind: 'radar', off: 0 },
  ];
  gateFracs.forEach((g, idx) => {
    const z = -Math.round(config.length * g.frac);
    if (getBridgeAtZ(z, trackId)) return;
    if (checkpoints.some((c) => Math.abs(c.z - z) < 20)) return;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    const gx = cx + (g.kind === 'radar' ? 0 : g.off);
    const gy = getGroundInfo(gx, z, trackId).height;
    bonusGates.push({
      id: idx,
      x: gx,
      z,
      y: gy,
      halfWidth: g.kind === 'radar' ? hw + 0.35 : 1.75,
      yaw: getTrackTangentYaw(z, trackId),
      kind: g.kind,
    });
  });

  // Trail-edge guide flags (spaced cleanly for longer descents)
  for (let d = 16; d < config.length - 14; d += 26) {
    const z = -d;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    const yaw = getTrackTangentYaw(z, trackId);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    if (getBridgeAtZ(z, trackId)) continue;

    const sides: (-1 | 1)[] = d % 52 === 16 ? [-1, 1] : [Math.floor(d / 26) % 2 === 0 ? 1 : -1];
    for (const side of sides) {
      const fx = cx + side * (hw + 0.35) * cos;
      const fz = z + side * (hw + 0.35) * sin;
      const fy = getGroundInfo(fx, fz, trackId).height;
      flags.push({
        x: fx,
        z: fz,
        y: fy,
        side,
        colorIndex: side === 1 ? 0 : 1,
      });
    }
  }

  // Fair on-trail obstacles (always guarantee >= 3m clear lane; fork center gets small divider boulder)
  let obsId = 0;
  const stepZ = trackId === 'brumes' ? 28 : trackId === 'granit' ? 30 : trackId === 'park' ? 44 : 34;
  for (let d = 96; d < config.length - 42; d += stepZ + Math.round(rand() * 14)) {
    const z = -d;
    if (getBridgeAtZ(z, trackId)) continue;
    if (checkpoints.some((c) => Math.abs(c.z - z) < 18)) continue;
    if (ramps.some((r) => Math.abs(r.z - z) < 18)) continue;
    if (bonusGates.some((g) => Math.abs(g.z - z) < 16)) continue;
    if (forks.some((f) => z <= f.startZ + 8 && z >= f.endZ - 8)) continue;

    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    const side: -1 | 1 = rand() < 0.5 ? -1 : 1;
    const isLog = rand() < (trackId === 'brumes' ? 0.5 : 0.35);

    if (isLog) {
      const radius = 0.72;
      const offsetX = side * (hw - 1.55);
      const x = cx + offsetX;
      const y = getGroundInfo(x, z, trackId).height;
      obstacles.push({
        id: obsId++,
        kind: 'log',
        x,
        z,
        y,
        radius,
        height: 0.7,
        yaw: getTrackTangentYaw(z, trackId) + (rand() - 0.5) * 0.25,
        scale: 1,
        tint: rand(),
      });
    } else {
      const scale = 0.78 + rand() * 0.42;
      const radius = 0.85 * scale;
      const maxOff = hw - radius - 0.5;
      const minOff = Math.max(1.2, hw * 0.34);
      const offsetX = side * (minOff + rand() * Math.max(0.2, maxOff - minOff));
      const x = cx + offsetX;
      const y = getGroundInfo(x, z, trackId).height;
      obstacles.push({
        id: obsId++,
        kind: 'boulder',
        x,
        z,
        y,
        radius,
        height: 1.15 * scale,
        yaw: rand() * Math.PI * 2,
        scale,
        tint: rand(),
      });
    }
  }

  const isBlockedByChaletOrCam = (px: number, pz: number, pad: number): boolean => {
    if (Math.hypot(px - SUMMIT_CHALET_POS.x, pz - SUMMIT_CHALET_POS.z) < SUMMIT_CHALET_POS.clearRadius + pad) {
      return true;
    }
    if (pz > -5.5 && pz < 14 && px > 2.0 && px < 14.5) return true;
    return false;
  };

  // Optimized alpine forest density for long 1.4-1.8km trails
  const treeStep = trackId === 'pins' || trackId === 'brumes' ? 6.0 : 7.4;
  for (let z = 30; z >= -config.length - 56; z -= treeStep) {
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    if (getBridgeAtZ(z, trackId)) continue;

    for (const side of [-1, 1] as const) {
      const layers = trackId === 'pins' || trackId === 'brumes' ? 4 : 3;
      for (let l = 0; l < layers; l++) {
        if (rand() < 0.16) continue;
        const dist = hw + 2.4 + l * 6.8 + rand() * 4.5;
        const tx = cx + side * dist + (rand() - 0.5) * 2.8;
        const tz = z + (rand() - 0.5) * 3.8;
        const info = getGroundInfo(tx, tz, trackId);
        if (info.distFromCenter < hw + 1.9) continue;
        if (isBlockedByChaletOrCam(tx, tz, 1.4)) continue;

        const isTree = trackId === 'granit' ? rand() < 0.58 : rand() < 0.88;
        if (isTree) {
          const scale = 0.8 + rand() * 1.1;
          scenicTrees.push({
            id: scenicTrees.length,
            kind: 'pine',
            x: tx,
            z: tz,
            y: info.height - 0.34,
            radius: 0.72 * scale,
            height: 7.4 * scale,
            yaw: rand() * Math.PI * 2,
            scale,
            tint: rand(),
          });
        } else {
          const scale = 1.0 + rand() * 2.2;
          scenicRocks.push({
            id: scenicRocks.length,
            kind: 'boulder',
            x: tx,
            z: tz,
            y: info.height - 0.36,
            radius: 1.1 * scale,
            height: 1.5 * scale,
            yaw: rand() * Math.PI * 2,
            scale,
            tint: rand(),
          });
        }
      }
    }
  }

  for (let d = 22; d < config.length - 18; d += 18) {
    const z = -d;
    if (getBridgeAtZ(z, trackId)) continue;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    const side: -1 | 1 = rand() < 0.5 ? -1 : 1;
    const tx = cx + side * (hw + 1.6 + rand() * 0.85);
    if (isBlockedByChaletOrCam(tx, z, 0.5)) continue;
    const ty = getGroundInfo(tx, z, trackId).height;
    const scale = 0.72 + rand() * 0.65;
    scenicRocks.push({
      id: scenicRocks.length,
      kind: 'boulder',
      x: tx,
      z,
      y: ty - 0.28,
      radius: 0.65 * scale,
      height: 0.8 * scale,
      yaw: rand() * Math.PI * 2,
      scale: scale * 0.68,
      tint: rand(),
    });
  }

  const scenicShrubs: ShrubDef[] = [];
  for (let z = 22; z >= -config.length - 36; z -= 6.5) {
    if (getBridgeAtZ(z, trackId)) continue;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    for (const side of [-1, 1] as const) {
      if (rand() < 0.25) continue;
      const dist = hw + 0.9 + rand() * 4.2;
      const sx = cx + side * dist;
      const sz = z + (rand() - 0.5) * 3.0;
      if (isBlockedByChaletOrCam(sx, sz, -0.6)) continue;
      const sy = getGroundInfo(sx, sz, trackId).height;
      scenicShrubs.push({
        x: sx,
        z: sz,
        y: sy - 0.14,
        scale: 0.65 + rand() * 0.9,
        yaw: rand() * Math.PI * 2,
        tint: rand(),
      });
    }
  }

  const scenicFlowers: FlowerDef[] = [];
  for (let z = 18; z >= -config.length - 20; z -= 5.8) {
    if (getBridgeAtZ(z, trackId)) continue;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    for (const side of [-1, 1] as const) {
      if (rand() < 0.4) continue;
      const fx = cx + side * (hw + 0.6 + rand() * 3.5);
      const fz = z + (rand() - 0.5) * 2.2;
      if (isBlockedByChaletOrCam(fx, fz, -0.8)) continue;
      const fy = getGroundInfo(fx, fz, trackId).height;
      scenicFlowers.push({
        x: fx,
        z: fz,
        y: fy + 0.12,
        scale: 0.7 + rand() * 0.85,
        colorIndex: Math.floor(rand() * 3) as 0 | 1 | 2,
      });
    }
  }

  const pebbles: PebbleDef[] = [];
  for (let d = 8; d < config.length - 8; d += 4.8) {
    const z = -d;
    if (getBridgeAtZ(z, trackId)) continue;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    const side: -1 | 1 = rand() < 0.5 ? -1 : 1;
    const px = cx + side * (hw - 0.9 + rand() * 1.1);
    const py = getGroundInfo(px, z, trackId).height;
    pebbles.push({
      x: px,
      z: z + (rand() - 0.5) * 1.4,
      y: py + 0.02,
      scale: 0.45 + rand() * 0.85,
      yaw: rand() * Math.PI * 2,
    });
  }

  const chevronSigns: ChevronSignDef[] = [];
  for (let d = 64; d < config.length - 44; d += 36) {
    const z = -d;
    if (getBridgeAtZ(z, trackId)) continue;
    const cx = getTrackCenterX(z, trackId);
    const cAhead = getTrackCenterX(z - 14, trackId);
    const cBehind = getTrackCenterX(z + 14, trackId);
    const curve = cAhead - 2 * cx + cBehind;
    if (Math.abs(curve) < 0.72) continue;
    const turnDir: -1 | 1 = curve > 0 ? 1 : -1;
    const outSide: -1 | 1 = (turnDir * -1) as -1 | 1;
    const hw = getTrailHalfWidth(z, trackId);
    const yaw = getTrackTangentYaw(z, trackId);
    const sx = cx + outSide * (hw + 1.05) * Math.cos(yaw);
    const sz = z + outSide * (hw + 1.05) * Math.sin(yaw);
    const sy = getGroundInfo(sx, sz, trackId).height;
    chevronSigns.push({
      x: sx,
      z: sz,
      y: sy,
      yaw,
      turnDir,
    });
  }

  const finishZ = -config.length;
  const finishX = getTrackCenterX(finishZ, trackId);
  const finishY = getTrackElevation(finishZ, trackId);
  const finishYaw = getTrackTangentYaw(finishZ, trackId);

  return {
    config,
    obstacles,
    scenicTrees,
    scenicRocks,
    scenicShrubs,
    scenicFlowers,
    pebbles,
    chevronSigns,
    ramps,
    bonusGates,
    surfaceZones,
    puddles,
    forks,
    checkpoints,
    bridges,
    flags,
    finishZ,
    finishX,
    finishY,
    finishYaw,
  };
}

export function generateGoldPaceGhost(track: TrackData, sampleCount = 120): GhostSample[] {
  const samples: GhostSample[] = [];
  const totalTime = track.config.goldTime;
  const len = track.config.length;
  for (let i = 0; i <= sampleCount; i++) {
    const frac = i / sampleCount;
    const t = frac * totalTime;
    const z = -frac * len;
    const x = getTrackCenterX(z, track.config.id);
    const y = getGroundInfo(x, z, track.config.id).height;
    const yaw = getTrackTangentYaw(z, track.config.id);
    const yAhead = getTrackElevation(z - 2.0, track.config.id);
    const yBehind = getTrackElevation(z + 2.0, track.config.id);
    const pitch = Math.atan2(yAhead - yBehind, 4.0) * 0.7;
    samples.push({
      t: Number(t.toFixed(2)),
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
      z: Number(z.toFixed(2)),
      yaw: Number(yaw.toFixed(3)),
      pitch: Number(pitch.toFixed(3)),
      roll: 0,
    });
  }
  return samples;
}

export function calculateMedal(track: TrackConfig, elapsedTime: number, crashedTooMany: boolean): Medal {
  if (crashedTooMany) return 'aucune';
  if (elapsedTime <= track.goldTime) return 'or';
  if (elapsedTime <= track.silverTime) return 'argent';
  if (elapsedTime <= track.bronzeTime) return 'bronze';
  return 'aucune';
}

export function formatTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatDelta(deltaSeconds: number): string {
  const sign = deltaSeconds <= 0 ? '-' : '+';
  return `${sign}${Math.abs(deltaSeconds).toFixed(1)}s`;
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}
