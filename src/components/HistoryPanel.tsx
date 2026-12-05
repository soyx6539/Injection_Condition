import { useState } from 'react';
import { History, Trash2, FolderOpen, X } from 'lucide-react';
import type { HistoryEntry } from '../types';

interface Props {
  open: boolean;
  entries: HistoryEntry[];
  onClose: () => void;
  onLoad: (entry: HistoryEntry) => void;
  onDelete: (id: string) => void;
}

export function HistoryPanel({ open, entries, onClose, onLoad, onDelete }: Props) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center">
      <div className="flex max-h-[70vh] w-full max-w-md flex-col rounded-t-3xl bg-white shadow-xl sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-100 p-5 pb-3">
          <h2 className="flex items-center gap-2 text-[17px] font-bold text-slate-900">
            <History size={19} className="text-blue-600" />
            저장 이력
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100"
            aria-label="닫기"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 space-y-2 overflow-y-auto p-4">
          {entries.length === 0 && (
            <p className="py-8 text-center text-[13px] text-slate-400">저장된 이력이 없습니다.</p>
          )}
          {entries.map((e) => (
            <div key={e.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-3">
              <div className="min-w-0">
                <div className="break-all text-[14px] font-semibold text-slate-800">{e.fileName || e.mold}</div>
                <div className="text-[11px] text-slate-400">
                  {new Date(e.savedAt).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })}
                </div>
              </div>
              <div className="flex shrink-0 gap-1.5">
                {confirmId === e.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(e.id);
                        setConfirmId(null);
                      }}
                      className="rounded-lg bg-red-50 px-2.5 py-1.5 text-[12px] font-semibold text-red-600"
                    >
                      삭제 확인
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(null)}
                      className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[12px] font-medium text-slate-500"
                    >
                      취소
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onLoad(e)}
                      className="flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1.5 text-[12px] font-semibold text-blue-700 transition-colors hover:bg-blue-100"
                    >
                      <FolderOpen size={13} />
                      불러오기
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmId(e.id)}
                      className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600"
                      aria-label="삭제"
                    >
                      <Trash2 size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
