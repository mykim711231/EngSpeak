import { Link } from 'react-router-dom';
import { useLessonMeta } from '../hooks/useLessonMeta';
import { useProgressStore } from '../stores/useProgressStore';
import { useReviewStore } from '../stores/useReviewStore';
import { useSettingsStore } from '../stores/useSettingsStore';
import Icon from '../components/Icon';

const card = 'rounded-2xl border border-slate-200 bg-white shadow-sm flex items-center gap-3 p-4';

export default function StudyPage() {
  const simple = useSettingsStore((st) => st.simpleMode);
  const setSimpleMode = useSettingsStore((st) => st.setSimpleMode);
  const { meta } = useLessonMeta();
  const prog = useProgressStore();
  const reviewCount = useReviewStore((s) => s.items.length);
  const readKorean = useSettingsStore((s) => s.readKoreanInPractice);
  const toggle = useSettingsStore((s) => s.toggle);

  const rec = meta?.find((m) => !prog.done[m.id]) ?? meta?.[0];
  const last = meta?.find((m) => m.id === prog.last) ?? rec;
  const done = Object.keys(prog.done).length;
  const total = meta?.length ?? 0;

  const masteryCard = (
      <Link to={last ? `/mastery?id=${last.id}` : '/mastery'} className={card}>
        <Icon name="target" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">심화 학습</b><span className="block text-xs text-slate-500">듣고 이해 → 떠올리기 → 따라 말하기</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>
  );
  const reviewCard = (
      <Link to="/review" className={card}>
        <Icon name="repeat" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">심화 학습 복습{reviewCount ? ` (${reviewCount})` : ''}</b><span className="block text-xs text-slate-500">심화 학습 오답과 이해도를 표시한 문장</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>
  );
  const flashCard = (
      <Link to={last ? `/flashcards?id=${last.id}` : '/flashcards'} className={card}>
        <Icon name="book" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">플래시카드</b><span className="block text-xs text-slate-500">기본·응용 대화와 주요·묶음 단어를 복습해요.</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>
  );
  const koVoiceCard = (
      <div className={card}>
        <span className="min-w-0 flex-1">
          <b className="block">한글 음성</b>
          <span className="block text-xs text-slate-500">데일리·편하게 듣기·심화 학습의 정답 듣기에서 한글 번역도 들려줘요.</span>
        </span>
        <button type="button" role="switch" aria-label="한글 음성" aria-checked={readKorean}
          onClick={() => toggle('readKoreanInPractice')} className={`relative h-6 w-11 shrink-0 rounded-full ${readKorean ? 'bg-brand' : 'bg-slate-300'}`}>
          <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white ${readKorean ? 'right-0.5' : 'left-0.5'}`} />
        </button>
      </div>
  );

  return (
    <main className="p-4 pb-28 space-y-3">
      <h1 className="text-xl font-bold">학습</h1>
      <label className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-2">
        <span className="min-w-0"><b className="block">간단 모드</b><span className="block text-xs text-slate-500">꼭 필요한 기능만 크게 보여 줘요.</span></span>
        <input type="checkbox" role="switch" checked={simple} onChange={(e) => setSimpleMode(e.target.checked)} className="h-6 w-6 accent-brand" aria-label="간단 모드" />
      </label>
      {last && (
        <p className="text-sm text-slate-600">{last.vol}권 {last.no}과 · {last.titleKo}</p>
      )}

      <Link to="/daily" className={card}>
        <Icon name="timer" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">10분 데일리</b><span className="block text-xs text-slate-500">6단계 타이머로 듣고 따라 해요</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>

      {!simple && masteryCard}

      {!simple && reviewCard}

      <Link to="/passive" className={card}>
        <Icon name="headphones" size={26} className="text-brand flex-none" />
        <span className="min-w-0 flex-1"><b className="block">편하게 듣기</b><span className="block text-xs text-slate-500">모든 과의 대화를 반복·연속·랜덤으로 들어요</span></span>
        <Icon name="chevronRight" size={18} className="text-slate-400" />
      </Link>
      {simple && (
        <details className="rounded-2xl border border-slate-200 bg-white p-3">
          <summary className="min-h-11 cursor-pointer py-2 text-base font-semibold">더 보기 (심화 학습·복습·플래시카드·한글 음성)</summary>
          <div className="mt-2 space-y-3">
            {masteryCard}
            {reviewCard}
            {flashCard}
            {koVoiceCard}
          </div>
        </details>
      )}

      {!simple && flashCard}

      {!simple && koVoiceCard}

      <p className="text-center text-xs text-slate-400">완료 {done}/{total}과</p>
    </main>
  );
}
