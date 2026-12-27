import type {
  BikeCategory,
  BikeCustomization,
  BikePreset,
  BikeSetup,
  ColorSwatch,
  DecalStyle,
  RiderId,
  RiderPreset,
} from './types';

export const RIDER_PRESETS: Record<RiderId, RiderPreset> = {
  enduro: {
    id: 'enduro',
    name: 'Léo',
    role: 'Enduro',
    tagline: 'Intégral, sac hydratation · Équilibré',
    badge: 'ÉQUILIBRE',
  },
  freeride: {
    id: 'freeride',
    name: 'Maya',
    role: 'Freeride',
    tagline: 'Casque ouvert, hoodie & lunettes · Style libre',
    badge: 'STYLE',
  },
  dh_pro: {
    id: 'dh_pro',
    name: 'Alex',
    role: 'DH Pro',
    tagline: 'Armure torse, aileron aéro & minerve · Race',
    badge: 'PRO',
  },
  explorer: {
    id: 'explorer',
    name: 'Sam',
    role: 'Alpin',
    tagline: 'Bonnet-casque, doudoune & sac bivouac · Raid',
    badge: 'EXPÉDITION',
  },
};

export const RIDER_LIST: RiderPreset[] = [
  RIDER_PRESETS.enduro,
  RIDER_PRESETS.freeride,
  RIDER_PRESETS.dh_pro,
  RIDER_PRESETS.explorer,
];

export const BIKE_PRESETS: Record<BikeCategory, BikePreset> = {
  xc: {
    id: 'xc',
    brand: 'VALLÉE',
    model: 'Pulse 120',
    name: 'XC',
    tagline: 'Ultra léger · Relances instantanées',
    weightKg: 10.6,
    travelMm: 120,
    maxSpeedBonus: 0.4,
    accelMult: 1.24,
    jumpMult: 1.04,
    gripMult: 0.88,
    brakeMult: 0.92,
    stabilityMult: 0.86,
    spinRateMult: 1.12,
    suspensionStiffness: 1.22,
    stats: {
      poids: 96,
      acceleration: 94,
      maniabilite: 88,
      adherence: 68,
      debattement: 52,
      freinage: 74,
      stabilite: 62,
      vitesse: 78,
      sauts: 74,
      figures: 82,
    },
  },
  trail: {
    id: 'trail',
    brand: 'BRUME',
    model: 'Aiguille 145',
    name: 'Trail',
    tagline: 'Vif & joueur · Polyvalent en montagne',
    weightKg: 13.1,
    travelMm: 145,
    maxSpeedBonus: 0.8,
    accelMult: 1.12,
    jumpMult: 1.06,
    gripMult: 0.96,
    brakeMult: 0.98,
    stabilityMult: 0.94,
    spinRateMult: 1.08,
    suspensionStiffness: 1.08,
    stats: {
      poids: 84,
      acceleration: 86,
      maniabilite: 90,
      adherence: 78,
      debattement: 68,
      freinage: 80,
      stabilite: 76,
      vitesse: 80,
      sauts: 82,
      figures: 86,
    },
  },
  enduro: {
    id: 'enduro',
    brand: 'ROCHE',
    model: 'Crête 170',
    name: 'Enduro',
    tagline: 'Équilibré · Agile dans les épingles',
    weightKg: 14.8,
    travelMm: 170,
    maxSpeedBonus: 1.4,
    accelMult: 1.02,
    jumpMult: 1.0,
    gripMult: 1.05,
    brakeMult: 1.04,
    stabilityMult: 1.04,
    spinRateMult: 1.0,
    suspensionStiffness: 1.0,
    stats: {
      poids: 72,
      acceleration: 78,
      maniabilite: 84,
      adherence: 86,
      debattement: 82,
      freinage: 86,
      stabilite: 86,
      vitesse: 84,
      sauts: 80,
      figures: 80,
    },
  },
  downhill: {
    id: 'downhill',
    brand: 'APEX',
    model: 'Foudre 205',
    name: 'Downhill',
    tagline: 'Rails sur rochers · Vitesse de pointe',
    weightKg: 16.9,
    travelMm: 205,
    maxSpeedBonus: 3.6,
    accelMult: 0.92,
    jumpMult: 0.92,
    gripMult: 1.2,
    brakeMult: 1.18,
    stabilityMult: 1.24,
    spinRateMult: 0.82,
    suspensionStiffness: 0.84,
    stats: {
      poids: 54,
      acceleration: 66,
      maniabilite: 70,
      adherence: 96,
      debattement: 98,
      freinage: 96,
      stabilite: 98,
      vitesse: 98,
      sauts: 72,
      figures: 64,
    },
  },
  freeride: {
    id: 'freeride',
    brand: 'APEX',
    model: 'Rift 190',
    name: 'Freeride',
    tagline: 'Gros pop · Rotations & figures rapides',
    weightKg: 15.6,
    travelMm: 190,
    maxSpeedBonus: 1.6,
    accelMult: 1.08,
    jumpMult: 1.18,
    gripMult: 0.94,
    brakeMult: 1.06,
    stabilityMult: 0.96,
    spinRateMult: 1.32,
    suspensionStiffness: 1.12,
    stats: {
      poids: 66,
      acceleration: 82,
      maniabilite: 88,
      adherence: 76,
      debattement: 90,
      freinage: 84,
      stabilite: 80,
      vitesse: 86,
      sauts: 98,
      figures: 98,
    },
  },
};

export const BIKE_LIST: BikePreset[] = [
  BIKE_PRESETS.xc,
  BIKE_PRESETS.trail,
  BIKE_PRESETS.enduro,
  BIKE_PRESETS.downhill,
  BIKE_PRESETS.freeride,
];

export const FRAME_SWATCHES: ColorSwatch[] = [
  { label: 'Braise', hex: '#E8632B' },
  { label: 'Sapin', hex: '#2E6A52' },
  { label: 'Ardoise', hex: '#3B5972' },
  { label: 'Acide', hex: '#86D93B' },
  { label: 'Ocre', hex: '#D99B2B' },
  { label: 'Craie', hex: '#EFE9DD' },
  { label: 'Carbone', hex: '#2A3033' },
  { label: 'Or alpin', hex: '#D4A843', requiredChallenges: 2 },
  { label: 'Glacier', hex: '#63B7CE', requiredChallenges: 5 },
];

export const RIM_SWATCHES: ColorSwatch[] = [
  { label: 'Noir', hex: '#1C2123' },
  { label: 'Or', hex: '#D9A845' },
  { label: 'Braise', hex: '#E8632B' },
  { label: 'Acide', hex: '#86D93B' },
  { label: 'Titane', hex: '#8A949A' },
  { label: 'Glacier', hex: '#7DB5C9' },
  { label: 'Émeraude', hex: '#3FA35C', requiredChallenges: 4 },
];

export const HELMET_SWATCHES: ColorSwatch[] = [
  { label: 'Crème', hex: '#F6F1E7' },
  { label: 'Braise', hex: '#E8632B' },
  { label: 'Soleil', hex: '#F4C94E' },
  { label: 'Noir mat', hex: '#1D2224' },
  { label: 'Sauge', hex: '#4F7762' },
  { label: 'Rubis', hex: '#B83A3A', requiredChallenges: 3 },
];

export const JERSEY_SWATCHES: ColorSwatch[] = [
  { label: 'Sapin', hex: '#1D3B37' },
  { label: 'Soleil', hex: '#F4B83A' },
  { label: 'Braise', hex: '#D95424' },
  { label: 'Glacier', hex: '#2F6F8F' },
  { label: 'Craie', hex: '#EDE7DC' },
  { label: 'Noir', hex: '#1E2224' },
];

export const GOGGLE_SWATCHES: ColorSwatch[] = [
  { label: 'Iridium', hex: '#1B5E82' },
  { label: 'Or', hex: '#D49E2A' },
  { label: 'Émeraude', hex: '#2DA36B' },
  { label: 'Rubis', hex: '#B53838' },
  { label: 'Fumé', hex: '#161B1F' },
];

export const DECAL_STYLES: Array<{ id: DecalStyle; label: string }> = [
  { id: 'none', label: 'Aucun' },
  { id: 'alpine', label: 'Alpin' },
  { id: 'race', label: 'Course' },
  { id: 'crest', label: 'Crête' },
];

export const TIRE_COMPOUNDS = [
  { id: 'dry' as const, label: 'Sec', desc: 'Rapide sur terre, glisse dans la boue' },
  { id: 'mixed' as const, label: 'Mixte', desc: 'Polyvalent sec & humide' },
  { id: 'mud' as const, label: 'Boue', desc: 'Grip maximal boue/pluie, un peu plus lent' },
];

export const DEFAULT_BIKE_CUSTOMIZATION: BikeCustomization = {
  category: 'enduro',
  riderId: 'enduro',
  frameColor: '#E8632B',
  rimColor: '#1C2123',
  helmetColor: '#F6F1E7',
  jerseyColor: '#1D3B37',
  goggleColor: '#1B5E82',
  decalStyle: 'race',
  brakeGrade: 'standard',
  forkGrade: 'standard',
  tireCompound: 'mixed',
  suspensionPressure: 0.5,
};

const STORAGE_KEY = 'crete_bike_custom_v1';

export function extractBikeSetup(custom: BikeCustomization): BikeSetup {
  return {
    frameColor: custom.frameColor,
    rimColor: custom.rimColor,
    helmetColor: custom.helmetColor,
    jerseyColor: custom.jerseyColor ?? DEFAULT_BIKE_CUSTOMIZATION.jerseyColor!,
    goggleColor: custom.goggleColor ?? DEFAULT_BIKE_CUSTOMIZATION.goggleColor!,
    decalStyle: custom.decalStyle ?? DEFAULT_BIKE_CUSTOMIZATION.decalStyle!,
    brakeGrade: custom.brakeGrade ?? 'standard',
    forkGrade: custom.forkGrade ?? 'standard',
    tireCompound: custom.tireCompound,
    suspensionPressure: custom.suspensionPressure,
  };
}

/** Save the current setup under its category and load the saved setup (if any) for the target category. */
export function switchBikeCategory(
  current: BikeCustomization,
  target: BikeCategory,
): BikeCustomization {
  if (current.category === target) return current;
  const savedSetups: Partial<Record<BikeCategory, BikeSetup>> = {
    ...(current.savedSetups ?? {}),
    [current.category]: extractBikeSetup(current),
  };
  const nextSetup = savedSetups[target];
  if (!nextSetup) {
    return {
      ...current,
      category: target,
      savedSetups,
    };
  }
  return {
    ...current,
    ...nextSetup,
    category: target,
    savedSetups,
  };
}

export function withUpdatedBikeSetup(
  current: BikeCustomization,
  patch: Partial<BikeCustomization>,
): BikeCustomization {
  const merged: BikeCustomization = { ...current, ...patch };
  const savedSetups: Partial<Record<BikeCategory, BikeSetup>> = {
    ...(merged.savedSetups ?? {}),
    [merged.category]: extractBikeSetup(merged),
  };
  return { ...merged, savedSetups };
}

export function loadBikeCustomization(): BikeCustomization {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BIKE_CUSTOMIZATION };
    const parsed = JSON.parse(raw) as Partial<BikeCustomization>;
    const category: BikeCategory =
      parsed.category && parsed.category in BIKE_PRESETS ? parsed.category : 'enduro';
    const tireCompound =
      parsed.tireCompound === 'dry' || parsed.tireCompound === 'mixed' || parsed.tireCompound === 'mud'
        ? parsed.tireCompound
        : DEFAULT_BIKE_CUSTOMIZATION.tireCompound;
    const suspensionPressure =
      typeof parsed.suspensionPressure === 'number' && Number.isFinite(parsed.suspensionPressure)
        ? Math.max(0, Math.min(1, parsed.suspensionPressure))
        : DEFAULT_BIKE_CUSTOMIZATION.suspensionPressure;
    const riderId: RiderId =
      parsed.riderId && parsed.riderId in RIDER_PRESETS ? parsed.riderId : 'enduro';
    const savedSetups: Partial<Record<BikeCategory, BikeSetup>> = {};
    if (parsed.savedSetups && typeof parsed.savedSetups === 'object') {
      for (const key of Object.keys(BIKE_PRESETS) as BikeCategory[]) {
        const s = (parsed.savedSetups as Record<string, Partial<BikeSetup>>)[key];
        if (!s || typeof s !== 'object') continue;
        savedSetups[key] = {
          frameColor: typeof s.frameColor === 'string' ? s.frameColor : DEFAULT_BIKE_CUSTOMIZATION.frameColor,
          rimColor: typeof s.rimColor === 'string' ? s.rimColor : DEFAULT_BIKE_CUSTOMIZATION.rimColor,
          helmetColor: typeof s.helmetColor === 'string' ? s.helmetColor : DEFAULT_BIKE_CUSTOMIZATION.helmetColor,
          jerseyColor: typeof s.jerseyColor === 'string' ? s.jerseyColor : DEFAULT_BIKE_CUSTOMIZATION.jerseyColor!,
          goggleColor: typeof s.goggleColor === 'string' ? s.goggleColor : DEFAULT_BIKE_CUSTOMIZATION.goggleColor!,
          decalStyle:
            s.decalStyle === 'none' || s.decalStyle === 'alpine' || s.decalStyle === 'race' || s.decalStyle === 'crest'
              ? s.decalStyle
              : DEFAULT_BIKE_CUSTOMIZATION.decalStyle!,
          brakeGrade: s.brakeGrade === 'race' ? 'race' : 'standard',
          forkGrade: s.forkGrade === 'factory' ? 'factory' : 'standard',
          tireCompound:
            s.tireCompound === 'dry' || s.tireCompound === 'mixed' || s.tireCompound === 'mud'
              ? s.tireCompound
              : DEFAULT_BIKE_CUSTOMIZATION.tireCompound,
          suspensionPressure:
            typeof s.suspensionPressure === 'number' && Number.isFinite(s.suspensionPressure)
              ? Math.max(0, Math.min(1, s.suspensionPressure))
              : DEFAULT_BIKE_CUSTOMIZATION.suspensionPressure,
        };
      }
    }
    const base: BikeCustomization = {
      category,
      riderId,
      frameColor: typeof parsed.frameColor === 'string' ? parsed.frameColor : DEFAULT_BIKE_CUSTOMIZATION.frameColor,
      rimColor: typeof parsed.rimColor === 'string' ? parsed.rimColor : DEFAULT_BIKE_CUSTOMIZATION.rimColor,
      helmetColor: typeof parsed.helmetColor === 'string' ? parsed.helmetColor : DEFAULT_BIKE_CUSTOMIZATION.helmetColor,
      jerseyColor: typeof parsed.jerseyColor === 'string' ? parsed.jerseyColor : DEFAULT_BIKE_CUSTOMIZATION.jerseyColor,
      goggleColor: typeof parsed.goggleColor === 'string' ? parsed.goggleColor : DEFAULT_BIKE_CUSTOMIZATION.goggleColor,
      decalStyle:
        parsed.decalStyle === 'none' || parsed.decalStyle === 'alpine' || parsed.decalStyle === 'race' || parsed.decalStyle === 'crest'
          ? parsed.decalStyle
          : DEFAULT_BIKE_CUSTOMIZATION.decalStyle,
      brakeGrade: parsed.brakeGrade === 'race' ? 'race' : 'standard',
      forkGrade: parsed.forkGrade === 'factory' ? 'factory' : 'standard',
      tireCompound,
      suspensionPressure,
      savedSetups,
    };
    return base;
  } catch {
    return { ...DEFAULT_BIKE_CUSTOMIZATION };
  }
}

export function saveBikeCustomization(custom: BikeCustomization): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(custom));
  } catch {
    // Ignore storage errors
  }
}
