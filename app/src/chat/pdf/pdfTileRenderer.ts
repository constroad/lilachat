import { pdfPages } from '../../../modules/pdf-pages/src';

type DrawnTile = { uri: string; width: number; height: number };

/**
 * The native tiles of the PDF viewer (José 29/12, zoom up to 1600 %): one square of a page drawn `pageWidth` pixels
 * wide, `region` = [x, y, width, height] in those pixels; `forgetTile` skips one that left the screen before it was
 * drawn. Only an APK built after 29/12 has them (`PdfPagesModule.kt`); with an older one this is null and the viewer
 * keeps the page it drew. Kept apart from the module's own types so the JS can ship by OTA before the APK.
 */
export type PdfTileRenderer = {
  renderTile(id: string, index: number, pageWidth: number, region: readonly number[]): Promise<DrawnTile>;
  forgetTile(id: string, index: number, pageWidth: number, region: readonly number[]): void;
};

const drawsTiles = (module: object): module is PdfTileRenderer => typeof (module as Partial<PdfTileRenderer>).renderTile === 'function';

export const pdfTileRenderer: PdfTileRenderer | null = pdfPages && drawsTiles(pdfPages) ? pdfPages : null;
