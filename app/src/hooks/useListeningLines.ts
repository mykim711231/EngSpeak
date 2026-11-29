import { useEffect, useMemo, useState } from 'react';
import { loadVocabularyGroups } from '../lib/contentLoader';
import { targetLines, type ListeningTarget } from '../lib/listeningTargets';
import type { Lesson, Vocab } from '../types/lesson';

export async function loadListeningMemory(id: string) {
  const groups = await loadVocabularyGroups(id).catch(() => []);
  return groups.flatMap((group) => group.words);
}

export function useListeningLines(lesson: Lesson | null | undefined, target: ListeningTarget) {
  const [memory, setMemory] = useState<{ id: string; words: Vocab[] } | null>(null);
  const id = target === 'memory' ? lesson?.id : undefined;
  useEffect(() => {
    if (!id) return;
    let active = true;
    void loadListeningMemory(id).then((words) => { if (active) setMemory({ id, words }); });
    return () => { active = false; };
  }, [id]);
  const words = id && memory?.id === id ? memory.words : undefined;
  return useMemo(() => lesson ? targetLines(lesson, target, words) : [], [lesson, target, words]);
}
