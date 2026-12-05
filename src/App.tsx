import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Settings, History, Download, Mail, Share2, Camera,
} from 'lucide-react';
import type { HistoryEntry, InjectionSheet, NamePlateInfo, SheetPhoto, SheetPhotoTag } from './types';
import { createSampleSheet, emptySheet } from './sampleData';
import { syncTotalCT } from './cycleTime';
import {
  createExcelFile, downloadExcel, openMail, shareSheet, FILE_SHARE_FALLBACK_NOTICE,
  MAIL_ATTACH_TOAST, resolveMailAttachFileName, type ExcelFile,
} from './exportUtils';
import {
  deleteHistoryEntry, getAiKey, getAiProvider, loadHistory,
} from './storage';
import { SheetView } from './components/SheetView';
import { NamePlateScanner } from './components/NamePlateScanner';
import { SheetPhotoInput } from './components/SheetPhotoInput';
import { applySheetPatch, type FillSummary, type SheetPatch } from './services/sheetPatch';
import { classifySheetPhotos } from './services/sheetVision';
import { SettingsModal } from './components/SettingsModal';
import { HistoryPanel } from './components/HistoryPanel';
import { TrialReportView } from './components/TrialReportView';
import { ShareNoticeCard, type ShareNotice } from './components/ShareNoticeCard';

export type Tab = 'sheet' | 'report';

export default function App() {
  const [tab, setTab] = useState<Tab>('sheet');
  const [sheet, setSheet] = useState<InjectionSheet>(() => emptySheet());
  const [sheetPhotos, setSheetPhotos] = useState<SheetPhoto[]>([]);
  const [namePlate, setNamePlate] = useState<NamePlateInfo>(() => ({
    modelName: '',
    partName: '',
    codeNo: '',
  }));
  const [aiConnected, setAiConnected] = useState(() => Boolean(getAiKey()));
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [savingExcel, setSavingExcel] = useState(false);
  const [savedExcelKey, setSavedExcelKey] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<ShareNotice | null>(null);
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef<number | null>(null);
  // 저장한 시점의 .xlsx 파일을 그대로 공유에 쓴다(공유 시 다시 만들지 않아 파일이 어긋나지 않음).
  const savedExcelRef = useRef<{ key: string; excel: ExcelFile } | null>(null);
  const excelKey = useMemo(() => JSON.stringify([
    { ...sheet, savedAt: undefined, totalCTSource: undefined },
    namePlate.modelName, namePlate.partName, namePlate.codeNo,
  ]), [sheet, namePlate]);
  const canSendSheet = !savingExcel && savedExcelKey === excelKey;

  // AI 분석이 끝나는 사이에 사용자가 셀을 고쳐도 그 값을 잃지 않도록 최신 조건표를 들고 있는다.
  const sheetRef = useRef(sheet);
  useEffect(() => {
    sheetRef.current = sheet;
  }, [sheet]);

  const showToast = useCallback((msg: string, duration = 2200) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), duration);
  }, []);

  useEffect(() => {
    document.documentElement.classList.add('app-bg');
  }, []);

  const updateSheet = useCallback((fn: (draft: InjectionSheet) => void) => {
    setSheet((prev) => {
      const draft: InjectionSheet = JSON.parse(JSON.stringify(prev));
      fn(draft);
      return syncTotalCT(draft);
    });
  }, []);

  const loadSample = () => {
    setSheet(createSampleSheet());
    showToast('샘플 사출조건표(M224-034)를 불러왔습니다');
  };

  const addSheetPhotos = useCallback(async (files: FileList, tag?: SheetPhotoTag) => {
    const images = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (images.length === 0) {
      showToast('이미지 파일을 선택해 주세요');
      return;
    }
    const key = tag === undefined ? getAiKey() : '';
    const classificationOptions = key ? { key, provider: getAiProvider() } : undefined;
    const loaded = await Promise.all(images.map((file) => new Promise<SheetPhoto | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          dataUrl: String(reader.result),
          fileName: file.name,
          tag: tag ?? '사출',
          detectingTag: Boolean(classificationOptions),
        });
      };
      reader.onerror = reader.onabort = () => resolve(null);
      reader.readAsDataURL(file);
    })));
    const added = loaded.filter((photo): photo is SheetPhoto => photo !== null);
    if (!added.length) {
      showToast('사진 파일을 읽지 못했습니다');
      return;
    }
    setSheetPhotos((prev) => [...prev, ...added]);
    showToast(`${added.length}장의 사진을 추가했습니다`);
    if (!classificationOptions) return;

    const ids = new Set(added.map((photo) => photo.id));
    const tags = await classifySheetPhotos(added, classificationOptions)
      .catch(() => new Map<string, SheetPhotoTag>());
    setSheetPhotos((prev) => prev.map((photo) => (
      photo.detectingTag && ids.has(photo.id)
        ? { ...photo, tag: tags.get(photo.id) ?? photo.tag, detectingTag: false }
        : photo
    )));
  }, [showToast]);

  const removeSheetPhoto = useCallback((id: string) => {
    setSheetPhotos((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const retagSheetPhoto = useCallback((id: string, tag: SheetPhotoTag) => {
    setSheetPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, tag, detectingTag: false } : p)));
  }, []);

  const setHotRunnerStart = useCallback((id: string, hotRunnerStart: number) => {
    setSheetPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, hotRunnerStart } : p)));
  }, []);

  /** 사진 AI가 읽은 값만 기존 조건표에 병합한다(빈 값은 기존 입력을 지우지 않음). */
  const applyAiPatch = useCallback((patch: SheetPatch): FillSummary => {
    const result = applySheetPatch(sheetRef.current, patch);
    sheetRef.current = result.sheet;
    setSheet(result.sheet);
    const { summary } = result;
    if (summary.changed > 0) {
      showToast(`AI가 ${summary.changed}개 항목을 조건표에 채웠습니다`);
    } else if (summary.total > 0) {
      showToast('이미 같은 값이 들어 있습니다');
    } else {
      showToast('사진에서 조건값을 찾지 못했습니다');
    }
    return summary;
  }, [showToast]);

  const saveExcelFile = useCallback(async () => {
    if (savingExcel) return;
    setSavingExcel(true);
    const key = excelKey;
    try {
      const excel = await createExcelFile(sheet, namePlate);
      const result = await downloadExcel(excel);
      if (result === 'cancelled') return;
      savedExcelRef.current = { key, excel };
      setSavedExcelKey(key);
      setShareNotice(null);
      showToast(result === 'saved' ? `[${excel.fileName}] 파일을 저장했습니다` : '엑셀 다운로드를 시작했습니다');
    } catch {
      showToast('엑셀 파일을 저장하지 못했습니다');
    } finally {
      setSavingExcel(false);
    }
  }, [savingExcel, excelKey, sheet, namePlate, showToast]);

  /** 공유·메일에 쓸 .xlsx 파일. 저장한 파일이 있으면 그대로 쓰고, 없으면 지금 조건표로 만든다. */
  const readyExcelFile = useCallback(async () => {
    const cached = savedExcelRef.current;
    if (cached && cached.key === excelKey) return cached.excel;
    const excel = await createExcelFile(sheet, namePlate);
    savedExcelRef.current = { key: excelKey, excel };
    return excel;
  }, [excelKey, sheet, namePlate]);

  const handleMail = useCallback(async () => {
    if (!canSendSheet) return;
    try {
      const excel = await readyExcelFile();
      const result = await openMail(sheet, namePlate, excel);
      if (result === 'text') {
        // 자동 첨부가 안 되는 환경: 어떤 파일을 직접 첨부해야 하는지 이름까지 보여 준다.
        setShareNotice({ kind: 'mail', fileName: resolveMailAttachFileName(savedExcelRef.current?.excel, sheet, namePlate) });
        showToast(MAIL_ATTACH_TOAST, 4500);
      } else if (result === 'shared') setShareNotice(null);
    } catch {
      showToast('메일로 보내지 못했습니다');
    }
  }, [canSendSheet, readyExcelFile, sheet, namePlate, showToast]);

  const handleShare = useCallback(async () => {
    if (!canSendSheet) return;
    try {
      const excel = await readyExcelFile();
      const result = await shareSheet(sheet, namePlate, excel);
      if (result === 'shared') {
        setShareNotice(null);
        showToast(`${excel.fileName} 파일을 첨부해 공유 창을 열었습니다`);
      } else if (result === 'text') {
        setShareNotice({ kind: 'share', message: FILE_SHARE_FALLBACK_NOTICE });
      } else if (result === 'copied') {
        showToast('공유를 지원하지 않아 요약을 클립보드에 복사했습니다');
      }
    } catch {
      showToast('공유하지 못했습니다');
    }
  }, [canSendSheet, readyExcelFile, sheet, namePlate, showToast]);

  const actionButtons = useMemo(
    () => (
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {shareNotice && (
          <ShareNoticeCard notice={shareNotice} onClose={() => setShareNotice(null)} />
        )}
        <button
          type="button"
          onClick={saveExcelFile}
          disabled={savingExcel}
          className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-slate-800 py-3 text-[14px] font-semibold text-white transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <Download size={17} />
          엑셀 저장
        </button>
        <button
          type="button"
          onClick={() => { void handleMail(); }}
          disabled={!canSendSheet}
          className="flex items-center justify-center gap-2 rounded-xl bg-white py-3 text-[14px] font-semibold text-blue-700 ring-1 ring-blue-200 transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <Mail size={17} />
          메일로 보내기
        </button>
        <button
          type="button"
          onClick={() => { void handleShare(); }}
          disabled={!canSendSheet}
          className="flex items-center justify-center gap-2 rounded-xl bg-white py-3 text-[14px] font-semibold text-blue-700 ring-1 ring-blue-200 transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <Share2 size={17} />
          폰 공유하기
        </button>
        {!canSendSheet && (
          <p className="col-span-2 text-center text-[12px] text-slate-500">
            {savedExcelKey && savedExcelKey !== excelKey
              ? '조건표 또는 명판 정보가 변경되었습니다. 공유하려면 엑셀을 다시 저장하세요.'
              : '엑셀 저장 후 메일로 보내거나 폰으로 공유할 수 있습니다.'}
          </p>
        )}
      </div>
    ),
    [saveExcelFile, handleMail, handleShare, savingExcel, canSendSheet, excelKey, savedExcelKey, shareNotice]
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
              ['sheet', '사출조건표'],
              ['report', '시사출 보고서'],
            ] as Array<[Tab, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`flex-1 whitespace-nowrap rounded-xl py-2.5 text-[14px] font-semibold transition-colors ${
                tab === key ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/25' : 'bg-slate-100 text-slate-500 hover:bg-slate-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <main className="mx-auto max-w-lg px-4 py-4 pb-24">
        {tab === 'sheet' ? (
          <>
            <div className="mb-3">
              <NamePlateScanner value={namePlate} onChange={setNamePlate} showToast={showToast} />
            </div>
            <div className="mb-3">
              <SheetPhotoInput
                photos={sheetPhotos}
                onAdd={addSheetPhotos}
                onRemove={removeSheetPhoto}
                onRetag={retagSheetPhoto}
                onSetHotRunnerStart={setHotRunnerStart}
                onAutoFill={applyAiPatch}
                onOpenSettings={() => setSettingsOpen(true)}
                aiConnected={aiConnected}
              />
            </div>
            <SheetView sheet={sheet} update={updateSheet} />
            {actionButtons}
          </>
        ) : (
          <TrialReportView
            sheet={sheet}
            namePlate={namePlate}
            onNamePlateChange={setNamePlate}
            showToast={showToast}
          />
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
          setNamePlate(e.namePlate ?? { modelName: '', partName: '', codeNo: '' });
          setHistoryOpen(false);
          setTab('sheet');
          showToast(`[${e.fileName || e.mold}] 불러오기 완료`);
        }}
        onDelete={(id) => setHistory(deleteHistoryEntry(id))}
      />

      {toast && (
        <div className="fixed bottom-6 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 break-words rounded-2xl bg-slate-900/90 px-5 py-2.5 text-[13px] font-medium text-white shadow-lg backdrop-blur">
          {toast}
        </div>
      )}
    </div>
  );
}
