import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { loadLesson, loadMeta } from '../lib/contentLoader';
import type { ExpressionKind } from '../lib/expressionSearch';
import { sentenceMarkId } from '../lib/sentenceMarks';
import { speakAsync, stopSpeak } from '../lib/tts';
import { useProgressStore } from '../stores/useProgressStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { Dialog, Lesson, LessonMeta, Turn } from '../types/lesson';
import Icon from '../components/Icon';
import LessonPracticeNotes, { NoteText } from '../components/LessonPracticeNotes';
import SentenceMarkButton from '../components/SentenceMarkButton';
import WordSheet from '../components/WordSheet';
import WordText, { type WordSelection } from '../components/WordText';

type Tab = 'dialog' | 'core' | 'vocab' | 'practice';
const TABS: [Tab, string][] = [['dialog', '대화'], ['core', '표현'], ['vocab', '단어'], ['practice', '연습']];
const EXPRESSION_TABS: Record<ExpressionKind, Tab> = { basic: 'dialog', applied: 'dialog', required: 'core', expanded: 'core', vocab: 'vocab', practice: 'practice' };
const DIALOG_KINDS = ['basic', 'applied'] as const;
const CORE_SECTIONS = [['required', '필수 표현'], ['expanded', '확장 표현']] as const;
const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-600'}`;
const LISTENING_STAGES: { label: string; showEn: boolean; showKo: boolean; shadow?: boolean; recall?: boolean }[] = [
  { label: '영어와 뜻 보기', showEn: true, showKo: true },
  { label: '소리만 듣기', showEn: false, showKo: false },
  { label: '영어를 보며 따라 말하기', showEn: true, showKo: false, shadow: true },
  { label: '한국어를 보고 영어 떠올리기', showEn: true, showKo: true, recall: true },
];
type ListeningGroup = Dialog['kind'] | 'core' | 'vocab';
type ListeningLine = { kind: 'basic' | 'applied' | 'required' | 'expanded' | 'vocab'; idx: number; text: string };
type Playback =
  | { kind: ListeningLine['kind']; idx: number; sequence: { group: ListeningGroup; stage: number | null; recalling: boolean; position: number; total: number } }
  | { kind: string; idx: number; sequence?: undefined };
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const LISTENING_NAMES: Record<ListeningGroup, string> = { basic: '기본 대화', applied: '응용 대화', core: '표현', vocab: '단어' };

function listeningLines(lesson: Lesson, group: ListeningGroup): ListeningLine[] {
  if (group === 'core') return CORE_SECTIONS.flatMap(([kind]) => lesson.core[kind].map((line, idx) => ({ kind, idx, text: line.text })));
  if (group === 'vocab') return lesson.vocab.map((word, idx) => ({ kind: 'vocab', idx, text: word.term }));
  const dialog = lesson.dialogs.find((entry) => entry.kind === group);
  return dialog?.turns.map((turn, idx) => ({ kind: group, idx, text: turn.en })) ?? [];
}

export default function LessonPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const focusMatch = /^(basic|applied|required|expanded|vocab|practice)-\d+$/.exec(params.get('focus') ?? '');
  const focus = focusMatch?.[0];
  const initialTab = focus ? EXPRESSION_TABS[focus.split('-')[0] as ExpressionKind] : 'dialog';
  const initialDialog = focus?.startsWith('applied-') ? 'applied' : 'basic';
  const [lesson, setLesson] = useState<Lesson | null | undefined>(undefined);
  const [meta, setMeta] = useState<LessonMeta[]>([]);
  const [tab, setTab] = useState<Tab>('dialog');
  const [dialogKind, setDialogKind] = useState<Dialog['kind']>(initialDialog);
  const [showAnswers, setShowAnswers] = useState(false);
  const [playing, setPlaying] = useState<Playback | null>(null);
  const [listeningDone, setListeningDone] = useState(false);
  const [word, setWord] = useState<WordSelection | null>(null);
  const token = useRef(0);
  const playbackBar = useRef<HTMLDivElement>(null);
  const settings = useSettingsStore();
  const isDone = useProgressStore((state) => !!state.done[id]);
  const markDone = useProgressStore((state) => state.markDone);
  const setLast = useProgressStore((state) => state.setLast);
  const activeStage = playing?.sequence?.stage;
  const stage = activeStage == null ? undefined : LISTENING_STAGES[activeStage];
  const recalling = playing?.sequence?.recalling;
  const showEnglish = stage ? stage.showEn && !recalling : settings.showEn;
  const showKorean = stage?.showKo ?? settings.showKo;
  const playingLine = playing?.sequence ? `lesson-entry-${playing.kind}-${playing.idx}` : null;

  useEffect(() => { void loadMeta().then(setMeta); }, []);
  useEffect(() => {
    let active = true;
    setLesson(undefined);
    setTab(initialTab);
    setDialogKind(initialDialog);
    setShowAnswers(false);
    setPlaying(null);
    setListeningDone(false);
    setWord(null);
    if (id) void loadLesson(id).then((l) => { if (active) { setLesson(l ?? null); if (l) setLast(l.id); } });
    return () => { active = false; stopSpeak(); token.current++; };
  }, [id, initialTab, initialDialog, setLast]);

  useEffect(() => {
    if (!focus || lesson?.id !== id || tab !== initialTab) return;
    const frame = requestAnimationFrame(() => {
      const item = document.getElementById(`lesson-entry-${focus}`);
      item?.focus({ preventScroll: true });
      item?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus, id, initialTab, lesson, tab, dialogKind]);

  useEffect(() => {
    if (!playingLine) return;
    const frame = requestAnimationFrame(() => {
      const line = document.getElementById(playingLine);
      const bar = playbackBar.current;
      if (!line || !bar) return;
      const top = (document.querySelector('[data-app-header]')?.getBoundingClientRect().bottom ?? 0) + 12;
      const bottom = bar.getBoundingClientRect().top - 12;
      const rect = line.getBoundingClientRect();
      if (rect.top >= top && rect.bottom <= bottom) return;
      const target = top + Math.max(0, (bottom - top - rect.height) / 2);
      window.scrollBy({ top: rect.top - target, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, [playingLine, activeStage, recalling]);

  const stopAll = () => {
    token.current++;
    stopSpeak();
    setPlaying(null);
    setListeningDone(false);
  };

  const playSequence = async (group: ListeningGroup, lines: ListeningLine[], guided = false) => {
    const previous = playing?.sequence;
    const stop = previous?.group === group && guided === (previous.stage !== null);
    stopAll();
    if (stop || !lines.length) return;
    const my = token.current;
    const stages = guided ? LISTENING_STAGES : [undefined];
    try {
      for (const [round, pass] of stages.entries()) {
        for (const [index, line] of lines.entries()) {
          if (my !== token.current) return;
          const current = { kind: line.kind, idx: line.idx };
          const sequence = { group, stage: guided ? round : null, recalling: !!pass?.recall, position: index + 1, total: lines.length };
          setPlaying({ ...current, sequence });
          if (pass?.recall) {
            await wait(Math.min(7000, 2600 + line.text.split(/\s+/).length * 250));
            if (my !== token.current) return;
            setPlaying({ ...current, sequence: { ...sequence, recalling: false } });
          }
          const started = Date.now();
          await speakAsync(line.text, settings.rate, settings.voiceUri);
          if (my !== token.current) return;
          await wait(pass?.shadow ? Math.max(1200, Date.now() - started) : 350);
        }
      }
      if (guided && my === token.current) setListeningDone(true);
    } finally {
      if (my === token.current) setPlaying(null);
    }
  };

  const playText = async (kind: string, idx: number, text: string) => {
    stopAll();
    const my = token.current;
    setPlaying({ kind, idx });
    await speakAsync(text, settings.rate, settings.voiceUri);
    if (my === token.current) setPlaying(null);
  };

  const { prev, next } = useMemo(() => {
    const i = meta.findIndex((m) => m.id === id);
    return { prev: i > 0 ? meta[i - 1] : undefined, next: i >= 0 ? meta[i + 1] : undefined };
  }, [meta, id]);

  if (lesson === undefined) return <main className="p-4">불러오는 중…</main>;
  if (lesson === null) return <main className="p-4">과를 찾을 수 없습니다. <Link to="/path" className="text-brand">목록으로</Link></main>;

  const dialog = lesson.dialogs.find((entry) => entry.kind === dialogKind);
  const listeningGroup = tab === 'dialog' ? dialogKind : tab === 'practice' ? null : tab;
  const lines = listeningGroup ? listeningLines(lesson, listeningGroup) : [];
  const sequencePlaying = listeningGroup !== null && playing?.sequence?.group === listeningGroup && playing.sequence.stage === null;
  const playCurrent = (guided = false) => { if (listeningGroup) void playSequence(listeningGroup, lines, guided); };
  const guidedControl = (
    <button type="button" disabled={!lines.length} className={chip(!!stage)} onClick={() => playCurrent(true)}>
      {stage ? '학습 듣기 멈추기' : `${LISTENING_STAGES.length}단계 학습 듣기`}
    </button>
  );
  const selectTab = (t: Tab) => { if (t !== tab) { stopAll(); setTab(t); } };
  const selectDialog = (kind: Dialog['kind']) => { if (kind !== dialogKind) { stopAll(); setDialogKind(kind); } };
  const moveDialogTab = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const next = event.key === 'Home' ? 'basic' : event.key === 'End' ? 'applied' : dialogKind === 'basic' ? 'applied' : 'basic';
    if (!lesson.dialogs.some((entry) => entry.kind === next)) return;
    event.preventDefault();
    selectDialog(next);
    document.getElementById(`dialog-tab-${next}`)?.focus();
  };
  const openWord = (selection: WordSelection) => { stopAll(); setWord(selection); };
  const closeWord = () => { stopAll(); setWord(null); };
  const location = (kind: ExpressionKind, index: number) => {
    const key = `${kind}-${index}`;
    return { id: `lesson-entry-${key}`, tabIndex: key === focus ? -1 : undefined, 'data-expression-match': key === focus || undefined };
  };

  return (
    <main className="p-4 pb-28 space-y-4">
      <Link to="/path" className="inline-flex items-center gap-1 text-sm text-slate-500"><Icon name="chevronLeft" size={16} /> 학습 경로</Link>

      <header>
        <p className="text-xs font-semibold text-brand">Vol.{lesson.vol} · {lesson.no}과</p>
        <h1 className="mt-1 text-xl font-bold">
          {lesson.titleKo} <span lang="en" className="font-en font-normal text-slate-500">· {lesson.titleEn}</span>
        </h1>
        <p className="mt-1 text-xs text-slate-500">Level {lesson.level}</p>
        {lesson.goals['자료 성격'] && <p className="mt-2 text-sm text-slate-600">{lesson.goals['자료 성격']}</p>}
      </header>

      <div className="flex flex-wrap gap-2">
        <Link to={`/daily?id=${lesson.id}`} className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-sm font-semibold text-white">
          <Icon name="timer" size={14} /> 10분 데일리
        </Link>
        <Link to={`/mastery?id=${lesson.id}`} className="inline-flex items-center gap-1.5 rounded-full border border-brand px-3 py-1.5 text-sm font-semibold text-brand">
          <Icon name="target" size={14} /> 심화 학습
        </Link>
        {listeningGroup && (
          <button type="button" onClick={() => playCurrent()} className={chip(sequencePlaying)} aria-pressed={sequencePlaying} disabled={!lines.length}>
            <span className="inline-flex items-center gap-1"><Icon name={sequencePlaying ? 'stop' : 'play'} size={14} /> {LISTENING_NAMES[listeningGroup]} 듣기</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => { if (!isDone) markDone(lesson.id); }}
          className={`ml-auto rounded-full px-3 py-1.5 text-sm font-semibold ${isDone ? 'bg-green-100 text-green-800' : 'border border-brand text-brand'}`}
        >
          {isDone ? '완료됨' : '학습 완료'}
        </button>
      </div>

      <div role="tablist" aria-label="학습 영역" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200">
        {TABS.map(([k, label]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => selectTab(k)}
            className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold ${tab === k ? 'border-brand text-brand' : 'border-transparent text-slate-500'}`}>
            {label}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!!stage} aria-pressed={showEnglish} className={chip(showEnglish)} onClick={() => settings.toggle('showEn')}>영어</button>
        <button type="button" disabled={!!stage} aria-pressed={showKorean} className={chip(showKorean)} onClick={() => settings.toggle('showKo')}>한글</button>
        <button type="button" aria-pressed={settings.showChunks} className={chip(settings.showChunks)} onClick={() => settings.toggle('showChunks')}>의미단위</button>
        {playing && !playing.sequence && <span className="self-center text-xs text-slate-500">재생 중</span>}
      </div>
      {!stage && settings.showEn && (tab === 'dialog' || tab === 'core' || tab === 'vocab') && (
        <p className="text-xs text-slate-600">영어 단어를 누르면 뜻과 발음을 볼 수 있어요.</p>
      )}
      {!stage && (tab === 'dialog' || tab === 'core') && (
        <p className="text-xs text-slate-600">이해도 표시를 누르면 ✓ 이해했어요, ? 헷갈려요, ! 다시 볼래요 순서로 바뀌어요. !에서 한 번 더 누르면 표시가 지워져요. <Link to="/review#sentence-marks-heading" className="font-semibold text-brand underline">표시한 문장 보기</Link></p>
      )}

      {tab === 'dialog' && (
        <div className="space-y-4">
          <section className="card">
            <h2 className="text-sm font-bold text-brand">학습 목표</h2>
            <p className="mt-1 text-sm text-slate-700">{lesson.goals['말하기 목표']}</p>
            <p className="mt-1 text-xs text-slate-500">{lesson.goals['핵심 문법']}</p>
          </section>
          <div role="tablist" aria-label="대화 유형" className="flex gap-2">
            {DIALOG_KINDS.map((kind) => (
              <button key={kind} type="button" role="tab" id={`dialog-tab-${kind}`} aria-selected={kind === dialogKind}
                aria-controls={`dialog-panel-${kind}`} disabled={!lesson.dialogs.some((entry) => entry.kind === kind)}
                tabIndex={kind === dialogKind ? 0 : -1} className={chip(kind === dialogKind)} onClick={() => selectDialog(kind)} onKeyDown={moveDialogTab}>
                {LISTENING_NAMES[kind]}
              </button>
            ))}
          </div>
          {dialog && (
            <section key={dialogKind} role="tabpanel" id={`dialog-panel-${dialogKind}`} aria-labelledby={`dialog-tab-${dialogKind}`} className="space-y-2">
              {guidedControl}
              {!stage && dialog.context && <p className="rounded-lg bg-brand-50 p-2 text-sm text-slate-700"><NoteText text={dialog.context} /></p>}
              {dialog.turns.map((t, i) => {
                const current = playing?.kind === dialogKind && playing.idx === i;
                const showEn = showEnglish && (!stage?.recall || current);
                return (
                  <DialogueLine key={i} turn={t} markId={sentenceMarkId(lesson.id, dialogKind, t.en)} playing={current} showEn={showEn} showKo={showKorean} showChunks={settings.showChunks} onPlay={() => void playText(dialogKind, i, t.en)} onWord={openWord} location={location(dialogKind, i)} />
                );
              })}
              {!stage && dialog.usage && (
                <details className="card text-sm text-slate-700">
                  <summary className="cursor-pointer font-semibold text-brand">대화에서 표현 쓰는 법</summary>
                  <p className="mt-2 leading-relaxed"><NoteText text={dialog.usage} /></p>
                </details>
              )}
            </section>
          )}
          {DIALOG_KINDS.filter((kind) => kind !== dialogKind).map((kind) => (
            <section key={kind} role="tabpanel" id={`dialog-panel-${kind}`} aria-labelledby={`dialog-tab-${kind}`} hidden />
          ))}
        </div>
      )}

      {tab === 'core' && (
        <div className="space-y-4">
          {guidedControl}
          {CORE_SECTIONS.map(([kind, title]) => (
            <section key={kind} className="space-y-2">
              <h2 className="text-sm font-bold text-brand">{title}</h2>
              {lesson.core[kind].map((c, i) => {
                const current = playing?.kind === kind && playing.idx === i;
                return (
                  <div key={i} {...location(kind, i)} aria-current={current || undefined} className={`card !p-3 ${current ? 'ring-2 ring-brand' : ''}`}>
                    <div className="flex items-start gap-2">
                      <div className="flex flex-col gap-1">
                        <button type="button" aria-label="듣기" onClick={() => void playText(kind, i, c.text)} className="grid h-8 w-8 place-items-center rounded-full bg-brand text-white"><Icon name="speaker" size={14} /></button>
                        <SentenceMarkButton markId={sentenceMarkId(lesson.id, kind, c.text)} />
                      </div>
                      <div>
                        {showEnglish && (!stage?.recall || current) && <WordText text={settings.showChunks ? c.chunks.join(' / ') : c.text} className="font-en text-lg leading-snug" onSelect={openWord} />}
                        {showKorean && <p className="text-sm text-slate-600">{c.ko}</p>}
                      </div>
                    </div>
                  </div>
                );
              })}
            </section>
          ))}
          {!stage && <LessonPracticeNotes lesson={lesson} playing={playing} onWord={openWord}
            onListen={(kind, index, text) => { if (playing?.kind === kind && playing.idx === index) stopAll(); else void playText(kind, index, text); }} />}
        </div>
      )}

      {tab === 'vocab' && (
        <div className="space-y-3">
          {guidedControl}
          <ul className="space-y-2" aria-label="이 과의 단어와 표현">
            {lesson.vocab.map((v, i) => {
              const playingExample = playing?.kind === 'vocab-example' && playing.idx === i;
              const current = playing?.kind === 'vocab' && playing.idx === i;
              const showTerm = showEnglish && (!stage?.recall || current);
              return (
                <li key={i} {...location('vocab', i)} aria-current={current || playingExample || undefined} className={`card !p-3 ${current || playingExample ? 'ring-2 ring-brand' : ''}`}>
                  <div className="flex items-start gap-2">
                    <button type="button" aria-label="듣기" onClick={() => void playText('vocab', i, v.term)} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-brand text-white"><Icon name="speaker" size={14} /></button>
                    <div className="min-w-0">
                      {showTerm && <p className="font-en text-lg font-semibold"><button lang="en" type="button" aria-haspopup="dialog" className="cursor-pointer rounded-sm text-left hover:bg-brand-50 hover:underline focus-visible:bg-brand-50" onClick={(event) => openWord({ entry: v, trigger: event.currentTarget })}>{v.term}</button> <span className="font-sans text-xs text-slate-500">/{v.ipa}/</span></p>}
                      {showKorean && <p className="text-sm text-slate-700">{v.meaning}</p>}
                      {!stage && (
                        <>
                          {showEnglish && <WordText text={v.example} className="mt-1 text-sm text-slate-800" onSelect={openWord} />}
                          {showKorean && <p className="text-xs text-slate-500">{v.translation}</p>}
                          <button type="button" onClick={() => { if (playingExample) stopAll(); else void playText('vocab-example', i, v.example); }} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand">
                            <Icon name="speaker" size={13} /> {playingExample ? '예문 재생 멈추기' : '예문 듣기'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {tab === 'practice' && (
        <div className="space-y-4">
          <section className="card space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-brand">복습</h2>
              <button type="button" className="text-xs text-brand underline" onClick={() => setShowAnswers((v) => !v)}>{showAnswers ? '정답 숨기기' : '정답 보기'}</button>
            </div>
            {lesson.review.questions.map((q) => (
              <div key={q.no}>
                <p className="text-sm font-medium">{q.no}. {q.prompt}</p>
                {q.choices.length > 0 && <ul className="mt-1 space-y-1 text-sm text-slate-600">{q.choices.map((c) => <li key={c.key}>{c.key}. {c.text}</li>)}</ul>}
              </div>
            ))}
            {showAnswers && <div className="rounded-xl bg-brand-50 p-3 text-sm text-slate-800">{lesson.review.answers.map((a, i) => <p key={i}>{a}</p>)}</div>}
          </section>

          <section className="space-y-2">
            <h2 className="text-sm font-bold text-brand">듣고 답하기</h2>
            {lesson.roleplays.map((r, i) => {
              const isPlaying = playing?.kind === 'roleplay' && playing.idx === i;
              const playingExample = playing?.kind === 'roleplay-example' && playing.idx === i;
              return (
                <article key={i} {...location('practice', i)} className="card space-y-2">
                  <h3 className="font-semibold">{r.title}</h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      className={`${chip(isPlaying)} inline-flex items-center gap-1`}
                      onClick={() => { if (isPlaying) stopAll(); else void playText('roleplay', i, r.partner); }}
                    >
                      <Icon name={isPlaying ? 'stop' : 'speaker'} size={14} />
                      {isPlaying ? '상대 음성 멈추기' : '상대 음성 듣기'}
                    </button>
                  </div>
                  <details className="text-sm">
                    <summary className="cursor-pointer font-semibold text-brand">상대 대사 보기</summary>
                    <WordText text={r.partner} className="mt-1 text-slate-800" onSelect={openWord} />
                  </details>
                  <p className="text-sm"><span className="text-xs text-slate-500">힌트 </span>{r.hint}</p>
                  <details className="rounded-lg bg-brand-50 p-2 text-sm" onToggle={(event) => { if (!event.currentTarget.open && playingExample) stopAll(); }}>
                    <summary className="cursor-pointer font-semibold text-brand">말해 본 뒤 예시 답변 보기</summary>
                    <WordText text={r.example} className="mt-2" onSelect={openWord} />
                    <button type="button" className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-brand"
                      onClick={() => { if (playingExample) stopAll(); else void playText('roleplay-example', i, r.example); }}>
                      <Icon name={playingExample ? 'stop' : 'speaker'} size={13} /> {playingExample ? '예시 답변 재생 멈추기' : '예시 답변 듣기'}
                    </button>
                    <p className="mt-2 text-xs text-slate-600">확인 · {r.check}</p>
                  </details>
                </article>
              );
            })}
          </section>
        </div>
      )}

      <nav className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
        {prev ? <Link to={`/lesson/${prev.id}`} className="rounded-full border border-slate-200 px-4 py-2 text-sm">← 이전</Link> : <span />}
        <Link to="/path" className="text-sm text-slate-500 underline">목차</Link>
        {next ? <Link to={`/lesson/${next.id}`} className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white">다음 →</Link> : <span />}
      </nav>
      {(playing?.sequence || listeningDone) && (
        <div ref={playbackBar} role="region" aria-label="재생 진행" className="fixed inset-x-0 bottom-[calc(3.75rem+env(safe-area-inset-bottom))] z-20 mx-auto max-w-xl px-4">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-brand bg-white p-2 shadow">
            <p role="status" className="min-w-0 text-sm text-brand">
              {playing?.sequence ? (
                <>
                  {stage && activeStage != null ? `${activeStage + 1}/${LISTENING_STAGES.length}단계 · ${stage.label}` : `${LISTENING_NAMES[playing.sequence.group]} 재생 중`}
                  <span className="block text-xs text-slate-600">{playing.sequence.position}/{playing.sequence.total}{playing.sequence.group === 'vocab' ? '단어' : '문장'}</span>
                </>
              ) : `${LISTENING_STAGES.length}단계 학습 듣기를 마쳤어요.`}
            </p>
            <button type="button" onClick={stopAll} className="shrink-0 rounded-full px-3 py-2 text-sm font-semibold text-brand">{listeningDone ? '확인' : '재생 멈추기'}</button>
          </div>
        </div>
      )}
      {word && (
        <WordSheet
          lesson={lesson}
          selection={word}
          playing={playing?.kind === 'word'}
          onPlay={(text) => { if (playing?.kind === 'word') stopAll(); else void playText('word', 0, text); }}
          onClose={closeWord}
        />
      )}
    </main>
  );
}

function DialogueLine({ turn, markId, playing, showEn, showKo, showChunks, onPlay, onWord, location }: {
  turn: Turn;
  markId: string;
  playing: boolean;
  showEn: boolean;
  showKo: boolean;
  showChunks: boolean;
  onPlay: () => void;
  onWord: (selection: WordSelection) => void;
  location: { id: string; tabIndex: number | undefined; 'data-expression-match': boolean | undefined };
}) {
  return (
    <div {...location} aria-current={playing || undefined} className={`rounded-xl border p-3 ${playing ? 'border-brand bg-brand-50' : 'border-slate-200 bg-white'}`}>
      <div className="flex items-start gap-2">
        <div className="flex flex-col gap-1">
          <button type="button" aria-label="듣기" onClick={onPlay} className="grid h-8 w-8 place-items-center rounded-full bg-brand text-white"><Icon name="speaker" size={14} /></button>
          <SentenceMarkButton markId={markId} />
        </div>
        <div className="min-w-0">
          <p className="text-xs text-slate-500">{turn.speaker}</p>
          {showEn && <WordText text={turn.chunks.join(showChunks ? ' / ' : ' ')} className="font-en text-lg leading-snug" onSelect={onWord} />}
          {showKo && <p className="text-sm text-slate-600">{turn.ko}</p>}
        </div>
      </div>
    </div>
  );
}
