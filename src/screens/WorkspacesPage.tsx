import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { FolderIcon, PlusIcon, UsersIcon } from '../components/ui/Icons';
import Modal from '../components/ui/Modal';
import NewWorkspaceForm from '../components/workspaces/NewWorkspaceForm';
import SearchInput from '../components/ui/SearchInput';
import { normalizeSearch } from '../lib/meetings/meetingFilters';
import { ROLE_LABEL } from '../lib/workspaces/workspaces';
import { useWorkspaces } from '../lib/workspaces/workspacesContext';

export default function WorkspacesPage({
  session,
  notify,
}: {
  session: Session;
  notify: (text: string) => void;
}) {
  const { workspaces } = useWorkspaces();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  const needle = normalizeSearch(query);
  const shown = workspaces.filter((ws) => normalizeSearch(ws.name).includes(needle));

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:px-6 lg:py-8">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-1 basis-52">
          <h1 className="text-[28px] font-bold tracking-tight text-dark sm:text-[34px]">
            Workspaces
          </h1>
          <p className="mt-0.5 text-sm text-muted">
            {workspaces.length} {workspaces.length === 1 ? 'espacio' : 'espacios'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex h-11 items-center gap-1.5 rounded-lg border-[1.5px] border-primary bg-background px-3 text-sm font-semibold text-dark transition active:scale-[0.98]"
        >
          <PlusIcon size={18} />
          Nuevo espacio
        </button>
      </div>

      <div className="mt-5">
        <SearchInput
          label="Buscar workspaces"
          value={query}
          onChange={setQuery}
          placeholder="Buscar workspace…"
          inputClassName="bg-surface"
        />
      </div>

      {shown.length === 0 ? (
        <div className="mt-6 rounded-xl bg-light p-8 text-center">
          <p className="font-semibold text-dark">Ningún workspace coincide</p>
        </div>
      ) : (
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {shown.map((ws) => (
            <li key={ws.id}>
              <Link
                to={`/?ws=${ws.id}`}
                className="flex h-full items-center gap-3 rounded-xl border border-accent bg-surface px-4 py-4 transition hover:border-primary"
              >
                <FolderIcon size={20} className="shrink-0 text-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-dark">{ws.name}</span>
                  <span className="flex items-center gap-1.5 text-sm text-muted">
                    {ws.role !== 'owner' && <UsersIcon size={14} />}
                    {ROLE_LABEL[ws.role]}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {creating && (
        <Modal title="Nuevo espacio de trabajo" onClose={() => setCreating(false)}>
          <NewWorkspaceForm
            userId={session.user.id}
            notify={notify}
            inviteMembers
            onCreated={(ws) => navigate(`/?ws=${ws.id}`)}
          />
        </Modal>
      )}
    </main>
  );
}
