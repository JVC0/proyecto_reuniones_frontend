import { useState } from 'react';
import { useInvitations } from '../../lib/workspaces/invitations';
import { acceptInvitation, rejectInvitation, ROLE_LABEL, type WorkspaceInvitation } from '../../lib/workspaces/workspaces';
import { useWorkspaces } from '../../lib/workspaces/workspacesContext';

interface InvitationRowsProps {
  invitations: WorkspaceInvitation[];
  notify: (text: string) => void;
  compact?: boolean;
}

export default function InvitationRows({ invitations, notify, compact = false }: InvitationRowsProps) {
  const { refresh } = useInvitations();
  const { reload } = useWorkspaces();
  const [busy, setBusy] = useState<string | null>(null);

  async function answer(invitation: WorkspaceInvitation, accept: boolean) {
    setBusy(invitation.id);
    try {
      if (accept) {
        await acceptInvitation(invitation.id);
        reload();
        notify(`Te has unido a “${invitation.workspace_name}”.`);
      } else {
        await rejectInvitation(invitation.id);
        notify('Invitación rechazada.');
      }
      refresh();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo responder a la invitación.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <ul className={compact ? '' : 'overflow-hidden rounded-xl border border-accent bg-surface'}>
      {invitations.map((invitation) => (
        <li
          key={invitation.id}
          className={`flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-accent last:border-b-0 ${
            compact ? 'px-4 py-3' : 'px-4 py-4'
          }`}
        >
          <div className="min-w-0 flex-1 basis-48">
            <p className={`${compact ? 'text-sm' : ''} font-semibold text-dark`}>
              {invitation.inviter_name ?? 'Alguien'} te invitó a “{invitation.workspace_name}”
            </p>
            <p className={`${compact ? 'text-xs' : 'text-sm'} text-muted`}>
              Workspace · {ROLE_LABEL[invitation.role]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void answer(invitation, false)}
            disabled={busy === invitation.id}
            className="h-9 rounded-lg border border-accent px-3 text-sm font-semibold text-dark hover:bg-light disabled:opacity-60"
          >
            Rechazar
          </button>
          <button
            type="button"
            onClick={() => void answer(invitation, true)}
            disabled={busy === invitation.id}
            className="h-9 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-60"
          >
            Aceptar
          </button>
        </li>
      ))}
    </ul>
  );
}
