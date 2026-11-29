import { useId } from 'react';
import { LISTENING_TARGETS, type ListeningTarget } from '../lib/listeningTargets';

export default function ListeningTargetSelector({ value, onChange, enabled }: {
  value: ListeningTarget;
  onChange: (value: ListeningTarget) => void;
  enabled?: (value: ListeningTarget) => boolean;
}) {
  const labelId = useId();
  return (
    <div className="space-y-2">
      <p id={labelId} className="text-sm font-semibold">학습 대상</p>
      <div role="group" aria-labelledby={labelId} className="grid grid-cols-3 gap-2">
        {LISTENING_TARGETS.map(([target, label]) => (
          <button key={target} type="button" aria-pressed={value === target}
            disabled={enabled ? !enabled(target) : false}
            onClick={() => onChange(target)}
            className={`whitespace-nowrap rounded-full border px-1 py-2 text-xs sm:px-3 sm:text-sm font-semibold disabled:opacity-40 ${value === target ? 'border-brand bg-brand text-white' : 'border-slate-200 bg-white text-slate-600'}`}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
