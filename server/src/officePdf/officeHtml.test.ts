import { describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { docxBodyHtml, escapeHtml, printableHtml, sheetsHtml } from './officeHtml.js';

const WORD_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/** The smallest docx Word opens: one heading and one paragraph. */
async function docx(): Promise<Buffer> {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
  zip.file('_rels/.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/document.xml', `<w:document xmlns:w="${WORD_NS}"><w:body><w:p><w:r><w:t>Informe de obra &lt;3&gt;</w:t></w:r></w:p><w:p><w:r><w:t>Se colocó la base.</w:t></w:r></w:p></w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

describe('officeHtml', () => {
  it('a Word document becomes its paragraphs, with its text escaped', async () => {
    // Act
    const body = await docxBodyHtml(await docx());
    // Assert
    expect(body).toContain('<p>Informe de obra &lt;3&gt;</p>');
    expect(body).toContain('<p>Se colocó la base.</p>');
  });

  it('a damaged Word document fails', async () => {
    // Act / Assert
    await expect(docxBodyHtml(Buffer.from('nope'))).rejects.toThrow();
  });

  it('a sheet becomes a table with its name, its cells escaped and the cut said', () => {
    // Act
    const html = sheetsHtml([{ name: 'Metrado <1>', rows: [['Partida', 'Monto'], ['<b>Base</b>', '12']], totalRows: 9000 }]);
    // Assert
    expect(html).toContain('<h2>Metrado &lt;1&gt;</h2>');
    expect(html).toContain('<td>&lt;b&gt;Base&lt;/b&gt;</td>');
    expect(html).toContain('Se muestran las primeras 2 filas de 9000.');
  });

  it('an empty workbook still says so', () => {
    // Act / Assert
    expect(sheetsHtml([])).toContain('La hoja está vacía.');
  });

  it('the printable page blocks scripts and any outside request, and a sheet prints sideways', () => {
    // Act
    const html = printableHtml({ title: 'Metrado "mayo"', body: '<p>x</p>', landscape: true });
    // Assert
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('<title>Metrado &quot;mayo&quot;</title>');
    expect(html).toContain('size: A4 landscape');
    expect(printableHtml({ title: 't', body: '', landscape: false })).toContain('size: A4;');
  });

  it('escapes the five characters that break HTML', () => {
    // Act / Assert
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});
