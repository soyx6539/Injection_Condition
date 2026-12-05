import { useRef } from 'react';
import { Camera, Images, Trash2, Sparkles, FileImage } from 'lucide-react';
import type { PhotoItem, PhotoTag } from '../types';

const TAGS: PhotoTag[] = ['사출', '계량', '히터', '사출게이트', '핫러너'];

interface Props {
  photos: PhotoItem[];
  onAdd: (files: FileList) => void;
  onRemove: (id: string) => void;
  onRetag: (id: string, tag: PhotoTag) => void;
  onSample: () => void;
  aiConnected: boolean;
}

export function PhotoInput({ photos, onAdd, onRemove, onRetag, onSample, aiConnected }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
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

      <button
        type="button"
        onClick={onSample}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-300 bg-blue-50 py-3.5 text-[14px] font-semibold text-blue-700 transition-colors hover:bg-blue-100"
      >
        <Sparkles size={18} />
        샘플(M224-034) 불러와 테스트하기
      </button>

      {!aiConnected && (
        <p className="rounded-xl bg-amber-50 px-3.5 py-2.5 text-[12px] leading-relaxed text-amber-700">
          Vision AI 키가 연결되지 않았습니다. 샘플 데이터로 테스트하거나, 결과 화면에서 수치를 직접 수정할 수 있습니다.
        </p>
      )}

      {photos.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 text-[13px] font-medium text-slate-500">
            <FileImage size={15} />
            업로드한 사진 {photos.length}장
          </div>
          <div className="grid grid-cols-2 gap-3">
            {photos.map((p) => (
              <div key={p.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="relative">
                  <img src={p.dataUrl} alt={p.fileName} className="h-28 w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => onRemove(p.id)}
                    className="absolute right-1.5 top-1.5 rounded-full bg-white/90 p-1.5 text-slate-500 shadow transition-colors hover:text-red-600"
                    aria-label="사진 삭제"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="p-2">
                  <div className="flex flex-wrap gap-1">
                    {TAGS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => onRetag(p.id, t)}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors ${
                          p.tag === t
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 text-slate-500 hover:bg-blue-100 hover:text-blue-700'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
