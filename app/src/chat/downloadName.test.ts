import { describe, expect, it } from 'vitest';
import { downloadNameOf, freeNameIn } from './downloadName';

const cuando = new Date(2026, 11, 25, 9, 5);

describe('downloadNameOf', () => {
  it('keeps the name the file was sent with (José 25/12)', () => {
    expect(downloadNameOf({ nombre: 'Informe_rendimiento_Aucallama_CONSTROAD_fotos_corregidas.docx', cuando, seq: 7 })).toBe('Informe_rendimiento_Aucallama_CONSTROAD_fotos_corregidas.docx');
  });

  it('decodes an escaped name and keeps its spaces', () => {
    expect(downloadNameOf({ nombre: 'Cotizacion%20(1).pdf', cuando, seq: 1 })).toBe('Cotizacion (1).pdf');
  });

  it('takes out what a shared folder refuses', () => {
    expect(downloadNameOf({ nombre: 'Obra: "Aucallama"?.xlsx', cuando, seq: 1 })).toBe('Obra Aucallama .xlsx');
  });

  it('gives an extension from the type when the name has none', () => {
    expect(downloadNameOf({ nombre: 'Planilla', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', cuando, seq: 1 })).toBe('Planilla.xlsx');
    expect(downloadNameOf({ nombre: 'Notas', mime: 'application/octet-stream', cuando, seq: 1 })).toBe('Notas');
  });

  it('names a file that came without a name by its date', () => {
    expect(downloadNameOf({ mime: 'video/mp4', cuando, seq: 12 })).toBe('Obrix-2026-12-25-0905-12.mp4');
  });
});

describe('freeNameIn', () => {
  it('keeps a free name', () => {
    expect(freeNameIn(new Set(), 'Informe.docx')).toBe('Informe.docx');
  });

  it('numbers a name already in Downloads', () => {
    expect(freeNameIn(new Set(['Informe.docx']), 'Informe.docx')).toBe('Informe (1).docx');
    expect(freeNameIn(new Set(['Informe.docx', 'Informe (1).docx']), 'Informe.docx')).toBe('Informe (2).docx');
    expect(freeNameIn(new Set(['LEEME']), 'LEEME')).toBe('LEEME (1)');
  });
});
