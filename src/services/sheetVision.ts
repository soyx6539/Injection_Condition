import { HOT_RUNNER_STARTS, HOT_RUNNER_ZONES_PER_CONTROLLER, SHEET_PHOTO_TAGS, type SheetPhoto, type SheetPhotoTag } from '../types';
import { BASIC_KEYS, type SheetPatch } from './sheetPatch';

/**
 * 사출기·핫러너 모니터 사진을 Vision AI(Gemini / OpenAI)로 읽어
 * 사출조건표의 빈 칸만 채우기 위한 부분 패치(SheetPatch)를 만든다.
 *
 * - API 키는 코드에 넣지 않고, 설정 화면에서 localStorage에 저장된 키를 그대로 넘겨받는다.
 * - 사진 여러 장을 한 번의 요청으로 보내고, 화면 종류(사출/계량/히터/게이트/핫러너)는
 *   사진 상단 제목을 보고 모델이 판단하도록 프롬프트에 적어 둔다.
 */

// 이미지 입력에서는 gemini-flash-latest 가 20~30초씩 걸려 타임아웃이 났고,
// 같은 사진을 gemini-flash-lite-latest 는 1.6초에 읽었다(2026-12-05 실측).
// 두 파일 모두 이 별칭을 쓴다.
const GEMINI_MODEL = 'gemini-flash-lite-latest';
const OPENAI_MODEL = 'gpt-4o-mini';
export const MAX_IMAGE_EDGE = 1600;
// 사진 여러 장 업로드 시간까지 감안한 상한. Flash Lite 응답은 1~2초대라
// 이 시간을 넘기면 네트워크나 키 문제로 보고 끊는다.
const REQUEST_TIMEOUT_MS = 120_000;
// 응답 JSON을 잘라먹지 않도록 넉넉히 둔다(Flash Lite 최대 출력 한도 안).
const GEMINI_MAX_OUTPUT_TOKENS = 24_576;

const CLASSIFY_PROMPT = `사진마다 표시된 [사진 n] 번호에 맞춰 화면 종류를 분류한다.
독립형 HRS/핫러너 온도 컨트롤러 화면(존 번호별로 현재/설정 온도가 표시되는 화면)은 "핫러너"다.
사출기에 포함된 히터 화면(노즐, 히터, 유온 등)은 "히터"다. 나머지 사출기 화면은 제목을 보고 "사출", "계량", "사출게이트"로 분류한다.
사진 내용만으로 확인할 수 없으면 tag에 null을 쓴다. 사진별로 한 항목씩 번호를 유지하고 JSON 객체만 출력한다.
{"photos":[{"photoIndex":1,"tag":"핫러너"}]}`;
const CLASSIFY_TIMEOUT_MS = 20_000;

const PROMPT = `너는 한국어 사출성형기(HMI)와 핫러너 온도조절기 화면 사진을 읽어 사출조건표를 정리하는 현장 기술자다.
첨부된 사진들은 같은 금형의 사출기 화면과 핫러너 컨트롤러 화면을 찍은 것이다.

[읽기 규칙]
- 사진에 실제로 보이는 값만 읽는다. 잘 보이지 않거나 확실하지 않은 값은 null로 두고, 절대 추측해서 채우지 않는다.
- 값은 화면에 표시된 그대로 문자열로 적는다. 소수점 자리수를 유지하고(예: "3.50", "210.0", "-0.5"), 단위와 천 단위 콤마는 뺀다.
- 화면에 Off, No, TC.Op 처럼 표시된 것도 보이는 그대로 적는다.
- 사진마다 [사진 n · 핫러너 시작 존: X~] 표시가 붙어 있으며 구분도 함께 표시될 수 있다. 구분은 참고용 힌트이므로 화면 위쪽 제목을 보고 화면 종류를 판단한다. 시작 존 설정은 핫러너 사진에만 적용된다.
- 같은 항목이 여러 사진에 나오면 가장 선명하게 보이는 사진의 값을 쓴다.
- 모르는 항목은 키를 만들지 않는다.
- Total C/T(전체 사이클 시간), 수지의 Color와 Grade는 화면에 해당 항목이 명시된 경우에만 읽는다. Total C/T를 다른 시간 값으로 계산하지 않는다. Color와 Grade의 코드는 그대로 적는다.
- 형폐(Close), 취출(Eject), 형개(Open)는 해당 동작의 시간(sec)이 명시된 경우에만 읽는다. 위치나 상태 표시는 시간으로 기록하지 않는다.

[화면별 읽는 법]
1) 사출 화면 (제목 '사출-A' 등)
   - 위쪽 '사출' 표: 1차가 가장 오른쪽, 5차가 왼쪽이다(오른쪽에서 왼쪽으로 차수가 올라간다).
     각 열은 위에서부터 속도(%), 압력(bar), 거리(mm), 체적(cm3), 중량(g), 수지압력(MPa) 순서다.
   - 아래쪽 '보압' 표: 1차가 오른쪽, 3차가 왼쪽. 각 열은 위에서부터 속도(%), 압력(bar), 시간(sec), 수지압력(MPa).
   - 오른쪽 '사출 매개변수 설정': 사출시간(설정 칸 값, 예 5.00), 보압 선택(위치/시간), 보압 절환 압력(bar).
   - '쿠션 기준 위치'는 설정 칸 왼쪽에 작게 표시된 실측값(예 10.8)을 적는다.
   - 화면 아래 파란 상태줄의 형체·이젝터·사출·노즐 값은 조건표에 쓰지 않는다.
2) 계량 화면 (제목 '계량-A' 등)
   - '계량 & 강제 후퇴' 표: 1차가 왼쪽, 4차가 오른쪽. 각 열은 위에서부터 속도(%), 거리(mm), 배압(bar), 체적, 중량, 수지압력.
   - 왼쪽 '강제후퇴1' 칸과 오른쪽 '강제후퇴2' 칸의 속도·거리.
   - '계량 매개변수 설정': 계량 감시 시간, 계량 지연 시간, 강제 후퇴 지연 시간, 냉각 시간(설정 칸 값, 예 40.00).
   - '스크류 회전수' rpm, '수지 선택'의 수지 이름(예 ABS).
3) 히터 화면 (제목 '히터')
   - 존 이름은 위에서부터 장노즐, 노즐, 히터 1, 히터 2, 히터 3, 히터 4, 유온, 호퍼입구 순서다.
   - 각 행의 사용(Yes/No/Off), 현재 온도, 설정 온도(온도 칸에서 뒤쪽 값), 오차.
4) 사출게이트 화면 (제목 '사출게이트')
   - 게이트 1~16번. 각 번호의 지연시간(sec), 동작시간(sec), 사용선택.
   - 사용선택은 A/B 중 노랗게 선택된 글자를 적는다. A도 B도 선택되지 않은 것으로 보이면 null, 'No'라고 표시되어 있으면 "No".
5) 핫러너 컨트롤러 화면 (24존, 예: Yudo 'Dual기 24z')
   - 존이 6개씩 4줄로 놓일 수 있다. 각 존에서 위의 큰 숫자가 현재온도, 'K(CA)' 앞 숫자가 설정온도, 그 아래 %가 출력, A가 전류다.
   - 모든 핫러너 행에 값을 읽은 사진의 번호를 photoIndex로 적는다(사진 1이면 1). no에는 화면에 보이는 존 번호만 적는다. 예를 들어 시작 존이 25~여도 화면의 001은 "001", 화면의 025는 "025"로 적는다. 시작 존이 다른 사진의 같은 표시 번호를 한 행으로 합치지 않는다.
   - 'TC.Op'로 표시된 존은 used를 "TC.Op"로 하고 온도·출력·전류는 보이는 대로(보통 0) 적는다. 사용 중인 존은 used를 "사용"으로 적는다.
6) 사이클 시간 화면 (Cycle Time, C/T)
   - 명시된 전체 사이클 시간은 basic.totalCT에 기록한다. 형폐, 사출, 냉각, 취출, 형개 시간은 각각 basic.closeTime, injectTime, coolingTime, ejectTime, openTime에 기록한다.
   - 보압의 차수별 시간이 표시되면 hold의 해당 차수 time에 기록한다. 보압 합계만 표시된 경우에는 차수별 시간으로 나누지 않는다. 빈 시간은 null로 두고, 화면에 0초로 표시된 경우에만 0을 적는다.

[출력 형식]
아래 구조의 JSON 객체 하나만 출력한다. 설명, 마크다운, 코드펜스는 쓰지 않는다.
사진에서 읽지 못한 항목은 키를 넣지 않거나 null로 둔다. 차수/번호 키는 아래처럼 적는다.
{
  "basic": {"mold": "금형데이터(예 M224-034)", "totalCT": "Total C/T(sec)", "resin": "수지", "color": "Color", "grade": "Grade", "closeTime": "형폐 Close(sec)", "injectTime": "사출시간(sec)", "holdSwitch": "보압 선택(위치/시간)", "holdSwitchPressure": "보압 절환 압력(bar)", "coolingTime": "냉각시간(sec)", "ejectTime": "취출(sec)", "openTime": "형개 Open(sec)", "cushion": "쿠션 기준 위치(mm)"},
  "inject": {"1차": {"speed": "", "pressure": "", "distance": "", "volume": "", "weight": "", "resinPressure": ""}, "2차": {}, "3차": {}, "4차": {}, "5차": {}},
  "hold": {"1차": {"speed": "", "pressure": "", "time": "", "resinPressure": ""}, "2차": {}, "3차": {}},
  "metering": {
    "forceRetract1": {"speed": "", "distance": ""},
    "forceRetract2": {"speed": "", "distance": ""},
    "rows": {"1차": {"speed": "", "distance": "", "backPressure": "", "volume": "", "weight": ""}, "2차": {}, "3차": {}, "4차": {}},
    "screwRpm": "",
    "param1": "계량 감시 시간: 값 단위",
    "param2": "계량 지연 시간: 값 단위",
    "param3": "강제 후퇴 지연 시간: 값 단위"
  },
  "heaters": [{"name": "장노즐", "used": "사용", "currentTemp": "", "setTemp": "", "deviation": ""}],
  "gates": [{"no": "1번", "select": "A", "delayTime": "", "actionTime": ""}],
  "hotRunner": [{"photoIndex": 1, "no": "001", "used": "사용", "currentTemp": "", "setTemp": "", "output": "", "current": ""}]
}`;

type Raw = Record<string, unknown>;
type Provider = 'gemini' | 'openai';

interface PreparedPhoto {
  label: string;
  hotRunnerStart: number;
  mimeType: string;
  base64: string;
  dataUrl: string;
}
export interface ExtractionResult {
  patch: SheetPatch;
  provider: Provider;
  photoCount: number;
}

export interface ExtractionOptions {
  provider: Provider;
  key: string;
}

const isRaw = (value: unknown): value is Raw =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normKey = (value: string) => value.replace(/\s+/g, '').toLowerCase();

/** AI가 준 값을 조건표 셀에 넣을 문자열로 정리한다. 못 읽은 값은 빈 문자열. */
export function cleanText(value: unknown, preserveCode = false): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value !== 'string') return '';
  const text = value.trim().replace(/^["'`]+|["'`]+$/g, '').trim();
  if (!text) return '';
  if (/^(null|undefined|none|n\/?a|unknown|모름|미확인|확인\s*불가|판독\s*불가|읽을\s*수\s*없음|없음|—|–|-+|·+)$/i.test(text)) {
    return '';
  }
  if (preserveCode) return text;
  const numeric = text.match(/^([-+]?\d[\d,]*(?:\.\d+)?)\s*(?:%|bar|mm|sec|s|°c|℃|a|g|rpm|mpa|stp|cm3|cm³|ea|개|차|번|존)?$/i);
  if (numeric) return numeric[1].replace(/,/g, '');
  return text;
}

function findEntry(source: Raw, aliases: string[]): unknown {
  const keys = Object.keys(source);
  for (const alias of aliases) {
    const target = normKey(alias);
    for (const key of keys) {
      if (normKey(key) === target) return source[key];
    }
  }
  return undefined;
}

interface RowEntry {
  key: string;
  values: Raw;
}

/** 배열 또는 {키: 값} 형태를 [{key, values}]로 펼친다. */
function toEntries(value: unknown): RowEntry[] {
  if (Array.isArray(value)) {
    return value
      .filter(isRaw)
      .map((row) => {
        const key = cleanText(findEntry(row, ['no', 'zone', 'stage', '차수', '번호', '존', 'name', '이름']));
        return { key, values: row };
      });
  }
  if (isRaw(value)) {
    return Object.entries(value).map(([key, row]) => ({
      key,
      values: isRaw(row) ? row : { value: row },
    }));
  }
  return [];
}

/** "1차" · "1" · 1 → 1부터 max까지의 순번. */
function rowNumber(key: string, max: number): number | null {
  const match = String(key).match(/\d+/);
  if (!match) return null;
  const n = Number(match[0]);
  return n >= 1 && n <= max ? n : null;
}

const HEATER_ALIASES: Record<string, string> = {
  장노즐: '장노즐',
  노즐: '노즐',
  히터1: '히터1',
  히터2: '히터2',
  히터3: '히터3',
  히터4: '히터4',
  유온: '유온',
  호퍼입구: '호퍼입구',
  호퍼: '호퍼입구',
};

export function normalizeHeaterName(value: string): string {
  const key = normKey(value);
  if (!key) return '';
  if (HEATER_ALIASES[key]) return HEATER_ALIASES[key];
  const h = key.match(/^(?:h|heater|히터)([1-4])$/);
  if (h) return `히터${h[1]}`;
  if (key.includes('장노즐')) return '장노즐';
  if (key === '노즐' || key.includes('노즐')) return '노즐';
  if (key.includes('유온')) return '유온';
  if (key.includes('호퍼')) return '호퍼입구';
  return '';
}

function normalizeUsed(value: string, mode: 'heater' | 'hotrunner'): string {
  const key = normKey(value);
  if (!key) return '';
  if (/^(사용|yes|y|on|true|o|운전|가동|작동)$/.test(key)) return '사용';
  if (/^(미사용|tc\.?op|no|off|false|x|미가동|정지)$/.test(key)) {
    return mode === 'hotrunner' ? 'TC.Op' : '미사용';
  }
  return value;
}

function normalizeGateSelect(value: string): string {
  const key = value.trim().toUpperCase().replace(/\s+/g, '');
  if (!key) return '';
  if (key === 'NO' || key === 'N/A' || key === 'NONE') return 'No';
  const hasA = /^A|A$/.test(key) || key.includes('A');
  const hasB = key.includes('B');
  if (hasA && hasB) return '';
  if (hasA) return 'A';
  if (hasB) return 'B';
  return '';
}

function pickFields(
  values: Raw,
  fields: readonly string[],
  aliases: Record<string, string[]> = {},
  codeFields: readonly string[] = [],
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const field of fields) {
    const raw = findEntry(values, [field, ...(aliases[field] || [])]);
    const text = cleanText(raw, codeFields.includes(field));
    if (text) out[field] = text;
  }
  return out;
}

/** AI 원본 응답을 SheetPatch로 정규화한다. */
export function normalizePatch(raw: unknown, hotRunnerStarts: readonly number[] = [1]): SheetPatch {
  const patch: SheetPatch = {};
  if (!isRaw(raw)) return patch;

  const basicSource = findEntry(raw, ['basic', '기본정보', '기본']);
  if (isRaw(basicSource)) {
    const basic = pickFields(basicSource, BASIC_KEYS, {
      mold: ['금형', '금형데이터', 'moldData', 'mold_data'],
      totalCT: ['Total C/T', 'Total C/T(sec)', 'totalCycleTime', 'Cycle Time', 'Cycle Time(sec)', 'C/T', '전체 사이클 시간', '총 사이클 시간'],
      resin: ['수지', '수지선택'],
      color: ['색상', '수지 색상'],
      grade: ['등급', '수지 등급'],
      closeTime: ['형폐시간', '형폐 Close(sec)', 'Close(sec)', 'moldCloseTime'],
      injectTime: ['사출시간', '사출시간(sec)', 'Injection Time'],
      holdSwitch: ['보압전환', '보압선택', '보압선택방법'],
      holdSwitchPressure: ['보압절환압력', '보압전환압력', '보압절환 압력'],
      coolingTime: ['냉각시간', '냉각시간(sec)', 'Cooling Time'],
      ejectTime: ['취출시간', '취출(sec)', 'Eject(sec)', 'ejectionTime'],
      openTime: ['형개시간', '형개 Open(sec)', 'Open(sec)', 'moldOpenTime'],
      cushion: ['쿠션', '쿠션기준위치', '쿠션위치'],
    }, ['color', 'grade']);
    if (Object.keys(basic).length) patch.basic = basic;
  }

  const injectSource = findEntry(raw, ['inject', 'injection', '사출']);
  if (injectSource) {
    const rows: Record<string, Record<string, string>> = {};
    for (const entry of toEntries(injectSource)) {
      const index = rowNumber(entry.key, 5);
      if (!index) continue;
      const values = pickFields(entry.values, ['speed', 'pressure', 'distance', 'volume', 'weight', 'resinPressure'], {
        speed: ['속도'],
        pressure: ['압력'],
        distance: ['거리'],
        volume: ['체적'],
        weight: ['중량'],
        resinPressure: ['수지압력'],
      });
      if (Object.keys(values).length) rows[`${index}차`] = values;
    }
    if (Object.keys(rows).length) patch.inject = rows;
  }

  const holdSource = findEntry(raw, ['hold', 'holding', '보압']);
  if (holdSource) {
    const rows: Record<string, Record<string, string>> = {};
    for (const entry of toEntries(holdSource)) {
      const index = rowNumber(entry.key, 3);
      if (!index) continue;
      const values = pickFields(entry.values, ['speed', 'pressure', 'time', 'resinPressure'], {
        speed: ['속도'],
        pressure: ['압력'],
        time: ['시간'],
        resinPressure: ['수지압력'],
      });
      if (Object.keys(values).length) rows[`${index}차`] = values;
    }
    if (Object.keys(rows).length) patch.hold = rows;
  }

  const meteringSource = findEntry(raw, ['metering', '계량']);
  if (isRaw(meteringSource)) {
    const metering: NonNullable<SheetPatch['metering']> = {};

    for (const key of ['forceRetract1', 'forceRetract2'] as const) {
      const order = key === 'forceRetract1' ? '1' : '2';
      const source = findEntry(meteringSource, [key, `강제후퇴${order}`, `강제후퇴 ${order}`]);
      if (isRaw(source)) {
        const speed = cleanText(findEntry(source, ['speed', '속도']));
        const distance = cleanText(findEntry(source, ['distance', '거리']));
        const value = speed || distance;
        if (value) metering[key] = value;
      } else {
        const value = cleanText(source);
        if (value) metering[key] = value;
      }
    }

    const rowsSource = findEntry(meteringSource, ['rows', '계량', '계량표']);
    if (rowsSource) {
      const rows: Record<string, Record<string, string>> = {};
      for (const entry of toEntries(rowsSource)) {
        const index = rowNumber(entry.key, 4);
        if (!index) continue;
        const values = pickFields(entry.values, ['speed', 'distance', 'backPressure', 'volume', 'weight'], {
          speed: ['속도'],
          distance: ['거리'],
          backPressure: ['배압', '배압력'],
          volume: ['체적'],
          weight: ['중량'],
        });
        if (Object.keys(values).length) rows[`${index}차`] = values;
      }
      if (Object.keys(rows).length) metering.rows = rows;
    }

    const screwRpm = cleanText(findEntry(meteringSource, ['screwRpm', 'screw_rpm', '스크류회전수', '회전수']));
    if (screwRpm) metering.screwRpm = screwRpm;
    for (const [key, aliases] of [
      ['param1', ['param1', '계량감시시간']],
      ['param2', ['param2', '계량지연시간']],
      ['param3', ['param3', '강제후퇴지연시간']],
    ] as const) {
      const value = cleanText(findEntry(meteringSource, [...aliases]));
      if (value) metering[key] = value;
    }

    if (Object.keys(metering).length) patch.metering = metering;
  }

  const heaterSource = findEntry(raw, ['heaters', 'heater', '히터', '히터온도']);
  if (heaterSource) {
    const rows: Record<string, Record<string, string>> = {};
    for (const entry of toEntries(heaterSource)) {
      const name = normalizeHeaterName(entry.key || cleanText(findEntry(entry.values, ['name', '존', '이름'])));
      if (!name) continue;
      const values = pickFields(entry.values, ['used', 'currentTemp', 'setTemp', 'deviation'], {
        used: ['사용', '사용여부'],
        currentTemp: ['현재온도', '현재'],
        setTemp: ['설정온도', '설정'],
        deviation: ['오차', '편차'],
      });
      if (values.used) values.used = normalizeUsed(values.used, 'heater');
      else delete values.used;
      if (Object.keys(values).length) rows[name] = values;
    }
    if (Object.keys(rows).length) patch.heaters = rows;
  }

  const gateSource = findEntry(raw, ['gates', 'gate', '사출게이트', '게이트']);
  if (gateSource) {
    const rows: Record<string, Record<string, string>> = {};
    for (const entry of toEntries(gateSource)) {
      const index = rowNumber(entry.key, 16);
      if (!index) continue;
      const values = pickFields(entry.values, ['select', 'delayTime', 'actionTime'], {
        select: ['사용선택', '선택'],
        delayTime: ['지연시간'],
        actionTime: ['동작시간'],
      });
      if (values.select !== undefined) {
        const select = normalizeGateSelect(values.select);
        if (select) values.select = select;
        else delete values.select;
      }
      if (Object.keys(values).length) rows[`${index}번`] = values;
    }
    if (Object.keys(rows).length) patch.gates = rows;
  }

  const hotSource = findEntry(raw, ['hotRunner', 'hot_runner', 'hotrunner', '핫러너', '핫런너']);
  if (hotSource) {
    const rows: Record<string, Record<string, string>> = {};
    const commonStart = hotRunnerStarts.every((start) => start === hotRunnerStarts[0]) ? hotRunnerStarts[0] : undefined;
    for (const entry of toEntries(hotSource)) {
      const photoIndex = Number(findEntry(entry.values, ['photoIndex', 'photo_index', '사진번호']));
      const start = hotRunnerStarts[photoIndex - 1] ?? commonStart;
      const maxZone = start === HOT_RUNNER_STARTS[2] ? start + HOT_RUNNER_ZONES_PER_CONTROLLER - 1 : HOT_RUNNER_STARTS[2] - 1;
      const index = rowNumber(entry.key, maxZone);
      if (!index) continue;
      // 서로 다른 시작 존이 섞이면 출처가 없는 상대 번호는 어느 컨트롤러인지 알 수 없다.
      if (index <= HOT_RUNNER_ZONES_PER_CONTROLLER && start === undefined) continue;
      const zone = index <= HOT_RUNNER_ZONES_PER_CONTROLLER ? index + (start ?? 1) - 1 : index;
      const values = pickFields(entry.values, ['used', 'setTemp', 'currentTemp', 'output', 'current'], {
        used: ['사용', '사용여부', '상태'],
        setTemp: ['설정온도', '설정'],
        currentTemp: ['현재온도', '현재'],
        output: ['출력', '출력률'],
        current: ['전류'],
      });
      if (values.used) {
        const used = normalizeUsed(values.used, 'hotrunner');
        if (used) values.used = used;
        else delete values.used;
      }
      if (!values.used) {
        const active = Number(values.output || 0) > 0 || Number(values.current || 0) > 0;
        if (active) values.used = '사용';
      }
      if (Object.keys(values).length) {
        const key = String(zone).padStart(3, '0');
        rows[key] = { ...rows[key], ...values };
      }
    }
    if (Object.keys(rows).length) patch.hotRunner = rows;
  }

  return patch;
}

/** 응답 문자열에서 JSON 본문만 꺼내 파싱한다(코드펜스·군더더기·마지막 콤마 허용). */
export function parseSheetResponse(text: string, hotRunnerStarts?: readonly number[]): SheetPatch {
  let cleaned = text.trim();
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error('AI 응답에서 조건표 데이터를 찾지 못했습니다');
  const body = cleaned.slice(start, end + 1);
  const candidates = [body, body.replace(/,\s*([}\]])/g, '$1')];
  for (const candidate of candidates) {
    try {
      const parsed: unknown = JSON.parse(candidate);
      const patch = normalizePatch(parsed, hotRunnerStarts);
      if (Object.keys(patch).length === 0) throw new Error('AI가 조건값을 읽지 못했습니다');
      return patch;
    } catch (error) {
      if (error instanceof Error && error.message === 'AI가 조건값을 읽지 못했습니다') throw error;
    }
  }
  throw new Error('AI 응답 형식이 올바르지 않습니다');
}

export function resizeDataUrl(dataUrl: string, maxEdge: number, quality: number): Promise<string> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => {
      const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
      if (scale === 1 && dataUrl.length < 900_000) {
        resolve(dataUrl);
        return;
      }
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      const context = canvas.getContext('2d');
      if (!context) {
        resolve(dataUrl);
        return;
      }
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    image.onerror = () => resolve(dataUrl);
    image.src = dataUrl;
  });
}

async function preparePhoto(photo: SheetPhoto, index: number, withTag: boolean, maxEdge = MAX_IMAGE_EDGE): Promise<PreparedPhoto> {
  const original = photo.dataUrl;
  const resized = await resizeDataUrl(original, maxEdge, 0.82);
  const mimeMatch = resized.match(/^data:([^;]+);base64,/);
  const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const hotRunnerStart = HOT_RUNNER_STARTS.find((start) => start === photo.hotRunnerStart) ?? 1;
  const tag = withTag ? ` · 구분: ${photo.tag}` : '';
  return {
    label: `[사진 ${index + 1}${tag} · 핫러너 시작 존: ${hotRunnerStart}~]`,
    hotRunnerStart,
    mimeType,
    base64: resized.split(',')[1] || '',
    dataUrl: resized,
  };
}

function friendlyHttpError(status: number): string {
  if (status === 400 || status === 401 || status === 403) {
    return `AI 키가 올바르지 않거나 권한이 없습니다 (${status}). 설정에서 키를 확인해 주세요`;
  }
  if (status === 404) return `AI 모델을 찾을 수 없습니다 (${status}). 잠시 뒤 다시 시도하거나 설정에서 다른 AI 제공업체로 바꿔 보세요`;
  if (status === 413) return '사진 용량이 너무 큽니다. 사진 수를 줄여 다시 시도해 주세요';
  if (status === 429) return 'AI 사용량 한도를 넘었습니다. 잠시 뒤 다시 시도해 주세요';
  if (status >= 500) return 'AI 서버가 응답하지 않습니다. 잠시 뒤 다시 시도해 주세요';
  return `AI 분석 요청에 실패했습니다 (${status})`;
}

async function callGemini(photos: PreparedPhoto[], key: string, prompt = PROMPT, timeout = REQUEST_TIMEOUT_MS): Promise<string> {
  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  for (const photo of photos) {
    parts.push({ text: photo.label });
    parts.push({ inlineData: { mimeType: photo.mimeType, data: photo.base64 } });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(key)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts }],
          generationConfig: {
            responseMimeType: 'application/json',
            maxOutputTokens: GEMINI_MAX_OUTPUT_TOKENS,
          },
        }),
        signal: controller.signal,
      }
    );
    if (!response.ok) throw new Error(friendlyHttpError(response.status));
    const data: unknown = await response.json();
    const payload = data as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
      promptFeedback?: { blockReason?: string };
    };
    if (payload.promptFeedback?.blockReason) {
      throw new Error('사진이 AI 안전 정책에 걸려 분석하지 못했습니다. 다른 사진으로 시도해 주세요');
    }
    const candidate = payload.candidates?.[0];
    const text = (candidate?.content?.parts || []).map((part) => part.text || '').join('');
    if (!text.trim()) {
      if (candidate?.finishReason === 'MAX_TOKENS') {
        throw new Error('AI 응답이 길이 제한에 걸렸습니다. 사진 수를 줄여 다시 시도해 주세요');
      }
      throw new Error('AI가 사진에서 조건값을 읽지 못했습니다. 화면이 선명한지 확인해 주세요');
    }
    return text;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('AI 분석이 시간을 넘겼습니다. 사진 수를 줄여 다시 시도해 주세요');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function callOpenAi(photos: PreparedPhoto[], key: string, prompt = PROMPT, timeout = REQUEST_TIMEOUT_MS): Promise<string> {
  const content: Array<Record<string, unknown>> = [{ type: 'text', text: prompt }];
  for (const photo of photos) {
    content.push({ type: 'text', text: photo.label });
    content.push({ type: 'image_url', image_url: { url: photo.dataUrl, detail: 'high' } });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        temperature: 0.1,
        response_format: { type: 'json_object' },
        messages: [{ role: 'user', content }],
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(friendlyHttpError(response.status));
    const data: unknown = await response.json();
    const text = (data as { choices?: Array<{ message?: { content?: string } }> }).choices?.[0]?.message?.content || '';
    if (!text.trim()) throw new Error('AI가 사진에서 조건값을 읽지 못했습니다. 화면이 선명한지 확인해 주세요');
    return text;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error('AI 분석이 시간을 넘겼습니다. 사진 수를 줄여 다시 시도해 주세요');
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

export async function classifySheetPhotos(photos: SheetPhoto[], { key, provider }: ExtractionOptions) {
  const prepared = await Promise.all(photos.map(async (photo, index) => ({
    ...await preparePhoto(photo, index, false, 960),
    label: `[사진 ${index + 1}]`,
  })));
  const callProvider = provider === 'openai' ? callOpenAi : callGemini;
  const text = await callProvider(prepared, key, CLASSIFY_PROMPT, CLASSIFY_TIMEOUT_MS);
  const parsed: unknown = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/, '').trim());
  const tags = new Map<string, SheetPhotoTag>();
  if (!isRaw(parsed) || !Array.isArray(parsed.photos)) return tags;

  for (const entry of parsed.photos) {
    if (!isRaw(entry)) continue;
    const photo = photos[Number(entry.photoIndex) - 1];
    const tag = SHEET_PHOTO_TAGS.find((candidate) => candidate === entry.tag);
    if (photo && tag) tags.set(photo.id, tag);
  }
  return tags;
}

/** 사진 여러 장을 한 번에 분석해 조건표 패치를 만든다. */
export async function extractSheetFromPhotos(
  photos: SheetPhoto[],
  options: ExtractionOptions
): Promise<ExtractionResult> {
  if (!options.key) {
    throw new Error('Vision AI 키가 없습니다. 설정에서 Gemini 또는 OpenAI 키를 먼저 저장해 주세요');
  }
  const usable = photos.filter((photo) => photo.dataUrl.startsWith('data:image/'));
  if (usable.length === 0) {
    throw new Error('분석할 사진이 없습니다. 사출기 화면을 찍거나 불러와 주세요');
  }
  // '사출'은 기본값이므로 모든 사진이 이 구분일 때는 화면 제목으로 판단한다.
  const useTags = usable.some((photo) => photo.tag !== '사출');
  const prepared = await Promise.all(
    usable.map((photo, index) => preparePhoto(photo, index, useTags))
  );
  const text = options.provider === 'openai'
    ? await callOpenAi(prepared, options.key)
    : await callGemini(prepared, options.key);
  const patch = parseSheetResponse(text, prepared.map((photo) => photo.hotRunnerStart));
  return { patch, provider: options.provider, photoCount: prepared.length };
}
