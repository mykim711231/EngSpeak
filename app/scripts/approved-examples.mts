import { readFileSync } from 'node:fs';
import type { VocabularyGroup } from '../src/types/lesson';

export type ApprovedExampleSource = { lessonId: string; field: string; index: number };

export type ApprovedExample = {
  entryId: string;
  taskId: string;
  app: string;
  lang: string;
  headword: string;
  term: string;
  sourceRef: string;
  example: string;
  translation: string;
  source: ApprovedExampleSource;
  match: string;
  provenance: Record<string, unknown>;
};

export type ApprovedExampleFile = {
  app: string;
  description?: string;
  rules?: string;
  generatedFrom?: Record<string, string>;
  counts?: Record<string, number>;
  entries: ApprovedExample[];
};

export type ApplyStats = {
  read: number;
  applied: number;
  skipped: number;
  conflicts: number;
};

const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9' -]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function readApprovedExamples(path: string): ApprovedExampleFile {
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as ApprovedExampleFile;
  if (!parsed || !Array.isArray(parsed.entries)) throw new Error(`Invalid approved examples: ${path}`);
  for (const entry of parsed.entries) {
    if (!entry.entryId || !entry.headword || !entry.example.trim() || !entry.translation.trim()) {
      throw new Error(`Incomplete approved example: ${entry.entryId ?? '(no entryId)'}`);
    }
    if (!entry.source?.lessonId || !entry.source.field || !Number.isInteger(entry.source.index)) {
      throw new Error(`Missing approved example source: ${entry.entryId}`);
    }
    if (!entry.provenance || entry.provenance.approvalType !== 'product_owner') {
      throw new Error(`Example is not product_owner approved: ${entry.entryId}`);
    }
  }
  return parsed;
}

function resolveTarget(topics: Record<string, VocabularyGroup[]>, entry: ApprovedExample) {
  const ref = entry.sourceRef.split(':');
  if (ref[0] !== 'vocabulary-groups' || ref.length < 3) return undefined;
  const lessonId = ref[1];
  const title = ref.slice(2).join(':');
  const groups = topics[lessonId];
  if (!groups) return undefined;
  const group = groups.find((item) => item.title === title);
  if (!group) return undefined;
  const key = normalize(entry.headword);
  const matches = group.words
    .map((word, index) => ({ word, index, same: normalize(word.term) === key }))
    .filter((item) => item.same);
  if (matches.length !== 1) return undefined;
  return { group, index: matches[0].index };
}

export function applyApprovedExamples(
  topics: Record<string, VocabularyGroup[]>,
  file: ApprovedExampleFile,
): ApplyStats {
  const stats: ApplyStats = { read: file.entries.length, applied: 0, skipped: 0, conflicts: 0 };
  for (const entry of file.entries) {
    const target = resolveTarget(topics, entry);
    if (!target) {
      stats.skipped++;
      continue;
    }
    const current = target.group.words[target.index];
    if (current.example.trim()) {
      stats.conflicts++;
      continue;
    }
    target.group.words[target.index] = {
      ...current,
      example: entry.example,
      translation: entry.translation,
    };
    stats.applied++;
  }
  return stats;
}
