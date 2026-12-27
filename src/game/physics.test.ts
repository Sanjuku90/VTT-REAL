import assert from 'node:assert/strict';
import test from 'node:test';
import { BIKE_PRESETS } from './bikes';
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

test('all 4 extended tracks build valid geometry, forks, puddles, gates, and gold ghost', () => {
  for (const cfg of TRACK_LIST) {
    const track = buildTrackData(cfg.id);
    assert.ok(track.config.length >= 1400, `${cfg.id}: expected long alpine descent`);
    assert.equal(track.checkpoints.length, 5, `${cfg.id}: should have 5 checkpoints`);
    assert.ok(track.ramps.length >= 6, `${cfg.id}: should have ramps`);
    assert.ok(track.bonusGates.length >= 4, `${cfg.id}: should have bonus/radar gates`);
    assert.ok(track.forks.length >= 2, `${cfg.id}: should have split-line forks`);
    assert.ok(track.puddles.length >= 1, `${cfg.id}: should have water puddles`);
    const goldGhost = generateGoldPaceGhost(track, 60);
    assert.equal(goldGhost.length, 61);
    assert.equal(goldGhost[60].t, track.config.goldTime);
  }
});

test('all tracks spawn at dead stop and respond cleanly to manual acceleration', () => {
  for (const cfg of TRACK_LIST) {
    const track = buildTrackData(cfg.id);
    const state = createInitialBikeState(track);
    assert.equal(state.speed, 0, `${cfg.id}: must spawn at 0 km/h dead stop`);

    for (let i = 0; i < 120; i++) {
      stepBikePhysics(state, { ...idleInput, accelerate: true }, track, 1 / 60);
    }
    assert.equal(state.crashes, 0, `${cfg.id}: manual launch must survive 2s`);
    assert.ok(state.z < -10 && state.speed > 5, `${cfg.id}: manual pedaling should accelerate downhill`);
  }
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
  const track = buildTrackData('park');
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

  // Strict simulation landing: landing sideways crashes immediately with zero slow-mo/recovery save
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

test('fork selection rewards risky line & puddles report water surface', () => {
  const track = buildTrackData('granit');
  const p = track.puddles[0];
  const info = getGroundInfo(p.x, p.z, 'granit', track.ramps, track.puddles);
  assert.equal(info.surface, 'water', 'standing on puddle must report water surface');

  const s = createInitialBikeState(track);
  const f = track.forks[0];
  const midZ = (f.startZ + f.endZ) * 0.5 + 1.0;
  s.z = midZ;
  s.x = getTrackCenterX(midZ, 'granit') + f.riskSide * 4.2;
  s.speed = 20;
  s.vz = -20;
  const events: SimEvent[] = [];
  for (let i = 0; i < 20; i++) {
    stepBikePhysics(s, idleInput, track, 1 / 60, events);
  }
  assert.ok(s.riskLinesTaken >= 1, 'taking risk side should record fork risk line');
  assert.ok(events.some((e) => e.type === 'fork_risk'));
});

test('progression evaluates challenges and merges Top-5 run history cleanly', () => {
  const unlocked = evaluateChallengesForRun({
    trackId: 'granit',
    victory: true,
    crashes: 0,
    maxSpeedKmh: 96,
    bestCombo: 4,
    totalTricks: 6,
    riskLinesTaken: 1,
    medal: 'or',
  });
  assert.ok(unlocked.includes('granit_radar'));
  assert.ok(unlocked.includes('granit_risk'));
  assert.ok(unlocked.includes('granit_gold'));

  const hist = mergeRunHistory(
    [
      { elapsedTime: 70, score: 1000, bikeCategory: 'enduro', medal: 'argent', crashes: 1, dateIso: '2026-01-01' },
      { elapsedTime: 65, score: 1200, bikeCategory: 'downhill', medal: 'or', crashes: 0, dateIso: '2026-01-02' },
    ],
    { elapsedTime: 62, score: 1500, bikeCategory: 'freeride', medal: 'or', crashes: 0, dateIso: '2026-01-03' },
    5,
  );
  assert.equal(hist[0].elapsedTime, 62);
  assert.equal(hist.length, 3);
  assert.equal(formatDelta(-1.24), '-1.2s');
  assert.equal(calculateMedal(buildTrackData('pins').config, 52, false), 'or');
});

test('mud tires outperform dry tires on wet mud & sim difficulty tightens max speed', () => {
  const track = buildTrackData('brumes');
  const mudZone = track.surfaceZones.find((z) => z.kind === 'mud' && z.startZ < -400) ?? track.surfaceZones.find((z) => z.kind === 'mud');
  assert.ok(mudZone, 'brumes should have a mud zone');

  const runOnMud = (tire: 'dry' | 'mud', diff: 'arcade' | 'sim') => {
    const s = createInitialBikeState(track);
    s.z = mudZone.startZ - 28;
    s.x = getTrackCenterX(s.z, 'brumes');
    s.y = getGroundInfo(s.x, s.z, 'brumes', track.ramps, track.puddles).height;
    s.yaw = getTrackTangentYaw(s.z, 'brumes');
    s.speed = 20;
    s.vx = -Math.sin(s.yaw) * s.speed;
    s.vz = -Math.cos(s.yaw) * s.speed;
    for (let i = 0; i < 45; i++) {
      s.x = getTrackCenterX(s.z, 'brumes');
      s.yaw = getTrackTangentYaw(s.z, 'brumes');
      s.grounded = true;
      s.y = getGroundInfo(s.x, s.z, 'brumes', track.ramps, track.puddles).height;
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
  const code = encodeGhostShareCode('pins', 54.32, gold);
  assert.ok(code.startsWith('CRETE1:'));

  const decoded = decodeGhostShareCode(code);
  assert.ok(decoded !== null);
  assert.equal(decoded.trackId, 'pins');
  assert.equal(decoded.bestTime, 54.32);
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

  const track = buildTrackData('park');

  // Wheelie: manual + throttle
  const w = createInitialBikeState(track);
  w.speed = 14;
  for (let i = 0; i < 40; i++) {
    stepBikePhysics(w, { ...idleInput, manual: true, accelerate: true }, track, 1 / 60, [], BIKE_PRESETS.enduro);
  }
  assert.equal(w.wheelieActive, true, 'manual + throttle should engage wheelie');

  // No-hander + Tailwhip in air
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

  // Course 4-piston brakes stop faster than standard brakes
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

