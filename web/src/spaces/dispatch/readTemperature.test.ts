import { afterEach, describe, expect, it, vi } from 'vitest';
import { readTemperature } from './dispatchApi';

vi.mock('../clients/useDriveUpload', async (original) => ({ ...(await original<object>()), prepared: async (file: File) => ({ source: { blob: file, name: file.name }, facts: {} }) }));
afterEach(() => vi.unstubAllGlobals());

const place = { jwt: 'qa', spaceId: 's1' } as Parameters<typeof readTemperature>[0];
const photo = () => new File(['x'], 'a.jpg', { type: 'image/jpeg' });
const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });

describe('the thermometer read by agentes', () => {
  it('one photo it could not read in time does not turn the next ones off: `unavailable` is also a slow model (16/12)', async () => {
    const answers = [{ temperature_c: null, reason: 'unavailable' }, { temperature_c: 146, reason: null }];
    const asked = vi.fn(async (url: string) => json(String(url).endsWith('/photo') ? { fileId: 'f1' } : answers.shift()));
    vi.stubGlobal('fetch', asked);
    const readings = () => asked.mock.calls.filter(([url]) => String(url).endsWith('/thermometer')).length;
    expect((await readTemperature(place, photo())).value).toBeNull();
    expect(readings()).toBe(1);
    expect(await readTemperature(place, photo())).toEqual({ value: 146, message: '' });
    expect(readings()).toBe(2);
  });
});
