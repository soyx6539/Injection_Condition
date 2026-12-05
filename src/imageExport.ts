import { toPng } from 'html-to-image';
import { saveFileWithPicker, type SaveOutcome } from './exportUtils';

export interface CaptureOptions {
  /** 캡처할 때 쓸 고정 폭(px). 모바일 화면보다 조금 넓게 잡아 표가 잘리지 않게 한다. */
  width?: number;
  backgroundColor?: string;
}

/** 캔버스 한 변 한도(안드로이드 크롬 약 16,384px) 안쪽으로 배율을 맞춘다. */
const MAX_CANVAS_EDGE = 14000;

function nextPaint() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

function waitForImages(node: HTMLElement) {
  const images = Array.from(node.querySelectorAll('img'));
  return Promise.all(
    images.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise<void>((resolve) => {
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      });
    }),
  );
}

/**
 * 조건표 화면을 그대로 PNG로 찍는다.
 * - 캡처하는 동안만 폭을 고정하고(가로 스크롤로 잘리지 않게) `.capture-mode`를 붙인다.
 * - 이미지·레이아웃이 다 그려진 뒤 찍고, 실패하면 폰트 인라인을 건너뛰고 한 번 더 시도한다.
 */
export async function captureSheetPng(node: HTMLElement, options: CaptureOptions = {}): Promise<Blob> {
  const width = options.width ?? 460;
  const backgroundColor = options.backgroundColor ?? '#FFFFFF';
  const previousWidth = node.style.width;
  const previousMaxWidth = node.style.maxWidth;

  node.classList.add('capture-mode');
  node.style.width = `${width}px`;
  node.style.maxWidth = 'none';

  try {
    await nextPaint();
    await waitForImages(node);
    // 확장된 섹션·고정 폭이 반영된 높이를 기준으로 배율을 정한다.
    const height = Math.max(node.scrollHeight, 1);
    const pixelRatio = Math.max(1, Math.min(2, MAX_CANVAS_EDGE / height));

    let dataUrl: string;
    try {
      dataUrl = await toPng(node, { pixelRatio, backgroundColor, cacheBust: false });
    } catch (error) {
      console.warn('이미지 캡처 재시도(폰트 포함 생략)', error);
      dataUrl = await toPng(node, { pixelRatio: 1, backgroundColor, cacheBust: false, skipFonts: true });
    }

    const response = await fetch(dataUrl);
    return await response.blob();
  } finally {
    node.style.width = previousWidth;
    node.style.maxWidth = previousMaxWidth;
    node.classList.remove('capture-mode');
  }
}

/** 캡처한 PNG를 기기에 저장한다(저장 창 지원 시 사용, 아니면 다운로드). */
export async function saveSheetImage(node: HTMLElement, fileName: string): Promise<SaveOutcome> {
  const blob = await captureSheetPng(node);
  const file = new File([blob], fileName, { type: 'image/png' });
  return saveFileWithPicker(file, 'PNG 이미지', { 'image/png': ['.png'] });
}
