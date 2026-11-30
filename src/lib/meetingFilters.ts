import { meetingTitle, type Meeting } from './meetings';

export type DateRange = 'all' | '7d' | '30d' | '365d';
export type StatusFilter = 'all' | 'ready' | 'pending';

export interface MeetingFilters {
  query: string;
  date: DateRange;
  status: StatusFilter;
  /** A single calendar day as YYYY-MM-DD (local time), or '' for any day. */
  day: string;
}

export const DATE_RANGE_LABEL: Record<DateRange, string> = {
  all: 'Cualquier fecha',
  '7d': 'Últimos 7 días',
  '30d': 'Últimos 30 días',
  '365d': 'Último año',
};

export const STATUS_LABEL: Record<StatusFilter, string> = {
  all: 'Todas',
  ready: 'Transcritas',
  pending: 'Pendientes',
};

const DAYS: Record<DateRange, number | null> = { all: null, '7d': 7, '30d': 30, '365d': 365 };

export const isDateRange = (v: string | null): v is DateRange => !!v && v in DAYS;
export const isStatusFilter = (v: string | null): v is StatusFilter => !!v && v in STATUS_LABEL;

/** Lowercase, accent-free text so "reunion" finds "Reunión". */
export const normalizeSearch = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day of a timestamp as YYYY-MM-DD. */
export const localDayKey = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const isDayKey = (v: string | null): v is string => {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
};

/** Finds a date typed as dd/mm/yyyy (also with "-" or ".") inside the search text. */
const TYPED_DAY = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)/;

export function extractTypedDay(query: string): { day: string; rest: string } | null {
  const m = query.match(TYPED_DAY);
  if (!m) return null;
  const day = `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  if (!isDayKey(day)) return null;
  return { day, rest: query.replace(m[0], ' ') };
}

export function hasActiveFilters(f: MeetingFilters) {
  return !!f.query.trim() || f.date !== 'all' || f.status !== 'all' || !!f.day;
}

export function filterMeetings(
  meetings: Meeting[],
  { query, date, status, day }: MeetingFilters,
  now = Date.now(),
): Meeting[] {
  const typed = extractTypedDay(query);
  const onDay = day || typed?.day || null;
  const terms = normalizeSearch(typed ? typed.rest : query)
    .split(/\s+/)
    .filter(Boolean);
  const days = DAYS[date];
  const since = days === null ? null : now - days * 24 * 60 * 60 * 1000;

  return meetings.filter((m) => {
    if (status === 'ready' && !m.texto_bruto?.trim()) return false;
    if (status === 'pending' && m.texto_bruto?.trim()) return false;
    if (since !== null && new Date(m.created_at).getTime() < since) return false;
    if (onDay && localDayKey(new Date(m.created_at)) !== onDay) return false;
    if (terms.length === 0) return true;
    const haystack = normalizeSearch(
      [meetingTitle(m), m.texto_bruto ?? '', m.texto_resumido ?? ''].join('\n'),
    );
    return terms.every((t) => haystack.includes(t));
  });
}
