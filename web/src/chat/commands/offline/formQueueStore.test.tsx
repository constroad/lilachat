import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandOutcome, ShortcutRow } from '@lilachat/shared';
import { fakeCaches } from '../../../test/fakeCaches';

const calls = vi.hoisted(() => ({ runShortcut: vi.fn(), openQueuedForm: vi.fn(), sendFormPhoto: vi.fn(), submitAppForm: vi.fn(), refreshAppForm: vi.fn(), askFormCopies: vi.fn(), uploadFormPhoto: vi.fn(), previewAppForm: vi.fn(), readFormPlace: vi.fn(), readPhotoOfForm: vi.fn() }));
vi.mock('../commandsApi', () => calls);
vi.mock('../../shrinkPhoto', () => ({ shrinkPhotoBlob: async (blob: Blob, name: string) => ({ blob, name, mime: blob.type }) }));
vi.mock('../../../useSocket', () => ({ currentSocket: () => null }));

/** José 17/12: what a plant worker registers without signal stays on the phone, outlives the page and goes once. */
const row: ShortcutRow = { kind: 'shortcut', appId: 'app', appName: 'Inframaq', key: 'registrar_medida_tanque', name: 'Medir tanque' };
const scope = { workspaceId: 's1' };
const form = { id: row.key, title: 'Medir tanque', schema: { type: 'object', properties: { nivelCm: { type: 'number', title: 'Nivel' }, nota: { type: 'string', title: 'Nota' }, foto: { type: 'string', format: 'uri', title: 'Foto', 'x-input': 'photo' } }, required: ['nivelCm'] }, compact: true };
const opened = { ok: true, data: { commandId: 'run1', appId: 'app', appName: 'Inframaq', outcome: 'form', response: { responseType: 'form', form } } as unknown as CommandOutcome };
const NO_NETWORK = { ok: false, status: 0, message: 'Sin conexión' };
const saved = { ok: true, outcome: { ...opened.data, outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'Listo' } } };
const photo = () => new File(['x'], 'wincha.jpg', { type: 'image/jpeg' });

let pages: { unmount: () => void }[] = [];
async function openPage(userId = 'ana', jwt = 'jwt') {
  vi.resetModules();
  const store = await import('./formQueueStore');
  const { KeptFormsBand } = await import('./KeptForms');
  const page = renderHook((props: { jwt: string; userId: string | null }) => store.useFormQueueStart(props.jwt, props.userId), { initialProps: { jwt, userId } });
  pages.push(page);
  await act(async () => new Promise((resolve) => setTimeout(resolve, 10)));
  return { store, page, KeptFormsBand };
}
const answerOf = (reply: { ok: true; data: CommandOutcome } | { ok: false }) => {
  if (!reply.ok) throw new Error('closed');
  return { commandId: reply.data.commandId, appName: 'Inframaq', command: '', state: 'form' as const, response: reply.data.response, row };
};
async function registerOffline(store: Awaited<ReturnType<typeof openPage>>['store']) {
  calls.runShortcut.mockResolvedValue(NO_NETWORK);
  calls.openQueuedForm.mockResolvedValue(NO_NETWORK);
  const answer = answerOf(await store.formDesk.open(scope, row));
  const shot = (await store.formDesk.keepPhoto(answer.commandId, photo(), { stamp: 'hour' })) as { fileId: string };
  await act(async () => void (await store.formDesk.submit(answer, { nivelCm: '40', foto: shot.fileId })));
}

describe('the forms of the ⚡ without signal in the browser', () => {
  let aside: ReturnType<typeof fakeCaches>;
  beforeEach(() => {
    aside = fakeCaches();
    URL.createObjectURL = () => 'blob:kept';
    URL.revokeObjectURL = () => undefined;
    Object.values(calls).forEach((call) => call.mockReset());
    calls.runShortcut.mockResolvedValue(opened);
    calls.sendFormPhoto.mockResolvedValue({ ok: true, fileId: 'srv' });
    calls.submitAppForm.mockResolvedValue(saved);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
  });
  afterEach(() => {
    pages.forEach((page) => page.unmount());
    pages = [];
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('closed and opened again, it leaves by itself with its photo and the hour it was done, once', async () => {
    const first = await openPage();
    await first.store.formDesk.open(scope, row);
    await registerOffline(first.store);
    first.page.unmount();
    calls.openQueuedForm.mockReset().mockResolvedValue(opened);
    const second = await openPage();
    await waitFor(() => expect(calls.submitAppForm).toHaveBeenCalledTimes(1));
    expect(calls.sendFormPhoto.mock.calls.at(-1)![4]).toMatchObject({ stamp: 'taken', takenAt: expect.any(String) });
    expect(calls.submitAppForm.mock.calls[0]).toMatchObject(['jwt', scope, 'run1', { nivelCm: '40', foto: 'srv' }, { doneAt: expect.any(String) }]);
    await waitFor(() => expect(aside.kept().filter((key) => !key.startsWith('copy:'))).toEqual([]));
    render(<second.KeptFormsBand jwt="jwt" />);
    expect(screen.getByTestId('franja-registros').textContent).toContain('Enviado: Medir tanque');
    expect(screen.getByTestId('franja-marca-done')).toBeInTheDocument();
  });

  it('what the app refuses is seen with its reason, and can be discarded with its photo', async () => {
    const { store, KeptFormsBand } = await openPage();
    await store.formDesk.open(scope, row);
    await registerOffline(store);
    calls.openQueuedForm.mockResolvedValue(opened);
    calls.submitAppForm.mockResolvedValue({ ok: false, status: 422, errors: { nivelCm: 'Pasa del alto del tanque.' } });
    render(<KeptFormsBand jwt="jwt" />);
    expect(screen.getByTestId('franja-registros').textContent).toBe('1 registro por enviar');
    await act(async () => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(screen.getByTestId('franja-registros').textContent).toBe('1 registro por revisar'), { timeout: 6000 });
    // One refused is never a check (José 17/12).
    expect(screen.getByTestId('franja-marca-alert')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('franja-registros'));
    expect(screen.getByTestId('registro-refused').textContent).toContain('Pasa del alto del tanque.');
    fireEvent.click(screen.getByTestId('btn-corregir-registro'));
    await waitFor(() => expect((screen.getByTestId('campo-nivelCm') as HTMLInputElement).value).toBe('40'));
    expect(screen.getByTestId('tomar-foto').textContent).toContain('Cambiar foto');
    expect(screen.getByTestId('tomar-foto').closest('.rounded-2xl')!.querySelector('img')).not.toBeNull();
    fireEvent.click(screen.getByTestId('btn-cerrar-overlay'));
    await waitFor(() => fireEvent.click(screen.getByTestId('franja-registros')));
    fireEvent.click(screen.getByTestId('btn-descartar-registro'));
    await act(async () => fireEvent.click(screen.getByTestId('btn-confirmar')));
    await waitFor(() => expect(aside.kept().filter((key) => !key.startsWith('copy:'))).toEqual([]));
  });

  it('the actions of a place stay for when there is no signal; losing the place or an action deletes its copies', async () => {
    const { store } = await openPage();
    const groups = [{ appId: 'app', appName: 'Inframaq', commands: [], shortcuts: [{ key: row.key, name: row.name }] }];
    await store.formDesk.open(scope, row);
    expect(await store.actionsWithCopy(scope, { ok: true, data: { groups } })).toEqual(groups);
    expect(await store.actionsWithCopy(scope, NO_NETWORK as never)).toEqual(groups);
    expect(aside.kept()).toContain(`copy:s-s1.app.${row.key}`);
    await store.actionsWithCopy(scope, { ok: true, data: { groups: [] } });
    await waitFor(() => expect(aside.kept()).not.toContain(`copy:s-s1.app.${row.key}`));
    await store.actionsWithCopy(scope, { ok: false, status: 403, message: 'no' });
    expect(await store.actionsWithCopy(scope, NO_NETWORK as never)).toBeNull();
  });

  it('opened without signal there is no session yet: the copy opens all the same, and another person sees nothing', async () => {
    const first = await openPage();
    await first.store.formDesk.open(scope, row);
    first.page.unmount();
    const cold = await openPage('ana', '');
    expect(await cold.store.formDesk.open(scope, row)).toMatchObject({ ok: true, data: { commandId: expect.stringMatching(/^offline-/) } });
    cold.page.unmount();
    const other = await openPage('luis', '');
    expect((await other.store.formDesk.open(scope, row)).ok).toBe(false);
  });

  it('signing out deletes everything', async () => {
    const { store } = await openPage();
    await store.formDesk.open(scope, row);
    await registerOffline(store);
    const { borrarBaseDe } = await import('../../../local/baseLocal');
    await borrarBaseDe('ana');
    expect(aside.kept()).toEqual([]);
  });
});
