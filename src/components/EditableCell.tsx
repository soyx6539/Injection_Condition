import { useState } from 'react';

interface EditableCellProps {
  value: string;
  onChange: (v: string) => void;
  formatDisplay?: (value: string) => string;
  align?: 'left' | 'center' | 'right';
  width?: string;
  /** 'display'는 Total C/T처럼 크게 보여 주는 수치 창에 쓴다. */
  variant?: 'cell' | 'display';
}

export function EditableCellText({
  value,
  onChange,
  formatDisplay,
  align = 'center',
  width = 'w-full',
  variant = 'cell',
}: EditableCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  const commit = () => {
    setEditing(false);
    if (draft !== value) onChange(draft);
  };

  const alignClass = align === 'left' ? 'text-left' : align === 'right' ? 'text-right' : 'text-center';
  const displayClass = variant === 'display'
    ? `cad-mono rounded px-1 text-[17px] font-bold tracking-[0.06em] text-[#1E293B] ${alignClass}`
    : `truncate rounded-md px-1.5 py-1 text-[12px] text-slate-800 ${alignClass}`;
  const inputClass = variant === 'display'
    ? 'cad-mono border border-[#1D4ED8] bg-white px-1 text-[17px] font-bold text-[#1E293B] outline-none ring-2 ring-[#dbe6ff]'
    : 'border border-[#1D4ED8] bg-white px-1.5 py-1 text-[12px] text-slate-900 outline-none ring-2 ring-[#dbe6ff]';

  if (editing) {
    return (
      <input
        type="text"
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.key === 'Escape') {
            setDraft(value);
            setEditing(false);
          }
        }}
        inputMode="text"
        className={`min-w-0 rounded-md ${inputClass} ${width}`}
      />
    );
  }

  const displayValue = formatDisplay?.(value) ?? value;
  return (
    <button
      type="button"
      onClick={() => {
        setDraft(value);
        setEditing(true);
      }}
      className={`min-w-0 transition-colors hover:bg-blue-50 active:bg-blue-100 ${displayClass} ${width}`}
      title="탭해서 수정"
    >
      {displayValue || <span className="text-slate-300">—</span>}
    </button>
  );
}

type RowCellProps = Pick<EditableCellProps, 'value' | 'onChange' | 'formatDisplay'>;

export function RowCell({ value, onChange, formatDisplay }: RowCellProps) {
  return (
    <td className="border-b border-[#e6ecf3] p-0">
      <EditableCellText value={value} onChange={onChange} formatDisplay={formatDisplay} />
    </td>
  );
}
