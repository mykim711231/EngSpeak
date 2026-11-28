import { useEffect, useRef, useState } from 'react';

const url = 'https://mykim711231.github.io/EngSpeak/';

export default function InviteQrModal({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [copyStatus, setCopyStatus] = useState('');

  useEffect(() => {
    const element = dialog.current;
    const opener = document.activeElement;
    element?.showModal();
    return () => {
      if (element?.open) element.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyStatus('주소를 복사했어요.');
    } catch {
      setCopyStatus('아래 주소를 선택해 복사해 주세요.');
    }
  };

  return (
    <dialog ref={dialog} aria-labelledby="qr-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="fixed inset-x-0 bottom-0 top-auto m-0 mx-auto max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] max-w-md rounded-2xl border bg-white p-0 text-slate-800 shadow-xl backdrop:bg-black/50 sm:inset-y-0 sm:my-auto">
      <div className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id="qr-title" className="text-xl font-bold">QR 코드로 공유하기</h2>
          <button type="button" onClick={onClose} className="rounded-full border border-slate-200 px-3 py-1 text-sm">닫기</button>
        </div>
        <p className="text-sm">휴대폰 카메라로 QR 코드를 비추면 EngSpeak가 열려요.</p>
        <img src={`${import.meta.env.BASE_URL}icons/engspeak-qr.svg`} width={224} height={224} alt="EngSpeak 주소 QR 코드" className="mx-auto w-56 max-w-full" />
        <div className="space-y-2 border-t border-slate-200 pt-3">
          <p className="select-all break-all text-sm">{url}</p>
          <button type="button" onClick={() => void copy()} className="rounded-full border border-brand px-3 py-1.5 text-sm font-semibold text-brand">주소 복사</button>
          {copyStatus && <p role="status" className="text-sm text-slate-600">{copyStatus}</p>}
        </div>
      </div>
    </dialog>
  );
}
