import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import type { Lesson, Vocab } from '../types/lesson';
import { lookupOtherLesson } from '../lib/dictionary';
import { createLexicon, findWord } from '../lib/wordLookup';
import Icon from './Icon';
import type { WordSelection } from './WordText';

type Reference = NonNullable<Awaited<ReturnType<typeof lookupOtherLesson>>>;
type Fallback = { status: 'loading' | 'missing' | 'error' } | { status: 'found'; reference: Reference };

export default function WordSheet({ lesson, selection, playing, onPlay, onClose }: {
  lesson: Lesson;
  selection: WordSelection;
  playing: boolean;
  onPlay: (text: string) => void;
  onClose: () => void;
}) {
  const { trigger } = selection;
  const context = 'text' in selection ? selection : null;
  const nativeDialog = typeof window.HTMLDialogElement?.prototype.showModal === 'function';
  const dialog = useRef<HTMLDialogElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const heading = useId();
  const [fallback, setFallback] = useState<Fallback>({ status: 'loading' });
  const lexicon = createLexicon(lesson.vocab.map((entry) => [entry.term, entry] as const));
  const local = 'entry' in selection ? selection.entry : findWord(lexicon, selection.text, selection.words, selection.index);

  useEffect(() => {
    const element = dialog.current;
    const root = nativeDialog ? null : document.getElementById('root');
    const wasHidden = root?.getAttribute('aria-hidden');
    const wasInert = root?.hasAttribute('inert');
    const previousOverflow = document.body.style.overflow;
    if (element) element.showModal();
    else {
      closeButton.current?.focus();
      root?.setAttribute('inert', '');
      root?.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = 'hidden';
    }
    closeButton.current?.focus();
    return () => {
      if (element) element.close();
      else {
        if (!wasInert) root?.removeAttribute('inert');
        if (wasHidden == null) root?.removeAttribute('aria-hidden');
        else root?.setAttribute('aria-hidden', wasHidden);
        document.body.style.overflow = previousOverflow;
      }
      if (trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [nativeDialog, trigger]);

  useEffect(() => {
    if (local || !context) return;
    let active = true;
    void lookupOtherLesson(context.text, context.words, context.index, lesson.id).then(
      (value) => { if (active) setFallback(value ? { status: 'found', reference: value } : { status: 'missing' }); },
      () => { if (active) setFallback({ status: 'error' }); },
    );
    return () => { active = false; };
  }, [local, context, lesson.id]);

  const reference = fallback.status === 'found' ? fallback.reference : undefined;
  const entry: Vocab | undefined = local ?? reference?.entry;
  const term = entry?.term ?? context?.words[context.index].text ?? '';
  const handleFallbackKeys = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') { event.preventDefault(); onClose(); }
    if (event.key !== 'Tab') return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('button, a[href]');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };
  const content = (
      <section className="absolute inset-x-0 bottom-0 mx-auto max-h-[80vh] max-w-xl space-y-3 overflow-auto overscroll-contain rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl supports-[height:100dvh]:max-h-[80dvh]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 id={heading} className="text-sm font-semibold text-brand">단어장</h2>
            <p lang="en" className="mt-1 break-words font-en text-2xl font-semibold text-slate-900">{term}</p>
            {entry && <p className="mt-1 text-sm text-slate-600">/{entry.ipa}/</p>}
          </div>
          <button ref={closeButton} type="button" onClick={onClose} className="shrink-0 rounded-full border border-slate-200 px-4 py-2 text-sm font-medium">닫기</button>
        </div>

        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white"
          onClick={() => onPlay(term)}
        >
          <Icon name={playing ? 'stop' : 'speaker'} size={16} />
          {playing ? '발음 멈추기' : '발음 듣기'}
        </button>

        {entry ? (
          <div className="space-y-2">
            {reference && (
              <div className="text-sm text-slate-600">
                <p>다른 과의 용례 · <Link to={`/lesson/${reference.id}`} onClick={onClose} className="font-medium text-brand underline">{reference.vol}권 {reference.no}과</Link></p>
                <p>현재 문장의 뜻과 다를 수 있어요.</p>
              </div>
            )}
            <p className="font-medium text-slate-900">{entry.meaning}</p>
            <div className="rounded-xl bg-slate-50 p-3">
              <p lang="en" className="font-en text-lg">{entry.example}</p>
              <p className="text-sm text-slate-600">{entry.translation}</p>
            </div>
          </div>
        ) : (
          <p role="status" className="text-sm text-slate-600">
            {fallback.status === 'loading' ? '단어장을 확인하고 있어요…' : fallback.status === 'error' ? '다른 과의 단어장을 불러오지 못했어요.' : '이 단어의 뜻은 아직 등록되지 않았어요.'}
          </p>
        )}
      </section>
  );

  return createPortal(nativeDialog ? (
    <dialog ref={dialog} aria-labelledby={heading} className="fixed inset-0 m-0 h-full max-h-none w-full max-w-none bg-transparent p-0 backdrop:bg-slate-950/50"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      {content}
    </dialog>
  ) : (
    <div role="dialog" aria-modal="true" aria-labelledby={heading} className="fixed inset-0 z-50 bg-slate-950/50"
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }} onKeyDown={handleFallbackKeys}>
      {content}
    </div>
  ),
    document.body,
  );
}
