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
  RiverDef,
  ShrubDef,
  SkinnyDef,
  SurfaceType,
  SurfaceZoneDef,
  TrackConfig,
  TrackData,
  TrackId,
  TrailFlagDef,
  WarningSignDef,
  WaterfallDef,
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
    subtitle: 'Grande descente alpine · Rivières & forêt',
    difficulty: 'Facile',
    difficultyColor: '#3FA35C',
    defaultWeather: 'clear',
    length: 3200,
    maxDrop: 540,
    goldTime: 145,
    silverTime: 195,
    bronzeTime: 260,
    curveAmpA: 42,
    curveFreqA: 0.0115,
    curveAmpB: 18,
    curveFreqB: 0.024,
    curvePhase: 0.45,
    steepness: 0.178,
    narrowFactor: 0.96,
    palette: {
      skyZenith: '#2E5378',
      skyMid: '#799BB5',
      skyHorizon: '#F2C99A',
      fogColor: '#E8C39C',
      fogDensity: 0.004,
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
};

export const TRACK_LIST: TrackConfig[] = [TRACK_CONFIGS.pins];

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

export function getBridgesForTrack(_trackId: TrackId): BridgeDef[] {
  return [
    { id: 0, startZ: -310, endZ: -354, width: 5.6 },
    { id: 1, startZ: -790, endZ: -836, width: 5.5 },
    { id: 2, startZ: -1290, endZ: -1336, width: 5.5 },
    { id: 3, startZ: -1810, endZ: -1856, width: 5.6 },
    { id: 4, startZ: -2340, endZ: -2386, width: 5.5 },
    { id: 5, startZ: -2820, endZ: -2864, width: 5.6 },
  ];
}

/** Long winding alpine side rivers to skirt along the trail + shallow fordable crossings. */
export function getRiversForTrack(_trackId: TrackId): RiverDef[] {
  return [
    // Long valley rivers running right beside the trail embankment
    { id: 0, startZ: -110, endZ: -290, side: 1, sideOffset: 7.4, width: 5.2 },
    { id: 1, startZ: -380, endZ: -760, side: -1, sideOffset: 7.0, width: 6.2 },
    { id: 2, startZ: -870, endZ: -1255, side: 1, sideOffset: 7.2, width: 6.0 },
    { id: 3, startZ: -1380, endZ: -1780, side: -1, sideOffset: 7.5, width: 6.8 },
    { id: 4, startZ: -1900, endZ: -2300, side: 1, sideOffset: 7.2, width: 6.4 },
    { id: 5, startZ: -2430, endZ: -2790, side: -1, sideOffset: 7.4, width: 6.2 },
    { id: 6, startZ: -2900, endZ: -3150, side: 1, sideOffset: 7.8, width: 5.8 },
    // Shallow fordable gravel stream crossings across the trail
    { id: 10, startZ: -590, endZ: -604, side: 1, sideOffset: 0, width: 11.5, isCrossing: true },
    { id: 11, startZ: -1580, endZ: -1596, side: -1, sideOffset: 0, width: 12.0, isCrossing: true },
    { id: 12, startZ: -2110, endZ: -2126, side: 1, sideOffset: 0, width: 12.0, isCrossing: true },
    { id: 13, startZ: -2620, endZ: -2636, side: -1, sideOffset: 0, width: 11.5, isCrossing: true },
  ];
}

/** Narrow elevated wooden plank catwalks (skinnies) along scenic sections with wide bypass open. */
export function getSkinniesForTrack(_trackId: TrackId): SkinnyDef[] {
  return [
    { id: 0, startZ: -210, endZ: -242, sideOffset: -2.0, width: 1.05, height: 0.44 },
    { id: 1, startZ: -910, endZ: -940, sideOffset: 2.0, width: 1.02, height: 0.46 },
    { id: 2, startZ: -1700, endZ: -1732, sideOffset: -1.9, width: 1.02, height: 0.48 },
    { id: 3, startZ: -2455, endZ: -2485, sideOffset: 1.9, width: 1.02, height: 0.46 },
  ];
}

export function getSurfaceZonesForTrack(_trackId: TrackId): SurfaceZoneDef[] {
  return [
    { startZ: -185, endZ: -255, kind: 'roots' },
    { startZ: -455, endZ: -535, kind: 'mud' },
    { startZ: -660, endZ: -735, kind: 'roots' },
    { startZ: -950, endZ: -1030, kind: 'mud' },
    { startZ: -1150, endZ: -1230, kind: 'roots' },
    { startZ: -1450, endZ: -1530, kind: 'mud' },
    { startZ: -1680, endZ: -1755, kind: 'roots' },
    { startZ: -1980, endZ: -2060, kind: 'mud' },
    { startZ: -2200, endZ: -2275, kind: 'roots' },
    { startZ: -2490, endZ: -2575, kind: 'mud' },
    { startZ: -2710, endZ: -2775, kind: 'roots' },
    { startZ: -2960, endZ: -3040, kind: 'mud' },
  ];
}

export function getForkZonesForTrack(trackId: TrackId): ForkDef[] {
  const cfg = TRACK_CONFIGS[trackId];
  const rawDefs: Array<{ d: number; len: number; riskSide: -1 | 1; riskLabel: string; safeLabel: string }> = [
    { d: 685, len: 92, riskSide: 1, riskLabel: 'Ligne rivière', safeLabel: 'Ligne haute' },
    { d: 1410, len: 96, riskSide: -1, riskLabel: 'Ligne freeride', safeLabel: 'Flow facile' },
    { d: 2170, len: 94, riskSide: 1, riskLabel: 'Ligne rapide', safeLabel: 'Berms' },
    { d: 2740, len: 88, riskSide: -1, riskLabel: 'Ligne noire', safeLabel: 'Ligne sûre' },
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
  const startBlend = smoothstep(20, 72, d);
  const endBlend = 1 - smoothstep(cfg.length - 70, cfg.length - 10, d);
  const env = startBlend * endBlend;
  const waveA = Math.sin(d * cfg.curveFreqA + cfg.curvePhase) * cfg.curveAmpA;
  const waveB = Math.sin(d * cfg.curveFreqB - 0.55) * cfg.curveAmpB;
  const chicane = Math.sin(d * (cfg.curveFreqB * 1.75) + cfg.curvePhase * 1.7) * 6.8;
  const switchbackPhase = d * 0.0072 + cfg.curvePhase * 0.6;
  const s = Math.sin(switchbackPhase);
  const hairpin = Math.sign(s) * Math.pow(Math.abs(s), 0.78) * 18;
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
  if (d < 30) return 5.1;
  if (d > cfg.length - 44) return 6.0;

  const forks = getForkZonesForTrack(trackId);
  for (let i = 0; i < forks.length; i++) {
    const f = forks[i];
    if (z <= f.startZ + 12 && z >= f.endZ - 12) {
      const span = Math.abs(f.startZ - f.endZ) + 24;
      const t = (f.startZ + 12 - z) / span;
      const flare = Math.sin(Math.max(0, Math.min(1, t)) * Math.PI);
      return 4.8 + flare * 2.8;
    }
  }

  const pulse = Math.sin(d * 0.026 + cfg.curvePhase) * 0.55;
  const base = (4.65 + pulse) * cfg.narrowFactor;
  return Math.max(3.6, Math.min(5.8, base));
}

export function getTrackElevation(z: number, trackId: TrackId): number {
  const cfg = TRACK_CONFIGS[trackId];
  const d = Math.max(0, -z);
  const clampedD = Math.min(d, cfg.length + 55);

  const runLength = cfg.length;
  const t = Math.min(1, clampedD / runLength);
  const baseDrop = -cfg.maxDrop * (0.8 * t + 0.2 * Math.sin(t * Math.PI * 0.5));

  const env = smoothstep(4, 24, clampedD) * (1 - smoothstep(runLength - 40, runLength - 2, clampedD));
  const rollers =
    Math.sin(clampedD * 0.036) * 3.1 +
    Math.sin(clampedD * 0.088 + 0.8) * 1.1 +
    Math.sin(clampedD * 0.014 + 1.4) * 3.8;

  const extraAfterFinish = d > runLength ? -(d - runLength) * 0.02 : 0;
  const behindSpawn = z > 0 ? z * 0.08 : 0;

  return 420 + baseDrop + rollers * env + extraAfterFinish + behindSpawn;
}

export function getBridgeAtZ(z: number, trackId: TrackId): BridgeDef | null {
  const bridges = getBridgesForTrack(trackId);
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    if (z <= b.startZ && z >= b.endZ) return b;
  }
  return null;
}

/** Continuous sculpted gorge depression underneath bridges (zero cliff tears at bridge approaches). */
export function getBridgeGorgeFactor(x: number, z: number, trackId: TrackId): { factor: number; bridge: BridgeDef | null } {
  const bridges = getBridgesForTrack(trackId);
  const centerX = getTrackCenterX(z, trackId);
  const absRawDx = Math.abs(x - centerX);
  let maxFactor = 0;
  let matched: BridgeDef | null = null;
  for (let i = 0; i < bridges.length; i++) {
    const b = bridges[i];
    if (z <= b.startZ && z >= b.endZ) {
      const zIn = smoothstep(b.startZ - 0.5, b.startZ - 10.5, z);
      const zOut = smoothstep(b.endZ + 0.5, b.endZ + 10.5, z);
      const zMask = zIn * zOut;
      const xMask = 1 - smoothstep(10, 34, absRawDx);
      const f = zMask * xMask;
      if (f > maxFactor) {
        maxFactor = f;
        matched = b;
      }
    }
  }
  return { factor: maxFactor, bridge: matched };
}

/** Smooth shallow depression factor for winding alpine side rivers next to the trail. */
export function getRiverChannelFactor(x: number, z: number, trackId: TrackId): number {
  const rivers = getRiversForTrack(trackId);
  const centerX = getTrackCenterX(z, trackId);
  const rawDx = x - centerX;
  let maxF = 0;
  for (let i = 0; i < rivers.length; i++) {
    const rv = rivers[i];
    if (rv.isCrossing) continue;
    if (z > rv.startZ + 8 || z < rv.endZ - 8) continue;
    const zIn = smoothstep(rv.startZ + 8, rv.startZ - 14, z);
    const zOut = smoothstep(rv.endZ - 8, rv.endZ + 14, z);
    const meander = Math.sin(z * 0.045 + rv.id * 1.9) * 1.25;
    const riverX = rv.side * (rv.sideOffset + meander);
    const dist = Math.abs(rawDx - riverX);
    const halfW = rv.width * 0.62;
    const xMask = 1 - smoothstep(halfW * 0.4, halfW + 1.8, dist);
    const f = zIn * zOut * xMask;
    if (f > maxF) maxF = f;
  }
  return maxF;
}

/** True terrain surface elevation (gorge bed under bridges, shallow riverbeds beside trail, natural berms elsewhere). */
export function getTerrainHeight(
  x: number,
  z: number,
  trackId: TrackId,
): { height: number; surface: SurfaceType; bankSlope: number; distFromCenter: number; halfWidth: number } {
  const centerX = getTrackCenterX(z, trackId);
  const halfWidth = getTrailHalfWidth(z, trackId);
  const slopeDxDz = (getTrackCenterX(z - 1.0, trackId) - getTrackCenterX(z + 1.0, trackId)) * 0.5;
  const perpScale = Math.min(2.6, Math.hypot(1, slopeDxDz));
  const rawDx = x - centerX;
  const dx = rawDx / perpScale;
  const absDx = Math.abs(dx);
  const baseElev = getTrackElevation(z, trackId);

  const curveNext = getTrackCenterX(z - 4.5, trackId);
  const curvePrev = getTrackCenterX(z + 4.5, trackId);
  const curvature = (curveNext - 2 * centerX + curvePrev) / 20.25;
  const gateBermFade = smoothstep(14, 34, Math.max(0, -z));
  const { factor: gorgeFactor } = getBridgeGorgeFactor(x, z, trackId);
  const bermSlope = Math.max(-0.3, Math.min(0.3, -curvature * 32)) * gateBermFade * (1 - gorgeFactor);
  const bermLip = 0.42 * (1 - gorgeFactor);

  const gorgeDrop = gorgeFactor * 5.2;

  if (absDx <= halfWidth) {
    // Positive curvature bends right (+X), so bermSlope < 0 raises the LEFT (outside) wall.
    const bankLift = Math.max(-1.25, Math.min(1.45, dx * bermSlope * 0.72));
    const edgeFactor = Math.max(0, (absDx / halfWidth - 0.62) / 0.38);
    const lip = edgeFactor * edgeFactor * bermLip;
    const surface: SurfaceType = getSurfaceZoneAtZ(z, trackId)?.kind ?? 'trail';

    return {
      height: baseElev + bankLift + lip - gorgeDrop,
      surface,
      bankSlope: bermSlope,
      distFromCenter: absDx,
      halfWidth,
    };
  }

  const overflow = absDx - halfWidth;
  const edgeBankLift = Math.max(-1.25, Math.min(1.45, Math.sign(dx) * halfWidth * bermSlope * 0.72)) + bermLip;
  const valleyAmp = 0.32;
  const ridgeNoise =
    Math.sin(x * 0.085 + z * 0.065) * 1.1 + Math.cos(x * 0.042 - z * 0.048) * 1.95;
  const riverFactor = getRiverChannelFactor(x, z, trackId);
  const hillRise =
    (Math.pow(overflow, 1.2) * valleyAmp + smoothstep(2, 18, overflow) * ridgeNoise) *
    (1 - gorgeFactor * 0.78) *
    (1 - riverFactor * 0.85);
  const riverDrop = riverFactor * 1.35;

  const surface: SurfaceType = overflow > 9.0 ? 'rock' : 'grass';

  return {
    height: baseElev + edgeBankLift + hillRise - gorgeDrop - riverDrop,
    surface,
    bankSlope: 0,
    distFromCenter: absDx,
    halfWidth,
  };
}

/** Exact riding surface height including bridge decks, slope-aligned ramps, puddles & shallow river crossings. */
export function getGroundInfo(
  x: number,
  z: number,
  trackId: TrackId,
  ramps?: RampDef[],
  puddles?: PuddleDef[],
): { height: number; surface: SurfaceType; bankSlope: number; distFromCenter: number; halfWidth: number } {
  const centerX = getTrackCenterX(z, trackId);
  const slopeDxDz = (getTrackCenterX(z - 1.0, trackId) - getTrackCenterX(z + 1.0, trackId)) * 0.5;
  const perpScale = Math.min(2.6, Math.hypot(1, slopeDxDz));
  const absDx = Math.abs((x - centerX) / perpScale);
  const baseElev = getTrackElevation(z, trackId);

  const bridge = getBridgeAtZ(z, trackId);
  if (bridge && absDx <= bridge.width * 0.5) {
    const blendIn = smoothstep(bridge.startZ + 0.5, bridge.startZ - 2.2, z);
    const blendOut = smoothstep(bridge.endZ - 0.5, bridge.endZ + 2.2, z);
    const deckLift = 0.18 * blendIn * blendOut;
    return {
      height: baseElev + deckLift,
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
      if (Math.abs(localRight) <= r.width * 0.5 && localFwd >= -halfL && localFwd <= halfL) {
        const u = Math.max(0, Math.min(1, (localFwd + halfL) / r.length));
        const backY = r.backY ?? r.y;
        const frontY = r.frontY ?? r.y;
        const slopeBaseY = backY + (frontY - backY) * u;
        const rampLift = Math.pow(u, 1.32) * r.height;
        return {
          height: slopeBaseY + rampLift,
          surface: 'ramp',
          bankSlope: 0,
          distFromCenter: absDx,
          halfWidth: getTrailHalfWidth(z, trackId),
        };
      }
    }
  }

  const terrain = getTerrainHeight(x, z, trackId);
  // Check narrow elevated wooden skinnies along scenic trail edges
  const skinnies = getSkinniesForTrack(trackId);
  for (let i = 0; i < skinnies.length; i++) {
    const sk = skinnies[i];
    if (z <= sk.startZ && z >= sk.endZ) {
      const signedDx = (x - centerX) / perpScale;
      if (Math.abs(signedDx - sk.sideOffset) <= sk.width * 0.56) {
        const blendIn = smoothstep(sk.startZ, sk.startZ - 2.6, z);
        const blendOut = smoothstep(sk.endZ, sk.endZ + 2.6, z);
        const deckBase = getTerrainHeight(centerX + sk.sideOffset * perpScale, z, trackId).height;
        return {
          height: deckBase + sk.height * blendIn * blendOut,
          surface: 'bridge',
          bankSlope: 0,
          distFromCenter: absDx,
          halfWidth: terrain.halfWidth,
        };
      }
    }
  }
  if (terrain.distFromCenter <= terrain.halfWidth) {
    // Check shallow fordable stream crossings
    const rivers = getRiversForTrack(trackId);
    for (let i = 0; i < rivers.length; i++) {
      const rv = rivers[i];
      if (rv.isCrossing && z <= rv.startZ && z >= rv.endZ) {
        return { ...terrain, surface: 'water' };
      }
    }
    if (puddles) {
      for (let i = 0; i < puddles.length; i++) {
        const pd = puddles[i];
        const cos = Math.cos(pd.yaw);
        const sin = Math.sin(pd.yaw);
        const rxWorld = x - pd.x;
        const rzWorld = z - pd.z;
        const lx = (rxWorld * cos + rzWorld * sin) / pd.radiusX;
        const lz = (-rxWorld * sin + rzWorld * cos) / pd.radiusZ;
        if (lx * lx + lz * lz <= 1.0) {
          return { ...terrain, surface: 'water' };
        }
      }
    }
  }
  return terrain;
}

export function buildTrackData(trackId: TrackId): TrackData {
  const config = TRACK_CONFIGS[trackId];
  const rand = mulberry32(42109);
  const bridges = getBridgesForTrack(trackId);
  const rivers = getRiversForTrack(trackId);
  const skinnies = getSkinniesForTrack(trackId);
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

  // 5 well-spaced checkpoints across the 3.2km alpine descent
  const checkpointCount = 5;
  for (let i = 1; i <= checkpointCount; i++) {
    const z = -Math.round((config.length / (checkpointCount + 1)) * i);
    let adjZ = getBridgeAtZ(z, trackId) ? z + 38 : z;
    if (rivers.some((r) => r.isCrossing && adjZ <= r.startZ + 14 && adjZ >= r.endZ - 14)) {
      adjZ -= 28;
    }
    if (getBridgeAtZ(adjZ, trackId)) adjZ -= 42;
    checkpoints.push({
      index: i,
      x: getTrackCenterX(adjZ, trackId),
      z: adjZ,
      y: getTrackElevation(adjZ, trackId),
      halfWidth: getTrailHalfWidth(adjZ, trackId) + 0.6,
      yaw: getTrackTangentYaw(adjZ, trackId),
    });
  }

  // Wet puddles inside mud zones
  surfaceZones.forEach((zn) => {
    if (zn.kind !== 'mud') return;
    const z = zn.startZ - (zn.startZ - zn.endZ) * 0.5;
    const cx = getTrackCenterX(z, trackId);
    const off = (rand() - 0.5) * 3.0;
    const px = cx + off;
    const py = getGroundInfo(px, z, trackId).height;
    puddles.push({
      id: puddles.length,
      x: px,
      z,
      y: py + 0.04,
      radiusX: 2.0 + rand() * 0.9,
      radiusZ: 3.0 + rand() * 1.4,
      yaw: getTrackTangentYaw(z, trackId),
    });
  });

  const makeRamp = (id: number, x: number, z: number, width: number, length: number, height: number, kind: 'kicker' | 'double'): RampDef => {
    const yaw = getTrackTangentYaw(z, trackId);
    const halfL = length * 0.5;
    const fwdX = Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const backY = getTerrainHeight(x - fwdX * halfL, z - fwdZ * halfL, trackId).height;
    const frontY = getTerrainHeight(x + fwdX * halfL, z + fwdZ * halfL, trackId).height;
    const midY = getTerrainHeight(x, z, trackId).height;
    return {
      id,
      x,
      z,
      y: midY,
      backY,
      frontY,
      width,
      length,
      height,
      yaw,
      kind,
    };
  };

  // Flowy kickers & doubles across the 3.2km descent
  const rampStep = 165;
  let rampId = 0;
  for (let d = 88; d < config.length - 82; d += rampStep) {
    const z = -d;
    if (getBridgeAtZ(z, trackId) || getBridgeAtZ(z + 18, trackId) || getBridgeAtZ(z - 18, trackId)) continue;
    if (skinnies.some((s) => z <= s.startZ + 12 && z >= s.endZ - 12)) continue;
    if (rivers.some((r) => r.isCrossing && z <= r.startZ + 12 && z >= r.endZ - 12)) continue;
    if (checkpoints.some((c) => Math.abs(c.z - z) < 22)) continue;
    const hw = getTrailHalfWidth(z, trackId);
    const offset = rampId % 2 === 0 ? -0.5 : 0.5;
    const x = getTrackCenterX(z, trackId) + offset;
    const isDouble = rampId % 3 === 1;
    ramps.push(
      makeRamp(
        rampId++,
        x,
        z,
        Math.min(isDouble ? 3.3 : 2.9, hw * 0.65),
        isDouble ? 6.2 : 5.4,
        isDouble ? 1.55 : 1.28,
        isDouble ? 'double' : 'kicker',
      ),
    );
  }

  // Extra risk-line kickers inside each fork split
  forks.forEach((f) => {
    const midZ = Math.round((f.startZ + f.endZ) * 0.5);
    const cx = getTrackCenterX(midZ, trackId);
    const rx = cx + f.riskSide * 4.2;
    ramps.push(makeRamp(rampId++, rx, midZ, 2.9, 5.8, 1.72, 'double'));
  });

  // Slalom bonus gates & radar speed traps spaced cleanly across 3.2km
  const gateFracs: Array<{ frac: number; kind: 'slalom' | 'radar'; off: number }> = [
    { frac: 0.06, kind: 'slalom', off: -1.6 },
    { frac: 0.16, kind: 'radar', off: 0 },
    { frac: 0.27, kind: 'slalom', off: 1.6 },
    { frac: 0.38, kind: 'radar', off: 0 },
    { frac: 0.49, kind: 'slalom', off: -1.6 },
    { frac: 0.60, kind: 'radar', off: 0 },
    { frac: 0.72, kind: 'slalom', off: 1.6 },
    { frac: 0.83, kind: 'radar', off: 0 },
    { frac: 0.93, kind: 'radar', off: 0 },
  ];
  gateFracs.forEach((g, idx) => {
    const z = -Math.round(config.length * g.frac);
    if (getBridgeAtZ(z, trackId)) return;
    if (checkpoints.some((c) => Math.abs(c.z - z) < 22)) return;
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

  // Trail-edge guide flags (slightly wider spacing for 3.2km perf)
  for (let d = 18; d < config.length - 16; d += 36) {
    const z = -d;
    if (getBridgeAtZ(z, trackId)) continue;
    if (rivers.some((r) => r.isCrossing && z <= r.startZ + 4 && z >= r.endZ - 4)) continue;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    const yaw = getTrackTangentYaw(z, trackId);
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    const sides: (-1 | 1)[] = d % 72 === 18 ? [-1, 1] : [Math.floor(d / 36) % 2 === 0 ? 1 : -1];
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

  // Sparse, natural trail obstacles: mostly fallen timber logs on outer edges, VERY few rocks on-trail!
  let obsId = 0;
  const stepZ = 82;
  for (let d = 130; d < config.length - 60; d += stepZ + Math.round(rand() * 28)) {
    const z = -d;
    if (getBridgeAtZ(z, trackId)) continue;
    if (skinnies.some((s) => z <= s.startZ + 8 && z >= s.endZ - 8)) continue;
    if (rivers.some((r) => r.isCrossing && z <= r.startZ + 14 && z >= r.endZ - 14)) continue;
    if (checkpoints.some((c) => Math.abs(c.z - z) < 24)) continue;
    if (ramps.some((r) => Math.abs(r.z - z) < 22)) continue;
    if (bonusGates.some((g) => Math.abs(g.z - z) < 20)) continue;
    if (forks.some((f) => z <= f.startZ + 10 && z >= f.endZ - 10)) continue;

    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    const trackYaw = getTrackTangentYaw(z, trackId);
    const cosY = Math.cos(trackYaw);
    const sinY = Math.sin(trackYaw);
    const side: -1 | 1 = rand() < 0.5 ? -1 : 1;
    const isLog = rand() < 0.74;

    if (isLog) {
      const yaw = trackYaw + (rand() - 0.5) * 0.22;
      const halfLength = 1.45;
      const edgeDist = Math.max(2.2, hw - 0.55);
      const x = cx + side * edgeDist * cosY;
      const oz = z + side * edgeDist * sinY;
      const y = getTerrainHeight(x, oz, trackId).height;
      obstacles.push({
        id: obsId++,
        kind: 'log',
        x,
        z: oz,
        y,
        radius: 0.34,
        halfLength,
        height: 0.68,
        yaw,
        scale: 1,
        tint: rand(),
      });
    } else {
      const scale = 0.56 + rand() * 0.26;
      const radius = 0.96 * scale;
      const edgeDist = Math.max(2.4, hw - radius * 0.35);
      const x = cx + side * edgeDist * cosY;
      const oz = z + side * edgeDist * sinY;
      const y = getTerrainHeight(x, oz, trackId).height;
      obstacles.push({
        id: obsId++,
        kind: 'boulder',
        x,
        z: oz,
        y,
        radius,
        height: 1.05 * scale,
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

  // Lush alpine pine & golden larch forest across 3.2km (skipping rivers & bridge gorges)
  const treeStep = 8.4;
  for (let z = 30; z >= -config.length - 56; z -= treeStep) {
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    if (getBridgeAtZ(z, trackId) || getBridgeAtZ(z + 8, trackId) || getBridgeAtZ(z - 8, trackId)) continue;

    for (const side of [-1, 1] as const) {
      const layers = 3;
      for (let l = 0; l < layers; l++) {
        if (rand() < 0.14) continue;
        const dist = hw + 3.0 + l * 7.6 + rand() * 4.5;
        const tx = cx + side * dist + (rand() - 0.5) * 2.8;
        const tz = z + (rand() - 0.5) * 3.8;
        if (getBridgeGorgeFactor(tx, tz, trackId).factor > 0.22) continue;
        if (getRiverChannelFactor(tx, tz, trackId) > 0.2) continue;
        const info = getTerrainHeight(tx, tz, trackId);
        if (info.distFromCenter < hw + 2.4) continue;
        if (isBlockedByChaletOrCam(tx, tz, 1.4)) continue;

        const isTree = rand() < 0.9;
        if (isTree) {
          const scale = 0.84 + rand() * 1.05;
          scenicTrees.push({
            id: scenicTrees.length,
            kind: 'pine',
            x: tx,
            z: tz,
            y: info.height,
            radius: 0.34 * scale,
            height: 7.4 * scale,
            yaw: rand() * Math.PI * 2,
            scale,
            tint: rand(),
          });
        } else {
          const scale = 0.85 + rand() * 1.4;
          scenicRocks.push({
            id: scenicRocks.length,
            kind: 'boulder',
            x: tx,
            z: tz,
            y: info.height,
            radius: 0.96 * scale,
            height: 1.3 * scale,
            yaw: rand() * Math.PI * 2,
            scale,
            tint: rand(),
          });
        }
      }
    }
  }

  // Smooth scenic boulders lining riverbanks strictly outside the riding line & bridges
  rivers.forEach((rv) => {
    if (rv.isCrossing) return;
    for (let z = rv.startZ - 8; z >= rv.endZ + 8; z -= 18) {
      const cx = getTrackCenterX(z, trackId);
      const meander = Math.sin(z * 0.045 + rv.id * 1.9) * 1.25;
      const bankSide = rand() < 0.5 ? -1 : 1;
      const scale = 0.52 + rand() * 0.58;
      const radius = 0.98 * scale;
      const rx = cx + rv.side * (rv.sideOffset + meander + bankSide * (rv.width * 0.48 + rand() * 0.95));
      if (getBridgeGorgeFactor(rx, z, trackId).factor > 0.16) continue;
      if (isBlockedByChaletOrCam(rx, z, 1.2)) continue;
      if (checkpoints.some((c) => Math.abs(c.z - z) < 10)) continue;
      const info = getTerrainHeight(rx, z, trackId);
      if (info.distFromCenter < info.halfWidth + radius + 1.5) continue;
      scenicRocks.push({
        id: scenicRocks.length,
        kind: 'boulder',
        x: rx,
        z,
        y: info.height,
        radius,
        height: 0.95 * scale,
        yaw: rand() * Math.PI * 2,
        scale,
        tint: rand(),
      });
    }
  });

  const scenicShrubs: ShrubDef[] = [];
  for (let z = 22; z >= -config.length - 36; z -= 9.5) {
    if (getBridgeAtZ(z, trackId) || getBridgeAtZ(z + 6, trackId) || getBridgeAtZ(z - 6, trackId)) continue;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    for (const side of [-1, 1] as const) {
      if (rand() < 0.25) continue;
      const dist = hw + 1.2 + rand() * 4.2;
      const sx = cx + side * dist;
      const sz = z + (rand() - 0.5) * 3.0;
      if (isBlockedByChaletOrCam(sx, sz, -0.6)) continue;
      if (getBridgeGorgeFactor(sx, sz, trackId).factor > 0.25) continue;
      if (getRiverChannelFactor(sx, sz, trackId) > 0.45) continue;
      const sy = getTerrainHeight(sx, sz, trackId).height;
      scenicShrubs.push({
        x: sx,
        z: sz,
        y: sy,
        scale: 0.65 + rand() * 0.82,
        yaw: rand() * Math.PI * 2,
        tint: rand(),
      });
    }
  }

  const scenicFlowers: FlowerDef[] = [];
  for (let z = 18; z >= -config.length - 20; z -= 9.0) {
    if (getBridgeAtZ(z, trackId) || getBridgeAtZ(z + 6, trackId) || getBridgeAtZ(z - 6, trackId)) continue;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    for (const side of [-1, 1] as const) {
      if (rand() < 0.35) continue;
      const fx = cx + side * (hw + 0.9 + rand() * 3.0);
      const fz = z + (rand() - 0.5) * 2.2;
      if (isBlockedByChaletOrCam(fx, fz, -0.8)) continue;
      if (getBridgeGorgeFactor(fx, fz, trackId).factor > 0.25) continue;
      if (getRiverChannelFactor(fx, fz, trackId) > 0.35) continue;
      const fy = getTerrainHeight(fx, fz, trackId).height;
      scenicFlowers.push({
        x: fx,
        z: fz,
        y: fy,
        scale: 0.72 + rand() * 0.74,
        colorIndex: Math.floor(rand() * 3) as 0 | 1 | 2,
      });
    }
  }

  // Light trail-edge pebbles (greatly reduced compared to before)
  const pebbles: PebbleDef[] = [];
  for (let d = 14; d < config.length - 12; d += 12) {
    const z = -d;
    if (getBridgeAtZ(z, trackId)) continue;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    const side: -1 | 1 = rand() < 0.5 ? -1 : 1;
    const px = cx + side * (hw - 0.3 + rand() * 0.8);
    const py = getTerrainHeight(px, z, trackId).height;
    pebbles.push({
      x: px,
      z: z + (rand() - 0.5) * 1.4,
      y: py - 0.02,
      scale: 0.38 + rand() * 0.55,
      yaw: rand() * Math.PI * 2,
    });
  }

  const chevronSigns: ChevronSignDef[] = [];
  for (let d = 68; d < config.length - 44; d += 46) {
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

  // Upstream alpine warning signs before bridges, shallow river crossings, and forks
  const warningSigns: WarningSignDef[] = [];
  const pushWarningSign = (targetZ: number, side: -1 | 1, kind: 'bridge' | 'ford' | 'fork') => {
    const z = targetZ + 34;
    if (z > -20 || getBridgeAtZ(z, trackId)) return;
    const cx = getTrackCenterX(z, trackId);
    const hw = getTrailHalfWidth(z, trackId);
    const yaw = getTrackTangentYaw(z, trackId);
    const sx = cx + side * (hw + 1.15) * Math.cos(yaw);
    const sz = z + side * (hw + 1.15) * Math.sin(yaw);
    const sy = getTerrainHeight(sx, sz, trackId).height;
    warningSigns.push({ x: sx, z: sz, y: sy, yaw, side, kind });
  };
  bridges.forEach((b, i) => pushWarningSign(b.startZ, i % 2 === 0 ? 1 : -1, 'bridge'));
  rivers.forEach((r) => {
    if (r.isCrossing) pushWarningSign(r.startZ, r.side, 'ford');
  });
  forks.forEach((f) => pushWarningSign(f.startZ, f.riskSide, 'fork'));

  // Alpine waterfalls cascading into bridge gorges
  const waterfalls: WaterfallDef[] = [];
  [0, 1, 3, 4].forEach((bIdx, wfId) => {
    const b = bridges[bIdx];
    if (!b) return;
    const midZ = (b.startZ + b.endZ) * 0.5;
    const cx = getTrackCenterX(midZ, trackId);
    const yaw = getTrackTangentYaw(midZ, trackId);
    const side: -1 | 1 = wfId % 2 === 0 ? 1 : -1;
    const lateral = 18.5;
    const wx = cx + side * lateral * Math.cos(yaw);
    const wz = midZ + side * lateral * Math.sin(yaw);
    const bedY = getTerrainHeight(cx, midZ, trackId).height;
    waterfalls.push({
      id: wfId,
      x: wx,
      y: bedY - 0.6,
      z: wz,
      yaw: yaw + (side === 1 ? -Math.PI * 0.5 : Math.PI * 0.5),
      width: 4.8 + (wfId % 2) * 1.4,
      height: 15.5 + (wfId % 2) * 3.5,
    });
  });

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
    rivers,
    skinnies,
    warningSigns,
    waterfalls,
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
