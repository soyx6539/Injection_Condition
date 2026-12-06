import { DEFECT_TYPES, SEVERITIES, type DefectType, type ReportPhoto, type Severity } from '../types';
import { MAX_IMAGE_EDGE, resizeDataUrl } from './sheetVision';

/**
 * 시사출 보고서의 불량 사진 한 장을 Vision AI(Gemini / OpenAI)로 분석해
 * '문제점 상세' 칸(불량 유형·심각도·위치·문제점·원인·대책·개선 요청)을
 * 채우기 위한 초안을 만든다.
 *
 * - API 키는 코드에 넣지 않고 설정 화면에서 localStorage에 저장된 키를 넘겨받는다.
 * - 사출기·명판 사진과 같은 모델(gemini-flash-lite-latest)과 같은 리사이징 기준
 *   (최대 1600px JPEG)을 써서 몇 초 안에 응답하도록 맞춘다.
 */

const GEMINI_MODEL = 'gemini-flash-lite-latest';
const OPENAI_MODEL = 'gpt-4o-mini';
// 사진 한 장이라 Flash Lite 기준 2~4초. 60초를 넘기면 업로드·네트워크 문제로 본다.
const REQUEST_TIMEOUT_MS = 60_000;
const GEMINI_MAX_OUTPUT_TOKENS = 2_048;

/** 프롬프트에서 1~2개만 고르도록 제한하는 불량 유형. */
const DRAFT_DEFECT_TYPES: DefectType[] = ['버(플래시)', '게이트 주변', '측벽 긁힘', '외관 불량', '기타'];
const DRAFT_DEFECT_LIST = DRAFT_DEFECT_TYPES.map((type) => `"${type}"`).join(', ');

const PROMPT = `너는 사출금형·사출성형 시사출(양산 전 시험사출) 문제점 보고서를 쓰는 한국어 현장 기술자다.
첨부된 사진은 시사출에서 발견된 불량 부위를 찍은 것이다. 사진에 실제로 보이는 것만 근거로 보고서 초안을 쓴다.

[분류 규칙]
- defects: 다음 중 사진에서 실제로 보이는 항목을 1~2개만 고른다.
  ${DRAFT_DEFECT_LIST}
  · 플래시(버)는 "버(플래시)", 게이트 자국·게이트 주변 변색/번짐은 "게이트 주변",
    형개·취출 때 생긴 벽면 긁힘·스크래치는 "측벽 긁힘", 그 밖에 눈에 보이는 외관 문제는 "외관 불량"이다.
  · 위 네 가지로 분류하기 어려운 구체적 불량(단차, 미성형, 싱크마크, 웰드라인, 변형/휨, 이물, 취출 자국 등)은 "기타"를 고른다.
- customDefect: "기타"를 골랐을 때만 구체적 불량명을 적는다(예: "단차", "미성형", "싱크마크", "웰드라인"). "기타"가 아니면 "".
- severity: "긴급(수정필수)" | "보통" | "경미(참고)" 중 하나.
  · 기능·조립·치수에 영향이 있거나 뚜렷하게 큰 결함이면 "긴급(수정필수)",
  · 눈에 보이지만 치명적이지 않은 일반 불량은 "보통",
  · 아주 작거나 참고만 하면 되는 정도는 "경미(참고)".
- location: 사진에서 보이는 발생 부위를 짧은 한국어로 적는다(예: "내부 측벽", "게이트 반대편 리브 하단", "상단 플랜지 모서리").
- comment: 눈에 보이는 현상을 간결하게 한 줄로 적는다(예: "취출 시 간섭으로 내부 측벽에 선상 긁힘이 발생").
- cause: 추정 원인을 실무 보고서 문체로 1~2줄 적는다. 각 줄은 "- "로 시작하고 줄바꿈(\\n)으로 구분한다.
  사진만으로 단정할 수 없는 부분은 "~로 추정됨"처럼 추정임을 밝힌다.
- action: 개선 대책을 실무 보고서 문체로 1~2줄 적는다. 각 줄은 "- "로 시작하고 줄바꿈(\\n)으로 구분한다.
  (예: "- 해당부 연마 및 이젝터 핀 위치 조정", "- 게이트 냉각 시간 1초 증가 후 재확인")
- request: 금형·성형 담당에게 요청할 개선 요청사항을 한 줄로 적는다(예: "측벽부 연마 및 취출 밸런스 조정 요청").
- 사진에 보이지 않는 사실을 지어내지 않는다. 참고 정보(품명·금형·수지·기존 메모)가 주어지면 원인·대책에 자연스럽게 반영한다.
- 모든 값은 한국어로 적는다.

[출력 형식]
아래 구조의 JSON 객체 하나만 출력한다. 설명, 마크다운, 코드펜스는 쓰지 않는다.
{"defects":["버(플래시)"],"customDefect":"","severity":"보통","location":"","comment":"","cause":"- ","action":"- ","request":""}`;

export interface DefectDraftContext {
  /** 금형 데이터(연동) */
  mold?: string;
  /** 수지 */
  resin?: string;
  modelName?: string;
  partName?: string;
  tryStage?: string;
  /** 사용자가 이미 입력해 둔 위치·문제점 메모(있으면 참고) */
  location?: string;
  comment?: string;
}

export interface DefectDraft {
  defects: DefectType[];
  customDefect: string;
  severity: Severity;
  location: string;
  comment: string;
  cause: string;
  action: string;
  request: string;
}

export interface DefectDraftOptions {
  provider: 'gemini' | 'openai';
  key: string;
  context?: DefectDraftContext;
}

type Raw = Record<string, unknown>;
const isRaw = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** 프롬프트에 붙일 참고 정보 블록. 값이 없으면 빈 문자열. */
export function buildContextText(context?: DefectDraftContext): string {
  if (!context) return '';
  const rows: string[] = [];
  if (context.modelName?.trim()) rows.push(`- 모델명: ${context.modelName.trim()}`);
  if (context.partName?.trim()) rows.push(`- 품명: ${context.partName.trim()}`);
  if (context.mold?.trim()) rows.push(`- 금형 데이터: ${context.mold.trim()}`);
  if (context.resin?.trim()) rows.push(`- 수지: ${context.resin.trim()}`);
  if (context.tryStage?.trim()) rows.push(`- 트라이 차수: ${context.tryStage.trim()}`);
  if (context.location?.trim()) rows.push(`- 사용자가 적어 둔 발생 위치: ${context.location.trim()}`);
  if (context.comment?.trim()) rows.push(`- 사용자가 적어 둔 문제점 메모: ${context.comment.trim()}`);
  if (!rows.length) return '';
  return `\n[참고 정보]\n${rows.join('\n')}`;
}

function textValue(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return '';
}

const norm = (value: string) => value.replace(/\s+/g, '').toLowerCase();

/** 모델이 준 불량 유형 표기를 앱의 불량 유형으로 맞춘다. */
function normalizeDefectName(value: string): DefectType | null {
  const key = norm(value);
  if (!key) return null;
  const exact = DEFECT_TYPES.find((type) => norm(type) === key);
  if (exact) return exact;
  if (/플래시|버\(|flash|burr/.test(key)) return '버(플래시)';
  if (/게이트/.test(key)) return '게이트 주변';
  if (/긁힘|스크래치|scratch|흠집|미세긁힘/.test(key)) return '측벽 긁힘';
  if (/외관/.test(key)) return '외관 불량';
  if (/기타|etc|other/.test(key)) return '기타';
  // 구체적 불량명(단차·미성형·싱크마크 등)은 '기타'로 받고 customDefect에 살린다.
  return null;
}

function normalizeDefects(value: unknown): DefectType[] {
  const raw = Array.isArray(value) ? value : typeof value === 'string' ? value.split(/[,/|]/) : [];
  const out: DefectType[] = [];
  for (const item of raw) {
    const text = textValue(item);
    if (!text) continue;
    const name = normalizeDefectName(text);
    if (name && !out.includes(name)) out.push(name);
    if (out.length >= 2) break;
  }
  return out;
}

function normalizeSeverity(value: unknown): Severity {
  const key = norm(textValue(value));
  if (!key) return '보통';
  const exact = SEVERITIES.find((severity) => norm(severity) === key);
  if (exact) return exact;
  if (/긴급|수정필수|critical|high/.test(key)) return '긴급(수정필수)';
  if (/경미|참고|low|minor/.test(key)) return '경미(참고)';
  return '보통';
}

/** 원인·대책의 여러 줄을 "- " 글머리 기호 형태로 정리한다(최대 3줄). */
export function normalizeBullets(value: unknown): string {
  const text = textValue(value).replace(/\r\n?/g, '\n');
  if (!text) return '';
  return text
    .split('\n')
    .map((line) => line.trim().replace(/^(?:[-•·*–]\s*|\d+[.)]\s*)/, '').trim())
    .filter(Boolean)
    .slice(0, 3)
    .map((line) => `- ${line}`)
    .join('\n');
}

function singleLine(value: unknown): string {
  return textValue(value).replace(/\s*\n+\s*/g, ' ').trim();
}

/** AI 원본 응답을 보고서 칸에 넣을 초안으로 정규화한다. */
export function normalizeDefectDraft(raw: unknown): DefectDraft {
  const source: Raw = isRaw(raw)
    ? isRaw(raw.draft)
      ? raw.draft
      : isRaw(raw.result)
        ? raw.result
        : raw
    : {};
  const pick = (...keys: string[]): unknown => {
    for (const key of keys) {
      if (key in source) return source[key];
    }
    return undefined;
  };

  const defects = normalizeDefects(pick('defects', 'defect', '불량유형', '불량'));
  let customDefect = singleLine(pick('customDefect', 'custom_defect', 'custom', '기타불량', '불량명'));
  // 구체적 불량명이 이미 불량 유형으로 잡혔으면 기타 입력칸에 중복으로 넣지 않는다.
  if (customDefect && defects.some((type) => norm(type) === norm(customDefect))) customDefect = '';
  // 구체적 불량명만 왔으면 '기타'를 붙여 UI의 기타 입력칸에 보이게 한다.
  if (customDefect && !defects.includes('기타') && defects.length < 2) defects.push('기타');
  if (!defects.includes('기타')) customDefect = '';

  const draft: DefectDraft = {
    defects,
    customDefect,
    severity: normalizeSeverity(pick('severity', '심각도', '중요도')),
    location: singleLine(pick('location', '위치', '발생위치')),
    comment: singleLine(pick('comment', '문제점', '현상', '설명')),
    cause: normalizeBullets(pick('cause', '원인', '추정원인')),
    action: normalizeBullets(pick('action', '대책', '개선대책')),
    request: singleLine(pick('request', '개선요청', '개선요청사항', '요청사항')),
  };
  const hasAny = draft.defects.length > 0
    || draft.location || draft.comment || draft.cause || draft.action || draft.request;
  if (!hasAny) throw new Error('AI가 사진에서 불량 내용을 찾지 못했습니다. 사진이 선명한지 확인하고 직접 입력해 주세요');
  return draft;
}

/** 응답 문자열에서 JSON 본문만 꺼내 초안으로 만든다(코드펜스·군더더기·마지막 콤마 허용). */
export function parseDefectDraft(text: string): DefectDraft {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) {
    throw new Error('AI 응답에서 초안 데이터를 찾지 못했습니다. 다시 시도해 주세요');
  }
  const body = cleaned.slice(start, end + 1);
  for (const candidate of [body, body.replace(/,\s*([}\]])/g, '$1')]) {
    try {
      return normalizeDefectDraft(JSON.parse(candidate) as unknown);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith('AI가 사진에서')) throw error;
    }
  }
  throw new Error('AI 응답 형식이 올바르지 않습니다. 다시 시도해 주세요');
}

function friendlyHttpError(status: number): string {
  if (status === 400 || status === 401 || status === 403) {
    return `AI 키가 올바르지 않거나 권한이 없습니다 (${status}). 설정에서 키를 확인해 주세요`;
  }
  if (status === 404) return `AI 모델을 찾을 수 없습니다 (${status}). 잠시 뒤 다시 시도해 주세요`;
  if (status === 413) return '사진 용량이 너무 큽니다. 사진을 다시 찍어 주세요';
  if (status === 429) return 'AI 사용량 한도를 넘었습니다. 잠시 뒤 다시 시도해 주세요';
  if (status >= 500) return 'AI 서버가 응답하지 않습니다. 잠시 뒤 다시 시도해 주세요';
  return `AI 초안 요청에 실패했습니다 (${status})`;
}

async function callGemini(
  dataUrl: string,
  mimeType: string,
  key: string,
  prompt: string,
  timeout = REQUEST_TIMEOUT_MS
): Promise<string> {
  const base64 = dataUrl.split(',')[1] || '';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{
            role: 'user',
            parts: [
              { text: prompt },
              { inlineData: { mimeType, data: base64 } },
            ],
          }],
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
            temperature: 0.2,
          },
        }),
        signal: controller.signal,
      }
    );
    if (!response.ok) throw new Error(friendlyHttpError(response.status));
    const data: unknown = await response.json();
    const payload = data as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
      promptFeedback?: { blockReason?: string };
    };
    if (payload.promptFeedback?.blockReason) {
      throw new Error('사진이 AI 안전 정책에 걸려 분석하지 못했습니다. 다른 사진으로 시도해 주세요');
    }
    const candidate = payload.candidates?.[0];
    const text = (candidate?.content?.parts || []).map((part) => part.text || '').join('');
    if (!text.trim()) {
      if (candidate?.finishReason === 'MAX_TOKENS') {
        throw new Error('AI 응답이 길이 제한에 걸렸습니다. 다시 시도해 주세요');
      }
      throw new Error('AI가 사진에서 불량 내용을 찾지 못했습니다. 사진이 선명한지 확인해 주세요');
    }
    return text;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('AI 분석이 시간을 넘겼습니다. 사진을 다시 찍거나 잠시 뒤 시도해 주세요');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAi(
  dataUrl: string,
  key: string,
  prompt: string,
  timeout = REQUEST_TIMEOUT_MS
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        temperature: 0.2,
        response_format: { type: 'json_object' },
        messages: [{
          role: 'user',
          content: [
            { type: 'text', text: prompt },
            { type: 'image_url', image_url: { url: dataUrl, detail: 'high' } },
          ],
        }],
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(friendlyHttpError(response.status));
    const data: unknown = await response.json();
    const text = (data as { choices?: Array<{ message?: { content?: string } }> })
      .choices?.[0]?.message?.content || '';
    if (!text.trim()) {
      throw new Error('AI가 사진에서 불량 내용을 찾지 못했습니다. 사진이 선명한지 확인해 주세요');
    }
    return text;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('AI 분석이 시간을 넘겼습니다. 사진을 다시 찍거나 잠시 뒤 시도해 주세요');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/** 불량 사진 한 장을 분석해 보고서 초안을 만든다. */
export async function analyzeDefectPhoto(
  photo: Pick<ReportPhoto, 'dataUrl' | 'fileName'>,
  options: DefectDraftOptions
): Promise<DefectDraft> {
  if (!options.key.trim()) {
    throw new Error('Vision AI 키를 먼저 연결해 주세요');
  }
  if (!photo.dataUrl.startsWith('data:image/')) {
    throw new Error('분석할 사진이 없습니다. 사진을 다시 찍거나 불러와 주세요');
  }
  // 카메라 원본(수 MB)을 그대로 보내면 업로드가 길어져 타임아웃이 난다.
  // 조건표·명판 사진과 같은 기준(최대 1600px, JPEG 0.82)으로 줄여 보낸다.
  const resized = await resizeDataUrl(photo.dataUrl, MAX_IMAGE_EDGE, 0.82);
  const mimeMatch = resized.match(/^data:([^;]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const prompt = `${PROMPT}${buildContextText(options.context)}`;
  const text = options.provider === 'openai'
    ? await callOpenAi(resized, options.key, prompt)
    : await callGemini(resized, mimeType, options.key, prompt);
  return parseDefectDraft(text);
}
