import type { InjectionSheet, TrialReport, ReportPhoto } from './types';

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

function defectLabel(p: ReportPhoto): string {
  const list: string[] = [...p.defects];
  if (p.defects.includes('기타') && p.customDefect.trim()) {
    const i = list.indexOf('기타');
    list[i] = `기타(${p.customDefect.trim()})`;
  }
  return list.length ? list.join(', ') : '불량 유형 미선택';
}

export function buildReportText(report: TrialReport, sheet: InjectionSheet): string {
  const L: string[] = [];
  L.push(getReportTitleBase(report));
  L.push(`작성일: ${report.date || '—'}`);
  L.push(`모델명: ${report.modelName || '—'} / 품명: ${report.partName || '—'} / Code-No.: ${report.codeNo || '—'}`);
  // 금형 이름은 Code-No.가 없을 때만 제목에 들어가므로, 있을 때는 본문에 따로 남긴다.
  const mold = titlePart(report.mold);
  if (mold && mold !== titlePart(report.codeNo)) L.push(`금형: ${mold}`);
  L.push(`수지: ${report.resin || '—'}`);
  L.push('');
  L.push('■ 핵심 사출조건');
  buildConditionSummary(sheet).forEach((l) => L.push(`${l.label}: ${l.value}`));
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

export function buildAiPrompt(report: TrialReport): string {
  return [
    '다음은 사출성형 시사출(sample trial)에서 찍은 제품 사진입니다.',
    '사진 속 불량을 분석하여 아래 형식의 JSON으로만 답하세요.',
    '{"defects": ["미성형|웰드라인|싱크마크|플로우마크|변형/휨|버(플래시)|게이트 주변|측벽 긁힘|외관 불량|기타" 중 선택], "severity": "긴급(수정필수)|보통|경미(참고)", "location": "발생 위치 요약", "comment": "한 줄 코멘트", "request": "개선 요청사항"}',
    `금형: ${report.mold || '미지정'} / 수지: ${report.resin || '미지정'} / 트라이: ${report.tryStage}`,
  ].join('\n');
}
