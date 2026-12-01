import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { onPlaybackExit, playbackDelay } from '../lib/playbackLifecycle';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { loadLesson, loadMeta, loadVocabularyGroups } from '../lib/contentLoader';
import { lessonDialogues } from '../lib/lessonDialogues';
import { LESSON_TABS, parseLessonTab, type LessonTab } from '../lib/listeningTargets';
import type { ExpressionKind } from '../lib/expressionSearch';
import { usePlaybackFollow } from '../hooks/usePlaybackFollow';
import { sentenceMarkId } from '../lib/sentenceMarks';
import { speakAsync, speakKorean, stopSpeak } from '../lib/tts';
import { useProgressStore } from '../stores/useProgressStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { Lesson, LessonMeta, Turn, Vocab, VocabularyGroup } from '../types/lesson';
import Icon from '../components/Icon';
import SentenceMarkButton from '../components/SentenceMarkButton';
import WordSheet from '../components/WordSheet';
import WordText, { type WordSelection } from '../components/WordText';

type Tab = LessonTab;
const TABS = LESSON_TABS.map(([key]) => key);
const TAB_NAMES = Object.fromEntries(LESSON_TABS) as Record<Tab, string>;
const chip = (on: boolean, padding = 'px-3') => `rounded-full border ${padding} py-1.5 text-sm font-semibold ${on ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-600'}`;
const LISTENING_STAGES: { label: string; showEn: boolean; showKo: boolean; shadow?: boolean; recall?: boolean }[] = [
  { label: '영어와 뜻 보기', showEn: true, showKo: true },
  { label: '소리만 듣기', showEn: false, showKo: false },
  { label: '영어를 보며 따라 말하기', showEn: true, showKo: false, shadow: true },
  { label: '한국어를 보고 영어 떠올리기', showEn: true, showKo: true, recall: true },
];
type ListeningLine = { kind: 'basic' | 'applied' | 'required' | 'expanded' | 'vocab' | 'memory'; idx: number; text: string; translation: string };
type Playback =
  | { kind: ListeningLine['kind']; idx: number; sequence: { group: Tab; stage: number | null; recalling: boolean; position: number; total: number } }
  | { kind: string; idx: number; text: string; sequence?: undefined };

function listeningLines(dialogues: ReturnType<typeof lessonDialogues>, group: Tab, vocabulary: Vocab[]): ListeningLine[] {
  if (group === 'vocab' || group === 'memory') return vocabulary.map((word, idx) => ({ kind: group, idx, text: word.term, translation: word.meaning }));
  const lines: ListeningLine[] = (dialogues[group]?.turns ?? []).map((turn, idx) => ({ kind: group, idx, text: turn.en, translation: turn.ko }));
  if (group === 'basic') lines.push(...dialogues.extra.map((line) => ({ kind: line.kind, idx: line.index, text: line.text, translation: line.ko })));
  return lines;
}

export default function LessonPage() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const focusMatch = /^(basic|applied|required|expanded|vocab|practice)-\d+$/.exec(params.get('focus') ?? '');
  const [lesson, setLesson] = useState<Lesson | null | undefined>(undefined);
  const dialogues = useMemo(() => lesson?.id === id ? lessonDialogues(lesson) : undefined, [id, lesson]);
  const placement = focusMatch && dialogues?.placements.get(focusMatch[0]);
  const focus = placement?.key ?? focusMatch?.[0];
  const initialTab = placement?.tab ?? parseLessonTab(focusMatch?.[1] ?? params.get('tab'));
  const [meta, setMeta] = useState<LessonMeta[]>([]);
  const [tab, setTab] = useState<Tab>(initialTab);
  const [loadedGroups, setLoadedGroups] = useState<{ id: string; groups: VocabularyGroup[] } | null>(null);
  const [playing, setPlaying] = useState<Playback | null>(null);
  const [listeningDone, setListeningDone] = useState<'guided' | 'once' | null>(null);
  const [koreanUnavailable, setKoreanUnavailable] = useState(false);
  const [word, setWord] = useState<WordSelection | null>(null);
  const session = useRef<AbortController | null>(null);
  const checkpoint = useRef<{ group: Tab; guided: boolean; round: number; index: number } | null>(null);
  const cancel = useCallback(() => {
    session.current?.abort();
    session.current = null;
    stopSpeak();
  }, []);
  useEffect(() => onPlaybackExit(() => {
    if (!session.current) return;
    cancel();
    setPlaying(null);
  }), [cancel]);
  const settings = useSettingsStore();
  const setLast = useProgressStore((state) => state.setLast);
  const activeStage = playing?.sequence?.stage;
  const stage = activeStage == null ? undefined : LISTENING_STAGES[activeStage];
  const recalling = playing?.sequence?.recalling;
  const showEnglish = stage ? stage.showEn && !recalling : settings.showEn;
  const showKorean = stage?.showKo ?? settings.showKo;
  const playbackKey = playing?.sequence ? `${playing.kind}-${playing.idx}` : '';
  const follow = usePlaybackFollow(playbackKey, `${id}:${tab}`, !!lesson);
  useEffect(() => { if (listeningDone) window.scrollTo({ top: 0, behavior: 'instant' }); }, [listeningDone]);

  useEffect(() => { void loadMeta().then(setMeta); }, []);
  const loaded = loadedGroups?.id === id;
  const memoryGroups = loaded ? loadedGroups.groups : [];
  useEffect(() => {
    if (tab !== 'memory' || !id || loaded) return;
    let active = true;
    void loadVocabularyGroups(id).then(
      (groups) => { if (active) setLoadedGroups({ id, groups }); },
      () => { if (active) setLoadedGroups({ id, groups: [] }); },
    );
    return () => { active = false; };
  }, [tab, id, loaded]);
  useEffect(() => {
    let active = true;
    setLesson(undefined);
    if (id) void loadLesson(id).then((l) => { if (active) { setLesson(l ?? null); if (l) setLast(l.id); } });
    return () => { active = false; };
  }, [id, setLast]);
  useEffect(() => {
    setTab(initialTab);
    setPlaying(null);
    setListeningDone(null);
    setKoreanUnavailable(false);
    setWord(null);
    return () => { checkpoint.current = null; cancel(); };
  }, [id, focus, initialTab, cancel]);

  useEffect(() => {
    if (!focus || lesson?.id !== id || tab !== initialTab) return;
    const frame = requestAnimationFrame(() => {
      const item = document.getElementById(`lesson-entry-${focus}`);
      item?.focus({ preventScroll: true });
      item?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus, id, initialTab, lesson, tab]);

  const stopAll = () => {
    checkpoint.current = null;
    cancel();
    setPlaying(null);
    setListeningDone(null);
    setKoreanUnavailable(false);
  };

  const playSequence = async (group: Tab, lines: ListeningLine[], guided = false) => {
    const previous = playing?.sequence;
    const stop = previous?.group === group && guided === (previous.stage !== null);
    const saved = checkpoint.current;
    stopAll();
    if (document.hidden || stop || !lines.length) return;
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    const run = saved?.group === group && saved.guided === guided ? saved : { group, guided, round: 0, index: 0 };
    checkpoint.current = run;
    const stages = guided ? LISTENING_STAGES : [undefined];
    const readKorean = !guided && settings.readKoreanInLessons;
    try {
      for (let round = run.round; round < stages.length; round++) {
        const pass = stages[round];
        for (let index = round === run.round ? run.index : 0; index < lines.length; index++) {
          const line = lines[index];
          run.round = round;
          run.index = index;
          if (signal.aborted) return;
          const current = { kind: line.kind, idx: line.idx };
          const sequence = { group, stage: guided ? round : null, recalling: !!pass?.recall, position: index + 1, total: lines.length };
          setPlaying({ ...current, sequence });
          if (pass?.recall) {
            await playbackDelay(Math.min(7000, 2600 + line.text.split(/\s+/).length * 250), signal);
            if (signal.aborted) return;
            setPlaying({ ...current, sequence: { ...sequence, recalling: false } });
          }
          const started = Date.now();
          const koFirst = !!readKorean && !!line.translation && settings.koOrder === 'before';
          if (koFirst) {
            const played = await speakKorean(line.translation);
            if (signal.aborted) return;
            setKoreanUnavailable(!played);
            await playbackDelay(250, signal);
            if (signal.aborted) return;
          }
          await speakAsync(line.text, settings.rate, settings.voiceUri);
          if (signal.aborted) return;
          if (readKorean && line.translation && !koFirst) {
            await playbackDelay(250, signal);
            if (signal.aborted) return;
            const played = await speakKorean(line.translation);
            if (signal.aborted) return;
            setKoreanUnavailable(!played);
          }
          await playbackDelay(pass?.shadow ? Math.max(1200, Date.now() - started) : 350, signal);
        }
      }
      if (!signal.aborted) setListeningDone(guided ? 'guided' : 'once');
    } finally {
      if (!signal.aborted) { session.current = null; checkpoint.current = null; setPlaying(null); }
    }
  };

  const playText = async (kind: string, idx: number, text: string) => {
    stopAll();
    if (document.hidden) return;
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    setPlaying({ kind, idx, text });
    await speakAsync(text, settings.rate, settings.voiceUri);
    if (!signal.aborted) { session.current = null; setPlaying(null); }
  };

  const { prev, next } = useMemo(() => {
    const i = meta.findIndex((m) => m.id === id);
    return { prev: i > 0 ? meta[i - 1] : undefined, next: i >= 0 ? meta[i + 1] : undefined };
  }, [meta, id]);


  if (focus?.startsWith('practice-')) return <Navigate to={`/study?id=${encodeURIComponent(id)}`} replace />;
  if (lesson === undefined) return <main className="p-4">불러오는 중…</main>;
  if (lesson === null) return <main className="p-4">과를 찾을 수 없습니다. <Link to="/path" className="text-brand">목록으로</Link></main>;

  const dialog = tab === 'basic' || tab === 'applied' ? dialogues?.[tab] : undefined;
  const extra = tab === 'basic' ? dialogues?.extra ?? [] : [];
  const isVocabulary = tab === 'vocab' || tab === 'memory';
  const vocabulary = tab === 'memory' ? memoryGroups.flatMap((group) => group.words) : lesson.vocab;
  const lines = dialogues ? listeningLines(dialogues, tab, vocabulary) : [];
  const sequencePlaying = playing?.sequence?.group === tab && playing.sequence.stage === null;
  const playCurrent = (guided = false) => { void playSequence(tab, lines, guided); };
  const selectTab = (t: Tab) => { if (t !== tab) { stopAll(); setTab(t); } };
  const moveTab = (event: KeyboardEvent<HTMLButtonElement>) => {
    const current = TABS.indexOf(tab);
    let index: number;
    switch (event.key) {
      case 'ArrowLeft': index = (current + TABS.length - 1) % TABS.length; break;
      case 'ArrowRight': index = (current + 1) % TABS.length; break;
      case 'Home': index = 0; break;
      case 'End': index = TABS.length - 1; break;
      default: return;
    }
    event.preventDefault();
    const nextTab = TABS[index];
    selectTab(nextTab);
    document.getElementById(`lesson-tab-${nextTab}`)?.focus();
  };
  const panelProps = { role: 'tabpanel', id: `lesson-panel-${tab}`, 'aria-labelledby': `lesson-tab-${tab}` };
  const openWord = (selection: WordSelection) => { stopAll(); setWord(selection); };
  const closeWord = () => { stopAll(); setWord(null); };
  const location = (kind: ExpressionKind | 'memory', index: number) => {
    const key = `${kind}-${index}`;
    return { id: `lesson-entry-${key}`, tabIndex: key === focus ? -1 : undefined, 'data-expression-match': key === focus || undefined, 'data-playback-line': key };
  };

  const renderVocabulary = (words: Vocab[], start: number, label: string) => (
      <ul className="space-y-2" aria-label={label}>
        {words.map((v, row) => {
          const i = start + row;
          const kind = tab === 'memory' ? 'memory' : 'vocab';
          const playingExample = playing?.kind === 'vocab-example' && playing.idx === i;
          const current = playing?.kind === tab && playing.idx === i;
          const showTerm = showEnglish && (!stage?.recall || current);
          return (
            <li key={i} {...location(kind, i)} aria-current={current || playingExample || undefined} className={`card !p-3 ${current || playingExample ? 'ring-2 ring-brand' : ''}`}>
              <div className="flex items-start gap-2">
                <button type="button" aria-label="듣기" onClick={() => void playText(tab, i, v.term)} className="grid h-8 w-8 flex-none place-items-center rounded-full bg-brand text-white"><Icon name="speaker" size={14} /></button>
                <div className="min-w-0">
                  {showTerm && <p className="font-en text-lg font-semibold"><button lang="en" type="button" aria-haspopup="dialog" className="cursor-pointer rounded-sm text-left hover:bg-brand-50 hover:underline focus-visible:bg-brand-50" onClick={(event) => openWord({ entry: v, trigger: event.currentTarget })}>{v.term}</button> {settings.showIpa && v.ipa && <span className="font-sans text-xs text-slate-500">/{v.ipa}/</span>} {v.pos && <span className="font-sans text-xs text-slate-500">{v.pos}</span>}</p>}
                  {showKorean && <p className="text-sm text-slate-700">{v.meaning}</p>}
                  {!stage && v.example && (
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
  );

  return (
    <main ref={follow.readingRef} className="p-4 pb-28 space-y-4">
      <Link to="/path" className="inline-flex items-center gap-1 text-sm text-slate-500"><Icon name="chevronLeft" size={16} /> 학습 경로</Link>

      <header>
        <p className="text-xs font-semibold text-brand">Vol.{lesson.vol} · {lesson.no}과</p>
        <h1 className="mt-1 text-xl font-bold">
          {lesson.titleKo} <span lang="en" className="font-en font-normal text-slate-500">· {lesson.titleEn}</span>
        </h1>
        <p className="mt-1 text-xs text-slate-500">Level {lesson.level}</p>
        {lesson.goals['자료 성격'] && <p className="mt-2 text-sm text-slate-600">{lesson.goals['자료 성격']}</p>}
      </header>

      <div ref={follow.controlsRef} role="group" aria-label="학습 도구" className="sticky z-20 flex flex-wrap items-center gap-2 bg-paper py-1">
        <Link to={`/daily?id=${lesson.id}`} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-brand bg-brand px-2 py-1.5 text-sm font-semibold text-white">
          <Icon name="timer" size={14} /> 10분 데일리
        </Link>
        <Link to={`/mastery?id=${lesson.id}`} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-brand px-2 py-1.5 text-sm font-semibold text-brand">
          <Icon name="target" size={14} /> 심화 학습
        </Link>
        <button type="button" onClick={() => playCurrent(true)} className={`${chip(!!stage, 'px-2')} whitespace-nowrap`} aria-pressed={!!stage} disabled={!lines.length}>
          {stage ? '학습 듣기 멈추기' : `${TAB_NAMES[tab]} ${LISTENING_STAGES.length}단계 학습 듣기`}
        </button>
        <button type="button" onClick={() => playCurrent()} className={`${chip(sequencePlaying, 'px-2')} whitespace-nowrap`} aria-pressed={sequencePlaying} disabled={!lines.length}>
          <span className="inline-flex items-center gap-1"><Icon name={sequencePlaying ? 'stop' : 'play'} size={14} /> {sequencePlaying ? '멈추기' : `${TAB_NAMES[tab]} 전체 듣기`}</span>
        </button>
        {playing?.sequence && (
          <span role="status" className="basis-full rounded-lg border border-brand bg-white px-3 py-1.5 text-xs text-brand">
            {stage && activeStage != null ? `${activeStage + 1}/${LISTENING_STAGES.length}단계 · ${stage.label} · ` : '재생 중 '}
            {playing.sequence.position}/{playing.sequence.total}{tab === 'memory' ? '항목' : isVocabulary ? '단어' : '문장'}
          </span>
        )}
      </div>
      {listeningDone === 'guided' && <p role="status" className="text-sm text-brand">{LISTENING_STAGES.length}단계 학습 듣기를 마쳤어요. 기존 표시 설정으로 돌아왔어요.</p>}
      {koreanUnavailable && (
        <p role="status" className="text-xs text-slate-600">한국어 음성을 재생할 수 없어 영어로 이어서 듣고 있어요. <Link to="/settings#korean-voice-settings" className="font-semibold text-brand underline">한국어 음성 확인</Link></p>
      )}

      <div role="tablist" aria-label="학습 영역" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-slate-200">
        {TABS.map((kind) => (
          <button key={kind} type="button" role="tab" id={`lesson-tab-${kind}`} aria-controls={`lesson-panel-${kind}`} aria-selected={tab === kind}
            tabIndex={tab === kind ? 0 : -1} onClick={() => selectTab(kind)} onKeyDown={moveTab}
            className={`-mb-px min-h-10 flex-1 whitespace-nowrap border-b-2 px-1 py-2 text-xs font-semibold min-[480px]:px-2 min-[480px]:text-sm ${tab === kind ? 'border-brand text-brand' : 'border-transparent text-slate-600'}`}>
            {TAB_NAMES[kind]}
          </button>
        ))}
      </div>
      {TABS.filter((kind) => kind !== tab).map((kind) => (
        <div key={kind} role="tabpanel" id={`lesson-panel-${kind}`} aria-labelledby={`lesson-tab-${kind}`} hidden />
      ))}

      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!!stage} aria-pressed={showEnglish} className={chip(showEnglish)} onClick={() => settings.toggle('showEn')}>영어</button>
        <button type="button" disabled={!!stage} aria-pressed={showKorean} className={chip(showKorean)} onClick={() => settings.toggle('showKo')}>한글</button>
        {!isVocabulary && <button type="button" aria-pressed={settings.showChunks} className={chip(settings.showChunks)} onClick={() => settings.toggle('showChunks')}>의미단위</button>}
        {playing && !playing.sequence && <span className="self-center text-xs text-slate-500">재생 중</span>}
      </div>
      {!stage && settings.showEn && (
        <p className="text-xs text-slate-600">영어 단어를 누르면 뜻과 발음을 볼 수 있어요.</p>
      )}
      {!stage && (dialog || extra.length > 0) && (
        <p className="text-xs text-slate-600">이해도 표시를 누르면 ✓ 이해했어요, ? 헷갈려요, ! 다시 볼래요 순서로 바뀌어요. !에서 한 번 더 누르면 표시가 지워져요. <Link to="/review#sentence-marks-heading" className="font-semibold text-brand underline">표시한 문장 보기</Link></p>
      )}

      {!isVocabulary && (
        <div {...panelProps} className="space-y-4">
          <section className="card">
            <h2 className="text-sm font-bold text-brand">학습 목표</h2>
            <p className="mt-1 text-sm text-slate-700">{lesson.goals['말하기 목표']}</p>
            {lesson.goals['상황 검색어'] && <p className="mt-1 text-xs text-slate-500">상황 · {lesson.goals['상황 검색어']}</p>}
            <p className="mt-1 text-xs text-slate-500">{lesson.goals['핵심 문법']}</p>
          </section>
          <div key={tab} className="space-y-2">
            {!stage && dialog?.context && <p className="rounded-lg bg-brand-50 p-2 text-sm text-slate-700"><DialogText text={dialog.context} /></p>}
            {dialog?.turns.map((t, i) => {
              const current = playing?.kind === dialog.kind && playing.idx === i;
              const showEn = showEnglish && (!stage?.recall || current);
              return (
                <DialogueLine key={i} turn={t} markId={sentenceMarkId(lesson.id, dialog.kind, t.en)} playing={current} showEn={showEn} showKo={showKorean} showChunks={settings.showChunks} onPlay={() => void playText(dialog.kind, i, t.en)} onWord={openWord} location={location(dialog.kind, i)} />
              );
            })}
            {!stage && dialog?.usage && (
              <details className="card text-sm text-slate-700">
                <summary className="cursor-pointer font-semibold text-brand">대화에서 표현 쓰는 법</summary>
                <p className="mt-2 leading-relaxed"><DialogText text={dialog.usage} /></p>
              </details>
            )}
          </div>
          {!dialog && !extra.length && <p className="text-sm text-slate-500">대화가 아직 없어요.</p>}
          {extra.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-sm font-bold text-brand">기본 대화 추가 표현</h2>
              {extra.map((c) => {
                const { kind, index: i } = c;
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
          )}
        </div>
      )}

      {!isVocabulary && tab === 'basic' && lesson.studyPractice && (
        <details className="card text-sm text-slate-700">
          <summary className="cursor-pointer font-semibold text-brand">추가 연습 · 문장 구조와 발음</summary>
          <div className="mt-2 space-y-1">
            <p>모범 · {lesson.studyPractice.model}</p>
            {lesson.studyPractice.answers.map((a, i) => <p key={i} className="text-slate-700">· {a}</p>)}
            <p className="text-xs text-slate-500">발음 대상 · {lesson.studyPractice.pronunciationTargets.join(' · ')}</p>
          </div>
        </details>
      )}
      {!isVocabulary && tab === 'applied' && lesson.roleplays.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm font-bold text-brand">미니 역할극</h2>
          {lesson.roleplays.map((r, i) => (
            <details key={i} className="card text-sm">
              <summary className="cursor-pointer font-semibold text-brand">{r.title}</summary>
              <div className="mt-2 space-y-1 text-slate-700">
                <p><b>상대</b> · {r.partner}</p>
                <p><b>힌트</b> · {r.hint}</p>
                <p><b>예시 답변</b> · {r.example}</p>
                <p className="text-xs text-slate-500"><b>확인</b> · {r.check}</p>
              </div>
            </details>
          ))}
        </section>
      )}

      {tab === 'vocab' && <div {...panelProps}>{renderVocabulary(lesson.vocab, 0, '주요 단어')}</div>}

      {tab === 'memory' && (
        <div {...panelProps} className="space-y-4">
          <header>
            <h2 className="text-sm font-bold text-brand">묶음 단어</h2>
            <p className="text-sm text-slate-600">{lesson.titleKo} · {lesson.titleEn}</p>
          </header>
          {memoryGroups.length === 0 && <p role="status" className="text-sm text-slate-600">{loaded ? '이 과의 묶음 단어를 불러오지 못했어요.' : '묶음 단어를 불러오는 중이에요.'}</p>}
          {memoryGroups.map((group, groupIndex) => (
            <section key={group.title} className="space-y-2">
              <h3 className="text-sm font-semibold text-brand">{group.title} ({group.words.length})</h3>
              {renderVocabulary(group.words, memoryGroups.slice(0, groupIndex).reduce((count, previous) => count + previous.words.length, 0), group.title)}
            </section>
          ))}
        </div>
      )}

      <nav className="flex items-center justify-between gap-3 border-t border-slate-200 pt-4">
        {prev ? <Link to={`/lesson/${prev.id}`} className="rounded-full border border-slate-200 px-4 py-2 text-sm">← 이전</Link> : <span />}
        <Link to="/path" className="text-sm text-slate-500 underline">목차</Link>
        {next ? <Link to={`/lesson/${next.id}`} className="rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white">다음 →</Link> : <span />}
      </nav>
      {word && (
        <WordSheet
          lesson={lesson}
          selection={word}
          playingText={playing?.kind === 'word' && !playing.sequence ? playing.text : undefined}
          onPlay={(text) => { if (playing?.kind === 'word' && !playing.sequence && playing.text === text) stopAll(); else void playText('word', 0, text); }}
          onClose={closeWord}
        />
      )}
    </main>
  );
}

function DialogText({ text }: { text: string }) {
  return text.split(/(`[^`]+`)/g).map((part, index) => part.startsWith('`') && part.endsWith('`')
    ? <span key={index} className="font-medium text-slate-900">{part.slice(1, -1)}</span>
    : part);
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
