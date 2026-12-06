import { useEffect, useRef, useState } from 'react';
import { Hash, ChevronDown, Check, CornerDownLeft, PencilLine } from 'lucide-react';
import { TRY_STAGES, normalizeTryStage } from '../types';

interface Props {
  value: string;
  onChange: (t: string) => void;
  /** 보고서 탭처럼 좁은 자리에 넣을 때 */
  compact?: boolean;
}

/**
 * 트라이 차수(Try) 선택. 박스를 누르면 아래로 T1~T5가 펼쳐지고,
 * T6 이상은 목록 맨 아래 '직접 입력'에서 숫자로 넣는다.
 * 사출조건표 탭과 시사출 보고서 탭이 같은 값을 함께 쓴다.
 *
 * 네이티브 <select> 대신 React 커스텀 드롭다운을 쓴다 — html2canvas 캡처에서
 * 네이티브 select가 깨지던 문제가 없고, CAD 실버 UI 톤도 그대로 유지된다.
 */
export function TryStageSelector({ value, onChange, compact = false }: Props) {
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const close = () => {
    setOpen(false);
    setCustomOpen(false);
    setError('');
    setDraft('');
  };

  const select = (t: string) => {
    onChange(t);
    close();
  };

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
    onChange(next);
    close();
  };

  // 바깥을 누르거나 Esc를 누르면 닫는다.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  // '직접 입력'을 고르면 숫자 칸에 바로 커서를 둔다.
  useEffect(() => {
    if (customOpen) inputRef.current?.focus();
  }, [customOpen]);

  return (
    <div
      ref={rootRef}
      className={compact ? 'py-0.5' : 'px-3 py-3'}
      /* 펼친 목록이 아래 카드에 가리지 않도록 이 칸을 위로 올린다 */
      style={open ? { zIndex: 40 } : undefined}
    >
      <div className="relative">
        <button
          type="button"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-label={`트라이 차수 선택 (현재 ${value})`}
          onClick={() => (open ? close() : setOpen(true))}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown' && !open) {
              event.preventDefault();
              setOpen(true);
            }
          }}
          className={`cad-field try-stage-trigger flex w-full items-center justify-between gap-2 rounded-md text-left transition-colors hover:border-[#94a3b8] active:scale-[0.995] ${
            compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
          }`}
        >
          <span className="flex min-w-0 items-center gap-1.5">
            <Hash size={compact ? 12 : 14} className="shrink-0 text-[#1D4ED8]" />
            <span
              className={`truncate font-bold text-slate-700 ${
                compact ? 'text-[11px]' : 'text-[12px]'
              }`}
            >
              트라이 차수{' '}
              <span
                className="font-medium text-slate-400"
                style={compact ? { fontSize: '10px' } : undefined}
              >
                (Try)
              </span>
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span
              className={`cad-mono font-bold text-[#1D4ED8] ${
                compact ? 'text-[13px]' : 'text-[15px]'
              }`}
            >
              {value}
            </span>
            <ChevronDown
              size={compact ? 14 : 16}
              className={`try-stage-caret text-slate-500 transition-transform ${
                open ? 'rotate-180' : ''
              }`}
            />
          </span>
        </button>

        {open && (
          <div
            role="listbox"
            aria-label="트라이 차수 선택"
            className="try-stage-menu absolute inset-x-0 mt-1 overflow-hidden rounded-md border border-[#94a3b8] bg-white shadow-[0_10px_26px_rgba(15,23,42,0.2)]"
          >
            {TRY_STAGES.map((t) => {
              const active = value === t;
              return (
                <button
                  key={t}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => select(t)}
                  className={`cad-mono flex w-full items-center justify-between px-3 text-left text-[13.5px] font-bold transition-colors ${
                    compact ? 'py-1.5' : 'py-2'
                  } ${
                    active
                      ? 'bg-[#eff4ff] text-[#1D4ED8]'
                      : 'text-slate-700 hover:bg-slate-50 active:bg-slate-100'
                  }`}
                >
                  {t}
                  {active && <Check size={14} className="text-[#1D4ED8]" />}
                </button>
              );
            })}

            <div className="border-t border-[#dbe3ec]">
              {customOpen ? (
                <div className="px-2 py-2">
                  <div className="flex items-center gap-1.5">
                    <div className="cad-field flex min-w-0 flex-1 items-center rounded px-2">
                      <span className="cad-mono text-[13px] font-bold text-slate-400">T</span>
                      <input
                        ref={inputRef}
                        type="text"
                        inputMode="numeric"
                        maxLength={3}
                        value={draft}
                        aria-label="트라이 차수 직접 입력 (T6 이상)"
                        placeholder="6 ~ 999"
                        onChange={(event) => {
                          const onlyDigits = event.currentTarget.value
                            .replace(/\D/g, '')
                            .slice(0, 3);
                          setDraft(onlyDigits);
                          if (error) setError('');
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault();
                            apply();
                          }
                        }}
                        className="cad-mono w-full min-w-0 bg-transparent py-1 text-[13.5px] font-bold text-slate-800 outline-none placeholder:font-medium placeholder:text-slate-400"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={apply}
                      className="cad-btn-secondary flex shrink-0 items-center gap-1 rounded px-2.5 py-1.5 text-[12px] font-bold active:scale-[0.97]"
                    >
                      <CornerDownLeft size={12} />
                      적용
                    </button>
                  </div>
                  {error && (
                    <p className="mt-1 text-[11px] font-medium text-red-600">{error}</p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setCustomOpen(true)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-[12.5px] font-semibold text-slate-600 hover:bg-slate-50 active:bg-slate-100"
                >
                  <span className="flex items-center gap-1.5">
                    <PencilLine size={13} className="text-slate-400" />
                    직접 입력
                    <span className="font-medium text-slate-400">(T6 ~ 999)</span>
                  </span>
                  <ChevronDown size={13} className="-rotate-90 text-slate-400" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {!compact && !open && (
        <p className="mt-1.5 text-[11px] text-slate-400">
          선택한 차수는 보고서·PPTX 제목과 엑셀·이미지 파일명에 함께 들어갑니다
        </p>
      )}
    </div>
  );
}
