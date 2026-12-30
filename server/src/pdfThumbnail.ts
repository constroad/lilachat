import { readFile, writeFile } from 'node:fs/promises';

/**
 * The first page of a PDF as a JPEG (José 17/11: «no se muestra el preview o thumbnail en pdf»), like WhatsApp's
 * card. pdf.js reads it and @napi-rs/canvas draws it, both from npm: the mini needs no poppler. A PDF that does not
 * open (damaged, with a password) only goes without its picture.
 */
const THUMB_WIDTH = 480;
const THUMB_QUALITY = 72;
const RENDER_TIMEOUT_MS = 15_000;
/** Beyond this a PDF is a book: the card says its pages, and drawing page 1 still costs the same. */
export const MAX_PDF_BYTES = 40 * 1024 * 1024;

export type PdfThumbnail = { made: true; pages: number } | { made: false };

/** Page 1 drawn `width` wide on white paper, as a JPEG, and how many pages the PDF has. */
async function drawFirstPage(bytes: Buffer, width: number, quality: number): Promise<{ jpeg: Buffer; pages: number }> {
  const [{ getDocument }, { createCanvas }, { default: sharp }] = await Promise.all([import('pdfjs-dist/legacy/build/pdf.mjs'), import('@napi-rs/canvas'), import('sharp')]);
  const document = await getDocument({ data: new Uint8Array(bytes), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise;
  try {
    const page = await document.getPage(1);
    const unscaled = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / unscaled.width });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext('2d');
    // A page draws on white paper; a transparent canvas would turn into black in the JPEG.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: context as unknown as CanvasRenderingContext2D, viewport }).promise;
    return { jpeg: await sharp(await canvas.encode('png')).jpeg({ quality, mozjpeg: true }).toBuffer(), pages: document.numPages };
  } finally {
    await document.destroy();
  }
}

async function render(pdfPath: string, thumbPath: string): Promise<PdfThumbnail> {
  const bytes = await readFile(pdfPath);
  if (bytes.length > MAX_PDF_BYTES) return { made: false };
  const { jpeg, pages } = await drawFirstPage(bytes, THUMB_WIDTH, THUMB_QUALITY);
  await writeFile(thumbPath, jpeg);
  return { made: true, pages };
}

/** A receipt's page 1 is read by its figures: wide enough for the small print of an invoice. */
const VOUCHER_WIDTH = 1600;
const VOUCHER_QUALITY = 85;

/** Page 1 as a JPEG within the render timeout; `null` when it does not open (damaged, with a password) or takes too long. */
async function firstPageWithin(bytes: Buffer, width: number, quality: number, label: string): Promise<Buffer | null> {
  if (bytes.length > MAX_PDF_BYTES) return null;
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), RENDER_TIMEOUT_MS);
  });
  try {
    return await Promise.race([drawFirstPage(bytes, width, quality).then(({ jpeg }) => jpeg), timeout]);
  } catch (error) {
    console.warn(`[pdf] ${label} not drawn: ${(error as Error).message}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A PDF voucher as the photo of its first page (José 22/12: «el voucher en foto o archivo pdf»), for a form that takes
 * only photos (Portal's expense). `null` when it does not open (damaged, with a password) or takes too long.
 */
export const pdfPagePhoto = (bytes: Buffer): Promise<Buffer | null> => firstPageWithin(bytes, VOUCHER_WIDTH, VOUCHER_QUALITY, 'voucher page');

/** A Drive PDF's first page for its tile (José 30/12: black boxes in the Drive), the chat card's size. */
export const pdfPreviewJpeg = (bytes: Buffer): Promise<Buffer | null> => firstPageWithin(bytes, THUMB_WIDTH, THUMB_QUALITY, 'drive preview');

export async function pdfThumbnail(pdfPath: string, thumbPath: string): Promise<PdfThumbnail> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<PdfThumbnail>((resolve) => {
    timer = setTimeout(() => resolve({ made: false }), RENDER_TIMEOUT_MS);
  });
  try {
    return await Promise.race([render(pdfPath, thumbPath), timeout]);
  } catch (error) {
    console.warn(`[pdf] sin miniatura: ${(error as Error).message}`);
    return { made: false };
  } finally {
    clearTimeout(timer);
  }
}
