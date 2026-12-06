import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { History, FileText, CalendarDays, Presentation } from 'lucide-react';
import type { InjectionSheet, NamePlateInfo, ReportPhoto } from '../types';
import { toTryStage } from '../types';
import {
  buildReportKey, copyReportText, getReportFileName, openReportGmail, openReportMail,
  printReport, shareReportFile, SEVERITY_ORDER,
  REPORT_MAIL_ATTACH_NOTICE_TITLE, REPORT_MAIL_ATTACH_TOAST, REPORT_FILE_SHARE_FALLBACK_NOTICE,
} from '../reportUtils';
import { DefectPhotoInput } from './DefectPhotoInput';
import { NamePlateScanner } from './NamePlateScanner';
import { TryStageSelector } from './TryStageSelector';
import { ExportButtons } from './ExportButtons';
import { MailChooserSheet } from './MailChooserSheet';
import { ShareNoticeCard, type ShareNotice } from './ShareNoticeCard';
import { ReportHistoryPanel } from './ReportHistoryPanel';
import { deleteReportHistory, getAiKey, getAiProvider, loadReportHistory, parseStoredReport, saveReportHistory, type TrialHistoryEntry } from '../storage';
import { createReportPptx, downloadReportPptx } from '../pptxExport';
import { analyzeDefectPhoto } from '../services/defectVision';

interface Props {
  sheet: InjectionSheet;
  namePlate: NamePlateInfo;
  onNamePlateChange: (info: NamePlateInfo) => void;
  /** 사출조건표 탭과 같은 트라이 차수(양방향 동기화) */
  tryStage: string;
  onTryStageChange: (t: string) => void;
  /** 작성일·불량 사진은 앱이 들고 있다(탭을 옮기거나 새로고침해도 남도록 임시 저장 대상). */
  date: string;
  onDateChange: (date: string) => void;
  photos: ReportPhoto[];
  onPhotosChange: Dispatch<SetStateAction<ReportPhoto[]>>;
  showToast: (msg: string, duration?: number) => void;
  /** 설정 창에서 AI 키를 저장·삭제하면 App이 즉시 다시 내려 주는 값 */
  aiConnected: boolean;
  /** AI 키가 없을 때 설정 창을 바로 열기 위한 콜백 */
  onOpenSettings?: () => void;
}

function severityBadgeClass(s: ReportPhoto['severity']): string {
  if (s === '긴급(수정필수)') return 'bg-red-100 text-red-700';
  if (s === '보통') return 'bg-amber-100 text-amber-700';
  return 'bg-emerald-100 text-emerald-700';
}

export function TrialReportView({
  sheet, namePlate, onNamePlateChange, tryStage, onTryStageChange,
  date, onDateChange, photos, onPhotosChange,
  showToast, aiConnected, onOpenSettings,
}: Props) {
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<TrialHistoryEntry[]>(() => loadReportHistory());
  // AI가 분석 중인 사진 id — 그 사진의 버튼만 'AI 분석 중...'으로 바뀐다.
  const [draftingPhotoId, setDraftingPhotoId] = useState<string | null>(null);
  // PPTX를 다운로드하기 전에는 메일·공유를 잠근다(사출조건표 탭의 엑셀 저장 잠금과 같은 방식).
  const [pptxBusy, setPptxBusy] = useState(false);
  const [savedPptxKey, setSavedPptxKey] = useState<string | null>(null);
  // 저장한 시점의 .pptx 파일을 그대로 공유에 쓴다(공유 시 다시 만들지 않아 파일이 어긋나지 않음).
  const savedPptxRef = useRef<{ key: string; file: File } | null>(null);
  const [mailChooserOpen, setMailChooserOpen] = useState(false);
  const [shareNotice, setShareNotice] = useState<ShareNotice | null>(null);

  const mold = sheet.basic.mold.v.trim() || '금형 미지정';
  const resin = sheet.basic.resin.v.trim();
  const modelName = namePlate.modelName;
  const partName = namePlate.partName;
  const codeNo = namePlate.codeNo || sheet.basic.mold.v.trim();
  const report = useMemo(
    () => ({ mold, resin, modelName, partName, codeNo, tryStage, date, photos }),
    [mold, resin, modelName, partName, codeNo, tryStage, date, photos],
  );
  // 지금 보고서 내용의 지문. PPTX를 저장한 시점과 같을 때만 메일·공유 버튼이 열린다.
  const reportKey = useMemo(() => buildReportKey(report), [report]);
  const canSendReport = !pptxBusy && savedPptxKey === reportKey;
  // 보고서 내용이 바뀌면 열려 있던 메일 선택 시트·첨부 안내도 함께 닫는다.
  useEffect(() => {
    if (!canSendReport) setMailChooserOpen(false);
  }, [canSendReport]);

  const addFiles = (files: FileList) => {
    Array.from(files).forEach((f) => {
      if (!f.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        onPhotosChange((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            dataUrl: String(reader.result),
            fileName: f.name,
            defects: [],
            customDefect: '',
            severity: '보통',
            location: '',
            comment: '',
            request: '',
            cause: '',
            action: '',
          },
        ]);
      };
      reader.readAsDataURL(f);
    });
  };

  const updatePhoto = (id: string, patch: Partial<ReportPhoto>) => {
    onPhotosChange((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  /** 불량 사진 한 장을 Vision AI로 분석해 문제점 상세 칸의 초안을 채운다. */
  const handleAiDraft = async (id: string) => {
    const target = photos.find((p) => p.id === id);
    if (!target || draftingPhotoId) return;
    if (!aiConnected) {
      showToast('Vision AI 키를 먼저 연결해 주세요');
      onOpenSettings?.();
      return;
    }
    setDraftingPhotoId(id);
    try {
      const draft = await analyzeDefectPhoto(target, {
        provider: getAiProvider(),
        key: getAiKey(),
        context: {
          mold: sheet.basic.mold.v.trim(),
          resin,
          modelName,
          partName,
          tryStage,
          location: target.location,
          comment: target.comment,
        },
      });
      updatePhoto(id, {
        defects: draft.defects.length ? draft.defects : target.defects,
        customDefect: draft.customDefect,
        severity: draft.severity,
        location: draft.location || target.location,
        comment: draft.comment || target.comment,
        cause: draft.cause,
        action: draft.action,
        request: draft.request,
      });
      showToast('AI 초안을 작성했습니다');
    } catch (error) {
      const detail = error instanceof Error && error.message
        ? error.message
        : 'AI 초안을 작성하지 못했습니다. 잠시 뒤 다시 시도해 주세요';
      showToast(detail);
    } finally {
      setDraftingPhotoId(null);
    }
  };

  const handleSave = () => {
    const payload = { modelName, partName, codeNo, tryStage, date, photos };
    const next = saveReportHistory(payload, mold, tryStage);
    setHistory(next);
    showToast(`[${mold}] ${tryStage} 보고서를 저장했습니다`);
  };

  /** PPTX를 만들고 저장한다. 저장이 끝나야만 메일·공유 버튼이 열린다. */
  const handlePptx = async () => {
    if (pptxBusy) return;
    const key = reportKey;
    setPptxBusy(true);
    try {
      const file = await createReportPptx(report);
      const result = await downloadReportPptx(file);
      if (result === 'cancelled') return;
      savedPptxRef.current = { key, file };
      setSavedPptxKey(key);
      setMailChooserOpen(false);
      // 어떤 파일을 직접 첨부해야 하는지 바로 보이도록 첨부 안내를 함께 띄운다.
      setShareNotice({ kind: 'mail', fileName: file.name, title: REPORT_MAIL_ATTACH_NOTICE_TITLE });
      showToast(result === 'saved' ? `[${file.name}] 파일을 저장했습니다` : 'PPTX 다운로드를 시작했습니다', 3200);
    } catch (err) {
      console.error(err);
      showToast('PPTX 생성에 실패했습니다. 다시 시도해 주세요');
    } finally {
      setPptxBusy(false);
    }
  };

  const handleMailChooserOpen = () => {
    if (!canSendReport) return;
    setMailChooserOpen((open) => !open);
  };

  /** 기본 메일 앱(mailto) — 제목·본문은 PPTX 파일명 규칙을 그대로 쓴다. */
  const handleMail = () => {
    if (!canSendReport) return;
    openReportMail(report, sheet);
    setShareNotice({ kind: 'mail', fileName: getReportFileName(report), title: REPORT_MAIL_ATTACH_NOTICE_TITLE });
    showToast(REPORT_MAIL_ATTACH_TOAST, 4500);
  };

  /** Gmail 작성 화면 — 제목은 PPTX 파일명과 같게, 본문은 보고서 요약을 채워 연다. */
  const handleGmail = () => {
    if (!canSendReport) return;
    openReportGmail(report);
    setShareNotice({ kind: 'mail', fileName: getReportFileName(report), title: REPORT_MAIL_ATTACH_NOTICE_TITLE });
    showToast(REPORT_MAIL_ATTACH_TOAST, 4500);
  };

  /** 폰 공유하기 — 저장해 둔 PPTX 파일을 첨부해 공유 창을 열고, 안 되면 텍스트로 내려간다. */
  const handleShare = async () => {
    const cached = savedPptxRef.current;
    if (!canSendReport || !cached || cached.key !== reportKey) return;
    const result = await shareReportFile(report, cached.file);
    if (result === 'shared') {
      setShareNotice(null);
      showToast(`${cached.file.name} 파일을 첨부해 공유 창을 열었습니다`);
    } else if (result === 'text') {
      setShareNotice({ kind: 'share', message: REPORT_FILE_SHARE_FALLBACK_NOTICE });
    } else if (result === 'copied') {
      showToast('공유를 지원하지 않아 요약을 클립보드에 복사했습니다');
    }
  };

  const sortedPhotos = useMemo(
    () => [...photos].sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]),
    [photos]
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between print:hidden">
        <div className="flex items-center gap-1.5 text-[13px] font-medium text-slate-500">
          <FileText size={15} />
          시사출 보고서 작성
        </div>
        <button
          type="button"
          onClick={() => setHistoryOpen(true)}
          className="flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[12px] font-semibold text-slate-500 ring-1 ring-slate-200 transition-colors hover:text-blue-700"
        >
          <History size={14} />
          보고서 이력
        </button>
      </div>

      {/* 사출조건표 탭과 같은 순서·같은 카드: 명판을 찍거나 올리면 보고서에 바로 반영된다. */}
      <div className="print:hidden">
        <NamePlateScanner
          value={namePlate}
          onChange={onNamePlateChange}
          showToast={showToast}
        />
      </div>
      <div className="cad-card print:hidden">
        <TryStageSelector value={tryStage} onChange={onTryStageChange} />
        {/* 차수와 함께 보고서 제목·파일명에 들어가는 작성일 — 위 카드와 같은 칸에 모아 둔다. */}
        <label className="mx-3 mb-3 flex items-center justify-between gap-3 border-t border-slate-100 pt-2.5">
          <span className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-500">
            <CalendarDays size={13} className="text-[#1D4ED8]" />
            작성일
          </span>
          <input
            type="date"
            value={date}
            onChange={(e) => onDateChange(e.target.value)}
            aria-label="보고서 작성일"
            className="cad-field rounded-md px-2.5 py-1.5 text-[13px] font-bold text-slate-700 outline-none"
          />
        </label>
      </div>

      {/* 화면에서는 위 명판·차수 카드가 같은 정보를 보여 주므로, A4 인쇄에만 들어가는 보고서 머리말. */}
      <div className="report-sheet cad-card hidden p-4 print:block">
        <div className="mb-3 flex items-baseline justify-between border-b border-[#cbd5e1] pb-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">Trial Report</div>
            <h2 className="text-[18px] font-extrabold tracking-tight text-[#1E293B]">시사출 보고서</h2>
          </div>
          <div className="cad-mono cad-plate rounded-md px-3 py-1.5 text-[15px] font-bold text-white">{tryStage}</div>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          <MetaField label="금형데이터 (연동)" value={mold} />
          <MetaField label="수지 (자동 연동)" value={resin} />
          <MetaField label="모델명" value={modelName} />
          <MetaField label="품명" value={partName} />
          <MetaField label="Code-No." value={codeNo} />
          <MetaField label="작성일" value={date} />
        </div>
      </div>

      <div className="print:hidden">
        <DefectPhotoInput
          photos={photos}
          aiConnected={aiConnected}
          draftingPhotoId={draftingPhotoId}
          onAdd={addFiles}
          onUpdate={updatePhoto}
          onRemove={(id) => onPhotosChange((prev) => prev.filter((p) => p.id !== id))}
          onAiDraft={handleAiDraft}
          onOpenSettings={onOpenSettings}
        />
      </div>

      <div className="report-sheet cad-card p-4">
        <div className="mb-3 border-b border-slate-100 pb-2 text-[14px] font-bold text-slate-800">
          문제점 상세 ({photos.length}건)
        </div>
        {sortedPhotos.length === 0 ? (
          <p className="py-6 text-center text-[13px] text-slate-400">등록된 문제점이 없습니다.</p>
        ) : (
          <ol className="space-y-3">
            {sortedPhotos.map((p, i) => (
              <li key={p.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-600 text-[11px] font-bold text-white">
                    {i + 1}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${severityBadgeClass(p.severity)}`}>
                    {p.severity}
                  </span>
                  <span className="truncate text-[12.5px] font-semibold text-slate-700">
                    {[...p.defects.map((d) => (d === '기타' && p.customDefect ? `기타(${p.customDefect})` : d))].join(', ') || '불량 유형 미선택'}
                  </span>
                </div>
                <img src={p.dataUrl} alt={p.fileName} className="mb-2 h-28 w-full rounded-lg object-cover" />
                {p.location && <p className="text-[12.5px] text-slate-600"><span className="font-semibold text-slate-500">위치:</span> {p.location}</p>}
                {p.comment && <p className="text-[12.5px] text-slate-600"><span className="font-semibold text-slate-500">문제점:</span> {p.comment}</p>}
                {p.cause && <p className="whitespace-pre-line text-[12.5px] text-slate-600"><span className="font-semibold text-slate-500">원인:</span> {p.cause}</p>}
                {p.action && <p className="whitespace-pre-line text-[12.5px] text-slate-600"><span className="font-semibold text-slate-500">대책:</span> {p.action}</p>}
                {p.request && <p className="text-[12.5px] text-slate-600"><span className="font-semibold text-slate-500">개선 요청:</span> {p.request}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>

      <button
        type="button"
        onClick={handlePptx}
        disabled={pptxBusy}
        className={`cad-btn-primary flex w-full items-center justify-center gap-2 rounded-lg py-3.5 text-[15px] font-bold transition-transform active:scale-[0.98] ${
          pptxBusy ? 'opacity-60' : ''
        }`}
      >
        <Presentation size={18} />
        {pptxBusy ? 'PPTX 생성 중...' : 'PPTX 보고서 다운로드'}
      </button>

      {canSendReport && shareNotice && (
        <div className="print:hidden">
          <ShareNoticeCard notice={shareNotice} onClose={() => setShareNotice(null)} />
        </div>
      )}

      <ExportButtons
        title="보고서 이력에 저장 (금형·차수별)"
        text="보고서 이력 저장"
        onDownload={handleSave}
        onMail={handleMailChooserOpen}
        onShare={() => { void handleShare(); }}
        mailDisabled={!canSendReport}
        shareDisabled={!canSendReport}
        disabledHint={
          savedPptxKey && savedPptxKey !== reportKey
            ? '보고서 내용이 변경되었습니다. 메일·공유하려면 PPTX를 다시 다운로드하세요.'
            : 'PPTX 다운로드 후 메일로 보내거나 폰으로 공유할 수 있습니다.'
        }
        onCopy={async () => {
          await copyReportText(report, sheet);
          showToast('보고서 요약을 클립보드에 복사했습니다');
        }}
        onPrint={printReport}
      />

      <MailChooserSheet
        open={mailChooserOpen && canSendReport}
        onClose={() => setMailChooserOpen(false)}
        onMail={() => { setMailChooserOpen(false); handleMail(); }}
        onGmail={() => { setMailChooserOpen(false); handleGmail(); }}
        hint="Gmail은 작성 화면만 열립니다. PPTX 파일은 다운로드 폴더에서 직접 첨부해 주세요."
      />

      <ReportHistoryPanel
        open={historyOpen}
        entries={history}
        onClose={() => setHistoryOpen(false)}
        onLoad={(e) => {
          const stored = parseStoredReport(e);
          if (stored) {
            onTryStageChange(toTryStage(stored.tryStage));
            onDateChange(stored.date || new Date().toISOString().slice(0, 10));
            onNamePlateChange({
              modelName: stored.modelName || '',
              partName: stored.partName || '',
              codeNo: stored.codeNo || '',
            });
            onPhotosChange(stored.photos || []);
            showToast(`${e.mold} (${e.tryStage}) 보고서를 불러왔습니다`);
          } else {
            showToast('이 항목은 요약본이라 불러올 수 없습니다');
          }
          setHistoryOpen(false);
        }}
        onDelete={(id) => setHistory(deleteReportHistory(id))}
      />
    </div>
  );
}

/** A4 인쇄 머리말에 들어가는 한 칸(화면에는 나오지 않는다). */
function MetaField({ label, value }: { label: string; value: string }) {
  return (
    <div className="cad-field rounded-md px-3 py-2">
      <div className="text-[11px] font-medium text-slate-500">{label}</div>
      <div className="text-[13.5px] font-bold text-slate-800">{value || '—'}</div>
    </div>
  );
}
