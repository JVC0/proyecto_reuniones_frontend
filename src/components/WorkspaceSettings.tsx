import { useState } from 'react';
import EditableText from './EditableText';
import WorkspaceMembers from './WorkspaceMembers';
import Spinner from './Spinner';
import { LogoutIcon, TrashIcon } from './Icons';
import {
  deleteWorkspace,
  removeMember,
  renameWorkspace,
  validateWorkspaceName,
  type Workspace,
} from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

interface WorkspaceSettingsProps {
  workspace: Workspace;
  currentUserId: string;
  notify: (text: string) => void;
  /** Called after the user deleted or left the workspace. */
  onGone: () => void;
}

export default function WorkspaceSettings({
  workspace,
  currentUserId,
  notify,
  onGone,
}: WorkspaceSettingsProps) {
  const { reload } = useWorkspaces();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const isOwner = workspace.role === 'owner';

  async function leaveOrDelete() {
    setBusy(true);
    try {
      if (isOwner) {
        await deleteWorkspace(workspace.id);
        notify('Espacio eliminado. Sus reuniones vuelven a ser privadas.');
      } else {
        await removeMember(workspace.id, currentUserId);
        notify('Has salido del espacio');
      }
      reload();
      onGone();
    } catch (err) {
      notify((err as Error).message);
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-primary">Nombre</p>
        {isOwner ? (
          <p className="text-lg font-bold text-dark">
            <EditableText
              value={workspace.name}
              label="nombre del espacio"
              maxLength={60}
              validate={validateWorkspaceName}
              onSave={async (name) => {
                await renameWorkspace(workspace.id, name);
                reload();
                notify('Nombre actualizado');
              }}
            />
          </p>
        ) : (
          <p className="truncate text-lg font-bold text-dark">{workspace.name}</p>
        )}
      </div>

      <WorkspaceMembers workspace={workspace} currentUserId={currentUserId} notify={notify} />

      <div className="border-t border-accent pt-4">
        {confirming ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-dark">
              {isOwner
                ? 'Se eliminará el espacio para todos. Las reuniones no se borran: vuelven a ser privadas de su autor.'
                : 'Dejarás de ver las reuniones de este espacio.'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                disabled={busy}
                className="h-10 flex-1 rounded-[10px] border border-accent text-sm font-semibold text-dark"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={leaveOrDelete}
                disabled={busy}
                className="flex h-10 flex-1 items-center justify-center rounded-[10px] bg-red-700 text-sm font-semibold text-white disabled:opacity-60"
              >
                {busy ? <Spinner className="text-white" /> : isOwner ? 'Eliminar' : 'Salir'}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="flex h-10 items-center gap-2 rounded-[10px] px-3 text-sm font-semibold text-red-700 active:bg-red-50"
          >
            {isOwner ? <TrashIcon size={18} /> : <LogoutIcon size={18} />}
            {isOwner ? 'Eliminar espacio' : 'Salir del espacio'}
          </button>
        )}
      </div>
    </div>
  );
}
