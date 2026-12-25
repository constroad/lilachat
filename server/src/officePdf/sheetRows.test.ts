import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { columnIndexOf, csvRows, excelSerialToText, xlsxSheets } from './sheetRows.js';

const SHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

/** A small xlsx built the way Excel writes one: shared strings, a date style and a hidden sheet. */
async function workbook(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('xl/workbook.xml', `<workbook xmlns="${SHEET_NS}" xmlns:r="${REL_NS}"><sheets><sheet name="Metrado" sheetId="1" r:id="rId1"/><sheet name="Oculta" sheetId="2" state="hidden" r:id="rId2"/></sheets></workbook>`);
  zip.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="/xl/worksheets/sheet2.xml"/></Relationships>`);
  zip.file('xl/sharedStrings.xml', `<sst xmlns="${SHEET_NS}"><si><t>Partida</t></si><si><r><t>Asfalto </t></r><r><t>caliente</t></r></si></sst>`);
  zip.file('xl/styles.xml', `<styleSheet xmlns="${SHEET_NS}"><numFmts><numFmt numFmtId="164" formatCode="0.00%"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="164"/><xf numFmtId="4"/></cellXfs></styleSheet>`);
  zip.file('xl/worksheets/sheet1.xml', `<worksheet xmlns="${SHEET_NS}"><sheetData>
    <row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Fecha</t></is></c></row>
    <row r="2"><c r="A2" t="s"><v>1</v></c><c r="B2" s="3"><v>1234.5</v></c><c r="C2" s="1"><v>46016</v></c><c r="D2" s="2"><v>0.125</v></c><c r="E2" t="b"><v>1</v></c><c r="F2" t="e"><v>#DIV/0!</v></c></row>
  </sheetData></worksheet>`);
  zip.file('xl/worksheets/sheet2.xml', `<worksheet xmlns="${SHEET_NS}"><sheetData><row r="1"><c r="A1"><v>9</v></c></row></sheetData></worksheet>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('sheetRows', () => {
  it('reads the visible sheets with their text, numbers, dates and percentages as Excel shows them', async () => {
    // Act
    const sheets = await xlsxSheets(await workbook());
    // Assert
    expect(sheets).toHaveLength(1);
    expect(sheets[0]?.name).toBe('Metrado');
    expect(sheets[0]?.rows).toEqual([
      ['Partida', '', 'Fecha', '', '', ''],
      ['Asfalto caliente', '1,234.50', '25/12/2025', '12.50%', 'VERDADERO', '#DIV/0!'],
    ]);
  });

  it('cuts a huge sheet and says how many rows it had', async () => {
    // Arrange
    const zip = new JSZip();
    zip.file('xl/workbook.xml', `<workbook xmlns="${SHEET_NS}" xmlns:r="${REL_NS}"><sheets><sheet name="Larga" r:id="rId1"/></sheets></workbook>`);
    zip.file('xl/_rels/workbook.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>`);
    const rows = Array.from({ length: 12 }, (_, index) => `<row r="${index + 1}"><c r="A${index + 1}"><v>${index}</v></c></row>`).join('');
    zip.file('xl/worksheets/sheet1.xml', `<worksheet xmlns="${SHEET_NS}"><sheetData>${rows}</sheetData></worksheet>`);
    // Act
    const [sheet] = await xlsxSheets(await zip.generateAsync({ type: 'nodebuffer' }), { maxRows: 5 });
    // Assert
    expect(sheet?.rows).toHaveLength(5);
    expect(sheet?.totalRows).toBe(12);
  });

  it('a file that is not an xlsx fails instead of drawing nothing', async () => {
    // Act / Assert
    await expect(xlsxSheets(Buffer.from('not a zip'))).rejects.toThrow();
  });

  it('reads a CSV with quotes, commas inside quotes and both line endings', () => {
    // Act
    const rows = csvRows('Partida,Monto\r\n"Base, granular",120.5\n"Dice ""ok""",\n');
    // Assert
    expect(rows).toEqual([['Partida', 'Monto'], ['Base, granular', '120.5'], ['Dice "ok"', '']]);
  });

  it('a CSV from a Spanish Excel uses semicolons', () => {
    // Act / Assert
    expect(csvRows('a;b;c\n1;2,5;3')).toEqual([['a', 'b', 'c'], ['1', '2,5', '3']]);
  });

  it('turns a cell reference into its column', () => {
    // Act / Assert
    expect(columnIndexOf('A1')).toBe(0);
    expect(columnIndexOf('Z9')).toBe(25);
    expect(columnIndexOf('AB12')).toBe(27);
  });

  it('turns an Excel serial into a day, with the time when it has one', () => {
    // Act / Assert
    expect(excelSerialToText(46016, false)).toBe('25/12/2025');
    expect(excelSerialToText(46016.5, true)).toBe('25/12/2025 12:00');
  });
});
