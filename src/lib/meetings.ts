import { supabase } from './supabase';

export const MEETINGS_TABLE = 'Docs';
export const AUDIO_BUCKET = 'meeting-audios';
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;

export type MemberRole = 'owner' | 'editor' | 'viewer';

export interface Meeting {
  id: number;
  created_at: string;
  titulo: string | null;
  transcripcion: unknown | null;
  texto_bruto: string | null;
  texto_resumido: string | null;
  owner_id: string;
  audio_path: string | null;
  workspace_id: string | null;
  role: MemberRole;
}

const DOC_COLUMNS =
  'id, created_at, titulo, transcripcion, texto_bruto, texto_resumido, owner_id, audio_path, workspace_id';

type DocRow = Omit<Meeting, 'role'>;

const isMemberRole = (r: unknown): r is MemberRole =>
  r === 'owner' || r === 'editor' || r === 'viewer';

/** Roles of `userId` in the given workspaces. Best effort: unreadable → empty map. */
async function fetchWorkspaceRoles(userId: string, workspaceIds: string[]) {
  const roles = new Map<string, MemberRole>();
  if (workspaceIds.length === 0) return roles;
  const { data, error } = await supabase
    .from('workspace_members')
    .select('workspace_id, role')
    .eq('user_id', userId)
    .in('workspace_id', workspaceIds);
  if (error || !data) return roles;
  for (const row of data as { workspace_id: string; role: unknown }[]) {
    if (isMemberRole(row.role)) roles.set(row.workspace_id, row.role);
  }
  return roles;
}

async function withRoles(rows: DocRow[], userId: string): Promise<Meeting[]> {
  const sharedWorkspaces = [
    ...new Set(
      rows.filter((r) => r.owner_id !== userId && r.workspace_id).map((r) => r.workspace_id!),
    ),
  ];
  const roles = await fetchWorkspaceRoles(userId, sharedWorkspaces);
  return rows.map((row) => ({
    ...row,
    role:
      row.owner_id === userId
        ? 'owner'
        : ((row.workspace_id && roles.get(row.workspace_id)) || 'viewer'),
  }));
}

export const canEdit = (m: Meeting) => m.role === 'owner' || m.role === 'editor';

export const meetingTitle = (m: Meeting) => m.titulo?.trim() || 'Untitled';

// RLS (docs_select_members) already limits rows to docs the user owns or is a member of.
export async function fetchMeetings(userId: string): Promise<Meeting[]> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .select(DOC_COLUMNS)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return withRoles((data ?? []) as unknown as DocRow[], userId);
}

export async function fetchMeeting(id: number, userId: string): Promise<Meeting | null> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .select(DOC_COLUMNS)
    .eq('id', id)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) return null;
  const [meeting] = await withRoles([data as unknown as DocRow], userId);
  return meeting;
}

export type MeetingPatch = Partial<Pick<Meeting, 'titulo' | 'texto_bruto' | 'texto_resumido'>>;

export async function updateMeeting(meeting: Meeting, patch: MeetingPatch): Promise<Meeting> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .update(patch)
    .eq('id', meeting.id)
    .select(DOC_COLUMNS);

  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error('Could not save: you do not have permission to edit this meeting.');
  }
  return { ...(data[0] as unknown as DocRow), role: meeting.role };
}

function audioExtension(file: File): string {
  const fromName = file.name.match(/\.([a-z0-9]{1,5})$/i)?.[1];
  if (fromName) return fromName.toLowerCase();
  const sub = file.type.split('/')[1]?.split(';')[0];
  if (sub === 'mpeg') return 'mp3';
  if (sub === 'mp4' || sub === 'x-m4a') return 'm4a';
  return sub || 'webm';
}

export async function createMeeting(userId: string, titulo: string, audio: File): Promise<number> {
  if (audio.size > MAX_AUDIO_BYTES) {
    throw new Error('The audio is larger than 50 MB.');
  }

  // Upload first so the doc is inserted complete (only needs docs_insert_owner, no UPDATE).
  const path = `${crypto.randomUUID()}.${audioExtension(audio)}`;
  const { error: uploadError } = await supabase.storage
    .from(AUDIO_BUCKET)
    .upload(path, audio, { contentType: audio.type || undefined, upsert: false });
  if (uploadError) throw new Error(`Could not upload the audio: ${uploadError.message}`);

  const { data: doc, error: insertError } = await supabase
    .from(MEETINGS_TABLE)
    .insert({ titulo, owner_id: userId, audio_path: path })
    .select('id')
    .single();
  if (insertError) {
    await supabase.storage.from(AUDIO_BUCKET).remove([path]);
    if (insertError.code === '23503') {
      throw new Error('Your user profile is missing in the database. Contact the administrator.');
    }
    throw new Error(insertError.message);
  }

  return (doc as { id: number }).id;
}

export async function getAudioUrl(audioPath: string): Promise<string> {
  const { data, error } = await supabase.storage.from(AUDIO_BUCKET).createSignedUrl(audioPath, 600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
