import { apiFetch, errorDetail } from './backend';
import { MEETINGS_TABLE, supabase } from './supabase';

// El contrato que debe cumplir el servidor está en docs/llamadas-api.md.

export type CallStatus = 'programada' | 'en_vivo' | 'procesando' | 'terminada' | 'error';

/** Lo que la lista de reuniones sabe de una llamada (tabla "calls"). */
export interface CallSummary {
  doc_id: number;
  status: CallStatus;
  recording: boolean;
  participants: number;
  externals: number;
  duration_seconds: number | null;
  /** ISO 8601; solo en las llamadas programadas. */
  scheduled_at: string | null;
}

export const isCallActive = (call: CallSummary | undefined) =>
  call?.status === 'en_vivo' || call?.status === 'procesando';

/**
 * RLS solo devuelve las llamadas de reuniones visibles. Un error (por ejemplo,
 * la migración sin aplicar) no puede dejar sin lista al resto de reuniones.
 */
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

/** Se genera aquí para poder copiar el enlace antes de crear la llamada. */
export function newCallCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return [0, 4, 8].map((i) => chars.slice(i, i + 4).join('')).join('-');
}

async function api<T>(path: string, body?: unknown): Promise<T> {
  const response = await apiFetch(
    path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  );
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(errorDetail(data, `El servidor respondió con el código ${response.status}.`));
  }
  return data as T;
}

export interface NewCall {
  codigo: string;
  titulo: string;
  workspace_id: string | null;
  /** ISO 8601; null para empezar ahora. */
  programada_para: string | null;
  invitados: string[];
  grabar: boolean;
  /** Con false, lo que se grabe es solo audio. */
  grabar_video: boolean;
  transcribir: boolean;
  sala_espera: boolean;
}

/**
 * Modo de prueba, solo en desarrollo: con VITE_LIVEKIT_URL puesta se entra en la
 * sala con el servidor de tokens de prueba (/api/token). No hay sala de espera ni
 * grabación, y no se guarda ninguna reunión: la lista de llamadas abiertas vive
 * en la memoria del servidor de desarrollo (vite.config.ts).
 */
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
  /** Milisegundos; pasado este momento el código deja de valer. */
  expires_at: number;
  /** Milisegundos; null mientras está programada. */
  started_at: number | null;
}

const TEST_CALLS = '/__calls';

export const fetchTestCalls = (): Promise<TestCall[]> =>
  fetch(TEST_CALLS).then((r) => r.json() as Promise<TestCall[]>);

async function sendTestCall(change: Partial<TestCall> & { code: string }) {
  const response = await fetch(TEST_CALLS, { method: 'POST', body: JSON.stringify(change) });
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

/**
 * Primero se crea la llamada en la base de datos (la reunión en "Docs" y su fila en
 * "calls") y después se pide el token a LiveKit (fetchCallAccess). La grabación no
 * se usa: sale desactivada. Necesita la migración 20261215100000_calls_insert_owner.sql.
 */
async function createSupabaseCall(call: NewCall) {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error('Debes iniciar sesión.');

  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .insert({ titulo: call.titulo, owner_id: userId, workspace_id: call.workspace_id })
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
    auto_record: false,
    record_video: false,
    transcribe: call.transcribir,
    waiting_room: call.sala_espera,
  });
  if (callError) {
    // Sin su fila en "calls" la reunión quedaría vacía en la lista.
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

export interface Account {
  email: string;
  username: string;
}

/** De los correos dados, los que tienen cuenta en la aplicación. */
export async function findAccounts(emails: string[]): Promise<Account[]> {
  const { data, error } = await supabase.rpc('find_accounts_by_email', { p_emails: emails });
  if (error) {
    throw new Error(
      error.code === 'PGRST202'
        ? 'Para invitar por correo, ejecuta antes el SQL de las llamadas en Supabase.'
        : 'No se pudo comprobar el correo. Inténtalo otra vez.',
    );
  }
  return (data ?? []) as Account[];
}

export interface CallAccess {
  url: string;
  token: string;
  titulo: string;
  codigo: string;
  anfitrion: boolean;
}

/** Token de LiveKit del backend; el título y el anfitrión salen de la reunión en Supabase. */
export async function fetchCallAccess(meetingId: number): Promise<CallAccess> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error('Debes iniciar sesión.');

  const response = await apiFetch(`/reuniones/${meetingId}/livekit-token`, { method: 'POST' });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(errorDetail(data, `El servidor respondió con el código ${response.status}.`));
  }
  const { serverUrl, token } = data as { serverUrl: string; token: string };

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

/** Elimina una llamada programada (la reunión y su fila en "calls"). Solo su dueño. */
export async function deleteScheduledCall(meetingId: number): Promise<void> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .delete()
    .eq('id', meetingId)
    .select('id');
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error('No se pudo eliminar: solo quien organiza puede hacerlo.');
}

export interface CallLobbyInfo {
  titulo: string;
  anfitrion: boolean;
  status: CallStatus;
  /** ISO 8601; null si la llamada no está programada. */
  scheduled_at: string | null;
}

/** Lo que enseña la sala de espera antes de pedir el token. */
export async function fetchCallLobby(meetingId: number): Promise<CallLobbyInfo> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user.id;
  if (!userId) throw new Error('Debes iniciar sesión.');

  const [{ data: doc }, { data: call }] = await Promise.all([
    supabase.from(MEETINGS_TABLE).select('titulo, owner_id').eq('id', meetingId).maybeSingle(),
    supabase.from('calls').select('status, scheduled_at').eq('doc_id', meetingId).maybeSingle(),
  ]);
  const row = doc as { titulo: string | null; owner_id: string } | null;
  const callRow = call as { status: CallStatus; scheduled_at: string | null } | null;
  if (!row || !callRow) throw new Error('No se encontró la llamada, o no tienes acceso a ella.');
  return {
    titulo: row.titulo?.trim() || 'Llamada',
    anfitrion: row.owner_id === userId,
    status: callRow.status,
    scheduled_at: callRow.status === 'programada' ? callRow.scheduled_at : null,
  };
}

/** Abre una llamada programada antes de su hora: pasa a "en vivo" para todos. */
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

// El backend nuevo no tiene ruta de terminar: se marca la fila de "calls" desde aquí.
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
  /** Solo en modo de prueba; con servidor lo dice la sala de LiveKit. */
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

// En modo de prueba no hay servidor que lo haga: cuando entra quien organiza, una
// llamada programada pasa a estar en curso.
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
    ? // El nombre hace de secreto para poder pedir otro token al recargar.
      startTestCall(code)
        .then(() => testAccess(code, nombre))
        .then((access) => ({ ...access, solicitud_id: nombre, secreto: nombre }))
    : api<EntryRequest>(`${guestPath(code)}/solicitudes`, { nombre, acepta_grabacion: true });

export const fetchEntryStatus = (code: string, requestId: string, secreto: string) =>
  TEST_SERVER
    ? testAccess(code, secreto)
    : api<EntryStatus>(`${guestPath(code)}/solicitudes/${encodeURIComponent(requestId)}/estado`, {
        secreto,
      });
