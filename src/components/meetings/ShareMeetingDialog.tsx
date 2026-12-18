import { useState } from 'react';
import Spinner from '../ui/Spinner';
import NewWorkspaceForm from '../workspaces/NewWorkspaceForm';
import WorkspaceMembers from '../workspaces/WorkspaceMembers';
import { CheckIcon, LinkIcon, LockIcon } from '../ui/Icons';
import { meetingTitle, type Meeting } from '../../lib/meetings/meetings';
import { canWriteTo, setMeetingWorkspace, type Workspace } from '../../lib/workspaces/workspaces';
import { useWorkspaces } from '../../lib/workspaces/workspacesContext';
import { redirectUrl } from '../../lib/shared/supabase';
import Select from '../ui/Select';

interface ShareMeetingDialogProps {
  meeting: Meeting;
  userId: string;
  notify: (text: string) => void;
  onWorkspaceChange: (workspaceId: string | null) => void;
}

const PRIVATE = '';
const NEW = '__new__';

const meetingLink =(id: number) => `${redirectUrl}reuniones/${id}`;

export default function ShareMeetingDialog({
  meeting,
  userId,
  notify,
  onWorkspaceChange,
}: ShareMeetingDialogProps) {
  const { workspaces, byId } = useWorkspaces();
  const [created, setCreated] = useState<Workspace | null>(null);
  const [creating, setCreating] = useState(false);
  const [moving, setMoving] = useState(false);
  const [copied, setCopied] = useState(false);

  const isDocOwner = meeting.owner_id === userId;
  const workspaceId = meeting.workspace_id;
  const workspace =
    byId(workspaceId) ?? (created && created.id === workspaceId ? created : undefined);

  const targets = workspaces.filter((w) => canWriteTo(w) || w.id === workspaceId);
  if (workspace && !targets.some((w) => w.id === workspace.id)) targets.push(workspace);

  async function move(next: string | null) {
    setMoving(true);
    try {
      await setMeetingWorkspace(meeting.id, next);
      onWorkspaceChange(next);
      notify(next ? 'Reunión compartida' : 'La reunión ahora es privada');
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setMoving(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(meetingLink(meeting.id));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      notify('No se pudo copiar el enlace');
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <section aria-label="Espacio de trabajo" className="flex flex-col gap-2">
        <label htmlFor="share-workspace" className="text-sm font-semibold text-dark">
          Compartir en
        </label>

        {isDocOwner ? (
          <div className="flex items-center gap-2">
            <Select
              id="share-workspace"
              value={creating ? NEW : (workspaceId ?? PRIVATE)}
              disabled={moving}
              onChange={(value) => {
                if (value === NEW) return setCreating(true);
                setCreating(false);
                move(value || null);
              }}
              options={[
                { value: PRIVATE, label: 'Privada (solo tú)' },
                ...targets.map((w) => ({ value: w.id, label: w.name })),
                { value: NEW, label: '+ Nuevo espacio…' },
              ]}
              wrapperClass="min-w-0 flex-1"
              className="h-11 rounded-md border border-accent bg-background px-3 text-base font-semibold text-dark outline-hidden focus:border-primary disabled:opacity-60 sm:text-sm"
            />
            {moving && <Spinner className="text-primary" />}
          </div>
        ) : (
          <p className="rounded-md bg-background px-3 py-2.5 text-sm text-dark">
            {workspace ? (
              <>
                Compartida en <strong>{workspace.name}</strong>
              </>
            ) : (
              'Compartida contigo'
            )}
            <span className="block text-xs text-muted">
              Solo el autor de la reunión puede cambiar dónde se comparte.
            </span>
          </p>
        )}

        {creating && (
          <div className="rounded-lg border border-accent p-4">
            <NewWorkspaceForm
              userId={userId}
              initialName={meetingTitle(meeting)}
              submitLabel="Crear y compartir"
              notify={notify}
              onCreated={async (ws) => {
                setCreated(ws);
                setCreating(false);
                await move(ws.id);
              }}
            />
          </div>
        )}
      </section>

      {!workspaceId && !creating && (
        <p className="flex items-start gap-2 rounded-md bg-background p-3 text-sm text-muted">
          <LockIcon size={18} className="mt-0.5 shrink-0" />
          Esta reunión es privada. Elige un espacio de trabajo para compartirla con sus miembros.
        </p>
      )}

      {workspaceId && workspace && (
        <>
          <p className="text-xs text-muted">
            Todos los miembros de <strong>{workspace.name}</strong> ven sus reuniones. Los editores
            pueden modificarlas y añadir nuevas; los de solo lectura solo pueden verlas.
          </p>
          <WorkspaceMembers
            key={workspace.id}
            workspace={workspace}
            currentUserId={userId}
            notify={notify}
          />
        </>
      )}

      {workspaceId && !workspace && (
        <p className="text-sm text-muted">
          Ya no eres miembro del espacio donde está compartida esta reunión.
        </p>
      )}

      <button
        type="button"
        onClick={copyLink}
        className="flex h-11 items-center justify-center gap-2 rounded-lg border-[1.5px] border-primary bg-background text-sm font-semibold text-dark transition active:scale-[0.99]"
      >
        {copied ? <CheckIcon size={18} /> : <LinkIcon size={18} />}
        {copied ? 'Enlace copiado' : 'Copiar enlace'}
      </button>
    </div>
  );
}
