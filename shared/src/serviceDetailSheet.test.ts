import { describe, expect, it } from 'vitest';
import { serviceDetailOf } from './serviceDetail.js';
import { detailSheet, invoicesOf, openingSheets, papersHeldOf, quoteSheet, recordBlockDelay, recordRowDelay, recordSheetLayout, sheetColumnsOf, sheetDocumentsOf } from './serviceDetailSheet.js';

/** José 30/10: «si quiero ver el detalle de un pedido me dice que abra Portal… lo mismo con informes». */
const detail = serviceDetailOf({
  service: { id: 's', name: 'CHANCAY' },
  orders: [{ id: 'o1', date: '2026-09-10', product: 'ASTM D 3515 - tamaño 12.5mm', quantity: 383.5, unit: 'm³', status_label: 'Despachado', tone: 'ok', url: 'https://portal.constroad.com/o/1' }],
  dispatches: [
    { id: 'd1', order_id: 'o1', at: '2026-09-10T06:57:00.000Z', plate: 'AZJ 910', driver: 'Huber Quispe', quantity: 25.5, unit: 'm³', status_label: 'Entregado', tone: 'ok', guide_url: 'https://lila.constroad.com/files/g1.jpg', guide_number: '001-77' },
    { id: 'd2', order_id: 'otro', plate: 'BBE 942', status_label: 'Entregado', tone: 'ok' },
  ],
  reports: [
    { id: 'r1', title: 'Producción de planta · 10 de setiembre', type_label: 'Producción de planta', date: '2026-09-10', status_label: 'Completado', tone: 'ok', pdf_url: 'https://lila.constroad.com/files/r1.pdf' },
    { id: 'r2', title: 'Área adicional', date: '2026-09-13', status_label: 'Borrador', tone: 'neutral' },
  ],
  quotes: [{ id: 'q1', code: '300', date: '2026-08-28', total: 142416.02, status_label: 'Borrador', tone: 'neutral', items: [{ name: 'Mezcla asfáltica', quantity: 383.5, unit: 'm³', unit_price: 320, total: 122720 }, { quantity: 1 }] }],
})!;

describe('openingSheets (the detail opened from an order\'s card in the chat)', () => {
  it('starts on that order\'s sheet', () => {
    expect(openingSheets(detail, 'o1')).toEqual([{ tab: 'orders', id: 'o1' }]);
  });

  it('without an order, or with one the detail does not bring, it starts with nothing open', () => {
    expect(openingSheets(detail)).toEqual([]);
    expect(openingSheets(detail, 'otro')).toEqual([]);
  });
});

describe('detailSheet', () => {
  it('an order: its facts and its dispatches, by order', () => {
    // Act
    const sheet = detailSheet(detail, 'orders', 'o1')!;
    // Assert
    expect(sheet.title).toBe('ASTM D 3515 - tamaño 12.5mm');
    expect(sheet.facts).toEqual([{ label: 'Cantidad', value: '383.5 m³' }, { label: 'Fecha', value: '10 set' }, { label: 'Despachos', value: '1' }]);
    expect(sheet.related.map((row) => row.id)).toEqual(['d1']);
    expect(sheet.url).toBe('https://portal.constroad.com/o/1');
    expect(sheet.files).toEqual([]);
  });

  it('an order with Portal 611e61d7 fields: site and, with the collection rule, price, credit and what is pending; its invoice goes to Cobranza and its whole-order guides stay in its sheet', () => {
    // Arrange
    const order = { id: 'o2', product: 'MAC 2', quantity: 10, unit: 'm³', status_label: 'Despachado', tone: 'ok', site: 'Av. Los Álamos km 12', invoice: 'F001-345', invoice_url: 'https://lila.constroad.com/files/f345.pdf', guides: [{ name: 'Guía 001-77', url: 'https://lila.constroad.com/files/g77.jpg' }, { name: 'sin url' }], unit_price: 320, total: 3200, is_credit: true, due_at: '2026-11-15', payments: [{ date: '2026-10-20', amount: 1000 }, { date: '2026-10-25', amount: 200 }] };
    const withOrder = serviceDetailOf({ service: { id: 's', name: 'S' }, orders: [order], dispatches: [], reports: [] })!;
    // Act
    const sheet = detailSheet(withOrder, 'orders', 'o2')!;
    // Assert
    expect(sheet.facts).toEqual([
      { label: 'Obra', value: 'Av. Los Álamos km 12' },
      { label: 'Cantidad', value: '10 m³' },
      { label: 'Despachos', value: '0' },
      { label: 'Precio unitario', value: 'S/ 320.00' },
      { label: 'Total', value: 'S/ 3,200.00' },
      { label: 'Condición', value: 'Crédito · vence el 15 nov 2026' },
      { label: 'Cobrado', value: 'S/ 1,200.00' },
      { label: 'Por cobrar', value: 'S/ 2,000.00' },
    ]);
    // José 01/11: the dispatches live inside the order, so its guides do too.
    expect(sheet.files).toEqual([{ url: 'https://lila.constroad.com/files/g77.jpg', label: 'Guía 001-77' }]);
    expect(invoicesOf(withOrder)).toEqual([{ id: 'o2', label: 'Factura F001-345', line: 'MAC 2', url: 'https://lila.constroad.com/files/f345.pdf' }]);
  });

  it('a dispatch (prototype Planta): «UNIDAD N · PLANTA», «Salió» in Lima, the driver\'s card, Cantidad · Pedido; the guide as one of its papers', () => {
    const sheet = detailSheet(detail, 'dispatches', 'd1')!;
    expect(sheet.kicker).toBe('UNIDAD 1 · PLANTA');
    expect(sheet.title).toBe('AZJ 910');
    expect(sheet.timeline).toEqual({ left: '01:57' });
    // José 26/12 (pm-03): the driver has his own card, without buttons when Portal has no phone.
    expect(sheet.driver).toEqual({ name: 'Huber Quispe', initials: 'HQ', plate: 'AZJ 910' });
    expect(sheet.facts).toEqual([{ label: 'Cantidad', value: '25.5 m³' }, { label: 'Pedido', value: 'ASTM D 3515 - tamaño 12.5mm' }]);
    expect(sheet.files).toEqual([]);
    expect(sheet.papers.find((paper) => paper.kind === 'guia')).toEqual({ kind: 'guia', title: 'Guía de remisión', line: 'N.° 001-77', chip: 'Foto', opens: 'viewer', file: { url: 'https://lila.constroad.com/files/g1.jpg', name: 'Guía de remisión · AZJ 910', when: '2026-09-10T06:57:00.000Z' } });
    expect(sheet.media).toEqual([]);
    expect(sheet.groups).toEqual([]);
    expect(sheet.cubicage).toBeUndefined();
  });

  it('José 26/12 (pm-02): the driver\'s card carries his phone, license and the links to call and to write on WhatsApp', () => {
    // Arrange
    const withPhone = serviceDetailOf({ service: { id: 's', name: 'S' }, orders: [], reports: [], dispatches: [{ id: 'd3', plate: 'T2T-809', driver: 'Julio Quispe Huamán', driver_phone: '987 654 321', driver_license: 'Q12345678 · A-IIIb', status_label: 'Entregado', tone: 'ok' }] })!;
    // Act
    const sheet = detailSheet(withPhone, 'dispatches', 'd3')!;
    // Assert
    expect(sheet.driver).toEqual({ name: 'Julio Quispe Huamán', initials: 'JQ', plate: 'T2T-809', phone: '+51 987 654 321', license: 'Q12345678 · A-IIIb', callUrl: 'tel:+51987654321', whatsappUrl: 'https://wa.me/51987654321' });
    expect(sheet.facts.map((fact) => fact.label)).not.toContain('Chofer');
  });

  it('a dispatch with no driver at all has no card; an order or a report never has one', () => {
    expect(detailSheet(detail, 'dispatches', 'd2')!.driver).toBeUndefined();
    expect(detailSheet(detail, 'orders', 'o1')!.driver).toBeUndefined();
    expect(detailSheet(detail, 'reports', 'r1')!.driver).toBeUndefined();
  });

  it('a dispatch with its photos, videos and the truck cubicaje, folded behind «Ver cubicaje» as tiles (José 31/10; prototype Planta)', () => {
    // Arrange
    const withMedia = serviceDetailOf({
      service: { id: 's', name: 'S' },
      orders: [],
      reports: [],
      dispatches: [{ id: 'd9', plate: 'AZJ 910', at: '2026-09-10T06:57:00.000Z', status_label: 'Entregado', tone: 'ok', pictures: [{ url: 'https://lila.constroad.com/f/p1.jpg', thumb_url: 'https://lila.constroad.com/t/p1.jpg', mime: 'image/jpeg', name: 'carga.jpg' }, { url: 'https://lila.constroad.com/f/v1.mp4', mime: 'video/mp4' }, { url: 'http://inseguro/x.jpg', mime: 'image/jpeg' }], cubicage: { m3: 24.114116940799995, shape: 'Cuadrado', dimensions: [{ label: 'Largo', value: '5.20 m' }, { label: 'Ancho', value: '' }] } }],
    })!;
    // Act
    const sheet = detailSheet(withMedia, 'dispatches', 'd9')!;
    // Assert
    // The viewer dates each photo with the dispatch's departure, not «Hoy»; Portal's raw m³ comes with 15 decimals.
    const when = '2026-09-10T06:57:00.000Z';
    expect(sheet.media).toEqual([{ url: 'https://lila.constroad.com/f/p1.jpg', thumbUrl: 'https://lila.constroad.com/t/p1.jpg', mime: 'image/jpeg', name: 'carga.jpg', when }, { url: 'https://lila.constroad.com/f/v1.mp4', mime: 'video/mp4', name: 'AZJ 910 · video 2', when }]);
    expect(sheet.cubicage).toEqual([{ label: 'Volumen', value: '24.11 m³' }, { label: 'Tolva', value: 'Cuadrado' }, { label: 'Largo', value: '5.20 m' }]);
    // Without its order the unit has no number.
    expect(sheet.kicker).toBe('PLANTA');
  });

  it('José 23/12 («no veo el vale, la guía, el PDF de cubicaje»): every paper of the unit, the voucher, the guide and the certificate, in that order', () => {
    // Arrange
    const withPapers = serviceDetailOf({
      service: { id: 's', name: 'Aucallama' },
      orders: [{ id: 'o1', product: 'MAC-2', status_label: 'Despachado', tone: 'ok' }],
      reports: [],
      dispatches: [
        { id: 'd8', order_id: 'o1', plate: 'AZJ 910', at: '2026-12-22T12:00:00.000Z', status_label: 'Entregado', tone: 'ok' },
        { id: 'd7', order_id: 'o1', plate: 'CVB-567', at: '2026-12-22T13:40:00.000Z', arrived_at: '2026-12-22T15:35:00.000Z', quantity: 23.94, unit: 'm³', status_label: 'Entregado', tone: 'ok', vale_url: 'https://lila.constroad.com/f/vale.pdf', guide_url: 'https://lila.constroad.com/f/guia', guide_mime: 'application/pdf', guide_number: 'T001-9', certificate_url: 'https://www.constroad.com/public/cubicaje/certificado/tok', cubicage: { m3: 23.94, shape: 'Cóncavo', dimensions: [] } },
      ],
    })!;
    // Act
    const sheet = detailSheet(withPapers, 'dispatches', 'd7')!;
    // Assert
    expect(sheet.kicker).toBe('UNIDAD 2 · PLANTA');
    expect(sheet.timeline).toEqual({ left: '08:40', arrived: '10:35' });
    expect(papersHeldOf(sheet)).toBe(3);
    expect(sheet.papers).toEqual([
      { kind: 'vale', title: 'Vale de despacho', line: '22 dic, 8:40 a. m.', chip: 'PDF', opens: 'viewer', file: { url: 'https://lila.constroad.com/f/vale.pdf', name: 'Vale de despacho · CVB-567', mime: 'application/pdf', when: '2026-12-22T13:40:00.000Z' } },
      { kind: 'guia', title: 'Guía de remisión', line: 'N.° T001-9', chip: 'PDF', opens: 'viewer', file: { url: 'https://lila.constroad.com/f/guia', name: 'Guía de remisión · CVB-567', mime: 'application/pdf', when: '2026-12-22T13:40:00.000Z' } },
      // The certificate is Portal's signed page, not a file: it opens in the browser.
      { kind: 'cubicaje', title: 'Certificado de cubicaje', line: '23.94 m³ · Cóncavo', chip: 'Web', opens: 'browser', file: { url: 'https://www.constroad.com/public/cubicaje/certificado/tok', name: 'Certificado de cubicaje · CVB-567' } },
    ]);
  });

  it('a paper Portal does not have yet still has its row: «Aún no está», no file to open', () => {
    const bare = serviceDetailOf({ service: { id: 's', name: 'S' }, orders: [], reports: [], dispatches: [{ id: 'd1', status_label: 'Pendiente', tone: 'warn' }] })!;

    const sheet = detailSheet(bare, 'dispatches', 'd1')!;

    expect(sheet.papers).toEqual([
      { kind: 'vale', title: 'Vale de despacho', line: 'Aún no está' },
      { kind: 'guia', title: 'Guía de remisión', line: 'Aún no está' },
      { kind: 'cubicaje', title: 'Certificado de cubicaje', line: 'Aún no está' },
    ]);
    expect(papersHeldOf(sheet)).toBe(0);
    expect(sheet.timeline).toBeUndefined();
  });

  it('the «Documentos» of any sheet: a dispatch\'s papers, an order\'s guides, a report\'s PDF, each a row with its chip', () => {
    const order = serviceDetailOf({ service: { id: 's', name: 'S' }, orders: [{ id: 'o2', product: 'MAC 2', status_label: 'Despachado', tone: 'ok', guides: [{ name: 'Guía 001-77', url: 'https://lila.constroad.com/files/g77.jpg' }] }], dispatches: [], reports: [] })!;

    expect(sheetDocumentsOf(detailSheet(order, 'orders', 'o2')!)).toEqual([{ kind: 'file', title: 'Guía 001-77', chip: 'Foto', opens: 'viewer', file: { url: 'https://lila.constroad.com/files/g77.jpg', name: 'MAC 2 · Guía 001-77' } }]);
    expect(sheetDocumentsOf(detailSheet(detail, 'reports', 'r1')!)).toEqual([{ kind: 'file', title: 'Documento PDF', chip: 'PDF', opens: 'viewer', file: { url: 'https://lila.constroad.com/files/r1.pdf', name: 'Producción de planta · 10 de setiembre · PDF' } }]);
    expect(sheetDocumentsOf(detailSheet(detail, 'dispatches', 'd1')!).map((paper) => paper.kind)).toEqual(['vale', 'guia', 'cubicaje']);
  });

  it('two columns only when both sides have something: the papers and facts at the left, photos, items or dispatches at the right', () => {
    const order = detailSheet(detail, 'orders', 'o1')!;
    const report = detailSheet(detail, 'reports', 'r1')!;

    expect(sheetColumnsOf(order)).toBe(2);
    expect(sheetColumnsOf(report)).toBe(1);
    expect(sheetColumnsOf({ ...report, media: [{ url: 'https://lila.constroad.com/p.jpg', mime: 'image/jpeg', name: 'p' }] })).toBe(2);
  });

  it('a phone held upright gets the bottom sheet; a tablet or a turned phone, a centered dialog, two columns wide when it fits', () => {
    expect(recordSheetLayout({ width: 390, height: 844 }, 2)).toEqual({ frame: 'sheet', columns: 1, maxWidth: 560 });
    expect(recordSheetLayout({ width: 844, height: 390 }, 2)).toEqual({ frame: 'dialog', columns: 2, maxWidth: 880 });
    expect(recordSheetLayout({ width: 800, height: 1280 }, 2)).toEqual({ frame: 'dialog', columns: 2, maxWidth: 880 });
    expect(recordSheetLayout({ width: 800, height: 1280 }, 1)).toEqual({ frame: 'dialog', columns: 1, maxWidth: 560 });
    expect(recordSheetLayout({ width: 640, height: 900 }, 2)).toEqual({ frame: 'dialog', columns: 1, maxWidth: 560 });
  });

  it('a turned phone draws the chat in a pane beside the list: the dialog takes the pane\'s width, so one column there', () => {
    expect(recordSheetLayout({ width: 914, height: 411 }, 2, 500)).toEqual({ frame: 'dialog', columns: 1, maxWidth: 560 });
    expect(recordSheetLayout({ width: 1280, height: 800 }, 2, 796)).toEqual({ frame: 'dialog', columns: 2, maxWidth: 880 });
    expect(recordSheetLayout({ width: 390, height: 844 }, 2, 390)).toEqual({ frame: 'sheet', columns: 1, maxWidth: 560 });
  });

  it('the prototype\'s stagger: blocks 45 ms apart from 120 ms, rows 35 ms apart from 60 ms, only the first 15 rows', () => {
    expect([0, 1, 2].map(recordBlockDelay)).toEqual([120, 165, 210]);
    expect([0, 1, 14].map(recordRowDelay)).toEqual([60, 95, 550]);
    expect(recordRowDelay(15)).toBeNull();
  });

  it('a report with its PDF; one without asks Portal for it on demand (agentes 30/10)', () => {
    expect(detailSheet(detail, 'reports', 'r1')).toMatchObject({ facts: [{ label: 'Tipo', value: 'Producción de planta' }, { label: 'Fecha', value: '10 set' }], files: [{ url: 'https://lila.constroad.com/files/r1.pdf', label: 'PDF' }] });
    expect(detailSheet(detail, 'reports', 'r2')).toMatchObject({ files: [], pdfOnDemand: 'r2' });
    expect(detailSheet(detail, 'reports', 'r2')?.note).toBeUndefined();
  });

  it('a draft asks for Portal\'s preview: its final PDF does not exist yet (José 25/11, a draft liquidation)', () => {
    // Arrange
    const draft = { ...detail, reports: [{ id: 'r9', title: 'Liquidación final del servicio', status: { label: 'Borrador', tone: 'neutral' as const } }, { id: 'r8', title: 'Producción de planta', status: { label: 'Completado', tone: 'ok' as const } }] };
    // Act
    const sheet = detailSheet(draft, 'reports', 'r9');
    const published = detailSheet(draft, 'reports', 'r8');
    // Assert
    expect(sheet).toMatchObject({ pdfOnDemand: 'r9', pdfPreview: true });
    expect(published?.pdfPreview).toBeUndefined();
  });

  it('a quote: total, day and its line items when they come', () => {
    const sheet = quoteSheet(detail.quotes![0]!);
    expect(sheet.facts).toEqual([{ label: 'Total', value: 'S/ 142,416.02' }, { label: 'Fecha', value: '28 ago 2026' }]);
    expect(sheet.items).toEqual([{ name: 'Mezcla asfáltica', line: '383.5 m³ · S/ 320.00 c/u', total: 'S/ 122,720.00' }]);
  });

  it('a quote with its PDF (José 30/10 night: «en cotizaciones me gustaría poder ver el PDF»)', () => {
    const withPdf = serviceDetailOf({ service: { id: 's', name: 'S' }, orders: [], dispatches: [], reports: [], quotes: [{ id: 'q2', code: '301', status_label: 'Enviada', tone: 'info', pdf_url: 'https://lila.constroad.com/files/q301.pdf' }] })!;
    expect(quoteSheet(withPdf.quotes![0]!).files).toEqual([{ url: 'https://lila.constroad.com/files/q301.pdf', label: 'PDF' }]);
    expect(quoteSheet(detail.quotes![0]!).files).toEqual([]);
  });

  it('null for an id that is not there', () => {
    expect(detailSheet(detail, 'orders', 'nada')).toBeNull();
  });
});
