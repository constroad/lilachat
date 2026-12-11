import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import type { Debt } from '@lilachat/shared';
import { startTestMongo } from './testMongo.js';
import { buildApp } from './app.js';
import { UserModel } from './models.js';
import { ChatModel, MessageModel } from './chatModels.js';
import { ReminderModel } from './eventModels.js';
import { DebtModel } from './debtModel.js';
import { signSession } from './sessions.js';

/** José 10/12: what I was lent, what I give back each month, what is left. */
let mongo: MongoMemoryServer;
let me: Types.ObjectId;
let jwt: string;
let strangerJwt: string;
const app = buildApp();
const call = (method: 'get' | 'post' | 'patch' | 'delete', url: string, body?: object, token = jwt) => {
  const req = request(app)[method](url).set('Authorization', `Bearer ${token}`);
  return body ? req.send(body) : req;
};
const LOAN = { clientKey: 'k1', person: '  Luis   (hermano) ', direction: 'owe', currency: 'PEN', cents: 6000_00, day: '2026-09-15', plan: { monthlyCents: 600_00, dueDay: 15 }, remind: true };
const create = async (over: object = {}): Promise<Debt> => (await call('post', '/api/debts', { ...LOAN, ...over })).body.debt;
const pay = (id: string, cents: number, over: object = {}) => call('post', `/api/debts/${id}/movements`, { clientKey: `p${cents}`, kind: 'payment', cents, day: '2026-10-15', ...over });

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_debts_test'));
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  await Promise.all([UserModel.deleteMany({}), ChatModel.deleteMany({}), MessageModel.deleteMany({}), ReminderModel.deleteMany({}), DebtModel.deleteMany({})]);
  me = (await UserModel.create({ phone: '900000001', name: 'José' }))._id;
  const stranger = (await UserModel.create({ phone: '900000002', name: 'Ana' }))._id;
  jwt = signSession({ userId: String(me), deviceId: 'd1', email: 'x' });
  strangerJwt = signSession({ userId: String(stranger), deviceId: 'd2', email: 'y' });
});

describe('POST /api/debts', () => {
  it('opens a notes chat of mine with the loan card and its reminder', async () => {
    const response = await call('post', '/api/debts', LOAN);
    expect(response.status).toBe(201);
    const debt = response.body.debt as Debt;
    expect(debt).toMatchObject({ person: 'Luis (hermano)', direction: 'owe', currency: 'PEN', remind: true, plan: { monthlyCents: 600_00, dueDay: 15 } });
    expect(debt.movements).toEqual([expect.objectContaining({ kind: 'loan', cents: 6000_00, day: '2026-09-15', seq: 1 })]);

    const chat = await ChatModel.findById(debt.chatId).lean();
    expect(chat).toMatchObject({ kind: 'notas', encrypted: false, name: 'Deuda con Luis (hermano)' });
    expect(chat!.members.map((one) => String(one.userId))).toEqual([String(me)]);
    const card = await MessageModel.findOne({ chatId: chat!._id, seq: 1 }).lean();
    expect(card).toMatchObject({ kind: 'text', body: 'Luis (hermano) te prestó S/ 6,000.00', ref: { tipo: 'deuda', id: debt.id } });
    const reminder = await ReminderModel.findOne({ chatId: chat!._id }).lean();
    expect(reminder).toMatchObject({ active: true, recurrence: 'monthly', title: 'Pagar S/ 600.00 a Luis (hermano)' });
    expect(reminder!.startsAt.getTime()).toBeGreaterThan(Date.now());
    expect(reminder!.startsAt.toISOString()).toContain('-15T14:00:00');
  });

  it('a retry with the same key leaves one debt, one chat and one card', async () => {
    const first = await create();
    const again = await create();
    expect(again.id).toBe(first.id);
    expect(await ChatModel.countDocuments({})).toBe(1);
    expect(await MessageModel.countDocuments({})).toBe(1);
    expect(await ReminderModel.countDocuments({})).toBe(1);
  });

  it('without a monthly plan there is no reminder, even when asked', async () => {
    const debt = await create({ plan: undefined });
    expect(debt.remind).toBe(false);
    expect(await ReminderModel.countDocuments({})).toBe(0);
  });

  it.each([
    [{ person: ' ' }, 'Escribe con quién es la deuda.'],
    [{ person: 'x'.repeat(61) }, 'El nombre puede tener hasta 60 letras.'],
    [{ cents: 0 }, 'Escribe cuánto.'],
    [{ cents: '600' }, 'Escribe cuánto.'],
    [{ day: '15/09/2026' }, 'Elige la fecha.'],
    [{ plan: { monthlyCents: 0, dueDay: 15 } }, 'Escribe la cuota de cada mes.'],
    [{ plan: { monthlyCents: 100, dueDay: 40 } }, 'Elige un día del 1 al 31.'],
  ])('refuses %o and creates nothing', async (over, message) => {
    const response = await call('post', '/api/debts', { ...LOAN, ...over });
    expect([response.status, response.body.message]).toEqual([400, message]);
    expect(await ChatModel.countDocuments({})).toBe(0);
  });

  it('asks for the key and for a session', async () => {
    expect((await call('post', '/api/debts', { ...LOAN, clientKey: '' })).status).toBe(400);
    expect((await request(app).get('/api/debts')).status).toBe(401);
  });
});

describe('payments', () => {
  it('a payment writes its card and moves the reminder to what is left of the month', async () => {
    const debt = await create();
    const response = await pay(debt.id, 900_00, { note: 'Yape' });
    expect(response.status).toBe(201);
    expect(response.body.debt.movements[1]).toMatchObject({ kind: 'payment', cents: 900_00, note: 'Yape', seq: 2 });
    expect((await MessageModel.findOne({ seq: 2 }).lean())!.body).toBe('Pagaste S/ 900.00');
    expect((await ReminderModel.findOne({}).lean())!.title).toBe('Pagar S/ 300.00 a Luis (hermano)');
    expect(await ReminderModel.countDocuments({})).toBe(1);
  });

  it('the same key twice is one payment', async () => {
    const debt = await create();
    await pay(debt.id, 100_00);
    expect((await pay(debt.id, 100_00)).body.debt.movements).toHaveLength(2);
    expect(await MessageModel.countDocuments({})).toBe(2);
  });

  it('never more than what is left, also with two at once', async () => {
    const debt = await create({ cents: 1000_00 });
    expect((await pay(debt.id, 1000_01)).body.message).toBe('Es más de lo que falta: S/ 1,000.00.');
    const results = await Promise.all([pay(debt.id, 700_00, { clientKey: 'a' }), pay(debt.id, 700_00, { clientKey: 'b' })]);
    expect(results.map((one) => one.status).sort()).toEqual([201, 400]);
  });

  it('paying it all turns the reminder off; taking the payment back turns it on', async () => {
    const debt = await create();
    const paid = (await pay(debt.id, 6000_00)).body.debt as Debt;
    expect((await ReminderModel.findOne({}).lean())!.active).toBe(false);
    const back = await call('delete', `/api/debts/${debt.id}/movements/${paid.movements[1]!.id}`);
    expect(back.body.debt.movements).toHaveLength(1);
    expect((await ReminderModel.findOne({}).lean())!.active).toBe(true);
  });

  it('corrects a movement; the only loan cannot be removed', async () => {
    const debt = await create();
    const paid = (await pay(debt.id, 600_00)).body.debt as Debt;
    const edited = await call('patch', `/api/debts/${debt.id}/movements/${paid.movements[1]!.id}`, { cents: 650_00, day: '2026-10-16', note: 'BCP' });
    expect(edited.body.debt.movements[1]).toMatchObject({ cents: 650_00, day: '2026-10-16', note: 'BCP', seq: 2 });
    const tooLow = await call('patch', `/api/debts/${debt.id}/movements/${paid.movements[0]!.id}`, { cents: 100_00, day: '2026-09-15' });
    expect(tooLow.status).toBe(400);
    expect((await call('delete', `/api/debts/${debt.id}/movements/${paid.movements[0]!.id}`)).status).toBe(400);
    expect((await call('patch', `/api/debts/${debt.id}/movements/${new Types.ObjectId()}`, { cents: 1, day: '2026-09-15' })).status).toBe(404);
  });
});

describe('proofs', () => {
  const media = { mediaId: 'm', url: '/media/yape.jpg', fileName: 'yape.jpg' };
  it('a file that answers the card, or one picked from the chat, proves the payment', async () => {
    const debt = await create();
    await MessageModel.create([
      { chatId: debt.chatId, seq: 50, senderId: me, clientKey: 'f', kind: 'image', media, at: new Date() },
      { chatId: debt.chatId, seq: 51, senderId: me, clientKey: 't', kind: 'text', body: 'hola', at: new Date() },
    ]);
    const paid = (await pay(debt.id, 600_00, { proofSeqs: [50, 51, 99, -1, 'x'] })).body.debt as Debt;
    expect(paid.movements[1]!.proofs).toEqual([expect.objectContaining({ seq: 50, kind: 'image', name: 'yape.jpg', url: expect.stringContaining('/media/yape.jpg') })]);
    await MessageModel.create({ chatId: debt.chatId, seq: 52, senderId: me, clientKey: 'r', kind: 'file', media: { ...media, fileName: 'voucher.pdf' }, replyToSeq: paid.movements[1]!.seq, at: new Date() });
    const read = (await call('get', `/api/debts/${debt.id}`)).body.debt as Debt;
    expect(read.movements[1]!.proofs!.map((one) => one.seq)).toEqual([50, 52]);
    expect(read.movements[0]!.proofs).toBeUndefined();
    await MessageModel.updateOne({ seq: 52 }, { $set: { deletedAt: new Date() } });
    expect((await call('get', `/api/debts/${debt.id}`)).body.debt.movements[1].proofs).toHaveLength(1);
  });
});

describe('PATCH /api/debts/:id and who sees it', () => {
  it('renames its chat, changes the plan and turns the reminder off', async () => {
    const debt = await create();
    const renamed = (await call('patch', `/api/debts/${debt.id}`, { person: 'Lucho', plan: { monthlyCents: 500_00, dueDay: 1 } })).body.debt as Debt;
    expect(renamed).toMatchObject({ person: 'Lucho', plan: { monthlyCents: 500_00, dueDay: 1 }, remind: true });
    expect((await ChatModel.findById(debt.chatId).lean())!.name).toBe('Deuda con Lucho');
    expect((await ReminderModel.findOne({}).lean())!).toMatchObject({ title: 'Pagar S/ 500.00 a Lucho', active: true });
    expect((await call('patch', `/api/debts/${debt.id}`, { plan: null })).body.debt).not.toHaveProperty('plan');
    expect((await ReminderModel.findOne({}).lean())!.active).toBe(false);
  });

  it('the first instalment can be moved, its reminder goes with it, and an older app does not lose it (José 11/12)', async () => {
    const debt = await create();
    const plan = { monthlyCents: 600_00, dueDay: 5, firstMonth: '2099-01' };
    expect((await call('patch', `/api/debts/${debt.id}`, { plan })).body.debt.plan).toEqual(plan);
    expect((await ReminderModel.findOne({}).lean())!.startsAt.toISOString()).toBe('2099-01-05T14:00:00.000Z');
    const older = await call('patch', `/api/debts/${debt.id}`, { plan: { monthlyCents: 700_00, dueDay: 6 } });
    expect(older.body.debt.plan).toEqual({ monthlyCents: 700_00, dueDay: 6, firstMonth: '2099-01' });
    expect((await call('patch', `/api/debts/${debt.id}`, { plan: { ...plan, firstMonth: 'enero' } })).body.message).toBe('Elige la fecha de la primera cuota.');
  });

  it('a rename or a corrected amount also reaches the text of its cards, which quotes and the list show', async () => {
    const debt = await create();
    await call('patch', `/api/debts/${debt.id}`, { person: 'Lucho' });
    expect((await MessageModel.findOne({ chatId: debt.chatId, seq: 1 }).lean())!.body).toBe('Lucho te prestó S/ 6,000.00');
    await call('patch', `/api/debts/${debt.id}/movements/${debt.movements[0]!.id}`, { cents: 7000_00, day: '2026-09-15' });
    expect((await MessageModel.findOne({ chatId: debt.chatId, seq: 1 }).lean())!.body).toBe('Lucho te prestó S/ 7,000.00');
  });

  it('lists mine and tells the chat list which chat it is', async () => {
    const debt = await create();
    expect((await call('get', '/api/debts')).body.debts.map((one: Debt) => one.id)).toEqual([debt.id]);
    const chats = (await call('get', '/api/chats')).body.chats as { id: string; debtId?: string }[];
    expect(chats.find((one) => one.id === debt.chatId)?.debtId).toBe(debt.id);
  });

  it('the pencil of its chat renames the person everywhere (José 10/12: «Deuda con Deuda carin»)', async () => {
    const debt = await create();
    await DebtModel.updateOne({ _id: debt.id }, { $set: { person: 'Deuda carin' } });
    const response = await call('patch', `/api/chats/${debt.chatId}`, { name: 'Deuda con Carin' });
    expect(response.body).toMatchObject({ ok: true, name: 'Deuda con Carin' });
    expect((await call('get', `/api/debts/${debt.id}`)).body.debt.person).toBe('Carin');
    expect((await ChatModel.findById(debt.chatId).lean())!.name).toBe('Deuda con Carin');
    expect(await ReminderModel.findOne({ chatId: debt.chatId }).lean()).toMatchObject({ title: 'Pagar S/ 600.00 a Carin' });
  });

  it('deleting its chat deletes it: out of the list, its reminder stops and nothing else is touched', async () => {
    const debt = await create();
    const other = await create({ clientKey: 'k2', person: 'Ana' });
    expect((await call('post', `/api/chats/${debt.chatId}/borrar-para-mi`)).status).toBe(200);

    expect((await call('get', '/api/debts')).body.debts.map((one: Debt) => one.id)).toEqual([other.id]);
    expect((await call('get', `/api/debts/${debt.id}`)).status).toBe(404);
    expect((await pay(debt.id, 600_00)).status).toBe(404);
    expect(await ReminderModel.findOne({ chatId: debt.chatId }).lean()).toMatchObject({ active: false });
    expect(await ReminderModel.findOne({ chatId: other.chatId }).lean()).toMatchObject({ active: true });
    expect((await ChatModel.findById(debt.chatId).lean())!.debtId).toBeUndefined();
  });

  it('is not there for anyone else, nor once its chat is gone', async () => {
    const debt = await create();
    expect((await call('get', '/api/debts', undefined, strangerJwt)).body.debts).toEqual([]);
    for (const [method, url] of [['get', ''], ['patch', ''], ['post', '/movements'], ['delete', `/movements/${debt.movements[0]!.id}`]] as const) {
      expect((await call(method, `/api/debts/${debt.id}${url}`, method === 'get' || method === 'delete' ? undefined : { clientKey: 'z', cents: 1, day: '2026-10-15' }, strangerJwt)).status).toBe(404);
    }
    await ChatModel.deleteMany({});
    expect((await call('get', '/api/debts')).body.debts).toEqual([]);
    expect((await call('get', `/api/debts/${debt.id}`)).status).toBe(404);
    expect((await call('get', '/api/debts/nope')).status).toBe(404);
  });
});
