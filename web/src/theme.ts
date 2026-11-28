export type ThemeName = 'default' | 'violet';

const STORAGE_KEY = 'therapy.theme.v1';

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function loadTheme(): ThemeName {
  try {
    return storage()?.getItem(STORAGE_KEY) === 'violet' ? 'violet' : 'default';
  } catch {
    return 'default';
  }
}

export function saveTheme(theme: ThemeName): void {
  try {
    if (theme === 'default') {
      storage()?.removeItem(STORAGE_KEY);
    } else {
      storage()?.setItem(STORAGE_KEY, theme);
    }
  } catch {
    return;
  }
}

export function applyTheme(theme: ThemeName): void {
  try {
    const root = document.documentElement;
    if (theme === 'violet') {
      root.setAttribute('data-theme', 'violet');
    } else {
      root.removeAttribute('data-theme');
    }
  } catch {
    return;
  }
}
