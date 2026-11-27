export type ThemeId = 'classic' | 'light' | 'dark' | 'green';

export interface ThemeOption {
  id: ThemeId;
  label: string;
  swatch: [string, string];
}

export const THEMES: ThemeOption[] = [
  { id: 'classic', label: 'Clásico', swatch: ['#fff4cc', '#826600'] },
  { id: 'light', label: 'Claro', swatch: ['#f4f6f9', '#2f5fb3'] },
  { id: 'dark', label: 'Oscuro', swatch: ['#16150f', '#e8ca5d'] },
  { id: 'green', label: 'Verde pastel', swatch: ['#ecf7ee', '#3e7a4e'] },
];

const STORAGE_KEY = 'theme';

function isTheme(value: unknown): value is ThemeId {
  return THEMES.some((t) => t.id === value);
}

function readStoredValue(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getStoredTheme(): ThemeId {
  const value = readStoredValue();
  return isTheme(value) ? value : 'classic';
}

export function applyTheme(theme: ThemeId) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    return;
  }
}
