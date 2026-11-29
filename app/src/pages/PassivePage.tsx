import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onPlaybackExit, playbackDelay } from '../lib/playbackLifecycle';
import { Link, useSearchParams } from 'react-router-dom';
import { loadLesson, loadMeta } from '../lib/contentLoader';
import { loadListeningMemory } from '../hooks/useListeningLines';
import { useListeningTarget } from '../hooks/useListeningTarget';
import { LISTENING_TARGETS, targetLines,  type ListeningTarget } from '../lib/listeningTargets';
import { speakAsync, speakKorean, stopSpeak } from '../lib/tts';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { LessonMeta } from '../types/lesson';
import Icon from '../components/Icon';

type Mode = 'one' | 'all' | 'shuffle';
const MODES: { v: Mode; l: string; icon: string }[] = [
  { v: 'one', l: '한 과 반복', icon: 'repeat' },
  { v: 'all', l: '순차', icon: 'arrowRight' },
  { v: 'shuffle', l: '랜덤', icon: 'shuffle' },
];
const btnBrand = 'inline-flex items-center gap-1.5 rounded-full bg-brand px-4 py-2 text-sm font-semibold text-white';

export default function PassivePage() {
  const [params] = useSearchParams();
  const requestedId = params.get('id');
  const [meta, setMeta] = useState<LessonMeta[]>([]);
  const { target, setTarget } = useListeningTarget();
  const [mode, setMode] = useState<Mode>('all');
  const [vol, setVol] = useState(1);
  const [cur, setCur] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const rate = useSettingsStore((s) => s.rate);
  const voiceUri = useSettingsStore((s) => s.voiceUri);
  const readKorean = useSettingsStore((s) => s.readKoreanInPractice);
  const session = useRef<AbortController | null>(null);
  const checkpoint = useRef<{ id: string; selection: string; index: number } | null>(null);
  const [paused, setPaused] = useState(false);
  const modeRef = useRef(mode);
  modeRef.current = mode;

  useEffect(() => {
    let active = true;
    void loadMeta().then((lessons) => {
      if (!active) return;
      const selected = lessons.find((lesson) => lesson.id === requestedId);
      setMeta(lessons);
      setVol(selected?.vol ?? lessons[0]?.vol ?? 1);
      setCur(selected?.id ?? null);
    });
    return () => { active = false; };
  }, [requestedId]);
  useEffect(() => () => { session.current?.abort(); session.current = null; stopSpeak(); }, []);

  const vols = useMemo(() => [...new Set(meta.map((m) => m.vol))].sort((a, b) => a - b), [meta]);
  const shown = meta.filter((m) => m.vol === vol);

  const stop = useCallback(() => {
    session.current?.abort(); session.current = null;
    stopSpeak();
    setPlaying(false);
  }, []);

  useEffect(() => onPlaybackExit(() => {
    if (!session.current) return;
    stop();
    setPaused(true);
  }), [stop]);

  const playFrom = async (startId: string, resume = false) => {
    if (document.hidden || !startId) return;
    session.current?.abort();
    const controller = new AbortController();
    session.current = controller;
    const { signal } = controller;
    stopSpeak();
    setPaused(false);
    if (!resume) checkpoint.current = null;
    setPlaying(true);
    let id: string | null = startId;
    let emptyLessons = 0;
    while (id && !signal.aborted) {
      const lesson = await loadLesson(id);
      const m = meta.find((x) => x.id === id);
      if (!lesson || !m || signal.aborted) break;
      setCur(id);
      setVol(m.vol);
      const memory = target === 'memory' ? await loadListeningMemory(id) : undefined;
      if (signal.aborted) return;
      const lines = targetLines(lesson, target, memory);
      const position = checkpoint.current;
      const offset = position?.id === id && position.selection === target ? position.index : 0;
      for (let index = offset; index < lines.length; index++) {
        const line = lines[index];
        checkpoint.current = { id, selection: target, index };
        if (signal.aborted) return;
        await speakAsync(line.en, rate, voiceUri);
        if (signal.aborted) return;
        if (readKorean) {
          await playbackDelay(250, signal);
          if (signal.aborted) return;
          await speakKorean(line.ko);
          if (signal.aborted) return;
        }
        await playbackDelay(600, signal);
      }
      if (signal.aborted) return;
      checkpoint.current = null;
      emptyLessons = lines.length ? 0 : emptyLessons + 1;
      if (emptyLessons >= meta.length || (!lines.length && modeRef.current === 'one')) break;
      const mo = modeRef.current;
      if (mo === 'one') id = id;
      else if (mo === 'shuffle') id = meta[Math.floor(Math.random() * meta.length)].id;
      else id = meta[(meta.findIndex((x) => x.id === id) + 1) % meta.length].id;
    }
    if (!signal.aborted) { session.current = null; setPlaying(false); }
  };

  const changeTarget = (next: ListeningTarget) => { if (next !== target) { stop(); setTarget(next); } };

  return (
    <main className="p-4 pb-28 space-y-4">
      <h1 className="inline-flex items-center gap-2 text-xl font-bold"><Icon name="headphones" size={22} className="text-brand" /> 편하게 듣기</h1>
      <div role="group" aria-label="학습 대상" className="grid grid-cols-2 gap-2">
        <p className="col-span-2 text-sm font-semibold">학습 대상</p>
        {LISTENING_TARGETS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={target === k} onClick={() => changeTarget(k)}
            className={`flex-1 rounded-full border px-3 py-2 text-sm font-semibold ${target === k ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-600'}`}>
            {label}
          </button>
        ))}
      </div>
      <p className="text-sm text-slate-600">선택한 대화나 단어를 반복·순차·랜덤으로 들어요. 화면을 켜 둔 상태에서 사용해 주세요.</p>

      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="반복 모드">
        {MODES.map((m) => (
          <button key={m.v} type="button" role="radio" aria-checked={mode === m.v} onClick={() => setMode(m.v)}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm ${mode === m.v ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white'}`}>
            <Icon name={m.icon} size={14} /> {m.l}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        {playing ? <button type="button" className={btnBrand} onClick={stop}><Icon name="pause" size={16} /> 멈춤</button>
          : <button type="button" className={btnBrand} onClick={() => void playFrom(cur ?? shown[0]?.id ?? meta[0]?.id ?? '', true)}><Icon name="play" size={16} /> {paused ? '이어서 듣기' : '재생'}</button>}
        <span className="text-xs text-slate-500">{meta.length}과</span>
      </div>

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="권 선택">
        {vols.map((v) => (
          <button key={v} type="button" role="tab" aria-selected={vol === v} onClick={() => { if (v !== vol) { stop(); setCur(null); setVol(v); } }}
            className={`rounded-full border px-3 py-1.5 text-sm ${vol === v ? 'border-brand bg-brand text-white' : 'border-slate-300 bg-white'}`}>Vol.{v}</button>
        ))}
      </div>

      <ul className="space-y-2">
        {shown.map((m) => (
          <li key={m.id}>
            <button type="button" onClick={() => void playFrom(m.id)} aria-current={cur === m.id && playing}
              className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${cur === m.id ? 'border-brand bg-brand-50' : 'border-slate-200 bg-white'}`}>
              <Icon name={cur === m.id && playing ? 'speaker' : 'play'} size={18} className="text-brand flex-none" />
              <span className="min-w-0"><span className="block truncate font-semibold">Vol.{m.vol} · {m.no}. {m.titleKo}</span><span className="block truncate text-xs text-slate-500">{m.titleEn}</span></span>
            </button>
          </li>
        ))}
      </ul>

      <Link to="/study" className="block text-center text-sm text-slate-500 underline">학습 메뉴</Link>
    </main>
  );
}
