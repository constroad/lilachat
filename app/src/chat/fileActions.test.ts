import { beforeEach, describe, expect, it, vi } from 'vitest';

const phone = vi.hoisted(() => ({ toasts: [] as string[], saved: { ok: true, name: 'Foto.jpg' } as unknown, asked: [] as unknown[] }));
vi.mock('react-native', () => ({ ToastAndroid: { SHORT: 0, LONG: 1, show: (text: string) => phone.toasts.push(text) } }));
vi.mock('./saveToDownloads', () => ({ saveToDownloads: async (file: unknown) => (phone.asked.push(file), phone.saved) }));
vi.mock('./guardarYCompartir', () => ({ abrirConOtraApp: vi.fn() }));
vi.mock('../ui/ask/alert', () => ({ Alert: { alert: vi.fn() } }));

const { downloadToPhone } = await import('./fileActions');
const photo = { url: 'https://portal.test/evidence/1', cuando: new Date(2026, 11, 25), seq: 0, mime: 'image/jpeg', nombre: 'Foto.jpg' };

/** José 25/12: every «Descargar» of Obrix saves to Downloads and says so. */
describe('downloadToPhone', () => {
  beforeEach(() => {
    phone.toasts = [];
    phone.asked = [];
  });

  it('says it is downloading, then where the file went', async () => {
    phone.saved = { ok: true, name: 'Foto.jpg' };
    const onError = vi.fn();

    await downloadToPhone(photo, onError);

    expect(phone.asked).toEqual([photo]);
    expect(phone.toasts).toEqual(['Descargando…', 'Guardado en Descargas: Foto.jpg']);
    expect(onError).not.toHaveBeenCalled();
  });

  it('hands a failure to the screen that asked', async () => {
    phone.saved = { ok: false, reason: 'No pudimos descargar el archivo. Revisa la señal.' };
    const onError = vi.fn();

    await downloadToPhone(photo, onError);

    expect(onError).toHaveBeenCalledWith('No pudimos descargar el archivo. Revisa la señal.');
  });

  it('says nothing more when the person closes the system screen', async () => {
    phone.saved = { ok: false, cancelled: true };
    const onError = vi.fn();

    await downloadToPhone(photo, onError);

    expect(onError).not.toHaveBeenCalled();
    expect(phone.toasts).toEqual(['Descargando…']);
  });
});
