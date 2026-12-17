import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandOutcome, FieldJob, ShortcutRow } from '@lilachat/shared';

/** José 17/12: what a plant worker registers without signal stays on the phone and leaves once, by the field queue. */
const phone = vi.hoisted(() => ({ disk: new Map<string, string>(), rows: new Map<string, string>(), connected: false, onConnect: [] as (() => void)[], network: undefined as ((reading: object) => void) | undefined }));
const calls = vi.hoisted(() => ({ runShortcut: vi.fn(), openQueuedForm: vi.fn(), sendFormPhoto: vi.fn(), submitAppForm: vi.fn(), refreshAppForm: vi.fn(), askFormCopies: vi.fn() }));
vi.mock('../commandsApi', () => calls);
vi.mock('../../shrinkPhoto', () => ({ shrinkPhotoFile: async (photo: object) => ({ ...photo, sizeBytes: 1, temporary: false }) }));
vi.mock('../../socketClient', () => ({ getSocket: () => ({ connected: phone.connected }), alConectar: (listener: () => void) => void phone.onConnect.push(listener) }));
vi.mock('../../../auth/credentialStore', () => ({ loadCredential: async () => ({ jwt: 'jwt' }) }));
vi.mock('../../../ui/reportarError', () => ({ reportarError: (_where: string, error: unknown) => { throw error; } }));
vi.mock('expo-crypto', () => ({ randomUUID: () => crypto.randomUUID() }));
vi.mock('expo-network', () => ({ addNetworkStateListener: (listener: (reading: object) => void) => void (phone.network = listener), getNetworkStateAsync: () => new Promise(() => undefined) }));
vi.mock('@react-native-async-storage/async-storage', () => ({ default: { getItem: async (key: string) => phone.rows.get(key) ?? null, setItem: async (key: string, value: string) => void phone.rows.set(key, value), removeItem: async (key: string) => void phone.rows.delete(key) } }));
vi.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'doc/',
  makeDirectoryAsync: async () => undefined,
  copyAsync: async ({ from, to }: { from: string; to: string }) => void phone.disk.set(to, phone.disk.get(from) ?? ''),
  moveAsync: async ({ from, to }: { from: string; to: string }) => { phone.disk.set(to, phone.disk.get(from)!); phone.disk.delete(from); },
  deleteAsync: async (uri: string) => [...phone.disk.keys()].filter((key) => key === uri || (uri.endsWith('/') && key.startsWith(uri))).forEach((key) => phone.disk.delete(key)),
  getInfoAsync: async (uri: string) => ({ exists: phone.disk.has(uri) }),
  readAsStringAsync: async (uri: string) => { if (!phone.disk.has(uri)) throw new Error('missing'); return phone.disk.get(uri); },
  writeAsStringAsync: async (uri: string, text: string) => void phone.disk.set(uri, text),
  readDirectoryAsync: async (folder: string) => [...phone.disk.keys()].filter((key) => key.startsWith(folder)).map((key) => key.slice(folder.length)),
}));

const row: ShortcutRow = { kind: 'shortcut', appId: 'app', appName: 'Inframaq', key: 'registrar_medida_tanque', name: 'Medir tanque' };
const scope = { workspaceId: 's1' };
const form = { id: row.key, title: 'Medir tanque', schema: { type: 'object', properties: { nivelCm: { type: 'number', title: 'Nivel' } }, required: ['nivelCm'] } };
const opened = { ok: true, data: { commandId: 'run1', appId: 'app', appName: 'Inframaq', outcome: 'form', response: { responseType: 'form', form } } as unknown as CommandOutcome };
const saved = { ok: true, outcome: { ...opened.data, outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Listo' } } };
const COPY = `doc/form-copies/copy-s-s1.app.${row.key}.json`;

/** The app opened again: the memory is new and the disk is the same. */
async function openApp() {
  vi.resetModules();
  phone.onConnect = [];
  const store = await import('./formDeskStore');
  const queue = await import('../../../spaces/clients/fieldQueueStore');
  return { ...store, queue, vault: await import('./formVault') };
}
const signal = (online: boolean) => {
  phone.connected = online;
  phone.network?.({ isConnected: online, isInternetReachable: online });
  if (online) phone.onConnect.forEach((listener) => listener());
};
async function registerOffline(app: Awaited<ReturnType<typeof openApp>>) {
  signal(false);
  const reply = await app.formDesk.open(scope, row);
  if (!reply.ok) throw new Error('closed');
  const answer = { commandId: reply.data.commandId, appName: 'Inframaq', command: '', state: 'form' as const, response: reply.data.response, row };
  phone.disk.set('cache/wincha.jpg', 'bytes');
  const shot = (await app.formDesk.keepPhoto(answer.commandId, { uri: 'cache/wincha.jpg', mime: 'image/jpeg' }, { stamp: 'hour' })) as { fileId: string };
  return app.formDesk.submit(answer, { nivelCm: '40', foto: shot.fileId });
}
const waiting = async (app: Awaited<ReturnType<typeof openApp>>): Promise<readonly FieldJob[]> => app.queue.fieldQueueLoaded();
const photos = () => [...phone.disk.keys()].filter((key) => key.startsWith('doc/field-queue/'));

// Each opening loads the modules again: with the Mac busy, more than the 5 s by default (gates of 17/12).
vi.setConfig({ testTimeout: 30_000 });

describe('the forms of the ⚡ without signal on the phone', () => {
  beforeEach(() => {
    phone.disk.clear();
    phone.rows.clear();
    Object.values(calls).forEach((call) => call.mockReset());
    calls.runShortcut.mockResolvedValue(opened);
    calls.openQueuedForm.mockResolvedValue(opened);
    calls.sendFormPhoto.mockResolvedValue({ ok: true, fileId: 'srv' });
    calls.submitAppForm.mockResolvedValue(saved);
  });

  it('closed and opened again, it leaves with its photo and its hour, once, and nothing of it stays', async () => {
    const first = await openApp();
    await first.formDesk.open(scope, row);
    expect(await registerOffline(first)).toMatchObject({ done: true, kept: true });
    expect(calls.submitAppForm).not.toHaveBeenCalled();
    const second = await openApp();
    expect(await waiting(second)).toHaveLength(1);
    signal(true);
    await vi.waitFor(() => expect(calls.submitAppForm).toHaveBeenCalledTimes(1));
    expect(calls.sendFormPhoto.mock.calls[0]![4]).toMatchObject({ stamp: 'taken', takenAt: expect.any(String) });
    expect(calls.submitAppForm.mock.calls[0]).toMatchObject(['jwt', scope, 'run1', { nivelCm: '40', foto: 'srv' }, { doneAt: expect.any(String) }]);
    await vi.waitFor(async () => expect(await waiting(second)).toEqual([]));
    await vi.waitFor(() => expect(photos()).toEqual([]));
  });

  it('with signal it goes at once and the queue keeps nothing', async () => {
    const app = await openApp();
    signal(true);
    const reply = await app.formDesk.open(scope, row);
    const answer = { commandId: 'run1', appName: 'Inframaq', command: '', state: 'form' as const, response: reply.ok ? reply.data.response : undefined, row };
    expect(await app.formDesk.submit(answer, { nivelCm: '40' })).toMatchObject({ done: true });
    expect(calls.submitAppForm).toHaveBeenCalledTimes(1);
    expect(await waiting(app)).toEqual([]);
  });

  it('a refusal stays with its reason; discarding it deletes its photo', async () => {
    const app = await openApp();
    await app.formDesk.open(scope, row);
    await registerOffline(app);
    calls.submitAppForm.mockResolvedValue({ ok: false, status: 422, errors: { nivelCm: 'Pasa del alto del tanque.' } });
    signal(true);
    await vi.waitFor(async () => expect((await waiting(app))[0]?.refusal).toBe('Pasa del alto del tanque.'));
    expect(await app.formDesk.reopen((await waiting(app))[0]!)).toMatchObject({ values: { nivelCm: '40' } });
    await app.queue.discardFieldWork((await waiting(app))[0]!.key);
    expect(photos()).toEqual([]);
  });

  it('an action no longer offered, a place refused and signing out delete the copies', async () => {
    const app = await openApp();
    const groups = [{ appId: 'app', appName: 'Inframaq', commands: [], shortcuts: [{ key: row.key, name: row.name }] }];
    await app.formDesk.open(scope, row);
    await app.actionsWithCopy(scope, { ok: true, data: { groups } });
    await vi.waitFor(async () => expect(await app.actionsWithCopy(scope, { ok: false })).toEqual(groups));
    expect(phone.disk.has(COPY)).toBe(true);
    await app.actionsWithCopy(scope, { ok: true, data: { groups: [] } });
    await vi.waitFor(() => expect(phone.disk.has(COPY)).toBe(false));
    await app.formDesk.open(scope, row);
    await app.actionsWithCopy(scope, { ok: false, status: 403 });
    expect(phone.disk.has(COPY)).toBe(false);
    await app.formDesk.open(scope, row);
    await app.vault.forgetFormCopies();
    expect([...phone.disk.keys()].filter((key) => key.startsWith('doc/form-copies/'))).toEqual([]);
  });
});
