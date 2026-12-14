import { supabase } from './supabase';
import { MEETINGS_TABLE } from './meetings';

const API_URL = import.meta.env.VITE_BACKEND_URL ?? '';
const API_KEY = import.meta.env.VITE_BACKEND_API_KEY ?? '';

// The backend can act as the signed-in user, so it only reaches what they can.
async function sessionHeader(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const UNREACHABLE = 'No se pudo contactar con el servidor de transcripción.';

export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  if (!API_URL) throw new Error('Falta VITE_BACKEND_URL en el archivo .env.');
  const headers = {
    ...(await sessionHeader()),
    'X-API-Key': API_KEY,
    'ngrok-skip-browser-warning': '1',
    ...init.headers,
  };
  return fetch(`${API_URL.replace(/\/+$/, '')}${path}`, { ...init, headers }).catch(() => {
    throw new Error(UNREACHABLE);
  });
}

/** The message FastAPI puts in `detail`, or `fallback` when there is none. */
export function errorDetail(data: unknown, fallback: string): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  return typeof detail === 'string' ? detail : fallback;
}

export interface ProcessOptions {
  numHablantes?: number | null;
}

interface ProcessingState {
  state?: string | null;
  error?: unknown;
}

const IN_PROGRESS = 'En proceso';
const POLL_MS = 5000;
const MAX_FAILED_POLLS = 12;

// Se guarda fuera de los componentes para que salir de la reunión y volver no lance otra.
const running = new Map<number, Promise<unknown>>();

export const isProcessing = (meetingId: number) => running.has(meetingId);

/** Mientras una reunión se procesa, llamar otra vez devuelve la misma ejecución. */
export function processMeeting(meetingId: number, options?: ProcessOptions): Promise<unknown> {
  let run = running.get(meetingId);
  if (!run) {
    run = startProcessing(meetingId, options).finally(() => running.delete(meetingId));
    running.set(meetingId, run);
  }
  return run;
}

async function startProcessing(
  meetingId: number,
  { numHablantes }: ProcessOptions = {},
): Promise<unknown> {
  const params = new URLSearchParams();
  if (numHablantes && numHablantes >= 1) params.set('num_hablantes', String(numHablantes));
  const query = params.size ? `?${params}` : '';
  // La transcripción local tarda: se renueva la sesión para que no caduque a medias.
  await supabase.auth.refreshSession().catch(() => {});
  const respuesta = await apiFetch(`/reuniones/${meetingId}/procesar${query}`, {
    method: 'POST',
  }).catch((err: Error) => {
    throw new Error(`${err.message} La reunión está guardada, pero sin transcripción.`);
  });

  if (!respuesta.ok) {
    // Already running (a second click, or another tab): wait for that run instead.
    if (respuesta.status === 409 && (await fetchState(meetingId))?.state === IN_PROGRESS) {
      return waitForProcessing(meetingId);
    }
    const data = await respuesta.json().catch(() => null);
    throw new Error(`Error al procesar: ${errorDetail(data, `código ${respuesta.status}`)}`);
  }

  // 202: it carries on in the background. Anything else means it has already finished.
  if (respuesta.status !== 202) return respuesta.json().catch(() => null);
  return waitForProcessing(meetingId);
}

/** Null when the server can't be reached or doesn't answer with a state. */
async function fetchState(meetingId: number): Promise<ProcessingState | null> {
  try {
    const respuesta = await apiFetch(`/reuniones/${meetingId}/estado`);
    return respuesta.ok ? ((await respuesta.json()) as ProcessingState) : null;
  } catch {
    return null;
  }
}

// El servidor transcribe en segundo plano; se pregunta hasta que termina.
async function waitForProcessing(meetingId: number): Promise<unknown> {
  let failures = 0;
  for (;;) {
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
    const data = await fetchState(meetingId);

    if (!data) {
      if (++failures >= MAX_FAILED_POLLS) {
        throw new Error('Se perdió la conexión con el servidor de transcripción.');
      }
      continue;
    }
    failures = 0;
    if (data.state === 'error') {
      throw new Error(
        typeof data.error === 'string'
          ? `Error al procesar: ${data.error}`
          : 'El servidor no pudo transcribir la reunión. Inténtalo de nuevo.',
      );
    }
    if (data.state !== IN_PROGRESS) return data;
  }
}

export interface MeetingAnswer {
  id: number;
  pregunta: string;
  respuesta: string;
}

export async function askMeeting(meetingId: number, pregunta: string): Promise<MeetingAnswer> {
  const respuesta = await apiFetch(`/reuniones/${meetingId}/preguntar`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pregunta }),
  });

  const data = await respuesta.json().catch(() => null);
  if (!respuesta.ok) throw new Error(errorDetail(data, 'No se pudo consultar la reunión'));
  return data as MeetingAnswer;
}

export interface RecurringThemeMeeting {
  id: number;
  titulo: string | null;
  created_at: string | null;
  evidence: string[];
}

export interface RecurringTheme {
  id: number | string;
  name: string;
  description: string | null;
  count: number;
  meetings: RecurringThemeMeeting[];
}

const cleanQuote = (q: string) => q.trim().replace(/^[«"“']+|[»"”']+$/g, '').trim();

const MIN_THEME_MEETINGS = 2;

const sortThemes = (themes: RecurringTheme[]) =>
  themes.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

export async function fetchStoredThemes(workspaceId: string): Promise<RecurringTheme[]> {
  const { data: themeRows, error: themesError } = await supabase
    .from('themes')
    .select('id, name, description')
    .eq('workspace_id', workspaceId);
  if (themesError) throw new Error(themesError.message);
  const themes = (themeRows ?? []) as { id: number; name: string; description: string | null }[];
  if (themes.length === 0) return [];

  const { data: linkRows, error: linksError } = await supabase
    .from('doc_themes')
    .select('doc_id, theme_id, evidence')
    .in(
      'theme_id',
      themes.map((t) => t.id),
    );
  if (linksError) throw new Error(linksError.message);
  const links = (linkRows ?? []) as { doc_id: number; theme_id: number; evidence: unknown }[];

  const docIds = [...new Set(links.map((l) => l.doc_id))];
  const { data: docRows, error: docsError } = docIds.length
    ? await supabase.from(MEETINGS_TABLE).select('id, titulo, created_at').in('id', docIds)
    : { data: [], error: null };
  if (docsError) throw new Error(docsError.message);
  const docById = new Map(
    ((docRows ?? []) as { id: number; titulo: string | null; created_at: string }[]).map((d) => [
      d.id,
      d,
    ]),
  );

  const result: RecurringTheme[] = [];
  for (const t of themes) {
    const meetings: RecurringThemeMeeting[] = links
      .filter((l) => l.theme_id === t.id && docById.has(l.doc_id))
      .map((l) => {
        const doc = docById.get(l.doc_id)!;
        return {
          id: doc.id,
          titulo: doc.titulo,
          created_at: doc.created_at,
          evidence: Array.isArray(l.evidence)
            ? l.evidence
                .filter((q): q is string => typeof q === 'string')
                .map(cleanQuote)
                .filter(Boolean)
            : [],
        };
      })
      .sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''));
    if (meetings.length < MIN_THEME_MEETINGS) continue;
    result.push({
      id: t.id,
      name: t.name.trim(),
      description: t.description?.trim() || null,
      count: meetings.length,
      meetings,
    });
  }
  return sortThemes(result);
}
