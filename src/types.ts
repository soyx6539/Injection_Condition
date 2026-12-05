export type PhotoTag = '사출' | '계량' | '히터' | '사출게이트' | '핫러너';

export interface PhotoItem {
  id: string;
  dataUrl: string;
  tag: PhotoTag;
  fileName: string;
}

export interface EditableCell {
  v: string;
}

export interface BasicInfo {
  mold: EditableCell;
  resin: EditableCell;
  injectTime: EditableCell;
  holdSwitch: EditableCell;
  holdSwitchPressure: EditableCell;
  coolingTime: EditableCell;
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
  savedAt: string;
  sheet: InjectionSheet;
}
