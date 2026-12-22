import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FormDesk, type FormDeskDeps } from './formDesk';
import { formCopyKey, placedCopyKey, type SavedForm } from './formSends';
import type { FieldJob } from './fieldQueue';
import type { AppForm } from './appForms';
import type { ShortcutRow } from './appActions';
import type { EphemeralAnswer } from './botCommands';

const row: ShortcutRow = { kind: 'shortcut', appId: 'app', appName: 'Inframaq', key: 'registrar_recepcion_material', name: 'Ingreso de material' };
const scope = { workspaceId: 's1' };
const formOf = (extra: object = {}) => ({ id: row.key, title: 'Ingreso', schema: { type: 'object', properties: { duenoId: { type: 'string', oneOf: [{ const: 'a', title: 'A' }], 'x-refresh': true }, ...extra } } }) as unknown as AppForm;
const formReply = (form = formOf(), commandId = 'run1') => ({ ok: true as const, data: { commandId, appId: 'app', appName: 'Inframaq', outcome: 'form' as const, response: { responseType: 'form' as const, form } } });
const NO_ANSWER = { ok: false as const, status: 0, message: 'Sin conexión' };
const done = { ok: true as const, outcome: { commandId: 'run1', appId: 'app', appName: 'Inframaq', outcome: 'ephemeral' as const, response: { responseType: 'ephemeral' as const, text: 'Registrado' } } };

function setup(over: Partial<FormDeskDeps<string>['wire']> = {}) {
  const copies = new Map<string, SavedForm>();
  const jobs = new Map<string, FieldJob>();
  const log: string[] = [];
  const dropped: string[] = [];
  let keys = 0;
  const wire = {
    online: () => true, open: vi.fn(async () => formReply()), refresh: vi.fn(async () => formReply(formOf({ materialId: { type: 'string', title: 'Material' } }))),
    upload: vi.fn(async () => ({ ok: true as const, fileId: 'srv' })), submit: vi.fn(async () => { log.push('submit'); return done; }), prepare: vi.fn(async () => null), ...over,
  } as FormDeskDeps<string>['wire'];
  const desk = new FormDesk<string>({
    vault: { readCopy: async (key) => copies.get(key) ?? null, writeCopy: async (key, copy) => void copies.set(key, copy), keepFile: async (name) => ({ key: `f${(keys += 1)}`, ref: name, name, mime: 'image/jpeg' }), dropFiles: async (files) => void dropped.push(...files.map((file) => file.ref)) },
    wire,
    queue: { add: async (job) => { log.push('kept'); jobs.set(job.key, job); }, release: async (key, afterMs = 0) => void jobs.set(key, { ...jobs.get(key)!, nextAt: afterMs }), drop: async (key) => void jobs.delete(key) },
    newKey: () => `key-${(keys += 1)}`, now: () => Date.parse('2026-12-17T15:00:00Z'), wait: () => new Promise((resolve) => setTimeout(resolve, 20)),
  });
  return { desk, wire, copies, jobs, log, dropped };
}
const answerOf = (reply: Awaited<ReturnType<ReturnType<typeof setup>['desk']['open']>>): EphemeralAnswer => {
  if (!reply.ok) throw new Error('no form');
  return { commandId: reply.data.commandId, appName: 'Inframaq', command: '', state: 'form', response: reply.data.response, row };
};

describe('a form of the ⚡ without signal', () => {
  let one: ReturnType<typeof setup>;
  beforeEach(() => { one = setup(); });

  it('with network it is as always, and its copy stays with the lists of the company picked', async () => {
    const answer = answerOf(await one.desk.open(scope, row));
    await one.desk.refresh(answer, { duenoId: 'a' });
    const copy = one.copies.get(formCopyKey(scope, row))!;
    expect(Object.keys(copy.variants)).toEqual(['[["duenoId","a"]]']);
    expect(await one.desk.submit(answer, { duenoId: 'a' })).toMatchObject({ done: true, answer: { response: { text: 'Registrado' } } });
    expect(one.log).toEqual(['kept', 'submit']);
    expect(one.jobs.size).toBe(0);
  });

  it('without network it opens the copy, its lists too, and the send stays on the phone', async () => {
    const first = answerOf(await one.desk.open(scope, row));
    await one.desk.refresh(first, { duenoId: 'a' });
    vi.mocked(one.wire.open).mockResolvedValue(NO_ANSWER);
    const answer = answerOf(await one.desk.open(scope, row));
    expect(answer.response?.text).toContain('Sin señal · opciones guardadas hoy');
    expect(JSON.stringify(await one.desk.refresh(answer, { duenoId: 'a' }))).toContain('Material');
    expect(await one.desk.refresh(answer, { duenoId: 'other' })).toBeNull();
    const photo = await one.desk.keepPhoto(answer.commandId, 'foto.jpg', { stamp: 'hour' });
    expect(photo).toMatchObject({ ok: true, fileId: expect.stringMatching(/^local:/) });
    expect(one.wire.upload).not.toHaveBeenCalled();
    const sent = await one.desk.submit(answer, { duenoId: 'a', fotos: [(photo as { fileId: string }).fileId] });
    expect(sent).toMatchObject({ done: true, kept: true });
    const [job] = [...one.jobs.values()];
    expect(job).toMatchObject({ kind: 'app_form', nextAt: 0, files: [{ ref: 'foto.jpg' }], payload: { doneAt: '2026-12-17T15:00:00.000Z' } });
    expect(one.dropped).toEqual([]);
    expect(one.wire.submit).not.toHaveBeenCalled();
  });

  it('opened from a place without signal it is the copy of that answer, without the field the place answers, and the send keeps the place', async () => {
    one.copies.set(formCopyKey(scope, row), { savedAt: Date.parse('2026-12-17T12:00:00Z'), appId: 'app', appName: 'Inframaq', response: { responseType: 'form', form: formOf() }, variants: { '[["duenoId","a"]]': { responseType: 'form', form: formOf({ materialId: { type: 'string', title: 'Material' } }) } } });
    vi.mocked(one.wire.open).mockResolvedValue(NO_ANSWER);
    const answer = answerOf(await one.desk.open(scope, row, { duenoId: 'a' }));
    expect(Object.keys(answer.response?.form?.schema.properties ?? {})).toEqual(['materialId']);
    expect(await one.desk.submit(answer, { materialId: 'arena' })).toMatchObject({ done: true, kept: true });
    expect([...one.jobs.values()]).toMatchObject([{ payload: { values: { materialId: 'arena' }, placeValues: { duenoId: 'a' } } }]);
  });

  it('opened from a place with network, that form is kept for that place: nobody prepares it ahead (José 22/12)', async () => {
    vi.mocked(one.wire.open).mockResolvedValueOnce(formReply(formOf({ monto: { type: 'number', title: 'Monto' } })));
    await one.desk.open(scope, row, { duenoId: 'a' });
    expect(one.copies.has(placedCopyKey(scope, row, { duenoId: 'a' }))).toBe(true);
    expect(one.copies.has(formCopyKey(scope, row))).toBe(false);
    vi.mocked(one.wire.open).mockResolvedValue(NO_ANSWER);
    const answer = answerOf(await one.desk.open(scope, row, { duenoId: 'a' }));
    expect(Object.keys(answer.response?.form?.schema.properties ?? {})).toEqual(['monto']);
    expect(await one.desk.submit(answer, { monto: 45 })).toMatchObject({ done: true, kept: true });
  });

  it('opened from a place, a form never kept says so too', async () => {
    vi.mocked(one.wire.open).mockResolvedValue(NO_ANSWER);
    expect(await one.desk.open(scope, row, { duenoId: 'a' })).toMatchObject({ ok: false, message: expect.stringContaining('todavía no está guardado') });
  });

  it('a form never opened says so', async () => {
    vi.mocked(one.wire.open).mockResolvedValue(NO_ANSWER);
    expect(await one.desk.open(scope, row)).toMatchObject({ ok: false, message: expect.stringContaining('todavía no está guardado') });
  });

  it('the signal lost at the send leaves it with the same key its run has', async () => {
    vi.mocked(one.wire.submit).mockResolvedValue({ ok: false, message: 'Sin conexión' });
    const answer = answerOf(await one.desk.open(scope, row));
    const opened = vi.mocked(one.wire.open).mock.calls[0]![3];
    expect(await one.desk.submit(answer, {})).toMatchObject({ kept: true });
    expect([...one.jobs.keys()]).toEqual([opened]);
  });

  it('a photo stuck on a wifi that does not answer does not hold the person', async () => {
    const stuck = setup({ upload: () => new Promise(() => undefined) });
    const answer = answerOf(await stuck.desk.open(scope, row));
    const photo = (await stuck.desk.keepPhoto(answer.commandId, 'foto.jpg', {})) as { fileId: string };
    expect(photo.fileId).toMatch(/^local:/);
    expect(await stuck.desk.uploadedId(answer.commandId, photo.fileId)).toBeNull();
    expect(await stuck.desk.submit(answer, { foto: photo.fileId })).toMatchObject({ kept: true });
  });

  it('what the app refuses stays on the form with its errors and out of the queue; closing it deletes the photos', async () => {
    vi.mocked(one.wire.submit).mockResolvedValue({ ok: false, status: 422, errors: { m3: 'Falta' } });
    const answer = answerOf(await one.desk.open(scope, row));
    const photo = (await one.desk.keepPhoto(answer.commandId, 'foto.jpg', {})) as { fileId: string };
    expect(await one.desk.submit(answer, { foto: photo.fileId })).toMatchObject({ done: false, errors: { m3: 'Falta' } });
    expect(one.jobs.size).toBe(0);
    await one.desk.close(answer.commandId);
    expect(one.dropped).toEqual(['foto.jpg']);
  });

  it('a photo the server refuses comes back at once', async () => {
    vi.mocked(one.wire.upload).mockResolvedValue({ ok: false, status: 413, message: 'Pesa más de 10 MB.' });
    const answer = answerOf(await one.desk.open(scope, row));
    expect(await one.desk.keepPhoto(answer.commandId, 'foto.jpg', {})).toMatchObject({ ok: false, message: 'Pesa más de 10 MB.' });
    expect(one.dropped).toEqual(['foto.jpg']);
  });

  it('a refused send opens again with what it had, and leaving it as it is loses nothing', async () => {
    const first = answerOf(await one.desk.open(scope, row));
    vi.mocked(one.wire.submit).mockResolvedValue({ ok: false, message: 'x' });
    const photo = (await one.desk.keepPhoto(first.commandId, 'foto.jpg', {})) as { fileId: string };
    await one.desk.submit(first, { duenoId: 'a', foto: photo.fileId });
    const kept = [...one.jobs.values()][0]!;
    const job = { ...kept, payload: { ...kept.payload, doneAt: '2026-12-17T12:00:00.000Z' }, refusal: 'Ese material ya no está.' };
    const again = (await one.desk.reopen(job))!;
    expect(again.values).toMatchObject({ duenoId: 'a' });
    expect(again.files[photo.fileId]).toMatchObject({ ref: 'foto.jpg' });
    expect(again.answer.errors).toEqual({ _: 'Ese material ya no está.' });
    await one.desk.close(again.answer.commandId);
    expect(one.dropped).toEqual([]);
    await one.desk.reopen(job);
    await one.desk.submit(again.answer, { duenoId: 'b', foto: photo.fileId });
    expect([...one.jobs.values()]).toMatchObject([{ key: job.key, payload: { values: { duenoId: 'b' }, doneAt: '2026-12-17T12:00:00.000Z' }, files: [{ ref: 'foto.jpg' }] }]);
  });

  it('the forms of a place are kept ahead, once', async () => {
    vi.mocked(one.wire.prepare).mockResolvedValue([{ shortcut: row.key, response: { responseType: 'form', form: formOf() }, variants: [{ values: { duenoId: 'a' }, response: { responseType: 'form', form: formOf() } }] }]);
    await one.desk.prepare(scope, [row, { ...row, key: 'crear_pedido' }]);
    await one.desk.prepare(scope, [row]);
    expect(one.wire.prepare).toHaveBeenCalledTimes(1);
    expect(one.wire.prepare).toHaveBeenCalledWith(scope, 'app', [row.key]);
    expect(Object.keys(one.copies.get(formCopyKey(scope, row))!.variants)).toHaveLength(1);
  });
});
