import { useRef, useState } from 'react';
import { Camera, CheckCircle2, Images, LoaderCircle, Pencil, RotateCcw, ScanLine, X } from 'lucide-react';
import type { NamePlateInfo } from '../types';
import { getAiKey, getAiProvider } from '../storage';
import { MAX_IMAGE_EDGE, resizeDataUrl } from '../services/sheetVision';

// 명판은 한 장이라 Flash Lite 기준 2초 안팎에 끝난다. 60초를 넘기면
// 업로드/네트워크 문제로 보고 기다림을 끝낸다.
const PLATE_TIMEOUT_MS = 60_000;

interface Props {
  value: NamePlateInfo;
  onChange: (info: NamePlateInfo) => void;
  showToast: (message: string) => void;
  /** 이미지로 저장할 때: 버튼·안내 없이 명판 정보만 깔끔하게 보여 준다. */
  captureMode?: boolean;
  /** 사진에서 명판을 실제로 읽었을 때 알린다(보고서 탭이 입력란을 읽기 전용으로 바꾼다). */
  onRecognized?: () => void;
}

interface AiResponse {
  modelName?: unknown;
  partName?: unknown;
  codeNo?: unknown;
  model_name?: unknown;
  part_name?: unknown;
  code_no?: unknown;
}

function parseJsonText(text: string): AiResponse {
  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '').trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('인식 결과를 읽을 수 없습니다');
  const parsed: unknown = JSON.parse(match[0]);
  if (!parsed || typeof parsed !== 'object') throw new Error('인식 결과 형식이 올바르지 않습니다');
  return parsed as AiResponse;
}

function textValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function normalizeResult(result: AiResponse): NamePlateInfo {
  return {
    modelName: textValue(result.modelName) || textValue(result.model_name),
    partName: textValue(result.partName) || textValue(result.part_name),
    codeNo: textValue(result.codeNo) || textValue(result.code_no),
  };
}

function plateErrorMessage(provider: 'Gemini' | 'OpenAI', status: number): string {
  if (status === 400 || status === 401 || status === 403) {
    return `${provider} 키가 올바르지 않거나 권한이 없습니다 (${status}). 설정에서 키를 확인해 주세요`;
  }
  if (status === 404) return `${provider} 인식 모델을 찾을 수 없습니다 (${status}). 잠시 뒤 다시 시도해 주세요`;
  if (status === 413) return `사진 용량이 너무 큽니다 (${status}). 사진을 다시 찍어 주세요`;
  if (status === 429) return `${provider} 사용량 한도를 넘었습니다 (${status}). 잠시 뒤 다시 시도해 주세요`;
  if (status >= 500) return `${provider} 서버가 응답하지 않습니다 (${status}). 잠시 뒤 다시 시도해 주세요`;
  return `${provider} 인식 요청에 실패했습니다 (${status})`;
}

async function recognizeWithGemini(dataUrl: string, mimeType: string, key: string): Promise<NamePlateInfo> {
  const base64 = dataUrl.split(',')[1] || '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PLATE_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-lite-latest:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            parts: [
              {
                text: '이 이미지는 사출금형 제품의 name plate입니다. 글자를 확대해서 읽고 다음 JSON만 반환하세요. 키는 modelName, partName, codeNo이며, 읽을 수 없는 값은 빈 문자열로 하세요. 설명이나 마크다운은 쓰지 마세요.',
              },
              { inlineData: { mimeType, data: base64 } },
            ],
          }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
        signal: controller.signal,
      }
    );
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('Gemini 응답이 60초를 넘겨 중단했습니다. 사진을 다시 찍거나 잠시 뒤 시도해 주세요');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new Error(plateErrorMessage('Gemini', response.status));
  const data: unknown = await response.json();
  const text = (((data as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> }).candidates?.[0]?.content?.parts) || [])
    .map((part) => part.text || '')
    .join('');
  return normalizeResult(parseJsonText(text));
}

async function recognizeWithOpenAi(dataUrl: string, key: string): Promise<NamePlateInfo> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PLATE_TIMEOUT_MS);
  let response: Response;
  try {
    response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        response_format: { type: 'json_object' },
        messages: [{
          role: 'user',
          content: [
            {
              type: 'text',
              text: '이 이미지는 사출금형 제품의 name plate입니다. 글자를 읽고 modelName, partName, codeNo 세 키를 가진 JSON만 반환하세요. 읽을 수 없는 값은 빈 문자열로 하세요.',
            },
            { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } },
          ],
        }],
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('OpenAI 응답이 60초를 넘겨 중단했습니다. 사진을 다시 찍거나 잠시 뒤 시도해 주세요');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
  if (!response.ok) throw new Error(plateErrorMessage('OpenAI', response.status));
  const data: unknown = await response.json();
  const text = (data as { choices?: Array<{ message?: { content?: string } }> }).choices?.[0]?.message?.content || '';
  return normalizeResult(parseJsonText(text));
}

export function NamePlateScanner({ value, onChange, showToast, captureMode = false, onRecognized }: Props) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const [status, setStatus] = useState('');
  // 인식된 값이 있으면 결과 카드만 보여 주고, 재촬영을 누른 동안만 촬영/업로드 버튼을 다시 연다.
  const [retake, setRetake] = useState(false);
  // 명판 사진이 없을 때만 쓰는 직접 입력칸 — 기본은 접어 두고, 필요한 사람만 펼친다.
  const [manualOpen, setManualOpen] = useState(false);

  const recognized = Boolean(value.modelName || value.partName || value.codeNo);
  const showUploader = !recognized || retake;

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      showToast('이미지 파일을 선택해 주세요');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result);
      setPreview(dataUrl);
      const key = getAiKey();
      if (!key) {
        setStatus('AI 키 설정 필요');
        showToast('우측 상단 설정에서 Vision AI 키를 먼저 저장해 주세요');
        return;
      }
      setBusy(true);
      setStatus('name plate 인식 중...');
      try {
        // 카메라 원본(수 MB)을 그대로 보내면 업로드가 길어져 타임아웃이 난다.
        // 조건표 사진과 같은 기준(최대 1600px, JPEG 0.85)으로 줄여서 보낸다.
        const resized = await resizeDataUrl(dataUrl, MAX_IMAGE_EDGE, 0.85);
        const mimeMatch = resized.match(/^data:([^;]+);base64,/);
        const mimeType = mimeMatch ? mimeMatch[1] : (file.type || 'image/jpeg');
        const result = getAiProvider() === 'openai'
          ? await recognizeWithOpenAi(resized, key)
          : await recognizeWithGemini(resized, mimeType, key);
        const merged: NamePlateInfo = {
          modelName: result.modelName || value.modelName,
          partName: result.partName || value.partName,
          codeNo: result.codeNo || value.codeNo,
        };
        onChange(merged);
        onRecognized?.();
        setStatus('인식 완료');
        setRetake(false);
        showToast('name plate 정보를 자동 입력했습니다');
      } catch (error) {
        console.error(error);
        setStatus('인식 실패');
        const detail = error instanceof Error && error.message
          ? error.message
          : 'name plate를 읽지 못했습니다. 사진을 다시 찍거나 불러와 주세요';
        showToast(detail);
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const plateRows = (
    <div className="divide-y divide-slate-100">
      <PlateRow
        label="모델명"
        value={value.modelName}
        placeholder="모델명"
        onChange={(text) => onChange({ ...value, modelName: text })}
      />
      <PlateRow
        label="품명"
        value={value.partName}
        placeholder="품명"
        onChange={(text) => onChange({ ...value, partName: text })}
      />
      <PlateRow
        label="Code-No."
        value={value.codeNo}
        placeholder="Code-No."
        onChange={(text) => onChange({ ...value, codeNo: text })}
      />
    </div>
  );

  return (
    <div className="cad-card p-3.5">
      {!showUploader && (
        <>
          <div className="mb-1 flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[12px] font-bold text-emerald-700">
              <CheckCircle2 size={14} />
              명판 인식 완료
            </span>
            <button
              type="button"
              onClick={() => {
                setRetake(true);
                setPreview('');
                setStatus('');
              }}
              className="flex items-center gap-1 rounded-md border border-[#CBD5E1] bg-white px-2 py-1 text-[11.5px] font-semibold text-slate-500 transition-colors hover:text-[#1D4ED8] capture-hide"
            >
              <RotateCcw size={12} />
              재촬영
            </button>
          </div>
          {plateRows}
          <p className="mt-2 flex items-center gap-1 text-[11px] text-slate-400 capture-hide">
            <Pencil size={11} className="shrink-0" />
            값이 다르면 탭해서 수정할 수 있습니다
          </p>
        </>
      )}

      {showUploader && (
        <>
          {retake && (
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-medium text-blue-700">명판을 다시 찍어 주세요</span>
              <button
                type="button"
                onClick={() => setRetake(false)}
                className="flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] font-medium text-slate-500 transition-colors hover:bg-white hover:text-slate-700"
              >
                <X size={12} />
                취소
              </button>
            </div>
          )}
          {/* 카메라 촬영: capture="environment"로 후면 카메라를 바로 연다 */}
          <input
            ref={cameraRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) handleFile(file);
              event.target.value = '';
            }}
          />
          {/* 사진 업로드: capture 속성이 없어 갤러리/파일 선택창이 열린다 */}
          <input
            ref={uploadRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) handleFile(file);
              event.target.value = '';
            }}
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => cameraRef.current?.click()}
              disabled={busy}
              className="cad-btn-primary flex items-center justify-center gap-1.5 rounded-lg py-3 text-[13.5px] font-bold transition-transform active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Camera size={17} />}
              {busy ? '인식 중...' : 'name plate 촬영'}
            </button>
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              disabled={busy}
              className="cad-btn-secondary flex items-center justify-center gap-1.5 rounded-lg py-3 text-[13.5px] font-bold transition-transform active:scale-[0.98] disabled:cursor-wait disabled:opacity-60"
            >
              {busy ? <LoaderCircle size={17} className="animate-spin" /> : <Images size={17} />}
              사진 업로드
            </button>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[#1D4ED8]">
            <span className="flex items-center gap-1">
              <ScanLine size={13} className="shrink-0" />
              명판에서 모델명·품명·Code-No. 자동 입력
            </span>
            {status && (
              <span className="flex shrink-0 items-center gap-1 font-semibold">
                {status === '인식 완료' && <CheckCircle2 size={13} />}
                {status}
              </span>
            )}
          </div>
          {preview && (
            <img src={preview} alt="name plate 미리보기" className="cad-field mt-2.5 h-20 w-full rounded-md object-contain" />
          )}
          {/* 명판 사진이 없을 때도 모델명·품명·Code-No.를 직접 넣을 수 있게 — 보고서 탭의 옛 메타 카드를 대신한다. */}
          <button
            type="button"
            aria-expanded={manualOpen}
            onClick={() => setManualOpen((open) => !open)}
            className="mt-2 flex items-center gap-1 text-[11.5px] font-semibold text-slate-500 transition-colors hover:text-[#1D4ED8] capture-hide"
          >
            <Pencil size={11} className="shrink-0" />
            {manualOpen ? '직접 입력 접기' : '명판 없이 직접 입력'}
          </button>
          {manualOpen && <div className="mt-1 capture-hide">{plateRows}</div>}
        </>
      )}
    </div>
  );
}

function PlateRow({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChange: (text: string) => void;
}) {
  return (
    <label className="flex items-center gap-3 py-2">
      <span className="w-[68px] shrink-0 text-[11.5px] font-semibold text-slate-500">{label}</span>
      <input
        type="text"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className="cad-field min-w-0 flex-1 rounded-md px-2.5 py-1.5 text-[15px] font-bold text-[#1E293B] outline-none transition-colors focus:ring-2 focus:ring-[#bfd0ea] placeholder:font-medium placeholder:text-slate-400"
      />
    </label>
  );
}
