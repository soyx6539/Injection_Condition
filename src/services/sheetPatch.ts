import type { BasicInfo, EditableCell, InjectionSheet } from '../types';
import { HOT_RUNNER_STARTS, HOT_RUNNER_ZONES_PER_CONTROLLER } from '../types';
import { syncTotalCT } from '../cycleTime';

/**
 * AI가 사진에서 읽어 온 값만 담은 부분 패치.
 * 값이 없는 항목은 아예 키를 만들지 않으므로, 병합할 때 기존 입력값을 지우지 않는다.
 */
export interface SheetPatch {
  basic?: Partial<Record<keyof BasicInfo, string>>;
  inject?: Record<string, Record<string, string>>;
  hold?: Record<string, Record<string, string>>;
  metering?: {
    forceRetract1?: string;
    forceRetract2?: string;
    screwRpm?: string;
    param1?: string;
    param2?: string;
    param3?: string;
    rows?: Record<string, Record<string, string>>;
  };
  heaters?: Record<string, Record<string, string>>;
  gates?: Record<string, Record<string, string>>;
  hotRunner?: Record<string, Record<string, string>>;
}

export interface FillSection {
  key: string;
  label: string;
  count: number;
}

export interface FillSummary {
  /** 사진에서 읽혀 조건표에 반영된 항목 수 */
  total: number;
  /** 그중 실제로 값이 달라진 항목 수 */
  changed: number;
  sections: FillSection[];
}

export const EMPTY_SUMMARY: FillSummary = { total: 0, changed: 0, sections: [] };

export const HEATER_NAMES = ['장노즐', '노즐', '히터1', '히터2', '히터3', '히터4', '유온', '호퍼입구'];

export const BASIC_KEYS = [
  'mold', 'totalCT', 'resin', 'color', 'grade', 'closeTime', 'injectTime', 'holdSwitch', 'holdSwitchPressure',
  'coolingTime', 'ejectTime', 'openTime', 'cushion',
] as const;
const INJECT_FIELDS = ['speed', 'pressure', 'distance', 'volume', 'weight', 'resinPressure'] as const;
const HOLD_FIELDS = ['speed', 'pressure', 'time', 'resinPressure'] as const;
const METER_FIELDS = ['speed', 'distance', 'backPressure', 'volume', 'weight'] as const;
const HEATER_FIELDS = ['used', 'currentTemp', 'setTemp', 'deviation'] as const;
const GATE_FIELDS = ['select', 'delayTime', 'actionTime'] as const;
const HR_FIELDS = ['used', 'setTemp', 'currentTemp', 'output', 'current'] as const;
const METER_PARAMS = ['forceRetract1', 'forceRetract2', 'screwRpm', 'param1', 'param2', 'param3'] as const;

const SECTION_LABELS: Record<string, string> = {
  basic: '기본정보',
  inject: '사출',
  hold: '보압',
  metering: '계량',
  heaters: '히터',
  gates: '게이트',
  hotRunner: '핫러너',
};

const normKey = (value: string) => value.replace(/\s+/g, '').toLowerCase();
const gateKey = (no: string) => {
  const digits = no.replace(/[^0-9]/g, '');
  return digits ? `${Number(digits)}번` : no;
};

/**
 * 사진에서 읽은 값(patch)을 현재 조건표에 병합한다.
 * 빈 값은 절대 기존 값을 덮어쓰지 않고, 값이 있는 항목만 채운다.
 */
export function applySheetPatch(
  sheet: InjectionSheet,
  patch: SheetPatch
): { sheet: InjectionSheet; summary: FillSummary } {
  const draft: InjectionSheet = JSON.parse(JSON.stringify(sheet));
  const counts: Record<string, number> = {};
  let total = 0;
  let changed = 0;

  const put = (cell: EditableCell, value: string | undefined, section: string) => {
    if (!value?.trim()) return;
    total += 1;
    counts[section] = (counts[section] || 0) + 1;
    if (cell.v !== value) {
      cell.v = value;
      changed += 1;
    }
  };

  if (patch.basic) {
    for (const key of BASIC_KEYS) {
      put(draft.basic[key] ??= { v: '' }, patch.basic[key], 'basic');
    }
    if (patch.basic.totalCT?.trim()) draft.totalCTSource = 'photo';
  }

  if (patch.inject) {
    draft.inject.forEach((row, i) => {
      const values = patch.inject?.[row.stage] || patch.inject?.[String(i + 1)];
      if (!values) return;
      for (const field of INJECT_FIELDS) put(row[field], values[field], 'inject');
    });
  }

  if (patch.hold) {
    draft.hold.forEach((row, i) => {
      const values = patch.hold?.[row.stage] || patch.hold?.[String(i + 1)];
      if (!values) return;
      for (const field of HOLD_FIELDS) put(row[field], values[field], 'hold');
    });
  }

  if (patch.metering) {
    const m = patch.metering;
    for (const key of METER_PARAMS) put(draft.metering[key], m[key], 'metering');
    if (m.rows) {
      draft.metering.rows.forEach((row, i) => {
        const values = m.rows?.[row.stage] || m.rows?.[String(i + 1)];
        if (!values) return;
        for (const field of METER_FIELDS) put(row[field], values[field], 'metering');
      });
    }
  }

  if (patch.heaters) {
    for (const heater of draft.heaters) {
      const values = patch.heaters[heater.name] || patch.heaters[normKey(heater.name)];
      if (!values) continue;
      for (const field of HEATER_FIELDS) put(heater[field], values[field], 'heaters');
    }
  }

  if (patch.gates) {
    for (const gate of draft.gates) {
      const values = patch.gates[gateKey(gate.no)] || patch.gates[gate.no];
      if (!values) continue;
      for (const field of GATE_FIELDS) put(gate[field], values[field], 'gates');
    }
  }

  if (patch.hotRunner) {
    const rows = new Map<number, Record<string, string>>();
    const maxZone = HOT_RUNNER_STARTS[2] + HOT_RUNNER_ZONES_PER_CONTROLLER - 1;
    for (const [key, values] of Object.entries(patch.hotRunner)) {
      const zone = Number(key);
      if (!Number.isInteger(zone) || zone < 1 || zone > maxZone) continue;
      if (HR_FIELDS.some((field) => values[field]?.trim())) rows.set(zone, values);
    }

    const lastZone = Math.max(draft.hotRunner.length, ...rows.keys());
    const zoneCount = Math.ceil(lastZone / HOT_RUNNER_ZONES_PER_CONTROLLER) * HOT_RUNNER_ZONES_PER_CONTROLLER;
    for (let zone = draft.hotRunner.length + 1; zone <= zoneCount; zone++) {
      draft.hotRunner.push({
        no: String(zone).padStart(3, '0'),
        used: { v: '' },
        setTemp: { v: '' },
        currentTemp: { v: '' },
        output: { v: '' },
        current: { v: '' },
      });
    }

    for (const zone of draft.hotRunner) {
      const values = rows.get(Number(zone.no));
      if (!values) continue;
      for (const field of HR_FIELDS) put(zone[field], values[field], 'hotRunner');
    }
  }

  const sections = Object.keys(SECTION_LABELS)
    .filter((key) => (counts[key] || 0) > 0)
    .map((key) => ({ key, label: SECTION_LABELS[key], count: counts[key] }));

  return { sheet: syncTotalCT(draft), summary: { total, changed, sections } };
}

export function describeSummary(summary: FillSummary): string {
  return summary.sections.map((s) => `${s.label} ${s.count}`).join(' · ');
}
