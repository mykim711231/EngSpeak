import React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App';
import { useProgressStore } from './stores/useProgressStore';
import { useReviewStore } from './stores/useReviewStore';
import { useSettingsStore } from './stores/useSettingsStore';
import './index.css';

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

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>,
);
