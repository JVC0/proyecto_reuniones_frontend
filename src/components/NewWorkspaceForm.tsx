import { useState, type SubmitEvent } from 'react';
import Field from './Field';
import SubmitButton from './SubmitButton';
import { FolderIcon } from './Icons';
import { createWorkspace, validateWorkspaceName, type Workspace } from '../lib/workspaces';
import { useWorkspaces } from '../lib/workspacesContext';

interface NewWorkspaceFormProps {
  userId: string;
  initialName?: string;
  submitLabel?: string;
  notify: (text: string) => void;
  onCreated: (workspace: Workspace) => void | Promise<void>;
}

export default function NewWorkspaceForm({
  userId,
  initialName = '',
  submitLabel = 'Crear espacio',
  notify,
  onCreated,
}: NewWorkspaceFormProps) {
  const { add, reload } = useWorkspaces();
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const problem = validateWorkspaceName(name);
    if (problem) return setError(problem);
    setSubmitting(true);
    try {
      const ws = await createWorkspace(userId, name);
      // Added first: the page for the new workspace redirects away if it can't find it.
      add(ws);
      reload();
      await onCreated(ws);
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setSubmitting(false);
    }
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
