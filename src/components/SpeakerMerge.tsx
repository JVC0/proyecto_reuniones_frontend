import { useState } from 'react';
import Spinner from './Spinner';
import { speakerColor } from '../lib/speakers';

interface SpeakerMergeProps {
  speakers: string[];
  onMerge: (from: string[], into: string) => Promise<void>;
  onDone: () => void;
}

export default function SpeakerMerge({ speakers, onMerge, onDone }: SpeakerMergeProps) {
  const [selected, setSelected] = useState<string[]>([]);
  const [target, setTarget] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const into = target && selected.includes(target) ? target : selected[0];

  const toggle = (name: string) =>
    setSelected((s) => (s.includes(name) ? s.filter((n) => n !== name) : [...s, name]));

  async function merge() {
    if (selected.length < 2 || !into) return;
    setSaving(true);
    setError(null);
    try {
      await onMerge(selected, into);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudieron unificar los hablantes.');
      setSaving(false);
    }
  }

  return (
    <div className="mt-2 flex flex-col gap-3 rounded-[14px] border border-accent bg-background p-3">
      <p className="text-sm text-dark">
        Marca los hablantes que en realidad son la misma persona.
      </p>

      <ul className="flex flex-wrap gap-2">
        {speakers.map((name, i) => {
          const on = selected.includes(name);
          return (
            <li key={name}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() => toggle(name)}
                disabled={saving}
                className={`flex items-center gap-2 rounded-2xl border-[1.5px] px-3 py-1.5 text-sm font-semibold transition disabled:opacity-60 ${
                  on ? 'border-primary bg-primary text-on-primary' : 'border-accent text-dark'
                }`}
              >
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-full"
                  style={{ backgroundColor: speakerColor(i) }}
                />
                <span className="max-w-48 truncate">{name}</span>
              </button>
            </li>
          );
        })}
      </ul>

      {selected.length >= 2 && (
        <label className="flex flex-col gap-1.5">
          <span className="pl-1 text-sm font-semibold text-dark">Mantener el nombre</span>
          <select
            value={into}
            onChange={(e) => setTarget(e.target.value)}
            disabled={saving}
            className="h-11 rounded-[14px] border border-accent bg-surface px-3 text-base text-dark outline-hidden focus:border-2 focus:border-primary"
          >
            {selected.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
      )}

      {error && <p className="text-xs text-red-700">{error}</p>}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onDone}
          disabled={saving}
          className="h-10 rounded-xl px-4 text-sm font-semibold text-primary active:bg-accent/40"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={merge}
          disabled={saving || selected.length < 2}
          className="flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60"
        >
          {saving && <Spinner />}
          {selected.length >= 2
            ? `Unificar ${selected.length} en «${into}»`
            : 'Elige al menos 2'}
        </button>
      </div>
    </div>
  );
}
