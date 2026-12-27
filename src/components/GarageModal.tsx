import { useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import {
  BIKE_LIST,
  DECAL_STYLES,
  FRAME_SWATCHES,
  GOGGLE_SWATCHES,
  HELMET_SWATCHES,
  JERSEY_SWATCHES,
  RIDER_LIST,
  RIM_SWATCHES,
  switchBikeCategory,
  TIRE_COMPOUNDS,
  withUpdatedBikeSetup,
} from '../game/bikes';
import type { BikeCustomization, ColorSwatch, RiderId } from '../game/types';

export type GarageCameraPreset = 'hero' | 'profile' | 'rider' | 'wheels';

type GarageTab = 'rider' | 'bike' | 'workshop';

interface GarageModalProps {
  customization: BikeCustomization;
  completedChallengesCount: number;
  onChange: (next: BikeCustomization) => void;
  onOrbit: (deltaYaw: number, deltaPitch: number, deltaZoom?: number) => void;
  onCameraPreset: (preset: GarageCameraPreset) => void;
  onClose: () => void;
}

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-16 shrink-0 text-[10px] font-semibold tracking-[0.12em] text-[#F6F1E7]/55 uppercase">
        {label}
      </span>
      <div className="h-[2px] flex-1 bg-white/12">
        <div
          className="h-full bg-[#4FE05E] transition-all duration-200"
          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
        />
      </div>
      <span className="w-6 text-right font-mono text-[10px] text-[#F6F1E7]/85 tabular-nums">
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
    <div className="flex items-center justify-between gap-3">
      <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/60 uppercase">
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
                    : 'cursor-pointer border-white/25 hover:scale-105'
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

const CAMERA_PRESETS: Array<{ id: GarageCameraPreset; label: string }> = [
  { id: 'hero', label: '¾ Vue' },
  { id: 'profile', label: 'Profil' },
  { id: 'rider', label: 'Pilote' },
  { id: 'wheels', label: 'Roues' },
];

export function GarageModal({
  customization,
  completedChallengesCount,
  onChange,
  onOrbit,
  onCameraPreset,
  onClose,
}: GarageModalProps) {
  const [tab, setTab] = useState<GarageTab>('rider');
  const [preset, setPreset] = useState<GarageCameraPreset>('hero');
  const dragRef = useRef<{ id: number; x: number; y: number } | null>(null);

  const activeBike = BIKE_LIST.find((b) => b.id === customization.category) ?? BIKE_LIST[0];
  const activeRiderId: RiderId = customization.riderId ?? 'enduro';
  const activeRider = RIDER_LIST.find((r) => r.id === activeRiderId) ?? RIDER_LIST[0];
  const decal = customization.decalStyle ?? 'race';
  const brakeGrade = customization.brakeGrade ?? 'standard';
  const forkGrade = customization.forkGrade ?? 'standard';

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    dragRef.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.id !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
    onOrbit(-dx * 0.0085, dy * 0.006, 0);
  };

  const handlePointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (dragRef.current && dragRef.current.id === e.pointerId) {
      dragRef.current = null;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    }
  };

  const handleWheel = (e: WheelEvent<HTMLDivElement>) => {
    onOrbit(0, 0, e.deltaY * 0.003);
  };

  const pickPreset = (p: GarageCameraPreset) => {
    setPreset(p);
    onCameraPreset(p);
  };

  const selectTab = (nextTab: GarageTab) => {
    setTab(nextTab);
    if (nextTab === 'rider') pickPreset('rider');
    else if (nextTab === 'bike') pickPreset('hero');
    else pickPreset('wheels');
  };

  return (
    <div
      className="pointer-events-none fixed inset-0 z-30 flex flex-col sm:flex-row"
      role="dialog"
      aria-modal="true"
      aria-label="Atelier Garage 3D"
    >
      {/* Live 3D Orbit Viewport (zero dark blocker over the showroom!) */}
      <div
        className="pointer-events-auto relative flex-1 cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onWheel={handleWheel}
      >
        {/* Top-left floating studio label */}
        <div className="pointer-events-none absolute top-4 left-5 flex flex-col gap-0.5 sm:top-6 sm:left-7">
          <div className="flex items-baseline gap-2.5">
            <h2 className="hud-stroke font-display text-3xl leading-none font-extrabold tracking-wide text-[#F6F1E7] uppercase sm:text-4xl">
              Atelier 3D
            </h2>
            <span className="font-mono text-[11px] font-medium text-[#E8C99B]">
              {activeRider.name} · {activeBike.brand} {activeBike.model}
            </span>
          </div>
          <span className="font-mono text-[10px] tracking-wider text-[#F6F1E7]/60 uppercase">
            Plateau tournant · Glisser / Molette · Réglages mémorisés par vélo
          </span>
        </div>

        {/* Bottom-left quick camera angle bar */}
        <div className="pointer-events-auto absolute bottom-3 left-5 flex items-center gap-3 sm:bottom-6 sm:left-7">
          {CAMERA_PRESETS.map((cp) => (
            <button
              key={cp.id}
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => pickPreset(cp.id)}
              className={`cursor-pointer border-b-2 pb-0.5 font-display text-xs font-bold tracking-[0.12em] uppercase transition-colors ${
                preset === cp.id
                  ? 'border-[#E8632B] text-[#F6F1E7]'
                  : 'border-transparent text-[#F6F1E7]/60 hover:text-[#F6F1E7]'
              }`}
            >
              {cp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact solid semi-opaque customization panel (no backdrop-filter over WebGL!) */}
      <aside className="pointer-events-auto flex max-h-[46vh] w-full flex-col border-t border-white/12 bg-[#131B18]/94 sm:h-full sm:max-h-none sm:w-[344px] sm:border-t-0 sm:border-l">
        {/* Panel header + 3 tabs */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/10 px-5 pt-3 pb-2 sm:pt-4">
          <div className="flex items-center gap-4">
            {(
              [
                { id: 'rider', label: 'Cycliste' },
                { id: 'bike', label: 'Vélo' },
                { id: 'workshop', label: 'Réglages' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => selectTab(t.id)}
                className={`cursor-pointer border-b-2 pb-1 font-display text-base font-bold tracking-[0.08em] uppercase transition-colors ${
                  tab === t.id
                    ? 'border-[#E8632B] text-[#F6F1E7]'
                    : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-label="Fermer le garage"
            onClick={onClose}
            className="cursor-pointer px-1.5 py-0.5 font-mono text-sm text-[#F6F1E7]/65 transition-colors hover:text-[#F6F1E7]"
          >
            ✕
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto px-5 py-3.5">
          {tab === 'rider' && (
            <div className="flex flex-col gap-4">
              {/* 4 Selectable 3D Rider Characters */}
              <div className="grid grid-cols-2 gap-2">
                {RIDER_LIST.map((r) => {
                  const active = r.id === activeRiderId;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => onChange({ ...customization, riderId: r.id })}
                      className={`cursor-pointer rounded-sm border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? 'border-[#E8632B] bg-[#E8632B]/15 text-[#F6F1E7]'
                          : 'border-white/10 bg-white/[0.03] text-[#F6F1E7]/75 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="font-display text-lg leading-none font-bold uppercase">
                          {r.name}
                        </span>
                        <span className="font-mono text-[9px] text-[#E8C99B]">{r.role}</span>
                      </div>
                      <p className="mt-1 text-[10px] leading-snug text-[#F6F1E7]/55">
                        {r.tagline}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-col gap-3 border-t border-white/10 pt-3.5">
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
          )}

          {tab === 'bike' && (
            <div className="flex flex-col gap-3.5">
              {/* 5 MTB categories */}
              <div className="grid grid-cols-5 gap-1.5 border-b border-white/10 pb-2.5">
                {BIKE_LIST.map((presetBike) => {
                  const active = presetBike.id === customization.category;
                  return (
                    <button
                      key={presetBike.id}
                      type="button"
                      onClick={() => onChange(switchBikeCategory(customization, presetBike.id))}
                      className={`cursor-pointer border-b-2 pb-1 text-left transition-colors ${
                        active
                          ? 'border-[#E8632B] text-[#F6F1E7]'
                          : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]/85'
                      }`}
                    >
                      <div className="font-display text-sm leading-tight font-bold uppercase">
                        {presetBike.name}
                      </div>
                      <div className="font-mono text-[8px] text-[#F6F1E7]/45">{presetBike.brand}</div>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-baseline justify-between gap-2 text-[10px] text-[#F6F1E7]/70">
                <span>{activeBike.tagline}</span>
                <span className="shrink-0 font-mono text-[#E8C99B] tabular-nums">
                  {activeBike.weightKg}kg · {activeBike.travelMm}mm
                </span>
              </div>

              <div className="flex flex-col gap-1.5 border-b border-white/10 pb-3">
                <StatBar label="Poids" value={activeBike.stats.poids} />
                <StatBar label="Accél." value={activeBike.stats.acceleration} />
                <StatBar label="Maniab." value={activeBike.stats.maniabilite} />
                <StatBar label="Adhér." value={activeBike.stats.adherence} />
                <StatBar label="Freinage" value={activeBike.stats.freinage} />
                <StatBar label="Stabilité" value={activeBike.stats.stabilite} />
              </div>

              <div className="flex flex-col gap-3">
                <SwatchRow
                  label="Cadre"
                  list={FRAME_SWATCHES}
                  value={customization.frameColor}
                  completedChallengesCount={completedChallengesCount}
                  onPick={(hex) => onChange(withUpdatedBikeSetup(customization, { frameColor: hex }))}
                />
                <SwatchRow
                  label="Jantes"
                  list={RIM_SWATCHES}
                  value={customization.rimColor}
                  completedChallengesCount={completedChallengesCount}
                  onPick={(hex) => onChange(withUpdatedBikeSetup(customization, { rimColor: hex }))}
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/60 uppercase">
                    Stickers
                  </span>
                  <div className="flex items-center gap-2.5">
                    {DECAL_STYLES.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onChange(withUpdatedBikeSetup(customization, { decalStyle: d.id }))}
                        className={`cursor-pointer border-b-2 pb-0.5 text-[11px] font-semibold transition-colors ${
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
            </div>
          )}

          {tab === 'workshop' && (
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/60 uppercase">
                  Fourche
                </span>
                <div className="flex items-center gap-3">
                  {(['standard', 'factory'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChange(withUpdatedBikeSetup(customization, { forkGrade: g }))}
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

              <div className="flex items-center justify-between gap-3">
                <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/60 uppercase">
                  Freins
                </span>
                <div className="flex items-center gap-3">
                  {(['standard', 'race'] as const).map((g) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => onChange(withUpdatedBikeSetup(customization, { brakeGrade: g }))}
                      className={`cursor-pointer border-b-2 pb-0.5 text-xs font-semibold transition-colors ${
                        brakeGrade === g
                          ? 'border-[#E8632B] text-[#F6F1E7]'
                          : 'border-transparent text-[#F6F1E7]/50 hover:text-[#F6F1E7]'
                      }`}
                    >
                      {g === 'race' ? 'Course 4-pist.' : 'Standard'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/60 uppercase">
                  Pneus
                </span>
                <div className="flex items-center gap-3">
                  {TIRE_COMPOUNDS.map((tire) => (
                    <button
                      key={tire.id}
                      type="button"
                      onClick={() => onChange(withUpdatedBikeSetup(customization, { tireCompound: tire.id }))}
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

              <div className="flex flex-col gap-1.5 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold tracking-[0.14em] text-[#F6F1E7]/60 uppercase">
                    Pression suspension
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
                    onChange(
                      withUpdatedBikeSetup(customization, {
                        suspensionPressure: Number(e.target.value),
                      }),
                    )
                  }
                  className="h-1 w-full cursor-pointer accent-[#E8632B]"
                />
              </div>
            </div>
          )}
        </div>

        {/* Footer action */}
        <div className="shrink-0 border-t border-white/10 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="w-full cursor-pointer rounded-sm bg-[#E8632B] px-5 py-2.5 font-display text-xl font-bold tracking-[0.1em] text-[#F6F1E7] uppercase transition-colors hover:bg-[#F26F36]"
          >
            Valider &amp; Rouler
          </button>
        </div>
      </aside>
    </div>
  );
}
