import { describe, expect, it } from 'vitest';
import { extensionDe, nombreDeArchivo, nombreLimpio, openableMime, openCopyPath } from './archivoDescargado';

describe('extensionDe', () => {
  it('mapea los tipos que manejamos', () => {
    expect(extensionDe('image/jpeg')).toBe('jpg');
    expect(extensionDe('image/png')).toBe('png');
    expect(extensionDe('video/mp4')).toBe('mp4');
  });

  it('no le importa la caja', () => {
    expect(extensionDe('IMAGE/PNG')).toBe('png');
  });

  /**
   * **Android decide con qué app abrir un archivo por su extensión.** Una
   * desconocida deja la foto guardada sin poder abrirse con nada, así que ante
   * la duda se usa `jpg`, que es lo que casi siempre es.
   */
  it('un tipo desconocido cae en jpg, no en vacío', () => {
    expect(extensionDe('application/octet-stream')).toBe('jpg');
    expect(extensionDe(undefined)).toBe('jpg');
    expect(extensionDe('')).toBe('jpg');
  });
});

describe('nombreDeArchivo', () => {
  const cuando = new Date(2026, 7, 28, 11, 44);

  /**
   * La fecha adelante para que ordene sola, y el origen escrito: quien abre la
   * galería meses después reconoce de dónde salió sin tener que abrirla.
   */
  it('lleva el origen y la fecha', () => {
    expect(nombreDeArchivo({ cuando, mime: 'image/jpeg', seq: 12 })).toBe(
      'Obrix-2026-08-28-1144-12.jpg'
    );
  });

  it('rellena mes, día y hora con cero', () => {
    const enero = new Date(2026, 0, 5, 9, 7);

    expect(nombreDeArchivo({ cuando: enero, mime: 'image/png', seq: 1 })).toBe(
      'Obrix-2026-01-05-0907-1.png'
    );
  });

  /**
   * **Dos fotos del mismo minuto no pueden llamarse igual.** Sin el `seq`, la
   * segunda se guardaría encima de la primera y se perdería una sin avisar.
   */
  it('el seq desempata dentro del mismo minuto', () => {
    const a = nombreDeArchivo({ cuando, mime: 'image/jpeg', seq: 12 });
    const b = nombreDeArchivo({ cuando, mime: 'image/jpeg', seq: 13 });

    expect(a).not.toBe(b);
  });

  it('sin tipo conocido igual da un nombre usable', () => {
    expect(nombreDeArchivo({ cuando, seq: 3 })).toMatch(/^Obrix-.*\.jpg$/);
  });
});

describe('nombreLimpio', () => {
  it('decodifica los %20 y demás', () => {
    expect(nombreLimpio('Cotizacion-289-REYNALDO%20(1).pdf')).toBe('Cotizacion-289-REYNALDO (1).pdf');
  });

  it('un % suelto no lo tira', () => {
    expect(nombreLimpio('descuento%.pdf')).toBe('descuento%.pdf');
  });

  it('saca barras y saltos que romperían la ruta', () => {
    expect(nombreLimpio('carpeta/archivo.pdf')).toBe('carpeta archivo.pdf');
  });

  it('vacío cae en un nombre por defecto', () => {
    expect(nombreLimpio('   ')).toBe('archivo');
  });
});

describe('nombreDeArchivo con original', () => {
  const cuando = new Date(2026, 7, 30, 19, 43);

  it('un documento conserva su nombre pero SEGURO para la ruta', () => {
    expect(
      nombreDeArchivo({ cuando, seq: 6, mime: 'application/pdf', original: 'Cotizacion%20(1).pdf' })
    ).toBe('Cotizacion_1_.pdf');
  });

  it('una foto NO usa el original: el nombre con fecha es mejor', () => {
    expect(nombreDeArchivo({ cuando, seq: 6, mime: 'image/jpeg', original: 'IMG_1234.JPG' })).toBe(
      'Obrix-2026-08-30-1943-6.jpg'
    );
  });

  it('un PDF sin original cae al nombre con fecha y extensión correcta', () => {
    expect(nombreDeArchivo({ cuando, seq: 6, mime: 'application/pdf' })).toBe(
      'Obrix-2026-08-30-1943-6.pdf'
    );
  });
});

describe('nombreDeArchivo — seguro para la ruta', () => {
  const cuando = new Date(2026, 7, 30, 19, 43);

  /**
   * El nombre con espacios y paréntesis rompía la descarga a la cache y la URI
   * del visor: el PDF abría en blanco. Se conserva legible pero SEGURO.
   */
  it('cambia espacios y paréntesis por guion bajo, mantiene la extensión', () => {
    expect(
      nombreDeArchivo({ cuando, seq: 6, mime: 'application/pdf', original: 'Cotizacion-289-REYNALDO (1).pdf' })
    ).toBe('Cotizacion-289-REYNALDO_1_.pdf');
  });

  it('el %20 se decodifica y también se hace seguro', () => {
    expect(
      nombreDeArchivo({ cuando, seq: 6, mime: 'application/pdf', original: 'a%20b.pdf' })
    ).toBe('a_b.pdf');
  });

  it('un nombre que queda vacío al limpiar cae al de fecha', () => {
    expect(nombreDeArchivo({ cuando, seq: 6, mime: 'application/pdf', original: '   ' })).toBe(
      'Obrix-2026-08-30-1943-6.pdf'
    );
  });
});

/** José 17/11: a KML sent from Lilachat arrived as `application/octet-stream`, and no app opened it. */
describe('openableMime', () => {
  it('a generic type takes the type of its extension', () => {
    expect(openableMime('application/octet-stream', 'METRADOS 161126.kml')).toBe('application/vnd.google-earth.kml+xml');
    expect(openableMime('', 'Planilla%20(1).XLSX')).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(openableMime(undefined, 'plano.dwg')).toBe('image/vnd.dwg');
  });

  it('a specific type stays as it came', () => {
    expect(openableMime('application/pdf', 'informe.kml')).toBe('application/pdf');
  });

  it('an unknown extension falls back to any app that takes files', () => {
    expect(openableMime('application/octet-stream', 'datos.xyz')).toBe('*/*');
    expect(openableMime(undefined, 'sin-extension')).toBe('*/*');
  });
});

describe('openCopyPath', () => {
  const doc = { url: 'https://obrix.constroad.com/media/chat/a/informe.docx', cuando: new Date(2026, 11, 25, 9, 5), mime: 'application/octet-stream', seq: 4, original: 'Informe final (1).docx' };

  it('keeps one copy per FILE with its own name: a second «Abrir» does not download again (José 25/12)', () => {
    // Act
    const first = openCopyPath(doc);
    // Assert
    expect(first).toMatch(/^abrir\/[a-z0-9]+-[a-z0-9]+\/Informe_final_1_.docx$/);
    expect(openCopyPath({ ...doc })).toBe(first);
  });

  it('two files with the same name in different chats do not share a copy', () => {
    // Act / Assert
    expect(openCopyPath({ ...doc, url: 'https://obrix.constroad.com/media/chat/b/informe.docx' })).not.toBe(openCopyPath(doc));
  });
});
