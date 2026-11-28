import type { Lesson, LessonMeta, VocabularyGroup } from '../types/lesson';

const B = import.meta.env.BASE_URL;
const cache = new Map<number, Lesson[]>();
let metaP: Promise<LessonMeta[]> | null = null;

export function loadMeta(): Promise<LessonMeta[]> {
  metaP ??= fetch(`${B}data/lessons-meta.json`)
    .then((r) => (r.ok ? (r.json() as Promise<LessonMeta[]>) : []))
    .catch(() => []);
  return metaP;
}

export function loadVolume(vol: number): Promise<Lesson[]> {
  const cached = cache.get(vol);
  if (cached) return Promise.resolve(cached);
  return fetch(`${B}data/lessons-vol${vol}.json`)
    .then((r) => {
      if (!r.ok) throw new Error(`Could not load volume ${vol}`);
      return r.json() as Promise<Lesson[]>;
    })
    .then((rows) => {
      cache.set(vol, rows);
      return rows;
    })
    .catch(() => []);
}

export async function loadLesson(id: string): Promise<Lesson | null> {
  const m = id.match(/^vol(\d+)-(\d+)$/);
  if (!m) return null;
  const rows = await loadVolume(Number(m[1]));
  return rows.find((l) => l.id === id) ?? null;
}

let vocabularyGroups: Promise<Record<string, VocabularyGroup[]>> | undefined;
export async function loadVocabularyGroups(id: string): Promise<VocabularyGroup[]> {
  vocabularyGroups ??= fetch(`${B}data/vocabulary-groups.json`).then((response) => {
    if (!response.ok) throw new Error('Could not load vocabulary groups.');
    return response.json() as Promise<Record<string, VocabularyGroup[]>>;
  }).catch((error) => { vocabularyGroups = undefined; throw error; });
  return (await vocabularyGroups)[id] ?? [];
}

export const LEVEL_NAMES: Record<number, string> = {
  1: '생활 영어',
  2: '여행과 일상 문제 해결',
  3: '직장과 실무 영어',
  4: '자연스러운 표현과 고급 말하기',
};
