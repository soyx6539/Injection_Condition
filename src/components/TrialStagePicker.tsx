import { useEffect, useRef, useState } from 'react';
import { Hash } from 'lucide-react';
import type { TryStage } from '../types';
import { TRY_STAGES } from '../types';

interface Props {
  tryStage: TryStage;
  onChange: (t: TryStage) => void;
}

export function TrialStagePicker({ tryStage, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('touchstart', close);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative print:hidden">
      <div className="text-[11px] font-medium text-slate-500">트라이 차수</div>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`mt-0.5 flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-[13px] font-bold transition-colors ${
          tryStage
            ? 'bg-blue-600/10 text-blue-700 ring-1 ring-blue-300'
            : 'bg-white text-slate-400 ring-1 ring-dashed ring-slate-300'
        }`}
      >
        <span className="flex items-center gap-1.5">
          <Hash size={13} className={tryStage ? 'text-blue-500' : 'text-slate-400'} />
          {tryStage || '차수 선택'}
        </span>
        <span className="text-[10px] text-slate-400">탭</span>
      </button>
      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg">
          <div className="grid grid-cols-5 gap-1">
            {TRY_STAGES.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  onChange(t);
                  setOpen(false);
                }}
                className={`rounded-lg py-2 text-[12px] font-bold transition-colors ${
                  tryStage === t
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-blue-100 hover:text-blue-700'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
