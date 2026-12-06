import JSZip from 'jszip';

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const SHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE_RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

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
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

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
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `${XML_HEADER}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${sheets.map((_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}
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
  ${sheets.map((_, index) => `<Relationship Id="rId${index + 1}" Type="${OFFICE_RELS}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join('')}
  <Relationship Id="rId${sheets.length + 1}" Type="${OFFICE_RELS}/styles" Target="styles.xml"/>
</Relationships>`);
  zip.file('xl/styles.xml', workbookStyles());
  sheets.forEach((sheet, index) => zip.file(`xl/worksheets/sheet${index + 1}.xml`, worksheetXml(sheet)));
  return zip.generateAsync({ type: 'blob', mimeType: XLSX_MIME, compression: 'DEFLATE' });
}

