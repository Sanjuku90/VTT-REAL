import type { GraphicsSettings } from './types';

export const DEFAULT_GRAPHICS_SETTINGS: GraphicsSettings = {
  quality: 'high',
  shadows: true,
  rainDensity: 'full',
  treeDensity: 'full',
  showGoldGhost: false,
  showElevationProfile: false,
  difficulty: 'sim',
  showRacingLine: false,
  showTutorialHints: false,
  showJumpSpeedCue: false,
};

const STORAGE_KEY = 'crete_gfx_settings_v1';

export function loadGraphicsSettings(): GraphicsSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_GRAPHICS_SETTINGS };
    const p = JSON.parse(raw) as Partial<GraphicsSettings>;
    return {
      quality:
        p.quality === 'high' || p.quality === 'medium' || p.quality === 'low'
          ? p.quality
          : DEFAULT_GRAPHICS_SETTINGS.quality,
      shadows: typeof p.shadows === 'boolean' ? p.shadows : DEFAULT_GRAPHICS_SETTINGS.shadows,
      rainDensity:
        p.rainDensity === 'full' || p.rainDensity === 'light' || p.rainDensity === 'off'
          ? p.rainDensity
          : DEFAULT_GRAPHICS_SETTINGS.rainDensity,
      treeDensity:
        p.treeDensity === 'full' || p.treeDensity === 'reduced'
          ? p.treeDensity
          : DEFAULT_GRAPHICS_SETTINGS.treeDensity,
      showGoldGhost:
        typeof p.showGoldGhost === 'boolean'
          ? p.showGoldGhost
          : DEFAULT_GRAPHICS_SETTINGS.showGoldGhost,
      showElevationProfile:
        typeof p.showElevationProfile === 'boolean'
          ? p.showElevationProfile
          : DEFAULT_GRAPHICS_SETTINGS.showElevationProfile,
      difficulty:
        p.difficulty === 'arcade' || p.difficulty === 'sim'
          ? p.difficulty
          : DEFAULT_GRAPHICS_SETTINGS.difficulty,
      showRacingLine:
        typeof p.showRacingLine === 'boolean'
          ? p.showRacingLine
          : DEFAULT_GRAPHICS_SETTINGS.showRacingLine,
      showTutorialHints:
        typeof p.showTutorialHints === 'boolean'
          ? p.showTutorialHints
          : DEFAULT_GRAPHICS_SETTINGS.showTutorialHints,
      showJumpSpeedCue:
        typeof p.showJumpSpeedCue === 'boolean'
          ? p.showJumpSpeedCue
          : DEFAULT_GRAPHICS_SETTINGS.showJumpSpeedCue,
    };
  } catch {
    return { ...DEFAULT_GRAPHICS_SETTINGS };
  }
}

export function saveGraphicsSettings(settings: GraphicsSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

export function presetGraphicsSettings(quality: GraphicsSettings['quality'], current: GraphicsSettings): GraphicsSettings {
  if (quality === 'high') {
    return { ...current, quality, shadows: true, rainDensity: 'full', treeDensity: 'full' };
  }
  if (quality === 'medium') {
    return { ...current, quality, shadows: true, rainDensity: 'light', treeDensity: 'reduced' };
  }
  return { ...current, quality, shadows: false, rainDensity: 'off', treeDensity: 'reduced' };
}
