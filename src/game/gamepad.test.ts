import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_GAMEPAD_SETTINGS,
  detectGamepadProfile,
  GamepadMapper,
  applyStickCurve,
  formatButtonIndex,
} from './gamepad';
import { createInitialBikeState, stepBikePhysics } from './physics';
import { buildTrackData } from './tracks';
import type { GamepadSettings, InputState } from './types';

test('detectGamepadProfile classifies Xbox, PlayStation, Switch correctly', () => {
  assert.equal(detectGamepadProfile('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e)'), 'xbox');
  assert.equal(detectGamepadProfile('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)'), 'playstation');
  assert.equal(detectGamepadProfile('Nintendo Switch Pro Controller (Vendor: 057e)'), 'switch');
  assert.equal(detectGamepadProfile('Generic USB Pad'), 'generic');
});

test('applyStickCurve respects deadzone and scales smoothly to 1', () => {
  assert.equal(applyStickCurve(0.08, 0.14, 1.0), 0);
  assert.equal(applyStickCurve(-0.1, 0.14, 1.0), 0);
  const mid = applyStickCurve(0.6, 0.14, 1.0);
  assert.ok(mid > 0.25 && mid < 0.75, `expected curved mid value, got ${mid}`);
  assert.equal(applyStickCurve(1.0, 0.14, 1.0), 1);
  assert.equal(applyStickCurve(-1.0, 0.14, 1.0), -1);
});

test('GamepadMapper handles analog triggers, remapped buttons, and edge triggers', () => {
  const mapper = new GamepadMapper();
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  buttons[7] = { pressed: true, value: 0.65 }; // RT
  buttons[6] = { pressed: false, value: 0 };
  buttons[2] = { pressed: true, value: 1 }; // Remapped jump -> X (index 2)
  buttons[10] = { pressed: true, value: 1 }; // Tabletop

  const customSettings: GamepadSettings = {
    ...DEFAULT_GAMEPAD_SETTINGS,
    bindings: { ...DEFAULT_GAMEPAD_SETTINGS.bindings, jump: 2 },
  };

  const f1 = mapper.pollSnapshot(
    [{ id: 'Xbox Wireless Controller', index: 0, connected: true, axes: [0.7, 0, 0, 0], buttons }],
    customSettings,
  );
  assert.ok(f1.steer > 0.4);
  assert.ok(f1.throttle > 0.5 && f1.throttle < 0.8);
  assert.equal(f1.jumpPressed, true);
  assert.equal(f1.tabletopHeld, true);
  assert.equal(formatButtonIndex(2, 'xbox'), 'X');

  const f2 = mapper.pollSnapshot(
    [{ id: 'Xbox Wireless Controller', index: 0, connected: true, axes: [0.7, 0, 0, 0], buttons }],
    customSettings,
  );
  assert.equal(f2.jumpPressed, false);
  assert.equal(f2.jumpHeld, true);
});

test('analog throttle drives proportional acceleration in physics', () => {
  const track = buildTrackData('pins');
  const sLow = createInitialBikeState(track);
  const sHigh = createInitialBikeState(track);
  const base: InputState = {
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

  for (let i = 0; i < 40; i++) {
    stepBikePhysics(sLow, { ...base, throttleAnalog: 0.25 }, track, 1 / 60);
    stepBikePhysics(sHigh, { ...base, throttleAnalog: 1.0 }, track, 1 / 60);
  }
  assert.ok(sHigh.speed > sLow.speed + 1.2, `expected full throttle faster (${sHigh.speed} vs ${sLow.speed})`);
});

test('GamepadMapper nav repeat, stick hysteresis, and disconnect reset behave reliably', () => {
  const mapper = new GamepadMapper();
  const emptyBtns = () => Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  const pad = (axes: number[], buttons = emptyBtns()) => ({
    id: 'Xbox Wireless Controller',
    index: 0,
    connected: true,
    axes,
    buttons,
  });

  // Initial stick tilt triggers navDown once
  const f1 = mapper.pollSnapshot([pad([0, 0.72, 0, 0])], DEFAULT_GAMEPAD_SETTINGS, 1000);
  assert.equal(f1.navDownPressed, true);

  // Brief jitter to 0.40 stays latched (hysteresis) -> no double trigger
  const f2 = mapper.pollSnapshot([pad([0, 0.4, 0, 0])], DEFAULT_GAMEPAD_SETTINGS, 1100);
  assert.equal(f2.navDownPressed, false);

  // Still held past initial 340ms repeat delay -> repeats once
  const f3 = mapper.pollSnapshot([pad([0, 0.75, 0, 0])], DEFAULT_GAMEPAD_SETTINGS, 1380);
  assert.equal(f3.navDownPressed, true);

  // Within 115ms repeat cooldown -> does not spam
  const f4 = mapper.pollSnapshot([pad([0, 0.75, 0, 0])], DEFAULT_GAMEPAD_SETTINGS, 1440);
  assert.equal(f4.navDownPressed, false);

  // Disconnect resets latch cleanly so reconnecting with tilt triggers immediately again
  mapper.pollSnapshot([], DEFAULT_GAMEPAD_SETTINGS, 1500);
  const f5 = mapper.pollSnapshot([pad([0, 0.75, 0, 0])], DEFAULT_GAMEPAD_SETTINGS, 1600);
  assert.equal(f5.navDownPressed, true);
});

