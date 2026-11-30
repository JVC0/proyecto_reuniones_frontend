export interface Turn {
  speaker: string;
  text: string;
  startLine: number;
  endLine: number;
}

const TURN_START = /^(\s*)([^:\n]{1,40}?)(\s*:)(.*)$/;

export function parseTranscript(raw: string): Turn[] {
  const turns: Turn[] = [];
  raw.split(/\r?\n/).forEach((line, i) => {
    const match = line.match(TURN_START);
    if (match) {
      turns.push({ speaker: match[2].trim(), text: match[4], startLine: i, endLine: i });
    } else if (line.trim() && turns.length > 0) {
      const last = turns[turns.length - 1];
      last.text += '\n' + line;
      last.endLine = i;
    } else if (line.trim()) {
      turns.push({ speaker: '', text: line, startLine: i, endLine: i });
    }
  });
  return turns.map((t) => ({ ...t, text: t.text.replace(/[ \t]{2,}/g, ' ').trim() }));
}

export function replaceTurnText(raw: string, turnIndex: number, newText: string): string {
  const turn = parseTranscript(raw)[turnIndex];
  if (!turn) throw new Error('That part of the transcription no longer exists.');
  const lines = raw.split(/\r?\n/);
  const textLines = newText.trim().split(/\r?\n/);

  if (turn.speaker) {
    const m = lines[turn.startLine].match(TURN_START)!;
    const gap = m[4].match(/^\s*/)![0] || ' ';
    textLines[0] = `${m[1]}${m[2]}${m[3]}${gap}${textLines[0]}`;
  }
  lines.splice(turn.startLine, turn.endLine - turn.startLine + 1, ...textLines);
  return lines.join('\n');
}

export function validateTurnText(text: string, hasSpeaker: boolean): string | null {
  const lines = text.trim().split(/\r?\n/);
  if (!lines[0]) return 'The text cannot be empty.';
  const checked = hasSpeaker ? lines.slice(1) : lines;
  if (checked.some((l) => TURN_START.test(l))) {
    return 'A line cannot start with "Name:" because that would create a new speaker.';
  }
  return null;
}

export function listSpeakers(turns: Turn[]): string[] {
  const seen: string[] = [];
  for (const t of turns) if (t.speaker && !seen.includes(t.speaker)) seen.push(t.speaker);
  return seen;
}

export function renameInTranscript(raw: string, from: string, to: string): string {
  return raw
    .split('\n')
    .map((line) => {
      const m = line.match(TURN_START);
      return m && m[2].trim() === from ? `${m[1]}${to}${m[3]}${m[4]}` : line;
    })
    .join('\n');
}

/** Merges several speakers into one: every turn of `from` is reassigned to `into`. */
export function mergeSpeakers(raw: string, from: string[], into: string): string {
  return from.filter((f) => f !== into).reduce((acc, f) => renameInTranscript(acc, f, into), raw);
}

export function mergeMentions(text: string, from: string[], into: string): string {
  return from.filter((f) => f !== into).reduce((acc, f) => renameMentions(acc, f, into), text);
}

export function renameMentions(text: string, from: string, to: string): string {
  const escaped = from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'gu'), to);
}

export function validateSpeakerName(name: string, current: string, all: string[]): string | null {
  const n = name.trim();
  if (!n) return 'The name cannot be empty.';
  if (n.length > 40) return 'Use 40 characters or fewer.';
  if (n.includes(':')) return 'The name cannot contain ":".';
  if (n !== current && all.includes(n)) return 'Another speaker already has that name.';
  return null;
}

export const SPEAKER_COLOR_COUNT = 8;

/** Fixed palette for the first speakers, then golden-angle hues so any number of speakers stays distinct. */
export const speakerColor = (index: number) =>
  index < SPEAKER_COLOR_COUNT
    ? `var(--spk-${index})`
    : `hsl(${Math.round((index * 137.508) % 360)} 55% var(--spk-lightness, 42%))`;

export function speakerInitial(name: string): string {
  const m = name.trim().match(/^(?:hablante|speaker|orador|persona|participante)\s+(\S+)$/i);
  const first = [...(m ? m[1] : name.trim())][0] ?? '?';
  return first.toUpperCase();
}
