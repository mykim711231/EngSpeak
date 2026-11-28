import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { loadLesson, loadMeta } from '../lib/contentLoader';
import { speakAsync, stopSpeak } from '../lib/tts';
import { useProgressStore } from '../stores/useProgressStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import type { Lesson, LessonMeta } from '../types/lesson';
import Icon from '../components/Icon';
import WordSheet from '../components/WordSheet';
import WordText, { type WordSelection } from '../components/WordText';

const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-sm font-semibold ${on ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-600'}`;

export default function PracticePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const match = /^practice-(\d+)$/.exec(params.get('focus') ?? '');
  const focus = match ? Number(match[1]) : -1;
  const [lesson, setLesson] = useState<Lesson | null | undefined>(undefined);
  const [meta, setMeta] = useState<LessonMeta[]>([]);
  const setLast = useProgressStore((state) => state.setLast);
  const rate = useSettingsStore((state) => state.rate);
  const voice = useSettingsStore((state) => state.voiceUri);
  const [showAnswers, setShowAnswers] = useState(false);
  const [word, setWord] = useState<WordSelection | null>(null);
  const [playing, setPlaying] = useState<{ kind: string; idx: number; text: string } | null>(null);
  const token = useRef(0);

  useEffect(() => { void loadMeta().then(setMeta); }, []);
  useEffect(() => {
    let active = true;
    setLesson(undefined);
    setShowAnswers(false);
    setWord(null);
    setPlaying(null);
    void loadLesson(id).then((value) => {
      if (!active) return;
      setLesson(value ?? null);
      if (value) setLast(value.id);
    }, () => { if (active) setLesson(null); });
    return () => {
      active = false;
      token.current++;
      stopSpeak();
    };
  }, [id, setLast]);

  useEffect(() => {
    if (focus < 0 || lesson?.id !== id) return;
    const frame = requestAnimationFrame(() => {
      const item = document.getElementById(`lesson-entry-practice-${focus}`);
      item?.focus({ preventScroll: true });
      item?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [focus, id, lesson]);

  const stopAll = () => {
    token.current++;
    stopSpeak();
    setPlaying(null);
  };
  const playText = async (kind: string, idx: number, text: string) => {
    stopAll();
    const request = token.current;
    setPlaying({ kind, idx, text });
    try {
      await speakAsync(text, rate, voice);
    } finally {
      if (request === token.current) setPlaying(null);
    }
  };
  const openWord = (selection: WordSelection) => { stopAll(); setWord(selection); };

  if (lesson === undefined) return <main className="p-4">불러오는 중…</main>;
  if (lesson === null) return <main className="p-4">과를 찾을 수 없습니다. <Link to="/study" className="text-brand">학습으로</Link></main>;

  return (
    <main className="space-y-4 p-4 pb-28">
      <Link to={`/study?id=${id}`} className="text-sm text-slate-500">← 학습</Link>
      <label className="block text-sm font-semibold">
        과 선택
        <select value={id} onChange={(event) => navigate(`/lesson/${event.target.value}/practice`)}
          className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal">
          {meta.map((item) => <option key={item.id} value={item.id}>{item.vol}권 · {item.no}과 · {item.titleKo}</option>)}
        </select>
      </label>
      <header>
        <p className="text-xs font-semibold text-brand">복습 · 듣고 답하기</p>
        <h1 className="mt-1 text-xl font-bold">{lesson.no}. {lesson.titleKo}</h1>
        <p lang="en" className="text-sm text-slate-500">{lesson.titleEn}</p>
      </header>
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
            <article key={i} id={`lesson-entry-practice-${i}`} tabIndex={focus === i ? -1 : undefined} className="card space-y-2">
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
      {word && <WordSheet lesson={lesson} selection={word}
        playingText={playing?.kind === 'word' ? playing.text : undefined}
        onPlay={(text) => { if (playing?.kind === 'word' && playing.text === text) stopAll(); else void playText('word', 0, text); }}
        onClose={() => { stopAll(); setWord(null); }} />}
    </main>
  );
}
