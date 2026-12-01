import { supabase } from './supabase';
import { MEETINGS_TABLE } from './meetings';
import { normalizeSearch } from './meetingFilters';

export const TAG_MAX_LENGTH = 30;
export const MAX_TAGS_PER_MEETING = 20;

export interface TagCount {
  tag: string;
  count: number;
}

export const cleanTag = (raw: string) => raw.trim().replace(/^#+/, '').replace(/\s+/g, ' ').trim();

export const sameTag = (a: string, b: string) => normalizeSearch(a) === normalizeSearch(b);

export function validateTag(tag: string, current: string[]): string | null {
  if (!tag) return 'Escribe una etiqueta.';
  if (tag.length > TAG_MAX_LENGTH) return `Máximo ${TAG_MAX_LENGTH} caracteres.`;
  if (current.some((t) => sameTag(t, tag))) return 'La reunión ya tiene esa etiqueta.';
  if (current.length >= MAX_TAGS_PER_MEETING) return `Máximo ${MAX_TAGS_PER_MEETING} etiquetas.`;
  return null;
}

export function countTags(tagLists: (string[] | null | undefined)[]): TagCount[] {
  const byKey = new Map<string, { spellings: Map<string, number>; count: number }>();
  for (const list of tagLists) {
    const seen = new Set<string>();
    for (const tag of list ?? []) {
      const key = normalizeSearch(tag);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      const entry = byKey.get(key) ?? { spellings: new Map(), count: 0 };
      entry.count += 1;
      entry.spellings.set(tag, (entry.spellings.get(tag) ?? 0) + 1);
      byKey.set(key, entry);
    }
  }
  return [...byKey.values()]
    .map(({ spellings, count }) => ({
      tag: [...spellings].sort((a, b) => b[1] - a[1])[0][0],
      count,
    }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
}

export async function fetchTagSuggestions(): Promise<TagCount[]> {
  const { data, error } = await supabase
    .from(MEETINGS_TABLE)
    .select('tags')
    .neq('tags', '{}');
  if (error) throw new Error(error.message);
  return countTags(((data ?? []) as { tags: string[] | null }[]).map((r) => r.tags));
}
