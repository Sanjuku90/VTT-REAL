import {
  BIKE_LIST,
  DECAL_STYLES,
  FRAME_SWATCHES,
  GOGGLE_SWATCHES,
  HELMET_SWATCHES,
  JERSEY_SWATCHES,
  RIM_SWATCHES,
  TIRE_COMPOUNDS,
} from '../game/bikes';
import type { BikeCustomization, ColorSwatch } from '../game/types';

interface GarageModalProps {
  customization: BikeCustomization;
  completedChallengesCount: number;
  onChange: (next: BikeCustomization) => void;
  onClose: () => void;
}

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-20 shrink-0 text-[10px] font-semibold tracking-[0.12em] text-[#F6F1E7]/55 uppercase">
        {label}
      </span>
      <div className="h-[2px] flex-1 bg-white/12">
        <div
          className="h-full bg-[#4FE05E] transition-all duration-200"
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
      <span className="w-6 text-right font-mono text-[11px] text-[#F6F1E7]/85 tabular-nums">
        {value}
      </span>
    </div>
  );
}

function SwatchRow({
  label,
  list,
  value,
  completedChallengesCount,
  onPick,
}: {
  label: string;
  list: ColorSwatch[];
  value: string;
  completedChallengesCount: number;
  onPick: (hex: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
        {label}
      </span>
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {list.map((sw) => {
          const locked = (sw.requiredChallenges ?? 0) > completedChallengesCount;
          const selected = value.toLowerCase() === sw.hex.toLowerCase();
          return (
            <button
              key={sw.hex}
              type="button"
              disabled={locked}
              title={locked ? `${sw.label} (${sw.requiredChallenges} défis)` : sw.label}
              aria-label={
                locked
                  ? `${label} ${sw.label} verrouillé (${sw.requiredChallenges} défis requis)`
                  : `${label} ${sw.label}`
              }
              onClick={() => onPick(sw.hex)}
              className={`relative h-5 w-5 rounded-sm border transition-transform ${
                locked
                  ? 'cursor-not-allowed border-white/10 opacity-35'
                  : selected
                    ? 'scale-115 cursor-pointer border-[#F6F1E7]'
                    : 'cursor-pointer border-white/20 hover:scale-105'
              }`}
              style={{ backgroundColor: sw.hex }}
            >
              {locked && (
                <span className="absolute inset-0 flex items-center justify-center font-mono text-[9px] font-bold text-[#F6F1E7]">
                  {sw.requiredChallenges}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function GarageModal({
  customization,
  completedChallengesCount,
  onChange,
  onClose,
}: GarageModalProps) {
  const activePreset = BIKE_LIST.find((b) => b.id === customization.category) ?? BIKE_LIST[0];
  const decal = customization.decalStyle ?? 'race';
  const brakeGrade = customization.brakeGrade ?? 'standard';
  const forkGrade = customization.forkGrade ?? 'standard';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(8, 12, 10, 0.72)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Garage VTT"
    >
      <div className="game-panel flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-sm">
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-6 py-4">
          <div className="flex items-baseline gap-3">
            <h2 className="font-display text-3xl leading-none font-extrabold tracking-wide text-[#F6F1E7] uppercase">
              Garage
            </h2>
            <span className="font-mono text-[11px] text-[#45B8FF]">
              {activePreset.brand} {activePreset.model}
            </span>
          </div>
          <button
            type="button"
            aria-label="Fermer le garage"
            onClick={onClose}
            className="cursor-pointer px-2 py-1 font-mono text-sm text-[#F6F1E7]/60 transition-colors hover:text-[#F6F1E7]"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6">
          {/* 5 Categories / Brands underline tabs */}
          <div className="grid grid-cols-5 gap-2 border-b border-white/10 py-3">
            {BIKE_LIST.map((preset) => {
              const active = preset.id === customization.category;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onChange({ ...customization, category: preset.id })}
                  className={`cursor-pointer border-b-2 pb-1.5 text-left transition-colors ${
                    active
                      ? 'border-[#E8632B] text-[#F6F1E7]'
                      : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]/85'
                  }`}
                >
                  <div className="font-display text-base leading-tight font-bold uppercase sm:text-lg">
                    {preset.name}
                  </div>
                  <div className="font-mono text-[9px] text-[#F6F1E7]/50">{preset.brand}</div>
                </button>
              );
            })}
          </div>

          {/* Real physics stats */}
          <div className="flex flex-col gap-2 border-b border-white/10 py-3.5">
            <div className="flex items-baseline justify-between gap-2 text-[11px] text-[#F6F1E7]/70">
              <span>{activePreset.tagline}</span>
              <span className="font-mono text-[#E8C99B] tabular-nums">
                {activePreset.weightKg} kg · {activePreset.travelMm} mm
              </span>
            </div>
            <div className="grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
              <StatBar label="Poids" value={activePreset.stats.poids} />
              <StatBar label="Accél." value={activePreset.stats.acceleration} />
              <StatBar label="Maniab." value={activePreset.stats.maniabilite} />
              <StatBar label="Adhér." value={activePreset.stats.adherence} />
              <StatBar label="Débatt." value={activePreset.stats.debattement} />
              <StatBar label="Freinage" value={activePreset.stats.freinage} />
              <StatBar label="Stabilité" value={activePreset.stats.stabilite} />
            </div>
          </div>

          {/* Components: Fork, Brakes, Tires, Suspension Pressure */}
          <div className="flex flex-col gap-3 border-b border-white/10 py-3.5">
            <div className="flex items-center justify-between gap-4">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                Fourche
              </span>
              <div className="flex items-center gap-4">
                {(['standard', 'factory'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onChange({ ...customization, forkGrade: g })}
                    className={`cursor-pointer border-b-2 pb-0.5 text-xs font-semibold transition-colors ${
                      forkGrade === g
                        ? 'border-[#E8632B] text-[#F6F1E7]'
                        : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                    }`}
                  >
                    {g === 'factory' ? 'Factory Gold' : 'Standard'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                Freins
              </span>
              <div className="flex items-center gap-4">
                {(['standard', 'race'] as const).map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => onChange({ ...customization, brakeGrade: g })}
                    className={`cursor-pointer border-b-2 pb-0.5 text-xs font-semibold transition-colors ${
                      brakeGrade === g
                        ? 'border-[#E8632B] text-[#F6F1E7]'
                        : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                    }`}
                  >
                    {g === 'race' ? 'Course 4-pistons' : 'Standard'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                Pneus
              </span>
              <div className="flex items-center gap-4">
                {TIRE_COMPOUNDS.map((tire) => (
                  <button
                    key={tire.id}
                    type="button"
                    onClick={() => onChange({ ...customization, tireCompound: tire.id })}
                    className={`cursor-pointer border-b-2 pb-0.5 text-xs font-semibold transition-colors ${
                      customization.tireCompound === tire.id
                        ? 'border-[#E8632B] text-[#F6F1E7]'
                        : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                    }`}
                  >
                    {tire.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                  Pression susp.
                </span>
                <span className="font-mono text-[11px] text-[#E8C99B] tabular-nums">
                  {customization.suspensionPressure < 0.35
                    ? 'Souple'
                    : customization.suspensionPressure > 0.65
                      ? 'Ferme'
                      : 'Standard'}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={customization.suspensionPressure}
                aria-label="Pression de suspension"
                onChange={(e) =>
                  onChange({ ...customization, suspensionPressure: Number(e.target.value) })
                }
                className="h-1 w-full cursor-pointer accent-[#E8632B]"
              />
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/55 uppercase">
                Autocollants
              </span>
              <div className="flex items-center gap-3">
                {DECAL_STYLES.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => onChange({ ...customization, decalStyle: d.id })}
                    className={`cursor-pointer border-b-2 pb-0.5 text-xs font-semibold transition-colors ${
                      decal === d.id
                        ? 'border-[#E8632B] text-[#F6F1E7]'
                        : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Bike & Rider Colors */}
          <div className="flex flex-col gap-3 py-3.5">
            <SwatchRow
              label="Cadre"
              list={FRAME_SWATCHES}
              value={customization.frameColor}
              completedChallengesCount={completedChallengesCount}
              onPick={(hex) => onChange({ ...customization, frameColor: hex })}
            />
            <SwatchRow
              label="Jantes"
              list={RIM_SWATCHES}
              value={customization.rimColor}
              completedChallengesCount={completedChallengesCount}
              onPick={(hex) => onChange({ ...customization, rimColor: hex })}
            />
            <SwatchRow
              label="Casque"
              list={HELMET_SWATCHES}
              value={customization.helmetColor}
              completedChallengesCount={completedChallengesCount}
              onPick={(hex) => onChange({ ...customization, helmetColor: hex })}
            />
            <SwatchRow
              label="Maillot"
              list={JERSEY_SWATCHES}
              value={customization.jerseyColor ?? '#1D3B37'}
              completedChallengesCount={completedChallengesCount}
              onPick={(hex) => onChange({ ...customization, jerseyColor: hex })}
            />
            <SwatchRow
              label="Lunettes"
              list={GOGGLE_SWATCHES}
              value={customization.goggleColor ?? '#1B5E82'}
              completedChallengesCount={completedChallengesCount}
              onPick={(hex) => onChange({ ...customization, goggleColor: hex })}
            />
          </div>
        </div>

        <div className="shrink-0 border-t border-white/10 px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="w-full cursor-pointer rounded-sm bg-[#E8632B] px-5 py-2.5 font-display text-xl font-bold tracking-[0.1em] text-[#F6F1E7] uppercase hover:bg-[#F26F36]"
          >
            Valider
          </button>
        </div>
      </div>
    </div>
  );
}
