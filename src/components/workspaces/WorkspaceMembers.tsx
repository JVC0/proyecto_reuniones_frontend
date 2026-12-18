import { useEffect, useState, type SubmitEvent } from 'react';
import Avatar from '../profile/Avatar';
import Spinner from '../ui/Spinner';
import { CloseIcon, UserPlusIcon } from '../ui/Icons';
import type { MemberRole } from '../../lib/meetings/meetings';
import {
  cancelInvitation,
  fetchMembers,
  fetchPendingInvitations,
  inviteMember,
  removeMember,
  ROLE_LABEL,
  setMemberRole,
  type PendingInvitation,
  type Workspace,
  type WorkspaceMember,
} from '../../lib/workspaces/workspaces';
import Select from '../ui/Select';

interface WorkspaceMembersProps {
  workspace: Workspace;
  currentUserId: string;
  notify: (text: string) => void;
}

const ROLES: MemberRole[] = ['viewer', 'editor'];

const selectClass =
  'h-10 shrink-0 rounded-md border border-accent bg-background px-2 text-sm font-semibold text-dark outline-hidden focus:border-primary disabled:opacity-60';

export function RoleSelect({
  value,
  onChange,
  disabled,
  label,
}: {
  value: MemberRole;
  onChange: (role: MemberRole) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <Select
      aria-label={label}
      value={value}
      disabled={disabled}
      onChange={onChange}
      options={ROLES.map((r) => ({ value: r, label: ROLE_LABEL[r] }))}
      wrapperClass="shrink-0"
      className={selectClass}
    />
  );
}

type LoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; members: WorkspaceMember[] };

export default function WorkspaceMembers({
  workspace,
  currentUserId,
  notify,
}: WorkspaceMembersProps) {
  const [state, setState] = useState<LoadState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [pending, setPending] = useState<PendingInvitation[]>([]);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [identifier, setIdentifier] = useState('');
  const [role, setRole] = useState<MemberRole>('viewer');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const isOwner = workspace.role === 'owner';
  const workspaceId = workspace.id;

  useEffect(() => {
    let active = true;
    fetchMembers(workspaceId).then(
      (members) => active && setState({ status: 'ready', members }),
      (err: Error) => active && setState({ status: 'error', message: err.message }),
    );
    return () => {
      active = false;
    };
  }, [workspaceId, reloadKey]);

  useEffect(() => {
    if (!isOwner) return;
    let active = true;
    fetchPendingInvitations(workspaceId).then(
      (list) => active && setPending(list),
      () => {},
    );
    return () => {
      active = false;
    };
  }, [workspaceId, reloadKey, isOwner]);

  const reload = () => setReloadKey((k) => k + 1);

  async function handleAdd(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    setAddError(null);
    setAdding(true);
    try {
      await inviteMember(workspaceId, identifier, role);
      notify('Invitación enviada. Entrará cuando la acepte.');
      setIdentifier('');
      reload();
    } catch (err) {
      setAddError((err as Error).message);
    } finally {
      setAdding(false);
    }
  }

  async function run(userId: string, action: () => Promise<void>, done: string) {
    setBusyUser(userId);
    try {
      await action();
      notify(done);
      reload();
    } catch (err) {
      notify((err as Error).message);
    } finally {
      setBusyUser(null);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {isOwner && (
        <form onSubmit={handleAdd} noValidate className="flex flex-col gap-2">
          <label htmlFor="member-identifier" className="text-sm font-semibold text-dark">
            Invitar personas
          </label>
          <div className="flex gap-2">
            <input
              id="member-identifier"
              type="text"
              inputMode="email"
              autoComplete="off"
              placeholder="Email o nombre de usuario"
              value={identifier}
              onChange={(e) => {
                setIdentifier(e.target.value);
                setAddError(null);
              }}
              aria-invalid={!!addError}
              className="h-10 min-w-0 flex-1 rounded-md border border-accent bg-background px-3 text-sm text-dark outline-hidden focus:border-primary"
            />
            <RoleSelect value={role} onChange={setRole} label="Rol" disabled={adding} />
          </div>
          {addError && <p className="text-xs text-red-700">{addError}</p>}
          <button
            type="submit"
            disabled={adding || !identifier.trim()}
            className="flex h-10 items-center justify-center gap-2 rounded-md bg-primary text-sm font-semibold text-on-primary transition active:scale-[0.99] disabled:bg-primary/60"
          >
            {adding ? (
              <Spinner />
            ) : (
              <>
                <UserPlusIcon size={18} /> Invitar
              </>
            )}
          </button>
          <p className="text-xs text-muted">
            La persona tiene que estar registrada en la app y aceptar la invitación para entrar.
          </p>
        </form>
      )}

      <section aria-label="Personas con acceso">
        <h3 className="mb-2 text-xs font-semibold text-primary">
          Personas con acceso
        </h3>

        {state.status === 'loading' && (
          <div className="flex justify-center py-6">
            <Spinner className="text-primary" />
          </div>
        )}
        {state.status === 'error' && <p className="text-sm text-red-700">{state.message}</p>}

        {state.status === 'ready' && (
          <ul className="flex flex-col gap-1">
            {state.members.map((m) => {
              const isMe = m.user_id === currentUserId;
              const busy = busyUser === m.user_id;
              return (
                <li key={m.user_id} className="flex items-center gap-3 rounded-xl py-1.5">
                  <Avatar url={m.avatar_url} name={m.username} size={36} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-dark">
                      {m.username}
                      {isMe && <span className="font-normal text-primary"> (tú)</span>}
                    </span>
                    {m.email && (
                      <span className="block truncate text-xs text-muted">{m.email}</span>
                    )}
                  </span>
                  {busy ? (
                    <Spinner className="text-primary" />
                  ) : isOwner && !isMe && m.role !== 'owner' ? (
                    <>
                      <RoleSelect
                        value={m.role}
                        label={`Rol de ${m.username}`}
                        onChange={(r) =>
                          run(
                            m.user_id,
                            () => setMemberRole(workspaceId, m.user_id, r),
                            'Rol actualizado',
                          )
                        }
                      />
                      <button
                        type="button"
                        aria-label={`Quitar a ${m.username}`}
                        onClick={() =>
                          run(
                            m.user_id,
                            () => removeMember(workspaceId, m.user_id),
                            'Persona quitada',
                          )
                        }
                        className="flex size-9 shrink-0 items-center justify-center rounded-full text-primary active:bg-accent/40"
                      >
                        <CloseIcon size={18} />
                      </button>
                    </>
                  ) : (
                    <span className="shrink-0 text-xs font-semibold text-primary">
                      {ROLE_LABEL[m.role]}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {isOwner && pending.length > 0 && (
        <section aria-label="Invitaciones pendientes">
          <h3 className="mb-2 text-xs font-semibold text-primary">Invitaciones pendientes</h3>
          <ul className="flex flex-col gap-1">
            {pending.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-xl py-1.5">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-dark">{p.username}</span>
                  <span className="block truncate text-xs text-muted">
                    {p.email ?? 'Esperando respuesta'} · {ROLE_LABEL[p.role]}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    run(p.id, () => cancelInvitation(p.id), 'Invitación cancelada')
                  }
                  disabled={busyUser === p.id}
                  className="h-9 shrink-0 rounded-lg px-3 text-sm font-semibold text-primary hover:bg-light disabled:opacity-60"
                >
                  Cancelar
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
