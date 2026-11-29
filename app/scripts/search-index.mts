export function toSearchLesson(lesson) {
  const expressions = [];
  for (const kind of ['required', 'expanded']) {
    lesson.core[kind].forEach((line, index) => expressions.push({ kind, index, en: line.text, ko: line.ko }));
  }
  for (const dialog of lesson.dialogs) {
    dialog.turns.forEach((turn, index) => expressions.push({ kind: dialog.kind, index, en: turn.chunks.join(' '), ko: turn.ko }));
  }
  lesson.vocab.forEach((word, index) => expressions.push({ kind: 'vocab', index, en: word.term, ko: word.meaning }));
  return {
    id: lesson.id,
    vol: lesson.vol,
    no: lesson.no,
    titleKo: lesson.titleKo,
    titleEn: lesson.titleEn,
    keywords: lesson.goals['상황 검색어'],
    goal: lesson.goals['말하기 목표'],
    expressions,
  };
}
