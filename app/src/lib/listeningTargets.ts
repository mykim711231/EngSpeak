import type { Lesson, Turn } from '../types/lesson';

export const LISTENING_TARGETS = [
  ['basic', '기본 대화'],
  ['applied', '응용 대화'],
  ['core', '표현'],
  ['combined', '기본/응용 대화 + 표현'],
] as const;

export type ListeningTarget = typeof LISTENING_TARGETS[number][0];
export type ListeningItem = { en: string; ko: string; chunks: string[]; speaker?: Turn['speaker'] };

export function targetLines(lesson: Lesson, target: ListeningTarget): ListeningItem[] {
  if (target === 'basic' || target === 'applied') return lesson.dialogs.find((dialog) => dialog.kind === target)?.turns ?? [];
  const expressions = [...lesson.core.required, ...lesson.core.expanded].map(({ text, ko, chunks }) => ({ en: text, ko, chunks }));
  return target === 'core' ? expressions : [...lesson.dialogs.flatMap((dialog) => dialog.turns), ...expressions];
}
