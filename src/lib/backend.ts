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

export interface ProcessOptions {
  numHablantes?: number | null;
}

export async function processMeeting(
  meetingId: number,
  { numHablantes }: ProcessOptions = {},
): Promise<unknown> {
  if (!API_URL) throw new Error('Falta VITE_BACKEND_URL en el archivo .env.');

  const apiBase = API_URL.replace(/\/+$/, '');
  const params = new URLSearchParams();
  if (numHablantes && numHablantes >= 1) params.set('num_hablantes', String(numHablantes));
  const query = params.size ? `?${params}` : '';
  const respuesta = await fetch(`${apiBase}/reuniones/${meetingId}/procesar${query}`, {
    method: 'POST',
    headers: {
      ...(await sessionHeader()),
      'X-API-Key': API_KEY,
      'ngrok-skip-browser-warning': '1',
    },
  }).catch(() => {
    throw new Error(
      'No se pudo contactar con el servidor de transcripción. La reunión está guardada: ábrela y pulsa “Transcribir”.',
    );
  });

  if (!respuesta.ok) {
    throw new Error(`Error al procesar: ${await respuesta.text()}`);
  }

  const data = await respuesta.json().catch(() => null);
  console.log('Procesamiento terminado:', data);
  return data;
}

export interface MeetingAnswer {
  id: number;
  pregunta: string;
  respuesta: string;
}

export async function askMeeting(meetingId: number, pregunta: string): Promise<MeetingAnswer> {
  if (!API_URL) throw new Error('Falta VITE_BACKEND_URL en el archivo .env.');

  const apiBase = API_URL.replace(/\/+$/, '');
  const respuesta = await fetch(`${apiBase}/reuniones/${meetingId}/preguntar`, {
    method: 'POST',
    headers: {
      ...(await sessionHeader()),
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
      'ngrok-skip-browser-warning': '1',
    },
    body: JSON.stringify({ pregunta }),
  });

  const data = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const detail = data?.detail;
    throw new Error(
      typeof detail === 'string' ? detail : 'No se pudo consultar la reunión',
    );
  }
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

type Raw = Record<string, unknown>;

const pick = (obj: Raw, keys: string[]): unknown => {
  for (const k of keys) if (obj[k] !== undefined && obj[k] !== null) return obj[k];
  return undefined;
};

function toMeeting(raw: unknown): RecurringThemeMeeting | null {
  if (typeof raw === 'number') return { id: raw, titulo: null, created_at: null, evidence: [] };
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Raw;
  const id = Number(pick(r, ['id', 'doc_id', 'reunion_id']));
  if (!Number.isFinite(id)) return null;
  const titulo = pick(r, ['titulo', 'title', 'nombre']);
  const fecha = pick(r, ['created_at', 'fecha']);
  return {
    id,
    titulo: typeof titulo === 'string' ? titulo : null,
    created_at: typeof fecha === 'string' ? fecha : null,
    evidence: [],
  };
}

function toTheme(raw: unknown, index: number): RecurringTheme | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Raw;
  const name = pick(r, ['name', 'nombre', 'tema', 'titulo']);
  if (typeof name !== 'string' || !name.trim()) return null;
  const description = pick(r, ['description', 'descripcion']);
  const list = pick(r, ['reuniones', 'docs', 'meetings']);
  const meetings = Array.isArray(list)
    ? list.map(toMeeting).filter((m): m is RecurringThemeMeeting => m !== null)
    : [];
  const rawCount = Number(
    pick(r, ['num_reuniones', 'total_reuniones', 'reuniones_count', 'count', 'total', 'veces']),
  );
  const id = pick(r, ['id', 'theme_id', 'tema_id']);
  return {
    id: typeof id === 'number' || typeof id === 'string' ? id : `${index}-${name}`,
    name: name.trim(),
    description: typeof description === 'string' && description.trim() ? description : null,
    count: Number.isFinite(rawCount) && rawCount > 0 ? rawCount : meetings.length,
    meetings,
  };
}

export async function fetchRecurringThemes(workspaceId: string): Promise<RecurringTheme[]> {
  if (!API_URL) throw new Error('Falta VITE_BACKEND_URL en el archivo .env.');

  const apiBase = API_URL.replace(/\/+$/, '');
  const respuesta = await fetch(
    `${apiBase}/workspaces/${encodeURIComponent(workspaceId)}/temas-recurrentes`,
    {
      headers: {
        'X-API-Key': API_KEY,
        'ngrok-skip-browser-warning': '1',
      },
    },
  );

  const data = await respuesta.json().catch(() => null);
  if (!respuesta.ok) {
    const detail = data?.detail;
    throw new Error(typeof detail === 'string' ? detail : 'No se pudieron cargar los temas');
  }

  const list: unknown = Array.isArray(data) ? data : (data?.temas ?? data?.themes ?? []);
  const themes = (Array.isArray(list) ? list : [])
    .map(toTheme)
    .filter((t): t is RecurringTheme => t !== null)
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

  try {
    return await addMeetingDetails(themes);
  } catch (err) {
    console.warn('No se pudieron cargar los detalles de los temas:', err);
    return themes;
  }
}

const cleanQuote = (q: string) => q.trim().replace(/^[«"“']+|[»"”']+$/g, '').trim();

async function addMeetingDetails(themes: RecurringTheme[]): Promise<RecurringTheme[]> {
  const docIds = [...new Set(themes.flatMap((t) => t.meetings.map((m) => m.id)))];
  const themeIds = themes.map((t) => Number(t.id)).filter(Number.isFinite);
  if (docIds.length === 0) return themes;

  const [docs, links] = await Promise.all([
    supabase.from(MEETINGS_TABLE).select('id, titulo, created_at').in('id', docIds),
    themeIds.length
      ? supabase
          .from('doc_themes')
          .select('doc_id, theme_id, evidence')
          .in('theme_id', themeIds)
          .in('doc_id', docIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (docs.error) throw docs.error;
  if (links.error) throw links.error;

  const docById = new Map(
    (docs.data as { id: number; titulo: string | null; created_at: string }[]).map((d) => [
      d.id,
      d,
    ]),
  );
  const evidenceFor = new Map<string, string[]>();
  for (const row of (links.data ?? []) as { doc_id: number; theme_id: number; evidence: unknown }[]) {
    const quotes = Array.isArray(row.evidence)
      ? row.evidence.filter((q): q is string => typeof q === 'string').map(cleanQuote).filter(Boolean)
      : [];
    evidenceFor.set(`${row.theme_id}:${row.doc_id}`, quotes);
  }

  return themes.map((t) => ({
    ...t,
    meetings: t.meetings.map((m) => {
      const doc = docById.get(m.id);
      return {
        ...m,
        titulo: m.titulo ?? doc?.titulo ?? null,
        created_at: m.created_at ?? doc?.created_at ?? null,
        evidence: evidenceFor.get(`${t.id}:${m.id}`) ?? m.evidence,
      };
    }),
  }));
}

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
