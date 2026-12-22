import { describe, expect, it, vi } from 'vitest';
import { agedForm, copyLine, copyOwnerOf, placedCopyKey, datedFields, formJobBlocked, formJobRows, formJobsLine, localPhotoId, localPhotosOf, newFormJob, renewedFormJob, sendFormJob, variantKey, withPhotoIds, worksOffline, type FormSend, type FormSendWire } from './formSends';
import { enqueueFieldJob, settleFieldJob } from './fieldQueue';
import { formFields, type AppForm } from './appForms';

const NOW = Date.parse('2026-12-17T15:00:00Z');
const form = { id: 'registrar_recepcion_material', title: 'Ingreso', schema: { type: 'object', properties: { duenoId: { type: 'string', oneOf: [{ const: 'a', title: 'A' }], 'x-refresh': true }, m3: { type: 'number' }, fecha: { type: 'string', format: 'date', default: '2026-12-16' } } } } as unknown as AppForm;
const send = (over: Partial<FormSend> = {}): FormSend => ({ scope: { chatId: 'c1' }, row: { kind: 'shortcut', appId: 'app', appName: 'Inframaq', key: 'registrar_recepcion_material', name: 'Ingreso de material' }, formId: 'registrar_recepcion_material', values: { m3: '15', fotos: [localPhotoId('f1')] }, doneAt: '2026-12-17T12:02:00.000Z', photos: { f1: { stamp: 'taken', takenAt: '2026-12-17T12:01:00.000Z' } }, ...over });
const file = { key: 'f1', ref: 'ref-1', name: 'foto.jpg', mime: 'image/jpeg' };
const job = () => newFormJob('k1', send(), [file], NOW);
const opened = { ok: true as const, data: { commandId: 'run1', appId: 'app', appName: 'Inframaq', outcome: 'form' as const, response: { responseType: 'form' as const, form } } };
const wireOf = (over: Partial<FormSendWire> = {}): FormSendWire => ({
  openQueued: vi.fn(async () => opened),
  upload: vi.fn(async () => ({ ok: true as const, fileId: 'server-1' })),
  submit: vi.fn(async () => ({ ok: true as const, outcome: { ...opened.data, outcome: 'ephemeral' as const, response: { responseType: 'ephemeral' as const, text: 'Listo' } } })),
  ...over,
});

describe('sendFormJob', () => {
  it('uploads the kept photo with its own hour and sends the values with the hour it was done', async () => {
    const wire = wireOf();
    expect(await sendFormJob(job(), wire, () => NOW)).toEqual({ outcome: 'done' });
    expect(wire.upload).toHaveBeenCalledWith({ chatId: 'c1' }, 'run1', file, { stamp: 'taken', takenAt: '2026-12-17T12:01:00.000Z' });
    expect(wire.submit).toHaveBeenCalledWith({ chatId: 'c1' }, 'run1', { m3: '15', fotos: ['server-1'] }, '2026-12-17T12:02:00.000Z');
  });

  it('a send the app already took is done, and nothing is uploaded nor sent again', async () => {
    const wire = wireOf({ openQueued: async () => ({ ok: true, data: { ...opened.data, outcome: 'ephemeral', answered: true } }) });
    expect(await sendFormJob(job(), wire)).toEqual({ outcome: 'done' });
    expect(wire.upload).not.toHaveBeenCalled();
    expect(wire.submit).not.toHaveBeenCalled();
  });

  it('the answer lost on the way is asked again without uploading the photo twice', async () => {
    const wire = wireOf({ submit: vi.fn(async () => ({ ok: false as const, message: 'Sin conexión' })) });
    const verdict = await sendFormJob(job(), wire, () => NOW);
    expect(verdict).toMatchObject({ outcome: 'retry', reached: false });
    const [kept] = settleFieldJob([job()], 'k1', verdict, NOW);
    await sendFormJob(kept!, wire, () => NOW);
    expect(wire.upload).toHaveBeenCalledTimes(1);
  });

  it('a refusal stays with its reason; a doubt is never sent again by itself; a busy app waits what it says', async () => {
    const answers = async (reply: object) => sendFormJob(job(), wireOf({ submit: async () => reply as never }), () => NOW);
    expect(await answers({ ok: false, status: 422, errors: { m3: 'Pasa de 500.' } })).toMatchObject({ outcome: 'refuse', message: 'Pasa de 500.' });
    expect(await answers({ ok: false, status: 422, code: 'unconfirmed', errors: { _: 'No sé' } })).toMatchObject({ outcome: 'refuse', doubt: true });
    expect(await answers({ ok: false, status: 422, code: 'unavailable', retryAfterS: 600, errors: { _: 'Cae' } })).toMatchObject({ outcome: 'retry', reached: true, afterMs: 600_000 });
    expect(await answers({ ok: false, status: 503, message: 'x' })).toMatchObject({ outcome: 'retry', reached: true });
  });

  it('an app that answers words instead of the form is asked again before it counts as a refusal (Inframaq busy, 17/12)', async () => {
    const busy = wireOf({ openQueued: async () => ({ ok: true, data: { ...opened.data, outcome: 'ephemeral', response: { responseType: 'ephemeral', text: 'No pude traer las opciones.' } } }) });
    expect(await sendFormJob(job(), busy)).toMatchObject({ outcome: 'retry', reached: true });
    expect(await sendFormJob({ ...job(), serverAttempts: 4 }, busy)).toMatchObject({ outcome: 'refuse', message: 'No pude traer las opciones.' });
    expect(busy.submit).not.toHaveBeenCalled();
  });

  it('losing the access, or an app that asks for something else, is said', async () => {
    expect(await sendFormJob(job(), wireOf({ openQueued: async () => ({ ok: false, status: 403, message: 'No puedes usar esto aquí.' }) }))).toMatchObject({ outcome: 'refuse', message: 'No puedes usar esto aquí.' });
    expect(await sendFormJob(job(), wireOf({ openQueued: async () => ({ ok: true, data: { ...opened.data, response: { responseType: 'form', form: { ...form, id: 'conectar' } } } }) }))).toMatchObject({ outcome: 'refuse' });
  });
});

describe('the copy of a form', () => {
  it('says when it is from, and forgets what was true only then', () => {
    expect(copyLine(NOW - 3_600_000, NOW)).toBe('Sin señal · opciones guardadas hoy a las 09:00');
    expect(copyLine(NOW - 86_400_000, NOW)).toBe('Sin señal · opciones guardadas el 16/12 a las 10:00');
    const withStatus = { ...form, schema: { ...form.schema, properties: { ...form.schema.properties, empleadoId: { type: 'string', 'x-status': { a: {} } } } } } as AppForm;
    const aged = agedForm(withStatus, NOW - 86_400_000, NOW);
    expect(aged.schema.properties!.empleadoId).not.toHaveProperty('x-status');
    expect(aged.schema.properties!.fecha).not.toHaveProperty('default');
    expect(agedForm(form, NOW, NOW).schema.properties!.fecha).toHaveProperty('default');
    const withHour = { ...form, schema: { ...form.schema, properties: { medidoEn: { type: 'string', format: 'date-time', default: '2026-12-17T06:00' } } } } as unknown as AppForm;
    expect(agedForm(withHour, NOW, NOW).schema.properties!.medidoEn).not.toHaveProperty('default');
  });

  it('is kept per answer that reloads the form', () => {
    expect(variantKey(formFields(form), { duenoId: 'a', m3: '3' })).toBe('[["duenoId","a"]]');
    expect(variantKey(formFields(form), { m3: '3' })).toBeNull();
  });
});

describe('what travels', () => {
  it('a photo that may go later carries the hour it was taken', () => {
    expect(datedFields({ stamp: 'hour' }, 'T')).toEqual({ stamp: 'taken', takenAt: 'T' });
    expect(datedFields({ stamp: '1', lat: '1' }, 'T')).toEqual({ stamp: '1', lat: '1', takenAt: 'T' });
    expect(datedFields({ stamp: 'taken', takenAt: 'OLD' }, 'T')).toEqual({ stamp: 'taken', takenAt: 'OLD' });
    expect(datedFields({}, 'T')).toEqual({});
  });

  it('photos are found and replaced wherever they are', () => {
    const values = { foto: 'local:a', rows: [{ boleta: 'local:b', n: 1 }], other: 'local' };
    expect(localPhotosOf(values)).toEqual(['local:a', 'local:b']);
    expect(withPhotoIds(values, { 'local:a': '1', 'local:b': '2' })).toEqual({ foto: '1', rows: [{ boleta: '2', n: 1 }], other: 'local' });
  });

  it('only the forms agreed work offline', () => {
    expect(worksOffline({ kind: 'shortcut', key: 'registrar_medida_tanque' })).toBe(true);
    expect(['registrar_pago', 'registrar_gasto', 'registrar_gasto_de_servicio'].every((key) => worksOffline({ kind: 'shortcut', key }))).toBe(true);
    expect(['registrar_asistencia', 'registrar_movimiento_material'].every((key) => worksOffline({ kind: 'shortcut', key }))).toBe(true);
    expect(worksOffline({ kind: 'shortcut', key: 'crear_pedido' })).toBe(false);
    expect(worksOffline({ kind: 'command', key: 'registrar_medida_tanque' })).toBe(false);
  });
});

describe('the queue of forms', () => {
  it('two of the same form go in order; another form does not wait', () => {
    const first = job();
    const second = newFormJob('k2', send(), [], NOW + 1);
    const other = newFormJob('k3', send({ formId: 'registrar_horometro' }), [], NOW + 2);
    const queue = [first, second, other];
    expect(queue.map((one) => formJobBlocked(one, queue))).toEqual([false, true, false]);
    expect(formJobBlocked(second, [{ ...first, refusal: 'no' }, second])).toBe(false);
    expect(enqueueFieldJob(queue, job())).toHaveLength(3);
  });

  it('says how many wait and how many need a look; a doubt sent again is another send', () => {
    const doubt = { ...newFormJob('k2', send(), [], NOW), refusal: 'x', doubt: true as const };
    const rows = formJobRows([job(), doubt]);
    expect(rows.map((row) => row.state)).toEqual(['waiting', 'doubt']);
    expect(rows[0]).toMatchObject({ title: 'Ingreso de material', when: expect.stringContaining('07:02') });
    expect(formJobsLine(rows)).toBe('1 registro por enviar · 1 registro por revisar');
    expect(renewedFormJob(doubt, 'k9', NOW + 5)).toMatchObject({ key: 'k9', createdAt: NOW });
    expect(renewedFormJob(doubt, 'k9', NOW + 5).doubt).toBeUndefined();
  });
});

describe('the copy of a form as a place opens it (José 22/12)', () => {
  it('has its own name, and belongs to the form\'s copy: it goes when the form is no longer offered', () => {
    const key = placedCopyKey({ workspaceId: 's1' }, { appId: 'portal', key: 'registrar_gasto_de_servicio' }, { servicioId: '64b7f0c2a1b2c3d4e5f60818' });
    expect(key).toBe('s-s1.portal.registrar_gasto_de_servicio@servicioId=64b7f0c2a1b2c3d4e5f60818');
    expect(copyOwnerOf(`copy-${key}.json`)).toBe('copy-s-s1.portal.registrar_gasto_de_servicio.json');
    expect(copyOwnerOf('copy-s-s1.portal.registrar_pago.json')).toBe('copy-s-s1.portal.registrar_pago.json');
  });
});
