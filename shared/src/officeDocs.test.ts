import { describe, expect, it } from 'vitest';
import { officePdfClientKey, convertsWithoutOffice, isCadDocument, isCadExtension, isOfficeDocument, officeExtensionOf, officeFamilyOf, officePdfPath, officeSizeProblem, OFFICE_CONVERT_MAX_BYTES, pdfNameOf, whatsappFilePdfPath } from './officeDocs.js';

describe('officeDocs', () => {
  it('knows a Word, an Excel and a CSV by the name, whatever type the phone gave', () => {
    // Act / Assert
    expect(officeExtensionOf({ fileName: 'Informe final.DOCX', mime: 'application/octet-stream' })).toBe('docx');
    expect(officeExtensionOf({ fileName: 'Metrado.xlsx' })).toBe('xlsx');
    expect(officeExtensionOf({ fileName: 'datos.csv', mime: 'text/csv' })).toBe('csv');
    expect(officeExtensionOf({ fileName: 'viejo.doc' })).toBe('doc');
  });

  it('a nameless file is known by its type', () => {
    // Act / Assert
    expect(officeExtensionOf({ mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })).toBe('docx');
    expect(officeExtensionOf({ mime: 'application/vnd.ms-excel', fileName: 'archivo' })).toBe('xls');
  });

  it('a PDF, a photo, a zip or a sealed file is not an office document', () => {
    // Act / Assert
    expect(isOfficeDocument({ fileName: 'Plano.pdf', mime: 'application/pdf' })).toBe(false);
    expect(isOfficeDocument({ fileName: 'foto.jpg', mime: 'image/jpeg' })).toBe(false);
    expect(isOfficeDocument({ fileName: 'obra.zip' })).toBe(false);
    expect(isOfficeDocument({ fileName: 'sellado', mime: 'application/octet-stream' })).toBe(false);
    expect(isOfficeDocument({})).toBe(false);
  });

  it('a name that is URL-encoded still counts', () => {
    // Act / Assert
    expect(officeExtensionOf({ fileName: 'Cotizaci%C3%B3n%20(1).docx' })).toBe('docx');
  });

  it('groups each format in its family', () => {
    // Act / Assert
    expect(officeFamilyOf('docx')).toBe('word');
    expect(officeFamilyOf('ods')).toBe('sheet');
    expect(officeFamilyOf('pptx')).toBe('slides');
  });

  it('only docx, xlsx and csv convert without LibreOffice', () => {
    // Act / Assert
    expect(['docx', 'xlsx', 'csv'].every(convertsWithoutOffice)).toBe(true);
    expect(convertsWithoutOffice('doc')).toBe(false);
    expect(convertsWithoutOffice('xls')).toBe(false);
  });

  it('names the PDF after the document', () => {
    // Act / Assert
    expect(pdfNameOf('Informe final.docx')).toBe('Informe final.pdf');
    expect(pdfNameOf('Metrado%20mayo.xlsx')).toBe('Metrado mayo.pdf');
    expect(pdfNameOf('sin-extension')).toBe('sin-extension.pdf');
    expect(pdfNameOf(undefined)).toBe('Documento.pdf');
  });

  it('the PDF of a chat file has one address per message', () => {
    // Act / Assert
    expect(officePdfPath('65a1', 12)).toBe('/api/chats/65a1/files/12/pdf');
  });

  it('says both sizes when a document is too heavy to convert', () => {
    // Act
    const problem = officeSizeProblem(OFFICE_CONVERT_MAX_BYTES + 5 * 1024 * 1024);
    // Assert
    expect(problem).toBe('Ese documento pesa 30 MB y el máximo para convertir es 25 MB.');
    expect(officeSizeProblem(OFFICE_CONVERT_MAX_BYTES)).toBeNull();
    expect(officeSizeProblem(undefined)).toBeNull();
  });

  it('each «Convertir a PDF» tap has its own key: a retry of the same tap posts one PDF', () => {
    // Act / Assert
    expect(officePdfClientKey(12, 1_735_000_000_000)).toBe('office-pdf-12-m51q7bwg');
    expect(officePdfClientKey(12, 1_735_000_000_001)).not.toBe(officePdfClientKey(12, 1_735_000_000_000));
  });

  it('a CAD plan (DWG or DXF) is a document to convert too, by its name or its type (José 29/12)', () => {
    // Act / Assert
    expect(officeExtensionOf({ fileName: 'Planta típica.DWG', mime: 'application/octet-stream' })).toBe('dwg');
    expect(officeExtensionOf({ fileName: 'Cortes.dxf' })).toBe('dxf');
    expect(officeExtensionOf({ mime: 'image/vnd.dwg' })).toBe('dwg');
    expect(officeExtensionOf({ mime: 'application/dxf', fileName: 'archivo' })).toBe('dxf');
    expect(officeFamilyOf('dwg')).toBe('cad');
    expect(officeFamilyOf('dxf')).toBe('cad');
    expect(isCadExtension('dwg') && isCadExtension('dxf')).toBe(true);
    expect(isCadExtension('docx')).toBe(false);
    expect(isCadDocument({ fileName: 'corte.DXF' })).toBe(true);
    expect(isCadDocument({ fileName: 'Informe.docx' })).toBe(false);
  });

  it('a plan never converts with the office engines: it has its own', () => {
    // Act / Assert
    expect(convertsWithoutOffice('dwg')).toBe(false);
    expect(pdfNameOf('Planta típica.dwg')).toBe('Planta típica.pdf');
  });

  it('a file of the client\'s WhatsApp group has its own PDF address, under the channel', () => {
    // Act / Assert
    expect(whatsappFilePdfPath('s1', 'CLI 7', '65b2')).toBe('/api/workspaces/s1/clients/CLI%207/whatsapp/files/65b2/pdf');
  });
});
