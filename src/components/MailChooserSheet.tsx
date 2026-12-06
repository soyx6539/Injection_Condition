import { ExternalLink, Mail, X } from 'lucide-react';

type Props = {
  open: boolean;
  onClose: () => void;
  /** 기본 메일 앱(mailto)으로 열기 */
  onMail: () => void;
  /** Gmail 작성 화면 새 탭으로 열기 */
  onGmail: () => void;
  /** 시트 맨 아래 안내 — 어떤 파일을 직접 첨부해야 하는지 */
  hint: string;
};

/**
 * `메일로 보내기`를 눌렀을 때 화면 아래에서 올라오는 선택 시트.
 * 사출조건표 탭(엑셀)과 시사출 보고서 탭(PPTX)이 같은 모양·같은 선택지를 쓰도록 한 곳에 모아 둔다.
 */
export function MailChooserSheet({ open, onClose, onMail, onGmail, hint }: Props) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/25 px-3 pb-3"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="메일 보내기 방법 선택"
        className="cad-card w-full max-w-lg p-3"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-extrabold text-[#1E293B]">메일 앱을 골라 주세요</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="메일 선택 닫기"
            className="rounded p-1 text-slate-400 hover:bg-[#f2f6fc]"
          >
            <X size={16} />
          </button>
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onMail}
            className="cad-btn-secondary flex items-center justify-center gap-1.5 rounded-lg py-3 text-[13px] font-bold transition-transform active:scale-[0.97]"
          >
            <Mail size={16} />
            기본 메일 앱
          </button>
          <button
            type="button"
            onClick={onGmail}
            className="cad-btn-secondary flex items-center justify-center gap-1.5 rounded-lg py-3 text-[13px] font-bold transition-transform active:scale-[0.97]"
          >
            <ExternalLink size={16} />
            Gmail로 열기
          </button>
        </div>
        <p className="mt-2 text-[11px] leading-snug text-slate-500">{hint}</p>
      </div>
    </div>
  );
}
