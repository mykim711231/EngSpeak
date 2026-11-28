import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { loadMeta } from '../lib/contentLoader';
import { useProgressStore } from '../stores/useProgressStore';
import { useReviewStore } from '../stores/useReviewStore';
import type { LessonMeta } from '../types/lesson';
import Icon from '../components/Icon';

const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm flex items-center gap-3 p-4';

export default function StudyPage() {
  const [params] = useSearchParams();
  const [meta, setMeta] = useState<LessonMeta[]>([]);
  const [pick, setPick] = useState<string | null>(params.get('id'));
  const prog = useProgressStore();
  const reviewCount = useReviewStore((s) => s.items.length);
  useEffect(() => { void loadMeta().then(setMeta); }, []);
  const rec = useMemo(() => meta.find((m) => !prog.done[m.id]) ?? meta[0], [meta, prog.done]);
  const sel = pick ?? rec?.id ?? null;
  const done = Object.keys(prog.done).length;

  return (
    <main className="p-4 pb-28 space-y-3">
      <h1 className="text-xl font-bold">학습</h1>
      <p className="text-sm text-slate-600">학습할 과를 고르고 원하는 학습을 시작하세요.</p>

      <label className="block text-sm font-semibold">
        학습할 과
        <select value={sel ?? ''} onChange={(e) => setPick(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal">
          {meta.map((m) => <option key={m.id} value={m.id}>Vol.{m.vol} · {m.no}과 · {m.titleKo}{m.id === rec?.id ? ' (추천)' : ''}</option>)}
        </select>
      </label>

      <Link to={sel ? `/lesson/${sel}` : '/path'} className={card}>
        <Icon name="map" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">교재 학습</b><span className="block text-xs text-slate-500">대화·표현·단어·연습</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>

      <Link to={`/daily${sel ? `?id=${sel}` : ''}`} className={card}>
        <Icon name="timer" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">10분 데일리</b><span className="block text-xs text-slate-500">6단계 타이머로 듣고 따라 해요</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>

      <Link to={`/mastery${sel ? `?id=${sel}` : ''}`} className={card}>
        <Icon name="target" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">심화 학습</b><span className="block text-xs text-slate-500">듣고 이해 → 떠올리기 → 따라 말하기</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>

      <Link to="/review" className={card}>
        <Icon name="repeat" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">복습{reviewCount ? ` (${reviewCount})` : ''}</b><span className="block text-xs text-slate-500">심화 학습 오답과 이해도를 표시한 문장</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>

      <Link to="/passive" className={card}>
        <Icon name="headphones" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">편하게 듣기</b><span className="block text-xs text-slate-500">대화를 반복·연속·랜덤으로 들어요</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>

      <Link to="/search" className={card}>
        <Icon name="search" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">표현 검색</b><span className="block text-xs text-slate-500">영어 표현과 한국어 상황으로 찾아요</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>

      <p className="text-center text-xs text-slate-400">완료 {done}/{meta.length}과</p>
    </main>
  );
}
