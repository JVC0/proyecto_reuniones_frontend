import { useState, type SubmitEvent } from 'react';
import Field from '../ui/Field';
import SubmitButton from '../ui/SubmitButton';
import WorkspaceMembers from './WorkspaceMembers';
import { FolderIcon } from '../ui/Icons';
import { createWorkspace, validateWorkspaceName, type Workspace } from '../../lib/workspaces/workspaces';
import { useWorkspaces } from '../../lib/workspaces/workspacesContext';

interface NewWorkspaceFormProps {
  userId: string;
  initialName?: string;
  submitLabel?: string;
  inviteMembers?: boolean;
  notify: (text: string) => void;
  onCreated: (workspace: Workspace) => void | Promise<void>;
}

export default function NewWorkspaceForm({
  userId,
  initialName = '',
  submitLabel = 'Crear espacio',
  inviteMembers = false,
  notify,
  onCreated,
}: NewWorkspaceFormProps) {
  const { add, reload } = useWorkspaces();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [created, setCreated] = useState<Workspace | null>(null);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const problem = validateWorkspaceName(name);
    if (problem) return setError(problem);
    setSubmitting(true);
    try {
      const ws = await createWorkspace(userId, name);
      add(ws);
      reload();
      if (inviteMembers) setCreated(ws);
      else await onCreated(ws);
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  if (created) {
    return (
      <div className="flex flex-col gap-4">
        <div>
          <p className="font-semibold text-dark">“{created.name}” creado</p>
          <p className="mt-0.5 text-sm text-muted">
            Las reuniones y llamadas que guardes aquí se comparten con sus miembros. Invita ahora a
            quien quieras: entrarán cuando acepten. También puedes hacerlo después en “Miembros”.
          </p>
        </div>
        <WorkspaceMembers workspace={created} currentUserId={userId} notify={notify} />
        <button
          type="button"
          onClick={() => void onCreated(created)}
          className="h-12 rounded-lg bg-primary text-base font-semibold text-on-primary transition active:scale-[0.99]"
        >
          Listo
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
      <Field
        label="Nombre del espacio"
        icon={FolderIcon}
        value={name}
        onChange={(v) => {
          setName(v);
          setError(undefined);
        }}
        error={error}
        maxLength={60}
        autoFocus
      />
      <SubmitButton loading={submitting}>{submitLabel}</SubmitButton>
    </form>
  );
}
