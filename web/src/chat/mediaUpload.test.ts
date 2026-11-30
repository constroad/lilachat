import { afterEach, describe, expect, it, vi } from 'vitest';
import { UPLOAD_TIMEOUT_MS } from '@lilachat/shared';
import { leerRespuesta, subirArchivo } from './mediaUpload';

describe('leerRespuesta', () => {
  it('201 con el mensaje confirmado', () => {
    const r = leerRespuesta(201, JSON.stringify({ message: { seq: 7, clientKey: 'k', chatId: 'c', senderId: 'yo', kind: 'image', at: 'x' } }));
    expect(r).toMatchObject({ ok: true, mensaje: { seq: 7 } });
  });

  it('200 sin mensaje (server viejo): ok igual', () => {
    expect(leerRespuesta(200, '{}')).toEqual({ ok: true, mensaje: undefined });
  });

  it('a busy server or a proxy is retried, like the app; 413 is not; the server reason travels', () => {
    expect(leerRespuesta(503, '{"message":"Ahora no"}')).toEqual({ ok: false, message: 'Ahora no', reintentable: true });
    expect(leerRespuesta(413, '{"message":"Ese archivo pesa 2.0 GB y el máximo por archivo es 1.0 GB."}')).toEqual({ ok: false, message: 'Ese archivo pesa 2.0 GB y el máximo por archivo es 1.0 GB.', reintentable: false });
    expect(leerRespuesta(502, 'no json')).toEqual({ ok: false, message: 'No se pudo subir el archivo.', reintentable: true });
  });
});

afterEach(() => vi.unstubAllGlobals());

type Sent = { method: string; url: string; headers: Record<string, string>; body: unknown; timeout: number };

/** A fake XHR speaking tus and the complete step: it records what was sent and answers like the server. */
function tusXhr(sent: Sent[], options: { hang?: boolean } = {}) {
  let offset = 0;
  return class {
    upload = { onprogress: null as null | ((event: { loaded: number }) => void) };
    status = 0;
    responseText = '';
    timeout = 0;
    private call: Sent = { method: '', url: '', headers: {}, body: undefined, timeout: 0 };
    private answer: Record<string, string> = {};
    onload: null | (() => void) = null;
    onerror: null | (() => void) = null;
    ontimeout: null | (() => void) = null;
    open(method: string, url: string) {
      this.call = { method, url, headers: {}, body: undefined, timeout: 0 };
    }
    setRequestHeader(name: string, value: string) {
      this.call.headers[name] = value;
    }
    getResponseHeader(name: string) {
      return this.answer[name.toLowerCase()] ?? null;
    }
    send(body: unknown) {
      sent.push({ ...this.call, body, timeout: this.timeout });
      if (options.hang) return this.ontimeout?.();
      if (this.call.url.endsWith('/complete')) [this.status, this.responseText] = [201, '{"message":{"seq":9}}'];
      else if (this.call.method === 'POST') [this.status, this.answer] = [201, { location: '/api/media/tus/up1' }];
      else {
        offset += (body as Blob).size;
        this.upload.onprogress?.({ loaded: (body as Blob).size / 2 });
        [this.status, this.answer] = [204, { 'upload-offset': String(offset) }];
      }
      this.onload?.();
    }
  };
}

const bodyOf = (call: Sent) => JSON.parse(call.body as string) as Record<string, string>;

/** What the web sends has to be what the server reads (`server/src/mediaPublish.ts`). */
describe('subirArchivo', () => {
  it('sends the file in pieces, then the queue key, caption, shape, duration and the onda; reports the progress', async () => {
    const sent: Sent[] = [];
    vi.stubGlobal('XMLHttpRequest', tusXhr(sent));
    const progreso: number[] = [];

    const resultado = await subirArchivo({
      jwt: 'j',
      mime: 'audio/webm',
      chatId: 'c1',
      clientKey: 'clave-1',
      archivo: new File(['abcd'], 'nota.webm', { type: 'audio/webm' }),
      nombre: 'nota.webm',
      caption: ' hola ',
      width: 800,
      height: 600,
      durationMs: 4200,
      onda: [10, 50, 90],
      onProgreso: (razon) => progreso.push(razon),
    });

    expect(resultado).toMatchObject({ ok: true, mensaje: { seq: 9 } });
    expect(sent.map((call) => `${call.method} ${call.url}`)).toEqual(['POST /api/media/tus', 'PATCH /api/media/tus/up1', 'POST /api/media/complete']);
    expect(sent[0]!.headers).toMatchObject({ Authorization: 'Bearer j', 'Upload-Length': '4' });
    expect(bodyOf(sent[2]!)).toEqual({ chatId: 'c1', clientKey: 'clave-1', fileName: 'nota.webm', mimeType: 'audio/webm', caption: ' hola ', width: '800', height: '600', durationMs: '4200', onda: '10,50,90', uploadId: 'up1' });
    expect(progreso).toEqual([0.5, 1, 1]);
  });

  it('José 20/11: a stalled upload says so instead of staying silent, with the shared ceiling', async () => {
    const sent: Sent[] = [];
    vi.stubGlobal('XMLHttpRequest', tusXhr(sent, { hang: true }));

    const result = await subirArchivo({ jwt: 'j', mime: 'video/mp4', chatId: 'c1', clientKey: 'k', archivo: new File(['abc'], 'video.mp4', { type: 'video/mp4' }), nombre: 'video.mp4', onProgreso: () => undefined });

    expect(result).toEqual({ ok: false, message: 'Sin conexión. Se reintenta solo.', reintentable: true });
    expect(sent[0]!.timeout).toBe(UPLOAD_TIMEOUT_MS);
  });

  it('un archivo vacío no sale: lo corta la misma validación del server', async () => {
    const sent: Sent[] = [];
    vi.stubGlobal('XMLHttpRequest', tusXhr(sent));

    const resultado = await subirArchivo({ jwt: 'j', mime: 'text/plain', chatId: 'c1', clientKey: 'k', archivo: new File([], 'vacio.txt', { type: 'text/plain' }), nombre: 'vacio.txt', onProgreso: () => undefined });

    expect(resultado).toMatchObject({ ok: false, reintentable: false });
    expect(sent).toHaveLength(0);
  });
});

// José 13/11: the chat camera of the web (PWA on iPhone) stamps like the APK's: the stamp rides beside the shot.
describe('subirArchivo con el sello de la cámara', () => {
  it('a shot of the camera sends its stamp; a picked file sends none', async () => {
    const { withStamp } = await import('./camera/shotStamp');
    const sent: Sent[] = [];
    vi.stubGlobal('XMLHttpRequest', tusXhr(sent));
    const base = { jwt: 'j', mime: 'image/jpeg', chatId: 'c1', nombre: 'foto.jpg', onProgreso: () => undefined };
    const shot = withStamp(new File(['abc'], 'foto.jpg', { type: 'image/jpeg' }), { timemark: true, point: null, logo: true, takenAt: '2026-11-13T15:00:00.000Z' });

    await subirArchivo({ ...base, clientKey: 'k1', archivo: shot });
    await subirArchivo({ ...base, clientKey: 'k2', archivo: new File(['abc'], 'foto.jpg', { type: 'image/jpeg' }) });

    const [stamped, plain] = sent.filter((call) => call.url.endsWith('/complete')).map(bodyOf);
    expect(stamped!.stamp).toBeTruthy();
    expect(stamped!.logo).toBe('1');
    expect(stamped!.takenAt).toBe('2026-11-13T15:00:00.000Z');
    expect(plain!.stamp).toBeUndefined();
  });
});
