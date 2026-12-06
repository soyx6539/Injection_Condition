import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { MAIL_ATTACH_NOTICE_TITLE } from '../exportUtils';

/** 메일·공유 버튼 아래에 띄우는 안내. 메일은 첨부할 파일명까지 크게 보여 준다. */
export type ShareNotice =
  | { kind: 'mail'; fileName: string; /** 안내 첫 줄(기본은 엑셀) */ title?: string }
  | { kind: 'share'; message: string };

type Props = {
  notice: ShareNotice;
  onClose: () => void;
};

/**
 * 파일 자동 첨부가 안 되는 환경에서 "어떤 파일을 직접 첨부해야 하는지"를
 * 놓치지 않도록 눈에 띄게 보여 주는 앰버색 카드.
 */
export function ShareNoticeCard({ notice, onClose }: Props) {
  const cardRef = useRef<HTMLDivElement>(null);

  // 화면 아래쪽에 생기는 안내라, 나타날 때 놓치지 않도록 조금만 스크롤해 보여 준다.
  useEffect(() => {
    cardRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, []);

  return (
    <div
      ref={cardRef}
      role="status"
      aria-live="polite"
      className="relative col-span-2 rounded-md border border-[#CBD5E1] border-l-4 border-l-amber-500 bg-amber-50 px-3.5 py-3 pr-10 text-left shadow-sm"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="첨부 안내 닫기"
        className="absolute right-1.5 top-1.5 rounded-full p-1.5 text-amber-700 transition-colors hover:bg-amber-100 active:scale-95"
      >
        <X size={14} />
      </button>
      {notice.kind === 'mail' ? (
        <>
          <p className="text-[13px] font-bold leading-snug text-amber-900">{notice.title ?? MAIL_ATTACH_NOTICE_TITLE}</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-amber-900">
            메일 작성 화면에서 '다운로드' 폴더의{' '}
            <span className="break-all rounded bg-amber-100 px-1.5 py-0.5 font-bold ring-1 ring-amber-300">
              [{notice.fileName}]
            </span>{' '}
            파일을 직접 첨부해 주세요.
          </p>
        </>
      ) : (
        <p className="text-[12px] leading-relaxed text-amber-800">{notice.message}</p>
      )}
    </div>
  );
}
