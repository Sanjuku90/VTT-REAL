import type {
  GamepadAction,
  GamepadFrameState,
  GamepadProfile,
  GamepadSettings,
  GamepadStatus,
} from './types';

export const DEFAULT_GAMEPAD_BINDINGS: Record<GamepadAction, number> = {
  jump: 0,      // A / Cross
  back: 1,      // B / Circle
  respawn: 2,   // X / Square
  camera: 3,    // Y / Triangle
  sprint: 5,    // RB / R1
  barspin: 8,   // View / Share
  pause: 9,     // Start / Options
  tabletop: 10, // L3 click (or user-remapped button)
  manual: 11,   // R3 click (or lean stick back)
  weather: 12,  // D-Up
  garage: 13,   // D-Down
};

export const DEFAULT_GAMEPAD_SETTINGS: GamepadSettings = {
  enabled: true,
  deadzone: 0.14,
  sensitivity: 1.0,
  vibration: true,
  invertLean: false,
  glyphProfile: 'auto',
  bindings: { ...DEFAULT_GAMEPAD_BINDINGS },
};

const STORAGE_KEY = 'crete_gamepad_settings_v2';

export interface GlyphSet {
  jump: string;
  back: string;
  respawn: string;
  camera: string;
  throttle: string;
  rearBrake: string;
  frontBrake: string;
  sprint: string;
  pause: string;
  barspin: string;
  tabletop: string;
  manual: string;
  weather: string;
  garage: string;
}

export const GAMEPAD_GLYPHS: Record<Exclude<GamepadProfile, 'auto'>, GlyphSet> = {
  xbox: {
    jump: 'A',
    back: 'B',
    respawn: 'X',
    camera: 'Y',
    throttle: 'RT',
    rearBrake: 'LT',
    frontBrake: 'LB',
    sprint: 'RB',
    pause: 'Menu',
    barspin: 'View',
    tabletop: 'L3',
    manual: 'R3',
    weather: 'Haut',
    garage: 'Bas',
  },
  playstation: {
    jump: '×',
    back: '○',
    respawn: '□',
    camera: '△',
    throttle: 'R2',
    rearBrake: 'L2',
    frontBrake: 'L1',
    sprint: 'R1',
    pause: 'Options',
    barspin: 'Share',
    tabletop: 'L3',
    manual: 'R3',
    weather: 'Haut',
    garage: 'Bas',
  },
  switch: {
    jump: 'B',
    back: 'A',
    respawn: 'Y',
    camera: 'X',
    throttle: 'ZR',
    rearBrake: 'ZL',
    frontBrake: 'L',
    sprint: 'R',
    pause: '+',
    barspin: '-',
    tabletop: 'L3',
    manual: 'R3',
    weather: 'Haut',
    garage: 'Bas',
  },
  generic: {
    jump: 'B0',
    back: 'B1',
    respawn: 'B2',
    camera: 'B3',
    throttle: 'B7',
    rearBrake: 'B6',
    frontBrake: 'B4',
    sprint: 'B5',
    pause: 'Start',
    barspin: 'Select',
    tabletop: 'B10',
    manual: 'B11',
    weather: 'Haut',
    garage: 'Bas',
  },
};

export function formatButtonIndex(index: number, profile: Exclude<GamepadProfile, 'auto'>): string {
  const table: Record<Exclude<GamepadProfile, 'auto'>, Record<number, string>> = {
    xbox: {
      0: 'A', 1: 'B', 2: 'X', 3: 'Y', 4: 'LB', 5: 'RB', 6: 'LT', 7: 'RT',
      8: 'View', 9: 'Menu', 10: 'L3', 11: 'R3', 12: 'Haut', 13: 'Bas', 14: 'Gauche', 15: 'Droite',
    },
    playstation: {
      0: '×', 1: '○', 2: '□', 3: '△', 4: 'L1', 5: 'R1', 6: 'L2', 7: 'R2',
      8: 'Share', 9: 'Options', 10: 'L3', 11: 'R3', 12: 'Haut', 13: 'Bas', 14: 'Gauche', 15: 'Droite',
    },
    switch: {
      0: 'B', 1: 'A', 2: 'Y', 3: 'X', 4: 'L', 5: 'R', 6: 'ZL', 7: 'ZR',
      8: '-', 9: '+', 10: 'L3', 11: 'R3', 12: 'Haut', 13: 'Bas', 14: 'Gauche', 15: 'Droite',
    },
    generic: {},
  };
  return table[profile]?.[index] ?? `B${index}`;
}

export function loadGamepadSettings(): GamepadSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY) ?? window.localStorage.getItem('crete_gamepad_settings_v1');
    if (!raw) return { ...DEFAULT_GAMEPAD_SETTINGS, bindings: { ...DEFAULT_GAMEPAD_BINDINGS } };
    const p = JSON.parse(raw) as Partial<GamepadSettings>;
    const bindings: Record<GamepadAction, number> = { ...DEFAULT_GAMEPAD_BINDINGS };
    if (p.bindings && typeof p.bindings === 'object') {
      (Object.keys(DEFAULT_GAMEPAD_BINDINGS) as GamepadAction[]).forEach((k) => {
        const v = (p.bindings as Record<string, unknown>)[k];
        if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 24) {
          bindings[k] = v;
        }
      });
    }
    return {
      enabled: typeof p.enabled === 'boolean' ? p.enabled : DEFAULT_GAMEPAD_SETTINGS.enabled,
      deadzone:
        typeof p.deadzone === 'number'
          ? Math.max(0.04, Math.min(0.4, p.deadzone))
          : DEFAULT_GAMEPAD_SETTINGS.deadzone,
      sensitivity:
        typeof p.sensitivity === 'number'
          ? Math.max(0.6, Math.min(1.8, p.sensitivity))
          : DEFAULT_GAMEPAD_SETTINGS.sensitivity,
      vibration: typeof p.vibration === 'boolean' ? p.vibration : DEFAULT_GAMEPAD_SETTINGS.vibration,
      invertLean: typeof p.invertLean === 'boolean' ? p.invertLean : DEFAULT_GAMEPAD_SETTINGS.invertLean,
      glyphProfile:
        p.glyphProfile === 'xbox' ||
        p.glyphProfile === 'playstation' ||
        p.glyphProfile === 'switch' ||
        p.glyphProfile === 'generic'
          ? p.glyphProfile
          : 'auto',
      bindings,
    };
  } catch {
    return { ...DEFAULT_GAMEPAD_SETTINGS, bindings: { ...DEFAULT_GAMEPAD_BINDINGS } };
  }
}

export function persistGamepadSettings(settings: GamepadSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function detectGamepadProfile(id: string): Exclude<GamepadProfile, 'auto'> {
  const s = (id || '').toLowerCase();
  if (s.includes('xbox') || s.includes('xinput') || s.includes('microsoft') || s.includes('045e')) {
    return 'xbox';
  }
  if (s.includes('nintendo') || s.includes('switch') || s.includes('joy-con') || s.includes('pro controller') || s.includes('057e')) {
    return 'switch';
  }
  if (
    s.includes('dualsense') ||
    s.includes('dualshock') ||
    s.includes('playstation') ||
    s.includes('sony') ||
    s.includes('054c') ||
    s.includes('wireless controller')
  ) {
    return 'playstation';
  }
  return 'generic';
}

export function formatGamepadLabel(id: string): string {
  const profile = detectGamepadProfile(id);
  const s = (id || '').toLowerCase();
  if (profile === 'playstation') {
    if (s.includes('dualsense')) return 'PlayStation DualSense';
    if (s.includes('dualshock')) return 'PlayStation DualShock 4';
    return 'Manette PlayStation';
  }
  if (profile === 'xbox') return 'Manette Xbox';
  if (profile === 'switch') return 'Nintendo Switch Pro';
  const clean = id.replace(/\s*\(.*?\)\s*/g, '').trim();
  return clean || 'Manette standard';
}

export function applyStickCurve(
  raw: number,
  deadzone: number,
  sensitivity: number,
  exponent = 1.35,
): number {
  const abs = Math.abs(raw);
  if (abs <= deadzone) return 0;
  const rescaled = Math.min(1, (abs - deadzone) / Math.max(0.05, 1 - deadzone));
  const curved = Math.pow(rescaled, exponent) * sensitivity;
  return Math.sign(raw) * Math.max(0, Math.min(1, curved));
}

export function applyTriggerValue(raw: number, deadzone = 0.04): number {
  if (!Number.isFinite(raw) || raw <= deadzone) return 0;
  return Math.min(1, (raw - deadzone) / Math.max(0.05, 1 - deadzone));
}

export interface MinimalGamepadLike {
  id: string;
  index: number;
  connected?: boolean;
  axes: readonly number[];
  buttons: ReadonlyArray<{ pressed: boolean; value: number }>;
  vibrationActuator?: {
    playEffect?: (
      type: string,
      params: {
        startDelay: number;
        duration: number;
        weakMagnitude: number;
        strongMagnitude: number;
      },
    ) => Promise<string>;
  };
}

export function createEmptyGamepadFrame(): GamepadFrameState {
  return {
    steer: 0,
    throttle: 0,
    brakeRear: 0,
    brakeFront: 0,
    lean: 0,
    sprint: false,
    manualHeld: false,
    tabletopHeld: false,
    jumpHeld: false,
    jumpPressed: false,
    barspinPressed: false,
    confirmPressed: false,
    backPressed: false,
    pausePressed: false,
    respawnPressed: false,
    cameraTogglePressed: false,
    weatherTogglePressed: false,
    garageTogglePressed: false,
    navUpPressed: false,
    navDownPressed: false,
    navLeftPressed: false,
    navRightPressed: false,
    rawAxes: [],
    pressedButtons: [],
  };
}

export class GamepadMapper {
  private prevButtons: boolean[] = [];
  private prevStickDir = { left: false, right: false, up: false, down: false };
  private dirHoldStart = { left: 0, right: 0, up: 0, down: 0 };
  private dirLastRepeat = { left: 0, right: 0, up: 0, down: 0 };
  private activeIndex = -1;
  private lastStatus: GamepadStatus = {
    connected: false,
    name: '',
    profile: 'xbox',
    index: -1,
  };

  public getStatus(): GamepadStatus {
    return this.lastStatus;
  }

  public getEffectiveProfile(settings: GamepadSettings): Exclude<GamepadProfile, 'auto'> {
    if (settings.glyphProfile !== 'auto') return settings.glyphProfile;
    return this.lastStatus.connected ? this.lastStatus.profile : 'xbox';
  }

  private stepNavDir(
    key: 'left' | 'right' | 'up' | 'down',
    active: boolean,
    nowMs: number,
  ): boolean {
    if (!active) {
      this.prevStickDir[key] = false;
      this.dirHoldStart[key] = 0;
      this.dirLastRepeat[key] = 0;
      return false;
    }
    if (!this.prevStickDir[key]) {
      this.prevStickDir[key] = true;
      this.dirHoldStart[key] = nowMs;
      this.dirLastRepeat[key] = nowMs;
      return true;
    }
    const heldMs = nowMs - this.dirHoldStart[key];
    const sinceRepeat = nowMs - this.dirLastRepeat[key];
    if (heldMs >= 340 && sinceRepeat >= 115) {
      this.dirLastRepeat[key] = nowMs;
      return true;
    }
    return false;
  }

  public pollSnapshot(
    pads: readonly (MinimalGamepadLike | null)[],
    settings: GamepadSettings,
    nowMs = Date.now(),
  ): GamepadFrameState {
    const out = createEmptyGamepadFrame();

    let pad: MinimalGamepadLike | null = null;
    for (let i = 0; i < pads.length; i++) {
      const candidate = pads[i];
      if (candidate && candidate.connected !== false) {
        if (this.activeIndex === candidate.index) {
          pad = candidate;
          break;
        }
        if (!pad) pad = candidate;
      }
    }

    if (!pad) {
      if (this.lastStatus.connected) {
        this.lastStatus = { connected: false, name: '', profile: 'xbox', index: -1 };
        this.activeIndex = -1;
        this.prevButtons = [];
        this.prevStickDir = { left: false, right: false, up: false, down: false };
        this.dirHoldStart = { left: 0, right: 0, up: 0, down: 0 };
        this.dirLastRepeat = { left: 0, right: 0, up: 0, down: 0 };
      }
      return out;
    }

    this.activeIndex = pad.index;
    const profile = detectGamepadProfile(pad.id);
    this.lastStatus = {
      connected: true,
      name: formatGamepadLabel(pad.id),
      profile,
      index: pad.index,
    };

    const rawAxes = pad.axes ? [...pad.axes] : [];
    const pressedButtons: number[] = [];
    const btn = (idx: number) => pad!.buttons[idx]?.pressed === true;
    const val = (idx: number) => {
      const b = pad!.buttons[idx];
      if (!b) return 0;
      return typeof b.value === 'number' ? b.value : b.pressed ? 1 : 0;
    };
    const justPressed = (idx: number) => btn(idx) && !this.prevButtons[idx];
    const bind = settings.bindings ?? DEFAULT_GAMEPAD_BINDINGS;

    for (let i = 0; i < pad.buttons.length; i++) {
      if (pad.buttons[i]?.pressed) pressedButtons.push(i);
    }
    out.rawAxes = rawAxes;
    out.pressedButtons = pressedButtons;

    if (settings.enabled) {
      const lx = rawAxes[0] ?? 0;
      const ly = rawAxes[1] ?? 0;
      const ry = rawAxes[3] ?? 0;

      const analogSteer = applyStickCurve(lx, settings.deadzone, settings.sensitivity);
      const dpadLeft = btn(14);
      const dpadRight = btn(15);
      const dpadUp = btn(12);
      const dpadDown = btn(13);
      out.steer = Math.abs(analogSteer) > 0.01 ? analogSteer : dpadLeft ? -1 : dpadRight ? 1 : 0;

      const rt = applyTriggerValue(val(7));
      const lt = applyTriggerValue(val(6));
      const lb = applyTriggerValue(val(4));

      const stickUpThrottle = ly < -0.45 ? applyStickCurve(-ly, 0.35, 0.85, 1.2) : 0;
      out.throttle = Math.max(rt, stickUpThrottle);
      out.brakeRear = lt;
      out.brakeFront = lb;

      const rawLean = applyStickCurve(ry, settings.deadzone, 1.0, 1.25);
      out.lean = settings.invertLean ? -rawLean : rawLean;

      out.sprint = btn(bind.sprint);
      out.manualHeld = btn(bind.manual);
      out.tabletopHeld = btn(bind.tabletop);
      out.jumpHeld = btn(bind.jump);
      out.jumpPressed = justPressed(bind.jump);
      out.confirmPressed = justPressed(bind.jump);
      out.backPressed = justPressed(bind.back);
      out.respawnPressed = justPressed(bind.respawn);
      out.cameraTogglePressed = justPressed(bind.camera);
      out.barspinPressed = justPressed(bind.barspin);
      out.pausePressed = justPressed(bind.pause);
      out.weatherTogglePressed = justPressed(bind.weather);
      out.garageTogglePressed = justPressed(bind.garage);

      // Hysteresis prevents stick jitter from double-skipping menu items
      const navLeft = dpadLeft || lx < (this.prevStickDir.left ? -0.34 : -0.55);
      const navRight = dpadRight || lx > (this.prevStickDir.right ? 0.34 : 0.55);
      const navUp = dpadUp || ly < (this.prevStickDir.up ? -0.34 : -0.55);
      const navDown = dpadDown || ly > (this.prevStickDir.down ? 0.34 : 0.55);

      out.navLeftPressed = this.stepNavDir('left', navLeft, nowMs);
      out.navRightPressed = this.stepNavDir('right', navRight, nowMs);
      out.navUpPressed = this.stepNavDir('up', navUp, nowMs);
      out.navDownPressed = this.stepNavDir('down', navDown, nowMs);
    }

    this.prevButtons = pad.buttons.map((b) => Boolean(b?.pressed));
    return out;
  }

  public poll(settings: GamepadSettings): GamepadFrameState {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return createEmptyGamepadFrame();
    }
    try {
      const pads = navigator.getGamepads() as unknown as (MinimalGamepadLike | null)[];
      return this.pollSnapshot(pads || [], settings);
    } catch {
      return createEmptyGamepadFrame();
    }
  }

  public triggerRumble(
    strong: number,
    weak: number,
    durationMs: number,
    settings: GamepadSettings,
    force = false,
  ): void {
    if (!force && (!settings.enabled || !settings.vibration)) return;
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return;
    try {
      const pads = navigator.getGamepads();
      const pad =
        this.activeIndex >= 0 ? pads[this.activeIndex] : pads.find((p) => p && p.connected);
      const actuator = (pad as MinimalGamepadLike | undefined)?.vibrationActuator;
      if (actuator && typeof actuator.playEffect === 'function') {
        void actuator.playEffect('dual-rumble', {
          startDelay: 0,
          duration: Math.max(20, Math.min(800, durationMs)),
          weakMagnitude: Math.max(0, Math.min(1, weak)),
          strongMagnitude: Math.max(0, Math.min(1, strong)),
        });
      }
    } catch {
      // Haptics unsupported on this browser/controller
    }
  }
}
