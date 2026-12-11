import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { CheckIcon, CloseIcon, PencilIcon } from './Icons';
import Spinner from './Spinner';

interface EditableTextProps {
  value: string;
  label: string;
  onSave: (value: string) => Promise<void>;
  validate?: (value: string) => string | null;
  maxLength?: number;
  children?: ReactNode;
  className?: string;
}

export default function EditableText({
  value,
  label,
  onSave,
  validate,
  maxLength = 200,
  children,
  className = '',
}: EditableTextProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const start = () => {
    setDraft(value);
    setError(null);
    setEditing(true);
  };

  const cancel = () => {
    setEditing(false);
    setError(null);
  };

  const save = async () => {
    const next = draft.trim();
    if (next === value.trim()) return cancel();
    const problem = validate?.(next) ?? null;
    if (problem) return setError(problem);
    setSaving(true);
    try {
      await onSave(next);
      setEditing(false);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      save();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      cancel();
    }
  };

  if (!editing) {
    return (
      <span className={`flex min-w-0 items-center gap-1 ${className}`}>
        <span className="min-w-0 truncate">{children ?? value}</span>
        <button
          type="button"
          aria-label={`Editar ${label}`}
          onClick={start}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-primary active:bg-accent/40 hover:bg-accent/30"
        >
          <PencilIcon size={16} />
        </button>
      </span>
    );
  }

  return (
    <span className={`flex min-w-0 flex-col gap-1 ${className}`}>
      <span className="flex min-w-0 items-center gap-1">
        <input
          autoFocus
          aria-label={label}
          aria-invalid={!!error}
          value={draft}
          maxLength={maxLength}
          disabled={saving}
          onChange={(e) => {
            setDraft(e.target.value);
            setError(null);
          }}
          onKeyDown={onKeyDown}
          className="h-10 min-w-0 flex-1 rounded-md border-[1.5px] border-primary bg-background px-3 text-base font-normal text-dark outline-none focus:ring-2 focus:ring-accent"
        />
        <button
          type="button"
          aria-label="Guardar"
          onClick={save}
          disabled={saving}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary disabled:opacity-60"
        >
          {saving ? <Spinner className="size-4 text-on-primary" /> : <CheckIcon size={18} />}
        </button>
        <button
          type="button"
          aria-label="Cancelar"
          onClick={cancel}
          disabled={saving}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-primary active:bg-accent/40 hover:bg-accent/30"
        >
          <CloseIcon size={18} />
        </button>
      </span>
      {error && (
        <span role="alert" className="text-xs font-normal text-red-700">
          {error}
        </span>
      )}
    </span>
  );
}
