import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Settings, History, Download, Save, Mail, Share2, Camera, ClipboardCheck,
} from 'lucide-react';
import type { HistoryEntry, InjectionSheet, PhotoItem, PhotoTag } from './types';
import { createSampleSheet, emptySheet } from './sampleData';
import { downloadCsv, openMail, shareSheet } from './exportUtils';
import {
  deleteHistoryEntry, getAiKey, loadHistory, saveHistoryEntry,
} from './storage';
import { PhotoInput } from './components/PhotoInput';
import { SheetView } from './components/SheetView';
import { SettingsModal } from './components/SettingsModal';
import { HistoryPanel } from './components/HistoryPanel';
import { TrialReportView } from './components/TrialReportView';

export type Tab = 'photo' | 'sheet' | 'report';

export default function App() {
  const [tab, setTab] = useState<Tab>('photo');
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [sheet, setSheet] = useState<InjectionSheet>(() => emptySheet());
  const [aiConnected, setAiConnected] = useState(() => Boolean(getAiKey()));
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [toast, setToast] = useState('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 2200);
  }, []);

  useEffect(() => {
    document.documentElement.classList.add('app-bg');
  }, []);

  const addFiles = (files: FileList) => {
    const items: PhotoItem[] = [];
    Array.from(files).forEach((f) => {
      if (!f.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        setPhotos((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            dataUrl: String(reader.result),
            tag: '사출',
            fileName: f.name,
          },
        ]);
      };
      reader.readAsDataURL(f);
    });
    if (items.length === 0 && files.length > 0) showToast('사진을 추가합니다...');
  };

  const updateSheet = useCallback((fn: (draft: InjectionSheet) => void) => {
    setSheet((prev) => {
      const draft: InjectionSheet = JSON.parse(JSON.stringify(prev));
      fn(draft);
      return draft;
    });
  }, []);

  const loadSample = () => {
    setSheet(createSampleSheet());
    setTab('sheet');
    showToast('샘플 사출조건표(M224-034)를 불러왔습니다');
  };

  const handleSave = () => {
    const next = saveHistoryEntry(sheet.basic.mold.v, sheet);
    setHistory(next);
    showToast(`[${sheet.basic.mold.v || '미지정'}] 이력에 저장했습니다`);
  };

  const handleShare = async () => {
    const result = await shareSheet(sheet);
    if (result === 'copied') showToast('공유를 지원하지 않아 요약을 클립보드에 복사했습니다');
  };

  const savedMold = sheet.basic.mold.v.trim() || '금형 미지정';

  const actionButtons = useMemo(
    () => (
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => downloadCsv(sheet)}
          className="flex items-center justify-center gap-2 rounded-xl bg-slate-800 py-3 text-[14px] font-semibold text-white transition-transform active:scale-[0.97]"
        >
          <Download size={17} />
          엑셀(CSV) 저장
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-3 text-[14px] font-semibold text-white shadow-sm shadow-blue-600/20 transition-transform active:scale-[0.97]"
        >
          <Save size={17} />
          이력 저장
        </button>
        <button
          type="button"
          onClick={openMailBind(sheet)}
          className="flex items-center justify-center gap-2 rounded-xl bg-white py-3 text-[14px] font-semibold text-blue-700 ring-1 ring-blue-200 transition-transform active:scale-[0.97]"
        >
          <Mail size={17} />
          메일로 보내기
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="flex items-center justify-center gap-2 rounded-xl bg-white py-3 text-[14px] font-semibold text-blue-700 ring-1 ring-blue-200 transition-transform active:scale-[0.97]"
        >
          <Share2 size={17} />
          폰 공유하기
        </button>
      </div>
    ),
    [sheet]
  );

  return (
    <div className="app-bg min-h-screen">
      <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-600 text-white shadow-sm shadow-blue-600/30">
              <Camera size={18} />
            </div>
            <div>
              <h1 className="text-[16px] font-bold leading-tight text-slate-900">사출조건 스냅</h1>
              <p className="text-[11px] leading-tight text-slate-400">사진 한 장, 조건표 자동 정리</p>
            </div>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="rounded-full p-2.5 text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-700"
              aria-label="저장 이력"
            >
              <History size={20} />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="rounded-full p-2.5 text-slate-500 transition-colors hover:bg-blue-50 hover:text-blue-700"
              aria-label="AI 설정"
            >
              <Settings size={20} />
            </button>
          </div>
        </div>
        <div className="mx-auto flex max-w-lg gap-1 px-4 pb-3">
          {(
            [
              ['photo', '사진 입력'],
              ['sheet', '사출조건표'],
              ['report', '시사출 보고서'],
            ] as Array<[Tab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex-1 whitespace-nowrap rounded-xl py-2.5 text-[13px] font-semibold transition-colors sm:text-[14px] ${
                tab === key ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-4 pb-24">
        {tab === 'photo' ? (
          <PhotoInput
            photos={photos}
            onAdd={addFiles}
            onRemove={(id) => setPhotos((prev) => prev.filter((p) => p.id !== id))}
            onRetag={(id, tag: PhotoTag) =>
              setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, tag } : p)))
            }
            onSample={loadSample}
            aiConnected={aiConnected}
          />
        ) : tab === 'sheet' ? (
          <>
            <div className="mb-3 flex items-center justify-between rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-slate-100">
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-slate-400">금형</div>
                <div className="truncate text-[15px] font-bold text-slate-800">{savedMold}</div>
              </div>
              <div className="flex items-center gap-1 rounded-full bg-blue-50 px-3 py-1.5 text-[12px] font-medium text-blue-700">
                <ClipboardCheck size={14} />
                탭해서 수정
              </div>
            </div>
            <SheetView sheet={sheet} update={updateSheet} />
            {actionButtons}
          </>
        ) : (
          <TrialReportView sheet={sheet} showToast={showToast} />
        )}
      </main>

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSave={() => setAiConnected(Boolean(getAiKey()))}
      />
      <HistoryPanel
        open={historyOpen}
        entries={history}
        onClose={() => setHistoryOpen(false)}
        onLoad={(e) => {
          setSheet(e.sheet);
          setHistoryOpen(false);
          setTab('sheet');
          showToast(`[${e.mold}] 을 불러왔습니다`);
        }}
        onDelete={(id) => setHistory(deleteHistoryEntry(id))}
      />

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-slate-900/90 px-5 py-2.5 text-[13px] font-medium text-white shadow-lg backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}

function openMailBind(s: InjectionSheet) {
  return () => openMail(s);
}
