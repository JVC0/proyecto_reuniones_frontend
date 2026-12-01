import { useState, type KeyboardEvent } from 'react';
import { CloseIcon, PlusIcon } from './Icons';
import Spinner from './Spinner';
import {
  canWriteTo,
  createWorkspace,
  validateWorkspaceName,
  type Workspace,
} from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

interface WorkspacePickerProps {
  userId: string;
  value: string;
  onChange: (workspaceId: string) => void;
  disabled?: boolean;
}

const inputClass =
  'h-12 min-w-0 flex-1 rounded-[14px] border border-accent bg-background px-3 text-base text-dark outline-hidden placeholder:text-primary/70 focus:border-2 focus:border-primary disabled:opacity-60';

export default function WorkspacePicker({
  userId,
  value,
  onChange,
  disabled = false,
}: WorkspacePickerProps) {
  const { workspaces, reload } = useWorkspaces();
  const [created, setCreated] = useState<Workspace[]>([]);
  const options = [
    ...workspaces.filter(canWriteTo),
    ...created.filter((c) => !workspaces.some((w) => w.id === c.id)),
  ].sort((a, b) => a.name.localeCompare(b.name));

  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const cancel = () => {
    setAdding(false);
    setName('');
    setError(null);
  };

  const create = async () => {
    const problem = validateWorkspaceName(name);
    if (problem) return setError(problem);
    setSaving(true);
    try {
      const ws = await createWorkspace(userId, name);
      setCreated((list) => [...list, ws]);
      onChange(ws.id);
      reload();
      cancel();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el espacio.');
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      create();
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      e.nativeEvent.stopImmediatePropagation();
      cancel();
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="new-meeting-workspace" className="pl-1 text-sm font-semibold text-dark">
        Espacio de trabajo
      </label>

      {adding ? (
        <div className="flex gap-2">
          <input
            autoFocus
            aria-label="Nombre del nuevo espacio"
            aria-invalid={!!error}
            placeholder="Nombre del nuevo espacio"
            value={name}
            maxLength={60}
            disabled={saving}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            onKeyDown={onKeyDown}
            className={inputClass}
          />
          <button
            type="button"
            onClick={create}
            disabled={saving}
            className="flex h-12 min-w-20 shrink-0 items-center justify-center rounded-[14px] bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60"
          >
            {saving ? <Spinner className="size-4 text-on-primary" /> : 'Crear'}
          </button>
          <button
            type="button"
            onClick={cancel}
            disabled={saving}
            aria-label="Cancelar"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-primary hover:bg-accent/40"
          >
            <CloseIcon size={20} />
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <select
            id="new-meeting-workspace"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            disabled={disabled}
            className={inputClass}
          >
            <option value="">Privada (solo yo)</option>
            {options.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setAdding(true)}
            disabled={disabled}
            className="flex h-12 shrink-0 items-center gap-1 rounded-[14px] border-[1.5px] border-primary bg-background px-3 text-sm font-semibold text-dark transition hover:bg-light disabled:opacity-60"
          >
            <PlusIcon size={18} className="text-primary" />
            Nuevo
          </button>
        </div>
      )}

      {error && (
        <span role="alert" className="pl-1 text-xs text-red-700">
          {error}
        </span>
      )}
    </div>
  );
}
