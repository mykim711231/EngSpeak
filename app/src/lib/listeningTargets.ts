import type { Lesson, Turn, Vocab } from '../types/lesson';
import { lessonDialogues } from './lessonDialogues';

export const LISTENING_TARGETS = [
  ['basic', '기본 대화'],
  ['applied', '응용 대화'],
  ['vocab', '주요 단어'],
  ['memory', '묶음 단어'],
] as const;

export type ListeningTarget = typeof LISTENING_TARGETS[number][0];
export type ListeningItem = { en: string; ko: string; chunks: string[]; speaker?: Turn['speaker'] };

export function parseListeningTarget(value: string | null): ListeningTarget {
  if (value === 'applied' || value === 'vocab' || value === 'memory') return value;
  return 'basic';
}

export function targetLines(lesson: Lesson, target: ListeningTarget, memory: Vocab[] = []): ListeningItem[] {
  if (target === 'vocab' || target === 'memory') {
    const words = target === 'vocab' ? lesson.vocab : memory;
    return words.map(({ term, meaning }) => ({ en: term, ko: meaning, chunks: [term] }));
  }
  const dialogues = lessonDialogues(lesson);
  const turns = dialogues[target]?.turns ?? [];
  return target === 'basic' ? [...turns, ...dialogues.extra.map((line) => ({ en: line.text, ko: line.ko, chunks: line.chunks }))] : turns;
}
