import { useEffect, useState } from 'react';
import appPackage from '../../package.json';

type Status = 'idle' | 'checking' | 'current' | 'pending' | 'ready' | 'offline' | 'unavailable' | 'error';

const messages: Record<Status, string> = {
  idle: '인터넷에 연결되면 새 버전을 확인할 수 있어요.',
  checking: '새 버전을 확인하고 있어요…',
  current: '새 업데이트가 없어요.',
  pending: '새 버전을 준비하고 있어요.',
  ready: '새 버전이 준비됐어요.',
  offline: '인터넷에 연결한 뒤 다시 확인해 주세요.',
  unavailable: '서비스 워커를 준비 중이에요. 앱을 다시 열어 확인해 주세요.',
  error: '업데이트를 확인하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
};

export default function AppUpdate({ compact = false }: { compact?: boolean }) {
  const supported = window.isSecureContext && 'serviceWorker' in navigator;
  const [status, setStatus] = useState<Status>('idle');
  useEffect(() => {
    if (!supported) return;
    let controller = navigator.serviceWorker.controller;
    const onChange = () => {
      const next = navigator.serviceWorker.controller;
      if (controller && next && next !== controller) setStatus('ready');
      controller = next;
    };
    navigator.serviceWorker.addEventListener('controllerchange', onChange);
    return () => navigator.serviceWorker.removeEventListener('controllerchange', onChange);
  }, [supported]);

  const check = async () => {
    if (!navigator.onLine) { setStatus('offline'); return; }
    setStatus('checking');
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (!registration) { setStatus('unavailable'); return; }
      const updated = await registration.update();
      setStatus((previous) => {
        if (previous === 'ready') return previous;
        return updated.installing || updated.waiting ? 'pending' : 'current';
      });
    } catch {
      setStatus('error');
    }
  };

  if (compact && status !== 'ready') return null;

  return (
    <section className={compact ? 'mx-4 mt-2 rounded-xl border border-brand-200 bg-brand-50 p-3 space-y-2 text-sm' : 'card space-y-2'}>
      {!compact && <h2 className="font-bold">앱 업데이트</h2>}
      {!compact && <p className="text-xs text-slate-500">현재 앱 버전 {appPackage.version}</p>}
      <p role="status" className="text-sm text-slate-600">{supported ? messages[status] : '이 브라우저에서는 앱 업데이트를 확인할 수 없어요.'}</p>
      {status === 'ready' ? (
        <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-brand px-3 py-1.5 text-sm font-semibold text-white">새 버전 적용·다시 열기</button>
      ) : (
        <button type="button" disabled={!supported || status === 'checking'} onClick={() => void check()}
          className="rounded-full border border-brand px-3 py-1.5 text-sm font-semibold text-brand disabled:opacity-40">업데이트 확인</button>
      )}
    </section>
  );
}
