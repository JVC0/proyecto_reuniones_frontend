import { agendaDate, meetingTitle, type Meeting } from './meetings';

export type StatusFilter = 'all' | 'ready' | 'pending';

export interface MeetingFilters {
  query: string;
  status: StatusFilter;
  day: string;
  tags: string[];
}

export const STATUS_LABEL: Record<StatusFilter, string> = {
  all: 'Todas',
  ready: 'Transcritas',
  pending: 'Pendientes',
};

export const isStatusFilter = (v: string | null): v is StatusFilter => !!v && v in STATUS_LABEL;

export const normalizeSearch = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

const pad = (n: number) => String(n).padStart(2, '0');

export const localDayKey = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const isDayKey = (v: string | null): v is string => {
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const [y, m, d] = v.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
};

const TYPED_DAY = /(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?!\d)/;

export function extractTypedDay(query: string): { day: string; rest: string } | null {
  const m = query.match(TYPED_DAY);
  if (!m) return null;
  const day = `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
  if (!isDayKey(day)) return null;
  return { day, rest: query.replace(m[0], ' ') };
}

export function hasActiveFilters(f: MeetingFilters) {
  return (
    !!f.query.trim() || f.status !== 'all' || !!f.day || f.tags.length > 0
  );
}

export function filterMeetings(
  meetings: Meeting[],
  { query, status, day, tags }: MeetingFilters,
): Meeting[] {
  const typed = extractTypedDay(query);
  const onDay = day || typed?.day || null;
  const terms = normalizeSearch(typed ? typed.rest : query)
    .split(/\s+/)
    .filter(Boolean);
  const wantedTags = tags.map(normalizeSearch);

  return meetings.filter((m) => {
    if (status === 'ready' && !m.texto_bruto?.trim()) return false;
    if (status === 'pending' && m.texto_bruto?.trim()) return false;
    if (onDay && localDayKey(new Date(agendaDate(m))) !== onDay) return false;
    if (wantedTags.length > 0) {
      const own = new Set(m.tags.map(normalizeSearch));
      if (!wantedTags.every((t) => own.has(t))) return false;
    }
    if (terms.length === 0) return true;
    const haystack = normalizeSearch(
      [meetingTitle(m), m.texto_bruto ?? '', m.texto_resumido ?? ''].join('\n'),
    );
    return terms.every((t) => haystack.includes(t));
  });
}
