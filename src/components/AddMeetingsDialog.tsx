import { useState } from 'react';
import { CheckIcon, FolderIcon, LockIcon, SearchIcon } from './Icons';
import Spinner from './Spinner';
import { formatDate } from '../lib/format';
import { normalizeSearch } from '../lib/meetingFilters';
import { meetingTitle, type Meeting } from '../lib/meetings';
import { setMeetingWorkspace, type Workspace } from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

interface AddMeetingsDialogProps {
  workspace: Workspace;
  userId: string;
  meetings: Meeting[];
  notify: (text: string) => void;
  onDone: (addedCount: number) => void;
}

export default function AddMeetingsDialog({
  workspace,
  userId,
  meetings,
  notify,
  onDone,
}: AddMeetingsDialogProps) {
  const { byId } = useWorkspaces();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [saving, setSaving] = useState(false);

  const candidates = meetings.filter(
    (m) => m.owner_id === userId && m.workspace_id !== workspace.id,
  );
  const terms = normalizeSearch(query).split(/\s+/).filter(Boolean);
  const visible = candidates.filter((m) => {
    const name = normalizeSearch(meetingTitle(m));
    return terms.every((t) => name.includes(t));
  });

  const toggle = (id: number) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const add = async () => {
    setSaving(true);
    const ids = [...selected];
    const results = await Promise.allSettled(ids.map((id) => setMeetingWorkspace(id, workspace.id)));
    const added = results.filter((r) => r.status === 'fulfilled').length;
    setSaving(false);
    if (added === 0) {
      notify('No se pudieron añadir las reuniones. Inténtalo de nuevo.');
      return;
    }
    if (added < ids.length) {
      notify(`Se añadieron ${added} de ${ids.length} reuniones. Inténtalo de nuevo con el resto.`);
      onDone(added);
      return;
    }
    notify(
      added === 1
        ? `Reunión añadida a ${workspace.name}`
        : `${added} reuniones añadidas a ${workspace.name}`,
    );
    onDone(added);
  };

  if (candidates.length === 0) {
    return (
      <p className="rounded-[14px] bg-background p-4 text-sm text-primary">
        No tienes otras reuniones para añadir. Solo puedes añadir reuniones que hayas creado tú.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-primary">
        Elige reuniones tuyas para compartirlas en <strong className="text-dark">{workspace.name}</strong>.
        Si están en otro espacio, se moverán aquí.
      </p>

      <label className="relative">
        <span className="sr-only">Buscar reuniones</span>
        <SearchIcon
          size={18}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-primary"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar por título…"
          className="h-11 w-full rounded-[14px] border border-accent bg-background pl-10 pr-3 text-base text-dark outline-hidden placeholder:text-primary/70 focus:border-2 focus:border-primary"
        />
      </label>

      <ul className="flex flex-col gap-1.5" aria-label="Reuniones disponibles">
        {visible.length === 0 && (
          <li className="px-2 py-3 text-sm italic text-primary">Ninguna reunión coincide.</li>
        )}
        {visible.map((m) => {
          const checked = selected.has(m.id);
          const from = m.workspace_id ? byId(m.workspace_id) : undefined;
          return (
            <li key={m.id}>
              <label
                className={`flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2.5 transition ${
                  checked
                    ? 'border-primary bg-light'
                    : 'border-accent/70 bg-background hover:bg-light/60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={saving}
                  onChange={() => toggle(m.id)}
                  className="peer sr-only"
                />
                <span
                  aria-hidden
                  className={`flex size-5 shrink-0 items-center justify-center rounded-md border-[1.5px] peer-focus-visible:ring-2 peer-focus-visible:ring-primary ${
                    checked ? 'border-primary bg-primary text-on-primary' : 'border-primary bg-surface'
                  }`}
                >
                  {checked && <CheckIcon size={14} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-dark">
                    {meetingTitle(m)}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-primary">
                    {from ? <FolderIcon size={12} /> : <LockIcon size={12} />}
                    <span className="truncate">{from ? from.name : 'Privada'}</span>
                    <span aria-hidden>·</span>
                    <time dateTime={m.created_at} className="shrink-0">
                      {formatDate(m.created_at)}
                    </time>
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>

      <button
        type="button"
        onClick={add}
        disabled={selected.size === 0 || saving}
        className="flex h-12 items-center justify-center rounded-[14px] bg-primary px-5 text-base font-semibold text-on-primary shadow-sm transition active:scale-[0.98] disabled:opacity-50"
      >
        {saving ? (
          <Spinner className="size-5 text-on-primary" />
        ) : selected.size === 0 ? (
          'Selecciona reuniones'
        ) : (
          `Añadir ${selected.size} ${selected.size === 1 ? 'reunión' : 'reuniones'}`
        )}
      </button>
    </div>
  );
}
