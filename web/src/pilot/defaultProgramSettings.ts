import { defaultSettings, normalizeSettings } from './programSettings';
import type { RehabProgramSettings } from './types';

const STORAGE_KEY = 'therapy.default-program-settings.v1';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadDefaultSettings(): RehabProgramSettings {
  try {
    const raw = storage()?.getItem(STORAGE_KEY);
    if (raw) return normalizeSettings(JSON.parse(raw));
  } catch {
    return defaultSettings();
  }
  return defaultSettings();
}

export function saveDefaultSettings(settings: RehabProgramSettings): void {
  try {
    storage()?.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    return;
  }
}

export function resetDefaultSettings(): RehabProgramSettings {
  try {
    storage()?.removeItem(STORAGE_KEY);
  } catch {
    return defaultSettings();
  }
  return defaultSettings();
}
