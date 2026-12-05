import { useState } from 'react';
import { ChevronDown } from 'lucide-react';

interface SectionProps {
  title: React.ReactNode;
  icon?: React.ReactNode;
  children: React.ReactNode;
  defaultOpen?: boolean;
  /** 이미지로 저장할 때처럼 모든 섹션을 펼쳐서 보여 줘야 할 때(사용자의 접힘 상태는 건드리지 않는다). */
  forceOpen?: boolean;
}

export function CollapsibleSection({ title, icon, children, defaultOpen = false, forceOpen = false }: SectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  const expanded = forceOpen || open;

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
