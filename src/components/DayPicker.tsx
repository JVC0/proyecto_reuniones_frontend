import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { BackIcon, CalendarIcon, ChevronRightIcon, CloseIcon } from './Icons';
import { localDayKey } from '../lib/meetingFilters';

interface DayPickerProps {
  /** Selected day as YYYY-MM-DD, or '' for none. */
  value: string;
  onChange: (day: string) => void;
  /** Days (YYYY-MM-DD) that have at least one meeting; they get a dot. */
  markedDays?: Set<string>;
}

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];
const monthName = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const longDay = new Intl.DateTimeFormat('es-ES', { dateStyle: 'full' });

const parseDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const formatShort = (key: string) => {
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
};

/** 6×7 grid of dates for the month, weeks starting on Monday. */
function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, i) => new Date(year, month, 1 - offset + i));
}

export default function DayPicker({ value, onChange, markedDays }: DayPickerProps) {
  const [open, setOpen] = useState(false);
  const initial = value ? parseDay(value) : new Date();
  const [view, setView] = useState({ year: initial.getFullYear(), month: initial.getMonth() });
  const [focused, setFocused] = useState(value || localDayKey(new Date()));
  const rootRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const today = localDayKey(new Date());

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  useEffect(() => {
    if (open) gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focused}"]`)?.focus();
  }, [open, focused]);

  function toggle() {
    if (!open) {
      const start = value ? parseDay(value) : new Date();
      setView({ year: start.getFullYear(), month: start.getMonth() });
      setFocused(value || today);
    }
    setOpen((o) => !o);
  }

  const shiftMonth = (delta: number) =>
    setView(({ year, month }) => {
      const d = new Date(year, month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  function pick(key: string) {
    onChange(key);
    setOpen(false);
  }

  function moveFocus(days: number) {
    const d = parseDay(focused);
    d.setDate(d.getDate() + days);
    setFocused(localDayKey(d));
    setView({ year: d.getFullYear(), month: d.getMonth() });
  }

  function onGridKey(e: KeyboardEvent) {
    const moves: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowUp: -7,
      ArrowDown: 7,
    };
    if (e.key in moves) {
      e.preventDefault();
      moveFocus(moves[e.key]);
    } else if (e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      const d = parseDay(focused);
      d.setMonth(d.getMonth() + (e.key === 'PageUp' ? -1 : 1));
      setFocused(localDayKey(d));
      setView({ year: d.getFullYear(), month: d.getMonth() });
    }
  }

  const days = monthGrid(view.year, view.month);
  const title = monthName.format(new Date(view.year, view.month, 1));

  return (
    <div
      ref={rootRef}
      className="relative min-w-0 flex-1 sm:flex-none"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setOpen(false);
          rootRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
        }
      }}
    >
      <div
        className={`flex h-11 items-center rounded-[14px] border bg-background text-sm transition ${
          open || value ? 'border-primary' : 'border-accent'
        }`}
      >
        <button
          type="button"
          onClick={toggle}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={value ? `Día: ${longDay.format(parseDay(value))}` : 'Filtrar por día'}
          className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-[14px] pl-3 pr-2 text-left focus-visible:outline-2 focus-visible:outline-primary"
        >
          <CalendarIcon size={18} className="shrink-0 text-primary" />
          <span className={`truncate ${value ? 'font-semibold text-dark' : 'text-primary/80'}`}>
            {value ? formatShort(value) : 'Cualquier día'}
          </span>
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Quitar día"
            className="mr-1 flex size-8 shrink-0 items-center justify-center rounded-full text-primary hover:bg-accent/40"
          >
            <CloseIcon size={16} />
          </button>
        )}
      </div>

      {open && (
        <div
          role="dialog"
          aria-label="Elegir día"
          className="absolute left-0 top-full z-30 mt-2 w-74 rounded-2xl border border-accent bg-surface p-3 shadow-[0_12px_32px_rgba(0,0,0,0.18)]"
        >
          <div className="mb-2 flex items-center gap-1">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Mes anterior"
              className="flex size-9 items-center justify-center rounded-full text-primary hover:bg-light"
            >
              <BackIcon size={18} />
            </button>
            <p aria-live="polite" className="flex-1 text-center text-sm font-bold capitalize text-dark">
              {title}
            </p>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Mes siguiente"
              className="flex size-9 items-center justify-center rounded-full text-primary hover:bg-light"
            >
              <ChevronRightIcon size={18} />
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase text-primary/80">
            {WEEKDAYS.map((d) => (
              <span key={d} className="py-1">
                {d}
              </span>
            ))}
          </div>

          <div ref={gridRef} role="grid" onKeyDown={onGridKey} className="grid grid-cols-7 gap-0.5">
            {days.map((d) => {
              const key = localDayKey(d);
              const inMonth = d.getMonth() === view.month;
              const selected = key === value;
              const isToday = key === today;
              const marked = markedDays?.has(key);
              return (
                <button
                  key={key}
                  type="button"
                  data-day={key}
                  tabIndex={key === focused ? 0 : -1}
                  onClick={() => pick(key)}
                  aria-pressed={selected}
                  aria-label={`${longDay.format(d)}${marked ? ', con reuniones' : ''}`}
                  className={`relative flex aspect-square items-center justify-center rounded-full text-sm tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                    selected
                      ? 'bg-primary font-bold text-on-primary'
                      : isToday
                        ? 'font-bold text-primary ring-[1.5px] ring-primary ring-inset hover:bg-light'
                        : inMonth
                          ? 'text-dark hover:bg-light'
                          : 'text-dark/35 hover:bg-light'
                  }`}
                >
                  {d.getDate()}
                  {marked && (
                    <span
                      aria-hidden
                      className={`absolute bottom-1 size-1 rounded-full ${
                        selected ? 'bg-on-primary' : 'bg-primary'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex items-center justify-between border-t border-accent/60 pt-2">
            <button
              type="button"
              onClick={() => pick('')}
              className="rounded-full px-3 py-1.5 text-sm font-semibold text-primary hover:bg-light"
            >
              Borrar
            </button>
            <button
              type="button"
              onClick={() => pick(today)}
              className="rounded-full bg-light px-3 py-1.5 text-sm font-semibold text-dark hover:bg-accent/60"
            >
              Hoy
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
