import type { Turn } from './speakers';

export interface Segment {
  start: number;
  end: number;
  text: string;
  speaker: string;
}

export interface TurnTime {
  start: number;
  end: number;
}

export function parseSegments(transcripcion: unknown): Segment[] {
  const raw = (transcripcion as { segments?: unknown } | null)?.segments;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((s): s is Segment => !!s && typeof s.start === 'number' && typeof s.end === 'number')
    .map((s) => ({
      start: s.start,
      end: s.end,
      text: typeof s.text === 'string' ? s.text : '',
      speaker: String(s.speaker ?? ''),
    }))
    .sort((a, b) => a.start - b.start);
}

function groupBySpeaker(segments: Segment[]): Segment[][] {
  const groups: Segment[][] = [];
  for (const s of segments) {
    const last = groups[groups.length - 1];
    if (last && last[0].speaker === s.speaker) last.push(s);
    else groups.push([s]);
  }
  return groups;
}

const span = (group: Segment[]): TurnTime => ({
  start: group[0].start,
  end: group[group.length - 1].end,
});

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[^\p{L}\p{N}]+/gu, '');

// How far ahead to look, and how long a segment must be to be a safe place to resume.
const RESYNC_WINDOW = 30;
const RESYNC_MIN_LENGTH = 12;

export function matchTurnTimes(turns: Turn[], segments: Segment[]): (TurnTime | null)[] {
  if (segments.length === 0) return turns.map(() => null);
  if (segments.length === turns.length) return segments.map((s) => span([s]));
  const groups = groupBySpeaker(segments);
  if (groups.length === turns.length) return groups.map(span);

  let next = 0;
  const pieces = segments.map((s) => normalize(s.text));
  return turns.map((turn) => {
    const body = normalize(turn.text);
    const fits = (i: number) => i < pieces.length && body.includes(pieces[i]);
    if (!fits(next)) {
      // A hand-corrected turn no longer matches. Skip its audio so later turns keep their times.
      const resume = pieces.findIndex(
        (piece, i) =>
          i > next && i <= next + RESYNC_WINDOW && piece.length >= RESYNC_MIN_LENGTH && fits(i),
      );
      if (resume < 0) return null;
      next = resume;
    }
    const taken: Segment[] = [];
    while (fits(next)) taken.push(segments[next++]);
    return span(taken);
  });
}

export function activeTurnAt(times: (TurnTime | null)[], time: number): number {
  let active = -1;
  times.forEach((t, i) => {
    if (t && t.start <= time + 0.05) active = i;
  });
  return active;
}

/**
 * The line to caption at `time`: the spoken segment when it still matches the
 * (possibly hand-corrected) transcript, otherwise the whole corrected turn.
 */
export function captionAt(segments: Segment[], turnText: string, time: number): string | null {
  const segment = segments.find((s) => time >= s.start && time < s.end);
  if (!segment) return null;
  const piece = normalize(segment.text);
  return piece && normalize(turnText).includes(piece) ? segment.text.trim() : turnText;
}

const plainWords = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

export function findQuoteTurn(turns: Turn[], quote: string): number {
  const target = plainWords(quote);
  if (!target) return -1;
  const texts = turns.map((t) => plainWords(t.text));

  const exact = texts.findIndex((t) => t.includes(target));
  if (exact >= 0) return exact;

  const words = [...new Set(target.split(' '))];
  let best = -1;
  let bestScore = 0;
  texts.forEach((text, i) => {
    const own = new Set(text.split(' '));
    const score = words.filter((w) => own.has(w)).length / words.length;
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return bestScore >= 0.6 ? best : -1;
}
