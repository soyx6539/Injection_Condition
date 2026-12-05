import type { InjectionSheet } from './types';

function csvEscape(v: string): string {
  if (/[",\n\r]/.test(v)) return `"${v.replace(/"/g, '""')}"`;
  return v;
}

export function sheetToCsv(sheet: InjectionSheet): string {
  const rows: string[][] = [];
  const push = (...cells: (string | number)[]) => rows.push(cells.map(String));

  push('사출조건표');
  push('기본정보');
  push('금형데이터', sheet.basic.mold.v);
  push('수지', sheet.basic.resin.v);
  push('사출시간(sec)', sheet.basic.injectTime.v);
  push('보압전환', sheet.basic.holdSwitch.v);
  push('보압절환압력(bar)', sheet.basic.holdSwitchPressure.v);
  push('냉각시간(sec)', sheet.basic.coolingTime.v);
  push('쿠션 기준 위치(mm)', sheet.basic.cushion.v);

  push('');
  push('사출');
  push('차수', '속도(%)', '압력(bar)', '거리(mm)', '체적', '중량', '수지압력(bar)');
  sheet.inject.forEach((r) => push(r.stage, r.speed.v, r.pressure.v, r.distance.v, r.volume.v, r.weight.v, r.resinPressure.v));

  push('');
  push('보압');
  push('차수', '속도(%)', '압력(bar)', '시간(sec)', '수지압력(bar)');
  sheet.hold.forEach((r) => push(r.stage, r.speed.v, r.pressure.v, r.time.v, r.resinPressure.v));

  push('');
  push('계량 & 강제후퇴');
  push('강제후퇴1', sheet.metering.forceRetract1.v);
  push('강제후퇴2', sheet.metering.forceRetract2.v);
  push('차수', '속도(%)', '거리(mm)', '배압(bar)', '체적', '중량');
  sheet.metering.rows.forEach((r) => push(r.stage, r.speed.v, r.distance.v, r.backPressure.v, r.volume.v, r.weight.v));
  push('스크류 회전수', sheet.metering.screwRpm.v);
  push('매개변수1', sheet.metering.param1.v);
  push('매개변수2', sheet.metering.param2.v);
  push('매개변수3', sheet.metering.param3.v);

  push('');
  push('히터 온도');
  push('구분', '사용여부', '현재온도(℃)', '설정온도(℃)', '오차(℃)');
  sheet.heaters.forEach((h) => push(h.name, h.used.v, h.currentTemp.v, h.setTemp.v, h.deviation.v));

  push('');
  push('사출게이트');
  push('번호', '사용선택', '지연시간(sec)', '동작시간(sec)');
  sheet.gates.forEach((g) => push(g.no, g.select.v, g.delayTime.v, g.actionTime.v));

  push('');
  push('핫러너(24존)');
  push('존', '사용여부', '설정온도(℃)', '현재온도(℃)', '출력(%)', '전류(A)');
  sheet.hotRunner.forEach((z) => push(z.no, z.used.v, z.setTemp.v, z.currentTemp.v, z.output.v, z.current.v));

  return rows.map((r) => r.map(csvEscape).join(',')).join('\r\n');
}

export function downloadCsv(sheet: InjectionSheet) {
  const bom = '\uFEFF';
  const blob = new Blob([bom + sheetToCsv(sheet)], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const mold = sheet.basic.mold.v.trim() || '사출조건';
  a.href = url;
  a.download = `${mold}_사출조건표.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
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
