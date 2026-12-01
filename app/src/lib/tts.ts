import { useSettingsStore } from '../stores/useSettingsStore';
import { readStoredAudio } from './offlineAudio';
import { cleanVoices, pickVoice } from './voiceList';

const B = import.meta.env.BASE_URL;
const normalize = (s: string) => s.replace(/\s+/g, ' ').trim();

let manifestP: Promise<Record<string, string>> | null = null;
const MANIFEST_VERSION = '2026-12-02-1';
async function fetchManifest(file: string): Promise<Record<string, string>> {
  try {
    const res = await fetch(`${B}data/${file}?v=${MANIFEST_VERSION}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('manifest');
    return await res.json() as Record<string, string>;
  } catch {
    try {
      const res = await fetch(`${B}data/${file}`);
      if (!res.ok) throw new Error('manifest');
      return await res.json() as Record<string, string>;
    } catch {
      return {};
    }
  }
}
const loadManifest = (): Promise<Record<string, string>> =>
  (manifestP ??= fetchManifest('en-tts-manifest.json'));

let bManifestP: Promise<Record<string, string>> | null = null;
const loadBManifest = (): Promise<Record<string, string>> =>
  (bManifestP ??= fetchManifest('en-b-tts-manifest.json'));

export async function enMp3Url(text: string): Promise<string | null> {
  const f = (await loadManifest())[normalize(text)];
  return f ? `${B}tts/${f}` : null;
}

export async function enBMp3Url(text: string): Promise<string | null> {
  const f = (await loadBManifest())[normalize(text)];
  return f ? `${B}tts/${f}` : null;
}

export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;
let token = 0;
let audio: HTMLAudioElement | null = null;
let settle: (() => void) | null = null;

let sharedAudio: HTMLAudioElement | null = null;
const getAudio = () => (sharedAudio ??= new Audio());
let audioUnlocked = false;
const SILENT_WAV = 'data:audio/wav;base64,UklGRmQGAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YUAGAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
function unlockAudio() {
  if (audioUnlocked) return;
  audioUnlocked = true;
  const a = getAudio();
  try {
    a.muted = true;
    a.src = SILENT_WAV;
    a.play().then(() => { a.pause(); a.currentTime = 0; a.muted = false; }).catch(() => { a.muted = false; });
  } catch {
    a.muted = false;
  }
}
if (typeof document !== 'undefined') {
  const onGesture = () => {
    unlockAudio();
    document.removeEventListener('pointerdown', onGesture, true);
    document.removeEventListener('keydown', onGesture, true);
  };
  document.addEventListener('pointerdown', onGesture, true);
  document.addEventListener('keydown', onGesture, true);
}

export function stopSpeak() {
  token++;
  if (audio) { audio.pause(); audio = null; }
  if (ttsSupported()) window.speechSynthesis.cancel();
  const s = settle; settle = null; s?.();
}

type VoiceLocale = 'en-US' | 'ko-KR';

export function deviceVoices(locale: VoiceLocale): SpeechSynthesisVoice[] {
  if (!ttsSupported()) return [];
  return cleanVoices(window.speechSynthesis.getVoices(), locale);
}

function speakOnDevice(text: string, locale: VoiceLocale, rate: number, voiceUri: string | null, done: (played: boolean) => void) {
  if (!ttsSupported()) return done(false);
  const voice = pickVoice(window.speechSynthesis.getVoices(), locale, voiceUri) ?? undefined;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = voice?.lang.replace('_', '-') ?? locale;
  u.rate = rate;
  u.volume = useSettingsStore.getState().ttsVolume;
  if (voice) u.voice = voice;
  let finished = false;
  let started = false;
  let watchdog: ReturnType<typeof setTimeout> | undefined;
  const finish = (played: boolean) => {
    if (finished) return;
    finished = true;
    if (watchdog !== undefined) clearTimeout(watchdog);
    done(played);
  };
  u.onstart = () => { started = true; if (watchdog !== undefined) clearTimeout(watchdog); };
  u.onend = () => finish(true);
  u.onerror = () => finish(false);
  watchdog = setTimeout(() => { if (!started) finish(false); }, 4000);
  try { window.speechSynthesis.speak(u); } catch { finish(false); }
}

export function speakKorean(translation: string): Promise<boolean> {
  const text = normalize(translation.replace(/\([^)]*\)|（[^）]*）/g, ''));
  if (!text) return Promise.resolve(false);
  const { koreanRate, koreanVoiceUri } = useSettingsStore.getState();
  stopSpeak();
  return new Promise((resolve) => {
    let done = false;
    const cancel = () => finish(false);
    const finish = (played: boolean) => {
      if (done) return;
      done = true;
      if (settle === cancel) settle = null;
      resolve(played);
    };
    settle = cancel;
    speakOnDevice(text, 'ko-KR', koreanRate, koreanVoiceUri, finish);
  });
}

export function speakAsync(text: string, rate = useSettingsStore.getState().rate, voiceUri: string | null = useSettingsStore.getState().voiceUri): Promise<void> {
  stopSpeak();
  const my = token;
  return new Promise((resolve) => {
    let done = false;
    let objectUrl: string | undefined;
    const finish = () => {
      if (done) return;
      done = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (settle === finish) settle = null;
      resolve();
    };
    settle = finish;
    const useEnglishVoice = () => speakOnDevice(normalize(text.replace(/\s+\/\s+/g, ' ')), 'en-US', rate, voiceUri, finish);
    const device = useSettingsStore.getState().voiceMode === 'device';
    if (device) return useEnglishVoice();
    void enMp3Url(text).then(async (url) => {
      if (my !== token) return finish();
      if (!url) return useEnglishVoice();
      const stored = await readStoredAudio(url);
      if (my !== token) return finish();
      if (stored?.size) objectUrl = URL.createObjectURL(stored);
      const a = getAudio();
      a.pause();
      a.currentTime = 0;
      a.muted = false;
      if (!objectUrl) a.crossOrigin = 'anonymous';
      a.src = objectUrl ?? url;
      a.playbackRate = rate;
      a.volume = useSettingsStore.getState().ttsVolume;
      audio = a;
      let started = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const useDeviceVoice = () => {
        if (timer) clearTimeout(timer);
        if (my !== token || audio !== a) return;
        audio = null;
        useEnglishVoice();
      };
      timer = setTimeout(() => { if (!started) useDeviceVoice(); }, 1800);
      a.onplaying = () => { started = true; if (timer) clearTimeout(timer); };
      a.onended = () => { if (timer) clearTimeout(timer); if (audio === a) audio = null; finish(); };
      a.onerror = useDeviceVoice;
      a.play().catch(useDeviceVoice);
    });
  });
}

export function speakDialogueB(text: string, rate = useSettingsStore.getState().rate): Promise<void> {
  if (useSettingsStore.getState().voiceMode === 'device') return speakAsync(text, rate);
  stopSpeak();
  const my = token;
  return new Promise((resolve) => {
    let done = false;
    let objectUrl: string | undefined;
    const release = () => {
      if (objectUrl) { URL.revokeObjectURL(objectUrl); objectUrl = undefined; }
    };
    const finish = () => {
      if (done) return;
      done = true;
      release();
      if (settle === finish) settle = null;
      resolve();
    };
    // B 음성이 없거나 재생에 실패하면 기존 기본 음성 경로로 넘긴다.
    const usePrimary = () => {
      if (done) return;
      done = true;
      release();
      if (settle === finish) settle = null;
      void speakAsync(text, rate).then(resolve, () => resolve());
    };
    settle = finish;
    void enBMp3Url(text).then(async (url) => {
      if (my !== token) return finish();
      if (!url) return usePrimary();
      const stored = await readStoredAudio(url);
      if (my !== token) return finish();
      if (stored?.size) objectUrl = URL.createObjectURL(stored);
      const a = getAudio();
      a.pause();
      a.currentTime = 0;
      a.muted = false;
      if (!objectUrl) a.crossOrigin = 'anonymous';
      a.src = objectUrl ?? url;
      a.playbackRate = rate;
      a.volume = useSettingsStore.getState().ttsVolume;
      audio = a;
      let started = false;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const fallback = () => {
        if (timer) clearTimeout(timer);
        if (my !== token || audio !== a) return;
        audio = null;
        usePrimary();
      };
      timer = setTimeout(() => { if (!started) fallback(); }, 1800);
      a.onplaying = () => { started = true; if (timer) clearTimeout(timer); };
      a.onended = () => { if (timer) clearTimeout(timer); if (audio === a) audio = null; finish(); };
      a.onerror = fallback;
      a.play().catch(fallback);
    });
  });
}

export function speak(text: string, rate = useSettingsStore.getState().rate, voiceUri: string | null = useSettingsStore.getState().voiceUri) {
  void speakAsync(text, rate, voiceUri);
}

void loadManifest();
void loadBManifest();

// 앱이 백그라운드로 가거나 닫히면 TTS와 편하게 듣기 오디오를 즉시 멈춘다.
// 모바일 PWA는 백그라운드에서도 페이지가 살아 있어 재생이 남을 수 있다.
if (typeof document !== 'undefined') {
  const stopOnHide = () => {
    if (document.visibilityState === 'hidden') stopSpeak();
  };
  document.addEventListener('visibilitychange', stopOnHide);
  window.addEventListener('pagehide', stopSpeak);
}
