import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A tiny phone: what lives in Downloads, what the system's «Guardar» returns, and what each step did. */
const phone = vi.hoisted(() => ({
  downloads: new Map<string, string>(),
  downloadsWritable: true,
  picked: { resultCode: -1, data: 'content://docs/Informe.docx' } as { resultCode: number; data?: string },
  written: new Map<string, string>(),
  fetched: [] as string[],
  intents: [] as { action: string; params: Record<string, unknown> }[],
  removed: [] as string[],
  failDownload: false,
}));

vi.mock('expo-file-system', () => {
  const DOWNLOADS = 'file:///storage/emulated/0/Download/';
  const pathOf = (parts: unknown[]) => {
    const joined = parts.map((part) => (typeof part === 'string' ? part : (part as { uri: string }).uri)).join('/');
    if (!joined.includes(':///')) return joined;
    const [scheme, rest] = joined.split(':///');
    return `${scheme}:///${rest!.replace(/\/{2,}/g, '/')}`;
  };
  class File {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = pathOf(parts);
    }
    get name() {
      return decodeURIComponent(this.uri.split('/').pop() ?? '');
    }
    static async downloadFileAsync(url: string, to: File) {
      if (phone.failDownload) throw new Error('UnableToDownload: 404');
      phone.fetched.push(url);
      phone.written.set(to.uri, `bytes of ${url}`);
      return to;
    }
    /** Asynchronous on the phone: it reads the source only after a pause. */
    async copy(to: File) {
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (!phone.written.has(this.uri)) throw new Error('source is gone');
      if (to.uri.startsWith(DOWNLOADS)) phone.downloads.set(to.name, phone.written.get(this.uri) ?? '');
      else phone.written.set(to.uri, phone.written.get(this.uri) ?? '');
    }
    async bytes() {
      return new TextEncoder().encode(phone.written.get(this.uri) ?? '');
    }
    write(bytes: Uint8Array) {
      phone.written.set(this.uri, new TextDecoder().decode(bytes));
    }
    delete() {
      phone.removed.push(this.uri);
      phone.written.delete(this.uri);
    }
  }
  class Directory {
    uri: string;
    constructor(...parts: unknown[]) {
      this.uri = pathOf(parts);
    }
    get exists() {
      return true;
    }
    create() {}
    list() {
      if (this.uri.startsWith(DOWNLOADS.slice(0, -1))) return [...phone.downloads.keys()].map((name) => new File(DOWNLOADS, name));
      return [];
    }
    createFile(name: string) {
      if (this.uri.startsWith(DOWNLOADS.slice(0, -1))) {
        if (!phone.downloadsWritable) throw new Error('Missing WRITE permission');
        phone.downloads.set(name, '');
      }
      return new File(this.uri, name);
    }
  }
  return { File, Directory, Paths: { cache: new Directory('file:///cache/') } };
});
vi.mock('expo-intent-launcher', () => ({
  startActivityAsync: async (action: string, params: Record<string, unknown>) => {
    phone.intents.push({ action, params });
    return phone.picked;
  },
}));

const { saveToDownloads } = await import('./saveToDownloads');

const report = { url: 'https://obrix.constroad.com/media/a1/b2.docx', cuando: new Date(2026, 11, 25), seq: 7, mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', nombre: 'Informe_rendimiento_Aucallama.docx' };

describe('saveToDownloads', () => {
  beforeEach(() => {
    phone.downloads = new Map();
    phone.downloadsWritable = true;
    phone.picked = { resultCode: -1, data: 'content://docs/Informe.docx' };
    phone.written = new Map();
    phone.fetched = [];
    phone.intents = [];
    phone.removed = [];
    phone.failDownload = false;
  });

  it('leaves the file in Downloads with its own name, without asking anything (José 25/12)', async () => {
    const saved = await saveToDownloads(report);
    expect(saved).toEqual({ ok: true, name: "Informe_rendimiento_Aucallama.docx" });
    expect(phone.downloads.get('Informe_rendimiento_Aucallama.docx')).toBe(`bytes of ${report.url}`);
    expect(phone.intents).toEqual([]);
  });

  it('downloads the file itself, not the link that a browser would take', async () => {
    await saveToDownloads(report);
    expect(phone.fetched).toEqual([report.url]);
  });

  it('never writes over a file already there', async () => {
    phone.downloads.set('Informe_rendimiento_Aucallama.docx', 'the first one');

    const saved = await saveToDownloads(report);

    expect(saved).toEqual({ ok: true, name: 'Informe_rendimiento_Aucallama (1).docx' });
    expect(phone.downloads.get('Informe_rendimiento_Aucallama.docx')).toBe('the first one');
  });

  it('removes its working copy', async () => {
    await saveToDownloads(report);
    expect(phone.removed).toHaveLength(1);
    expect(phone.written.size).toBe(0);
  });

  it('asks the system where to save it when Downloads cannot be written', async () => {
    phone.downloadsWritable = false;

    const saved = await saveToDownloads(report);

    expect(saved).toEqual({ ok: true, name: 'Informe_rendimiento_Aucallama.docx' });
    expect(phone.intents[0]).toEqual({
      action: 'android.intent.action.CREATE_DOCUMENT',
      params: { category: 'android.intent.category.OPENABLE', type: report.mime, extra: { 'android.intent.extra.TITLE': 'Informe_rendimiento_Aucallama.docx' } },
    });
    expect(phone.written.get('content://docs/Informe.docx')).toBe(`bytes of ${report.url}`);
  });

  it('says nothing went wrong when the person closes the system screen', async () => {
    phone.downloadsWritable = false;
    phone.picked = { resultCode: 0 };

    expect(await saveToDownloads(report)).toEqual({ ok: false, cancelled: true });
  });

  it('says it in words when the file does not come', async () => {
    phone.failDownload = true;
    expect(await saveToDownloads(report)).toEqual({ ok: false, reason: 'No pudimos descargar el archivo. Revisa la señal.' });
  });

  it('copies a secret chat file that is already on the phone', async () => {
    phone.written.set('file:///data/secret/x.pdf', 'clear bytes');

    const saved = await saveToDownloads({ ...report, url: 'file:///data/secret/x.pdf', nombre: 'Contrato.pdf', mime: 'application/pdf' });

    expect(saved).toEqual({ ok: true, name: 'Contrato.pdf' });
    expect(phone.downloads.get('Contrato.pdf')).toBe('clear bytes');
    expect(phone.fetched).toEqual([]);
  });
});
