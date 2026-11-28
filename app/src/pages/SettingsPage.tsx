import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { deviceVoices, speak, speakKorean, stopSpeak } from '../lib/tts';
import { useProgressStore } from '../stores/useProgressStore';
import { useReviewStore } from '../stores/useReviewStore';
import { useFlashcardStore } from '../stores/useFlashcardStore';
import { PLAYBACK_RATE_RANGE, STUDY_LEVELS, WARMTH_LEVELS, useSettingsStore } from '../stores/useSettingsStore';
import { LEVEL_NAMES } from '../lib/contentLoader';
import Icon from '../components/Icon';
import AppUpdate from '../components/AppUpdate';
import OfflineAudioSettings from '../components/OfflineAudioSettings';
import BackupSettings from '../components/BackupSettings';

const option = (active: boolean) => `rounded-full border px-3 py-1 text-xs font-semibold ${active ? 'border-brand bg-brand text-white' : 'border-slate-200 text-slate-600'}`;
const previewButton = 'rounded-full border border-brand px-3 py-1.5 text-sm font-semibold text-brand';
const warmthLabels = ['끄기', '약하게', '보통', '강하게'];

function PlaybackRate({ label, rate, onChange }: { label: string; rate: number; onChange: (rate: number) => void }) {
  const displayedRate = rate.toFixed(2);
  return (
    <label className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <span className="text-sm">
        {label} <span className="tabular-nums">{displayedRate}×</span>
        <span className="mt-1 block text-xs text-slate-500">처음 배울 때는 0.80× 정도를 권해요.</span>
      </span>
      <input type="range" {...PLAYBACK_RATE_RANGE} value={rate} aria-label={label} aria-valuetext={`${displayedRate}배`}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber)} className="h-6 w-36 max-w-full accent-brand" />
    </label>
  );
}

export default function SettingsPage() {
  const s = useSettingsStore();
  const prog = useProgressStore();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [koreanVoices, setKoreanVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [previewNotice, setPreviewNotice] = useState('');
  const [storage, setStorage] = useState<{ usage: string; quota: string; percent: number } | null>(null);
  const previewRequest = useRef(0);
  const koreanSection = useRef<HTMLElement>(null);
  const { hash } = useLocation();

  useEffect(() => {
    const load = () => {
      setVoices(deviceVoices('en-US'));
      setKoreanVoices(deviceVoices('ko-KR'));
    };
    load();
    window.speechSynthesis?.addEventListener?.('voiceschanged', load);
    return () => {
      window.speechSynthesis?.removeEventListener?.('voiceschanged', load);
      previewRequest.current++;
      stopSpeak();
    };
  }, []);

  useEffect(() => {
    if (!navigator.storage?.estimate) return;
    void navigator.storage.estimate().then(({ usage = 0, quota = 0 }) => {
      setStorage({
        usage: `${(usage / 1_000_000).toFixed(1)} MB`,
        quota: `${(quota / 1_000_000).toFixed(1)} MB`,
        percent: quota ? Math.min(100, Math.round(usage * 100 / quota)) : 0,
      });
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (hash !== '#korean-voice-settings') return;
    koreanSection.current?.scrollIntoView();
    koreanSection.current?.focus({ preventScroll: true });
  }, [hash]);

  const clearPreview = () => {
    const request = ++previewRequest.current;
    stopSpeak();
    setPreviewNotice('');
    return request;
  };

  const previewKorean = async () => {
    const request = clearPreview();
    const played = await speakKorean('라테 한 잔 주실 수 있을까요?');
    if (previewRequest.current !== request) return;
    setPreviewNotice(played ? '한국어 음성을 재생했어요.' : '한국어 음성을 재생할 수 없어요. 기기의 한국어 음성팩과 연결 상태를 확인해 주세요.');
  };

  const reset = () => {
    if (!window.confirm('학습 진도와 문장 이해도, 복습 목록, 플래시카드 기록을 모두 지울까요?')) return;
    useProgressStore.setState({ done: {}, dailyDone: {}, mastered: {}, days: {}, last: null, sentenceMarks: {} });
    useReviewStore.getState().clear();
    useFlashcardStore.setState({ cards: {} });
  };

  return (
    <main className="p-4 pb-28 space-y-4">
      <h1 className="text-xl font-bold">설정</h1>

      <section className="card space-y-3">
        <h2 className="font-bold">화면</h2>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm">글자 크기</span>
          <div className="flex gap-1">
            {([['md', '보통'], ['lg', '크게'], ['xl', '아주 크게']] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={s.fontSize === v} onClick={() => s.setFontSize(v)} className={option(s.fontSize === v)}>{label}</button>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" aria-pressed={s.showEn} onClick={() => s.toggle('showEn')} className={`rounded-full border px-3 py-1 text-sm font-semibold ${s.showEn ? 'border-brand bg-brand text-white' : 'border-slate-200'}`}>영어 표시</button>
          <button type="button" aria-pressed={s.showKo} onClick={() => s.toggle('showKo')} className={`rounded-full border px-3 py-1 text-sm font-semibold ${s.showKo ? 'border-brand bg-brand text-white' : 'border-slate-200'}`}>한글 표시</button>
          <button type="button" aria-pressed={s.showIpa} onClick={() => s.toggle('showIpa')} className={`rounded-full border px-3 py-1 text-sm font-semibold ${s.showIpa ? 'border-brand bg-brand text-white' : 'border-slate-200'}`}>발음기호(IPA) 표시</button>
          <button type="button" aria-pressed={s.showChunks} onClick={() => s.toggle('showChunks')} className={`rounded-full border px-3 py-1 text-sm font-semibold ${s.showChunks ? 'border-brand bg-brand text-white' : 'border-slate-200'}`}>의미단위</button>
        </div>
        <div className="space-y-1.5" role="group" aria-labelledby="warmth-label">
          <p id="warmth-label" className="text-sm font-semibold">청색광 차단</p>
          <p className="text-xs text-slate-600">화면을 더 따뜻한 색으로 바꿔요.</p>
          <div className="flex flex-wrap gap-1">
            {WARMTH_LEVELS.map((level) => <button type="button" key={level} aria-pressed={s.blueLight === level}
              onClick={() => s.setBlueLight(level)} className={option(s.blueLight === level)}>{warmthLabels[level]}</button>)}
          </div>
        </div>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">학습</h2>
        <label className="block text-sm font-semibold">
          내 레벨
          <select value={s.level} onChange={(event) => {
            const level = STUDY_LEVELS.find((entry) => String(entry) === event.currentTarget.value);
            if (level !== undefined) s.setLevel(level);
          }} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal">
            {STUDY_LEVELS.map((level) => <option key={level} value={level}>{level === 0 ? '최근 학습 기준' : `Lv.${level} ${LEVEL_NAMES[level]}`}</option>)}
          </select>
        </label>
        <p className="text-xs text-slate-600">홈에 표시되는 진도와 오늘의 데일리 추천에 적용돼요.</p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-bold">플래시카드</h2>
        <button type="button" role="switch" aria-checked={s.flashcardAutoPlay} onClick={() => s.toggle('flashcardAutoPlay')}
          className={option(s.flashcardAutoPlay)}>자동 음성 재생</button>
        <p className="text-xs text-slate-600">카드가 바뀌면 자동으로 영어 음성이 한 번 재생돼요.</p>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">음성 재생 방식</h2>
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm">재생 방식</span>
          <div className="flex gap-1">
            {([['device', '기기 음성'], ['recorded', '녹음 음성']] as const).map(([v, label]) => (
              <button key={v} type="button" aria-pressed={s.voiceMode === v} onClick={() => { clearPreview(); s.setVoiceMode(v); }} className={option(s.voiceMode === v)}>{label}</button>
            ))}
          </div>
        </div>
        <p className="text-xs text-slate-500">녹음 음성 모드에서는 저장한 MP3를 먼저 재생해요. 온라인에서는 아직 저장하지 않은 MP3도 들을 수 있어요.</p>
      </section>

      <section className="card space-y-3">
        <h2 className="font-bold">음성 (TTS)</h2>
        <p className="text-xs text-slate-500">기기 음성 모드에서 브라우저가 제공하는 기기·온라인 음성을 선택할 수 있어요.</p>
        <PlaybackRate label="영어 속도" rate={s.rate} onChange={(rate) => { clearPreview(); s.setRate(rate); }} />
        <label className="block text-sm">
          영어 음성
          <select value={s.voiceUri ?? ''} onChange={(e) => { clearPreview(); s.setVoiceUri(e.target.value || null); }} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal">
            <option value="">기본 음성</option>
            {voices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.lang} · {voice.localService ? '기기' : '온라인'}</option>)}
          </select>
        </label>
        <button type="button" className={previewButton} onClick={() => { clearPreview(); speak('Could I get a latte?'); }}>영어 미리 듣기</button>
      </section>

      <section id="korean-voice-settings" aria-labelledby="korean-voice-title" ref={koreanSection} tabIndex={-1} className="card scroll-mt-20 space-y-3">
        <h2 id="korean-voice-title" className="font-bold">한국어 뜻 읽기</h2>
        <div className="space-y-2">
          <button type="button" aria-pressed={s.readKoreanInLessons} onClick={() => s.toggle('readKoreanInLessons')} className={option(s.readKoreanInLessons)}>교재 전체 듣기</button>
          <p className="text-xs text-slate-600">기본·응용 대화, 표현, 단어를 한 번 들을 때 영어 뒤에 한국어 뜻을 읽어요.</p>
          <button type="button" aria-pressed={s.readKoreanInPractice} onClick={() => s.toggle('readKoreanInPractice')} className={option(s.readKoreanInPractice)}>10분 데일리·편하게 듣기</button>
          <p className="text-xs text-slate-600">영어 뒤에 한국어 뜻을 읽어요. 데일리의 따라 말하기 단계는 영어만 재생해요.</p>
        </div>
        <PlaybackRate label="한국어 속도" rate={s.koreanRate} onChange={(rate) => { clearPreview(); s.setKoreanRate(rate); }} />
        <label className="block text-sm">
          한국어 음성
          <select value={s.koreanVoiceUri ?? ''} onChange={(e) => { clearPreview(); s.setKoreanVoiceUri(e.target.value || null); }} className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-normal">
            <option value="">기본 음성</option>
            {koreanVoices.map((voice) => <option key={voice.voiceURI} value={voice.voiceURI}>{voice.name} · {voice.localService ? '기기' : '온라인'}</option>)}
          </select>
        </label>
        <p className="text-xs text-slate-500">한국어는 기기 음성을 사용해요. 오프라인에서 들으려면 한국어 음성팩이 필요해요.</p>
        <button type="button" className={previewButton} onClick={() => void previewKorean()}>한국어 미리 듣기</button>
        {previewNotice && <p role="status" className="text-sm text-slate-700">{previewNotice}</p>}
      </section>

      <AppUpdate />
      <OfflineAudioSettings />

      <section className="card space-y-2">
        <h2 className="font-bold">학습 진행상황 백업</h2>
        <p className="text-sm text-slate-600">완료 {Object.keys(prog.done).length}과</p>
        <BackupSettings />
        <button type="button" onClick={reset} className="rounded-full border border-red-200 px-3 py-1.5 text-sm font-semibold text-red-700">진도 초기화</button>
      </section>

      <section className="card space-y-2">
        <h2 className="font-bold">저장 공간</h2>
        {storage ? (
          <>
            <p className="text-sm">사용 중 <b>{storage.usage}</b> / 할당 <b>{storage.quota}</b> <span className="text-slate-500">({storage.percent}%)</span></p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200"><div className="h-full bg-brand" style={{ width: `${storage.percent}%` }} /></div>
          </>
        ) : <p className="text-sm text-slate-500">브라우저가 저장 공간 정보를 제공하지 않아요.</p>}
        <p className="text-xs text-slate-500">저장한 음원은 위의 오프라인 음원에서 관리할 수 있어요.</p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-bold">정보</h2>
        <Link to="/settings/about" className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 text-sm">
          <span className="inline-flex items-center gap-2"><Icon name="help" size={16} className="text-brand" /> 앱 정보 · 라이선스</span>
          <Icon name="chevronRight" size={16} className="text-slate-400" />
        </Link>
        <Link to="/help" className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2 text-sm">
          <span className="inline-flex items-center gap-2"><Icon name="help" size={16} className="text-brand" /> 도움말 · 설치·음성 안내</span>
          <Icon name="chevronRight" size={16} className="text-slate-400" />
        </Link>
      </section>

      <div className="text-center text-xs text-slate-400">
        <p>EngSpeak · 12권 240과</p>
        <Link to="/path" className="text-brand underline">학습 경로로</Link>
      </div>
    </main>
  );
}
