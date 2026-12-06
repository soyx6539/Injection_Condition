import { useRef } from 'react';
import { Camera, Images, Trash2, Sparkles, LoaderCircle, X, Settings } from 'lucide-react';
import { DEFECT_TYPES, SEVERITIES } from '../types';
import type { DefectType, ReportPhoto, Severity } from '../types';

interface Props {
  photos: ReportPhoto[];
  aiConnected: boolean;
  /** AI가 분석 중인 사진 id — 해당 사진의 버튼만 로딩으로 바뀌고 중복 클릭을 막는다. */
  draftingPhotoId?: string | null;
  onAdd: (files: FileList) => void;
  onUpdate: (id: string, patch: Partial<ReportPhoto>) => void;
  onRemove: (id: string) => void;
  onAiDraft: (id: string) => void;
  /** AI 키가 없을 때 설정 창을 열어 주는 콜백(없으면 안내 문구만 보인다). */
  onOpenSettings?: () => void;
}

export function DefectPhotoInput({
  photos, aiConnected, draftingPhotoId = null, onAdd, onUpdate, onRemove, onAiDraft, onOpenSettings,
}: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const drafting = Boolean(draftingPhotoId);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 print:hidden">
        <button
          type="button"
          onClick={() => cameraRef.current?.click()}
          className="flex flex-col items-center gap-2 rounded-2xl bg-blue-600 px-4 py-5 text-white shadow-md shadow-blue-600/20 transition-transform active:scale-[0.97]"
        >
          <Camera size={26} />
          <span className="text-[14px] font-semibold">카메라 촬영</span>
        </button>
        <button
          type="button"
          onClick={() => galleryRef.current?.click()}
          className="flex flex-col items-center gap-2 rounded-2xl bg-white px-4 py-5 text-blue-700 shadow-sm ring-1 ring-blue-200 transition-transform active:scale-[0.97]"
        >
          <Images size={26} />
          <span className="text-[14px] font-semibold">사진 여러 장 올리기</span>
        </button>
      </div>

      <input
        ref={cameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onAdd(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={galleryRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) onAdd(e.target.files);
          e.target.value = '';
        }}
      />

      {!aiConnected && (
        <div className="flex items-start gap-2 rounded-xl bg-amber-50 px-3.5 py-2.5 print:hidden">
          <p className="text-[12px] leading-relaxed text-amber-700">
            Vision AI 키가 연결되지 않았습니다. 불량 유형과 코멘트를 직접 입력해도 보고서가 만들어지고,
            AI 자동 초안을 쓰려면 키를 연결해 주세요.
          </p>
          {onOpenSettings && (
            <button
              type="button"
              onClick={onOpenSettings}
              className="ml-auto flex shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-2.5 py-1.5 text-[11.5px] font-semibold text-white"
            >
              <Settings size={12} />
              설정 열기
            </button>
          )}
        </div>
      )}

      {photos.length === 0 && (
        <p className="rounded-2xl border border-dashed border-slate-300 py-8 text-center text-[13px] text-slate-400 print:hidden">
          사진을 추가하고 문제점을 기록하세요.
        </p>
      )}

      <div className="space-y-3">
        {photos.map((p, idx) => (
          <div key={p.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
            <div className="relative print:hidden">
              <img src={p.dataUrl} alt={p.fileName} className="h-40 w-full object-cover" />
              <span className="absolute left-2 top-2 rounded-full bg-slate-900/70 px-2.5 py-1 text-[11px] font-semibold text-white">
                #{idx + 1}
              </span>
              <button
                type="button"
                onClick={() => onRemove(p.id)}
                className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1.5 text-slate-500 shadow transition-colors hover:text-red-600"
                aria-label="사진 삭제"
              >
                <X size={14} />
              </button>
            </div>

            <div className="space-y-3 p-3.5">
              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-500">불량 유형 (다중 선택)</div>
                <div className="flex flex-wrap gap-1.5">
                  {DEFECT_TYPES.map((t: DefectType) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() =>
                        onUpdate(p.id, {
                          defects: p.defects.includes(t)
                            ? p.defects.filter((d) => d !== t)
                            : [...p.defects, t],
                        })
                      }
                      className={`rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors ${
                        p.defects.includes(t)
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 text-slate-500 hover:bg-blue-100 hover:text-blue-700'
                      }`}
                    >
                      {t}
                    </button>
                  ))}
                </div>
                {p.defects.includes('기타') && (
                  <input
                    type="text"
                    value={p.customDefect}
                    onChange={(e) => onUpdate(p.id, { customDefect: e.target.value })}
                    placeholder="기타 불량 내용을 입력하세요"
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[13px] text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                )}
              </div>

              <div>
                <div className="mb-1.5 text-[11px] font-semibold text-slate-500">심각도</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SEVERITIES.map((s: Severity) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => onUpdate(p.id, { severity: s })}
                      className={`rounded-xl border py-2 text-[12px] font-semibold transition-colors ${
                        p.severity === s
                          ? s === '긴급(수정필수)'
                            ? 'border-red-500 bg-red-500 text-white'
                            : s === '보통'
                              ? 'border-amber-500 bg-amber-500 text-white'
                              : 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-slate-200 bg-white text-slate-500 hover:border-blue-300'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <input
                  type="text"
                  value={p.location}
                  onChange={(e) => onUpdate(p.id, { location: e.target.value })}
                  placeholder="발생 위치 (예: 내부 측벽, 게이트 반대편)"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                />
                <textarea
                  value={p.comment}
                  onChange={(e) => onUpdate(p.id, { comment: e.target.value })}
                  placeholder="문제점 설명 (예: 취출 시 간섭 의심)"
                  rows={2}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                />
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-slate-500">원인 (여러 줄 입력, 각 줄이 글머리 기호로 표시됩니다)</div>
                  <textarea
                    value={p.cause || ''}
                    onChange={(e) => onUpdate(p.id, { cause: e.target.value })}
                    placeholder={"- 원인 내용"}
                    rows={3}
                    className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
                <div>
                  <div className="mb-1 text-[11px] font-semibold text-slate-500">대책 (여러 줄 입력, 각 줄이 글머리 기호로 표시됩니다)</div>
                  <textarea
                    value={p.action || ''}
                    onChange={(e) => onUpdate(p.id, { action: e.target.value })}
                    placeholder={"- 대책 내용"}
                    rows={3}
                    className="w-full resize-y rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                  />
                </div>
                <textarea
                  value={p.request}
                  onChange={(e) => onUpdate(p.id, { request: e.target.value })}
                  placeholder="개선 요청사항"
                  rows={2}
                  className="w-full resize-none rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-[13px] text-slate-800 outline-none focus:border-blue-500 focus:bg-white"
                />
              </div>

              <div className="flex gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => onAiDraft(p.id)}
                  disabled={!aiConnected || drafting}
                  aria-busy={draftingPhotoId === p.id}
                  className={`flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-[12.5px] font-semibold transition-colors ${
                    !aiConnected || drafting
                      ? 'cursor-not-allowed bg-slate-100 text-slate-400'
                      : 'bg-blue-50 text-blue-700 hover:bg-blue-100'
                  }`}
                >
                  {draftingPhotoId === p.id ? (
                    <>
                      <LoaderCircle size={14} className="animate-spin" />
                      AI 분석 중...
                    </>
                  ) : (
                    <>
                      <Sparkles size={14} />
                      AI 자동 초안
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onRemove(p.id)}
                  className="flex items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2.5 text-[12.5px] font-semibold text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 size={14} />
                  삭제
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
