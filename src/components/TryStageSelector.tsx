import { useState } from 'react';
import { Hash, CornerDownLeft } from 'lucide-react';
import { TRY_STAGES, normalizeTryStage } from '../types';

interface Props {
  value: string;
  onChange: (t: string) => void;
  /** 보고서 탭처럼 좁은 자리에 넣을 때 */
  compact?: boolean;
}

/**
 * 트라이 차수(Try) 선택. T1~T5는 한 번에 누르고, T6 이상은 직접 입력한다.
 * 사출조건표 탭과 시사출 보고서 탭이 같은 값을 함께 쓴다.
 */
export function TryStageSelector({ value, onChange, compact = false }: Props) {
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const isQuick = TRY_STAGES.includes(value);

  const apply = () => {
    if (!draft.trim()) {
      setError('차수 숫자를 입력해 주세요');
      return;
    }
    const next = normalizeTryStage(draft);
    if (!next) {
      setError('T1 ~ T999 사이 숫자만 넣을 수 있습니다');
      return;
    }
    setError('');
    setDraft('');
    onChange(next);
  };

  return (
    <div className={compact ? 'py-1' : 'px-3 py-3'}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12px] font-bold text-slate-700">
          <Hash size={14} className="text-[#1D4ED8]" />
          트라이 차수 <span className="font-medium text-slate-400">(Try)</span>
        </span>
        <span className="cad-mono rounded-md border border-[#bfd0ea] bg-[#eff4ff] px-2 py-0.5 text-[12.5px] font-bold text-[#1D4ED8]">
          {value}
        </span>
      </div>

      <div className={`mt-2 grid grid-cols-5 ${compact ? 'gap-1' : 'gap-1.5'}`}>
        {TRY_STAGES.map((t) => {
          const active = value === t;
          return (
            <button
              key={t}
              type="button"
              aria-pressed={active}
              onClick={() => {
                setError('');
                onChange(t);
              }}
              className={`cad-mono rounded-md py-2 text-[13px] font-bold transition-transform active:scale-[0.96] ${
                active
                  ? 'cad-btn-primary'
                  : 'cad-tab hover:border-[#94a3b8] hover:text-[#1D4ED8]'
              }`}
            >
              {t}
            </button>
          );
        })}
      </div>

      <div className="mt-2 flex items-center gap-1.5">
        <span className="shrink-0 text-[11px] font-medium text-slate-500">직접 입력</span>
        <div className="cad-field flex min-w-0 flex-1 items-center rounded-md px-2">
          <span className="cad-mono text-[13px] font-bold text-slate-400">T</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={3}
            value={draft}
            aria-label="트라이 차수 직접 입력 (T6 이상)"
            placeholder={isQuick ? '6 ~ 999' : '차수 숫자'}
            onChange={(event) => {
              const onlyDigits = event.currentTarget.value.replace(/\D/g, '').slice(0, 3);
              setDraft(onlyDigits);
              if (error) setError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                apply();
              }
            }}
            className="cad-mono w-full min-w-0 bg-transparent py-1.5 text-[13.5px] font-bold text-slate-800 outline-none placeholder:font-medium placeholder:text-slate-400"
          />
        </div>
        <button
          type="button"
          onClick={apply}
          className="cad-btn-secondary flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1.5 text-[12px] font-bold active:scale-[0.97]"
        >
          <CornerDownLeft size={12} />
          적용
        </button>
      </div>

      {error ? (
        <p className="mt-1 text-[11px] font-medium text-red-600">{error}</p>
      ) : (
        !compact && (
          <p className="mt-1 text-[11px] text-slate-400">
            선택한 차수는 보고서·PPTX 제목과 엑셀·이미지 파일명에 함께 들어갑니다
          </p>
        )
      )}
    </div>
  );
}
