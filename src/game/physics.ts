import { BIKE_PRESETS } from './bikes';
import { getBridgeAtZ, getGroundInfo, getTrackCenterX, getTrackElevation, getTrackTangentYaw } from './tracks';
import type {
  BikePreset,
  BikeState,
  DifficultyMode,
  InputState,
  SimEvent,
  TireCompound,
  TrackData,
  WeatherMode,
} from './types';

export interface PhysicsModifiers {
  tireCompound?: TireCompound;
  suspensionPressure?: number;
  difficulty?: DifficultyMode;
  weather?: WeatherMode;
  brakeGrade?: 'standard' | 'race';
  forkGrade?: 'standard' | 'factory';
  reducedTreeDensity?: boolean;
}

export const MAX_CRASHES = 5;
export const GRAVITY = 26.0;
export const JUMP_VELOCITY = 9.6;
export const COYOTE_TIME = 0.12;
export const JUMP_BUFFER_TIME = 0.13;
export const CRASH_FREEZE_DURATION = 0.72;
export const HITSTOP_DURATION = 0.055;
export const FLOW_WINDOW = 4.6;
export const RECOVERY_WINDOW = 0.55;

export function createInitialBikeState(track: TrackData, freeRide = false): BikeState {
  const spawnZ = 0;
  const spawnX = getTrackCenterX(spawnZ, track.config.id);
  const spawnY = getGroundInfo(spawnX, spawnZ, track.config.id, track.ramps, track.puddles).height;
  const spawnYaw = getTrackTangentYaw(spawnZ, track.config.id);

  return {
    x: spawnX,
    y: spawnY,
    z: spawnZ,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: spawnYaw,
    speed: 0,
    pitch: 0,
    roll: 0,
    wheelAngle: 0,
    pedalPhase: 0.25,
    pedaling: false,
    steerAngle: 0,
    barspinAngle: 0,
    barspinTimer: 0,
    tabletopAngle: 0,
    suspensionFront: 0.12,
    suspensionRear: 0.14,
    suspensionVelFront: 0,
    suspensionVelRear: 0,
    grounded: true,
    surface: 'trail',
    stamina: 1,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    airTime: 0,
    lastAirBonus: 0,
    pumping: false,
    pumpBoostTimer: 0,
    bermBoostTimer: 0,
    manualActive: false,
    manualTimer: 0,
    wheelieActive: false,
    weightShift: 0,
    speedWobble: 0,
    drifting: false,
    stoppie: false,
    flipAccum: 0,
    whipAngle: 0,
    noHanderActive: false,
    noHanderTimer: 0,
    noHanderUsedInAir: false,
    tailwhipAngle: 0,
    tailwhipTimer: 0,
    tailwhipUsedInAir: false,
    airTricks: [],
    airTrickPoints: 0,
    barspinUsedInAir: false,
    tabletopUsedInAir: false,
    flowCombo: 0,
    bestFlowCombo: 0,
    flowTimer: 0,
    totalTricksLanded: 0,
    trickFeed: [],
    recoveryTimer: 0,
    recoverySaves: 0,
    timeScale: 1.0,
    passedForkIds: [],
    riskLinesTaken: 0,
    crashed: false,
    crashTimer: 0,
    hitstopTimer: 0,
    trauma: 0,
    squashY: 1,
    checkpointIndex: 0,
    passedGateIds: [],
    checkpointSplits: [],
    lastSplitDelta: null,
    lastSplitTimer: 0,
    maxSpeedKmh: 0,
    crashes: 0,
    maxCrashes: MAX_CRASHES,
    freeRide,
    elapsedTime: 0,
    totalAirTime: 0,
    score: 0,
    distance: 0,
    progress: 0,
    finished: false,
    failed: false,
  };
}

export function respawnAtCheckpoint(state: BikeState, track: TrackData): void {
  const cpIdx = state.checkpointIndex;
  const targetZ = cpIdx > 0 ? track.checkpoints[cpIdx - 1].z : 0;
  const targetX = getTrackCenterX(targetZ, track.config.id);
  const targetY = getGroundInfo(targetX, targetZ, track.config.id, track.ramps, track.puddles).height;
  const targetYaw = getTrackTangentYaw(targetZ, track.config.id);

  state.x = targetX;
  state.y = targetY;
  state.z = targetZ;
  state.yaw = targetYaw;
  state.speed = 0;
  state.vx = 0;
  state.vz = 0;
  state.vy = 0;
  state.pitch = 0;
  state.roll = 0;
  state.whipAngle = 0;
  state.tabletopAngle = 0;
  state.flipAccum = 0;
  state.barspinAngle = 0;
  state.barspinTimer = 0;
  state.noHanderActive = false;
  state.noHanderTimer = 0;
  state.noHanderUsedInAir = false;
  state.tailwhipAngle = 0;
  state.tailwhipTimer = 0;
  state.tailwhipUsedInAir = false;
  state.airTricks = [];
  state.airTrickPoints = 0;
  state.barspinUsedInAir = false;
  state.tabletopUsedInAir = false;
  state.recoveryTimer = 0;
  state.timeScale = 1.0;
  state.grounded = true;
  state.crashed = false;
  state.crashTimer = 0;
  state.airTime = 0;
  state.drifting = false;
  state.stoppie = false;
  state.pumping = false;
  state.manualActive = false;
  state.manualTimer = 0;
  state.wheelieActive = false;
  state.weightShift = 0;
  state.speedWobble = 0;
  state.coyoteTimer = COYOTE_TIME;
  state.jumpBufferTimer = 0;
  state.stamina = Math.max(state.stamina, 0.72);
  state.squashY = 0.88;
  state.suspensionFront = 0.3;
  state.suspensionRear = 0.32;
}

function isSpotBlocked(
  x: number,
  z: number,
  track: TrackData,
  pad = 1.25,
): boolean {
  for (let i = 0; i < track.obstacles.length; i++) {
    const o = track.obstacles[i];
    if (Math.abs(o.z - z) > (o.halfLength ?? o.radius) + pad + 0.5) continue;
    if (Math.hypot(x - o.x, z - o.z) < (o.halfLength ?? o.radius) + pad) return true;
  }
  for (let i = 0; i < track.scenicRocks.length; i++) {
    const r = track.scenicRocks[i];
    if (Math.abs(r.z - z) > r.radius + pad + 0.5) continue;
    if (Math.hypot(x - r.x, z - r.z) < r.radius + pad) return true;
  }
  for (let i = 0; i < track.scenicTrees.length; i++) {
    const t = track.scenicTrees[i];
    if (Math.abs(t.z - z) > pad + 1.0) continue;
    if (Math.hypot(x - t.x, z - t.z) < t.radius + pad) return true;
  }
  for (let i = 0; i < track.checkpoints.length; i++) {
    const cp = track.checkpoints[i];
    if (Math.abs(cp.z - z) > 1.8) continue;
    const halfSpan = cp.halfWidth * 0.95;
    const nx = Math.cos(cp.yaw);
    const nz = Math.sin(cp.yaw);
    for (const side of [-1, 1] as const) {
      if (Math.hypot(x - (cp.x + side * halfSpan * nx), z - (cp.z + side * halfSpan * nz)) < pad + 0.4) {
        return true;
      }
    }
  }
  return false;
}

/** Respawn right where the collision happened, shifted laterally onto clear trail surface if blocked. */
export function respawnAtCrashSite(state: BikeState, track: TrackData): void {
  const trackId = track.config.id;
  const rawZ = state.lastCrashZ ?? state.z;
  const targetZ = Math.max(track.finishZ + 8, Math.min(0, rawZ));
  const centerX = getTrackCenterX(targetZ, trackId);
  const targetYaw = getTrackTangentYaw(targetZ, trackId);
  const groundAtCenter = getGroundInfo(centerX, targetZ, trackId, track.ramps, track.puddles);
  const maxSafeOffset = Math.max(0.8, groundAtCenter.halfWidth - 1.1);
  const desiredX = state.lastCrashX ?? state.x;
  const clampedOffset = Math.max(-maxSafeOffset, Math.min(maxSafeOffset, desiredX - centerX));

  let targetX = centerX + clampedOffset;
  if (isSpotBlocked(targetX, targetZ, track)) {
    // Walk smoothly toward centerline until clear so the rider never respawns trapped in an obstacle
    let found = false;
    for (const frac of [0.65, 0.35, 0]) {
      const candidateX = centerX + clampedOffset * frac;
      if (!isSpotBlocked(candidateX, targetZ, track)) {
        targetX = candidateX;
        found = true;
        break;
      }
    }
    if (!found) targetX = centerX;
  }

  const targetY = getGroundInfo(targetX, targetZ, trackId, track.ramps, track.puddles).height;

  state.x = targetX;
  state.y = targetY;
  state.z = targetZ;
  state.yaw = targetYaw;
  state.speed = 0;
  state.vx = 0;
  state.vz = 0;
  state.vy = 0;
  state.pitch = 0;
  state.roll = 0;
  state.whipAngle = 0;
  state.tabletopAngle = 0;
  state.flipAccum = 0;
  state.barspinAngle = 0;
  state.barspinTimer = 0;
  state.noHanderActive = false;
  state.noHanderTimer = 0;
  state.noHanderUsedInAir = false;
  state.tailwhipAngle = 0;
  state.tailwhipTimer = 0;
  state.tailwhipUsedInAir = false;
  state.airTricks = [];
  state.airTrickPoints = 0;
  state.barspinUsedInAir = false;
  state.tabletopUsedInAir = false;
  state.recoveryTimer = 0;
  state.timeScale = 1.0;
  state.grounded = true;
  state.crashed = false;
  state.crashTimer = 0;
  state.airTime = 0;
  state.drifting = false;
  state.stoppie = false;
  state.pumping = false;
  state.manualActive = false;
  state.manualTimer = 0;
  state.wheelieActive = false;
  state.weightShift = 0;
  state.speedWobble = 0;
  state.coyoteTimer = COYOTE_TIME;
  state.jumpBufferTimer = 0;
  state.stamina = Math.max(state.stamina, 0.72);
  state.squashY = 0.88;
  state.suspensionFront = 0.3;
  state.suspensionRear = 0.32;
  state.lastCrashX = undefined;
  state.lastCrashZ = undefined;
}

export function stepBikePhysics(
  state: BikeState,
  input: InputState,
  track: TrackData,
  rawDt: number,
  eventsOut: SimEvent[] = [],
  bike: BikePreset = BIKE_PRESETS.enduro,
  targetSplits: readonly number[] | null = null,
  modifiers: PhysicsModifiers = {},
): SimEvent[] {
  const realDt = Math.min(Math.max(rawDt, 0), 0.05);
  if (realDt <= 0 || state.finished || state.failed) return eventsOut;

  const tire = modifiers.tireCompound ?? 'mixed';
  const suspPressure = Math.max(0, Math.min(1, modifiers.suspensionPressure ?? 0.5));
  const isSim = modifiers.difficulty === 'sim';
  const isRain = modifiers.weather === 'rain';
  const brakeUpgradeMult = modifiers.brakeGrade === 'race' ? 1.18 : 1.0;
  const forkDampMult = modifiers.forkGrade === 'factory' ? 0.84 : 1.0;
  const suspPopMult = 0.94 + suspPressure * 0.13; // 0.94 plush -> 1.07 firm
  const recoveryWindowEff = isSim ? 0 : RECOVERY_WINDOW;

  // Age live HUD trick feed
  for (let i = state.trickFeed.length - 1; i >= 0; i--) {
    state.trickFeed[i].age += realDt;
    if (state.trickFeed[i].age > 3.6) state.trickFeed.splice(i, 1);
  }

  // Dynamic slow-motion only in Arcade mode; realistic Simulation keeps 1:1 real time
  const targetScale =
    !isSim && !state.grounded && !state.crashed && state.airTime > 0.72 && state.airTricks.length > 0
      ? 0.68
      : !isSim && state.recoveryTimer > 0
        ? 0.55
        : 1.0;
  state.timeScale += (targetScale - state.timeScale) * (1 - Math.exp(-10 * realDt));
  const dt = realDt * state.timeScale;

  // Decay timers & camera trauma in real dt
  state.trauma = Math.max(0, state.trauma - realDt * 1.9);
  state.squashY += (1 - state.squashY) * (1 - Math.exp(-14 * realDt));
  state.lastSplitTimer = Math.max(0, state.lastSplitTimer - realDt);
  state.pumpBoostTimer = Math.max(0, state.pumpBoostTimer - dt);
  state.bermBoostTimer = Math.max(0, state.bermBoostTimer - dt);

  if (state.flowTimer > 0) {
    state.flowTimer = Math.max(0, state.flowTimer - dt);
    if (state.flowTimer === 0 && state.grounded && !state.manualActive) {
      state.flowCombo = 0;
    }
  }

  // Hitstop freeze frames on heavy impact
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - realDt);
    return eventsOut;
  }

  state.elapsedTime += dt;

  // Recovery window after sketchy landing: tap jump or steer hard to save it!
  if (state.recoveryTimer > 0) {
    state.recoveryTimer -= realDt;
    const saved =
      input.jumpPressed ||
      input.barspinPressed ||
      input.left ||
      input.right ||
      Math.abs(input.steerAnalog ?? 0) > 0.45;
    if (saved) {
      state.recoveryTimer = 0;
      state.recoverySaves += 1;
      state.flipAccum = 0;
      state.squashY = 0.84;
      state.trauma = Math.min(0.4, state.trauma + 0.16);
      state.score += 120;
      state.flowTimer = FLOW_WINDOW;
      eventsOut.push({ type: 'recovery_save', intensity: 0.75, label: 'Rattrapage ! +120' });
    } else if (state.recoveryTimer <= 0) {
      state.recoveryTimer = 0;
      state.flowCombo = 0;
      state.airTricks = [];
      state.airTrickPoints = 0;
      triggerCrash(state, state.x, state.z - 1, eventsOut);
      eventsOut.push({ type: 'bad_land', intensity: 1.0, label: 'Réception ratée !' });
      return eventsOut;
    }
  }

  // Crash recovery beat -> respawn or fail (unlimited crashes in Free Ride)
  if (state.crashed) {
    state.crashTimer -= realDt;
    state.speed *= Math.exp(-5.5 * realDt);
    state.x += state.vx * realDt;
    state.z += state.vz * realDt;
    state.vx *= Math.exp(-5.0 * realDt);
    state.vz *= Math.exp(-5.0 * realDt);
    const ground = getGroundInfo(state.x, state.z, track.config.id, track.ramps, track.puddles);
    state.y = Math.max(ground.height, state.y + state.vy * realDt);
    state.vy -= GRAVITY * realDt;
    if (state.y <= ground.height) {
      state.y = ground.height;
      state.vy = 0;
    }

    if (state.crashTimer <= 0) {
      if (!state.freeRide && state.crashes >= state.maxCrashes) {
        state.failed = true;
        eventsOut.push({ type: 'gameover', intensity: 1 });
      } else {
        respawnAtCrashSite(state, track);
        eventsOut.push({ type: 'respawn', intensity: 0.7 });
      }
    }
    return eventsOut;
  }

  // Buffer jump press
  if (input.jumpPressed) {
    state.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else {
    state.jumpBufferTimer = Math.max(0, state.jumpBufferTimer - dt);
  }

  // Unified analog + digital input decoding
  const digitalSteer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const steerInput =
    typeof input.steerAnalog === 'number' && Math.abs(input.steerAnalog) > 0.01
      ? Math.max(-1, Math.min(1, input.steerAnalog))
      : digitalSteer;
  const throttle =
    typeof input.throttleAnalog === 'number'
      ? Math.max(0, Math.min(1, input.throttleAnalog))
      : input.accelerate
        ? 1
        : 0;
  const brakeRear =
    typeof input.brakeRearAnalog === 'number'
      ? Math.max(0, Math.min(1, input.brakeRearAnalog))
      : input.brake
        ? 1
        : 0;
  const brakeFront =
    typeof input.brakeFrontAnalog === 'number'
      ? Math.max(0, Math.min(1, input.brakeFrontAnalog))
      : input.frontBrake
        ? 1
        : 0;
  const leanInput =
    typeof input.leanAnalog === 'number'
      ? Math.max(-1, Math.min(1, input.leanAnalog))
      : input.pump
        ? 1
        : 0;

  const trackId = track.config.id;
  const idealYawNow = getTrackTangentYaw(state.z, trackId);
  const pathFactor = Math.max(0.28, Math.cos(idealYawNow));
  const prevGround = getGroundInfo(state.x, state.z, trackId, track.ramps, track.puddles);
  const elevAhead = getTrackElevation(state.z - 2.0, trackId);
  const elevBehind = getTrackElevation(state.z + 2.0, trackId);
  const slopeGrade = ((elevBehind - elevAhead) / 4.0) * pathFactor;

  const isMud = state.surface === 'mud';
  const isRoots = state.surface === 'roots';
  const isWater = state.surface === 'water';
  const isOffTrail = state.surface === 'grass' || state.surface === 'rock';

  // Pumping rollers & berms for free momentum
  const wantsPump = input.pump || leanInput > 0.35;
  state.pumping = Boolean(state.grounded && wantsPump && brakeRear < 0.25 && state.speed > 7);
  if (state.pumping && (slopeGrade > 0.24 || Math.abs(prevGround.bankSlope) > 0.08)) {
    if (state.pumpBoostTimer <= 0.1) {
      state.pumpBoostTimer = 0.72;
      state.stamina = Math.min(1, state.stamina + 0.08);
      state.score += 25;
      eventsOut.push({ type: 'pump', intensity: 0.45 });
    }
  }

  // Berm exit carve boost: carving cleanly INTO the banked outside wall speeds you up!
  const carvingBerm =
    state.grounded &&
    Math.abs(prevGround.bankSlope) > 0.1 &&
    prevGround.distFromCenter > prevGround.halfWidth * 0.45 &&
    Math.sign(steerInput) === -Math.sign(prevGround.bankSlope) &&
    brakeRear < 0.25 &&
    state.speed > 11;
  if (carvingBerm && state.bermBoostTimer <= 0.15) {
    state.bermBoostTimer = 0.85;
    state.score += 40;
    state.speed = Math.min(37 + bike.maxSpeedBonus, state.speed + 2.2);
    eventsOut.push({ type: 'berm_boost', intensity: 0.5, label: 'Appui berm !' });
  }

  // Explicit rider fore-aft weight balance (-1 back, +1 forward)
  const targetWeight = state.manualActive
    ? -0.92
    : state.stoppie
      ? 0.95
      : state.pumping
        ? 0.72
        : leanInput !== 0
          ? leanInput * 0.85
          : brakeRear > 0.25
            ? -0.4
            : throttle > 0.25
              ? 0.25
              : 0;
  state.weightShift += (targetWeight - state.weightShift) * (1 - Math.exp(-9 * dt));

  // Manual (coasting wheel lift) & Wheelie (pedaling wheel lift) on ground
  const wantsManual = Boolean(input.manual || (state.grounded && leanInput < -0.45));
  state.manualActive = Boolean(
    state.grounded &&
      wantsManual &&
      !state.pumping &&
      brakeFront < 0.2 &&
      brakeRear < 0.35 &&
      state.speed > 5.5 &&
      !isOffTrail,
  );
  // Manual (dedicated manual/lean-back button only — throttle/Gaz never triggers wheelie tricks)
  state.wheelieActive = false;
  if (state.manualActive) {
    state.manualTimer += dt;
    state.flowTimer = Math.max(state.flowTimer, 1.8);
    if (state.manualTimer > 0.35) {
      state.score += Math.round(dt * 95);
    }
  } else if (state.manualTimer > 0.85 && state.grounded) {
    const pts = 140;
    const name = 'Manual';
    state.flowCombo = Math.min(8, state.flowCombo + 1);
    state.bestFlowCombo = Math.max(state.bestFlowCombo, state.flowCombo);
    state.flowTimer = FLOW_WINDOW;
    state.totalTricksLanded += 1;
    state.score += pts * state.flowCombo;
    state.trickFeed.unshift({ label: name.toUpperCase(), points: pts, age: 0 });
    if (state.trickFeed.length > 4) state.trickFeed.pop();
    eventsOut.push({ type: 'trick', intensity: 0.55, label: `${name} ×${state.flowCombo}`, points: pts });
    state.manualTimer = 0;
  } else {
    state.manualTimer = 0;
  }

  const sprinting =
    input.sprint &&
    state.stamina > 0.05 &&
    state.grounded &&
    brakeRear < 0.25 &&
    brakeFront < 0.25;
  const tireDrySpeedBonus = tire === 'dry' ? 1.2 : tire === 'mud' ? -0.9 : 0;
  const wetTerrain = isMud || isWater || isRain;
  const tireWetGripMult =
    tire === 'mud' ? (wetTerrain ? 1.38 : 0.92) : tire === 'dry' ? (wetTerrain ? 0.72 : 1.06) : 1.0;
  const tireWetDragMult =
    tire === 'mud' ? (isMud || isWater ? 0.78 : 1.08) : tire === 'dry' ? (isMud ? 1.22 : 0.93) : 1.0;
  const suspRoughDragMult = isRoots || state.surface === 'rock' ? 0.8 + suspPressure * 0.35 : 1.0;

  const pumpBonus = (state.pumpBoostTimer > 0 ? 3.2 : 0) + (state.bermBoostTimer > 0 ? 2.6 : 0);
  const simOffTrailPenalty = isSim ? -2.2 : 0;
  const baseMaxSpeed = isOffTrail
    ? 19.0 + simOffTrailPenalty
    : isMud
      ? 23.0 + (tire === 'mud' ? 1.6 : tire === 'dry' ? -1.4 : 0) + (isSim ? -1.0 : 0)
      : isWater
        ? 25.0 + (tire === 'mud' ? 1.1 : 0)
        : sprinting
          ? 34.8 + bike.maxSpeedBonus + tireDrySpeedBonus
          : 27.8 + bike.maxSpeedBonus + pumpBonus + tireDrySpeedBonus;

  // Dual independent brakes: controlled stopping power & stable rear skid without snapping off-trail
  state.drifting = Boolean(
    state.grounded && brakeRear > 0.35 && state.speed > 5.0 && (Math.abs(steerInput) > 0.22 || isMud || isWater),
  );
  state.stoppie = Boolean(
    state.grounded && brakeFront > 0.55 && state.speed > 4.5 && !state.drifting && !state.manualActive,
  );

  // Mild front-wheel tug in Sim mode on wet/loose turns (without throwing the bike off-trail)
  if (
    isSim &&
    state.grounded &&
    brakeFront > 0.85 &&
    Math.abs(steerInput) > 0.65 &&
    state.speed > 13.5 &&
    (isMud || isWater || isRoots)
  ) {
    state.speed *= 0.88;
    state.yaw += steerInput * 0.75 * dt;
    state.trauma = Math.min(0.45, state.trauma + 0.14);
  }

  // Speed-induced wobble on rough terrain (stabilized by DH geometry & factory suspension)
  const roughFactor = state.surface === 'rock' ? 1.0 : isRoots ? 0.72 : isMud ? 0.45 : isOffTrail ? 0.55 : 0;
  const speedRatio = Math.max(0, (state.speed - 14) / 20);
  const wobbleAmp = (roughFactor * speedRatio * forkDampMult) / Math.max(0.65, bike.stabilityMult);
  state.speedWobble = wobbleAmp > 0.04 ? Math.sin(state.elapsedTime * 28.0) * wobbleAmp * 0.22 : 0;
  if (state.grounded && wobbleAmp > 0.12) {
    state.yaw += state.speedWobble * dt * 1.4;
  }

  // Real cornering steer rate: smooth & predictable even under heavy braking
  const speedSteerFactor = 1 - Math.min(0.58, state.speed / 44);
  const steerRate = state.grounded
    ? state.drifting
      ? 1.95 * (1 - Math.min(0.4, state.speed / 45)) * (isMud || isWater ? 1.08 : 1.0)
      : 2.65 * speedSteerFactor * bike.gripMult
    : 0.72;
  state.yaw += steerInput * steerRate * dt;

  const idealYaw = getTrackTangentYaw(state.z, trackId);
  const yawOffset = state.yaw - idealYaw;
  if (Math.abs(yawOffset) > 1.38) {
    state.yaw = idealYaw + Math.sign(yawOffset) * 1.38;
  }
  state.steerAngle += (steerInput * 0.52 - state.steerAngle) * (1 - Math.exp(-15 * dt));

  // Pure manual acceleration + real slope gravity (ZERO fake auto-forward push!)
  const slopeAngle = Math.atan(slopeGrade);
  let accel = Math.sin(slopeAngle) * GRAVITY * 0.78;
  if (throttle > 0.02 && state.grounded) {
    accel += 12.8 * throttle * bike.accelMult * (1 - Math.min(0.55, state.speed / 32));
  }
  if (state.pumping && slopeGrade > 0.14) accel += 6.2;
  if (state.pumping && Math.abs(prevGround.bankSlope) > 0.08) accel += 4.2;
  if (carvingBerm) accel += 4.8;

  if (sprinting) {
    accel += 13.0 * bike.accelMult * (1 - Math.min(0.5, state.speed / 38));
    state.stamina = Math.max(0, state.stamina - dt * 0.36);
  } else {
    const recharge = state.drifting ? 0.32 : !state.grounded ? 0.25 : state.pumping ? 0.22 : 0.18;
    state.stamina = Math.min(1, state.stamina + dt * recharge);
  }

  // Realistic rolling resistance & strong, progressive dual braking (+ bike/component brake power)
  const surfaceBrakeGrip = isMud ? 0.7 : isWater ? 0.74 : isRoots ? 0.82 : isOffTrail ? 0.86 : 1.0;
  const brakePower = bike.brakeMult * brakeUpgradeMult;
  if (state.grounded) {
    if (brakeRear > 0.04) {
      const rearEff = brakeRear > 0.75 ? 0.94 : 1.0;
      accel -= (state.drifting ? 16.5 : 19.5 * rearEff) * brakeRear * surfaceBrakeGrip * tireWetGripMult * brakePower;
    }
    if (brakeFront > 0.04) {
      accel -= 26.5 * brakeFront * surfaceBrakeGrip * Math.min(1.25, tireWetGripMult) * brakePower;
    }
  }

  const drag =
    (state.surface === 'grass'
      ? 0.048
      : state.surface === 'rock'
        ? 0.056
        : isMud
          ? 0.04
          : isWater
            ? 0.032
            : isRoots
              ? 0.026
              : state.surface === 'bridge'
                ? 0.011
                : 0.0165) *
    tireWetDragMult *
    suspRoughDragMult;

  const rollingFriction =
    state.speed > 0.05 && state.grounded
      ? (isMud ? 2.4 : isOffTrail ? 2.8 : isWater ? 1.9 : isRoots ? 1.4 : 0.85)
      : 0;

  if (state.grounded) {
    state.speed += (accel - drag * state.speed * state.speed * 0.42 - rollingFriction) * dt;
    // Hard cornering scrubs speed naturally without rail assists
    if (Math.abs(steerInput) > 0.2 && !state.pumping && !carvingBerm) {
      state.speed -= Math.min(4.8, state.speed * 0.14 * Math.abs(steerInput)) * dt;
    }
    // Allow braking all the way down to a full dead stop (0 km/h)
    state.speed = Math.max(0, Math.min(baseMaxSpeed, state.speed));
    if (state.speed < 0.08 && throttle < 0.05 && slopeGrade < 0.08) {
      state.speed = 0;
    }
  } else {
    state.speed = Math.max(0, Math.min(42, state.speed * Math.exp(-0.072 * dt)));
  }

  const speedKmh = Math.round(state.speed * 3.1);
  if (speedKmh > state.maxSpeedKmh) state.maxSpeedKmh = speedKmh;

  const targetVx = Math.sin(state.yaw) * state.speed;
  const targetVz = -Math.cos(state.yaw) * state.speed;
  // Tire slip-angle grip: keeps strong directional tracking under hard braking so bike stays on trail
  const overSpeedSlip = state.grounded && Math.abs(steerInput) > 0.4 ? Math.max(0.62, 1 - state.speed * 0.013) : 1.0;
  let grip = state.grounded
    ? (state.drifting ? 5.8 : 9.6 * bike.gripMult * tireWetGripMult * overSpeedSlip)
    : 0.9;
  if (state.grounded && isMud) grip *= 0.65;
  if (state.grounded && isWater) grip *= 0.72;
  if (state.grounded && isRoots) grip *= 0.78;
  if (state.grounded && isRain) grip *= 0.88;
  if (state.grounded && state.drifting) grip = Math.max(3.4, grip);
  if (carvingBerm) grip *= 1.38;
  const gripAlpha = 1 - Math.exp(-grip * dt);
  state.vx += (targetVx - state.vx) * gripAlpha;
  state.vz += (targetVz - state.vz) * gripAlpha;

  const nextX = state.x + state.vx * dt;
  const nextZ = state.z + state.vz * dt;
  let groundAtNext = getGroundInfo(nextX, nextZ, trackId, track.ramps, track.puddles);

  // Prevent teleporting vertically onto the side wall of a tall ramp!
  if (
    state.grounded &&
    prevGround.surface !== 'ramp' &&
    groundAtNext.surface === 'ramp' &&
    groundAtNext.height > state.y + 0.42
  ) {
    // Bounce cleanly off the ramp timber side instead of snapping on top
    state.x -= state.vx * dt * 1.4;
    state.vx *= -0.45;
    state.speed *= 0.86;
    state.trauma = Math.min(0.45, state.trauma + 0.14);
    groundAtNext = getGroundInfo(state.x, nextZ, trackId, track.ramps, track.puddles);
    state.z = nextZ;
  } else {
    state.x = nextX;
    state.z = nextZ;
  }

  // Water splash event on entering a puddle
  if (state.grounded && prevGround.surface !== 'water' && groundAtNext.surface === 'water') {
    eventsOut.push({ type: 'splash', intensity: Math.min(1, state.speed / 24) });
  }

  const centerAtNext = getTrackCenterX(state.z, trackId);
  const relX = state.x - centerAtNext;
  const slopeDxDzNext = (getTrackCenterX(state.z - 1.0, trackId) - getTrackCenterX(state.z + 1.0, trackId)) * 0.5;
  const perpScaleNext = Math.min(2.6, Math.hypot(1, slopeDxDzNext));
  const perpDx = relX / perpScaleNext;

  // Solid bridge guardrail collision: keep the rider on the bridge deck with clean sliding
  const activeBridge = getBridgeAtZ(state.z, trackId);
  if (activeBridge && state.y < getTrackElevation(state.z, trackId) + 1.45) {
    const railLimit = activeBridge.width * 0.5 - 0.52;
    if (Math.abs(perpDx) > railLimit) {
      const side = Math.sign(perpDx);
      const clampedPerp = side * railLimit;
      state.x = centerAtNext + clampedPerp * perpScaleNext;
      const nx = (side * 1) / perpScaleNext;
      const nz = (-side * slopeDxDzNext) / perpScaleNext;
      const vOut = state.vx * nx + state.vz * nz;
      if (vOut > 0) {
        state.vx -= vOut * 1.2 * nx;
        state.vz -= vOut * 1.2 * nz;
      }
      state.yaw = idealYaw - side * 0.14;
      state.speed = Math.max(0, state.speed * 0.9);
      state.trauma = Math.min(0.45, state.trauma + 0.1);
      groundAtNext = getGroundInfo(state.x, state.z, trackId, track.ramps, track.puddles);
    }
  } else {
    const hardLimit = groundAtNext.halfWidth + 7.2;
    if (Math.abs(perpDx) > hardLimit) {
      const side = Math.sign(perpDx);
      state.x = centerAtNext + side * hardLimit * perpScaleNext;
      const nx = (side * 1) / perpScaleNext;
      const nz = (-side * slopeDxDzNext) / perpScaleNext;
      const vOut = state.vx * nx + state.vz * nz;
      if (vOut > 0) {
        state.vx -= vOut * 1.15 * nx;
        state.vz -= vOut * 1.15 * nz;
      }
      state.yaw = idealYaw - side * 0.2;
      state.speed = Math.max(0, state.speed * 0.88);
    }
  }

  // Fork line selection detection (risky black line vs safe line)
  for (let i = 0; i < track.forks.length; i++) {
    const f = track.forks[i];
    if (state.passedForkIds.includes(f.id)) continue;
    const midZ = (f.startZ + f.endZ) * 0.5;
    if (state.z <= midZ) {
      state.passedForkIds.push(f.id);
      const sideTaken = Math.sign(relX);
      if (sideTaken === f.riskSide && Math.abs(relX) > 1.2) {
        state.riskLinesTaken += 1;
        state.flowCombo = Math.min(8, Math.max(1, state.flowCombo + 1));
        state.flowTimer = FLOW_WINDOW;
        state.score += 250 * state.flowCombo;
        state.speed = Math.min(38, state.speed + 2.4);
        eventsOut.push({
          type: 'fork_risk',
          intensity: 0.85,
          label: `${f.riskLabel} ! +${250 * state.flowCombo}`,
          points: 250 * state.flowCombo,
        });
      } else {
        eventsOut.push({
          type: 'fork_safe',
          intensity: 0.4,
          label: f.safeLabel,
        });
      }
    }
  }

  if (state.grounded) {
    state.coyoteTimer = COYOTE_TIME;
  } else {
    state.coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  }

  // Bunny hop jump (boosted by pumping / manual / ramp lip)
  if (state.jumpBufferTimer > 0 && state.coyoteTimer > 0) {
    state.grounded = false;
    state.coyoteTimer = 0;
    state.jumpBufferTimer = 0;
    const pumpPop = state.pumping || state.manualActive ? 1.5 : 0;
    state.vy = (JUMP_VELOCITY + pumpPop + (prevGround.surface === 'ramp' ? 4.1 : 0)) * bike.jumpMult * suspPopMult;
    state.squashY = 1.22;
    state.suspensionFront = 0.0;
    state.suspensionRear = 0.0;
    state.manualActive = false;
    state.airTricks = [];
    state.airTrickPoints = 0;
    state.barspinUsedInAir = false;
    state.tabletopUsedInAir = false;
    state.noHanderUsedInAir = false;
    state.tailwhipUsedInAir = false;
    eventsOut.push({ type: 'jump', intensity: 0.72 });
  }

  if (!state.grounded && !input.jumpHeld && state.vy > 3.2 && prevGround.surface !== 'ramp') {
    state.vy -= GRAVITY * 0.82 * dt;
  }

  // Real ramp lip launch velocity proportional to actual approach speed & ramp geometry
  if (
    state.grounded &&
    prevGround.surface === 'ramp' &&
    groundAtNext.surface !== 'ramp' &&
    state.speed > 7.5
  ) {
    const lipAngle = 0.44;
    const launchBoost = Math.min(15.2, Math.max(3.5, state.speed * Math.sin(lipAngle) * 1.12 * bike.jumpMult));
    state.grounded = false;
    state.coyoteTimer = 0;
    state.vy = launchBoost;
    state.squashY = 1.24;
    state.suspensionFront = 0.0;
    state.suspensionRear = 0.0;
    state.manualActive = false;
    state.airTricks = [];
    state.airTrickPoints = 0;
    state.barspinUsedInAir = false;
    state.tabletopUsedInAir = false;
    state.noHanderUsedInAir = false;
    state.tailwhipUsedInAir = false;
    eventsOut.push({ type: 'ramp', intensity: 1.0 });
  }

  // Barspin trick trigger (in air)
  if (state.barspinTimer > 0) {
    state.barspinTimer = Math.max(0, state.barspinTimer - dt);
    const spinT = 1 - state.barspinTimer / 0.36;
    state.barspinAngle = spinT * Math.PI * 2;
    if (state.barspinTimer === 0) state.barspinAngle = 0;
  } else if (!state.grounded && state.airTime > 0.08 && input.barspinPressed && !state.barspinUsedInAir) {
    state.barspinUsedInAir = true;
    state.barspinTimer = 0.36;
    state.airTricks.push('Barspin');
    state.airTrickPoints += 180;
    state.trickFeed.unshift({ label: 'BARSPIN', points: 180, age: 0 });
    if (state.trickFeed.length > 4) state.trickFeed.pop();
    eventsOut.push({ type: 'trick', intensity: 0.7, label: 'Barspin', points: 180 });
  }

  // Tailwhip trigger (in air: tap Y / U -> frame spins 360° around headset)
  if (state.tailwhipTimer > 0) {
    state.tailwhipTimer = Math.max(0, state.tailwhipTimer - dt);
    const twT = 1 - state.tailwhipTimer / 0.58;
    state.tailwhipAngle = twT * Math.PI * 2;
    if (state.tailwhipTimer === 0) state.tailwhipAngle = 0;
  } else if (!state.grounded && state.airTime > 0.08 && input.tailwhipPressed && !state.tailwhipUsedInAir) {
    state.tailwhipUsedInAir = true;
    state.tailwhipTimer = 0.58;
    state.airTricks.push('Tailwhip');
    state.airTrickPoints += 420;
    state.trickFeed.unshift({ label: 'TAILWHIP', points: 420, age: 0 });
    if (state.trickFeed.length > 4) state.trickFeed.pop();
    eventsOut.push({ type: 'trick', intensity: 0.92, label: 'Tailwhip', points: 420 });
  }

  // No-hander (in air: hold N -> arms lift cleanly off bars!)
  if (!state.grounded && input.nohanderHeld && state.airTime > 0.06) {
    state.noHanderActive = true;
    state.noHanderTimer += dt;
    if (state.noHanderTimer > 0.24 && !state.noHanderUsedInAir) {
      state.noHanderUsedInAir = true;
      state.airTricks.push('No-hander');
      state.airTrickPoints += 280;
      state.trickFeed.unshift({ label: 'NO-HANDER', points: 280, age: 0 });
      if (state.trickFeed.length > 4) state.trickFeed.pop();
      eventsOut.push({ type: 'trick', intensity: 0.78, label: 'No-hander', points: 280 });
    }
  } else {
    state.noHanderActive = false;
    state.noHanderTimer = 0;
  }

  // Vertical integration + 100% manual air tricks
  if (state.grounded) {
    const drop = state.y - groundAtNext.height;
    if (drop > 0.65 && state.speed > 13) {
      state.grounded = false;
      state.vy = Math.max(-2.5, (groundAtNext.height - state.y) * 2);
      state.airTricks = [];
      state.airTrickPoints = 0;
      state.barspinUsedInAir = false;
      state.tabletopUsedInAir = false;
      state.noHanderUsedInAir = false;
      state.tailwhipUsedInAir = false;
    } else {
      state.y = groundAtNext.height;
      state.vy = 0;
    }
    state.whipAngle += (0 - state.whipAngle) * (1 - Math.exp(-12 * dt));
    state.tabletopAngle += (0 - state.tabletopAngle) * (1 - Math.exp(-12 * dt));
    state.flipAccum = 0;
  } else {
    state.airTime += dt;
    state.vy -= GRAVITY * dt;
    state.y += state.vy * dt;

    // Tabletop in air (hold T)
    const targetTabletop = input.tabletop && state.airTime > 0.06 ? (steerInput >= 0 ? 1.05 : -1.05) : 0;
    state.tabletopAngle += (targetTabletop - state.tabletopAngle) * (1 - Math.exp(-9.5 * bike.spinRateMult * dt));
    if (Math.abs(state.tabletopAngle) > 0.62 && !state.tabletopUsedInAir && state.airTime > 0.14) {
      state.tabletopUsedInAir = true;
      state.airTricks.push('Tabletop');
      state.airTrickPoints += 220;
      state.trickFeed.unshift({ label: 'TABLETOP', points: 220, age: 0 });
      if (state.trickFeed.length > 4) state.trickFeed.pop();
      eventsOut.push({ type: 'trick', intensity: 0.72, label: 'Tabletop', points: 220 });
    }

    // Air whip directly driven by manual steering input
    const whipTarget = steerInput * 0.85;
    state.whipAngle += (whipTarget - state.whipAngle) * (1 - Math.exp(-7.5 * bike.spinRateMult * dt));
    if (Math.abs(state.whipAngle) > 0.56 && !state.airTricks.includes('Whip') && state.airTime > 0.18) {
      state.airTricks.push('Whip');
      state.airTrickPoints += 150;
      state.trickFeed.unshift({ label: 'WHIP', points: 150, age: 0 });
      if (state.trickFeed.length > 4) state.trickFeed.pop();
      eventsOut.push({ type: 'trick', intensity: 0.6, label: 'Whip', points: 150 });
    }

    // Manual air flips via right-stick Y (lean) or rear brake ONLY — throttle (Gaz) NEVER triggers flips!
    const flipCmd = Math.abs(leanInput) > 0.2 ? -leanInput : brakeRear > 0.2 ? 1 : 0;
    if (flipCmd !== 0 && state.airTime > 0.06) {
      const spinSpeed = 5.8 * bike.spinRateMult;
      const prevTurns = Math.floor(Math.abs(state.flipAccum) / (Math.PI * 1.72));
      state.flipAccum += flipCmd * spinSpeed * dt;
      const nextTurns = Math.floor(Math.abs(state.flipAccum) / (Math.PI * 1.72));
      if (nextTurns > prevTurns) {
        const isBack = state.flipAccum > 0;
        const name = isBack ? 'Backflip' : 'Frontflip';
        state.airTricks.push(name);
        state.airTrickPoints += 350;
        state.trickFeed.unshift({ label: name.toUpperCase(), points: 350, age: 0 });
        if (state.trickFeed.length > 4) state.trickFeed.pop();
        eventsOut.push({ type: 'trick', intensity: 0.9, label: name, points: 350 });
      }
    }

    if (state.y <= groundAtNext.height) {
      state.y = groundAtNext.height;
      const impactVy = Math.abs(state.vy);
      state.vy = 0;
      state.grounded = true;
      const landedAir = state.airTime;
      state.airTime = 0;

      const normalizedFlip = Math.abs(((state.flipAccum % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
      const badFlip = Math.abs(state.flipAccum) > (isSim ? 0.72 : 1.15) && normalizedFlip < (isSim ? 1.75 : 1.15);
      // In realistic mode, landing sideways, mid-tailwhip, or with no hands on the bars crashes!
      const badSideways = isSim && (Math.abs(state.whipAngle) > 0.68 || Math.abs(state.tabletopAngle) > 0.78);
      const badHandsOrWhip = isSim && (state.noHanderActive || state.tailwhipTimer > 0.09);
      const sketchLand = badFlip || badSideways || badHandsOrWhip;

      const compImpact = Math.min(0.95, impactVy / (15.5 - suspPressure * 2.5));
      state.suspensionFront = Math.max(state.suspensionFront, compImpact);
      state.suspensionRear = Math.max(state.suspensionRear, compImpact * 0.95);
      state.squashY = Math.max(0.72, 1 - Math.min(0.28, impactVy * 0.024));

      if (sketchLand && landedAir > 0.3) {
        if (recoveryWindowEff > 0) {
          state.recoveryTimer = recoveryWindowEff;
          state.trauma = Math.min(0.65, state.trauma + 0.35);
          eventsOut.push({ type: 'recovery_prompt', intensity: 0.85, label: 'Rattrape !' });
          state.flipAccum = 0;
          return eventsOut;
        }
        // Realistic mode: no magic recovery — bad landing crashes!
        state.flowCombo = 0;
        state.airTricks = [];
        state.airTrickPoints = 0;
        state.flipAccum = 0;
        triggerCrash(state, state.x, state.z - 1, eventsOut);
        eventsOut.push({ type: 'bad_land', intensity: 1.0, label: badSideways ? 'Réception de travers' : 'Chute' });
        return eventsOut;
      }

      if (landedAir > 0.25) {
        state.totalAirTime += landedAir;
        state.lastAirBonus = landedAir;

        const landedTricks = state.airTricks.length;
        if (landedTricks > 0) {
          state.flowCombo = Math.min(8, state.flowCombo + landedTricks);
          state.bestFlowCombo = Math.max(state.bestFlowCombo, state.flowCombo);
          state.flowTimer = FLOW_WINDOW;
          state.totalTricksLanded += landedTricks;
          const pts = (state.airTrickPoints + Math.round(landedAir * 120)) * state.flowCombo;
          state.score += pts;
          state.speed = Math.min(39, state.speed + Math.min(5.2, 1.8 + landedAir * 2.2));
          state.stamina = Math.min(1, state.stamina + Math.min(0.45, 0.2 + landedAir * 0.22));
          eventsOut.push({
            type: 'land',
            intensity: Math.min(1, impactVy / 14),
            airTime: landedAir,
            points: pts,
            combo: state.flowCombo,
            label: `${state.airTricks.join(' + ')} ×${state.flowCombo}`,
          });
        } else {
          state.speed = Math.min(36, state.speed + Math.min(4.0, landedAir * 2.4));
          state.stamina = Math.min(1, state.stamina + Math.min(0.32, landedAir * 0.22));
          state.score += Math.round(landedAir * 120);
          eventsOut.push({
            type: 'land',
            intensity: Math.min(1, impactVy / 14),
            airTime: landedAir,
          });
        }
        state.trauma = Math.min(0.48, state.trauma + Math.min(0.34, impactVy * 0.022));
      }
      state.flipAccum = 0;
      state.airTricks = [];
      state.airTrickPoints = 0;
      state.barspinUsedInAir = false;
      state.tabletopUsedInAir = false;
    }
  }

  state.surface = groundAtNext.surface;
  state.wheelAngle += (state.speed * dt) / 0.36;

  // Suspension spring-damper kinematics
  const k = 95 * bike.suspensionStiffness;
  const c = 13.5 * Math.sqrt(bike.suspensionStiffness);
  const rootBuzz = isRoots && state.grounded ? Math.sin(state.z * 3.8) * 0.16 : 0;
  const targetFront = state.grounded
    ? 0.14 + brakeFront * 0.56 + (state.pumping ? 0.32 : 0) - (state.manualActive ? 0.12 : 0) + rootBuzz
    : 0.02;
  const targetRear = state.grounded
    ? 0.16 - brakeFront * 0.12 + (state.pumping ? 0.36 : 0) + (state.manualActive ? 0.28 : 0) + (brakeRear > 0.3 ? 0.14 : 0) + rootBuzz * 0.8
    : 0.04;

  state.suspensionVelFront += ((targetFront - state.suspensionFront) * k - state.suspensionVelFront * c) * dt;
  state.suspensionFront = Math.max(0, Math.min(1, state.suspensionFront + state.suspensionVelFront * dt));

  state.suspensionVelRear += ((targetRear - state.suspensionRear) * k - state.suspensionVelRear * c) * dt;
  state.suspensionRear = Math.max(0, Math.min(1, state.suspensionRear + state.suspensionVelRear * dt));

  // Authentic pedaling cadence: ONLY pedal when actively pressing throttle/sprint!
  const shouldPedal = Boolean(
    state.grounded &&
    !state.drifting &&
    !state.pumping &&
    !state.manualActive &&
    brakeRear < 0.25 &&
    brakeFront < 0.25 &&
    (throttle > 0.08 || sprinting),
  );
  state.pedaling = shouldPedal;
  if (shouldPedal) {
    const cadence = sprinting ? 11.8 : 5.6 + throttle * 4.2;
    state.pedalPhase = (state.pedalPhase + cadence * dt) % (Math.PI * 2);
  } else {
    const targetLevel = Math.cos(state.pedalPhase) >= 0 ? 0 : Math.PI;
    const diff = Math.atan2(Math.sin(targetLevel - state.pedalPhase), Math.cos(targetLevel - state.pedalPhase));
    state.pedalPhase += diff * (1 - Math.exp(-8 * dt));
  }

  // Visual pitch & roll damping (manual wheelie nose-up, stoppie nose-dive, tabletop roll, flips)
  const targetPitch = state.grounded
    ? Math.atan2(elevAhead - elevBehind, 4.0) * 0.72 +
      (state.stoppie ? -0.34 : 0) +
      (state.manualActive ? 0.36 : 0) -
      (state.pumping ? -0.08 : 0)
    : Math.max(-0.6, Math.min(0.6, -state.vy * 0.04)) + state.flipAccum;
  let terrainTilt = 0;
  if (state.grounded && state.surface !== 'bridge') {
    const rightX = Math.cos(state.yaw);
    const rightZ = Math.sin(state.yaw);
    const hRight = getGroundInfo(
      state.x + rightX * 0.42,
      state.z + rightZ * 0.42,
      trackId,
      track.ramps,
      track.puddles,
    ).height;
    const hLeft = getGroundInfo(
      state.x - rightX * 0.42,
      state.z - rightZ * 0.42,
      trackId,
      track.ramps,
      track.puddles,
    ).height;
    terrainTilt = Math.max(-0.22, Math.min(0.22, Math.atan2(hRight - hLeft, 0.84)));
  }
  const speedRollBlend = Math.min(1, state.speed / 6);
  const targetRoll = state.grounded
    ? -steerInput * Math.min(0.44, state.speed * 0.019) * (state.drifting ? 1.22 : 1) +
      terrainTilt * (0.12 + 0.2 * speedRollBlend)
    : -steerInput * 0.42 + state.tabletopAngle;

  if (state.grounded) {
    state.pitch += (targetPitch - state.pitch) * (1 - Math.exp(-11 * dt));
  } else {
    state.pitch = targetPitch;
  }
  state.roll += (targetRoll - state.roll) * (1 - Math.exp(-11 * dt));

  state.distance = Math.max(state.distance, Math.min(track.config.length, -state.z));
  state.progress = Math.max(0, Math.min(1, -state.z / track.config.length));

  // Bonus slalom gates & radar speed traps
  for (let i = 0; i < track.bonusGates.length; i++) {
    const g = track.bonusGates[i];
    if (state.passedGateIds.includes(g.id)) continue;
    if (state.z <= g.z && Math.abs(state.x - g.x) <= g.halfWidth + 0.65) {
      state.passedGateIds.push(g.id);
      if (g.kind === 'slalom') {
        state.flowCombo = Math.min(8, Math.max(1, state.flowCombo + 1));
        state.flowTimer = FLOW_WINDOW;
        state.score += 180 * state.flowCombo;
        state.stamina = Math.min(1, state.stamina + 0.2);
        eventsOut.push({ type: 'gate', intensity: 0.75, label: 'Slalom ! +180', points: 180 * state.flowCombo });
      } else {
        const pts = Math.round(speedKmh * 4);
        state.score += pts;
        eventsOut.push({
          type: 'radar',
          intensity: 0.75,
          speedKmh,
          label: `Radar ${speedKmh} km/h`,
          points: pts,
        });
      }
    }
  }

  // Checkpoints with live split delta vs best run (or gold pace)
  for (let i = state.checkpointIndex; i < track.checkpoints.length; i++) {
    const cp = track.checkpoints[i];
    if (state.z <= cp.z) {
      state.checkpointIndex = cp.index;
      state.checkpointSplits[cp.index - 1] = state.elapsedTime;
      const expectedGold = (track.config.goldTime / (track.checkpoints.length + 1)) * cp.index;
      const refTime =
        targetSplits && typeof targetSplits[cp.index - 1] === 'number' && targetSplits[cp.index - 1] > 0
          ? targetSplits[cp.index - 1]
          : expectedGold;
      const delta = state.elapsedTime - refTime;
      state.lastSplitDelta = delta;
      state.lastSplitTimer = 2.8;
      state.stamina = Math.min(1, state.stamina + 0.35);
      eventsOut.push({
        type: 'checkpoint',
        intensity: 0.9,
        checkpointIndex: cp.index,
        splitDelta: delta,
      });
    }
  }

  if (state.z <= track.finishZ) {
    state.finished = true;
    state.progress = 1;
    state.distance = track.config.length;
    eventsOut.push({ type: 'victory', intensity: 1 });
    return eventsOut;
  }

  const bikeRadius = 0.44;
  // On-trail obstacles: exact oriented-segment collision for fallen logs, circle for boulders
  for (let i = 0; i < track.obstacles.length; i++) {
    const obs = track.obstacles[i];
    if (Math.abs(obs.z - state.z) > (obs.halfLength ?? obs.radius) + 1.8) continue;
    if (state.y >= obs.y + obs.height * 0.86) continue;

    if (obs.kind === 'log') {
      // Log mesh lies along local X axis after rotation.y = -obs.yaw -> world dir = (cos(yaw), sin(yaw))
      const halfLen = obs.halfLength ?? 1.45;
      const ax = Math.cos(obs.yaw);
      const az = Math.sin(obs.yaw);
      const relXLog = state.x - obs.x;
      const relZLog = state.z - obs.z;
      const proj = Math.max(-halfLen, Math.min(halfLen, relXLog * ax + relZLog * az));
      const cxLog = obs.x + ax * proj;
      const czLog = obs.z + az * proj;
      const dx = state.x - cxLog;
      const dz = state.z - czLog;
      const hitR = obs.radius + bikeRadius;
      if (dx * dx + dz * dz < hitR * hitR) {
        triggerCrash(state, cxLog, czLog, eventsOut);
        return eventsOut;
      }
    } else {
      const dx = state.x - obs.x;
      const dz = state.z - obs.z;
      const hitR = obs.radius + bikeRadius * 0.9;
      if (dx * dx + dz * dz < hitR * hitR) {
        triggerCrash(state, obs.x, obs.z, eventsOut);
        return eventsOut;
      }
    }
  }

  const pushAndSlide = (cx: number, cz: number, hitR: number, speedKeep: number) => {
    const dx = state.x - cx;
    const dz = state.z - cz;
    const dist = Math.hypot(dx, dz) || 0.001;
    const nx = dx / dist;
    const nz = dz / dist;
    state.x = cx + nx * (hitR + 0.08);
    state.z = cz + nz * (hitR + 0.08);
    const vInto = state.vx * nx + state.vz * nz;
    if (vInto < 0) {
      state.vx -= vInto * 1.15 * nx;
      state.vz -= vInto * 1.15 * nz;
    }
    state.speed *= speedKeep;
    state.trauma = Math.min(0.45, state.trauma + 0.14);
  };

  // Roadside scenic rocks collision (2-pass sliding solver prevents wedging between adjacent boulders!)
  for (let pass = 0; pass < 2; pass++) {
    let resolvedAny = false;
    for (let i = 0; i < track.scenicRocks.length; i++) {
      const rock = track.scenicRocks[i];
      if (Math.abs(rock.z - state.z) > rock.radius + 1.6) continue;
      if (state.y >= rock.y + rock.height * 0.9) continue;
      const dx = state.x - rock.x;
      const dz = state.z - rock.z;
      const hitR = rock.radius * 0.98 + bikeRadius * 0.78;
      const distSq = dx * dx + dz * dz;
      if (distSq < hitR * hitR) {
        const dist = Math.sqrt(distSq) || 0.001;
        const nx = dx / dist;
        const nz = dz / dist;
        const fwdDot = -(nx * Math.sin(state.yaw) - nz * Math.cos(state.yaw));
        // Hard head-on slam crashes; light glancing brush or slow bump slides cleanly off
        if (pass === 0 && fwdDot > 0.62 && state.speed > 8.5) {
          triggerCrash(state, rock.x, rock.z, eventsOut);
          return eventsOut;
        }
        pushAndSlide(rock.x, rock.z, hitR, 0.84);
        resolvedAny = true;
      }
    }
    if (!resolvedAny) break;
  }

  // Trees: match exact rendered density (no invisible trees when treeDensity === 'reduced'!)
  const reducedTrees = Boolean(modifiers.reducedTreeDensity);
  for (let i = 0; i < track.scenicTrees.length; i++) {
    if (reducedTrees && i % 2 === 1) continue;
    const tree = track.scenicTrees[i];
    if (Math.abs(tree.z - state.z) > 1.8) continue;
    if (state.y >= tree.y + tree.height * 0.62) continue;
    const dx = state.x - tree.x;
    const dz = state.z - tree.z;
    const hitR = tree.radius + 0.36;
    const distSq = dx * dx + dz * dz;
    if (distSq < hitR * hitR) {
      const dist = Math.sqrt(distSq) || 0.001;
      const nx = dx / dist;
      const nz = dz / dist;
      const fwdDot = -(nx * Math.sin(state.yaw) - nz * Math.cos(state.yaw));
      if (fwdDot > 0.5 && state.speed > 6.5) {
        triggerCrash(state, tree.x, tree.z, eventsOut);
        return eventsOut;
      }
      pushAndSlide(tree.x, tree.z, hitR, 0.72);
    }
  }

  // Checkpoint arch timber posts collision (solid glancing deflection at low speed, crash head-on)
  for (let i = 0; i < track.checkpoints.length; i++) {
    const cp = track.checkpoints[i];
    if (Math.abs(cp.z - state.z) > 1.5) continue;
    if (state.y >= cp.y + 4.8) continue;
    const halfSpan = cp.halfWidth * 0.95;
    const nxPost = Math.cos(cp.yaw);
    const nzPost = Math.sin(cp.yaw);
    for (const side of [-1, 1] as const) {
      const px = cp.x + side * halfSpan * nxPost;
      const pz = cp.z + side * halfSpan * nzPost;
      const dx = state.x - px;
      const dz = state.z - pz;
      const hitR = 0.34 + bikeRadius * 0.75;
      const distSq = dx * dx + dz * dz;
      if (distSq < hitR * hitR) {
        const dist = Math.sqrt(distSq) || 0.001;
        const ncx = dx / dist;
        const ncz = dz / dist;
        const fwdDot = -(ncx * Math.sin(state.yaw) - ncz * Math.cos(state.yaw));
        if (fwdDot > 0.52 && state.speed > 6.5) {
          triggerCrash(state, px, pz, eventsOut);
          return eventsOut;
        }
        pushAndSlide(px, pz, hitR, 0.76);
      }
    }
  }

  return eventsOut;
}

function triggerCrash(
  state: BikeState,
  hitX: number,
  hitZ: number,
  eventsOut: SimEvent[],
): void {
  state.crashed = true;
  state.lastCrashX = state.x;
  state.lastCrashZ = state.z;
  state.crashes += 1;
  state.flowCombo = 0;
  state.flowTimer = 0;
  state.manualActive = false;
  state.recoveryTimer = 0;
  state.timeScale = 1.0;
  state.crashTimer = CRASH_FREEZE_DURATION;
  state.hitstopTimer = HITSTOP_DURATION;
  state.trauma = 0.94;
  state.drifting = false;
  state.stoppie = false;
  state.pumping = false;
  state.squashY = 0.72;
  state.suspensionFront = 0.95;
  state.suspensionRear = 0.85;

  const dx = state.x - hitX;
  const dz = state.z - hitZ;
  const len = Math.hypot(dx, dz) || 1;
  state.vx = (dx / len) * 6.5;
  state.vz = (dz / len) * 6.5;
  state.vy = 5.2;

  eventsOut.push({ type: 'crash', intensity: 1.0 });
}
