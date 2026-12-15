export type ThemeId = 'classic' | 'light' | 'dark' | 'green';

export interface ThemeOption {
  id: ThemeId;
  label: string;
  swatch: [string, string];
}

export const THEMES: ThemeOption[] = [
  { id: 'classic', label: 'Tinta', swatch: ['#f4f6f9', '#1d4fc4'] },
  { id: 'light', label: 'Ciruela', swatch: ['#f9f6f8', '#7d2155'] },
  { id: 'dark', label: 'Oscuro', swatch: ['#10141c', '#8fb0ff'] },
  { id: 'green', label: 'Verde pastel', swatch: ['#f3f7f4', '#1f6b45'] },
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
