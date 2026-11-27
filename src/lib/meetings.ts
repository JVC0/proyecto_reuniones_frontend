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
  role: MemberRole;
}

const DOC_COLUMNS =
  'id, created_at, titulo, transcripcion, texto_bruto, texto_resumido, owner_id, audio_path';

type DocRow = Omit<Meeting, 'role'> & { doc_members?: { role: MemberRole }[] };

function toMeeting(row: DocRow, userId: string): Meeting {
  const { doc_members, ...doc } = row;
  const role: MemberRole = doc.owner_id === userId ? 'owner' : (doc_members?.[0]?.role ?? 'viewer');
  return { ...doc, role };
}

export const canEdit = (m: Meeting) => m.role === 'owner' || m.role === 'editor';

export const meetingTitle = (m: Meeting) => m.titulo?.trim() || 'Untitled';

export async function fetchMeetings(userId: string): Promise<Meeting[]> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .select(`${DOC_COLUMNS}, doc_members(role)`)
    .eq('doc_members.user_id', userId)
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as DocRow[]).map((row) => toMeeting(row, userId));
}

export async function fetchMeeting(id: number, userId: string): Promise<Meeting | null> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .select(`${DOC_COLUMNS}, doc_members(role)`)
    .eq('id', id)
    .eq('doc_members.user_id', userId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  return data ? toMeeting(data as unknown as DocRow, userId) : null;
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
  return { ...(data[0] as unknown as Omit<Meeting, 'role'>), role: meeting.role };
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

  const { data: doc, error: insertError } = await supabase
    .from(MEETINGS_TABLE)
    .insert({ titulo, owner_id: userId })
    .select('id')
    .single();
  if (insertError) {
    if (insertError.code === '23503') {
      throw new Error('Your user profile is missing in the database. Contact the administrator.');
    }
    throw new Error(insertError.message);
  }
  const docId = (doc as { id: number }).id;

  const path = `${crypto.randomUUID()}.${audioExtension(audio)}`;
  try {
    const { error: uploadError } = await supabase.storage
      .from(AUDIO_BUCKET)
      .upload(path, audio, { contentType: audio.type || undefined, upsert: false });
    if (uploadError) throw new Error(`Could not upload the audio: ${uploadError.message}`);

    const { error: updateError } = await supabase
      .from(MEETINGS_TABLE)
      .update({ audio_path: path })
      .eq('id', docId);
    if (updateError) throw new Error(updateError.message);
  } catch (err) {
    await supabase.storage.from(AUDIO_BUCKET).remove([path]);
    await supabase.from(MEETINGS_TABLE).delete().eq('id', docId);
    throw err;
  }

  return docId;
}

export async function getAudioUrl(audioPath: string): Promise<string> {
  const { data, error } = await supabase.storage.from(AUDIO_BUCKET).createSignedUrl(audioPath, 600);
  if (error) throw new Error(error.message);
  return data.signedUrl;
}
