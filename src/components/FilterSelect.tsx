import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { CheckIcon, ChevronRightIcon } from './Icons';

interface FilterSelectProps<T extends string> {
  label: string;
  value: T;
  defaultValue: T;
  options: Record<T, string>;
  onChange: (value: T) => void;
}

export default function FilterSelect<T extends string>({
  label,
  value,
  defaultValue,
  options,
  onChange,
}: FilterSelectProps<T>) {
  const entries = Object.entries(options) as [T, string][];
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listId = useId();
  const active = value !== defaultValue;

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const openList = () => {
    setHighlight(Math.max(0, entries.findIndex(([v]) => v === value)));
    setOpen(true);
  };

  const choose = (v: T) => {
    onChange(v);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setHighlight((h) => (h + step + entries.length) % entries.length);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      choose(entries[highlight][0]);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className="relative min-w-0 flex-1 sm:flex-none">
      <button
        ref={buttonRef}
        type="button"
        aria-label={`${label}: ${options[value]}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${highlight}` : undefined}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={`flex h-11 w-full items-center gap-2 rounded-[14px] border px-3 text-sm text-dark sm:w-auto ${
          active ? 'border-2 border-primary bg-light font-semibold' : 'border-accent bg-background'
        }`}
      >
        <span className="min-w-0 flex-1 truncate text-left">{options[value]}</span>
        <ChevronRightIcon
          size={16}
          className={`shrink-0 text-primary transition ${open ? '-rotate-90' : 'rotate-90'}`}
        />
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={label}
          className="absolute left-0 z-30 mt-1 min-w-full rounded-xl border border-accent bg-surface p-1 shadow-lg sm:w-52"
        >
          {entries.map(([v, text], i) => {
            const selected = v === value;
            return (
              <li
                key={v}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={selected}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(v);
                }}
                onMouseEnter={() => setHighlight(i)}
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-dark ${
                  i === highlight ? 'bg-light' : ''
                } ${selected ? 'font-semibold' : ''}`}
              >
                <span className="min-w-0 flex-1 truncate">{text}</span>
                {selected && <CheckIcon size={16} className="shrink-0 text-primary" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
