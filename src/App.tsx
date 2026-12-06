import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Settings, History, Download, Mail, Share2, Camera, ImageDown, ExternalLink, RotateCcw, X,
} from 'lucide-react';
import type { HistoryEntry, InjectionSheet, NamePlateInfo, ReportPhoto, SheetPhoto, SheetPhotoTag } from './types';
import { createSampleSheet, emptySheet } from './sampleData';
import { syncTotalCT } from './cycleTime';
import {
  createExcelFile, downloadExcel, openMail, openGmail, shareSheet, FILE_SHARE_FALLBACK_NOTICE,
  MAIL_ATTACH_TOAST, getImageFileName, resolveMailAttachFileName, type ExcelFile,
} from './exportUtils';
import { saveSheetImage } from './imageExport';
import {
  deleteHistoryEntry, getAiKey, getAiProvider, loadHistory,
} from './storage';
import { SheetView } from './components/SheetView';
import { NamePlateScanner } from './components/NamePlateScanner';
import { SheetPhotoInput } from './components/SheetPhotoInput';
import { TryStageSelector } from './components/TryStageSelector';
import { applySheetPatch, type FillSummary, type SheetPatch } from './services/sheetPatch';
import { classifySheetPhotos } from './services/sheetVision';
import { SettingsModal } from './components/SettingsModal';
import { HistoryPanel } from './components/HistoryPanel';
import { TrialReportView } from './components/TrialReportView';
import { ShareNoticeCard, type ShareNotice } from './components/ShareNoticeCard';
import { clearDraft, loadDraft, saveDraftPhotos, saveDraftText, todayStamp, type Draft } from './draft';

export type Tab = 'sheet' | 'report';

export default function App() {
  // 앱을 다시 열거나 새로고침해도 작성 중이던 내용이 이어지도록 마지막 초안을 먼저 읽는다.
  const [initialDraft] = useState<Draft | null>(loadDraft);
  const [tab, setTab] = useState<Tab>('sheet');
  const [sheet, setSheet] = useState<InjectionSheet>(() => initialDraft?.sheet ?? emptySheet());
  const [sheetPhotos, setSheetPhotos] = useState<SheetPhoto[]>(() => initialDraft?.sheetPhotos ?? []);
  const [namePlate, setNamePlate] = useState<NamePlateInfo>(() => initialDraft?.namePlate ?? {
    modelName: '',
    partName: '',
    codeNo: '',
  });
  // 트라이 차수는 앱 공통 상태 — 사출조건표 탭·시사출 보고서 탭·파일명이 모두 이 값을 쓴다.
  const [tryStage, setTryStage] = useState(() => initialDraft?.tryStage ?? 'T1');
  // 시사출 보고서의 작성일·불량 사진도 탭을 옮겨도 사라지지 않게 앱이 들고 있다(임시 저장 대상).
  const [reportDate, setReportDate] = useState(() => initialDraft?.date ?? todayStamp());
  const [reportPhotos, setReportPhotos] = useState<ReportPhoto[]>(() => initialDraft?.reportPhotos ?? []);
  const [aiConnected, setAiConnected] = useState(() => Boolean(getAiKey()));
  const [history, setHistory] = useState<HistoryEntry[]>(() => loadHistory());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [savingExcel, setSavingExcel] = useState(false);
  const [savingImage, setSavingImage] = useState(false);
  // 캡처하는 동안에만 true: 접힌 섹션을 펼치고, 버튼 같은 화면 크롬을 숨긴다.
  const [capturing, setCapturing] = useState(false);
  // 사진 AI가 값을 채운 횟수 — 늘어날 때마다 접혀 있던 모든 섹션을 자동으로 펼친다.
  const [expandAllVersion, setExpandAllVersion] = useState(0);
  const [savedExcelKey, setSavedExcelKey] = useState<string | null>(null);
  const [shareNotice, setShareNotice] = useState<ShareNotice | null>(null);
  // 메일로 보내기: 기본 메일 앱(mailto)과 Gmail 중 고르는 작은 선택 메뉴를 연다.
  const [mailChooserOpen, setMailChooserOpen] = useState(false);
  const [toast, setToast] = useState('');
  const captureRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  // 저장한 시점의 .xlsx 파일을 그대로 공유에 쓴다(공유 시 다시 만들지 않아 파일이 어긋나지 않음).
  const savedExcelRef = useRef<{ key: string; excel: ExcelFile } | null>(null);
  const excelKey = useMemo(() => JSON.stringify([
    { ...sheet, savedAt: undefined, totalCTSource: undefined },
    namePlate.modelName, namePlate.partName, namePlate.codeNo, tryStage,
  ]), [sheet, namePlate, tryStage]);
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
    document.body.classList.add('app-bg');
  }, []);

  // ── 작성 중인 내용 자동 임시 저장 ────────────────────────────────────
  // 글자·수치는 0.4초, 사진은 1.2초 쉬었다 저장한다(타이핑 중 매번 저장하지 않도록).
  const draftText = useMemo(
    () => ({ namePlate, tryStage, date: reportDate, sheet }),
    [namePlate, tryStage, reportDate, sheet],
  );
  const draftTextRef = useRef(draftText);
  const draftPhotosRef = useRef({ sheetPhotos, reportPhotos });
  const photoDraftWarnedRef = useRef(false);

  useEffect(() => {
    draftTextRef.current = draftText;
    const timer = window.setTimeout(() => { saveDraftText(draftTextRef.current); }, 400);
    return () => window.clearTimeout(timer);
  }, [draftText]);

  useEffect(() => {
    draftPhotosRef.current = { sheetPhotos, reportPhotos };
    if (sheetPhotos.length === 0 && reportPhotos.length === 0) {
      saveDraftPhotos([], []);
      return;
    }
    const timer = window.setTimeout(() => {
      const status = saveDraftPhotos(sheetPhotos, reportPhotos);
      if (status === 'saved') {
        photoDraftWarnedRef.current = false;
      } else if (!photoDraftWarnedRef.current) {
        photoDraftWarnedRef.current = true;
        showToast('사진은 저장 공간이 부족해 일부만 임시 저장했습니다. 조건표·보고서 글자는 저장했습니다.', 3600);
      }
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [sheetPhotos, reportPhotos, showToast]);

  // 앱을 닫거나 다른 화면으로 넘어가는 순간에도 마지막 입력을 남긴다.
  useEffect(() => {
    const saveNow = () => {
      saveDraftText(draftTextRef.current);
      saveDraftPhotos(draftPhotosRef.current.sheetPhotos, draftPhotosRef.current.reportPhotos);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') saveNow();
    };
    window.addEventListener('pagehide', saveNow);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', saveNow);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  /** 새 금형·새 작업을 시작할 때: 작성 중인 내용만 비우고 저장 이력은 그대로 둔다. */
  const handleReset = useCallback(() => {
    const ok = window.confirm('작성 중인 조건표·명판·보고서 내용을 모두 지우고 새로 시작할까요?\n저장 이력은 그대로 남습니다.');
    if (!ok) return;
    clearDraft();
    setSheet(emptySheet());
    setSheetPhotos([]);
    setNamePlate({ modelName: '', partName: '', codeNo: '' });
    setTryStage('T1');
    setReportDate(todayStamp());
    setReportPhotos([]);
    setSavedExcelKey(null);
    savedExcelRef.current = null;
    setShareNotice(null);
    setMailChooserOpen(false);
    photoDraftWarnedRef.current = false;
    setTab('sheet');
    showToast('새로 작성합니다');
  }, [showToast]);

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
    // 값이 하나라도 확인·반영되면, 접혀 있던 계량·히터·게이트·핫러너까지 모두 펼쳐서 보여 준다.
    if (summary.total > 0) setExpandAllVersion((v) => v + 1);
    if (summary.changed > 0) {
      showToast(`AI가 ${summary.changed}개 항목을 조건표에 채웠습니다`);
    } else if (summary.total > 0) {
      showToast('이미 같은 값이 들어 있습니다');
    } else {
      showToast('조건값을 사진에서 찾지 못했습니다');
    }
    return summary;
  }, [showToast]);

  const saveExcelFile = useCallback(async () => {
    if (savingExcel) return;
    setSavingExcel(true);
    const key = excelKey;
    try {
      const excel = await createExcelFile(sheet, namePlate, tryStage);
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
  }, [savingExcel, excelKey, sheet, namePlate, tryStage, showToast]);

  /**
   * 지금 화면의 사출조건표를 그대로 PNG로 저장한다.
   * 캡처하는 동안 접힌 섹션을 모두 펼치고, 폭을 고정해 표가 잘리지 않게 찍은 뒤 원래대로 돌린다.
   */
  const saveImageFile = useCallback(async () => {
    if (savingImage || !captureRef.current) return;
    setSavingImage(true);
    setCapturing(true);
    const fileName = getImageFileName(sheet, namePlate, tryStage);
    try {
      // 펼친 상태로 화면이 한 번 그려진 뒤에 찍는다.
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
      });
      const result = await saveSheetImage(captureRef.current, fileName);
      if (result === 'cancelled') return;
      setShareNotice(null);
      showToast(result === 'saved' ? `[${fileName}] 이미지를 저장했습니다` : '이미지 다운로드를 시작했습니다', 3200);
    } catch (error) {
      console.error(error);
      showToast('이미지를 저장하지 못했습니다. 다시 시도해 주세요', 3200);
    } finally {
      setCapturing(false);
      setSavingImage(false);
    }
  }, [savingImage, sheet, namePlate, tryStage, showToast]);

  /** 공유·메일에 쓸 .xlsx 파일. 저장한 파일이 있으면 그대로 쓰고, 없으면 지금 조건표로 만든다. */
  const readyExcelFile = useCallback(async () => {
    const cached = savedExcelRef.current;
    if (cached && cached.key === excelKey) return cached.excel;
    const excel = await createExcelFile(sheet, namePlate, tryStage);
    savedExcelRef.current = { key: excelKey, excel };
    return excel;
  }, [excelKey, sheet, namePlate, tryStage]);

  const handleMail = useCallback(async () => {
    if (!canSendSheet) return;
    try {
      const excel = await readyExcelFile();
      const result = await openMail(sheet, namePlate, excel);
      if (result === 'text') {
        // 자동 첨부가 안 되는 환경: 어떤 파일을 직접 첨부해야 하는지 이름까지 보여 준다.
        setShareNotice({
          kind: 'mail',
          fileName: resolveMailAttachFileName(savedExcelRef.current?.excel, sheet, namePlate, tryStage),
        });
        showToast(MAIL_ATTACH_TOAST, 4500);
      } else if (result === 'shared') setShareNotice(null);
    } catch {
      showToast('메일로 보내지 못했습니다');
    }
  }, [canSendSheet, readyExcelFile, sheet, namePlate, tryStage, showToast]);

  /** Gmail 작성 화면 열기. 주소로는 파일을 넘길 수 없어 엑셀은 직접 첨부하도록 안내한다. */
  const handleGmail = useCallback(() => {
    if (!canSendSheet) return;
    const cached = savedExcelRef.current;
    const excel = cached && cached.key === excelKey ? cached.excel : null;
    // 클릭과 같은 순간에 창을 열어야 팝업 차단에 걸리지 않는다.
    if (!excel) return;
    openGmail(sheet, namePlate, excel);
    setShareNotice({ kind: 'mail', fileName: resolveMailAttachFileName(excel, sheet, namePlate, tryStage) });
    showToast(MAIL_ATTACH_TOAST, 4500);
  }, [canSendSheet, excelKey, sheet, namePlate, tryStage, showToast]);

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
          className="cad-btn-primary flex items-center justify-center gap-2 rounded-lg py-3 text-[14px] font-bold transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <Download size={17} />
          엑셀 저장
        </button>
        <button
          type="button"
          onClick={() => { void saveImageFile(); }}
          disabled={savingImage}
          className="cad-btn-secondary flex items-center justify-center gap-2 rounded-lg py-3 text-[14px] font-bold transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <ImageDown size={17} />
          {savingImage ? '이미지 저장 중...' : '이미지로 저장'}
        </button>
        <button
          type="button"
          onClick={() => { setMailChooserOpen((open) => !open); setToast(''); }}
          disabled={!canSendSheet}
          aria-expanded={mailChooserOpen}
          className="cad-btn-secondary flex items-center justify-center gap-2 rounded-lg py-3 text-[14px] font-bold transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <Mail size={17} />
          메일로 보내기
        </button>
        {mailChooserOpen && canSendSheet && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-[#0f172a]/25 px-3 pb-3"
            role="presentation"
            onClick={() => setMailChooserOpen(false)}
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
                  onClick={() => setMailChooserOpen(false)}
                  aria-label="메일 선택 닫기"
                  className="rounded p-1 text-slate-400 hover:bg-[#f2f6fc]"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => { setMailChooserOpen(false); void handleMail(); }}
                  className="cad-btn-secondary flex items-center justify-center gap-1.5 rounded-lg py-3 text-[13px] font-bold transition-transform active:scale-[0.97]"
                >
                  <Mail size={16} />
                  기본 메일 앱
                </button>
                <button
                  type="button"
                  onClick={() => { setMailChooserOpen(false); handleGmail(); }}
                  className="cad-btn-secondary flex items-center justify-center gap-1.5 rounded-lg py-3 text-[13px] font-bold transition-transform active:scale-[0.97]"
                >
                  <ExternalLink size={16} />
                  Gmail로 열기
                </button>
              </div>
              <p className="mt-2 text-[11px] leading-snug text-slate-500">
                Gmail은 작성 화면만 열립니다. 엑셀 파일은 다운로드 폴더에서 직접 첨부해 주세요.
              </p>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={() => { void handleShare(); }}
          disabled={!canSendSheet}
          className="cad-btn-secondary flex items-center justify-center gap-2 rounded-lg py-3 text-[14px] font-bold transition-transform active:scale-[0.97] disabled:opacity-50"
        >
          <Share2 size={17} />
          폰 공유하기
        </button>
        {!canSendSheet && (
          <p className="col-span-2 text-center text-[12px] text-slate-500">
            {savedExcelKey && savedExcelKey !== excelKey
              ? '조건표·명판 정보·차수가 변경되었습니다. 공유하려면 엑셀을 다시 저장하세요.'
              : '엑셀 저장 후 메일로 보내거나 폰으로 공유할 수 있습니다.'}
          </p>
        )}
      </div>
    ),
    [saveExcelFile, saveImageFile, handleMail, handleGmail, handleShare, savingExcel, savingImage, canSendSheet, excelKey, savedExcelKey, shareNotice, mailChooserOpen]
  );

  const captureDate = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit' });

  return (
    <div className="app-bg min-h-screen">
      <header className="cad-metal sticky top-0 z-40">
        <div className="mx-auto flex max-w-lg items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="cad-plate flex h-10 w-10 items-center justify-center rounded-[10px] text-white">
              <Camera size={19} />
            </div>
            <div>
              <h1 className="text-[17px] font-extrabold leading-tight tracking-tight text-[#1E293B]">사출조건 스냅</h1>
              <p className="text-[11px] leading-tight font-medium text-slate-500">사진 한 장, 조건표 자동 정리</p>
            </div>
          </div>
          <div className="flex gap-1">
            <button
              type="button"
              onClick={handleReset}
              className="cad-btn-secondary rounded-md p-2 transition-transform active:scale-[0.96]"
              aria-label="새로 작성"
              title="새로 작성 (작성 중인 내용 지우기)"
            >
              <RotateCcw size={19} />
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              className="cad-btn-secondary rounded-md p-2 transition-transform active:scale-[0.96]"
              aria-label="저장 이력"
            >
              <History size={19} />
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="cad-btn-secondary rounded-md p-2 transition-transform active:scale-[0.96]"
              aria-label="AI 설정"
            >
              <Settings size={19} />
            </button>
          </div>
        </div>
        <div className="mx-auto flex max-w-lg gap-1.5 px-4 pb-3">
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
              className={`flex-1 whitespace-nowrap rounded-md py-2.5 text-[14px] font-bold transition-colors ${
                tab === key ? 'cad-tab-active' : 'cad-tab hover:text-[#1D4ED8]'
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
            <div ref={captureRef} id="sheet-capture" className="space-y-3">
              {capturing && (
                <div className="cad-card px-3.5 py-3">
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">Injection Condition</div>
                  <div className="text-[17px] font-extrabold tracking-tight text-[#1E293B]">
                    {namePlate.modelName || sheet.basic.mold.v.trim() || '사출조건표'}
                    <span className="cad-mono ml-2 text-[13px] text-[#1D4ED8]">{tryStage}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-medium text-slate-500">
                    <span>품명 {namePlate.partName || '—'}</span>
                    <span>Code-No. {namePlate.codeNo || sheet.basic.mold.v || '—'}</span>
                    <span>수지 {sheet.basic.resin.v || '—'}</span>
                    <span>{captureDate}</span>
                  </div>
                </div>
              )}
              <NamePlateScanner
                value={namePlate}
                onChange={setNamePlate}
                showToast={showToast}
                captureMode={capturing}
              />
              <div className="cad-card">
                <TryStageSelector value={tryStage} onChange={setTryStage} />
              </div>
              {(!capturing || sheetPhotos.length > 0) && (
                <SheetPhotoInput
                  photos={sheetPhotos}
                  onAdd={addSheetPhotos}
                  onRemove={removeSheetPhoto}
                  onRetag={retagSheetPhoto}
                  onSetHotRunnerStart={setHotRunnerStart}
                  onAutoFill={applyAiPatch}
                  onOpenSettings={() => setSettingsOpen(true)}
                  aiConnected={aiConnected}
                  captureMode={capturing}
                />
              )}
              <SheetView sheet={sheet} update={updateSheet} forceOpen={capturing} captureMode={capturing} expandSignal={expandAllVersion} />
            </div>
            {actionButtons}
          </>
        ) : (
          <TrialReportView
            sheet={sheet}
            namePlate={namePlate}
            onNamePlateChange={setNamePlate}
            tryStage={tryStage}
            onTryStageChange={setTryStage}
            date={reportDate}
            onDateChange={setReportDate}
            photos={reportPhotos}
            onPhotosChange={setReportPhotos}
            showToast={showToast}
            aiConnected={aiConnected}
            onOpenSettings={() => setSettingsOpen(true)}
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
        <div className="fixed bottom-6 left-1/2 z-50 w-max max-w-[90vw] -translate-x-1/2 break-words rounded-lg border border-slate-700 bg-[#1E293B]/95 px-5 py-2.5 text-[13px] font-semibold text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
