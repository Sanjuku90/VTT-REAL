import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BIKE_PRESETS,
  DEFAULT_BIKE_CUSTOMIZATION,
  RIDER_LIST,
  switchBikeCategory,
  withUpdatedBikeSetup,
} from './bikes';
import { createInitialBikeState, MAX_CRASHES, stepBikePhysics } from './physics';
import {
  decodeGhostShareCode,
  encodeGhostShareCode,
  evaluateChallengesForRun,
  mergeRunHistory,
} from './progression';
import {
  buildTrackData,
  calculateMedal,
  formatDelta,
  generateGoldPaceGhost,
  getGroundInfo,
  getTerrainHeight,
  getTrackCenterX,
  getTrackTangentYaw,
  TRACK_LIST,
} from './tracks';
import type { InputState, SimEvent } from './types';

const idleInput: InputState = {
  left: false,
  right: false,
  accelerate: false,
  brake: false,
  frontBrake: false,
  sprint: false,
  pump: false,
  manual: false,
  tabletop: false,
  barspinPressed: false,
  jumpHeld: false,
  jumpPressed: false,
};

test('flagship Sentier des Pins map is 3.2km long with rivers, crossings, bridges, forks, and sparse on-trail rocks', () => {
  assert.equal(TRACK_LIST.length, 1, 'only the first map should remain');
  const track = buildTrackData('pins');
  assert.ok(track.config.length >= 3000, `expected super-long trail >= 3000m, got ${track.config.length}`);
  assert.equal(track.checkpoints.length, 5, 'should have 5 checkpoints');
  assert.ok(track.bridges.length >= 6, 'should have at least 6 bridges along 3.2km');
  assert.ok(track.rivers.some((r) => !r.isCrossing), 'should have winding side rivers');
  assert.ok(track.rivers.some((r) => r.isCrossing), 'should have shallow fordable stream crossings');
  assert.ok(track.ramps.length >= 10, 'should have ramps');
  assert.ok(track.bonusGates.length >= 6, 'should have bonus/radar gates');
  assert.ok(track.forks.length >= 3, 'should have split-line forks');
  assert.ok(track.puddles.length >= 2, 'should have water puddles');
  const onTrailBoulders = track.obstacles.filter((o) => o.kind === 'boulder');
  assert.ok(onTrailBoulders.length <= 20, `expected few on-trail rocks, got ${onTrailBoulders.length}`);
  const goldGhost = generateGoldPaceGhost(track, 60);
  assert.equal(goldGhost.length, 61);
  assert.equal(goldGhost[60].t, track.config.goldTime);
});

test('all 4 selectable 3D rider presets exist with valid metadata', () => {
  assert.equal(RIDER_LIST.length, 4);
  const ids = new Set(RIDER_LIST.map((r) => r.id));
  assert.ok(ids.has('enduro'));
  assert.ok(ids.has('freeride'));
  assert.ok(ids.has('dh_pro'));
  assert.ok(ids.has('explorer'));
});

test('spawns at dead stop and responds cleanly to manual acceleration', () => {
  const track = buildTrackData('pins');
  const state = createInitialBikeState(track);
  assert.equal(state.speed, 0, 'must spawn at 0 km/h dead stop');

  for (let i = 0; i < 120; i++) {
    stepBikePhysics(state, { ...idleInput, accelerate: true }, track, 1 / 60);
  }
  assert.equal(state.crashes, 0, 'manual launch must survive 2s');
  assert.ok(state.z < -10 && state.speed > 5, 'manual pedaling should accelerate downhill');
});

test('braking reaches full dead stop, front fork dives, manual wheelie, and free ride mode work accurately', () => {
  const track = buildTrackData('pins');
  const s = createInitialBikeState(track);
  s.speed = 18;
  for (let i = 0; i < 20; i++) {
    stepBikePhysics(s, { ...idleInput, frontBrake: true }, track, 1 / 60);
  }
  assert.ok(s.stoppie || s.suspensionFront > 0.35, 'front brake should compress fork');

  const stopTest = createInitialBikeState(track);
  stopTest.speed = 12;
  for (let i = 0; i < 180; i++) {
    stepBikePhysics(stopTest, { ...idleInput, brake: true, frontBrake: true }, track, 1 / 60);
  }
  assert.ok(stopTest.speed < 0.8, `braking must stop bike without fake cruise floor (got ${stopTest.speed.toFixed(2)})`);

  const m = createInitialBikeState(track, true);
  m.speed = 16;
  for (let i = 0; i < 40; i++) {
    stepBikePhysics(m, { ...idleInput, manual: true }, track, 1 / 60);
  }
  assert.equal(m.manualActive, true, 'holding manual should lift front wheel');
  assert.ok(m.pitch > 0.15, 'manual should pitch bike nose upward');
  assert.equal(m.freeRide, true);
  assert.equal(m.maxCrashes, MAX_CRASHES);
});

test('air tricks score in arcade mode and crooked landing crashes strictly in sim mode', () => {
  const track = buildTrackData('pins');
  const s = createInitialBikeState(track);
  s.speed = 24;
  s.grounded = false;
  s.y += 4.5;
  s.vy = 11.5;
  const events: SimEvent[] = [];
  let minTimeScale = 1.0;

  for (let i = 0; i < 140; i++) {
    const straighten = i > 45;
    stepBikePhysics(
      s,
      { ...idleInput, right: !straighten, tabletop: !straighten, barspinPressed: i === 6 },
      track,
      1 / 60,
      events,
      BIKE_PRESETS.freeride,
      null,
      { difficulty: 'arcade' },
    );
    minTimeScale = Math.min(minTimeScale, s.timeScale);
    if (i > 20 && s.grounded) break;
  }
  const labels = events.filter((e) => e.type === 'trick').map((e) => e.label ?? '');
  assert.ok(labels.some((l) => l.includes('Barspin')), 'should trigger barspin');
  assert.ok(labels.some((l) => l.includes('Tabletop')), 'should trigger tabletop');
  assert.ok(labels.some((l) => l.includes('Whip')), 'should trigger whip');
  assert.ok(s.totalTricksLanded >= 3 && s.bestFlowCombo >= 3, 'should land all 3 tricks into Flow combo');
  assert.ok(minTimeScale < 1.0, 'big freeride trick air in arcade mode eases into slow-mo');

  const sim = createInitialBikeState(track);
  sim.speed = 20;
  sim.grounded = false;
  sim.y += 4.2;
  sim.vy = -1.0;
  sim.whipAngle = 0.95;
  sim.tabletopAngle = 0.9;
  for (let i = 0; i < 40; i++) {
    stepBikePhysics(
      sim,
      { ...idleInput, right: true, tabletop: true },
      track,
      1 / 60,
      [],
      BIKE_PRESETS.freeride,
      null,
      { difficulty: 'sim' },
    );
    assert.equal(sim.timeScale, 1.0, 'sim mode must never trigger slow-mo');
  }
  assert.ok(sim.crashes >= 1, 'crooked landing in sim mode must crash without auto-recovery');
});

test('fork selection rewards risky line, puddles and river crossings report water surface', () => {
  const track = buildTrackData('pins');
  const p = track.puddles[0];
  const info = getGroundInfo(p.x, p.z, 'pins', track.ramps, track.puddles);
  assert.equal(info.surface, 'water', 'standing on puddle must report water surface');

  const crossing = track.rivers.find((r) => r.isCrossing)!;
  const crossZ = (crossing.startZ + crossing.endZ) * 0.5;
  const crossInfo = getGroundInfo(getTrackCenterX(crossZ, 'pins'), crossZ, 'pins', track.ramps, track.puddles);
  assert.equal(crossInfo.surface, 'water', 'crossing shallow river ford must report water surface');

  const s = createInitialBikeState(track);
  const f = track.forks[0];
  const midZ = (f.startZ + f.endZ) * 0.5 + 1.0;
  s.z = midZ;
  s.x = getTrackCenterX(midZ, 'pins') + f.riskSide * 4.2;
  s.speed = 20;
  s.vz = -20;
  const events: SimEvent[] = [];
  for (let i = 0; i < 20; i++) {
    stepBikePhysics(s, idleInput, track, 1 / 60, events);
  }
  assert.ok(s.riskLinesTaken >= 1, 'taking risk side should record fork risk line');
  assert.ok(events.some((e) => e.type === 'fork_risk'));
});

test('progression evaluates pins challenges and merges Top-5 run history cleanly', () => {
  const unlocked = evaluateChallengesForRun({
    trackId: 'pins',
    victory: true,
    crashes: 0,
    maxSpeedKmh: 96,
    bestCombo: 4,
    totalTricks: 6,
    riskLinesTaken: 1,
    medal: 'or',
  });
  assert.ok(unlocked.includes('pins_no_crash'));
  assert.ok(unlocked.includes('pins_radar'));
  assert.ok(unlocked.includes('pins_risk'));
  assert.ok(unlocked.includes('pins_tricks'));
  assert.ok(unlocked.includes('pins_gold'));

  const hist = mergeRunHistory(
    [
      { elapsedTime: 165, score: 1000, bikeCategory: 'enduro', medal: 'argent', crashes: 1, dateIso: '2026-01-01' },
      { elapsedTime: 140, score: 1200, bikeCategory: 'downhill', medal: 'or', crashes: 0, dateIso: '2026-01-02' },
    ],
    { elapsedTime: 132, score: 1500, bikeCategory: 'freeride', medal: 'or', crashes: 0, dateIso: '2026-01-03' },
    5,
  );
  assert.equal(hist[0].elapsedTime, 132);
  assert.equal(hist.length, 3);
  assert.equal(formatDelta(-1.24), '-1.2s');
  assert.equal(calculateMedal(buildTrackData('pins').config, 130, false), 'or');
});

test('mud tires outperform dry tires on wet mud & sim difficulty tightens max speed', () => {
  const track = buildTrackData('pins');
  const mudZone = track.surfaceZones.find((z) => z.kind === 'mud');
  assert.ok(mudZone, 'pins should have mud zones');

  const runOnMud = (tire: 'dry' | 'mud', diff: 'arcade' | 'sim') => {
    const s = createInitialBikeState(track);
    s.z = mudZone.startZ - 28;
    s.x = getTrackCenterX(s.z, 'pins');
    s.y = getGroundInfo(s.x, s.z, 'pins', track.ramps, track.puddles).height;
    s.yaw = getTrackTangentYaw(s.z, 'pins');
    s.speed = 20;
    s.vx = -Math.sin(s.yaw) * s.speed;
    s.vz = -Math.cos(s.yaw) * s.speed;
    for (let i = 0; i < 45; i++) {
      s.x = getTrackCenterX(s.z, 'pins');
      s.yaw = getTrackTangentYaw(s.z, 'pins');
      s.grounded = true;
      s.y = getGroundInfo(s.x, s.z, 'pins', track.ramps, track.puddles).height;
      stepBikePhysics(s, { ...idleInput, accelerate: true }, track, 1 / 60, [], BIKE_PRESETS.enduro, null, {
        tireCompound: tire,
        weather: 'rain',
        difficulty: diff,
      });
    }
    return s;
  };

  const dryState = runOnMud('dry', 'arcade');
  const mudState = runOnMud('mud', 'arcade');
  const simState = runOnMud('dry', 'sim');

  assert.equal(mudState.surface, 'mud', `expected mud surface, got ${mudState.surface}`);
  assert.ok(mudState.speed > dryState.speed, `mud (${mudState.speed.toFixed(2)}) must beat dry (${dryState.speed.toFixed(2)}) in mud`);
  assert.ok(simState.speed <= dryState.speed + 0.01, `sim (${simState.speed.toFixed(2)}) must not beat arcade (${dryState.speed.toFixed(2)})`);
});

test('ghost share code CRETE1 round-trips cleanly and rejects corrupted codes', () => {
  const track = buildTrackData('pins');
  const gold = generateGoldPaceGhost(track, 20);
  const code = encodeGhostShareCode('pins', 142.5, gold);
  assert.ok(code.startsWith('CRETE1:'));

  const decoded = decodeGhostShareCode(code);
  assert.ok(decoded !== null);
  assert.equal(decoded.trackId, 'pins');
  assert.equal(decoded.bestTime, 142.5);
  assert.equal(decoded.ghost.length, gold.length);

  assert.equal(decodeGhostShareCode('INVALID:123'), null);
  assert.equal(decodeGhostShareCode('CRETE1:%%%notbase64%%%'), null);
});

test('5 bike presets, wheelie, no-hander, tailwhip, and fork/brake upgrades work accurately', () => {
  const categories = ['xc', 'trail', 'enduro', 'downhill', 'freeride'] as const;
  for (const cat of categories) {
    const preset = BIKE_PRESETS[cat];
    assert.ok(preset, `missing preset ${cat}`);
    assert.ok(preset.weightKg > 8 && preset.weightKg < 20);
    assert.ok(preset.travelMm >= 100 && preset.travelMm <= 230);
    assert.ok(preset.stats.freinage >= 1 && preset.stats.stabilite >= 1);
  }

  const track = buildTrackData('pins');

  const w = createInitialBikeState(track);
  w.speed = 14;
  for (let i = 0; i < 40; i++) {
    stepBikePhysics(w, { ...idleInput, manual: true, accelerate: true }, track, 1 / 60, [], BIKE_PRESETS.enduro);
  }
  assert.equal(w.wheelieActive, false, 'throttle/Gaz must never trigger wheelie tricks');
  assert.equal(w.manualActive, true, 'dedicated manual button still engages manual');

  // Holding throttle in the air must NEVER rotate into a frontflip
  const air = createInitialBikeState(track);
  air.grounded = false;
  air.airTime = 0.5;
  air.y = getGroundInfo(air.x, air.z, 'pins', track.ramps, track.puddles).height + 8;
  air.vy = 2;
  air.speed = 18;
  for (let i = 0; i < 40; i++) {
    stepBikePhysics(air, { ...idleInput, accelerate: true }, track, 1 / 60, [], BIKE_PRESETS.enduro);
  }
  assert.equal(air.flipAccum, 0, 'throttle/Gaz must never trigger air flips');
  assert.ok(!air.airTricks.includes('Frontflip'), 'throttle/Gaz must never award Frontflip');

  const a = createInitialBikeState(track);
  a.speed = 24;
  a.grounded = false;
  a.y += 5.0;
  a.vy = 11.0;
  const events: SimEvent[] = [];
  for (let i = 0; i < 140; i++) {
    const holdNoHand = i >= 5 && i <= 32;
    stepBikePhysics(
      a,
      { ...idleInput, nohanderHeld: holdNoHand, tailwhipPressed: i === 38 },
      track,
      1 / 60,
      events,
      BIKE_PRESETS.freeride,
      null,
      { difficulty: 'arcade' },
    );
    if (i > 45 && a.grounded) break;
  }
  const labels = events.filter((e) => e.type === 'trick').map((e) => e.label ?? '');
  assert.ok(labels.some((l) => l.includes('No-hander')), `expected No-hander, got ${labels.join(', ')}`);
  assert.ok(labels.some((l) => l.includes('Tailwhip')), `expected Tailwhip, got ${labels.join(', ')}`);
  assert.ok(a.trickFeed.length > 0, 'trickFeed should record landed tricks');

  const stopWith = (brakeGrade: 'standard' | 'race') => {
    const b = createInitialBikeState(track);
    b.speed = 28;
    for (let i = 0; i < 12; i++) {
      stepBikePhysics(b, { ...idleInput, brake: true, frontBrake: true }, track, 1 / 60, [], BIKE_PRESETS.downhill, null, {
        brakeGrade,
        forkGrade: brakeGrade === 'race' ? 'factory' : 'standard',
      });
    }
    return b.speed;
  };
  const raceSpeed = stopWith('race');
  const stdSpeed = stopWith('standard');
  assert.ok(raceSpeed > 0 && stdSpeed > 0, `expected both moving (race=${raceSpeed}, std=${stdSpeed})`);
  assert.ok(raceSpeed < stdSpeed, `race brakes (${raceSpeed.toFixed(2)}) should decelerate harder than standard (${stdSpeed.toFixed(2)})`);
});

test('skinnies report bridge surface above terrain, warning signs & waterfalls exist, and per-bike setups persist', () => {
  const track = buildTrackData('pins');
  assert.ok(track.skinnies.length >= 4, 'should have elevated wooden skinnies');
  assert.ok(track.waterfalls.length >= 3, 'should have alpine waterfalls beside gorges');
  assert.ok(track.warningSigns.some((w) => w.kind === 'bridge'), 'should warn before bridges');
  assert.ok(track.warningSigns.some((w) => w.kind === 'ford'), 'should warn before river crossings');
  assert.ok(track.warningSigns.some((w) => w.kind === 'fork'), 'should warn before forks');

  const sk = track.skinnies[0];
  const mz = (sk.startZ + sk.endZ) * 0.5;
  const slopeDxDz = (getTrackCenterX(mz - 1.0, 'pins') - getTrackCenterX(mz + 1.0, 'pins')) * 0.5;
  const perpScale = Math.min(2.6, Math.hypot(1, slopeDxDz));
  const sx = getTrackCenterX(mz, 'pins') + sk.sideOffset * perpScale;
  const skInfo = getGroundInfo(sx, mz, 'pins', track.ramps, track.puddles);
  assert.equal(skInfo.surface, 'bridge', 'riding on wooden skinny should report bridge surface');

  // Verify per-bike customization setup persistence
  let custom = withUpdatedBikeSetup(DEFAULT_BIKE_CUSTOMIZATION, {
    frameColor: '#86D93B',
    tireCompound: 'mud',
  });
  custom = switchBikeCategory(custom, 'downhill');
  custom = withUpdatedBikeSetup(custom, {
    frameColor: '#2A3033',
    forkGrade: 'factory',
    tireCompound: 'dry',
  });
  // Switch back to enduro -> restores Acid Green + mud tires
  custom = switchBikeCategory(custom, 'enduro');
  assert.equal(custom.frameColor, '#86D93B');
  assert.equal(custom.tireCompound, 'mud');
  // Switch back to downhill -> restores Carbon + factory fork + dry tires
  custom = switchBikeCategory(custom, 'downhill');
  assert.equal(custom.frameColor, '#2A3033');
  assert.equal(custom.forkGrade, 'factory');
  assert.equal(custom.tireCompound, 'dry');
});

test('outside berms bank higher than inside and bike stays neutral without player steering', () => {
  const track = buildTrackData('pins');
  // Find a strong right-hand curve (curvature > 0) away from bridges
  let curveZ = -100;
  let bestCurv = 0;
  for (let z = -100; z >= -700; z -= 6) {
    const cx = getTrackCenterX(z, 'pins');
    const cNext = getTrackCenterX(z - 4.5, 'pins');
    const cPrev = getTrackCenterX(z + 4.5, 'pins');
    const curv = (cNext - 2 * cx + cPrev) / 20.25;
    const gCenter = getTerrainHeight(cx, z, 'pins');
    if (curv > bestCurv && Math.abs(gCenter.bankSlope) > 0.12) {
      bestCurv = curv;
      curveZ = z;
    }
  }
  assert.ok(bestCurv > 0.003, 'expected a strong right-hand curve');

  const cx = getTrackCenterX(curveZ, 'pins');
  const leftOuter = getTerrainHeight(cx - 2.6, curveZ, 'pins').height;
  const rightInner = getTerrainHeight(cx + 2.6, curveZ, 'pins').height;
  assert.ok(
    leftOuter > rightInner,
    `outside (left) of right turn should be higher than inside (right): ${leftOuter} vs ${rightInner}`,
  );

  // Stopped rider on the curved trail with zero steering must NOT lean strongly
  const state = createInitialBikeState(track);
  state.x = cx;
  state.z = curveZ;
  state.y = getGroundInfo(cx, curveZ, 'pins', track.ramps, track.puddles).height;
  state.yaw = getTrackTangentYaw(curveZ, 'pins');
  state.speed = 0;
  state.grounded = true;
  const emptyInput = {
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    frontBrake: false,
    jumpPressed: false,
    jumpHeld: false,
    sprint: false,
    pump: false,
    manual: false,
    barspinPressed: false,
    tabletop: false,
    noHander: false,
    tailwhip: false,
  };
  for (let i = 0; i < 40; i++) {
    stepBikePhysics(state, emptyInput, track, 1 / 60, []);
  }
  assert.ok(
    Math.abs(state.roll) < 0.08,
    `bike should not auto-lean heavily when stopped/not steering on curve, got roll=${state.roll.toFixed(3)}`,
  );

  // Steering right at speed leans the bike cleanly right (negative roll)
  const ride = createInitialBikeState(track);
  ride.x = cx;
  ride.z = curveZ;
  ride.y = getGroundInfo(cx, curveZ, 'pins', track.ramps, track.puddles).height;
  ride.yaw = getTrackTangentYaw(curveZ, 'pins');
  ride.speed = 18;
  ride.vx = Math.sin(ride.yaw) * 18;
  ride.vz = -Math.cos(ride.yaw) * 18;
  ride.grounded = true;
  for (let i = 0; i < 25; i++) {
    stepBikePhysics(ride, { ...emptyInput, right: true }, track, 1 / 60, []);
  }
  assert.ok(
    ride.roll < -0.15,
    `steering right at speed should lean bike right (negative roll), got ${ride.roll.toFixed(3)}`,
  );
});

test('crash respawns at collision site and hard braking decelerates cleanly without whipping off-trail', () => {
  const track = buildTrackData('pins');
  const obs = track.obstacles[0];
  const state = createInitialBikeState(track);
  state.x = obs.x;
  state.z = obs.z + 0.25;
  state.y = getGroundInfo(state.x, state.z, 'pins', track.ramps, track.puddles).height;
  state.yaw = getTrackTangentYaw(state.z, 'pins');
  state.speed = 14;
  state.vx = Math.sin(state.yaw) * 14;
  state.vz = -Math.cos(state.yaw) * 14;
  state.grounded = true;
  state.checkpointIndex = 0;

  const idle = {
    left: false,
    right: false,
    accelerate: false,
    brake: false,
    frontBrake: false,
    jumpPressed: false,
    jumpHeld: false,
    sprint: false,
    pump: false,
    manual: false,
    barspinPressed: false,
    tabletop: false,
    noHander: false,
    tailwhip: false,
  };

  // Trigger crash on obstacle and run through crashTimer until respawn
  stepBikePhysics(state, idle, track, 1 / 60, []);
  assert.equal(state.crashed, true, 'expected obstacle collision crash');
  const impactZ = state.lastCrashZ!;
  for (let i = 0; i < 80 && state.crashed; i++) {
    stepBikePhysics(state, idle, track, 1 / 60, []);
  }
  assert.equal(state.crashed, false, 'should have respawned after crash timer');
  assert.ok(
    Math.abs(state.z - impactZ) < 1.5,
    `expected respawn near crash site (${impactZ}), got z=${state.z.toFixed(2)}`,
  );

  // Hard braking while slightly steering should decelerate strongly and stay on-trail
  const brakeState = createInitialBikeState(track);
  const startZ = -180;
  brakeState.x = getTrackCenterX(startZ, 'pins');
  brakeState.z = startZ;
  brakeState.y = getGroundInfo(brakeState.x, startZ, 'pins', track.ramps, track.puddles).height;
  const startYaw = getTrackTangentYaw(startZ, 'pins');
  brakeState.yaw = startYaw;
  brakeState.speed = 24;
  brakeState.vx = Math.sin(startYaw) * 24;
  brakeState.vz = -Math.cos(startYaw) * 24;
  brakeState.grounded = true;

  for (let i = 0; i < 45; i++) {
    stepBikePhysics(
      brakeState,
      { ...idle, brake: true, frontBrake: true, steerAnalog: 0.15 },
      track,
      1 / 60,
      [],
    );
  }
  assert.ok(brakeState.speed < 6, `expected rapid stop under full dual braking, got speed=${brakeState.speed.toFixed(2)}`);
  const groundAfter = getGroundInfo(brakeState.x, brakeState.z, 'pins', track.ramps, track.puddles);
  assert.ok(
    groundAfter.distFromCenter < groundAfter.halfWidth,
    `hard braking should keep rider on trail (dist=${groundAfter.distFromCenter.toFixed(2)}, hw=${groundAfter.halfWidth.toFixed(2)})`,
  );
});


