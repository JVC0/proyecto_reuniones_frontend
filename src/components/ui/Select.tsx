import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { CheckIcon, ChevronRightIcon } from './Icons';
import { useDismiss } from '../../lib/shared/useDismiss';

export interface SelectOption<T extends string> {
  value: T;
  label: string;
}

interface SelectProps<T extends string> {
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  className: string;
  wrapperClass?: string;
  placeholder?: string;
  icon?: ReactNode;
  id?: string;
  disabled?: boolean;
  'aria-label'?: string;
  'aria-labelledby'?: string;
  'aria-invalid'?: boolean;
}

const MAX_HEIGHT = 288;
const GAP = 4;
const EDGE = 8;

export default function Select<T extends string>({
  value,
  options,
  onChange,
  className,
  wrapperClass = 'w-full',
  placeholder,
  icon,
  disabled,
  ...buttonProps
}: SelectProps<T>) {
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const selected = options.find((o) => o.value === value);

  useDismiss(rootRef, open, () => setOpen(false));

  // La lista va en la capa superior para que los diálogos con scroll no la recorten.
  useLayoutEffect(() => {
    const list = listRef.current;
    const button = buttonRef.current;
    if (!open || !list || !button) return;
    list.showPopover();

    const place = () => {
      const rect = button.getBoundingClientRect();
      list.style.minWidth = `${rect.width}px`;
      const wanted = Math.min(list.scrollHeight + 2, MAX_HEIGHT);
      const below = window.innerHeight - rect.bottom - GAP - EDGE;
      const above = rect.top - GAP - EDGE;
      const up = below < wanted && above > below;
      list.style.maxHeight = `${Math.min(MAX_HEIGHT, up ? above : below)}px`;
      list.style.top = up ? 'auto' : `${rect.bottom + GAP}px`;
      list.style.bottom = up ? `${window.innerHeight - rect.top + GAP}px` : 'auto';
      list.style.transformOrigin = up ? 'bottom' : 'top';
      const maxLeft = document.documentElement.clientWidth - list.offsetWidth - EDGE;
      list.style.left = `${Math.max(EDGE, Math.min(rect.left, maxLeft))}px`;
    };

    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    // Si se abre mientras el diálogo aún está entrando, hay que volver a medir.
    window.addEventListener('animationend', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('animationend', place, true);
    };
  }, [open, options.length]);

  useEffect(() => {
    if (open) document.getElementById(`${listId}-${highlight}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, highlight, listId]);

  const openList = () => {
    setHighlight(Math.max(0, options.findIndex((o) => o.value === value)));
    setOpen(true);
  };

  const choose = (next: T) => {
    setOpen(false);
    buttonRef.current?.focus();
    if (next !== value) onChange(next);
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
      setHighlight((h) => (h + step + options.length) % options.length);
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      setHighlight(e.key === 'Home' ? 0 : options.length - 1);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (options[highlight]) choose(options[highlight].value);
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
      }
      setOpen(false);
    } else if (e.key.length === 1) {
      const letter = e.key.toLowerCase();
      for (let step = 1; step <= options.length; step++) {
        const i = (highlight + step) % options.length;
        if (options[i].label.toLowerCase().startsWith(letter)) {
          setHighlight(i);
          break;
        }
      }
    }
  };

  return (
    <div ref={rootRef} className={`relative ${wrapperClass}`}>
      <button
        {...buttonProps}
        ref={buttonRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open ? `${listId}-${highlight}` : undefined}
        disabled={disabled}
        onClick={() => {
          buttonRef.current?.focus();
          if (open) setOpen(false);
          else openList();
        }}
        onKeyDown={onKeyDown}
        onKeyUp={(e) => {
          // Firefox lanza un click al soltar la barra espaciadora.
          if (e.key === ' ') e.preventDefault();
        }}
        className={`flex w-full cursor-pointer items-center gap-2 text-left disabled:cursor-default ${className}`}
      >
        {icon}
        <span className={`min-w-0 flex-1 truncate ${selected ? '' : 'text-muted'}`}>
          {selected?.label ?? placeholder}
        </span>
        <ChevronRightIcon
          size={16}
          className={`shrink-0 text-primary transition ${open ? '-rotate-90' : 'rotate-90'}`}
        />
      </button>

      {open && !disabled && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          popover="manual"
          onMouseDown={(e) => e.preventDefault()}
          className="fixed inset-auto m-0 w-max max-w-[calc(100vw-1rem)] overflow-y-auto overscroll-contain [scrollbar-width:thin] rounded-xl border border-accent bg-surface p-1 text-left font-sans text-sm font-normal normal-case tracking-normal text-dark shadow-lg motion-safe:animate-pop-in"
        >
          {options.map((o, i) => {
            const isSelected = o.value === value;
            return (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={isSelected}
                onClick={() => choose(o.value)}
                onMouseEnter={() => setHighlight(i)}
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 ${
                  i === highlight ? 'bg-light' : ''
                } ${isSelected ? 'font-semibold' : ''}`}
              >
                <span className="min-w-0 flex-1 truncate">{o.label}</span>
                {isSelected && <CheckIcon size={16} className="shrink-0 text-primary" />}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
