import { loadLesson } from './contentLoader';
import { createLexicon, findWord, type WordToken } from './wordLookup';

type WordReference = { lessonId: string; vocabIndex: number };
type WordIndex = Record<string, WordReference[]>;
let dictionary: Promise<ReturnType<typeof createLexicon<WordReference[]>>> | undefined;

function loadDictionary() {
  dictionary ??= fetch(`${import.meta.env.BASE_URL}data/word-index.json`)
    .then(async (response) => {
      if (!response.ok) throw new Error('단어장을 불러올 수 없습니다.');
      const index: WordIndex = await response.json();
      return createLexicon(Object.entries(index));
    })
    .catch((error) => {
      dictionary = undefined;
      throw error;
    });
  return dictionary;
}

export async function lookupOtherLesson(text: string, words: WordToken[], index: number, lessonId: string) {
  const lexicon = await loadDictionary();
  const references = findWord(lexicon, text, words, index);
  const reference = references?.find((item) => item.lessonId !== lessonId);
  if (!reference) return undefined;
  const lesson = await loadLesson(reference.lessonId);
  if (!lesson) throw new Error('관련 과를 불러올 수 없습니다.');
  const entry = lesson.vocab[reference.vocabIndex];
  if (!entry) return undefined;
  return { entry, id: lesson.id, vol: lesson.vol, no: lesson.no };
}
