import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_GAMEPAD_BINDINGS,
  formatButtonIndex,
  GAMEPAD_GLYPHS,
} from '../game/gamepad';
import type {
  GamepadAction,
  GamepadProfile,
  GamepadSettings,
  GamepadStatus,
} from '../game/types';

interface GamepadModalProps {
  status: GamepadStatus;
  settings: GamepadSettings;
  getLiveAxes: () => {
    steer: number;
    throttle: number;
    brakeRear: number;
    brakeFront: number;
    lean: number;
    pressedButtons: number[];
  };
  onChange: (next: GamepadSettings) => void;
  onRebindingChange?: (active: boolean) => void;
  onTestVibration: () => void;
  onClose: () => void;
}

const REMAPPABLE_ACTIONS: Array<{ action: GamepadAction; label: string }> = [
  { action: 'jump', label: 'Sauter / Valider' },
  { action: 'back', label: 'Retour / Fermer' },
  { action: 'sprint', label: 'Sprint' },
  { action: 'barspin', label: 'Barspin' },
  { action: 'tabletop', label: 'Tabletop' },
  { action: 'manual', label: 'Manual' },
  { action: 'camera', label: 'Caméra' },
  { action: 'respawn', label: 'Retour PC' },
  { action: 'weather', label: 'Météo (jeu)' },
  { action: 'garage', label: 'Garage' },
  { action: 'pause', label: 'Pause' },
];

function LiveBar({ label, value, signed = false }: { label: string; value: number; signed?: boolean }) {
  const pct = signed ? ((value + 1) / 2) * 100 : value * 100;
  return (
    <div className="flex items-center gap-3">
      <span className="w-24 shrink-0 text-[11px] text-[#F6F1E7]/60">{label}</span>
      <div className="relative h-[3px] flex-1 bg-white/12">
        {signed ? (
          <>
            <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/30" />
            <div
              className="absolute top-0 bottom-0 bg-[#E8632B]"
              style={{
                left: value < 0 ? `${pct}%` : '50%',
                width: `${Math.abs(value) * 50}%`,
              }}
            />
          </>
        ) : (
          <div
            className="h-full bg-[#3FA35C]"
            style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
          />
        )}
      </div>
      <span className="w-9 text-right font-mono text-[11px] text-[#F6F1E7]/85 tabular-nums">
        {value.toFixed(2)}
      </span>
    </div>
  );
}

export function GamepadModal({
  status,
  settings,
  getLiveAxes,
  onChange,
  onRebindingChange,
  onTestVibration,
  onClose,
}: GamepadModalProps) {
  const [live, setLive] = useState({
    steer: 0,
    throttle: 0,
    brakeRear: 0,
    brakeFront: 0,
    lean: 0,
    pressedButtons: [] as number[],
  });
  const [rebinding, setRebinding] = useState<GamepadAction | null>(null);
  const rebindArmedRef = useRef(false);

  useEffect(() => {
    onRebindingChange?.(rebinding !== null);
    if (!rebinding) {
      rebindArmedRef.current = false;
    }
    return () => {
      onRebindingChange?.(false);
    };
  }, [onRebindingChange, rebinding]);

  useEffect(() => {
    if (!rebinding) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setRebinding(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [rebinding]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const snap = getLiveAxes();
      setLive(snap);
      if (!rebinding) return;
      // Wait until all buttons are released once before capturing a fresh press
      if (!rebindArmedRef.current) {
        if (snap.pressedButtons.length === 0) {
          rebindArmedRef.current = true;
        }
        return;
      }
      if (snap.pressedButtons.length > 0) {
        const chosen = snap.pressedButtons[0];
        const prevBtn = settings.bindings?.[rebinding] ?? DEFAULT_GAMEPAD_BINDINGS[rebinding];
        const nextBindings = { ...DEFAULT_GAMEPAD_BINDINGS, ...settings.bindings };
        // Swap any conflicting action cleanly so no button binding is lost
        (Object.keys(nextBindings) as GamepadAction[]).forEach((act) => {
          if (act !== rebinding && nextBindings[act] === chosen) {
            nextBindings[act] = prevBtn;
          }
        });
        nextBindings[rebinding] = chosen;
        onChange({ ...settings, bindings: nextBindings });
        setRebinding(null);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [getLiveAxes, onChange, rebinding, settings]);

  const effectiveProfile =
    settings.glyphProfile !== 'auto'
      ? settings.glyphProfile
      : status.connected
        ? status.profile
        : 'xbox';
  const g = GAMEPAD_GLYPHS[effectiveProfile];

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 10, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Manette et Commandes"
    >
      <div className="game-panel flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-sm">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-6 py-4">
          <div>
            <h2 className="font-display text-3xl leading-none font-extrabold tracking-wide text-[#F6F1E7] uppercase">
              Manette
            </h2>
            <p className={`mt-1 text-xs ${status.connected ? 'text-[#9CD4B2]' : 'text-[#F6F1E7]/50'}`}>
              {status.connected
                ? `${status.name} · Stick / Croix : naviguer · ${g.jump} : valider · ${g.back} : retour`
                : 'Aucune manette détectée'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer les réglages manette"
            onClick={onClose}
            className="cursor-pointer px-2 py-1 font-mono text-sm text-[#F6F1E7]/60 transition-colors hover:text-[#F6F1E7]"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6">
          {/* Core toggles & axes */}
          <div className="flex flex-col gap-2.5 border-b border-white/10 py-4">
            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Activer la manette</span>
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => onChange({ ...settings, enabled: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Vibrations</span>
              <input
                type="checkbox"
                checked={settings.vibration}
                onChange={(e) => onChange({ ...settings, vibration: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Inverser transfert de poids</span>
              <input
                type="checkbox"
                checked={settings.invertLean}
                onChange={(e) => onChange({ ...settings, invertLean: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>

            <label className="flex flex-col gap-1 pt-1">
              <div className="flex justify-between text-xs text-[#F6F1E7]/60">
                <span>Sensibilité</span>
                <span className="font-mono text-[#F6F1E7] tabular-nums">{settings.sensitivity.toFixed(2)}×</span>
              </div>
              <input
                type="range"
                min="0.6"
                max="1.8"
                step="0.05"
                value={settings.sensitivity}
                onChange={(e) => onChange({ ...settings, sensitivity: Number(e.target.value) })}
                className="h-1 w-full cursor-pointer accent-[#E8632B]"
              />
            </label>

            <label className="flex flex-col gap-1">
              <div className="flex justify-between text-xs text-[#F6F1E7]/60">
                <span>Zone morte</span>
                <span className="font-mono text-[#F6F1E7] tabular-nums">{Math.round(settings.deadzone * 100)}%</span>
              </div>
              <input
                type="range"
                min="0.04"
                max="0.35"
                step="0.01"
                value={settings.deadzone}
                onChange={(e) => onChange({ ...settings, deadzone: Number(e.target.value) })}
                className="h-1 w-full cursor-pointer accent-[#E8632B]"
              />
            </label>

            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                Icônes
              </span>
              <div className="flex items-center gap-3">
                {(['auto', 'xbox', 'playstation', 'switch'] as GamepadProfile[]).map((prof) => (
                  <button
                    key={prof}
                    type="button"
                    onClick={() => onChange({ ...settings, glyphProfile: prof })}
                    className={`cursor-pointer border-b-2 pb-0.5 text-xs font-semibold transition-colors ${
                      settings.glyphProfile === prof
                        ? 'border-[#E8632B] text-[#F6F1E7]'
                        : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                    }`}
                  >
                    {prof === 'auto' ? 'Auto' : prof === 'playstation' ? 'PS' : prof === 'xbox' ? 'Xbox' : 'Switch'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live axes monitor */}
          <div className="flex flex-col gap-2 border-b border-white/10 py-4">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                Test axes
              </span>
              <button
                type="button"
                onClick={onTestVibration}
                className="cursor-pointer font-mono text-[11px] font-semibold text-[#E6B34B] transition-colors hover:text-[#F6CB6B]"
              >
                Tester vibration
              </button>
            </div>
            <LiveBar label="Direction (G)" value={live.steer} signed />
            <LiveBar label={`Accél. (${g.throttle})`} value={live.throttle} />
            <LiveBar label={`Frein arr. (${g.rearBrake})`} value={live.brakeRear} />
            <LiveBar label={`Frein av. (${g.frontBrake})`} value={live.brakeFront} />
            <LiveBar label="Poids (D)" value={live.lean} signed />
          </div>

          {/* Button remapping */}
          <div className="py-4">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                Boutons
              </span>
              <button
                type="button"
                onClick={() => {
                  setRebinding(null);
                  onChange({ ...settings, bindings: { ...DEFAULT_GAMEPAD_BINDINGS } });
                }}
                className="cursor-pointer font-mono text-[11px] text-[#F6F1E7]/55 transition-colors hover:text-[#F6F1E7]"
              >
                Réinitialiser
              </button>
            </div>
            <div className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">
              {REMAPPABLE_ACTIONS.map(({ action, label }) => {
                const isWaiting = rebinding === action;
                const btnIdx = settings.bindings?.[action] ?? DEFAULT_GAMEPAD_BINDINGS[action];
                return (
                  <div
                    key={action}
                    className="flex items-center justify-between border-b border-white/8 py-1.5 text-xs"
                  >
                    <span className="text-[#F6F1E7]/85">{label}</span>
                    <button
                      type="button"
                      onClick={() => setRebinding(isWaiting ? null : action)}
                      className={`cursor-pointer font-mono text-[11px] font-bold transition-colors ${
                        isWaiting
                          ? 'text-[#E8632B]'
                          : 'text-[#E6B34B] hover:text-[#F6CB6B]'
                      }`}
                    >
                      {isWaiting ? 'Appuie…' : formatButtonIndex(btnIdx, effectiveProfile)}
                    </button>
                  </div>
                );
              })}
            </div>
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
