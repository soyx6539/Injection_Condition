import type {
  EditableCell, GateRow, HeaterRow, HoldRow, HotRunnerZone, InjectionSheet, InjectRow,
  MeteringRow, NamePlateInfo, ReportPhoto, SheetPhoto,
} from './types';
import { emptySheet } from './sampleData';
import { syncTotalCT } from './cycleTime';

/**
 * 작성 중인 내용을 앱을 닫거나 새로고침해도 잃지 않도록 임시 저장한다.
 *
 * 글자·수치(명판·차수·작성일·조건표)와 사진을 서로 다른 키에 나눠 저장한다.
 * 사진(dataUrl)은 수 MB라 한 덩어리로 저장하면 용량 초과로 글자까지 날아가므로,
 * 글자는 항상 먼저 저장되고 사진은 저장 공간이 허용하는 만큼만 best-effort로 남긴다.
 */

const TEXT_KEY = 'inj-sheet-draft-v1';
const PHOTO_KEY = 'inj-sheet-draft-photos-v1';
const VERSION = 1;

export interface DraftText {
  namePlate: NamePlateInfo;
  tryStage: string;
  date: string;
  sheet: InjectionSheet;
}

export interface Draft extends DraftText {
  sheetPhotos: SheetPhoto[];
  reportPhotos: ReportPhoto[];
}

export const todayStamp = () => new Date().toISOString().slice(0, 10);

const emptyNamePlate = (): NamePlateInfo => ({ modelName: '', partName: '', codeNo: '' });

const asString = (value: unknown, fallback = ''): string => (typeof value === 'string' ? value : fallback);

/** 저장된 칸이 문자열·숫자·{v} 중 무엇이든 화면이 쓸 수 있는 {v:string}으로 맞춘다. */
function cell(value: unknown): EditableCell {
  const raw = value && typeof value === 'object' && 'v' in (value as Record<string, unknown>)
    ? (value as { v: unknown }).v
    : value;
  if (typeof raw === 'string') return { v: raw };
  if (typeof raw === 'number' && Number.isFinite(raw)) return { v: String(raw) };
  return { v: '' };
}

/** 기본 구조의 칸 이름을 기준으로 값만 옮겨 담는다(빠진 칸은 빈 칸). */
function cells<T extends object>(base: T, raw: unknown): T {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const out: Record<string, EditableCell> = {};
  for (const key of Object.keys(base)) out[key] = cell(src[key]);
  return out as T;
}

function rows<T>(
  base: T[],
  raw: unknown,
  build: (baseRow: T, srcRow: Record<string, unknown>) => T,
): T[] {
  if (!Array.isArray(raw) || raw.length !== base.length) return base;
  return base.map((baseRow, index) => {
    const srcRow = raw[index];
    if (!srcRow || typeof srcRow !== 'object') return baseRow;
    return build(baseRow, srcRow as Record<string, unknown>);
  });
}

function normalizeInject(base: InjectRow[], raw: unknown): InjectRow[] {
  return rows(base, raw, (row, src) => ({
    stage: asString(src.stage, row.stage),
    speed: cell(src.speed),
    pressure: cell(src.pressure),
    distance: cell(src.distance),
    volume: cell(src.volume),
    weight: cell(src.weight),
    resinPressure: cell(src.resinPressure),
  }));
}

function normalizeHold(base: HoldRow[], raw: unknown): HoldRow[] {
  return rows(base, raw, (row, src) => ({
    stage: asString(src.stage, row.stage),
    speed: cell(src.speed),
    pressure: cell(src.pressure),
    time: cell(src.time),
    resinPressure: cell(src.resinPressure),
  }));
}

function normalizeMeteringRows(base: MeteringRow[], raw: unknown): MeteringRow[] {
  return rows(base, raw, (row, src) => ({
    stage: asString(src.stage, row.stage),
    speed: cell(src.speed),
    distance: cell(src.distance),
    backPressure: cell(src.backPressure),
    volume: cell(src.volume),
    weight: cell(src.weight),
  }));
}

function normalizeHeaters(base: HeaterRow[], raw: unknown): HeaterRow[] {
  return rows(base, raw, (row, src) => ({
    name: asString(src.name, row.name),
    used: cell(src.used),
    currentTemp: cell(src.currentTemp),
    setTemp: cell(src.setTemp),
    deviation: cell(src.deviation),
  }));
}

function normalizeGates(base: GateRow[], raw: unknown): GateRow[] {
  return rows(base, raw, (row, src) => ({
    no: asString(src.no, row.no),
    select: cell(src.select),
    delayTime: cell(src.delayTime),
    actionTime: cell(src.actionTime),
  }));
}

function normalizeHotRunner(base: HotRunnerZone[], raw: unknown): HotRunnerZone[] {
  return rows(base, raw, (row, src) => ({
    no: asString(src.no, row.no),
    used: cell(src.used),
    setTemp: cell(src.setTemp),
    currentTemp: cell(src.currentTemp),
    output: cell(src.output),
    current: cell(src.current),
  }));
}

/** 저장해 둔 조건표가 예전 구조·일부 손상이어도 빠진 칸을 빈 칸으로 채워 복원한다. */
function normalizeSheet(raw: unknown): InjectionSheet {
  const base = emptySheet();
  if (!raw || typeof raw !== 'object') return base;
  const src = raw as Record<string, unknown>;
  const metering = (src.metering && typeof src.metering === 'object'
    ? src.metering
    : {}) as Record<string, unknown>;
  const sheet: InjectionSheet = {
    basic: cells(base.basic, src.basic),
    totalCTSource: src.totalCTSource === 'manual' || src.totalCTSource === 'photo' || src.totalCTSource === 'auto'
      ? src.totalCTSource
      : base.totalCTSource,
    inject: normalizeInject(base.inject, src.inject),
    hold: normalizeHold(base.hold, src.hold),
    metering: {
      forceRetract1: cell(metering.forceRetract1),
      forceRetract2: cell(metering.forceRetract2),
      rows: normalizeMeteringRows(base.metering.rows, metering.rows),
      screwRpm: cell(metering.screwRpm),
      param1: cell(metering.param1),
      param2: cell(metering.param2),
      param3: cell(metering.param3),
    },
    heaters: normalizeHeaters(base.heaters, src.heaters),
    gates: normalizeGates(base.gates, src.gates),
    hotRunner: normalizeHotRunner(base.hotRunner, src.hotRunner),
    savedAt: asString(src.savedAt) || undefined,
  };
  return syncTotalCT(sheet);
}

function normalizeNamePlate(raw: unknown): NamePlateInfo {
  if (!raw || typeof raw !== 'object') return emptyNamePlate();
  const src = raw as Record<string, unknown>;
  return {
    modelName: asString(src.modelName),
    partName: asString(src.partName),
    codeNo: asString(src.codeNo),
  };
}

function isSheetPhoto(value: unknown): value is SheetPhoto {
  if (!value || typeof value !== 'object') return false;
  const src = value as Record<string, unknown>;
  return typeof src.id === 'string' && typeof src.dataUrl === 'string' && src.dataUrl.startsWith('data:image/');
}

function isReportPhoto(value: unknown): value is ReportPhoto {
  if (!value || typeof value !== 'object') return false;
  const src = value as Record<string, unknown>;
  return typeof src.id === 'string' && typeof src.dataUrl === 'string' && src.dataUrl.startsWith('data:image/');
}

function readPhotoDraft(): Pick<Draft, 'sheetPhotos' | 'reportPhotos'> {
  try {
    const raw = localStorage.getItem(PHOTO_KEY);
    if (!raw) return { sheetPhotos: [], reportPhotos: [] };
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object') return { sheetPhotos: [], reportPhotos: [] };
    return {
      sheetPhotos: Array.isArray(parsed.sheetPhotos) ? parsed.sheetPhotos.filter(isSheetPhoto) : [],
      reportPhotos: Array.isArray(parsed.reportPhotos) ? parsed.reportPhotos.filter(isReportPhoto) : [],
    };
  } catch {
    return { sheetPhotos: [], reportPhotos: [] };
  }
}

/** 글자·수치라도 저장돼 있으면 초안이 있는 것으로 본다. */
export function loadDraft(): Draft | null {
  let text: Record<string, unknown> | null = null;
  try {
    const raw = localStorage.getItem(TEXT_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') text = parsed as Record<string, unknown>;
    }
  } catch {
    text = null;
  }
  if (!text) return null;
  const photos = readPhotoDraft();
  return {
    namePlate: normalizeNamePlate(text.namePlate),
    tryStage: asString(text.tryStage) || 'T1',
    date: asString(text.date) || todayStamp(),
    sheet: normalizeSheet(text.sheet),
    ...photos,
  };
}

export function saveDraftText(draft: DraftText): boolean {
  try {
    localStorage.setItem(TEXT_KEY, JSON.stringify({
      v: VERSION,
      savedAt: new Date().toISOString(),
      namePlate: draft.namePlate,
      tryStage: draft.tryStage,
      date: draft.date,
      sheet: draft.sheet,
    }));
    return true;
  } catch {
    return false;
  }
}

/**
 * 사진은 저장 공간이 허용하는 만큼만 남긴다.
 * 'saved' 전부 저장 · 'partial' 일부만 저장 · 'failed' 사진은 저장하지 못함
 */
export function saveDraftPhotos(
  sheetPhotos: SheetPhoto[],
  reportPhotos: ReportPhoto[],
): 'saved' | 'partial' | 'failed' {
  const write = (value: Record<string, unknown>) => localStorage.setItem(PHOTO_KEY, JSON.stringify({
    v: VERSION,
    savedAt: new Date().toISOString(),
    ...value,
  }));

  try {
    write({ sheetPhotos, reportPhotos });
    return 'saved';
  } catch {
    // 다음 시도로 넘어간다(용량 초과가 아닌 오류도 여기서 멈춘다).
  }
  // 사출기 사진(원본이 큰 편)을 빼고 보고서 사진이라도 남겨 본다.
  if (sheetPhotos.length > 0) {
    try {
      write({ sheetPhotos: [], reportPhotos });
      return 'partial';
    } catch {
      /* 아래에서 한 번 더 시도 */
    }
  }
  try {
    localStorage.removeItem(PHOTO_KEY);
  } catch {
    /* 무시 */
  }
  return 'failed';
}

export function clearDraft() {
  try {
    localStorage.removeItem(TEXT_KEY);
    localStorage.removeItem(PHOTO_KEY);
  } catch {
    /* 무시 */
  }
}
