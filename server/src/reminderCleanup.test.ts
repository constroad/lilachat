import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from './testMongo.js';
import { buildApp } from './app.js';
import { configurarAvisoDeTarjeta } from './avisoDeTarjeta.js';
import { ChatModel, MessageModel } from './chatModels.js';
import { ReminderModel } from './eventModels.js';
import { UserModel } from './models.js';
import { runReminderTick, setReminderPushSender } from './reminderCron.js';
import { signSession } from './sessions.js';

/** José 17/12: a reminder that rings once and goes away by itself an hour later. */
const RINGS_AT = new Date('2026-12-20T15:00:00.000Z');
const MINUTE_MS = 60_000;
const after = (minutes: number) => new Date(RINGS_AT.getTime() + minutes * MINUTE_MS);
const app = buildApp();
let mongo: MongoMemoryServer;
let me: Types.ObjectId;
let chatId: Types.ObjectId;
let changed: { type: string; id: string }[] = [];

const auth = () => ({ Authorization: `Bearer ${signSession({ userId: String(me), deviceId: 'd1', email: 'x' })}` });
const create = async (extra: object = {}): Promise<string> =>
  (await request(app).post('/api/agenda/reminders').set(auth()).send({ title: 'Pagar', startsAt: RINGS_AT.toISOString(), recurrence: 'once', deleteAfter: true, ...extra }).expect(201)).body.id;
const stored = (id: string) => ReminderModel.findById(id).lean();

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_reminder_cleanup'));
  setReminderPushSender({ send: async () => {} });
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  await Promise.all([UserModel.deleteMany({}), ChatModel.deleteMany({}), MessageModel.deleteMany({}), ReminderModel.deleteMany({})]);
  me = (await UserModel.create({ phone: '51902049935', name: 'José' }))._id;
  chatId = (await ChatModel.create({ kind: 'group', name: 'Obra', members: [{ userId: me, role: 'admin' }], lastSeq: 0 }))._id;
  changed = [];
  configurarAvisoDeTarjeta((_userId, change) => void changed.push({ type: change.tipo, id: change.id }));
});

describe('«Eliminar después de sonar»', () => {
  it('rings, stays off for an hour and then goes away, telling the card in the chat', async () => {
    const id = await create({ chatId: String(chatId) });
    await runReminderTick(after(0));
    expect(await stored(id)).toMatchObject({ active: false, deleteAfter: true });
    await runReminderTick(after(59));
    expect(await stored(id)).not.toBeNull();
    expect(changed).toEqual([]);
    await runReminderTick(after(60));
    expect(await stored(id)).toBeNull();
    await expect.poll(() => changed).toEqual([{ type: 'recordatorio', id }]);
    await request(app).get(`/api/agenda/reminders/${id}`).set(auth()).expect(404);
  });

  it('without the switch it stays off in the list, as always', async () => {
    const id = await create({ deleteAfter: undefined });
    await runReminderTick(after(0));
    await runReminderTick(after(600));
    expect(await stored(id)).toMatchObject({ active: false });
  });

  it('moved to another hour or turned on again after ringing, it is not deleted', async () => {
    const moved = await create();
    const on = await create();
    await runReminderTick(after(0));
    await request(app).patch(`/api/agenda/reminders/${moved}`).set(auth()).send({ startsAt: after(300).toISOString() }).expect(200);
    await ReminderModel.updateOne({ _id: on }, { $set: { startsAt: after(300) } });
    await request(app).post(`/api/agenda/reminders/${on}/toggle`).set(auth()).send({ active: true }).expect(200);
    await runReminderTick(after(120));
    expect(await stored(moved)).toMatchObject({ active: true });
    expect(await stored(on)).toMatchObject({ active: true });
  });

  it('turned off by hand before ringing, it stays', async () => {
    const id = await create();
    await request(app).post(`/api/agenda/reminders/${id}/toggle`).set(auth()).send({ active: false }).expect(200);
    await runReminderTick(after(600));
    expect(await stored(id)).toMatchObject({ active: false });
  });

  it('when its hour passed without ringing it is turned off, and goes away an hour after that', async () => {
    const id = await create();
    await runReminderTick(after(300));
    expect(await stored(id)).toMatchObject({ active: false });
    await runReminderTick(after(359));
    expect(await stored(id)).not.toBeNull();
    await runReminderTick(after(360));
    expect(await stored(id)).toBeNull();
  });

  it('made to repeat it loses the switch, also from an app that does not know it', async () => {
    const id = await create();
    await request(app).patch(`/api/agenda/reminders/${id}`).set(auth()).send({ recurrence: 'daily' }).expect(200);
    expect(await stored(id)).not.toHaveProperty('deleteAfter');
    await runReminderTick(after(0));
    await runReminderTick(after(120));
    expect(await stored(id)).toMatchObject({ active: true, recurrence: 'daily' });
  });

  it('the list of «Pendientes» says it, so editing from there does not turn it off', async () => {
    await create({ startsAt: new Date(Date.now() + 24 * 60 * MINUTE_MS).toISOString() });
    const { body } = await request(app).get('/api/agenda/linea').set(auth()).expect(200);
    expect(JSON.stringify(body)).toContain('"deleteAfter":true');
  });
});
