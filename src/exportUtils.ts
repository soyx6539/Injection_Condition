import type { InjectionSheet, NamePlateInfo } from './types';
import { excelMeasurement, mobileLayoutSheet } from './sheetWorkbookLayout';
import { createSheetWorkbook, XLSX_MIME } from './xlsx';

function csvEscape(v: string): string {
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

function sheetRows(sheet: InjectionSheet, measurement: (value: string) => string | number = (value) => value) {
  const rows: (string | number)[][] = [];
  const push = (...cells: (string | number)[]) => rows.push(cells);

  push('사출조건표');
  push('기본정보');
  push('금형데이터', sheet.basic.mold.v);
  push('Total C/T(sec)', measurement((sheet.basic.totalCT ?? { v: '' }).v));
  push('수지', sheet.basic.resin.v);
  push('Color', (sheet.basic.color ?? { v: '' }).v);
  push('Grade', (sheet.basic.grade ?? { v: '' }).v);
  push('사출시간(sec)', measurement(sheet.basic.injectTime.v));
  push('보압전환', sheet.basic.holdSwitch.v);
  push('보압절환압력(bar)', measurement(sheet.basic.holdSwitchPressure.v));
  push('냉각시간(sec)', measurement(sheet.basic.coolingTime.v));
  push('쿠션 기준 위치(mm)', measurement(sheet.basic.cushion.v));

  push('');
  push('사출');
  push('차수', '속도(%)', '압력(bar)', '거리(mm)', '체적', '중량', '수지압력(bar)');
  sheet.inject.forEach((r) => push(r.stage, ...[r.speed, r.pressure, r.distance, r.volume, r.weight, r.resinPressure].map((cell) => measurement(cell.v))));

  push('');
  push('보압');
  push('차수', '속도(%)', '압력(bar)', '시간(sec)', '수지압력(bar)');
  sheet.hold.forEach((r) => push(r.stage, ...[r.speed, r.pressure, r.time, r.resinPressure].map((cell) => measurement(cell.v))));

  push('');
  push('계량 & 강제후퇴');
  push('강제후퇴1', measurement(sheet.metering.forceRetract1.v));
  push('강제후퇴2', measurement(sheet.metering.forceRetract2.v));
  push('차수', '속도(%)', '거리(mm)', '배압(bar)', '체적', '중량');
  sheet.metering.rows.forEach((r) => push(r.stage, ...[r.speed, r.distance, r.backPressure, r.volume, r.weight].map((cell) => measurement(cell.v))));
  push('스크류 회전수', measurement(sheet.metering.screwRpm.v));
  push('매개변수1', sheet.metering.param1.v);
  push('매개변수2', sheet.metering.param2.v);
  push('매개변수3', sheet.metering.param3.v);

  push('');
  push('히터 온도');
  push('구분', '사용여부', '현재온도(℃)', '설정온도(℃)', '오차(℃)');
  sheet.heaters.forEach((h) => push(h.name, h.used.v, ...[h.currentTemp, h.setTemp, h.deviation].map((cell) => measurement(cell.v))));

  push('');
  push('사출게이트');
  push('번호', '사용선택', '지연시간(sec)', '동작시간(sec)');
  sheet.gates.forEach((g) => push(g.no, g.select.v, measurement(g.delayTime.v), measurement(g.actionTime.v)));

  push('');
  push(`핫러너(${sheet.hotRunner.length}존)`);
  push('존', '사용여부', '설정온도(℃)', '현재온도(℃)', '출력(%)', '전류(A)');
  sheet.hotRunner.forEach((z) => push(z.no, z.used.v, ...[z.setTemp, z.currentTemp, z.output, z.current].map((cell) => measurement(cell.v))));

  return rows;
}

export function sheetToCsv(sheet: InjectionSheet): string {
  return sheetRows(sheet).map((row) => row.map((cell) => csvEscape(String(cell))).join(',')).join('\r\n');
}

function fileNamePart(value: string): string {
  return value.trim().replace(/[\p{Cc}<>:"/\\|?*]/gu, '-').replace(/[. ]+$/, '');
}

function fileDateStamp(date: Date) {
  const dateParts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const { year, month, day } = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]));
  return `${year}${month}${day}`;
}

/** 파일명 공통 뼈대: (날짜)_모델명_품명_Code-No._T{차수} */
function fileNameBase(sheet: InjectionSheet, namePlate: NamePlateInfo, tryStage: string, date: Date) {
  const model = fileNamePart(namePlate.modelName) || '모델미지정';
  const part = fileNamePart(namePlate.partName) || '파트미지정';
  const code = fileNamePart(namePlate.codeNo) || fileNamePart(sheet.basic.mold.v) || '코드미지정';
  const stage = fileNamePart(tryStage) || 'T1';
  return `(${fileDateStamp(date)})_${model}_${part}_${code}_${stage}`;
}

export function getExcelFileName(
  sheet: InjectionSheet,
  namePlate: NamePlateInfo,
  tryStage = 'T1',
  date = new Date(),
) {
  return `${fileNameBase(sheet, namePlate, tryStage, date)}.xlsx`;
}

/** 화면을 그대로 찍은 PNG 파일명. 엑셀과 같은 규칙에 확장자만 .png */
export function getImageFileName(
  sheet: InjectionSheet,
  namePlate: NamePlateInfo,
  tryStage = 'T1',
  date = new Date(),
) {
  return `${fileNameBase(sheet, namePlate, tryStage, date)}.png`;
}

/** 화면의 조건표·명판 정보로 실제 .xlsx 파일(File)을 만든다. 저장/공유가 같은 파일을 쓰도록 한 곳에서 만든다. */
export type ExcelFile = {
  file: File;
  fileName: string;
  blob: Blob;
};

export async function createExcelFile(
  sheet: InjectionSheet,
  namePlate: NamePlateInfo,
  tryStage = 'T1',
  date = new Date(),
): Promise<ExcelFile> {
  const fileName = getExcelFileName(sheet, namePlate, tryStage, date);
<<<<<<< HEAD
  const detailRows = sheetRows(sheet, excelMeasurement);
  const columnCount = Math.max(...detailRows.map((row) => row.length), 1);
  const blob = await createSheetWorkbook([
    mobileLayoutSheet(sheet, namePlate, tryStage),
    {
      name: '상세 데이터',
      rows: detailRows.map((row) => ({ cells: row.map((value) => ({ value })) })),
      columnWidths: Array.from({ length: columnCount }, (_, index) => index === 0 ? 26 : 17),
    },
  ]);
=======
  const blob = await createSheetWorkbook(sheet, namePlate, tryStage, date);
>>>>>>> d791911325aee079e4e4fdc10a5204de420032fb
  const file = new File([blob], fileName, { type: XLSX_MIME });
  return { file, fileName, blob };
}

/** DOMException이 아닌 곳(웹뷰·프로미스 래퍼 등)에서 던져도 취소인지 이름으로 판별한다. */
export function isAbortError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { name?: unknown }).name === 'AbortError';
}

type SavePickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle>;
};

function triggerDownload(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/**
 * 엑셀 파일을 기기에 저장한다.
 * - 사용자가 저장 창을 취소한 경우에만 'cancelled'.
 * - 안드로이드·인앱 웹뷰처럼 showSaveFilePicker가 있으나 실패하는 환경(TypeError·NotAllowedError·SecurityError 등)은
 *   예외로 중단하지 않고 일반 <a download> 다운로드로 내려간다(저장 후 공유 버튼이 잠기지 않도록).
 */
export type SaveOutcome = 'saved' | 'downloaded' | 'cancelled';

/**
 * 파일을 기기에 저장한다. 지원하는 브라우저는 저장 위치를 고르는 창을 띄우고,
 * 미지원·차단 환경(안드로이드 크롬·인앱 웹뷰 등)은 일반 다운로드로 내려간다.
 */
export async function saveFileWithPicker(
  file: File,
  description: string,
  accept: Record<string, string[]>,
): Promise<SaveOutcome> {
  const browser = window as SavePickerWindow;
  let handle: FileSystemFileHandle | undefined;
  if (typeof browser.showSaveFilePicker === 'function') {
    try {
      handle = await browser.showSaveFilePicker({
        suggestedName: file.name,
        types: [{ description, accept }],
      });
    } catch (error) {
      if (isAbortError(error)) return 'cancelled';
      handle = undefined;
    }
  }

  if (handle) {
    try {
      const writable = await handle.createWritable();
      try {
        await writable.write(file);
        await writable.close();
      } catch (error) {
        await writable.abort().catch(() => undefined);
        throw error;
      }
      return 'saved';
    } catch {
      // 저장 핸들 쓰기가 막힌 환경은 일반 다운로드로 대신한다.
    }
  }

  triggerDownload(file);
  return 'downloaded';
}

export async function downloadExcel(excel: ExcelFile): Promise<SaveOutcome> {
  return saveFileWithPicker(excel.file, 'Excel 통합 문서', { [XLSX_MIME]: ['.xlsx'] });
}

export function buildMailSummary(sheet: InjectionSheet): string {
  const L: string[] = [];
  L.push(`[사출조건표] ${sheet.basic.mold.v}`);
  L.push('');
  L.push('■ 기본정보');
  L.push(`금형: ${sheet.basic.mold.v} / 수지: ${sheet.basic.resin.v}`);
  L.push(`사출시간: ${sheet.basic.injectTime.v} sec / 냉각시간: ${sheet.basic.coolingTime.v} sec`);
  L.push(`보압전환: ${sheet.basic.holdSwitch.v} / 절환압력: ${sheet.basic.holdSwitchPressure.v} bar`);
  L.push(`쿠션 기준 위치: ${sheet.basic.cushion.v} mm`);
  L.push('');
  L.push('■ 사출');
  sheet.inject.forEach((r) => {
    L.push(`${r.stage}: 속도 ${r.speed.v}% / 압력 ${r.pressure.v}bar / 거리 ${r.distance.v}mm`);
  });
  L.push('');
  L.push('■ 보압');
  sheet.hold.forEach((r) => {
    L.push(`${r.stage}: 속도 ${r.speed.v}% / 압력 ${r.pressure.v}bar / 시간 ${r.time.v}sec`);
  });
  L.push('');
  L.push('■ 계량');
  sheet.metering.rows.forEach((r) => {
    L.push(`${r.stage}: 속도 ${r.speed.v}% / 거리 ${r.distance.v}mm / 배압 ${r.backPressure.v}bar`);
  });
  L.push(`스크류 회전수: ${sheet.metering.screwRpm.v} rpm`);
  L.push('');
  L.push('■ 히터 온도');
  sheet.heaters.filter((h) => h.used.v === '사용' || h.setTemp.v !== '').forEach((h) => {
    L.push(`${h.name}: 설정 ${h.setTemp.v}℃ / 현재 ${h.currentTemp.v}℃`);
  });
  const usedZones = sheet.hotRunner.filter((z) => z.used.v === '사용');
  if (usedZones.length) {
    L.push('');
    L.push('■ 핫러너');
    usedZones.forEach((z) => {
      L.push(`${z.no}존: 설정 ${z.setTemp.v}℃ / 현재 ${z.currentTemp.v}℃ / 출력 ${z.output.v}%`);
    });
  }
  return L.join('\n');
}

type ShareNavigator = Navigator & {
  canShare?: (data?: ShareData) => boolean;
};

/** 파일 첨부 공유를 쓸 수 있는 환경인지(안드로이드 크롬·삼성 인터넷 등) 확인한다. */
export function canShareFile(file: File): boolean {
  const nav = navigator as ShareNavigator;
  if (typeof nav.share !== 'function' || typeof nav.canShare !== 'function') return false;
  try {
    return nav.canShare({ files: [file] });
  } catch {
    return false;
  }
}

/** 사출조건표(.xlsx) 공유 가능 여부 — canShareFile과 같은 판정을 쓴다. */
export function canShareExcelFile(file: File): boolean {
  return canShareFile(file);
}

export async function shareWithFiles(file: File, title: string, text?: string): Promise<boolean> {
  const nav = navigator as ShareNavigator;
  try {
    // text 가 없으면 넘기지 않는다. (메일 앱 본문을 빈 칸으로 열기 위함)
    await nav.share!({ files: [file], title, ...(text ? { text } : {}) });
    return true;
  } catch (error) {
    if (isAbortError(error)) throw error; // 사용자가 공유 창을 닫음
    return false;
  }
}

export type MailOutcome = 'shared' | 'text' | 'cancelled';

/**
 * 메일로 보내기. 파일 첨부 공유를 지원하는 브라우저에서는 .xlsx 파일을 첨부해 공유 창(메일 앱 포함)을 연다.
 * 지원하지 않는 PC 등에서는 제목만 담은 mailto: 로 연다.
 * 메일 본문은 비워 둔다 — 조건표 요약은 첨부한 엑셀에 있고, 빈 칸으로 열려야 바로 쓰기 편하다.
 */
export async function openMail(
  _sheet: InjectionSheet,
  _namePlate: NamePlateInfo,
  ready: ExcelFile,
): Promise<MailOutcome> {
  const excel = ready;
  const title = `${excel.fileName.replace(/\.xlsx$/i, '')} 사출 조건`;
  if (canShareExcelFile(excel.file)) {
    try {
      if (await shareWithFiles(excel.file, title)) return 'shared';
    } catch (error) {
      if (isAbortError(error)) return 'cancelled';
    }
  }

  window.location.href = `mailto:?subject=${encodeURIComponent(title)}`;
  return 'text';
}

export type ShareOutcome = 'shared' | 'text' | 'copied' | 'cancelled';

/** Gmail 작성 화면 주소. 제목만 미리 채우고 본문은 빈 칸으로 연다. */
export function buildGmailUrl(title: string): string {
  return `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(title)}`;
}

/**
 * Gmail 작성 화면을 새 탭으로 연다.
 * Gmail 웹은 주소로 첨부 파일을 넘길 수 없으므로, 저장해 둔 엑셀 파일은 사용자가 직접 첨부한다.
 */
export function openGmail(_sheet: InjectionSheet, _namePlate: NamePlateInfo, ready: ExcelFile): void {
  const title = `${ready.fileName.replace(/\.xlsx$/i, '')} 사출 조건`;
  window.open(buildGmailUrl(title), '_blank', 'noopener,noreferrer');
}

/**
 * 폰 공유하기. 파일 첨부 공유가 가능하면 .xlsx 파일을 첨부해 공유 창을 열고,
 * 아니면 텍스트 공유 → 클립보드 복사 순서로 내려간다.
 */
export async function shareSheet(
  sheet: InjectionSheet,
  namePlate: NamePlateInfo,
  ready: ExcelFile,
): Promise<ShareOutcome> {
  const text = buildMailSummary(sheet);
  const nav = navigator as ShareNavigator;
  const excel = ready;
  const title = `${excel.fileName.replace(/\.xlsx$/i, '')} 사출 조건`;
  if (canShareExcelFile(excel.file)) {
    try {
      if (await shareWithFiles(excel.file, title, text)) return 'shared';
    } catch (error) {
      if (isAbortError(error)) return 'cancelled';
    }
  }

  if (typeof nav.share === 'function') {
    try {
      await nav.share({ title, text });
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

/** 파일 첨부가 안 되는 브라우저에서 보여줄 안내 문구. */
export const FILE_SHARE_FALLBACK_NOTICE =
  "브라우저가 파일 직접 첨부를 지원하지 않아 텍스트 요약으로 열었습니다. 위 '엑셀 저장'으로 받은 파일을 첨부해 주세요.";

/**
 * 메일 자동 첨부가 안 되는 환경(안드로이드 크롬 등 mailto 폴백)에서
 * 사용자가 엑셀 파일을 빠뜨리지 않도록 화면에 띄우는 안내.
 */
export const MAIL_ATTACH_NOTICE_TITLE = '📎 엑셀 파일은 자동 첨부되지 않습니다';
export const MAIL_ATTACH_TOAST = '메일로 넘겼습니다. 다운로드 폴더의 엑셀 파일을 직접 첨부해 주세요';

/** 안내에 표시할 파일명. 저장해 둔 파일이 있으면 그 이름을, 없으면 지금 조건표로 만들 이름을 쓴다. */
export function resolveMailAttachFileName(
  saved: ExcelFile | null | undefined,
  sheet: InjectionSheet,
  namePlate: NamePlateInfo,
  tryStage: string,
): string {
  return saved?.fileName ?? getExcelFileName(sheet, namePlate, tryStage);
}
