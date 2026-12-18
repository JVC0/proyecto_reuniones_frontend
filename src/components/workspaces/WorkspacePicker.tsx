import { useId, useState, type KeyboardEvent } from 'react';
import { CloseIcon, PlusIcon } from '../ui/Icons';
import Spinner from '../ui/Spinner';
import {
  canWriteTo,
  createWorkspace,
  validateWorkspaceName,
  type Workspace,
} from '../../lib/workspaces/workspaces';
import { useWorkspaces } from '../../lib/workspaces/workspacesContext';
import Select from '../ui/Select';

interface WorkspacePickerProps {
  userId: string;
  value: string;
  onChange: (workspaceId: string) => void;
  disabled?: boolean;
  compact?: boolean;
  error?: string;
}

const inputClass =
  'h-12 min-w-0 flex-1 rounded-lg border border-accent bg-background px-3 text-base text-dark outline-hidden placeholder:text-muted focus:border-2 focus:border-primary disabled:opacity-60';

const compactClass =
  'h-11 min-w-0 flex-1 rounded-lg border border-accent bg-surface px-3 text-[15px] text-dark outline-hidden focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60';

export default function WorkspacePicker({
  userId,
  value,
  onChange,
  disabled = false,
  compact = false,
  error: missing,
}: WorkspacePickerProps) {
  const { workspaces, reload } = useWorkspaces();
  const selectId = useId();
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
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={selectId} className={`${compact ? '' : 'pl-1'} text-sm font-semibold text-dark`}>
        Workspace
      </label>

      {adding ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            autoFocus
            aria-label="Nombre del nuevo workspace"
            aria-invalid={!!error}
            placeholder="Nombre del workspace"
            value={name}
            maxLength={60}
            disabled={saving}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            onKeyDown={onKeyDown}
            className={`${compact ? compactClass : inputClass} ${compact ? 'basis-full' : 'basis-40'}`}
          />
          <button
            type="button"
            onClick={create}
            disabled={saving}
            className={`flex min-w-24 flex-1 items-center justify-center rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60 ${compact ? 'h-11' : 'h-12 flex-none'}`}
          >
            {saving ? <Spinner className="size-4 text-on-primary" /> : 'Crear'}
          </button>
          <button
            type="button"
            onClick={cancel}
            disabled={saving}
            aria-label="Cancelar"
            className={`flex shrink-0 items-center justify-center rounded-lg border border-accent bg-surface text-primary hover:bg-light ${compact ? 'h-11 w-11' : 'h-12 w-12'}`}
          >
            <CloseIcon size={20} />
          </button>
        </div>
      ) : options.length === 0 ? (
        <button
          type="button"
          onClick={() => setAdding(true)}
          disabled={disabled}
          className={`flex w-full items-center justify-center gap-2 rounded-lg border-[1.5px] border-dashed bg-surface text-sm font-semibold text-primary transition hover:bg-light disabled:opacity-60 ${
            missing ? 'border-red-700' : 'border-primary'
          } ${compact ? 'h-11' : 'h-12'}`}
        >
          <PlusIcon size={18} />
          Crear mi primer workspace
        </button>
      ) : (
        <div className="flex gap-2">
          <Select
            id={selectId}
            value={value}
            onChange={onChange}
            disabled={disabled}
            aria-invalid={!!missing}
            placeholder="Elegir workspace"
            options={options.map((w) => ({ value: w.id, label: w.name }))}
            wrapperClass="min-w-0 flex-1"
            className={`${compact ? compactClass : inputClass} aria-invalid:border-red-700`}
          />
          <button
            type="button"
            onClick={() => setAdding(true)}
            disabled={disabled}
            aria-label={compact ? 'Nuevo workspace' : undefined}
            title={compact ? 'Nuevo workspace' : undefined}
            className={`flex shrink-0 items-center justify-center gap-1 rounded-lg text-sm font-semibold text-dark transition hover:bg-light disabled:opacity-60 ${
              compact
                ? 'size-11 border border-accent bg-surface'
                : 'h-12 border-[1.5px] border-primary bg-background px-3'
            }`}
          >
            <PlusIcon size={18} className="text-primary" />
            {!compact && 'Nuevo'}
          </button>
        </div>
      )}

      {(error || missing) && (
        <span role="alert" className="pl-1 text-xs text-red-700">
          {error ?? missing}
        </span>
      )}
    </div>
  );
}
