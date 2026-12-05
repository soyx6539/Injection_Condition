import { useState } from 'react';
import { X, Eye, EyeOff, Check } from 'lucide-react';
import { getAiKey, getAiProvider, setAiKey, setAiProvider } from '../storage';

interface Props {
  open: boolean;
  onClose: () => void;
  onSave: () => void;
}

export function SettingsModal({ open, onClose, onSave }: Props) {
  const [provider, setProvider] = useState<'gemini' | 'openai'>(getAiProvider());
  const [key, setKey] = useState(getAiKey());
  const [show, setShow] = useState(false);
  const [saved, setSaved] = useState(false);

  if (!open) return null;

  const save = () => {
    setAiProvider(provider);
    setAiKey(key.trim());
    setSaved(true);
    onSave();
    setTimeout(() => {
      setSaved(false);
      onClose();
    }, 600);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/40 backdrop-blur-sm sm:items-center">
      <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-[17px] font-bold text-slate-900">AI 연결 설정</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-400 transition-colors hover:bg-slate-100"
            aria-label="닫기"
          >
            <X size={20} />
          </button>
        </div>

        <p className="mb-4 text-[13px] leading-relaxed text-slate-500">
          Vision AI로 사출기 화면과 name plate 사진을 읽어 조건표·보고서 정보를 채울 수 있습니다. 사진과 API 요청은 선택한 AI 제공업체로 전송되며, API 키는 이 폰의 브라우저에 저장됩니다.
        </p>

        <div className="mb-4 grid grid-cols-2 gap-2">
          {(['gemini', 'openai'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setProvider(p)}
              className={`rounded-xl border py-2.5 text-[14px] font-semibold transition-colors ${
                provider === p
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-blue-300'
              }`}
            >
              {p === 'gemini' ? 'Gemini' : 'OpenAI'}
            </button>
          ))}
        </div>

        <div className="relative mb-2">
          <input
            type={show ? 'text' : 'password'}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="API 키를 입력하세요"
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 pr-11 text-[14px] text-slate-800 outline-none transition-colors focus:border-blue-500 focus:bg-white"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-slate-400"
            aria-label="키 표시 전환"
          >
            {show ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        </div>
        <p className="mb-4 text-[11px] text-slate-400">키가 없어도 샘플 테스트와 직접 수정, CSV, 메일 기능은 모두 동작합니다.</p>

        <button
          type="button"
          onClick={save}
          className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[15px] font-semibold text-white transition-colors ${
            saved ? 'bg-emerald-500' : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {saved ? <Check size={18} /> : null}
          {saved ? '저장되었습니다' : '저장하기'}
        </button>
      </div>
    </div>
  );
}
