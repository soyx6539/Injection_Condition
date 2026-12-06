import type { InjectionSheet, TrialReport, ReportPhoto } from './types';
import { canShareFile, isAbortError, shareWithFiles } from './exportUtils';

export const SEVERITY_ORDER = { '긴급(수정필수)': 0, '보통': 1, '경미(참고)': 2 } as const;

export interface ReportSummaryLine {
  label: string;
  value: string;
}

export function buildConditionSummary(sheet: InjectionSheet): ReportSummaryLine[] {
  const heaters = sheet.heaters.filter((h) => h.used.v === '사용' && h.setTemp.v && h.setTemp.v !== '—');
  const cylinderTemps = heaters
    .filter((h) => h.name.startsWith('히터'))
    .map((h) => h.setTemp.v.replace(/[^\d.]/g, ''))
    .filter(Boolean);
  const nozzle = sheet.heaters.find((h) => h.name === '노즐');
  const usedZones = sheet.hotRunner.filter((z) => z.used.v === '사용' && z.setTemp.v && z.setTemp.v !== '—');
  const hotTemps = usedZones.map((z) => z.setTemp.v.replace(/[^\d.]/g, '')).filter(Boolean);

  const lines: ReportSummaryLine[] = [
    { label: '수지', value: sheet.basic.resin.v || '—' },
    { label: '사출시간', value: `${sheet.basic.injectTime.v || '—'} sec` },
    { label: '보압전환', value: `${sheet.basic.holdSwitch.v || '—'} / ${sheet.basic.holdSwitchPressure.v || '—'} bar` },
    { label: '냉각시간', value: `${sheet.basic.coolingTime.v || '—'} sec` },
    { label: '쿠션 기준 위치', value: `${sheet.basic.cushion.v || '—'} mm` },
    {
      label: '실린더 온도',
      value: cylinderTemps.length ? `${cylinderTemps.join(' / ')} ℃` : '—',
    },
    { label: '노즐 온도', value: nozzle && nozzle.setTemp.v ? `${nozzle.setTemp.v} ℃` : '—' },
    {
      label: '핫러너 온도',
      value: hotTemps.length ? `${hotTemps.join(' / ')} ℃ (${usedZones.length}존)` : '—',
    },
  ];
  return lines;
}

/**
 * 파일명·메일 제목에 함께 쓰는 값. 화면 표시용 대체문구('금형 미지정' 등)와
 * 파일명에 쓸 수 없는 문자를 걸러 낸다.
 */
function titlePart(value: string | undefined): string {
  const text = (value ?? '').trim();
  const squashed = text.replace(/\s+/g, '');
  if (!text || text === '-' || text === '—') return '';
  if (squashed === '금형미지정' || squashed === '모델미지정' || squashed === '파트미지정') return '';
  return text.replace(/[\p{Cc}<>:"/\\|?*]/gu, '-').replace(/[. ]+$/, '');
}

/**
 * PPTX 첨부 파일명과 메일 제목이 언제나 같도록 한 곳에서 만드는 제목 뼈대.
 * 예: DV8700TK_DC64-03913A002_T1_시사출보고서 (확장자 제외)
 */
export function getReportTitleBase(report: TrialReport): string {
  const model = titlePart(report.modelName) || '모델미지정';
  const code = titlePart(report.codeNo) || titlePart(report.mold) || 'Code없음';
  const stage = titlePart(report.tryStage) || 'T1';
  return `${model}_${code}_${stage}_시사출보고서`;
}

/** PPTX 첨부 파일명 = 메일 제목 + '.pptx' */
export function getReportFileName(report: TrialReport): string {
  return `${getReportTitleBase(report)}.pptx`;
}

/**
 * 보고서 내용이 바뀌었는지 판단하는 키. 사출조건표 탭의 `savedExcelKey`와 같은 방식으로,
 * PPTX를 저장한 시점의 내용과 지금 내용이 같은 때만 메일·공유 버튼을 연다.
 * 사진 원본(dataUrl)은 사진 하나(id)에 고정이라 키에 넣지 않는다(용량 큰 문자열 반복 방지).
 */
export function buildReportKey(report: TrialReport): string {
  return JSON.stringify([
    report.mold,
    report.resin,
    report.modelName,
    report.partName,
    report.codeNo,
    report.tryStage,
    report.date,
    report.photos.map((p) => [
      p.id, p.severity, p.defects, p.customDefect,
      p.location, p.comment, p.request, p.cause, p.action,
    ]),
  ]);
}

function defectLabel(p: ReportPhoto): string {
  const list: string[] = [...p.defects];
  if (p.defects.includes('기타') && p.customDefect.trim()) {
    const i = list.indexOf('기타');
    list[i] = `기타(${p.customDefect.trim()})`;
  }
  return list.length ? list.join(', ') : '불량 유형 미선택';
}

export function buildReportText(report: TrialReport, _sheet?: InjectionSheet): string {
  const L: string[] = [];
  L.push(getReportTitleBase(report));
  L.push(`작성일: ${report.date || '—'}`);
  L.push(`모델명: ${report.modelName || '—'} / 품명: ${report.partName || '—'} / Code-No.: ${report.codeNo || '—'}`);
  // 금형 이름은 Code-No.가 없을 때만 제목에 들어가므로, 있을 때는 본문에 따로 남긴다.
  const mold = titlePart(report.mold);
  if (mold && mold !== titlePart(report.codeNo)) L.push(`금형: ${mold}`);
  // 메일 본문에는 사출조건 요약(수지·핵심 사출조건)을 넣지 않는다.
  // 현장에서는 사출조건표 메일(exportUtils)처럼 조건 없이 보고서 본문만 보낸다.
  L.push('');
  L.push(`■ 문제점 (${report.photos.length}건)`);
  if (report.photos.length === 0) L.push('등록된 문제점이 없습니다.');
  [...report.photos]
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity])
    .forEach((p, i) => {
      L.push('');
      L.push(`${i + 1}. [${p.severity}] ${defectLabel(p)}`);
      if (p.location.trim()) L.push(`   발생 위치: ${p.location}`);
      if (p.comment.trim()) L.push(`   코멘트: ${p.comment}`);
      if ((p.cause || '').trim()) L.push(`   원인:\n${p.cause}`);
      if ((p.action || '').trim()) L.push(`   대책:\n${p.action}`);
      if (p.request.trim()) L.push(`   개선 요청: ${p.request}`);
    });
  return L.join('\n');
}

export function openReportMail(report: TrialReport, sheet: InjectionSheet) {
  // 제목은 PPTX 첨부 파일명(확장자 제외)과 글자 하나까지 같게 맞춘다.
  const subject = encodeURIComponent(getReportTitleBase(report));
  const body = encodeURIComponent(buildReportText(report, sheet));
  window.location.href = `mailto:?subject=${subject}&body=${body}`;
}

/**
 * Gmail 작성 화면 주소. 사출조건표 탭과 같은 형태에, 보고서는 본문까지 미리 채운다.
 * (제목은 PPTX 첨부 파일명과 같고, 본문은 buildReportText 하나만 쓴다 — 사출조건 요약 없음)
 */
export function buildReportGmailUrl(report: TrialReport): string {
  const subject = encodeURIComponent(getReportTitleBase(report));
  const body = encodeURIComponent(buildReportText(report));
  return `https://mail.google.com/mail/?view=cm&fs=1&su=${subject}&body=${body}`;
}

/** Gmail 작성 화면을 새 탭으로 연다. 웹은 주소로 파일을 넘길 수 없어 PPTX는 직접 첨부한다. */
export function openReportGmail(report: TrialReport): void {
  window.open(buildReportGmailUrl(report), '_blank', 'noopener,noreferrer');
}

/**
 * 폰 공유하기. 지금 보고서로 만든 PPTX 파일을 첨부해 공유 창을 열고,
 * 파일 공유를 못 하는 환경에서는 텍스트 공유 → 클립보드 복사 순서로 내려간다(사출조건표 탭과 같은 방식).
 */
export async function shareReportFile(
  report: TrialReport,
  file: File,
): Promise<'shared' | 'text' | 'copied' | 'cancelled'> {
  const title = getReportTitleBase(report);
  const text = buildReportText(report);

  if (canShareFile(file)) {
    try {
      if (await shareWithFiles(file, title, text)) return 'shared';
    } catch (error) {
      if (isAbortError(error)) return 'cancelled';
    }
  }

  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return 'text';
    } catch (error) {
      if (isAbortError(error)) return 'cancelled';
    }
  }

  try {
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    window.location.href = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`;
    return 'text';
  }
}

export async function shareReport(report: TrialReport, sheet: InjectionSheet): Promise<'shared' | 'copied'> {
  const text = buildReportText(report, sheet);
  const title = getReportTitleBase(report);
  if (navigator.share) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch {
      // 사용자 취소 시 아래 복사로 진행하지 않고 종료
      return 'shared';
    }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}

export async function copyReportText(report: TrialReport, sheet: InjectionSheet) {
  await navigator.clipboard.writeText(buildReportText(report, sheet));
}

export function printReport() {
  window.print();
}

/**
 * PPTX 자동 첨부가 안 되는 환경(mailto·Gmail 웹)에서
 * 어떤 파일을 직접 첨부해야 하는지 화면에 띄우는 안내 — 사출조건표의 엑셀 안내와 같은 자리·같은 문구 틀.
 */
export const REPORT_MAIL_ATTACH_NOTICE_TITLE = '📎 PPTX 파일은 자동 첨부되지 않습니다';
export const REPORT_MAIL_ATTACH_TOAST = '메일로 넘겼습니다. 다운로드 폴더의 PPTX 파일을 직접 첨부해 주세요';
export const REPORT_FILE_SHARE_FALLBACK_NOTICE =
  "브라우저가 파일 직접 첨부를 지원하지 않아 텍스트로만 공유했습니다. 'PPTX 보고서 다운로드'로 받은 파일을 직접 첨부해 주세요.";

export function buildAiPrompt(report: TrialReport): string {
  return [
    '다음은 사출성형 시사출(sample trial)에서 찍은 제품 사진입니다.',
    '사진 속 불량을 분석하여 아래 형식의 JSON으로만 답하세요.',
    '{"defects": ["미성형|웰드라인|싱크마크|플로우마크|변형/휨|버(플래시)|게이트 주변|측벽 긁힘|외관 불량|기타" 중 선택], "severity": "긴급(수정필수)|보통|경미(참고)", "location": "발생 위치 요약", "comment": "한 줄 코멘트", "request": "개선 요청사항"}',
    `금형: ${report.mold || '미지정'} / 수지: ${report.resin || '미지정'} / 트라이: ${report.tryStage}`,
  ].join('\n');
}
