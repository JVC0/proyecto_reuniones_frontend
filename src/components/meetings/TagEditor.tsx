import { useEffect, useId, useState, type KeyboardEvent } from 'react';
import { CloseIcon, PlusIcon, TagIcon } from '../ui/Icons';
import Spinner from '../ui/Spinner';
import { normalizeSearch } from '../../lib/meetings/meetingFilters';
import {
  TAG_MAX_LENGTH,
  cleanTag,
  fetchTagSuggestions,
  sameTag,
  validateTag,
  type TagCount,
} from '../../lib/meetings/tags';

const MAX_SUGGESTIONS = 8;

interface TagEditorProps {
  tags: string[];
  onChange: (tags: string[]) => Promise<void>;
  editable: boolean;
}

type Option = { kind: 'existing'; tag: string; count: number } | { kind: 'new'; tag: string };

export default function TagEditor({ tags, onChange, editable }: TagEditorProps) {
  const [suggestions, setSuggestions] = useState<TagCount[]>([]);
  const [draft, setDraft] = useState('');
  const [open, setOpen] = useState(false);
  const [highlight, setHighlight] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const listId = useId();

  useEffect(() => {
    if (!editable) return;
    let active = true;
    fetchTagSuggestions().then(
      (list) => {
        if (active) setSuggestions(list);
      },
      (err: Error) => console.error('Could not load tag suggestions', err),
    );
    return () => {
      active = false;
    };
  }, [editable]);

  const typed = cleanTag(draft);
  const query = normalizeSearch(typed);
  const existing: Option[] = suggestions
    .filter((s) => !tags.some((t) => sameTag(t, s.tag)))
    .filter((s) => !query || normalizeSearch(s.tag).includes(query))
    .sort(
      (a, b) =>
        Number(normalizeSearch(b.tag).startsWith(query)) -
        Number(normalizeSearch(a.tag).startsWith(query)),
    )
    .slice(0, MAX_SUGGESTIONS)
    .map((s) => ({ kind: 'existing', tag: s.tag, count: s.count }));
  const exactMatch = existing.some((o) => sameTag(o.tag, typed));
  const options: Option[] =
    typed && !exactMatch && !tags.some((t) => sameTag(t, typed))
      ? [...existing, { kind: 'new', tag: typed }]
      : existing;
  const showList = editable && open && options.length > 0;
  const active = Math.min(highlight, options.length - 1);

  const save = async (next: string[]) => {
    setSaving(true);
    setError(null);
    try {
      await onChange(next);
      return true;
    } catch (err) {
      setError((err as Error).message);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const add = async (raw: string) => {
    const clean = cleanTag(raw);
    const tag = suggestions.find((s) => sameTag(s.tag, clean))?.tag ?? clean;
    const problem = validateTag(tag, tags);
    if (problem) return setError(problem);
    if (await save([...tags, tag])) {
      setDraft('');
      setHighlight(0);
      setSuggestions((list) =>
        list.some((s) => sameTag(s.tag, tag))
          ? list.map((s) => (sameTag(s.tag, tag) ? { ...s, count: s.count + 1 } : s))
          : [...list, { tag, count: 1 }],
      );
    }
  };

  const remove = (tag: string) => save(tags.filter((t) => t !== tag));

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!options.length) return;
      e.preventDefault();
      setOpen(true);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setHighlight((active + step + options.length) % options.length);
    } else if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      if (saving) return;
      if (showList && options[active]) add(options[active].tag);
      else if (typed) add(typed);
    } else if (e.key === 'Backspace' && !draft && tags.length > 0 && !saving) {
      remove(tags[tags.length - 1]);
    } else if (e.key === 'Escape' && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  if (!editable && tags.length === 0) return null;

  return (
    <div className="relative">
      <ul className="flex flex-wrap items-center gap-1.5" aria-label="Etiquetas">
        <li aria-hidden className="text-primary">
          <TagIcon size={16} />
        </li>
        {tags.map((tag) => (
          <li
            key={tag}
            className="flex h-7 items-center gap-0.5 rounded-full border border-accent bg-light pl-2.5 pr-1 text-xs font-semibold text-dark"
          >
            <span className="max-w-40 truncate">{tag}</span>
            {editable && (
              <button
                type="button"
                aria-label={`Quitar etiqueta ${tag}`}
                onClick={() => remove(tag)}
                disabled={saving}
                className="flex size-5 items-center justify-center rounded-full text-primary hover:bg-accent/40 disabled:opacity-50"
              >
                <CloseIcon size={12} />
              </button>
            )}
          </li>
        ))}
        {editable && (
          <li className="flex min-w-40 flex-1 items-center">
            <input
              type="text"
              role="combobox"
              aria-label="Añadir etiqueta"
              aria-expanded={showList}
              aria-controls={listId}
              aria-autocomplete="list"
              aria-activedescendant={showList ? `${listId}-${active}` : undefined}
              value={draft}
              maxLength={TAG_MAX_LENGTH + 1}
              placeholder={tags.length ? 'Añadir…' : 'Añadir etiqueta…'}
              onChange={(e) => {
                setDraft(e.target.value);
                setHighlight(0);
                setOpen(true);
                setError(null);
              }}
              onFocus={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onKeyDown={onKeyDown}
              className="h-8 w-full min-w-0 rounded-full border border-dashed border-accent bg-background px-3 text-base text-dark sm:h-7 sm:text-sm outline-hidden placeholder:text-muted focus:border-solid focus:border-primary"
            />
            {saving && <Spinner className="ml-2 shrink-0 text-primary" />}
          </li>
        )}
      </ul>

      {showList && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Sugerencias de etiquetas"
          className="absolute left-0 right-0 z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border border-accent bg-surface p-1 shadow-lg sm:left-auto sm:w-72 origin-top motion-safe:animate-pop-in"
        >
          {options.map((opt, i) => (
            <li
              key={`${opt.kind}-${opt.tag}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault();
                add(opt.tag);
              }}
              onMouseEnter={() => setHighlight(i)}
              className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-dark ${
                i === active ? 'bg-light' : ''
              }`}
            >
              {opt.kind === 'existing' ? (
                <>
                  <TagIcon size={14} className="shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate">{opt.tag}</span>
                  <span className="shrink-0 text-xs text-muted">
                    {opt.count} {opt.count === 1 ? 'reunión' : 'reuniones'}
                  </span>
                </>
              ) : (
                <>
                  <PlusIcon size={14} className="shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 truncate">
                    Crear «<strong>{opt.tag}</strong>»
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {error && <p className="mt-1 text-xs text-red-700">{error}</p>}
    </div>
  );
}
