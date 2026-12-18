import axios, { type AxiosRequestConfig } from 'axios';
import { MEETINGS_TABLE, supabase } from './supabase';

const API_URL = import.meta.env.VITE_BACKEND_URL ?? '';
const API_KEY = import.meta.env.VITE_BACKEND_API_KEY ?? '';

const UNREACHABLE = 'No se pudo contactar con el servidor.';

const http = axios.create({
  baseURL: API_URL.replace(/\/+$/, ''),
  headers: { 'X-API-Key': API_KEY, 'ngrok-skip-browser-warning': '1' },
  validateStatus: () => true,
});

http.interceptors.request.use(async (config) => {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (token) config.headers.set('Authorization', `Bearer ${token}`);
  return config;
});

export interface ApiResponse<T = unknown> {
  ok: boolean;
  status: number;
  data: T | null;
}

export async function apiRequest<T = unknown>(
  path: string,
  config: Pick<AxiosRequestConfig, 'method' | 'data' | 'params'> = {},
): Promise<ApiResponse<T>> {
  if (!API_URL) throw new Error('Falta VITE_BACKEND_URL en el archivo .env.');
  try {
    const response = await http.request<T | ''>({ url: path, ...config });
    return {
      ok: response.status >= 200 && response.status < 300,
      status: response.status,
      data: response.data === '' ? null : response.data,
    };
  } catch {
    throw new Error(UNREACHABLE);
  }
}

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

const running = new Map<number, Promise<unknown>>();

export const isProcessing = (meetingId: number) => running.has(meetingId);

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
  await supabase.auth.refreshSession().catch(() => {});
  const respuesta = await apiRequest(`/reuniones/${meetingId}/procesar`, {
    method: 'POST',
    params,
  }).catch((err: Error) => {
    throw new Error(`${err.message} La reunión está guardada, pero sin transcripción.`);
  });

  if (!respuesta.ok) {
    if (respuesta.status === 409 && (await fetchState(meetingId))?.state === IN_PROGRESS) {
      return waitForProcessing(meetingId);
    }
    throw new Error(
      `Error al procesar: ${errorDetail(respuesta.data, `código ${respuesta.status}`)}`,
    );
  }

  if (respuesta.status !== 202) return respuesta.data;
  return waitForProcessing(meetingId);
}

async function fetchState(meetingId: number): Promise<ProcessingState | null> {
  try {
    const respuesta = await apiRequest<ProcessingState>(`/reuniones/${meetingId}/estado`);
    return respuesta.ok && respuesta.data ? respuesta.data : null;
  } catch {
    return null;
  }
}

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
  const respuesta = await apiRequest<MeetingAnswer>(`/reuniones/${meetingId}/preguntar`, {
    method: 'POST',
    data: { pregunta },
  });

  if (!respuesta.ok || !respuesta.data) {
    throw new Error(errorDetail(respuesta.data, 'No se pudo consultar la reunión'));
  }
  return respuesta.data;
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

const cleanQuote = (q: string) =>
  q
    .trim()
    .replace(/^[«"“']+|[»"”']+$/g, '')
    .trim();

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
