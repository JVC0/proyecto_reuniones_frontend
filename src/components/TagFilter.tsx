import { useEffect, useId, useRef, useState } from 'react';
import { CheckIcon, SearchIcon, TagIcon } from './Icons';
import { normalizeSearch } from '../lib/meetingFilters';
import { sameTag, type TagCount } from '../lib/tags';

interface TagFilterProps {
  options: TagCount[];
  selected: string[];
  onToggle: (tag: string) => void;
  onClear: () => void;
}

export default function TagFilter({ options, selected, onToggle, onClear }: TagFilterProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();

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

  const isSelected = (tag: string) => selected.some((t) => sameTag(t, tag));
  const q = normalizeSearch(query.trim());
  const visible = options
    .filter((o) => !q || normalizeSearch(o.tag).includes(q))
    .sort((a, b) => Number(isSelected(b.tag)) - Number(isSelected(a.tag)));

  const label =
    selected.length === 0
      ? 'Etiquetas'
      : selected.length === 1
        ? selected[0]
        : `${selected.length} etiquetas`;

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1 sm:flex-none">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
        className={`flex h-11 w-full items-center gap-2 rounded-[14px] border px-3 text-sm sm:w-auto sm:max-w-52 ${
          selected.length
            ? 'border-2 border-primary bg-light font-semibold text-dark'
            : 'border-accent bg-background text-dark'
        }`}
      >
        <TagIcon size={16} className="shrink-0 text-primary" />
        <span className="min-w-0 flex-1 truncate text-left">{label}</span>
      </button>

      {open && (
        <div
          id={panelId}
          className="fixed inset-x-4 z-30 mt-1 flex flex-col rounded-xl border border-accent bg-surface shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:w-72"
        >
          {options.length > 6 && (
            <label className="relative block border-b border-accent/60 p-2">
              <span className="sr-only">Buscar etiqueta</span>
              <SearchIcon
                size={16}
                className="pointer-events-none absolute left-4.5 top-1/2 -translate-y-1/2 text-primary"
              />
              <input
                type="search"
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar etiqueta…"
                className="h-9 w-full rounded-lg border border-accent bg-background pl-8 pr-2 text-sm text-dark outline-hidden focus:border-primary"
              />
            </label>
          )}

          <ul className="max-h-72 overflow-y-auto p-1" aria-label="Etiquetas">
            {visible.length === 0 && (
              <li className="px-3 py-4 text-center text-sm text-primary">
                {options.length ? 'Ninguna etiqueta coincide' : 'No hay etiquetas en esta vista'}
              </li>
            )}
            {visible.map(({ tag, count }) => {
              const checked = isSelected(tag);
              return (
                <li key={tag}>
                  <button
                    type="button"
                    aria-pressed={checked}
                    onClick={() => onToggle(tag)}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-dark hover:bg-light"
                  >
                    <span
                      className={`flex size-4.5 shrink-0 items-center justify-center rounded border ${
                        checked ? 'border-primary bg-primary text-on-primary' : 'border-accent bg-background'
                      }`}
                    >
                      {checked && <CheckIcon size={12} />}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{tag}</span>
                    <span className="shrink-0 text-xs text-primary">{count}</span>
                  </button>
                </li>
              );
            })}
          </ul>

          {selected.length > 0 && (
            <div className="flex items-center gap-2 border-t border-accent/60 px-3 py-2 text-xs text-primary">
              <span className="flex-1">
                {selected.length > 1 ? 'Reuniones con todas las marcadas' : '1 marcada'}
              </span>
              <button
                type="button"
                onClick={onClear}
                className="rounded-md px-2 py-1 font-semibold text-dark hover:bg-light"
              >
                Limpiar
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
