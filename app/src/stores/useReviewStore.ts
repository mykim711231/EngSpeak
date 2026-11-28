import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export const REVIEW_MODES = ['listen-ko', 'listen-en', 'recall-ko', 'recall-en'] as const;
export type ReviewMode = typeof REVIEW_MODES[number];
export type ReviewItem = { lessonId: string; en: string; ko: string; at: number; passed?: Partial<Record<ReviewMode, true>> };

type S = {
  items: ReviewItem[];
  add: (item: Omit<ReviewItem, 'at' | 'passed'>) => void;
  pass: (lessonId: string, en: string, mode: ReviewMode) => void;
  clear: () => void;
};

export const useReviewStore = create<S>()(
  persist(
    (set) => ({
      items: [],
      add: (item) => set((s) => {
        if (s.items.some((x) => x.lessonId === item.lessonId && x.en === item.en)) return {};
        return { items: [...s.items, { ...item, at: Date.now() }] };
      }),
      pass: (lessonId, en, mode) => set((s) => ({
        items: s.items.flatMap((item) => {
          if (item.lessonId !== lessonId || item.en !== en) return [item];
          const passed = { ...item.passed, [mode]: true } as ReviewItem['passed'];
          return REVIEW_MODES.every((value) => passed?.[value]) ? [] : [{ ...item, passed }];
        }),
      })),
      clear: () => set({ items: [] }),
    }),
    { name: 'engspeak-review' },
  ),
);
