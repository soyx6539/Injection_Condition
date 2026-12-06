import PptxGenJS from 'pptxgenjs';
import type { TrialReport } from './types';
import { SEVERITY_ORDER, getReportFileName, getReportTitleBase } from './reportUtils';
import { saveFileWithPicker, type SaveOutcome } from './exportUtils';

const PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

const FONT = '맑은 고딕';
const NAVY = '1F3864';
const LINE_COLOR = 'D9D9D9';

const COL = {
  no: { w: 0.55 },
  problem: { w: 3.28 },
  photo: { w: 3.37 },
  cause: { w: 5.35 },
};
const TABLE_LEFT = 0.42;
const TABLE_TOP = 0.75;
const TABLE_WIDTH = 12.55;
const HEADER_H = 0.4;
const ROW_H = 1.99;
const MAX_PER_SLIDE = 3;

/** 사진 칸 테두리 안쪽 여백(inch) */
const PHOTO_PAD = 0.08;
/** PPTX에 넣기 전 사진의 긴 변 최대 픽셀 */
const PHOTO_MAX_PX = 1200;
/** JPEG 품질 (용량·화질 균형) */
const PHOTO_JPEG_QUALITY = 0.85;
/** 표 셀 기본 여백(inch) — PptxGenJS 기본값과 동일 */
const CELL_MARGIN_X = 0.1;
const CELL_MARGIN_Y = 0.05;

const round4 = (v: number) => Math.round(v * 10000) / 10000;

function defectLabel(p: TrialReport['photos'][number]): string {
  const list: string[] = [...p.defects];
  if (p.defects.includes('기타') && p.customDefect.trim()) {
    const i = list.indexOf('기타');
    list[i] = `기타(${p.customDefect.trim()})`;
  }
  const parts: string[] = [];
  if (list.length) parts.push(list.join(', '));
  if (p.severity) parts.push(p.severity);
  if (p.location.trim()) parts.push(`위치: ${p.location.trim()}`);
  if (p.comment.trim()) parts.push(p.comment.trim());
  return parts.join('\n');
}

function causeActionText(p: TrialReport['photos'][number]): string {
  const bullet = (text: string) =>
    text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => (l.startsWith('-') ? l : `- ${l}`))
      .join('\n');
  const causeText = p.cause || '';
  const actionText = p.action || '';
  const cause = causeText.trim() ? bullet(causeText) : '-';
  const action = actionText.trim() ? bullet(actionText) : '-';
  return `▶ 원인\n${cause}\n▶ 대책\n${action}`;
}

// ── 사진 준비 ──────────────────────────────────────────────────────────
// 파워포인트 데스크톱·모바일 앱 모두 안정적으로 읽는 JPEG로 바꾸고,
// 비율 계산에 쓸 실제 픽셀 크기를 함께 돌려준다.

interface PreparedPhoto {
  data: string;
  width: number;
  height: number;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('사진을 불러오지 못했습니다'));
    img.src = src;
  });
}

async function prepareReportPhoto(dataUrl: string): Promise<PreparedPhoto | null> {
  if (!dataUrl.startsWith('data:image/')) return null;
  try {
    const img = await loadImageElement(dataUrl);
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return null;

    const scale = Math.min(1, PHOTO_MAX_PX / Math.max(srcW, srcH));
    const width = Math.max(1, Math.round(srcW * scale));
    const height = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    // JPEG는 투명도를 담지 못하므로 투명 PNG가 검게 나오지 않게 흰 바탕을 깐다.
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    return {
      data: canvas.toDataURL('image/jpeg', PHOTO_JPEG_QUALITY),
      width,
      height,
    };
  } catch {
    return null;
  }
}

/** 사진 칸 안에 비율을 유지한 채(contain) 꽉 차게 들어가는 크기와 중앙 정렬 좌표. */
function photoPlacement(rowIdx: number, imgW: number, imgH: number) {
  const boxW = COL.photo.w - PHOTO_PAD * 2;
  const boxH = ROW_H - PHOTO_PAD * 2;
  const scale = Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return {
    x: round4(TABLE_LEFT + COL.no.w + COL.problem.w + (COL.photo.w - w) / 2),
    y: round4(TABLE_TOP + HEADER_H + rowIdx * ROW_H + (ROW_H - h) / 2),
    w: round4(w),
    h: round4(h),
  };
}

// ── 글자 크기 자동 맞춤 ───────────────────────────────────────────────
// 행 높이가 ROW_H로 고정이라 글자가 넘치면 아래 행을 침범한다.
// 글자 폭을 어림해 칸 안에 들어가는 가장 큰 크기를 고른다.

function textUnits(line: string): number {
  let units = 0;
  for (const ch of line) {
    const code = ch.codePointAt(0) ?? 0;
    const wide =
      (code >= 0x1100 && code <= 0x11ff) || // 한글 자모
      (code >= 0x2e80 && code <= 0x9fff) || // CJK
      (code >= 0xac00 && code <= 0xd7a3) || // 한글 음절
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe4f) ||
      (code >= 0xff00 && code <= 0xff60) || // 전각
      (code >= 0x2000 && code <= 0x27bf); // 화살표·기호
    units += wide ? 1 : 0.55;
  }
  return units;
}

function fitFontSize(text: string, colWidth: number, rowHeight: number, start = 10, min = 8.5): number {
  const usableW = (colWidth - CELL_MARGIN_X * 2) * 72;
  const usableH = (rowHeight - CELL_MARGIN_Y * 2) * 72;
  for (let size = start; size >= min - 0.001; size -= 0.5) {
    const perLine = Math.max(1, Math.floor(usableW / size));
    const lineH = size * 1.25;
    let lines = 0;
    for (const para of text.split('\n')) {
      lines += Math.max(1, Math.ceil(textUnits(para) / perLine));
    }
    if (lines * lineH <= usableH) return size;
  }
  return min;
}

export async function createReportPptx(report: TrialReport): Promise<File> {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'WIDE', width: 13.33, height: 7.5 });
  pptx.layout = 'WIDE';
  pptx.title = getReportTitleBase(report);

  const sorted = [...report.photos].sort(
    (a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]
  );
  const totalPages = Math.max(1, Math.ceil(sorted.length / MAX_PER_SLIDE));
  const titleBase = `■ ${report.modelName || '-'}, ${report.partName || '-'}, ${report.codeNo || '-'} 시사출 보고서`;

  for (let page = 0; page < totalPages; page++) {
    const slide = pptx.addSlide();
    const stageSuffix = totalPages > 1 ? ` (${page + 1}/${totalPages})` : '';
    const title = `${titleBase} (${report.tryStage}), (${report.date || '-'})${stageSuffix}`;

    slide.addText(title, {
      x: 0.14,
      y: 0.21,
      w: 13.05,
      h: 0.4,
      fontFace: FONT,
      fontSize: 15,
      bold: true,
      color: '000000',
      align: 'left',
      valign: 'middle',
    });

    slide.addShape(pptx.ShapeType.line, {
      x: 0.14,
      y: 0.64,
      w: 13.05,
      h: 0,
      line: { color: NAVY, width: 1.5 },
    });

    const chunk = sorted.slice(page * MAX_PER_SLIDE, (page + 1) * MAX_PER_SLIDE);
    // 표를 그리기 전에 사진을 JPEG로 준비해 둔다(실패한 사진은 '사진 없음'으로 표시).
    const prepared = await Promise.all(chunk.map((p) => prepareReportPhoto(p.dataUrl)));

    const headerRow = [
      { text: 'No.', options: { colW: [COL.no.w] } },
      { text: '문제점', options: { colW: [COL.problem.w] } },
      { text: '사진', options: { colW: [COL.photo.w] } },
      { text: '원인 및 대책', options: { colW: [COL.cause.w] } },
    ].map((c) => ({
      ...c,
      options: {
        ...c.options,
        fill: { color: NAVY },
        color: 'FFFFFF',
        bold: true,
        fontFace: FONT,
        fontSize: 12,
        align: 'center' as const,
        valign: 'middle' as const,
      },
    }));

    const bodyRows = chunk.map((p, idx) => {
      const globalIdx = page * MAX_PER_SLIDE + idx + 1;
      const problemText = defectLabel(p) || '-';
      const causeText = causeActionText(p);
      return [
        {
          text: String(globalIdx),
          options: { fontFace: FONT, fontSize: 11, align: 'center' as const, valign: 'middle' as const },
        },
        {
          text: problemText,
          options: {
            fontFace: FONT,
            fontSize: fitFontSize(problemText, COL.problem.w, ROW_H),
            align: 'left' as const,
            valign: 'middle' as const,
          },
        },
        prepared[idx]
          ? { text: '', options: {} }
          : {
              text: '사진 없음',
              options: { fontFace: FONT, fontSize: 10, color: '999999', align: 'center' as const, valign: 'middle' as const },
            },
        {
          text: causeText,
          options: {
            fontFace: FONT,
            fontSize: fitFontSize(causeText, COL.cause.w, ROW_H),
            align: 'left' as const,
            valign: 'top' as const,
          },
        },
      ];
    });

    slide.addTable([headerRow, ...bodyRows], {
      x: TABLE_LEFT,
      y: TABLE_TOP,
      w: TABLE_WIDTH,
      colW: [COL.no.w, COL.problem.w, COL.photo.w, COL.cause.w],
      rowH: [HEADER_H, ...chunk.map(() => ROW_H)],
      border: { type: 'solid', color: LINE_COLOR, pt: 0.75 },
      fontFace: FONT,
    });

    // 표 셀에는 이미지를 넣을 수 없으므로(addImage 미지원), 표를 그린 뒤
    // '사진' 칸 좌표 위에 이미지를 직접 배치한다. 표보다 나중에 그려 위로 올라간다.
    chunk.forEach((_, idx) => {
      const photo = prepared[idx];
      if (!photo) return;
      slide.addImage({ data: photo.data, ...photoPlacement(idx, photo.width, photo.height) });
    });
  }

  // 메일 제목과 같은 헬퍼를 써서 첨부 파일명과 제목이 절대 어긋나지 않게 한다.
  const fileName = getReportFileName(report);
  const blob = (await pptx.write({ outputType: 'blob' })) as Blob;
  return new File([blob], fileName, { type: PPTX_MIME });
}

/**
 * 보고서 PPTX를 기기에 저장한다. 저장과 공유가 같은 파일을 쓰도록 파일은 먼저 만들어 두고,
 * 사출조건표의 엑셀 저장과 같이 저장 위치 창(지원하지 않으면 일반 다운로드)을 거친다.
 */
export async function downloadReportPptx(file: File): Promise<SaveOutcome> {
  return saveFileWithPicker(file, 'PowerPoint 프레젠테이션', { [PPTX_MIME]: ['.pptx'] });
}
