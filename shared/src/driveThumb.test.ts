import { describe, expect, it } from 'vitest';
import { isPictureAddress, nextThumbIndex, thumbCandidates } from './driveThumb.js';

/**
 * José 30/12 (Aucallama, Pachacamac): the Drive's PDFs were black boxes with a broken-image icon. Portal stores the
 * file itself as `thumbnailUrl` when it has no preview yet (`registerLilaMedia`: `thumbnailUrl || url`), so the tile
 * drew a PDF (or an MP4) inside an <img>. A tile only tries real pictures, and a failed one falls to the next.
 */
const LILA = 'https://lila.constroad.com/files/companies/acme/service/s1';

describe('thumbCandidates', () => {
  it('drops a PDF whose «thumbnail» is the PDF itself (Portal had none)', () => {
    // Arrange
    const pdf = { url: `${LILA}/Formato Control.pdf`, mime: 'application/pdf', thumbUrl: `${LILA}/Formato Control.pdf` };
    // Act / Assert
    expect(thumbCandidates(pdf)).toEqual([]);
  });

  it('keeps a PDF preview lila drew', () => {
    const pdf = { url: `${LILA}/acta.pdf`, mime: 'application/pdf', thumbUrl: `${LILA}/.thumbs/thumb_acta_0123456789.jpg` };
    expect(thumbCandidates(pdf)).toEqual([pdf.thumbUrl]);
  });

  it('drops a video whose «thumbnail» is the MP4 (any query string aside)', () => {
    const video = { url: `${LILA}/riego.mp4`, mime: 'video/mp4', thumbUrl: `${LILA}/riego-copia.MP4?v=2` };
    expect(thumbCandidates(video)).toEqual([]);
  });

  it('tries the photo itself after its thumbnail, once', () => {
    const photo = { url: `${LILA}/tramo.jpg`, mime: 'image/jpeg', thumbUrl: `${LILA}/.thumbs/thumb_tramo_0123456789.jpg` };
    expect(thumbCandidates(photo)).toEqual([photo.thumbUrl, photo.url]);
    expect(thumbCandidates({ ...photo, thumbUrl: photo.url })).toEqual([photo.url]);
  });

  it('reads a photo Android sent as octet-stream by its extension', () => {
    expect(thumbCandidates({ url: `${LILA}/foto.jpeg`, mime: 'application/octet-stream' })).toEqual([`${LILA}/foto.jpeg`]);
  });

  it('gives nothing to a spreadsheet without a thumbnail, and nothing for a non-web address', () => {
    expect(thumbCandidates({ url: `${LILA}/metrado.xlsx`, mime: 'application/vnd.ms-excel' })).toEqual([]);
    expect(thumbCandidates({ url: `${LILA}/a.pdf`, mime: 'application/pdf', thumbUrl: 'javascript:alert(1)' })).toEqual([]);
  });
});

describe('isPictureAddress', () => {
  it('refuses files that are never a picture and accepts the rest (a preview route has no extension)', () => {
    expect(isPictureAddress(`${LILA}/a.pdf`)).toBe(false);
    expect(isPictureAddress(`${LILA}/a.docx#x`)).toBe(false);
    expect(isPictureAddress(`${LILA}/.thumbs/a.jpg`)).toBe(true);
    expect(isPictureAddress('https://obrix.constroad.com/drive-preview/abc?u=x.pdf')).toBe(true);
  });
});

describe('nextThumbIndex', () => {
  it('moves past the failed picture and ends at the placeholder (-1)', () => {
    expect(nextThumbIndex(0, 2)).toBe(1);
    expect(nextThumbIndex(1, 2)).toBe(-1);
    expect(nextThumbIndex(-1, 2)).toBe(-1);
    expect(nextThumbIndex(0, 0)).toBe(-1);
  });
});
