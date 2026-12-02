import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { useProgressStore } from './stores/useProgressStore';
import { useReviewStore } from './stores/useReviewStore';
import { useSettingsStore } from './stores/useSettingsStore';
import './index.css';
import { useOfflineStore } from './stores/useOfflineStore';
import { isStandalone, maybeOpenInChrome } from './lib/inapp';

maybeOpenInChrome();

// 기존 EngTalk 저장 키를 EngSpeak 키로 한 번만 옮긴다.
const stores = { settings: useSettingsStore, progress: useProgressStore, review: useReviewStore };
try {
  for (const [key, store] of Object.entries(stores)) {
    const old = localStorage.getItem(`engtalk-${key}`);
    if (!old || localStorage.getItem(`engspeak-${key}`)) continue;
    localStorage.setItem(`engspeak-${key}`, old);
    void store.persist.rehydrate();
  }
} catch {
  // In a browser with blocked storage, keep the current session usable.
}

// 설치 앱이 설정 딥링크로 다시 열려도 새 실행은 홈에서 시작한다.
if (isStandalone() && /^#\/settings(?:[/?]|$)/.test(window.location.hash)) {
  const base = import.meta.env.BASE_URL;
  const entry = window.location.pathname === `${base}browser.html` ? `${base}browser.html` : base;
  window.history.replaceState(window.history.state, '', new URL(entry, window.location.origin).href);
}

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);

// 화면을 먼저 그린 뒤 유휴 시간에 오프라인 준비를 시작한다.
// lib/pwa(오프라인·TTS·콘텐츠 로더)는 동적 import 로 분리해 초기 번들에서 뺀다.
const startOffline = () => void import('./lib/pwa')
  .then((mod) => mod.startOfflineFeatures())
  .catch(() => useOfflineStore.setState({ core: 'error' }));
const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
if (idle) idle(startOffline, { timeout: 2000 });
else window.setTimeout(startOffline, 1200);
