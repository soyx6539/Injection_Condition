import { useMemo, useState } from 'react';
import { History, FileText, CalendarDays, Presentation } from 'lucide-react';
import type { InjectionSheet, NamePlateInfo, ReportPhoto, TryStage } from '../types';
import { TRY_STAGES } from '../types';
import { buildReportText, copyReportText, openReportMail, printReport, shareReport, SEVERITY_ORDER } from '../reportUtils';
import { DefectPhotoInput } from './DefectPhotoInput';
import { NamePlateScanner } from './NamePlateScanner';
import { TrialStagePicker } from './TrialStagePicker';
import { ExportButtons } from './ExportButtons';
import { ReportHistoryPanel } from './ReportHistoryPanel';
import { deleteReportHistory, getAiKey, loadReportHistory, parseStoredReport, saveReportHistory, type TrialHistoryEntry } from '../storage';
import { downloadReportPptx } from '../pptxExport';

interface Props {
  sheet: InjectionSheet;
  namePlate: NamePlateInfo;
  onNamePlateChange: (info: NamePlateInfo) => void;
  showToast: (msg: string) => void;
}

function severityBadgeClass(s: ReportPhoto['severity']): string {
  if (s === '긴급(수정필수)') return 'bg-red-100 text-red-700';
  if (s === '보통') return 'bg-amber-100 text-amber-700';
  return 'bg-emerald-100 text-emerald-700';
}

export function TrialReportView({ sheet, namePlate, onNamePlateChange, showToast }: Props) {
  const [tryStage, setTryStage] = useState<TryStage>('T1');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [photos, setPhotos] = useState<ReportPhoto[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState<TrialHistoryEntry[]>(() => loadReportHistory());

  const mold = sheet.basic.mold.v.trim() || '금형 미지정';
  const resin = sheet.basic.resin.v.trim();
  const aiConnected = Boolean(getAiKey());
  const modelName = namePlate.modelName;
  const partName = namePlate.partName;
  const codeNo = namePlate.codeNo || sheet.basic.mold.v.trim();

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

      <div className="report-sheet rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <div className="mb-3 flex items-baseline justify-between border-b-2 border-blue-600/10 pb-3">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-blue-600">Trial Report</div>
            <h2 className="text-[18px] font-bold text-slate-900">시사출 보고서</h2>
          </div>
          <div className="rounded-lg bg-blue-600 px-3 py-1.5 text-[15px] font-bold text-white">{tryStage}</div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">금형데이터 (사출조건표 연동)</div>
            <div className="text-[14px] font-bold text-slate-800">{mold}</div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">수지 (자동 연동)</div>
            <div className="text-[14px] font-bold text-slate-800">{resin || '—'}</div>
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">모델명</div>
            <input
              type="text"
              value={modelName}
              onChange={(e) => onNamePlateChange({ ...namePlate, modelName: e.target.value })}
              placeholder="모델명 입력"
              className="w-full bg-transparent text-[13px] font-semibold text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400"
            />
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">품명</div>
            <input
              type="text"
              value={partName}
              onChange={(e) => onNamePlateChange({ ...namePlate, partName: e.target.value })}
              placeholder="품명 입력"
              className="w-full bg-transparent text-[13px] font-semibold text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400"
            />
          </div>
          <TrialStagePicker
            tryStage={tryStage}
            onChange={setTryStage}
          />
          <div className="col-span-2 rounded-xl bg-slate-50 px-3 py-2">
            <div className="text-[11px] font-medium text-slate-500">Code-No. (기본값: 금형데이터 자동 연동)</div>
            <input
              type="text"
              value={codeNo}
              onChange={(e) => onNamePlateChange({ ...namePlate, codeNo: e.target.value })}
              placeholder="Code-No. 입력"
              className="w-full bg-transparent text-[13px] font-semibold text-slate-800 outline-none placeholder:font-normal placeholder:text-slate-400"
            />
          </div>
          <div className="rounded-xl bg-slate-50 px-3 py-2 print:hidden">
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
          <div className="col-span-2 hidden rounded-xl bg-slate-50 px-3 py-2 print:block">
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

      <div className="report-sheet rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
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
        className={`flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-[15px] font-semibold text-white shadow-md transition-transform active:scale-[0.98] ${
          pptxBusy ? 'bg-slate-400' : 'bg-blue-600 shadow-blue-600/25 hover:bg-blue-700'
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

      <NamePlateScanner value={{ modelName, partName, codeNo }} onChange={onNamePlateChange} showToast={showToast} />

      <ReportHistoryPanel
        open={historyOpen}
        entries={history}
        onClose={() => setHistoryOpen(false)}
        onLoad={(e) => {
          const stored = parseStoredReport(e);
          if (stored) {
            setTryStage((TRY_STAGES as string[]).includes(stored.tryStage) ? (stored.tryStage as TryStage) : 'T1');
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
