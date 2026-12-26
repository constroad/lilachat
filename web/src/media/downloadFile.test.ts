import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { downloadFile } from './downloadFile';

/** What the page did: each link it clicked (its address and the name it asked for) and each window it opened. */
let clicked: { href: string; download: string; target: string }[] = [];

beforeEach(() => {
  clicked = [];
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    clicked.push({ href: this.href, download: this.download, target: this.target });
  });
  URL.createObjectURL = vi.fn(() => 'blob:obrix/1');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('downloadFile (José 25/12: «Descargar» opened the viewer)', () => {
  it('asks our server for the file as a download with its own name, and stays on the page', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);

    await downloadFile('https://obrix.constroad.com/media/a1/b2.docx', 'Informe_rendimiento_Aucallama.docx');

    expect(clicked).toEqual([{ href: 'https://obrix.constroad.com/media/a1/b2.docx?download=Informe_rendimiento_Aucallama.docx', download: 'Informe_rendimiento_Aucallama.docx', target: '' }]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('brings a file from another host into the page and saves it, instead of navigating to it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(new Blob(['bytes']), { status: 200 })));

    await downloadFile('https://lila.constroad.com/files/x/planilla', 'Planilla.xlsx');

    expect(clicked).toEqual([{ href: 'blob:obrix/1', download: 'Planilla.xlsx', target: '' }]);
  });

  it('opens it in a new tab only when the other host does not let the page read it', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    const open = vi.spyOn(window, 'open').mockReturnValue(null);

    await downloadFile('https://otro.example/f.zip', 'f.zip');

    expect(clicked).toEqual([]);
    expect(open).toHaveBeenCalledWith('https://otro.example/f.zip', '_blank', 'noopener');
  });

  it('keeps a link that already asks for a download as it is', async () => {
    await downloadFile('/media/a/b.pdf?download=Acta.pdf', 'Acta.pdf');
    expect(clicked).toEqual([{ href: `${location.origin}/media/a/b.pdf?download=Acta.pdf`, download: 'Acta.pdf', target: '' }]);
  });

  it('saves a file the page already holds (a secret chat) straight away', async () => {
    await downloadFile('blob:obrix/secret', 'Contrato.pdf');
    expect(clicked).toEqual([{ href: 'blob:obrix/secret', download: 'Contrato.pdf', target: '' }]);
  });
});
