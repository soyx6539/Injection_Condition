import { Download, Mail, Share2, Save, ClipboardCheck } from 'lucide-react';

interface Props {
  title: string;
  text: string;
  onDownload: () => void;
  onMail: () => void;
  onShare: () => void;
  onCopy: () => void;
  onPrint: () => void;
  /** PPTX를 저장하기 전에는 메일·공유를 잠근다(사출조건표 탭의 엑셀 저장 잠금과 같은 방식). */
  mailDisabled?: boolean;
  shareDisabled?: boolean;
  /** 잠겨 있을 때 버튼 바로 아래에 보여 줄 안내 */
  disabledHint?: string;
}

export function ExportButtons({
  title, text, onDownload, onMail, onShare, onCopy, onPrint,
  mailDisabled = false, shareDisabled = false, disabledHint,
}: Props) {
  return (
    <div className="mt-4 space-y-2.5 print:hidden">
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onMail}
          disabled={mailDisabled}
          className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-[14px] font-semibold text-white shadow-sm shadow-blue-600/20 transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <Mail size={17} />
          메일로 보내기
        </button>
        <button
          type="button"
          onClick={onShare}
          disabled={shareDisabled}
          className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 py-3 text-[14px] font-semibold text-white transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <Share2 size={17} />
          폰 공유하기
        </button>
        <button
          type="button"
          onClick={onCopy}
          className="flex items-center justify-center gap-2 rounded-xl bg-white py-3 text-[14px] font-semibold text-blue-700 ring-1 ring-blue-200 transition-transform active:scale-[0.97]"
        >
          <ClipboardCheck size={17} />
          텍스트 요약 복사
        </button>
        <button
          type="button"
          onClick={onPrint}
          className="flex items-center justify-center gap-2 rounded-xl bg-white py-3 text-[14px] font-semibold text-blue-700 ring-1 ring-blue-200 transition-transform active:scale-[0.97]"
        >
          <Download size={17} />
          인쇄 / PDF 저장
        </button>
      </div>
      {(mailDisabled || shareDisabled) && disabledHint && (
        <p className="col-span-2 text-center text-[12px] text-slate-500">{disabledHint}</p>
      )}
      <button
        type="button"
        onClick={onDownload}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-blue-300 bg-blue-50 py-3 text-[14px] font-semibold text-blue-700 transition-colors hover:bg-blue-100"
      >
        <Save size={17} />
        {text}
      </button>
      <p className="text-center text-[11px] text-slate-400">{title}</p>
    </div>
  );
}
