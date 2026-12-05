import { useRef } from 'react';
import { Camera, Images, X } from 'lucide-react';
import type { SheetPhoto, SheetPhotoTag } from '../types';
import { SHEET_PHOTO_TAGS } from '../types';

interface Props {
  photos: SheetPhoto[];
  onAdd: (files: FileList) => void;
  onRemove: (id: string) => void;
  onRetag: (id: string, tag: SheetPhotoTag) => void;
}

/**
 * 사출조건표 탭의 사출기·핫러너 모니터 사진 입력.
 * 사진 촬영(capture=environment)과 여러 장 업로드(갤러리/파일)를 둘 다 지원한다.
 */
export function SheetPhotoInput({ photos, onAdd, onRemove, onRetag }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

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
          if (event.target.files?.length) onAdd(event.target.files);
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
          type="button"
          onClick={() => galleryRef.current?.click()}
          className="flex items-center justify-center gap-1.5 rounded-xl bg-white py-2.5 text-[13px] font-semibold text-blue-700 ring-1 ring-blue-200 transition-transform active:scale-[0.97]"
        >
          <Images size={16} />
          사진 여러 장 올리기
        </button>
      </div>

      {photos.length === 0 ? (
        <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
          사출기·핫러너 모니터 화면을 찍거나 갤러리에서 여러 장 불러와 한 세트로 모아 둡니다.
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
                    className="absolute -right-1 -top-1 rounded-full bg-white p-1 text-slate-500 shadow ring-1 ring-slate-200 transition-colors hover:text-red-600"
                    aria-label={`${p.fileName} 사진 삭제`}
                  >
                    <X size={11} />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => onRetag(p.id, nextTag)}
                  title="눌러서 구분을 바꿉니다"
                  className="mt-1 w-full truncate rounded-full bg-blue-50 px-1 py-0.5 text-[10.5px] font-semibold text-blue-700 transition-colors hover:bg-blue-100"
                >
                  {p.tag}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
