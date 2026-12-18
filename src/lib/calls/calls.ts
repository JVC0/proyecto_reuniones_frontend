import { apiRequest, errorDetail } from '../shared/backend';
import { MEETINGS_TABLE, supabase } from '../shared/supabase';

export type CallStatus = 'programada' | 'en_vivo' | 'procesando' | 'terminada' | 'error';

export interface CallSummary {
  doc_id: number;
  status: CallStatus;
  recording: boolean;
  participants: number;
  externals: number;
  duration_seconds: number | null;
  scheduled_at: string | null;
}

export const isCallActive = (call: CallSummary | undefined) =>
  call?.status === 'en_vivo' || call?.status === 'procesando';

export async function fetchCallSummaries(): Promise<Map<number, CallSummary>> {
  const { data, error } = await supabase
    .from('calls')
    .select('doc_id, status, recording, participants, externals, duration_seconds, scheduled_at');
  if (error) return new Map();
  return new Map(((data ?? []) as CallSummary[]).map((call) => [call.doc_id, call]));
}

export const inviteLink = (code: string) =>
  `${window.location.origin}${import.meta.env.BASE_URL}l/${code}`;

const CODE_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';

export function newCallCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return [0, 4, 8].map((i) => chars.slice(i, i + 4).join('')).join('-');
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await apiRequest<T>(
    path,
    body === undefined ? {} : { method: 'POST', data: body },
  );
  if (!response.ok) {
    throw new Error(
      errorDetail(response.data, `El servidor respondió con el código ${response.status}.`),
    );
  }
  return response.data as T;
}

export interface NewCall {
  codigo: string;
  titulo: string;
  workspace_id: string | null;
  programada_para: string | null;
  invitados: string[];
  grabar: boolean;
  grabar_video: boolean;
  transcribir: boolean;
  sala_espera: boolean;
}

export const TEST_SERVER: string | undefined = import.meta.env.DEV
  ? import.meta.env.VITE_LIVEKIT_URL
  : undefined;

async function testAccess(room: string, identity: string): Promise<EntryStatus> {
  const response = await fetch(`/api/token?${new URLSearchParams({ room, identity })}`);
  if (!response.ok) throw new Error(`Error ${response.status} al pedir el token de prueba.`);
  const { token } = (await response.json()) as { token: string };
  return { estado: 'admitido', url: TEST_SERVER, token };
}

export interface TestCall {
  code: string;
  title: string;
  host_name: string;
  host_email: string;
  workspace_id: string | null;
  invitees: string[];
  status: 'en_vivo' | 'programada' | 'terminada';
  scheduled_at: string | null;
  expires_at: number;
  started_at: number | null;
}

const TEST_CALLS = '/__calls';

export const fetchTestCalls = (): Promise<TestCall[]> =>
  fetch(TEST_CALLS).then((r) => r.json() as Promise<TestCall[]>);

async function sendTestCall(change: Partial<TestCall> & { code: string }) {
  const response = await fetch(TEST_CALLS, {
    method: 'POST',
    body: JSON.stringify(change),
  });
  if (!response.ok) throw new Error('El servidor de desarrollo no guardó la llamada.');
}

export const endTestCall = (code: string) => sendTestCall({ code, status: 'terminada' });

async function createTestCall(call: NewCall) {
  const { data } = await supabase.auth.getSession();
  const user = data.session?.user;
  const { data: profile } = await supabase
    .from('profiles')
    .select('username')
    .eq('id', user?.id ?? '')
    .maybeSingle();
  await sendTestCall({
    code: call.codigo,
    title: call.titulo,
    host_name: (profile?.username as string | undefined) ?? 'Anfitrión',
    host_email: user?.email?.toLowerCase() ?? '',
    workspace_id: call.workspace_id,
    invitees: call.invitados,
    status: call.programada_para ? 'programada' : 'en_vivo',
    scheduled_at: call.programada_para,
    expires_at:
      (call.programada_para ? Date.parse(call.programada_para) : Date.now()) + 12 * 3600_000,
    started_at: call.programada_para ? null : Date.now(),
  });
  return { meeting_id: 0, codigo: call.codigo };
}

async function createSupabaseCall(call: NewCall) {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error('Debes iniciar sesión.');

  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .insert({
      titulo: call.titulo,
      owner_id: userId,
      workspace_id: call.workspace_id,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  const meetingId = (data as { id: number }).id;

  const { error: callError } = await supabase.from('calls').insert({
    doc_id: meetingId,
    code: call.codigo,
    room_name: call.codigo,
    status: call.programada_para ? 'programada' : 'en_vivo',
    scheduled_at: call.programada_para,
    invitees: call.invitados,
    auto_record: call.grabar,
    record_video: false,
    transcribe: call.transcribir,
    waiting_room: call.sala_espera,
  });
  if (callError) {
    await supabase.from(MEETINGS_TABLE).delete().eq('id', meetingId);
    throw new Error(
      callError.code === '42501'
        ? 'Falta ejecutar la migración que permite crear llamadas en Supabase.'
        : callError.code === '23505'
          ? 'Ese código de llamada ya existe. Cierra el diálogo y vuelve a abrirlo.'
          : callError.message,
    );
  }
  return { meeting_id: meetingId, codigo: call.codigo };
}

export const createCall = (call: NewCall) =>
  TEST_SERVER ? createTestCall(call) : createSupabaseCall(call);

export interface CallAccess {
  url: string;
  token: string;
  titulo: string;
  codigo: string;
  anfitrion: boolean;
}

export async function fetchCallAccess(meetingId: number): Promise<CallAccess> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error('Debes iniciar sesión.');

  const { serverUrl, token } = await api<{ serverUrl: string; token: string }>(
    `/reuniones/${meetingId}/livekit-token`,
    {},
  );

  const { data: doc } = await supabase
    .from(MEETINGS_TABLE)
    .select('titulo, owner_id')
    .eq('id', meetingId)
    .maybeSingle();
  const row = doc as { titulo: string | null; owner_id: string } | null;
  return {
    url: serverUrl,
    token,
    titulo: row?.titulo?.trim() || 'Llamada',
    codigo: '',
    anfitrion: row?.owner_id === userId,
  };
}

export async function deleteScheduledCall(meetingId: number): Promise<void> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .delete()
    .eq('id', meetingId)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('No se pudo eliminar: solo quien organiza puede hacerlo.');
}

export async function rescheduleCall(
  call: { meetingId: number; code: string },
  change: { title: string; scheduledAt: string },
): Promise<void> {
  if (TEST_SERVER) {
    await sendTestCall({
      code: call.code,
      title: change.title,
      scheduled_at: change.scheduledAt,
      expires_at: Date.parse(change.scheduledAt) + 12 * 3600_000,
    });
    return;
  }
  const { data, error } = await supabase
    .from('calls')
    .update({ scheduled_at: change.scheduledAt })
    .eq('doc_id', call.meetingId)
    .eq('status', 'programada')
    .select('doc_id');
  if (error) {
    throw new Error(
      error.code === '42501'
        ? 'Falta ejecutar la migración 20261217100000_calls_reschedule_owner.sql en Supabase.'
        : error.message,
    );
  }
  if (!data?.length) throw new Error('No se pudo cambiar: solo quien organiza puede hacerlo.');

  const { error: titleError } = await supabase
    .from(MEETINGS_TABLE)
    .update({ titulo: change.title })
    .eq('id', call.meetingId);
  if (titleError) throw new Error(titleError.message);
}

export interface CallLobbyInfo {
  titulo: string;
  anfitrion: boolean;
  status: CallStatus;
  scheduled_at: string | null;
  grabar: boolean;
}

export async function fetchCallLobby(meetingId: number): Promise<CallLobbyInfo> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error('Debes iniciar sesión.');

  const [{ data: doc }, { data: call }] = await Promise.all([
    supabase.from(MEETINGS_TABLE).select('titulo, owner_id').eq('id', meetingId).maybeSingle(),
    supabase.from('calls').select('status, scheduled_at, auto_record').eq('doc_id', meetingId).maybeSingle(),
  ]);
  const row = doc as { titulo: string | null; owner_id: string } | null;
  const callRow = call as {
    status: CallStatus;
    scheduled_at: string | null;
    auto_record: boolean;
  } | null;
  if (!row || !callRow) throw new Error('No se encontró la llamada, o no tienes acceso a ella.');
  return {
    titulo: row.titulo?.trim() || 'Llamada',
    anfitrion: row.owner_id === userId,
    status: callRow.status,
    grabar: callRow.auto_record,
    scheduled_at: callRow.status === 'programada' ? callRow.scheduled_at : null,
  };
}

export async function openCallNow(meetingId: number): Promise<void> {
  const { data, error } = await supabase
    .from('calls')
    .update({ status: 'en_vivo' })
    .eq('doc_id', meetingId)
    .eq('status', 'programada')
    .select('doc_id');
  if (error) {
    throw new Error(
      error.code === '42501'
        ? 'Falta ejecutar la migración 20261216100000_calls_owner_start.sql en Supabase.'
        : error.message,
    );
  }
  if (!data?.length) throw new Error('No se pudo abrir: solo quien organiza puede hacerlo.');
}

export interface HostState {
  en_espera: { id: string; nombre: string; externo?: boolean }[];
}

export async function endCall(meetingId: number): Promise<void> {
  const { data, error } = await supabase
    .from('calls')
    .update({ status: 'terminada' })
    .eq('doc_id', meetingId)
    .select('doc_id');
  if (error) {
    throw new Error(
      error.code === '42501'
        ? 'Falta ejecutar la migración que permite terminar llamadas en Supabase.'
        : error.message,
    );
  }
  if (!data?.length) throw new Error('No se pudo terminar: solo quien organiza puede hacerlo.');
}

export interface GuestCallInfo {
  titulo: string;
  anfitrion: string;
  dentro: string[];
  grabar: boolean;
  grabar_video: boolean;
  transcribir: boolean;
  sala_espera: boolean;
  estado: CallStatus;
  iniciada_ms?: number;
}

export interface EntryStatus {
  estado: 'esperando' | 'admitido' | 'rechazado' | 'terminada';
  url?: string;
  token?: string;
}

export interface EntryRequest extends EntryStatus {
  solicitud_id: string;
  secreto: string;
}

const guestPath = (code: string) => `/invitados/${encodeURIComponent(code)}`;

async function testGuestCall(code: string): Promise<GuestCallInfo> {
  const call = (await fetchTestCalls()).find((c) => c.code === code);
  return {
    titulo: call?.title ?? 'Sala de prueba',
    anfitrion: call?.host_name ?? '',
    dentro: [],
    grabar: false,
    grabar_video: false,
    transcribir: false,
    sala_espera: false,
    estado: call?.status === 'terminada' ? 'terminada' : 'en_vivo',
    iniciada_ms: call?.started_at ?? undefined,
  };
}

export const fetchGuestCall = (code: string): Promise<GuestCallInfo> =>
  TEST_SERVER ? testGuestCall(code) : api<GuestCallInfo>(guestPath(code));

async function startTestCall(code: string) {
  const [calls, { data }] = await Promise.all([fetchTestCalls(), supabase.auth.getSession()]);
  const call = calls.find((c) => c.code === code);
  const email = data.session?.user.email?.toLowerCase();
  if (call?.status === 'programada' && call.host_email === email) {
    await sendTestCall({ code, status: 'en_vivo', started_at: Date.now() });
  }
}

export const requestEntry = (code: string, nombre: string): Promise<EntryRequest> =>
  TEST_SERVER
    ?
      startTestCall(code)
        .then(() => testAccess(code, nombre))
        .then((access) => ({
          ...access,
          solicitud_id: nombre,
          secreto: nombre,
        }))
    : api<EntryRequest>(`${guestPath(code)}/solicitudes`, {
        nombre,
        acepta_grabacion: true,
      });

export const fetchEntryStatus = (code: string, requestId: string, secreto: string) =>
  TEST_SERVER
    ? testAccess(code, secreto)
    : api<EntryStatus>(`${guestPath(code)}/solicitudes/${encodeURIComponent(requestId)}/estado`, {
        secreto,
      });
