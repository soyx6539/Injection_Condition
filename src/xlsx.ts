import JSZip from 'jszip';
import type { InjectionSheet, NamePlateInfo } from './types';
import { calculateCycleTime, parseCycleSeconds } from './cycleTime';

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const SHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE_RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

<<<<<<< HEAD
const CELL_STYLES = {
  plain: { font: 0, fill: 0, border: 0, align: 'left', format: 0 },
  title: { font: 1, fill: 0, border: 1, align: 'left', format: 0 },
  section: { font: 2, fill: 2, border: 1, align: 'left', format: 0 },
  label: { font: 3, fill: 3, border: 0, align: 'left', format: 0 },
  field: { font: 0, fill: 3, border: 1, align: 'left', format: 0 },
  header: { font: 2, fill: 4, border: 1, align: 'center', format: 0 },
  body: { font: 0, fill: 0, border: 1, align: 'center', format: 0 },
  stripe: { font: 0, fill: 3, border: 1, align: 'center', format: 0 },
  time: { font: 0, fill: 3, border: 1, align: 'center', format: 164 },
  missingTime: { font: 0, fill: 5, border: 1, align: 'center', format: 164 },
  totalTime: { font: 4, fill: 4, border: 1, align: 'left', format: 164 },
  rpm: { font: 0, fill: 3, border: 1, align: 'left', format: 165 },
} as const;

export interface WorkbookCell {
  value: string | number;
  span?: number;
  style?: keyof typeof CELL_STYLES;
  options?: readonly string[];
}

export interface WorkbookRow {
  cells: WorkbookCell[];
  height?: number;
}

export interface WorkbookSheet {
  name: string;
  rows: WorkbookRow[];
  columnWidths: number[];
  showGridLines?: boolean;
=======
/** 화면(SheetView)의 4~5열 표를 모두 담을 수 있는 12칸 그리드. 표는 열을 합쳐 쓴다. */
const COLUMN_COUNT = 12;
const COLUMN_WIDTH = 7.2;
const FONT_NAME = '맑은 고딕';

const C = {
  titleNavy: '#1E40AF',
  titleBlue: '#2563EB',
  headerText: '#1E3A8A',
  sectionFill: '#EFF6FF',
  tableHeadFill: '#E2E8F0',
  altFill: '#F4F7FB',
  labelFill: '#F8FAFC',
  border: '#CBD5E1',
  rule: '#94A3B8',
  body: '#1E293B',
  muted: '#475569',
  accent: '#1D4ED8',
  faint: '#94A3B8',
  note: '#64748B',
} as const;

type Align = 'left' | 'center' | 'right';
type BorderKind = 'none' | 'thin' | 'section';

interface CellStyle {
  bold?: boolean;
  size?: number;
  color?: string;
  fill?: string;
  border?: BorderKind;
  align?: Align;
  indent?: number;
  numFmt?: string;
}

interface FontSpec {
  bold: boolean;
  size: number;
  color: string;
}

interface XfSpec {
  fontId: number;
  fillId: number;
  borderId: number;
  align: Align;
  indent: number;
  numFmtId: number;
}

function argb(hex: string) {
  return `FF${hex.replace('#', '').toUpperCase()}`;
>>>>>>> d791911325aee079e4e4fdc10a5204de420032fb
}

function escapeCellText(value: string) {
  return value
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/_x[\da-f]{4}_/gi, (match) => `_x005F${match}`)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\r/g, '&#13;');
}

function columnName(index: number) {
  let name = '';
  for (let n = index; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

<<<<<<< HEAD
function workbookStyles() {
  const fonts = [
    [10, '1E293B', false], [14, '1E293B', true], [10, '1E293B', true],
    [10, '475569', true], [13, '1E293B', true],
  ] as const;
  const colors = ['EEF3F9', 'F4F7FB', 'E3EAF3', 'FCE7F3'];
  return `${XML_HEADER}
<styleSheet xmlns="${SHEET_NS}">
  <numFmts count="2"><numFmt numFmtId="164" formatCode="0.0"/><numFmt numFmtId="165" formatCode="0.##########&quot; rpm&quot;"/></numFmts>
  <fonts count="${fonts.length}">${fonts.map(([size, color, bold]) => `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><color rgb="FF${color}"/><name val="Malgun Gothic"/></font>`).join('')}</fonts>
  <fills count="${colors.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${colors.map((color) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${color}"/><bgColor indexed="64"/></patternFill></fill>`).join('')}</fills>
  <borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FFC9D5E4"/></bottom><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="${Object.keys(CELL_STYLES).length}">${Object.values(CELL_STYLES).map(({ font, fill, border, align, format }) => (
    `<xf numFmtId="${format}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${align}" vertical="center" wrapText="1"/></xf>`
  )).join('')}</cellXfs>
  <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;
}

function worksheetXml({ rows, columnWidths, showGridLines = true }: WorkbookSheet) {
  const merges: string[] = [];
  const validations = new Map<string, string[]>();
  const styleNames = Object.keys(CELL_STYLES);
  const sheetData = rows.map(({ cells, height }, index) => {
    const rowNumber = index + 1;
    let column = 0;
    const rowCells = cells.map(({ value, span = 1, style = 'plain', options }) => {
      const address = `${columnName(column)}${rowNumber}`;
      const range = span > 1 ? `${address}:${columnName(column + span - 1)}${rowNumber}` : address;
      if (span > 1) merges.push(range);
      if (options?.length) {
        const list = options.join(',');
        const ranges = validations.get(list) ?? [];
        ranges.push(range);
        validations.set(list, ranges);
      }
      const styleIndex = styleNames.indexOf(style);
      const attributes = `r="${address}"${styleIndex ? ` s="${styleIndex}"` : ''}`;
      const covered = Array.from({ length: span - 1 }, (_, offset) => (
        styleIndex ? `<c r="${columnName(column + offset + 1)}${rowNumber}" s="${styleIndex}"/>` : ''
      )).join('');
      column += span;
      if (value === '') return (styleIndex ? `<c ${attributes}/>` : '') + covered;
      const cell = typeof value === 'number'
        ? `<c ${attributes}><v>${value}</v></c>`
        : `<c ${attributes} t="inlineStr"><is><t xml:space="preserve">${escapeCellText(value)}</t></is></c>`;
      return cell + covered;
    }).join('');
    return `<row r="${rowNumber}"${height ? ` ht="${height}" customHeight="1"` : ''}>${rowCells}</row>`;
  }).join('');

  return `${XML_HEADER}
<worksheet xmlns="${SHEET_NS}">
  <sheetViews><sheetView workbookViewId="0" showGridLines="${showGridLines ? 1 : 0}"/></sheetViews>
  <cols>${columnWidths.map((width, index) => `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`).join('')}</cols>
  <sheetData>${sheetData}</sheetData>
  ${merges.length ? `<mergeCells count="${merges.length}">${merges.map((range) => `<mergeCell ref="${range}"/>`).join('')}</mergeCells>` : ''}
  ${validations.size ? `<dataValidations count="${validations.size}">${Array.from(validations, ([list, ranges]) => (
    `<dataValidation type="list" allowBlank="1" sqref="${ranges.join(' ')}"><formula1>"${escapeCellText(list)}"</formula1></dataValidation>`
  )).join('')}</dataValidations>` : ''}
</worksheet>`;
}

export async function createSheetWorkbook(sheets: WorkbookSheet[]): Promise<Blob> {
=======
/** 스타일 조각(글꼴·채우기·테두리·표시형식)을 모아 styles.xml의 cellXfs 로 만든다. */
class Styles {
  fonts: FontSpec[] = [];
  fills: string[] = ['none', 'gray125'];
  borders: BorderKind[] = ['none'];
  numFmts: string[] = [];
  xfs: XfSpec[] = [];

  private fontKeys = new Map<string, number>();
  private fillKeys = new Map<string, number>([['none', 0], ['gray125', 1]]);
  private borderKeys = new Map<string, number>([['none', 0]]);
  private numFmtKeys = new Map<string, number>();
  private xfKeys = new Map<string, number>();

  constructor() {
    this.fontId({ bold: false, size: 11, color: '#000000' });
  }

  fontId(spec: FontSpec) {
    const key = `${spec.bold ? 1 : 0}|${spec.size}|${spec.color}`;
    const found = this.fontKeys.get(key);
    if (found !== undefined) return found;
    const id = this.fonts.length;
    this.fonts.push(spec);
    this.fontKeys.set(key, id);
    return id;
  }

  fillId(color?: string) {
    if (!color) return 0;
    const key = color.toUpperCase();
    const found = this.fillKeys.get(key);
    if (found !== undefined) return found;
    const id = this.fills.length;
    this.fills.push(key);
    this.fillKeys.set(key, id);
    return id;
  }

  borderId(kind: BorderKind = 'none') {
    const found = this.borderKeys.get(kind);
    if (found !== undefined) return found;
    const id = this.borders.length;
    this.borders.push(kind);
    this.borderKeys.set(kind, id);
    return id;
  }

  numFmtId(code?: string) {
    if (!code) return 0;
    const found = this.numFmtKeys.get(code);
    if (found !== undefined) return found;
    const id = 164 + this.numFmts.length;
    this.numFmts.push(code);
    this.numFmtKeys.set(code, id);
    return id;
  }

  xfIndex(style: CellStyle) {
    const align = style.align ?? 'center';
    const indent = style.indent ?? 0;
    const font = this.fontId({ bold: style.bold ?? false, size: style.size ?? 9, color: style.color ?? C.body });
    const fill = this.fillId(style.fill);
    const border = this.borderId(style.border);
    const numFmt = this.numFmtId(style.numFmt);
    const key = `${font}|${fill}|${border}|${align}|${indent}|${numFmt}`;
    const found = this.xfKeys.get(key);
    if (found !== undefined) return found;
    const id = this.xfs.length;
    this.xfs.push({ fontId: font, fillId: fill, borderId: border, align, indent, numFmtId: numFmt });
    this.xfKeys.set(key, id);
    return id;
  }
}

interface GridCell {
  value?: string | number;
  style: CellStyle;
}

interface GridRow {
  height: number;
  cells: (GridCell | undefined)[];
}

interface CellSpec {
  span: number;
  value?: string | number;
  style: CellStyle;
}

class SheetGrid {
  rows: GridRow[] = [];
  merges: string[] = [];
  /** 섹션 제목이 놓인 행 번호(1부터). 페이지가 넘어갈 때 표가 중간에서 잘리지 않도록 끊는 지점 후보. */
  sectionRows: number[] = [];

  addRow(height = 17) {
    this.rows.push({ height, cells: new Array(COLUMN_COUNT) });
    return this.rows.length;
  }

  put(rowIndex: number, startCol: number, span: number, value: string | number | undefined, style: CellStyle) {
    const row = this.rows[rowIndex - 1];
    for (let i = 0; i < span; i += 1) row.cells[startCol - 1 + i] = { style };
    row.cells[startCol - 1]!.value = value;
    if (span > 1) {
      this.merges.push(`${columnName(startCol)}${rowIndex}:${columnName(startCol + span - 1)}${rowIndex}`);
    }
  }

  putCells(rowIndex: number, startCol: number, cells: CellSpec[]) {
    let col = startCol;
    for (const cell of cells) {
      this.put(rowIndex, col, cell.span, cell.value, cell.style);
      col += cell.span;
    }
  }
}

/* ─────────────────────────── 화면과 같은 스타일 ─────────────────────────── */

const STYLE = {
  title: { bold: true, size: 15, color: '#FFFFFF', fill: C.titleNavy, align: 'left', indent: 1 } as CellStyle,
  titleMark: { bold: true, size: 9, color: '#DBEAFE', fill: C.titleNavy, align: 'right', indent: 1 } as CellStyle,
  model: { bold: true, size: 13, color: '#FFFFFF', fill: C.titleBlue, align: 'left', indent: 1 } as CellStyle,
  stage: { bold: true, size: 12, color: '#FFFFFF', fill: C.titleBlue, align: 'right', indent: 1 } as CellStyle,
  meta: { size: 9, color: C.headerText, fill: C.sectionFill, align: 'left', indent: 1 } as CellStyle,
  metaRight: { size: 9, color: C.headerText, fill: C.sectionFill, align: 'right', indent: 1 } as CellStyle,
  section: { bold: true, size: 10.5, color: C.headerText, fill: C.sectionFill, border: 'section', align: 'left', indent: 1 } as CellStyle,
  th: { bold: true, size: 9, color: C.body, fill: C.tableHeadFill, border: 'thin', align: 'center' } as CellStyle,
  label: { bold: true, size: 9, color: C.muted, fill: C.labelFill, border: 'thin', align: 'left', indent: 1 } as CellStyle,
  value: { size: 9, color: C.body, fill: '#FFFFFF', border: 'thin', align: 'center' } as CellStyle,
  valueAlt: { size: 9, color: C.body, fill: C.altFill, border: 'thin', align: 'center' } as CellStyle,
  key: { bold: true, size: 9, color: C.accent, fill: '#FFFFFF', border: 'thin', align: 'center' } as CellStyle,
  keyAlt: { bold: true, size: 9, color: C.accent, fill: C.altFill, border: 'thin', align: 'center' } as CellStyle,
  item: { bold: true, size: 9, color: C.body, fill: '#FFFFFF', border: 'thin', align: 'center' } as CellStyle,
  itemAlt: { bold: true, size: 9, color: C.body, fill: C.altFill, border: 'thin', align: 'center' } as CellStyle,
  note: { size: 8, color: C.note, align: 'right', indent: 1 } as CellStyle,
};

/* ─────────────────────────────── 데이터 다듬기 ─────────────────────────────── */

const secondsFormat = new Intl.NumberFormat('en-US', {
  useGrouping: false,
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function formatSeconds(text: string) {
  const seconds = parseCycleSeconds(text);
  return seconds === undefined ? text.trim() : secondsFormat.format(seconds);
}

function gateMode(value: string) {
  const mode = value.trim().toUpperCase().replace(/\s*TYPE$/, '');
  return ['A', 'B', 'C'].includes(mode) ? mode : '';
}

function gateStatus(value: string, delayTime: string, actionTime: string) {
  if (gateMode(value)) return '사용 중';
  const hasZeroTime = [delayTime, actionTime].some((time) => time.trim() !== '' && Number(time) === 0);
  return hasZeroTime ? '미사용' : '—';
}

/** 숫자로 넣어 엑셀에서 계산할 수 있게 하되, 화면과 같은 소수 자릿수로 보이게 표시형식을 맞춘다. */
function numericCell(text: string): { value: number; numFmt?: string } | null {
  const trimmed = text.trim();
  if (!/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(trimmed)) return null;
  if (trimmed.replace(/\D/g, '').length > 15) return null;
  const decimals = trimmed.split('.')[1]?.length ?? 0;
  if (decimals > 6) return null;
  return { value: Number(trimmed), numFmt: decimals ? `0.${'0'.repeat(decimals)}` : undefined };
}

function putValue(grid: SheetGrid, row: number, col: number, span: number, text: string | undefined, style: CellStyle) {
  const trimmed = (text ?? '').trim();
  if (!trimmed) {
    grid.put(row, col, span, '—', { ...style, color: C.faint });
    return;
  }
  const numeric = numericCell(trimmed);
  if (numeric) {
    grid.put(row, col, span, numeric.value, { ...style, numFmt: numeric.numFmt });
    return;
  }
  grid.put(row, col, span, trimmed, style);
}

function dateLabel(date: Date) {
  const parts = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const pick = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')}`;
}

/* ─────────────────────────────── 레이아웃 조립 ─────────────────────────────── */

interface ColumnPlan {
  label: string;
  span: number;
}

function addSpacer(grid: SheetGrid) {
  grid.addRow(6);
}

function addSectionTitle(grid: SheetGrid, title: string) {
  const row = grid.addRow(19);
  grid.put(row, 1, COLUMN_COUNT, title, STYLE.section);
  grid.sectionRows.push(row);
}

function addTableHead(grid: SheetGrid, columns: ColumnPlan[]) {
  const row = grid.addRow(18);
  grid.putCells(row, 1, columns.map((column) => ({ span: column.span, value: column.label, style: STYLE.th })));
}

function addTableRow(
  grid: SheetGrid,
  columns: ColumnPlan[],
  values: (string | undefined)[],
  options: { alt: boolean; keyColumn?: boolean },
) {
  const row = grid.addRow(17);
  const { alt } = options;
  values.forEach((value, index) => {
    const column = columns[index];
    if (!column) return;
    const isKey = index === 0 && options.keyColumn !== false;
    const style = isKey ? (alt ? STYLE.keyAlt : STYLE.key) : (alt ? STYLE.valueAlt : STYLE.value);
    const col = columns.slice(0, index).reduce((sum, item) => sum + item.span, 0) + 1;
    putValue(grid, row, col, column.span, value, style);
  });
}

const INJECT_COLUMNS: ColumnPlan[] = [
  { label: '차수', span: 3 },
  { label: '속도(%)', span: 3 },
  { label: '압력(bar)', span: 3 },
  { label: '거리(mm)', span: 3 },
];

const HOLD_COLUMNS: ColumnPlan[] = [
  { label: '차수', span: 3 },
  { label: '속도(%)', span: 3 },
  { label: '압력(bar)', span: 3 },
  { label: '시간(sec)', span: 3 },
];

const METERING_COLUMNS: ColumnPlan[] = [
  { label: '차수', span: 3 },
  { label: '속도(%)', span: 3 },
  { label: '거리(mm)', span: 3 },
  { label: '배압(bar)', span: 3 },
];

const HEATER_COLUMNS: ColumnPlan[] = [
  { label: '구분', span: 2 },
  { label: '사용', span: 2 },
  { label: '현재온도', span: 3 },
  { label: '설정온도', span: 3 },
  { label: '오차', span: 2 },
];

const GATE_COLUMNS: ColumnPlan[] = [
  { label: '번호', span: 2 },
  { label: '사용 여부', span: 2 },
  { label: 'Mode', span: 2 },
  { label: '지연시간(sec)', span: 3 },
  { label: '동작시간(sec)', span: 3 },
];

/** 라벨-값 세 쌍을 한 줄에 놓는 기본정보/사이클타임 카드. */
function addPairs(grid: SheetGrid, pairs: [string, string | undefined][], options: { alt?: boolean } = {}) {
  const row = grid.addRow(18);
  const { alt = false } = options;
  let col = 1;
  pairs.forEach(([label, value]) => {
    grid.put(row, col, 2, label, { ...STYLE.label, ...(alt ? { fill: '#F1F5F9' } : {}) });
    putValue(grid, row, col + 2, 2, value, alt ? STYLE.valueAlt : STYLE.value);
    col += 4;
  });
}

function addHotRunner(grid: SheetGrid, sheet: InjectionSheet) {
  const zones = sheet.hotRunner;
  if (!zones.length) return;
  const perBlock = 12;
  const blockCount = Math.ceil(zones.length / perBlock);
  const usedCount = zones.filter((zone) => zone.used.v.trim() === '사용').length;

  addSpacer(grid);
  addSectionTitle(grid, `핫러너 (${zones.length}존 · 사용 ${usedCount}존)`);

  // 화면과 같이 12존씩 두 블록을 좌우에 놓는다. 25존 이상이면 같은 2단 그리드를 이어 붙인다.
  for (let pair = 0; pair < blockCount; pair += 2) {
    const headCells: CellSpec[] = [
      { span: 2, value: '존', style: STYLE.th },
      { span: 2, value: '사용', style: STYLE.th },
      { span: 2, value: '설정온도', style: STYLE.th },
    ];
    if (pair + 1 < blockCount) {
      headCells.push(
        { span: 2, value: '존', style: STYLE.th },
        { span: 2, value: '사용', style: STYLE.th },
        { span: 2, value: '설정온도', style: STYLE.th },
      );
    }
    const head = grid.addRow(18);
    grid.putCells(head, 1, headCells);
    // 두 블록 묶음마다 머리글을 다시 반복하므로, 쪽이 넘어갈 때 이 머리글 앞에서 끊으면 표가 깨지지 않는다.
    grid.sectionRows.push(head);

    for (let offset = 0; offset < perBlock; offset += 1) {
      const leftIndex = pair * perBlock + offset;
      const rightIndex = pair + 1 < blockCount ? (pair + 1) * perBlock + offset : -1;
      if (leftIndex >= zones.length && rightIndex >= zones.length) break;
      const row = grid.addRow(17);
      const alt = offset % 2 === 1;
      if (leftIndex < zones.length) {
        const zone = zones[leftIndex];
        putValue(grid, row, 1, 2, String(Number(zone.no)), alt ? STYLE.keyAlt : STYLE.key);
        putValue(grid, row, 3, 2, zone.used.v, alt ? STYLE.valueAlt : STYLE.value);
        putValue(grid, row, 5, 2, zone.setTemp.v, alt ? STYLE.valueAlt : STYLE.value);
      }
      if (rightIndex >= 0 && rightIndex < zones.length) {
        const zone = zones[rightIndex];
        putValue(grid, row, 7, 2, String(Number(zone.no)), alt ? STYLE.keyAlt : STYLE.key);
        putValue(grid, row, 9, 2, zone.used.v, alt ? STYLE.valueAlt : STYLE.value);
        putValue(grid, row, 11, 2, zone.setTemp.v, alt ? STYLE.valueAlt : STYLE.value);
      }
    }

    if (pair + 2 < blockCount) grid.addRow(6);
  }
}

function buildLayout(sheet: InjectionSheet, namePlate: NamePlateInfo, tryStage: string, date: Date) {
  const grid = new SheetGrid();
  const { basic } = sheet;
  const model = namePlate.modelName.trim() || basic.mold.v.trim() || '사출조건표';
  const resin = basic.resin.v.trim();
  const { holdSeconds } = calculateCycleTime(sheet);
  const holdOverride = basic.holdTimeOverride?.v.trim();
  const holdTime = holdOverride ? holdOverride : holdSeconds === undefined ? '' : String(holdSeconds);

  /* 상단 타이틀 배너 */
  const title = grid.addRow(30);
  grid.putCells(title, 1, [
    { span: 8, value: '사출조건표', style: STYLE.title },
    { span: 4, value: '사출조건 스냅', style: STYLE.titleMark },
  ]);

  const modelRow = grid.addRow(24);
  grid.putCells(modelRow, 1, [
    { span: 9, value: model, style: STYLE.model },
    { span: 3, value: tryStage, style: STYLE.stage },
  ]);

  const metaRow = grid.addRow(20);
  const meta = [
    `품명 ${namePlate.partName.trim() || '—'}`,
    `Code-No. ${namePlate.codeNo.trim() || basic.mold.v.trim() || '—'}`,
    `수지 ${resin || '—'}`,
  ].join('   ·   ');
  grid.putCells(metaRow, 1, [
    { span: 9, value: meta, style: STYLE.meta },
    { span: 3, value: dateLabel(date), style: STYLE.metaRight },
  ]);

  /* 기본정보 */
  addSpacer(grid);
  addSectionTitle(grid, '기본정보');
  addPairs(grid, [
    ['금형', basic.mold.v],
    ['Total C/T (sec)', (basic.totalCT ?? { v: '' }).v],
    ['수지', resin],
  ]);
  addPairs(grid, [
    ['Color', (basic.color ?? { v: '' }).v],
    ['Grade', (basic.grade ?? { v: '' }).v],
    ['트라이 차수', tryStage],
  ], { alt: true });

  /* Cycle Time */
  addSpacer(grid);
  addSectionTitle(grid, 'Cycle Time (sec)');
  addPairs(grid, [
    ['형폐', formatSeconds(basic.closeTime?.v ?? '')],
    ['사출', formatSeconds(basic.injectTime.v)],
    ['보압', formatSeconds(holdTime)],
  ]);
  addPairs(grid, [
    ['냉각', formatSeconds(basic.coolingTime.v)],
    ['형개', formatSeconds(basic.openTime?.v ?? '')],
    ['취출', formatSeconds(basic.ejectTime?.v ?? '')],
  ], { alt: true });
  addPairs(grid, [
    ['보압전환', basic.holdSwitch.v],
    ['절환압력 (bar)', basic.holdSwitchPressure.v],
    ['쿠션 위치 (mm)', basic.cushion.v],
  ]);

  /* 사출 */
  addSpacer(grid);
  addSectionTitle(grid, '사출 (1~5차)');
  addTableHead(grid, INJECT_COLUMNS);
  sheet.inject.forEach((row, index) => {
    addTableRow(grid, INJECT_COLUMNS, [row.stage, row.speed.v, row.pressure.v, row.distance.v], { alt: index % 2 === 1 });
  });

  /* 보압 */
  addSpacer(grid);
  addSectionTitle(grid, '보압 (1~3차)');
  addTableHead(grid, HOLD_COLUMNS);
  sheet.hold.forEach((row, index) => {
    addTableRow(grid, HOLD_COLUMNS, [row.stage, row.speed.v, row.pressure.v, row.time.v], { alt: index % 2 === 1 });
  });

  /* 계량 */
  addSpacer(grid);
  addSectionTitle(grid, '계량');
  addTableHead(grid, METERING_COLUMNS);
  sheet.metering.rows.forEach((row, index) => {
    addTableRow(grid, METERING_COLUMNS, [row.stage, row.speed.v, row.distance.v, row.backPressure.v], { alt: index % 2 === 1 });
  });
  const rpmRow = grid.addRow(17);
  const rpmValue = sheet.metering.screwRpm.v.trim();
  grid.put(rpmRow, 1, 3, '스크류 회전수', STYLE.label);
  putValue(grid, rpmRow, 4, 9, rpmValue ? `${rpmValue.replace(/\s*rpm$/i, '')} rpm` : '', STYLE.value);

  /* 히터 온도 */
  const heaters = sheet.heaters.filter((heater) => !['유온', '호퍼입구'].includes(heater.name.replace(/\s+/g, '')));
  if (heaters.length) {
    addSpacer(grid);
    addSectionTitle(grid, '히터 온도');
    addTableHead(grid, HEATER_COLUMNS);
    heaters.forEach((heater, index) => {
      addTableRow(
        grid,
        HEATER_COLUMNS,
        [heater.name, heater.used.v, heater.currentTemp.v, heater.setTemp.v, heater.deviation.v],
        { alt: index % 2 === 1 },
      );
    });
  }

  /* 사출게이트 */
  if (sheet.gates.length) {
    addSpacer(grid);
    addSectionTitle(grid, `사출게이트 (1~${sheet.gates.length}번)`);
    addTableHead(grid, GATE_COLUMNS);
    sheet.gates.forEach((gate, index) => {
      addTableRow(
        grid,
        GATE_COLUMNS,
        [
          gate.no,
          gateStatus(gate.select.v, gate.delayTime.v, gate.actionTime.v),
          gateMode(gate.select.v) || '—',
          gate.delayTime.v,
          gate.actionTime.v,
        ],
        { alt: index % 2 === 1 },
      );
    });
  }

  /* 핫러너 — 화면과 같이 12존씩 좌우 2단 */
  addHotRunner(grid, sheet);

  /* 꼬리말 */
  addSpacer(grid);
  const footer = grid.addRow(14);
  grid.put(footer, 1, COLUMN_COUNT, `${dateLabel(date)} · 사출조건 스냅`, STYLE.note);

  return grid;
}

/** A4 세로 한 장에 들어가는 높이(pt). 위·아래 여백 0.5in씩을 뺀 값에서 조금 여유를 둔다. */
const PAGE_HEIGHT = 750;

/**
 * 표가 페이지 경계에서 잘리지 않도록 섹션 경계에서 쪽을 나눈다.
 * 반환값은 '이 행 다음에 쪽 나누기' 하는 행 번호들.
 */
function computePageBreaks(rows: GridRow[], sectionRows: number[], pageHeight = PAGE_HEIGHT) {
  const breaks: number[] = [];
  let pageTop = 0; // 현재 쪽의 첫 행(0부터)
  let used = 0;

  // 섹션 하나가 한 쪽의 절반을 넘게 차지하면, 앞에서 끊어도 다음 쪽에 큰 빈칸만 남는다.
  // 그런 섹션은 끊지 않고 자연스럽게 나누어 흘려보낸다.
  const sectionHeights = new Map<number, number>();
  sectionRows.forEach((start, index) => {
    const end = sectionRows[index + 1] ?? rows.length + 1;
    const height = rows.slice(start - 1, end - 1).reduce((sum, row) => sum + row.height, 0);
    sectionHeights.set(start, height);
  });

  for (let index = 0; index < rows.length; index += 1) {
    const height = rows[index].height;
    if (used + height <= pageHeight || index === pageTop) {
      used += height;
      continue;
    }

    const sectionStart = [...sectionRows]
      .reverse()
      .find((row) => row > pageTop + 1 && row <= index + 1 && (sectionHeights.get(row) ?? 0) <= pageHeight * 0.55);
    const currentSection = [...sectionRows].reverse().find((row) => row <= index + 1);
    const currentTooTall = currentSection !== undefined && (sectionHeights.get(currentSection) ?? 0) > pageHeight * 0.55;
    if (sectionStart !== undefined && !currentTooTall) {
      breaks.push(sectionStart - 1);
      pageTop = sectionStart - 1;
    } else {
      breaks.push(index);
      pageTop = index;
    }
    used = rows.slice(pageTop, index + 1).reduce((sum, row) => sum + row.height, 0);
  }

  return breaks;
}

/* ─────────────────────────────── XML 직렬화 ─────────────────────────────── */

function stylesXml(styles: Styles) {
  const numFmts = styles.numFmts.length
    ? `<numFmts count="${styles.numFmts.length}">${styles.numFmts
      .map((code, index) => `<numFmt numFmtId="${164 + index}" formatCode="${code}"/>`)
      .join('')}</numFmts>`
    : '';

  const fonts = styles.fonts
    .map((font) => `<font>${font.bold ? '<b/>' : ''}<sz val="${font.size}"/><color rgb="${argb(font.color)}"/><name val="${FONT_NAME}"/><family val="2"/></font>`)
    .join('');

  const fills = styles.fills
    .map((fill) => {
      if (fill === 'none') return '<fill><patternFill patternType="none"/></fill>';
      if (fill === 'gray125') return '<fill><patternFill patternType="gray125"/></fill>';
      return `<fill><patternFill patternType="solid"><fgColor rgb="${argb(fill)}"/><bgColor indexed="64"/></patternFill></fill>`;
    })
    .join('');

  const borders = styles.borders
    .map((border) => {
      if (border === 'none') return '<border><left/><right/><top/><bottom/><diagonal/></border>';
      const side = (name: string, color: string) => `<${name} style="thin"><color rgb="${argb(color)}"/></${name}>`;
      if (border === 'section') {
        return `<border><left/><right/><top/>${side('bottom', C.rule)}<diagonal/></border>`;
      }
      return `<border>${side('left', C.border)}${side('right', C.border)}${side('top', C.border)}${side('bottom', C.border)}<diagonal/></border>`;
    })
    .join('');

  const cellXfs = styles.xfs
    .map((xf) => {
      const alignment = `<alignment horizontal="${xf.align}" vertical="center"${xf.indent ? ` indent="${xf.indent}"` : ''}/>`;
      const numberFormat = xf.numFmtId ? ' applyNumberFormat="1"' : '';
      return `<xf numFmtId="${xf.numFmtId}" fontId="${xf.fontId}" fillId="${xf.fillId}" borderId="${xf.borderId}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"${numberFormat}>${alignment}</xf>`;
    })
    .join('');

  return `${XML_HEADER}
<styleSheet xmlns="${SHEET_NS}">
${numFmts}
<fonts count="${styles.fonts.length}">${fonts}</fonts>
<fills count="${styles.fills.length}">${fills}</fills>
<borders count="${styles.borders.length}">${borders}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="${styles.xfs.length}">${cellXfs}</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
<dxfs count="0"/>
<tableStyles count="0" defaultTableStyle="TableStyleMedium9" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;
}

function worksheetXml(grid: SheetGrid, styles: Styles) {
  const rowsXml = grid.rows
    .map((row, rowIndex) => {
      const rowNumber = rowIndex + 1;
      const cells = row.cells
        .map((cell, colIndex) => {
          if (!cell) return '';
          const ref = `${columnName(colIndex + 1)}${rowNumber}`;
          const styleId = styles.xfIndex(cell.style);
          if (cell.value === undefined || cell.value === '') return `<c r="${ref}" s="${styleId}"/>`;
          if (typeof cell.value === 'number') return `<c r="${ref}" s="${styleId}"><v>${cell.value}</v></c>`;
          return `<c r="${ref}" s="${styleId}" t="inlineStr"><is><t xml:space="preserve">${escapeCellText(cell.value)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNumber}" ht="${row.height}" customHeight="1">${cells}</row>`;
    })
    .join('');

  const lastRow = Math.max(grid.rows.length, 1);
  const merges = grid.merges.length
    ? `<mergeCells count="${grid.merges.length}">${grid.merges.map((ref) => `<mergeCell ref="${ref}"/>`).join('')}</mergeCells>`
    : '';

  const pageBreaks = computePageBreaks(grid.rows, grid.sectionRows);
  const rowBreaks = pageBreaks.length
    ? `<rowBreaks count="${pageBreaks.length}" manualBreakCount="${pageBreaks.length}">${pageBreaks
      .map((row) => `<brk id="${row}" max="16383" man="1"/>`)
      .join('')}</rowBreaks>`
    : '';

  return `${XML_HEADER}
<worksheet xmlns="${SHEET_NS}">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${columnName(COLUMN_COUNT)}${lastRow}"/>
<sheetViews><sheetView tabSelected="1" showGridLines="0" workbookViewId="0"><selection activeCell="A1" sqref="A1"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="17"/>
<cols>${Array.from({ length: COLUMN_COUNT }, (_, index) => `<col min="${index + 1}" max="${index + 1}" width="${COLUMN_WIDTH}" customWidth="1"/>`).join('')}</cols>
<sheetData>${rowsXml}</sheetData>
${merges}
<printOptions horizontalCentered="1"/>
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="portrait" fitToWidth="1" fitToHeight="0"/>
${rowBreaks}
</worksheet>`;
}

/** 사출조건표를 화면 레이아웃대로 꾸민 .xlsx 바이트를 만든다. */
export async function buildSheetWorkbook(
  sheet: InjectionSheet,
  namePlate: NamePlateInfo,
  tryStage = 'T1',
  date = new Date(),
): Promise<Uint8Array> {
  const styles = new Styles();
  const grid = buildLayout(sheet, namePlate, tryStage, date);
>>>>>>> d791911325aee079e4e4fdc10a5204de420032fb
  const zip = new JSZip();

  zip.file('[Content_Types].xml', `${XML_HEADER}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<<<<<<< HEAD
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
=======
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
>>>>>>> d791911325aee079e4e4fdc10a5204de420032fb
</Types>`);

  zip.file('_rels/.rels', `${XML_HEADER}
<Relationships xmlns="${PACKAGE_RELS}">
  <Relationship Id="rId1" Type="${OFFICE_RELS}/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);

  zip.file('xl/workbook.xml', `${XML_HEADER}
<workbook xmlns="${SHEET_NS}" xmlns:r="${OFFICE_RELS}">
  <bookViews><workbookView activeTab="0"/></bookViews>
  <sheets>${sheets.map(({ name }, index) => `<sheet name="${escapeCellText(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join('')}</sheets>
</workbook>`);

  zip.file('xl/_rels/workbook.xml.rels', `${XML_HEADER}
<Relationships xmlns="${PACKAGE_RELS}">
<<<<<<< HEAD
  ${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="${OFFICE_RELS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}
  <Relationship Id="rId${sheets.length + 1}" Type="${OFFICE_RELS}/styles" Target="styles.xml"/>
</Relationships>`);
  zip.file('xl/styles.xml', workbookStyles());
  sheets.forEach((sheet, index) => zip.file(`xl/worksheets/sheet${index + 1}.xml`, worksheetXml(sheet)));
  return zip.generateAsync({ type: 'blob', mimeType: XLSX_MIME, compression: 'DEFLATE' });
=======
  <Relationship Id="rId1" Type="${OFFICE_RELS}/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="${OFFICE_RELS}/styles" Target="styles.xml"/>
</Relationships>`);

  zip.file('xl/worksheets/sheet1.xml', worksheetXml(grid, styles));
  zip.file('xl/styles.xml', stylesXml(styles));

  return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
>>>>>>> d791911325aee079e4e4fdc10a5204de420032fb
}

/** 저장·공유에 바로 쓰는 Blob. */
export async function createSheetWorkbook(
  sheet: InjectionSheet,
  namePlate: NamePlateInfo,
  tryStage = 'T1',
  date = new Date(),
): Promise<Blob> {
  const bytes = await buildSheetWorkbook(sheet, namePlate, tryStage, date);
  return new Blob([bytes], { type: XLSX_MIME });
}
