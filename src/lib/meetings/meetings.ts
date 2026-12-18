import { fetchCallSummaries, type CallSummary } from '../calls/calls';
import { MEETINGS_TABLE, supabase } from '../shared/supabase';
import { PRIVATE_FILTER } from '../workspaces/workspaces';

export const AUDIO_BUCKET = 'meeting-audios';
export const VIDEO_BUCKET = 'meeting-videos';
export const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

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
  video_path: string | null;
  workspace_id: string | null;
  tags: string[];
  role: MemberRole;
  call?: CallSummary;
}

export const agendaDate = (m: Meeting): string =>
  m.call?.status === 'programada' && m.call.scheduled_at ? m.call.scheduled_at : m.created_at;

const DOC_COLUMNS =
  'id, created_at, titulo, transcripcion, texto_bruto, texto_resumido, owner_id, audio_path, video_path, workspace_id, tags';

type DocRow = Omit<Meeting, 'role' | 'call'>;

const isMemberRole = (r: unknown): r is MemberRole =>
  r === 'owner' || r === 'editor' || r === 'viewer';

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
    tags: row.tags ?? [],
    role:
      row.owner_id === userId
        ? 'owner'
        : (row.workspace_id && roles.get(row.workspace_id)) || 'viewer',
  }));
}

export const canEdit = (m: Meeting) => m.role === 'owner' || m.role === 'editor';

export const meetingTitle = (m: Meeting) => m.titulo?.trim() || 'Sin título';

export const MEETINGS_PAGE_SIZE = 15;

export async function fetchMeetings(
  userId: string,
  limit = MEETINGS_PAGE_SIZE,
  scope: string | null = null,
): Promise<{ meetings: Meeting[]; hasMore: boolean }> {
  let query = supabase.from(MEETINGS_TABLE).select(DOC_COLUMNS);
  if (scope === PRIVATE_FILTER) query = query.is('workspace_id', null);
  else if (scope) query = query.eq('workspace_id', scope);
  const [{ data, error }, calls] = await Promise.all([
    query
      .order('created_at', { ascending: false })
      .limit(limit + 1),
    fetchCallSummaries(),
  ]);

  if (error) throw new Error(error.message);
  const rows = (data ?? []) as unknown as DocRow[];
  const meetings = await withRoles(rows.slice(0, limit), userId);
  return {
    meetings: meetings.map((m) => ({ ...m, call: calls.get(m.id) })),
    hasMore: rows.length > limit,
  };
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

export type MeetingPatch = Partial<
  Pick<Meeting, 'titulo' | 'texto_bruto' | 'texto_resumido' | 'tags'>
>;

export async function updateMeeting(meeting: Meeting, patch: MeetingPatch): Promise<Meeting> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .update(patch)
    .eq('id', meeting.id)
    .select(DOC_COLUMNS);

  if (error) throw new Error(error.message);
  if (!data || data.length === 0) {
    throw new Error('No se pudo guardar: no tienes permiso para editar esta reunión.');
  }
  const row = data[0] as unknown as DocRow;
  return {
    ...row,
    tags: row.tags ?? [],
    role: meeting.role,
    call: meeting.call,
  };
}

function fileExtension(file: File): string {
  const fromName = file.name.match(/\.([a-z0-9]{1,5})$/i)?.[1];
  if (fromName) return fromName.toLowerCase();
  const sub = file.type.split('/')[1]?.split(';')[0];
  if (sub === 'mpeg') return 'mp3';
  if (sub === 'quicktime') return 'mov';
  if (sub === 'mp4' || sub === 'x-m4a') return file.type.startsWith('video/') ? 'mp4' : 'm4a';
  return sub || 'webm';
}

async function uploadFile(bucket: string, file: File, label: string): Promise<string> {
  const path = `${crypto.randomUUID()}.${fileExtension(file)}`;
  const { error } = await supabase.storage
    .from(bucket)
    .upload(path, file, { contentType: file.type || undefined, upsert: false });
  if (error) throw new Error(`No se pudo subir ${label}: ${error.message}`);
  return path;
}

export async function createMeeting(
  userId: string,
  titulo: string,
  audio: File,
  workspaceId: string | null = null,
  video: File | null = null,
): Promise<number> {
  if (audio.size > MAX_AUDIO_BYTES) {
    throw new Error('El audio pesa más de 50 MB.');
  }
  if (video && video.size > MAX_VIDEO_BYTES) {
    throw new Error('El vídeo pesa más de 50 MB.');
  }

  const uploaded: [bucket: string, path: string][] = [];
  const discardUploads = () =>
    Promise.all(uploaded.map(([bucket, path]) => supabase.storage.from(bucket).remove([path])));

  try {
    const audioPath = await uploadFile(AUDIO_BUCKET, audio, 'el audio');
    uploaded.push([AUDIO_BUCKET, audioPath]);
    let videoPath: string | null = null;
    if (video) {
      videoPath = await uploadFile(VIDEO_BUCKET, video, 'el vídeo');
      uploaded.push([VIDEO_BUCKET, videoPath]);
    }

    const { data: doc, error: insertError } = await supabase
      .from(MEETINGS_TABLE)
      .insert({
        titulo,
        owner_id: userId,
        audio_path: audioPath,
        video_path: videoPath,
        workspace_id: workspaceId,
      })
      .select('id')
      .single();
    if (insertError) {
      if (insertError.code === '23503') {
        throw new Error('Falta tu perfil en la base de datos. Contacta con el administrador.');
      }
      throw new Error(insertError.message);
    }
    return (doc as { id: number }).id;
  } catch (err) {
    await discardUploads();
    throw err;
  }
}

const MEDIA_URL_SECONDS = 6 * 60 * 60;

async function signedUrl(bucket: string, path: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from(bucket)
    .createSignedUrl(path, MEDIA_URL_SECONDS);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}

export const getAudioUrl = (path: string) => signedUrl(AUDIO_BUCKET, path);
export const getVideoUrl = (path: string) => signedUrl(VIDEO_BUCKET, path);
