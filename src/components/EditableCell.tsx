import { useState } from 'react';

interface EditableCellProps {
  value: string;
  onChange: (v: string) => void;
  formatDisplay?: (value: string) => string;
  align?: 'left' | 'center' | 'right';
  width?: string;
}

export function EditableCellText({ value, onChange, formatDisplay, align = 'center', width = 'w-full' }: EditableCellProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);

  const commit = () => {
    setEditing(false);
    if (draft !== value) onChange(draft);
  };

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
        className={`min-w-0 rounded-md border border-blue-500 bg-white px-1.5 py-1 text-[12px] text-blue-900 outline-none ring-2 ring-blue-100 ${width}`}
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
      className={`min-w-0 truncate rounded-md px-1.5 py-1 text-[12px] text-slate-800 transition-colors hover:bg-blue-50 active:bg-blue-100 ${width}`}
      title="탭해서 수정"
    >
      {displayValue || <span className="text-slate-300">—</span>}
    </button>
  );
}

type RowCellProps = Pick<EditableCellProps, 'value' | 'onChange'>;

export function RowCell({ value, onChange }: RowCellProps) {
  return (
    <td className="border-b border-slate-100 p-0">
      <EditableCellText value={value} onChange={onChange} />
    </td>
  );
}
