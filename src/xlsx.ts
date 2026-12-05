import JSZip from 'jszip';

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const SHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE_RELS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_RELS = 'http://schemas.openxmlformats.org/package/2006/relationships';
export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function escapeCellText(value: string) {
  return value
    .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/_x[\da-f]{4}_/gi, (match) => `_x005F${match}`)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\r/g, '&#13;');
}

function columnName(index: number) {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

export async function createSheetWorkbook(rows: (string | number)[][]): Promise<Blob> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `${XML_HEADER}
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`);
  zip.file('_rels/.rels', `${XML_HEADER}
<Relationships xmlns="${PACKAGE_RELS}">
  <Relationship Id="rId1" Type="${OFFICE_RELS}/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`);
  zip.file('xl/workbook.xml', `${XML_HEADER}
<workbook xmlns="${SHEET_NS}" xmlns:r="${OFFICE_RELS}">
  <sheets><sheet name="사출조건표" sheetId="1" r:id="rId1"/></sheets>
</workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `${XML_HEADER}
<Relationships xmlns="${PACKAGE_RELS}">
  <Relationship Id="rId1" Type="${OFFICE_RELS}/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`);

  const sheetData = rows.map((row, index) => {
    const rowNumber = index + 1;
    const cells = row.map((value, column) => {
      if (value === '') return '';
      const address = `${columnName(column)}${rowNumber}`;
      return typeof value === 'number'
        ? `<c r="${address}"><v>${value}</v></c>`
        : `<c r="${address}" t="inlineStr"><is><t xml:space="preserve">${escapeCellText(value)}</t></is></c>`;
    }).join('');
    return `<row r="${rowNumber}">${cells}</row>`;
  }).join('');
  const columnCount = Math.max(...rows.map((row) => row.length), 1);
  zip.file('xl/worksheets/sheet1.xml', `${XML_HEADER}
<worksheet xmlns="${SHEET_NS}">
  <cols><col min="1" max="1" width="26" customWidth="1"/>${columnCount > 1 ? `<col min="2" max="${columnCount}" width="17" customWidth="1"/>` : ''}</cols>
  <sheetData>${sheetData}</sheetData>
</worksheet>`);
  return zip.generateAsync({ type: 'blob', mimeType: XLSX_MIME, compression: 'DEFLATE' });
}

