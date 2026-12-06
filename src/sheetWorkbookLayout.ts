import { calculateCycleTime, parseCycleSeconds } from './cycleTime';
import {
  CYCLE_TIME_FIELDS, GATE_MODES, HOT_RUNNER_USED_OPTIONS, HOT_RUNNER_ZONES_PER_COLUMN,
  RESIN_OPTIONS, getGateMode, getGateStatus, isVisibleHeater,
} from './sheetLayout';
import type { EditableCell, InjectionSheet, NamePlateInfo } from './types';
import type { WorkbookCell, WorkbookRow, WorkbookSheet } from './xlsx';

type Value = WorkbookCell['value'];
type Style = WorkbookCell['style'];
const SHEET_WIDTH = 24;
const TABLE_WIDTHS = [5, 6, 6, 7];

export function excelMeasurement(value: string): Value {
  const text = value.trim();
  if (!/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(text) || text.replace(/\D/g, '').length > 15) return value;
  return Number(text);
}

function cells(values: readonly Value[], widths: readonly number[], style: Style): WorkbookCell[] {
  return values.map((value, index) => ({ value, span: widths[index], style }));
}

function timeValue(value: string): Value {
  return parseCycleSeconds(value) ?? value;
}

function measurements(...values: EditableCell[]) {
  return values.map(({ v }) => excelMeasurement(v));
}

function tableRows(headers: string[], widths: number[], data: Value[][]): WorkbookRow[] {
  return [
    { cells: cells(headers, widths, 'header'), height: 19 },
    ...data.map((row, index) => ({ cells: cells(row, widths, index % 2 === 0 ? 'stripe' : 'body'), height: 17 })),
  ];
}

function hotRunnerRows(zones: InjectionSheet['hotRunner']): WorkbookRow[] {
  const rows: WorkbookRow[] = [];
  const widths = [2, 4, 5];
  const headers = ['존', '사용', '설정온도'];
  const gap: WorkbookCell = { value: '', span: 2 };
  const perColumn = HOT_RUNNER_ZONES_PER_COLUMN;
  for (let start = 0; start < zones.length; start += 2 * perColumn) {
    const left = zones.slice(start, start + perColumn);
    const right = zones.slice(start + perColumn, start + 2 * perColumn);
    const header = cells(headers, widths, 'header');
    rows.push({ cells: right.length ? [...header, gap, ...header] : header, height: 19 });
    const zoneCells = (zone: (typeof zones)[number], index: number) => {
      const used = HOT_RUNNER_USED_OPTIONS.includes(zone.used.v) ? zone.used.v : '';
      const zoneNumber = Number(zone.no);
      const row = cells([
        Number.isFinite(zoneNumber) ? zoneNumber : zone.no, used, excelMeasurement(zone.setTemp.v),
      ], widths, index % 2 === 0 ? 'stripe' : 'body');
      row[1].options = HOT_RUNNER_USED_OPTIONS;
      return row;
    };
    left.forEach((zone, index) => {
      const leftCells = zoneCells(zone, index);
      const rightZone = right[index];
      rows.push({ cells: rightZone ? [...leftCells, gap, ...zoneCells(rightZone, index)] : leftCells, height: 17 });
    });
    if (start + 2 * perColumn < zones.length) rows.push({ cells: [], height: 6 });
  }
  return rows;
}

export function mobileLayoutSheet(sheet: InjectionSheet, namePlate: NamePlateInfo, tryStage: string): WorkbookSheet {
  const { basic, inject, hold, metering, heaters, gates, hotRunner } = sheet;
  const rows: WorkbookRow[] = [];
  const space = () => rows.push({ cells: [], height: 6 });
  const band = (value: string, style: Style = 'section') => rows.push({ cells: [{ value, span: SHEET_WIDTH, style }], height: 22 });
  const field = (label: string, value: Value) => rows.push({
    cells: [...cells([label], [7], 'label'), ...cells([value], [17], 'field')],
    height: 21,
  });

  band('사출조건표', 'title');
  field('모델명', namePlate.modelName);
  field('품명', namePlate.partName);
  field('Code-No.', namePlate.codeNo);
  space();
  field('트라이 차수', tryStage);

  space();
  band('수지 정보 (수동 입력)');
  rows.push({ cells: cells(['수지', 'Grade', 'Color'], [8, 8, 8], 'label'), height: 16 });
  const resinCells = cells([basic.resin.v, basic.grade?.v ?? '', basic.color?.v ?? ''], [8, 8, 8], 'field');
  resinCells[0].options = RESIN_OPTIONS;
  rows.push({ cells: resinCells, height: 21 });

  space();
  band('Cycle Time');
  rows.push({ cells: cells(['Total C/T(sec)'], [14], 'label'), height: 16 });
  rows.push({ cells: cells([timeValue(basic.totalCT?.v ?? '')], [14], 'totalTime'), height: 24 });
  const cycle = calculateCycleTime(sheet);
  const holdOverride = basic.holdTimeOverride?.v.trim();
  const holdTime = holdOverride || String(cycle.holdSeconds ?? '');
  for (const fields of [CYCLE_TIME_FIELDS.slice(0, 3), CYCLE_TIME_FIELDS.slice(3)]) {
    rows.push({ cells: cells(fields.map(([label]) => label), [8, 8, 8], 'label'), height: 16 });
    const values = fields.map(([, key]): WorkbookCell => {
      const value = key === 'hold' ? holdTime : basic[key]?.v ?? '';
      const missing = key === 'hold' ? cycle.hasMissingHoldTime : parseCycleSeconds(value) === undefined;
      return { value: timeValue(value), span: 8, style: missing ? 'missingTime' : 'time' };
    });
    rows.push({ cells: values, height: 19 });
  }

  space();
  band('사출 (1~5차) & 보압 (1~3차)');
  rows.push(...tableRows(['차수', '속도(%)', '압력(bar)', '거리(mm)'], TABLE_WIDTHS,
    inject.map((row) => [row.stage, ...measurements(row.speed, row.pressure, row.distance)])));
  space();
  band('보압');
  rows.push(...tableRows(['차수', '속도(%)', '압력(bar)', '시간(sec)'], TABLE_WIDTHS,
    hold.map((row) => [row.stage, ...measurements(row.speed, row.pressure, row.time)])));

  space();
  band('계량');
  rows.push(...tableRows(['차수', '속도(%)', '거리(mm)', '배압(bar)'], TABLE_WIDTHS,
    metering.rows.map((row) => [row.stage, ...measurements(row.speed, row.distance, row.backPressure)])));
  space();
  rows.push({ cells: cells(['스크류 회전수'], [SHEET_WIDTH], 'label'), height: 16 });
  const rpm = metering.screwRpm.v.trim().replace(/\s*rpm$/i, '');
  const rpmValue = excelMeasurement(rpm);
  rows.push({ cells: cells([typeof rpmValue === 'number' || !rpm ? rpmValue : `${rpm} rpm`], [SHEET_WIDTH], 'rpm'), height: 19 });

  space();
  band('히터 온도');
  rows.push(...tableRows(['구분', '사용', '현재온도', '설정온도', '오차'], [6, 4, 5, 5, 4],
    heaters.filter((row) => isVisibleHeater(row.name)).map((row) => [
      row.name, row.used.v, ...measurements(row.currentTemp, row.setTemp, row.deviation),
    ])));

  space();
  band('사출게이트 (1~16번)');
  const gateTable = tableRows(['번호', '사용 여부', 'Mode', '지연시간(sec)', '동작시간(sec)'], [3, 5, 4, 6, 6],
    gates.map((row) => {
      const status = getGateStatus(row.select.v, row.delayTime.v, row.actionTime.v);
      const times = status === '미사용' ? ['-', '-'] : measurements(row.delayTime, row.actionTime);
      return [row.no, status, getGateMode(row.select.v), ...times];
    }));
  gateTable.slice(1).forEach(({ cells: row }) => { row[2].options = GATE_MODES; });
  rows.push(...gateTable);

  space();
  const usedCount = hotRunner.filter((zone) => zone.used.v === '사용').length;
  band(`핫러너 (${hotRunner.length}존 · 사용 ${usedCount}존)`);
  rows.push(...hotRunnerRows(hotRunner));

  return { name: '사출조건표', rows, columnWidths: Array<number>(SHEET_WIDTH).fill(2.35), showGridLines: false };
}
