import PptxGenJS from 'pptxgenjs';
import type { TrialReport } from './types';
import { SEVERITY_ORDER } from './reportUtils';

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
const ROW_H = 1.99;
const MAX_PER_SLIDE = 3;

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

export async function downloadReportPptx(report: TrialReport) {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'WIDE', width: 13.33, height: 7.5 });
  pptx.layout = 'WIDE';
  pptx.title = `${report.modelName || report.mold}_${report.tryStage}_시사출보고서`;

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

    const bodyRows = await Promise.all(
      chunk.map(async (p, idx) => {
        const globalIdx = page * MAX_PER_SLIDE + idx + 1;
        let imgData: string | null = null;
        if (p.dataUrl.startsWith('data:image/')) imgData = p.dataUrl;
        return [
          {
            text: String(globalIdx),
            options: { fontFace: FONT, fontSize: 11, align: 'center' as const, valign: 'middle' as const },
          },
          {
            text: defectLabel(p) || '-',
            options: { fontFace: FONT, fontSize: 10, align: 'left' as const, valign: 'middle' as const },
          },
          imgData
            ? {
                text: '',
                options: {
                  valign: 'middle' as const,
                  addImage: { data: imgData, sizing: { type: 'contain' as const, w: COL.photo.w - 0.1, h: ROW_H - 0.1 } },
                },
              }
            : {
                text: '사진 없음',
                options: { fontFace: FONT, fontSize: 10, color: '999999', align: 'center' as const, valign: 'middle' as const },
              },
          {
            text: causeActionText(p),
            options: { fontFace: FONT, fontSize: 10, align: 'left' as const, valign: 'top' as const },
          },
        ];
      })
    );

    slide.addTable([headerRow, ...bodyRows], {
      x: TABLE_LEFT,
      y: TABLE_TOP,
      w: TABLE_WIDTH,
      colW: [COL.no.w, COL.problem.w, COL.photo.w, COL.cause.w],
      rowH: [0.4, ...chunk.map(() => ROW_H)],
      border: { type: 'solid', color: LINE_COLOR, pt: 0.75 },
      fontFace: FONT,
    });
  }

  const fileName = `${report.modelName || '모델미지정'}_${report.codeNo || report.mold || 'Code없음'}_${report.tryStage}_시사출보고서.pptx`;
  await pptx.writeFile({ fileName });
}
