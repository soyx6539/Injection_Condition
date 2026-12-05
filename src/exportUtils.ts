import type { InjectionSheet, NamePlateInfo } from './types';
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

function excelMeasurement(value: string): string | number {
  const text = value.trim();
  if (!/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text) || text.replace(/\D/g, '').length > 15) return value;
  return Number(text);
}

function fileNamePart(value: string): string {
  return value.trim().replace(/[\p{Cc}<>:"/\\|?*]/gu, '-').replace(/[. ]+$/, '');
}

export function getExcelFileName(sheet: InjectionSheet, namePlate: NamePlateInfo, date = new Date()) {
  const dateParts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: '2-digit',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const { year, month, day } = Object.fromEntries(dateParts.map(({ type, value }) => [type, value]));
  const model = fileNamePart(namePlate.modelName) || '모델미지정';
  const part = fileNamePart(namePlate.partName) || '파트미지정';
  const code = fileNamePart(namePlate.codeNo) || fileNamePart(sheet.basic.mold.v) || '코드미지정';
  return `(${year}${month}${day})_${model}_${part}_${code}.xlsx`;
}

type SavePickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string;
    types: { description: string; accept: Record<string, string[]> }[];
  }) => Promise<FileSystemFileHandle>;
};

export async function downloadExcel(sheet: InjectionSheet, fileName: string): Promise<'saved' | 'downloaded' | 'cancelled'> {
  const browser = window as SavePickerWindow;
  let handle: FileSystemFileHandle | undefined;
  if (browser.showSaveFilePicker) {
    try {
      handle = await browser.showSaveFilePicker({
        suggestedName: fileName,
        types: [{ description: 'Excel 통합 문서', accept: { [XLSX_MIME]: ['.xlsx'] } }],
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      if (!(error instanceof DOMException && error.name === 'SecurityError')) throw error;
    }
  }

  const blob = await createSheetWorkbook(sheetRows(sheet, excelMeasurement));
  if (handle) {
    const writable = await handle.createWritable();
    try {
      await writable.write(blob);
      await writable.close();
    } catch (error) {
      await writable.abort().catch(() => undefined);
      throw error;
    }
    return 'saved';
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
  return 'downloaded';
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

export function openMail(sheet: InjectionSheet) {
  const mold = sheet.basic.mold.v.trim() || '사출조건';
  const subject = encodeURIComponent(`${mold}_사출조건표`);
  const body = encodeURIComponent(buildMailSummary(sheet));
  window.location.href = `mailto:?subject=${subject}&body=${body}`;
}

export async function shareSheet(sheet: InjectionSheet) {
  const mold = sheet.basic.mold.v.trim() || '사출조건';
  const text = buildMailSummary(sheet);
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.share) {
    try {
      await nav.share({ title: `${mold}_사출조건표`, text });
      return;
    } catch {
      // 사용자가 취소한 경우 무시
    }
  }
  await navigator.clipboard.writeText(text);
  return 'copied';
}
