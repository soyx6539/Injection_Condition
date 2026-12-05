import html2canvas from 'html2canvas';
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

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('이미지를 만들지 못했습니다'));
    }, 'image/png');
  });
}

/**
 * 조건표 화면을 그대로 PNG로 찍는다.
 * - 캡처하는 동안만 폭을 고정하고(가로 스크롤로 잘리지 않게) `.capture-mode`를 붙였다가 되돌린다.
 * - 화면에 그려진 글꼴·줄바꿈 그대로 캔버스에 다시 그리므로(html2canvas) 글자가 다시 흐르지 않는다.
 * - 기기 성능·캔버스 한도를 넘지 않도록 배율을 2x에서 자동으로 낮춘다.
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
    const height = Math.max(node.scrollHeight, 1);
    const scale = Math.max(1, Math.min(2, MAX_CANVAS_EDGE / height));

    const canvas = await html2canvas(node, {
      backgroundColor,
      scale,
      useCORS: true,
      logging: false,
      width: node.offsetWidth,
      height,
      windowWidth: node.offsetWidth,
      scrollX: 0,
      scrollY: -window.scrollY,
    });

    return await canvasToBlob(canvas);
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
