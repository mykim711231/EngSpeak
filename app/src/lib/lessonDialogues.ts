import type { CoreLine, Lesson } from '../types/lesson';

export type CoreKind = 'required' | 'expanded';
type Placement = { tab: 'basic' | 'applied'; key: string };
type Extra = CoreLine & { kind: CoreKind; index: number };

const normalize = (text: string) =>
  ' ' + text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}']+/gu, ' ').trim() + ' ';

export function lessonDialogues(lesson: Lesson) {
  const basic = lesson.dialogs.find((dialog) => dialog.kind === 'basic');
  const applied = lesson.dialogs.find((dialog) => dialog.kind === 'applied');
  const dialogueLines = lesson.dialogs.flatMap(({ kind, turns }) =>
    turns.map((turn, index) => ({ tab: kind, key: `${kind}-${index}`, text: normalize(turn.en) })));
  const extra: Extra[] = [];
  const placements = new Map<string, Placement>();
  const added = new Map<string, Placement>();
  for (const kind of ['required', 'expanded'] as const) {
    lesson.core[kind].forEach((line, index) => {
      const key = `${kind}-${index}`;
      const text = normalize(line.text);
      if (!text.trim()) return;
      const earlier = dialogueLines.find((turn) => turn.text.includes(text)) ?? added.get(text);
      if (earlier) {
        placements.set(key, earlier);
      } else {
        const location = { tab: 'basic' as const, key };
        extra.push({ ...line, kind, index });
        placements.set(key, location);
        added.set(text, location);
      }
    });
  }
  return { basic, applied, extra, placements };
}
