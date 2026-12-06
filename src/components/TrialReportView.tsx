import { useMemo, useRef, useState } from 'react';
import { History, FileText, CalendarDays, Presentation, Pencil } from 'lucide-react';
import type { InjectionSheet, NamePlateInfo, ReportPhoto } from '../types';
import { toTryStage } from '../types';
import { buildReportText, copyReportText, openReportMail, printReport, shareReport, SEVERITY_ORDER } from '../reportUtils';
import { DefectPhotoInput } from './DefectPhotoInput';
import { NamePlateScanner } from './NamePlateScanner';
import { TryStageSelector } from './TryStageSelector';
import { ExportButtons } from './ExportButtons';
import { ReportHistoryPanel } from './ReportHistoryPanel';
import { deleteReportHistory, getAiKey, loadReportHistory, parseStoredReport, saveReportHistory, type TrialHistoryEntry } from '../storage';
import { downloadReportPptx } from '../pptxExport';

interface Props {
  sheet: InjectionSheet;
  namePlate: NamePlateInfo;
  onNamePlateChange: (info: NamePlateInfo) => void;
  /** 사출조건표 탭과 같은 트라이 차수(양방향 동기화) */
  tryStage: string;
  onTryStageChange: (t: string) => void;
  showToast: (msg: string) => void;
}

function severityBadgeClass(s: ReportPhoto['severity']): string {
  if (s === '긴급(수정필수)') return 'bg-red-100 text-red-700';
  if (s === '보통') return 'bg-amber-100 text-amber-700';
  return 'bg-emerald-100 text-emerald-700';
}

export function TrialReportView({
  sheet, namePlate, onNamePlateChange, tryStage, onTryStageChange, showToast,
}: Props) {
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [photos, setPhotos] = useState<ReportPhoto[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<TrialHistoryEntry[]>(() => loadReportHistory());
  // 명판 카드로 내려가기 위한 참조 — 보고서 안의 "명판 카드에서 수정"에서 쓴다.
  const plateCardRef = useRef<HTMLDivElement>(null);

  const mold = sheet.basic.mold.v.trim() || '금형 미지정';
  const resin = sheet.basic.resin.v.trim();
  const aiConnected = Boolean(getAiKey());
  const modelName = namePlate.modelName;
  const partName = namePlate.partName;
  const codeNo = namePlate.codeNo || sheet.basic.mold.v.trim();
  // 명판을 찍어 값이 하나라도 들어왔으면 보고서 안에서는 결과만 보여 주고,
  // 비어 있을 때만 보고서에서 직접 입력할 수 있게 한다(명판 카드와 입력란이 겹치지 않게).
  const plateRecognized = Boolean(namePlate.modelName || namePlate.partName || namePlate.codeNo);
  // 실제로 사진에서 읽힌 경우에만 보고서 입력란을 읽기 전용으로 바꿈다 — 보고서에서 직접
  // 타이핑하는 중에 입력란이 사라지지 않도록, 입력한 값만으로는 바꾸지 않는다.
  const [photoRecognized, setPhotoRecognized] = useState(false);
  const showPlateSummary = photoRecognized && plateRecognized;

  const report = { mold, resin, modelName, partName, codeNo, tryStage, date, photos };

  const addFiles = (files: FileList) => {
    Array.from(files).forEach((f) => {
      if (!f.type.startsWith('image/')) return;
      const reader = new FileReader();
      reader.onload = () => {
        setPhotos((prev) => [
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
    setPhotos((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const handleAiDraft = (id: string) => {
    const target = photos.find((p) => p.id === id);
    if (!target) return;
    try {
      const parsed = JSON.parse(localStorage.getItem('trial-ai-last-draft') || 'null');
      if (parsed && typeof parsed === 'object') {
        updatePhoto(id, {
          defects: parsed.defects || [],
          severity: parsed.severity || target.severity,
          location: parsed.location || target.location,
          comment: parsed.comment || target.comment,
          request: parsed.request || target.request,
          cause: parsed.cause || target.cause,
          action: parsed.action || target.action,
        });
        showToast('AI 초안을 적용했습니다');
        return;
      }
    } catch {
      // 파싱 실패 시 안내 문구로 진행
    }
    showToast('AI 초안은 Vision AI 연결 후 사용할 수 있습니다');
  };

  const handleSave = () => {
    const payload = { modelName, partName, codeNo, tryStage, date, photos };
    const next = saveReportHistory(payload, mold, tryStage);
    setHistory(next);
    showToast(`[${mold}] ${tryStage} 보고서를 저장했습니다`);
  };

  const [pptxBusy, setPptxBusy] = useState(false);
  const handlePptx = async () => {
    if (pptxBusy) return;
    setPptxBusy(true);
    try {
      await downloadReportPptx(report);
      showToast('PPTX 보고서를 다운로드했습니다');
    } catch (err) {
      console.error(err);
      showToast('PPTX 생성에 실패했습니다. 다시 시도해 주세요');
    } finally {
      setPptxBusy(false);
    }
  };

  const handleShare = async () => {
    const result = await shareReport(report, sheet);
    if (result === 'copied') showToast('공유를 지원하지 않아 요약을 클립보드에 복사했습니다');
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

      {/* 사출조건표 탭과 같은 순서·같은 카드: 명판을 찍거나 올리면 아래 보고서에 바로 반영된다. */}
      <div ref={plateCardRef} className="print:hidden">
        <NamePlateScanner
          value={namePlate}
          onChange={onNamePlateChange}
          showToast={showToast}
          onRecognized={() => setPhotoRecognized(true)}
        />
      </div>
      <div className="cad-card print:hidden">
        <TryStageSelector value={tryStage} onChange={onTryStageChange} />
      </div>

      <div className="report-sheet cad-card p-4">
        <div className="mb-3 flex items-baseline justify-between border-b border-[#cbd5e1] pb-3">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#1D4ED8]">Trial Report</div>
            <h2 className="text-[18px] font-extrabold tracking-tight text-[#1E293B]">시사출 보고서</h2>
          </div>
          <div className="cad-mono cad-plate rounded-md px-3 py-1.5 text-[15px] font-bold text-white">{tryStage}</div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="cad-field rounded-md px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">금형데이터 (연동)</div>
            <div className="text-[14px] font-bold text-slate-800">{mold}</div>
          </div>
          <div className="cad-field rounded-md px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">수지 (자동 연동)</div>
            <div className="text-[14px] font-bold text-slate-800">{resin || '—'}</div>
          </div>
          {showPlateSummary ? (
            <div className="cad-field col-span-2 rounded-md px-3 py-2 print:hidden">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-medium text-slate-500">명판 정보 (위 카드와 연동)</div>
                <button
                  type="button"
                  onClick={() => {
                    // 명판 카드에서 다시 찍거나 고칠 수 있게 위로 올린다.
                    plateCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="print:hidden flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8] transition-colors hover:bg-white"
                >
                  <Pencil size={11} />
                  명판 카드에서 수정
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                <SummaryRow label="모델명" value={modelName} />
                <SummaryRow label="품명" value={partName} />
                <SummaryRow label="Code-No." value={codeNo} />
              </div>
            </div>
          ) : (
            <>
              <div className="cad-field rounded-md px-3 py-2">
                <div className="text-[11px] font-medium text-slate-500">모델명</div>
                <input
                  type="text"
                  value={modelName}
                  onChange={(e) => onNamePlateChange({ ...namePlate, modelName: e.target.value })}
                  placeholder="모델명 입력"
                  className="w-full bg-transparent text-[13px] font-semibold text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400"
                />
              </div>
              <div className="cad-field rounded-md px-3 py-2">
                <div className="text-[11px] font-medium text-slate-500">품명</div>
                <input
                  type="text"
                  value={partName}
                  onChange={(e) => onNamePlateChange({ ...namePlate, partName: e.target.value })}
                  placeholder="품명 입력"
                  className="w-full bg-transparent text-[13px] font-semibold text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400"
                />
              </div>
              <div className="cad-field col-span-2 rounded-md px-3 py-2">
                <div className="text-[11px] font-medium text-slate-500">Code-No. (기본값: 금형데이터 자동 연동)</div>
                <input
                  type="text"
                  value={codeNo}
                  onChange={(e) => onNamePlateChange({ ...namePlate, codeNo: e.target.value })}
                  placeholder="Code-No. 입력"
                  className="w-full bg-transparent text-[13px] font-semibold text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400"
                />
              </div>
            </>
          )}
          <div className="cad-field rounded-md px-3 py-2 print:hidden">
            <div className="text-[11px] font-medium text-slate-500">트라이 차수 (Try)</div>
            <div className="cad-mono text-[13.5px] font-bold text-[#1D4ED8]">{tryStage}</div>
          </div>
          <div className="cad-field rounded-md px-3 py-2 print:hidden">
            <div className="mb-0.5 flex items-center gap-1 text-[11px] font-medium text-slate-500">
              <CalendarDays size={12} />
              작성일
            </div>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-transparent text-[13px] font-semibold text-slate-800 outline-none"
            />
          </div>
          <div className="cad-field col-span-2 hidden rounded-md px-3 py-2 print:block">
            <div className="text-[11px] font-medium text-slate-500">모델명 / 품명 / Code-No. / 차수 / 작성일</div>
            <div className="text-[13px] font-semibold text-slate-800">
              {modelName || '—'} / {partName || '—'} / {codeNo || '—'} / {tryStage} / {date || '—'}
            </div>
          </div>
        </div>
      </div>

      <div className="print:hidden">
        <DefectPhotoInput
          photos={photos}
          aiConnected={aiConnected}
          onAdd={addFiles}
          onUpdate={updatePhoto}
          onRemove={(id) => setPhotos((prev) => prev.filter((p) => p.id !== id))}
          onAiDraft={handleAiDraft}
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

      <ExportButtons
        title="보고서 이력에 저장 (금형·차수별)"
        text="보고서 이력 저장"
        onDownload={handleSave}
        onMail={() => openReportMail(report, sheet)}
        onShare={handleShare}
        onCopy={async () => {
          await copyReportText(report, sheet);
          showToast('보고서 요약을 클립보드에 복사했습니다');
        }}
        onPrint={printReport}
      />

      <ReportHistoryPanel
        open={historyOpen}
        entries={history}
        onClose={() => setHistoryOpen(false)}
        onLoad={(e) => {
          const stored = parseStoredReport(e);
          if (stored) {
            onTryStageChange(toTryStage(stored.tryStage));
            setDate(stored.date || new Date().toISOString().slice(0, 10));
            onNamePlateChange({
              modelName: stored.modelName || '',
              partName: stored.partName || '',
              codeNo: stored.codeNo || '',
            });
            setPhotos(stored.photos || []);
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

/** 보고서 안에서 명판 값을 읽기 전용으로 보여 주는 한 줄. 수정은 위 명판 카드에서 한다. */
function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-3 py-1.5">
      <span className="w-[68px] shrink-0 text-[11.5px] font-semibold text-slate-500">{label}</span>
      <span className={`min-w-0 flex-1 break-words text-[13.5px] font-bold ${value ? 'text-slate-800' : 'text-slate-300'}`}>
        {value || '—'}
      </span>
    </div>
  );
}
