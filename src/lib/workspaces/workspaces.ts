import { MEETINGS_TABLE, supabase } from '../shared/supabase';
import type { MemberRole } from '../meetings/meetings';

export interface Workspace {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
  role: MemberRole;
}

export interface WorkspaceMember {
  user_id: string;
  role: MemberRole;
  username: string;
  email: string | null;
  avatar_url: string | null;
  created_at: string;
}

export const ROLE_LABEL: Record<MemberRole, string> = {
  owner: 'Propietario',
  editor: 'Editor',
  viewer: 'Solo lectura',
};

export const PRIVATE_FILTER = 'private';

export const canWriteTo =(ws: Workspace) => ws.role === 'owner' || ws.role === 'editor';

const NAME_MAX = 60;

export function validateWorkspaceName(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Escribe un nombre.';
  if (v.length > NAME_MAX) return `Máximo ${NAME_MAX} caracteres.`;
  return null;
}

function rpcError(error: { message: string }): Error {
  return new Error(error.message);
}

function invitationError(error: { message: string; code?: string }): Error {
  return error.code === 'PGRST202'
    ? new Error('Falta ejecutar la migración 20261216110000_workspace_invitations.sql en Supabase.')
    : new Error(error.message);
}

export async function fetchWorkspaces(userId: string): Promise<Workspace[]> {
  const { data, error } = await supabase
    .from('workspace_members')
    .select('role, workspaces(id, name, created_by, created_at)')
    .eq('user_id', userId);
  if (error) throw new Error(error.message);

  type Row = {
    role: MemberRole;
    workspaces: Omit<Workspace, 'role'> | Omit<Workspace, 'role'>[] | null;
  };
  return ((data ?? []) as unknown as Row[])
    .flatMap((row) => {
      const ws = Array.isArray(row.workspaces) ? row.workspaces[0] : row.workspaces;
      return ws ? [{ ...ws, role: row.role }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function createWorkspace(userId: string, name: string): Promise<Workspace> {
  const problem = validateWorkspaceName(name);
  if (problem) throw new Error(problem);
  const { data, error } = await supabase
    .from('workspaces')
    .insert({ name: name.trim(), created_by: userId })
    .select('id, name, created_by, created_at')
    .single();
  if (error) throw new Error(error.message);
  return { ...(data as Omit<Workspace, 'role'>), role: 'owner' };
}

export async function renameWorkspace(id: string, name: string): Promise<void> {
  const problem = validateWorkspaceName(name);
  if (problem) throw new Error(problem);
  const { data, error } = await supabase
    .from('workspaces')
    .update({ name: name.trim() })
    .eq('id', id)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('Solo el propietario puede renombrar el espacio.');
}

export async function deleteWorkspace(id: string): Promise<void> {
  const { error } = await supabase.rpc('delete_workspace', { p_workspace: id });
  if (error) throw rpcError(error);
}

export async function fetchMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  const { data, error } = await supabase.rpc('list_workspace_members', {
    p_workspace: workspaceId,
  });
  if (error) throw rpcError(error);
  return (data ?? []) as WorkspaceMember[];
}

export async function inviteMember(
  workspaceId: string,
  emailOrUsername: string,
  role: MemberRole,
): Promise<void> {
  const identifier = emailOrUsername.trim();
  if (!identifier) throw new Error('Escribe un email o nombre de usuario.');
  const { error } = await supabase.rpc('invite_workspace_member', {
    p_workspace: workspaceId,
    p_identifier: identifier,
    p_role: role,
  });
  if (error) throw invitationError(error);
}

export interface PendingInvitation {
  id: string;
  user_id: string;
  username: string;
  email: string | null;
  role: MemberRole;
  created_at: string;
}

export async function fetchPendingInvitations(workspaceId: string): Promise<PendingInvitation[]> {
  const { data, error } = await supabase.rpc('workspace_pending_invitations', {
    p_workspace: workspaceId,
  });
  if (error) throw invitationError(error);
  return (data ?? []) as PendingInvitation[];
}

export async function cancelInvitation(id: string): Promise<void> {
  const { error } = await supabase.rpc('cancel_workspace_invitation', { p_id: id });
  if (error) throw invitationError(error);
}

export interface WorkspaceInvitation {
  id: string;
  workspace_id: string;
  workspace_name: string;
  inviter_name: string | null;
  role: MemberRole;
  created_at: string;
}

export async function fetchMyInvitations(): Promise<WorkspaceInvitation[]> {
  const { data, error } = await supabase.rpc('my_workspace_invitations');
  if (error) throw invitationError(error);
  return (data ?? []) as WorkspaceInvitation[];
}

export async function acceptInvitation(id: string): Promise<void> {
  const { error } = await supabase.rpc('accept_workspace_invitation', { p_id: id });
  if (error) throw invitationError(error);
}

export async function rejectInvitation(id: string): Promise<void> {
  const { error } = await supabase.rpc('reject_workspace_invitation', { p_id: id });
  if (error) throw invitationError(error);
}

export async function setMemberRole(
  workspaceId: string,
  userId: string,
  role: MemberRole,
): Promise<void> {
  const { error } = await supabase.rpc('set_workspace_member_role', {
    p_workspace: workspaceId,
    p_user: userId,
    p_role: role,
  });
  if (error) throw rpcError(error);
}

export async function removeMember(workspaceId: string, userId: string): Promise<void> {
  const { error } = await supabase.rpc('remove_workspace_member', {
    p_workspace: workspaceId,
    p_user: userId,
  });
  if (error) throw rpcError(error);
}

export async function setMeetingWorkspace(
  meetingId: number,
  workspaceId: string | null,
): Promise<void> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .update({ workspace_id: workspaceId })
    .eq('id', meetingId)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('No tienes permiso para compartir esta reunión.');
}

export async function fetchWorkspaceMeetingCounts(
  workspaceIds: string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (workspaceIds.length === 0) return counts;
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .select('workspace_id')
    .in('workspace_id', workspaceIds);
  if (error) throw new Error(error.message);
  for (const row of (data ?? []) as { workspace_id: string | null }[]) {
    if (row.workspace_id) counts.set(row.workspace_id, (counts.get(row.workspace_id) ?? 0) + 1);
  }
  return counts;
}
