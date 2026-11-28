import { create } from 'zustand';
import { persist } from 'zustand/middleware';

type FontSize = 'md' | 'lg' | 'xl';

export type SettingsData = {
  showEn: boolean;
  showKo: boolean;
  showChunks: boolean;
  fontSize: FontSize;
  rate: number;
  voiceMode: 'device' | 'recorded';
  voiceUri: string | null;
  readKoreanInLessons: boolean;
  readKoreanInPractice: boolean;
  koreanVoiceUri: string | null;
  koreanRate: number;
};

export const KOREAN_AUDIO_DEFAULTS = {
  readKoreanInLessons: true,
  readKoreanInPractice: false,
  koreanVoiceUri: null,
  koreanRate: 1,
};

export const PLAYBACK_RATE_RANGE = { min: 0.6, max: 1.4, step: 0.05 };

export function isPlaybackRate(value: unknown): value is number {
  const { min, max, step } = PLAYBACK_RATE_RANGE;
  if (typeof value !== 'number' || value < min || value > max) return false;
  const steps = (value - min) / step;
  return Math.abs(steps - Math.round(steps)) < 1e-9;
}

type S = SettingsData & {
  setVoiceMode: (v: 'device' | 'recorded') => void;
  setVoiceUri: (v: string | null) => void;
  setKoreanVoiceUri: (v: string | null) => void;
  setKoreanRate: (v: number) => void;
  toggle: (k: 'showEn' | 'showKo' | 'showChunks' | 'readKoreanInLessons' | 'readKoreanInPractice') => void;
  setFontSize: (v: FontSize) => void;
  setRate: (v: number) => void;
};

export const useSettingsStore = create<S>()(
  persist(
    (set) => ({
      showEn: true,
      showKo: true,
      showChunks: true,
      fontSize: 'md',
      rate: 1,
      voiceMode: 'device',
      ...KOREAN_AUDIO_DEFAULTS,
      setVoiceMode: (voiceMode) => set({ voiceMode }),
      voiceUri: null,
      setVoiceUri: (voiceUri) => set({ voiceUri }),
      setKoreanVoiceUri: (koreanVoiceUri) => set({ koreanVoiceUri }),
      setKoreanRate: (koreanRate) => set({ koreanRate }),
      toggle: (k) => set((s) => ({ [k]: !s[k] }) as Partial<S>),
      setFontSize: (fontSize) => set({ fontSize }),
      setRate: (rate) => set({ rate }),
    }),
    { name: 'engspeak-settings' },
  ),
);
