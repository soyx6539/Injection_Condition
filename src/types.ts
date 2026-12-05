export interface EditableCell {
  v: string;
}

export interface BasicInfo {
  mold: EditableCell;
  totalCT: EditableCell;
  resin: EditableCell;
  color: EditableCell;
  grade: EditableCell;
  closeTime: EditableCell;
  injectTime: EditableCell;
  holdTimeOverride?: EditableCell;
  holdSwitch: EditableCell;
  holdSwitchPressure: EditableCell;
  coolingTime: EditableCell;
  ejectTime: EditableCell;
  openTime: EditableCell;
  cushion: EditableCell;
}

export interface InjectRow {
  stage: string;
  speed: EditableCell;
  pressure: EditableCell;
  distance: EditableCell;
  volume: EditableCell;
  weight: EditableCell;
  resinPressure: EditableCell;
}

export interface HoldRow {
  stage: string;
  speed: EditableCell;
  pressure: EditableCell;
  time: EditableCell;
  resinPressure: EditableCell;
}

export interface MeteringRow {
  stage: string;
  speed: EditableCell;
  distance: EditableCell;
  backPressure: EditableCell;
  volume: EditableCell;
  weight: EditableCell;
}

export interface MeteringSection {
  forceRetract1: EditableCell;
  forceRetract2: EditableCell;
  rows: MeteringRow[];
  screwRpm: EditableCell;
  param1: EditableCell;
  param2: EditableCell;
  param3: EditableCell;
}

export interface HeaterRow {
  name: string;
  used: EditableCell;
  currentTemp: EditableCell;
  setTemp: EditableCell;
  deviation: EditableCell;
}

export interface GateRow {
  no: string;
  select: EditableCell;
  delayTime: EditableCell;
  actionTime: EditableCell;
}

export interface HotRunnerZone {
  no: string;
  used: EditableCell;
  setTemp: EditableCell;
  currentTemp: EditableCell;
  output: EditableCell;
  current: EditableCell;
}

export interface InjectionSheet {
  basic: BasicInfo;
  totalCTSource?: 'auto' | 'manual' | 'photo';
  inject: InjectRow[];
  hold: HoldRow[];
  metering: MeteringSection;
  heaters: HeaterRow[];
  gates: GateRow[];
  hotRunner: HotRunnerZone[];
  savedAt?: string;
}

export interface HistoryEntry {
  id: string;
  mold: string;
  fileName?: string;
  namePlate?: NamePlateInfo;
  savedAt: string;
  sheet: InjectionSheet;
}

export type DefectType =
  | '미성형' | '웰드라인' | '싱크마크' | '플로우마크' | '변형/휨'
  | '버(플래시)' | '게이트 주변' | '측벽 긁힘' | '외관 불량' | '기타';

export const DEFECT_TYPES: DefectType[] = [
  '미성형', '웰드라인', '싱크마크', '플로우마크', '변형/휨',
  '버(플래시)', '게이트 주변', '측벽 긁힘', '외관 불량', '기타',
];

export type Severity = '긴급(수정필수)' | '보통' | '경미(참고)';
export const SEVERITIES: Severity[] = ['긴급(수정필수)', '보통', '경미(참고)'];

export interface ReportPhoto {
  id: string;
  dataUrl: string;
  fileName: string;
  defects: DefectType[];
  customDefect: string;
  severity: Severity;
  location: string;
  comment: string;
  request: string;
  cause: string;
  action: string;
}

/**
 * 트라이 차수는 T1~T999까지. 화면에서는 T1~T5 빠른 버튼을 쓰고,
 * 그 이상은 직접 입력한다. 값은 항상 'T' + 1~999 사이 정수로 정규화해 둔다.
 */
export type TryStage = string;
export const TRY_STAGES: TryStage[] = ['T1', 'T2', 'T3', 'T4', 'T5'];
export const TRY_STAGE_MIN = 1;
export const TRY_STAGE_MAX = 999;

/** 'T12' · 't12' · '12' → 'T12'. 범위를 벗어나거나 숫자가 아니면 null. */
export function normalizeTryStage(input: string): TryStage | null {
  const digits = input.trim().replace(/^t\s*/i, '');
  if (!/^\d{1,3}$/.test(digits)) return null;
  const n = Number(digits);
  if (!Number.isInteger(n) || n < TRY_STAGE_MIN || n > TRY_STAGE_MAX) return null;
  return `T${n}`;
}

/** 어디에 저장돼 있던 값이든 화면에 쓸 수 있는 차수로 돌려준다(잘못된 값은 'T1'). */
export function toTryStage(value: unknown): TryStage {
  return typeof value === 'string' ? normalizeTryStage(value) ?? 'T1' : 'T1';
}

export interface NamePlateInfo {
  modelName: string;
  partName: string;
  codeNo: string;
}

export type SheetPhotoTag = '사출' | '계량' | '히터' | '사출게이트' | '핫러너';
export const SHEET_PHOTO_TAGS: SheetPhotoTag[] = ['사출', '계량', '히터', '사출게이트', '핫러너'];

export const HOT_RUNNER_STARTS = [1, 25, 49] as const;
export const HOT_RUNNER_ZONES_PER_CONTROLLER = 24;

export interface SheetPhoto {
  id: string;
  dataUrl: string;
  fileName: string;
  tag: SheetPhotoTag;
  hotRunnerStart?: number;
  detectingTag?: boolean;
}

export interface TrialReport {
  mold: string;
  resin: string;
  modelName: string;
  partName: string;
  codeNo: string;
  tryStage: TryStage;
  date: string;
  photos: ReportPhoto[];
  savedAt?: string;
}
