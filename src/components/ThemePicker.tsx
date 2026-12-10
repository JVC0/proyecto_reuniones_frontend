import { useEffect, useRef, useState } from 'react';
import { CheckIcon, PaletteIcon } from './Icons';
import { THEMES, applyTheme, getStoredTheme, type ThemeId } from '../lib/theme';

export default function ThemePicker() {
  const [theme, setTheme] = useState<ThemeId>(getStoredTheme);
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const choose = (id: ThemeId) => {
    setTheme(id);
    applyTheme(id);
    setOpen(false);
  };

  const current = THEMES.find((t) => t.id === theme) ?? THEMES[0];

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-on-chrome/75 transition hover:bg-on-chrome/8 hover:text-on-chrome"
      >
        <PaletteIcon size={18} />
        <span className="flex-1 text-left">Tema</span>
        <span className="text-xs text-on-chrome/65">{current.label}</span>
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Elegir tema"
          className="absolute inset-x-0 bottom-full z-10 mb-2 rounded-xl border border-accent bg-surface p-1.5 shadow-lg"
        >
          {THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              role="menuitemradio"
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
      )}
    </div>
  );
}
