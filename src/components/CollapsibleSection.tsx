import { useEffect, useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface SectionProps {
  title: React.ReactNode;
  icon?: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  /** 이미지로 저장할 때처럼 모든 섹션을 펼쳐서 보여 줘야 할 때(사용자의 접힘 상태는 건드리지 않는다). */
  forceOpen?: boolean;
  /**
   * 사진에서 값을 읽어 채운 직후처럼 모든 섹션을 한 번에 펼칠 때 쓰는 신호.
   * 값이 커질 때마다 펼치므로, 이후 사용자가 개별 섹션을 다시 접는 것은 그대로 둔다.
   */
  expandSignal?: number;
}

export function CollapsibleSection({
  title, icon, children, defaultOpen = false, forceOpen = false, expandSignal = 0,
}: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const expanded = forceOpen || open;

  // AI 자동 채우기로 값이 들어오면 접혀 있던 섹션도 펼쳐서 채워진 내용이 바로 보이게 한다.
  useEffect(() => {
    if (expandSignal > 0) setOpen(true);
  }, [expandSignal]);

  return (
    <div className="cad-card overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between px-3.5 py-3 text-left transition-colors hover:bg-[#f2f6fc]"
      >
        <span className="flex items-center gap-2 text-[16px] font-extrabold tracking-tight text-[#1E293B]">
          {icon}
          {title}
        </span>
        <ChevronDown
          size={18}
          className={`text-slate-400 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
        />
      </button>
      {expanded && <div className="border-t border-[#dbe3ec] bg-white/60 px-3 py-3">{children}</div>}
    </div>
  );
}
