import type { Lesson } from '../types/lesson';
import Icon from './Icon';
import WordText, { type WordSelection } from './WordText';

type PracticeAudio = 'grammar-model' | 'grammar-answer' | 'pronunciation-model';

export function NoteText({ text }: { text: string }) {
  return text.split(/(`[^`]+`)/g).map((part, index) => part.startsWith('`') && part.endsWith('`')
    ? <span key={index} className="font-medium text-slate-900">{part.slice(1, -1)}</span>
    : part);
}

export default function LessonPracticeNotes({ lesson, playing, onListen, onWord }: {
  lesson: Lesson;
  playing: { kind: string; idx: number } | null;
  onListen: (kind: PracticeAudio, index: number, text: string) => void;
  onWord: (word: WordSelection) => void;
}) {
  const practice = lesson.studyPractice;
  const model = practice?.model ?? lesson.structure['대화 문장'];
  const authoredPrompt = lesson.structure['확인 예문'] ? lesson.structure['바꿔 말하기'] : undefined;
  const audioExample = (text: string, kind: PracticeAudio, index: number, label: string) => {
    const active = playing?.kind === kind && playing.idx === index;
    return (
      <div key={`${kind}-${index}`} className="flex items-start gap-2 rounded-lg bg-slate-50 p-2">
        <button type="button" aria-label={`${active ? '멈추기' : label} · ${text}`} onClick={() => onListen(kind, index, text)}
          className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand text-white">
          <Icon name={active ? 'stop' : 'speaker'} size={14} />
        </button>
        <WordText text={text} className="self-center font-en text-base" onSelect={onWord} />
      </div>
    );
  };

  return (
    <>
      <section aria-labelledby="lesson-structure-heading" className="card space-y-3">
        <h2 id="lesson-structure-heading" className="text-sm font-bold text-brand">문장 구조</h2>
        {model && audioExample(model, 'grammar-model', 0, '기본문장 듣기')}
        <dl className="space-y-2 text-sm leading-relaxed">
          {['문장 구조', '뜻과 어순'].map((label) => (
            <div key={label}>
              <dt className="text-xs font-semibold text-slate-600">{label}</dt>
              <dd className="text-slate-700"><NoteText text={lesson.structure[label] ?? ''} /></dd>
            </div>
          ))}
        </dl>
        <div className="space-y-2 border-t border-slate-200 pt-3 text-sm">
          <h3 className="font-semibold">바꿔 말하기</h3>
          <p className="text-slate-700"><NoteText text={authoredPrompt ?? '예문에서 바꾸고 싶은 단어나 구절 하나를 골라, 같은 어순으로 내 상황을 영어로 말해 보세요.'} /></p>
          <details className="space-y-2 rounded-lg bg-brand-50 p-2">
            <summary className="cursor-pointer font-semibold text-brand">말해 본 뒤 확인 예문 보기</summary>
            {practice?.answers.map((text, index) => audioExample(text, 'grammar-answer', index, '확인 예문 듣기'))}
            {!authoredPrompt && <p className="text-sm text-slate-700"><NoteText text={lesson.structure['바꿔 말하기'] ?? ''} /></p>}
            <p className="text-xs text-slate-600">바꾼 표현의 뜻과 주어·동사의 위치를 확인하세요.</p>
          </details>
        </div>
      </section>

      <section aria-labelledby="lesson-pronunciation-heading" className="card space-y-3">
        <h2 id="lesson-pronunciation-heading" className="text-sm font-bold text-brand">발음 포인트</h2>
        <p className="text-sm text-slate-700">먼저 음성을 듣고, 아래 설명에 나온 부분을 따라 말한 뒤 다시 들어 보세요.</p>
        {practice?.pronunciationTargets.map((text, index) => audioExample(text, 'pronunciation-model', index, '발음 예문 듣기'))}
        <p className="text-sm leading-relaxed text-slate-700"><NoteText text={lesson.pronunciation} /></p>
      </section>
    </>
  );
}
