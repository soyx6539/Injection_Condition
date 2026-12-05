import { useId, useRef, useState } from 'react';
import { Camera, CheckCircle2, Images, LoaderCircle, Settings2, Sparkles, X } from 'lucide-react';
import type { SheetPhoto, SheetPhotoTag } from '../types';
import { HOT_RUNNER_STARTS, SHEET_PHOTO_TAGS } from '../types';
import { getAiKey, getAiProvider } from '../storage';
import { extractSheetFromPhotos } from '../services/sheetVision';
import { describeSummary, type FillSummary, type SheetPatch } from '../services/sheetPatch';

interface Props {
  photos: SheetPhoto[];
  onAdd: (files: FileList, tag?: SheetPhotoTag) => void;
  onRemove: (id: string) => void;
  onRetag: (id: string, tag: SheetPhotoTag) => void;
  onSetHotRunnerStart: (id: string, start: number) => void;
  /** AI가 읽은 값을 조건표에 병합하고, 몇 개가 채워졌는지 돌려준다 */
  onAutoFill: (patch: SheetPatch) => FillSummary;
  onOpenSettings: () => void;
  aiConnected: boolean;
}

const STATUS_ERROR = '분석 실패';
const GALLERY_OPTIONS = [
  { tag: '사출', label: '사출 조건 사진 올리기' },
  { tag: '핫러너', label: 'HRS 관련 사진 올리기' },
] as const;

/**
 * 사출조건표 탭의 사출기·핫러너 모니터 사진 입력.
 * 사진 촬영(capture=environment)과 여러 장 업로드(갤러리/파일)를 둘 다 지원하고,
 * 모아 둔 사진을 Vision AI로 읽어 조건표를 자동으로 채운다.
 */
export function SheetPhotoInput({
  photos, onAdd, onRemove, onRetag, onSetHotRunnerStart, onAutoFill, onOpenSettings, aiConnected,
}: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const galleryTagRef = useRef<SheetPhotoTag>('사출');
  const galleryButtonRef = useRef<HTMLButtonElement>(null);
  const galleryOptionsId = useId();
  const [showGalleryOptions, setShowGalleryOptions] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [showKeyHint, setShowKeyHint] = useState(false);
  const [lastRun, setLastRun] = useState<{ count: number; summary: FillSummary; at: string } | null>(null);
  const detectingTags = photos.some((photo) => photo.detectingTag);

  const runAi = async () => {
    if (busy || detectingTags) return;
    if (photos.length === 0) {
      setStatus('사진을 먼저 추가해 주세요');
      setErrorMsg('');
      setShowKeyHint(false);
      return;
    }
    const key = getAiKey();
    if (!key) {
      setShowKeyHint(true);
      setStatus('AI 키 설정 필요');
      setErrorMsg('');
      return;
    }
    setBusy(true);
    setShowKeyHint(false);
    setErrorMsg('');
    setStatus(`사진 ${photos.length}장 분석 중...`);
    try {
      const result = await extractSheetFromPhotos(photos, { provider: getAiProvider(), key });
      const summary = onAutoFill(result.patch);
      const at = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      setLastRun({ count: result.photoCount, summary, at });
      if (summary.total === 0) {
        setStatus('읽은 값 없음');
      } else if (summary.changed === 0) {
        setStatus(`${summary.total}개 항목 확인 · 이미 반영됨`);
      } else {
        setStatus(`${summary.total}개 항목 자동 입력 완료`);
      }
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : '사진을 분석하지 못했습니다';
      setStatus(STATUS_ERROR);
      setErrorMsg(message);
      if (/키/.test(message)) setShowKeyHint(true);
    } finally {
      setBusy(false);
    }
  };

  const buttonLabel = busy
    ? `사진 ${photos.length}장 분석 중...`
    : detectingTags
      ? '사진 종류 확인 중...'
      : lastRun
        ? '조건표 다시 채우기'
        : '조건표 자동 채우기';

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm ring-1 ring-slate-100">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12px] font-semibold text-slate-600">
          <Images size={14} className="text-blue-600" />
          사출기·핫러너 사진
        </span>
        <span className="text-[11px] font-medium text-slate-400">{photos.length}장</span>
      </div>

      {/* 카메라 촬영 */}
      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) onAdd(event.target.files);
          event.target.value = '';
        }}
      />
      {/* 사진 여러 장 올리기: capture 속성 없음 */}
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          if (event.target.files?.length) onAdd(event.target.files, galleryTagRef.current);
          event.target.value = '';
        }}
      />

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2.5 text-[13px] font-semibold text-white shadow-sm shadow-blue-600/20 transition-transform active:scale-[0.97]"
        >
          <Camera size={16} />
          카메라 촬영
        </button>
        <button
          ref={galleryButtonRef}
          type="button"
          aria-expanded={showGalleryOptions}
          aria-controls={galleryOptionsId}
          onClick={() => setShowGalleryOptions((open) => !open)}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-white px-2 py-2.5 text-center text-[13px] font-semibold text-blue-700 ring-1 ring-blue-200 transition-transform active:scale-[0.97]"
        >
          <Images size={16} className="shrink-0" />
          사진 여러 장 올리기
        </button>
      </div>
      <div id={galleryOptionsId} hidden={!showGalleryOptions}>
        {showGalleryOptions && (
          <div className="mt-2 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-2">
            {GALLERY_OPTIONS.map(({ tag, label }) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  galleryTagRef.current = tag;
                  setShowGalleryOptions(false);
                  galleryButtonRef.current?.focus();
                  galleryRef.current?.click();
                }}
                className="min-h-11 rounded-lg bg-white px-2 py-2 text-[13px] font-semibold text-blue-700 ring-1 ring-blue-200 hover:bg-blue-50"
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>

      {photos.length === 0 ? (
        <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
          올리기 버튼에서 사진을 여러 장 선택할 수 있습니다.
        </p>
      ) : (
        <div className="mt-2.5 -mx-0.5 flex gap-2 overflow-x-auto pb-1">
          {photos.map((p) => {
            const tagIndex = SHEET_PHOTO_TAGS.indexOf(p.tag);
            const nextTag = SHEET_PHOTO_TAGS[(tagIndex + 1) % SHEET_PHOTO_TAGS.length];
            return (
              <div key={p.id} className="w-[74px] shrink-0">
                <div className="relative">
                  <img
                    src={p.dataUrl}
                    alt={p.fileName}
                    className="h-[74px] w-[74px] rounded-lg border border-slate-200 object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => onRemove(p.id)}
                    className="absolute -right-1 -top-1 rounded-full bg-white p-1 text-slate-500 shadow ring-1 ring-slate-200 transition-colors hover:text-red-600 disabled:opacity-40"
                    aria-label={`${p.fileName} 사진 삭제`}
                    disabled={busy}
                  >
                    <X size={11} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onRetag(p.id, nextTag)}
                  title="눌러서 구분을 바꿉니다"
                  disabled={busy}
                  className="mt-1 w-full truncate rounded-full bg-blue-50 px-1 py-0.5 text-[10.5px] font-semibold text-blue-700 transition-colors hover:bg-blue-100 disabled:opacity-50"
                >
                  {p.detectingTag ? '구분 확인 중…' : p.tag}
                </button>
                {p.tag === '핫러너' && (
                  <div role="group" aria-label={`${p.fileName} 핫러너 시작 존`} className="mt-1 grid grid-cols-3 gap-0.5">
                    {HOT_RUNNER_STARTS.map((start) => (
                      <button
                        key={start}
                        type="button"
                        aria-pressed={(p.hotRunnerStart ?? 1) === start}
                        title={`핫러너 ${start}존부터`}
                        disabled={busy}
                        onClick={() => onSetHotRunnerStart(p.id, start)}
                        className="rounded-full bg-slate-100 py-1 text-[10px] font-semibold text-slate-600 hover:bg-blue-100 aria-pressed:bg-blue-600 aria-pressed:text-white disabled:opacity-50"
                      >
                        {start}~
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* AI 자동 채우기 */}
      <button
        type="button"
        onClick={runAi}
        disabled={busy || detectingTags}
        className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 py-3 text-[13.5px] font-semibold text-white shadow-sm shadow-blue-600/25 transition-transform active:scale-[0.98] disabled:cursor-wait disabled:from-indigo-400 disabled:to-blue-400"
      >
        {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Sparkles size={17} />}
        {buttonLabel}
      </button>

      <div className="mt-1.5 text-[11px] leading-snug text-slate-400">
        사진 속 화면을 읽어 조건표의 <span className="font-semibold text-slate-500">빈 칸만</span> 채웁니다
      </div>

      {status && (
        <div
          className={`mt-1 flex items-center gap-1 text-[11.5px] font-semibold ${
            status === STATUS_ERROR ? 'text-red-600' : 'text-blue-700'
          }`}
        >
          {status.includes('완료') && <CheckCircle2 size={13} />}
          {status}
        </div>
      )}

      {errorMsg && !showKeyHint && (
        <div className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-[11.5px] leading-relaxed text-red-700 ring-1 ring-red-200">
          {errorMsg}
        </div>
      )}

      {lastRun && lastRun.summary.total > 0 && (
        <div className="mt-2 rounded-xl bg-blue-50/70 px-3 py-2 text-[11px] leading-relaxed text-blue-800 ring-1 ring-blue-100">
          <div className="font-semibold">
            최근 분석 {lastRun.at} · 사진 {lastRun.count}장 · {lastRun.summary.total}개 항목 인식
          </div>
          <div className="mt-0.5 text-blue-700/90">{describeSummary(lastRun.summary)}</div>
        </div>
      )}

      {(showKeyHint || !aiConnected) && (
        <div className="mt-2 rounded-xl bg-amber-50 px-3 py-2.5 text-[11.5px] leading-relaxed text-amber-800 ring-1 ring-amber-200">
          <div className="font-semibold">
            {aiConnected ? 'AI 키를 확인해 주세요' : 'Vision AI 키가 아직 없습니다'}
          </div>
          <div className="mt-0.5">
            {aiConnected
              ? errorMsg || '설정에 저장된 키가 유효한지 확인해 주세요.'
              : 'Gemini 또는 OpenAI 키를 저장하면 사진을 읽어 조건표를 채울 수 있습니다.'}
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-[11.5px] font-semibold text-white"
          >
            <Settings2 size={13} />
            설정 열기
          </button>
        </div>
      )}
    </div>
  );
}
