import { presetGraphicsSettings } from '../game/settings';
import type { GraphicsQuality, GraphicsSettings } from '../game/types';

interface SettingsModalProps {
  settings: GraphicsSettings;
  onChange: (next: GraphicsSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 10, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Réglages"
    >
      <div className="game-panel flex max-h-[90vh] w-full max-w-md flex-col overflow-hidden rounded-sm">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 className="font-display text-3xl leading-none font-extrabold tracking-wide text-[#F6F1E7] uppercase">
            Réglages
          </h2>
          <button
            type="button"
            aria-label="Fermer les réglages"
            onClick={onClose}
            className="cursor-pointer px-2 py-1 font-mono text-sm text-[#F6F1E7]/60 transition-colors hover:text-[#F6F1E7]"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6">
          {/* Physics mode */}
          <div className="border-b border-white/10 py-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                Conduite
              </span>
              <div className="flex items-center gap-4">
                {(
                  [
                    ['sim', 'Simulation'],
                    ['arcade', 'Arcade'],
                  ] as Array<[GraphicsSettings['difficulty'], string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChange({ ...settings, difficulty: mode })}
                    className={`cursor-pointer border-b-2 pb-0.5 text-xs font-semibold transition-colors ${
                      settings.difficulty === mode
                        ? 'border-[#E8632B] text-[#F6F1E7]'
                        : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Graphics */}
          <div className="flex flex-col gap-3 border-b border-white/10 py-4">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                Qualité
              </span>
              <div className="flex items-center gap-4">
                {(
                  [
                    ['high', 'Élevée'],
                    ['medium', 'Moyenne'],
                    ['low', 'Rapide'],
                  ] as Array<[GraphicsQuality, string]>
                ).map(([q, label]) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onChange(presetGraphicsSettings(q, settings))}
                    className={`cursor-pointer border-b-2 pb-0.5 text-xs font-semibold transition-colors ${
                      settings.quality === q
                        ? 'border-[#E8632B] text-[#F6F1E7]'
                        : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-[#F6F1E7]/85">Pluie</span>
              <div className="flex items-center gap-3">
                {(
                  [
                    ['full', 'Forte'],
                    ['light', 'Légère'],
                    ['off', 'Off'],
                  ] as Array<[GraphicsSettings['rainDensity'], string]>
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => onChange({ ...settings, rainDensity: mode })}
                    className={`cursor-pointer border-b-2 pb-0.5 text-xs font-semibold transition-colors ${
                      settings.rainDensity === mode
                        ? 'border-[#E8632B] text-[#F6F1E7]'
                        : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Ombres dynamiques</span>
              <input
                type="checkbox"
                checked={settings.shadows}
                onChange={(e) => onChange({ ...settings, shadows: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Forêt dense</span>
              <input
                type="checkbox"
                checked={settings.treeDensity === 'full'}
                onChange={(e) =>
                  onChange({ ...settings, treeDensity: e.target.checked ? 'full' : 'reduced' })
                }
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Météo dynamique</span>
              <input
                type="checkbox"
                checked={Boolean(settings.dynamicWeather)}
                onChange={(e) => onChange({ ...settings, dynamicWeather: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Cycle jour / nuit</span>
              <input
                type="checkbox"
                checked={Boolean(settings.dayNightCycle)}
                onChange={(e) => onChange({ ...settings, dayNightCycle: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>
          </div>

          {/* Minimal HUD aids */}
          <div className="flex flex-col gap-3 py-4">
            <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
              Aides visuelles
            </span>

            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Fantôme médaille d’or</span>
              <input
                type="checkbox"
                checked={settings.showGoldGhost}
                onChange={(e) => onChange({ ...settings, showGoldGhost: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Profil de dénivelé</span>
              <input
                type="checkbox"
                checked={settings.showElevationProfile}
                onChange={(e) => onChange({ ...settings, showElevationProfile: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Trajectoire conseillée</span>
              <input
                type="checkbox"
                checked={settings.showRacingLine}
                onChange={(e) => onChange({ ...settings, showRacingLine: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Repère avant saut</span>
              <input
                type="checkbox"
                checked={settings.showJumpSpeedCue}
                onChange={(e) => onChange({ ...settings, showJumpSpeedCue: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between text-sm text-[#F6F1E7]/85">
              <span>Conseils d’initiation</span>
              <input
                type="checkbox"
                checked={settings.showTutorialHints}
                onChange={(e) => onChange({ ...settings, showTutorialHints: e.target.checked })}
                className="h-4 w-4 accent-[#E8632B]"
              />
            </label>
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
