import { describe, expect, it } from 'vitest';
import { convertedPdfFilesOf, originalActionLabels } from './convertedPdf.js';

const plan = { url: 'https://obrix/media/abc', name: 'Planta típica.dwg', mime: 'image/vnd.dwg' };

/** José 29/12: «No puedo descargar como PDF luego de convertir a PDF». */
describe('convertedPdfFilesOf', () => {
  it('once the PDF is ready, the buttons hand the PDF with the document’s name', () => {
    // Arrange
    const local = 'file:///cache/pdf-view-1.pdf';
    // Act
    const files = convertedPdfFilesOf(plan, { status: 'ready', url: local });
    // Assert
    expect(files.pdf).toEqual({ url: local, name: 'Planta típica.pdf', mime: 'application/pdf' });
    expect(files.original).toEqual(plan);
    expect(files.notice).toBeNull();
  });

  it('while the server converts it there is no PDF yet, and it says so', () => {
    // Act
    const files = convertedPdfFilesOf(plan, { status: 'loading' });
    // Assert
    expect(files.pdf).toBeNull();
    expect(files.notice).toBe('El PDF todavía se está preparando. Mientras tanto puedes usar el original.');
  });

  it('a failed conversion leaves only the original, said honestly', () => {
    // Act
    const files = convertedPdfFilesOf(plan, { status: 'failed' });
    // Assert
    expect(files.pdf).toBeNull();
    expect(files.original).toEqual(plan);
    expect(files.notice).toBe('No se pudo convertir a PDF. Puedes usar el original.');
  });

  it('a ready state without an address is not a PDF to hand', () => {
    // Act
    const files = convertedPdfFilesOf(plan, { status: 'ready', url: '' });
    // Assert
    expect(files.pdf).toBeNull();
  });

  it('a document with no readable name still saves as «Documento.pdf»', () => {
    // Act
    const files = convertedPdfFilesOf({ url: 'https://obrix/media/x', name: '' }, { status: 'ready', url: 'blob:pdf' });
    // Assert
    expect(files.pdf?.name).toBe('Documento.pdf');
  });
});

describe('originalActionLabels', () => {
  it('names the original by its extension', () => {
    // Act
    const labels = originalActionLabels('Planta típica.dwg');
    // Assert
    expect(labels).toEqual({ download: 'Descargar original (.dwg)', share: 'Compartir original (.dwg)', open: 'Abrir original con otra app' });
  });

  it('lowercases the extension of a Word', () => {
    // Act
    const labels = originalActionLabels('INFORME.DOCX');
    // Assert
    expect(labels.download).toBe('Descargar original (.docx)');
  });

  it('a name without extension reads plainly', () => {
    // Act
    const labels = originalActionLabels('Plano');
    // Assert
    expect(labels.download).toBe('Descargar original');
    expect(labels.share).toBe('Compartir original');
  });
});
