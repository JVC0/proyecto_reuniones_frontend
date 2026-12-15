import { useState } from 'react';
import { CheckIcon } from './Icons';
import { THEMES, applyTheme, getStoredTheme, type ThemeId } from '../lib/theme';

/** La lista de temas, dentro del menú de la cuenta. */
export default function ThemePicker() {
  const [theme, setTheme] = useState<ThemeId>(getStoredTheme);

  const choose = (id: ThemeId) => {
    setTheme(id);
    applyTheme(id);
  };

  return (
    <div role="radiogroup" aria-label="Tema">
      <p className="px-2.5 pb-1 text-xs font-semibold text-muted">Tema</p>
      {THEMES.map((t) => (
        <button
          key={t.id}
          type="button"
          role="radio"
          aria-checked={t.id === theme}
          onClick={() => choose(t.id)}
          className="flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-sm font-medium text-dark transition hover:bg-light"
        >
          <span
            className="size-5 shrink-0 rounded-full ring-1 ring-black/15"
            style={{
              background: `linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)`,
            }}
          />
          <span className="flex-1 text-left">{t.label}</span>
          {t.id === theme && <CheckIcon size={16} className="text-primary" />}
        </button>
      ))}
    </div>
  );
}
