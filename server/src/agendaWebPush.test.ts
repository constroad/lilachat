import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import { startTestMongo } from './testMongo.js';
import { ChatModel } from './chatModels.js';
import { EventModel, ReminderModel } from './eventModels.js';
import { DeviceModel } from './models.js';
import type { PushMessage } from './pushSender.js';
import { pushTo, runReminderTick, setReminderPushSender } from './reminderCron.js';

const web = vi.hoisted(() => ({ sent: [] as { endpoints: string[]; payload: { title: string; body: string; data: unknown }; ttl?: number }[] }));
vi.mock('./webPushSender.js', async (original) => ({
  ...(await original<typeof import('./webPushSender.js')>()),
  sendWebPush: async (subscriptions: { endpoint: string }[], payload: { title: string; body: string; data: unknown }, ttl?: number) => void (subscriptions.length && web.sent.push({ endpoints: subscriptions.map((one) => one.endpoint), payload, ttl })),
}));

/** 16/12: the browser's subscription went to Firebase as a token, so no reminder, event, birthday or task notice reached the web. */
describe('the agenda rings on the web by its own way', () => {
  const me = new Types.ObjectId();
  const chatId = new Types.ObjectId();
  const subscription = JSON.stringify({ endpoint: 'https://push.test/me', keys: { p256dh: 'p', auth: 'a' } });
  const inMinutes = (minutes: number) => new Date(Date.now() + minutes * 60_000);
  let mongo: MongoMemoryServer;
  let plain: PushMessage[];
  let fullScreen: { tokens: string[] }[];

  beforeAll(async () => {
    mongo = await startTestMongo();
    await mongoose.connect(mongo.getUri('lilachat_agenda_web'));
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  beforeEach(async () => {
    plain = [];
    fullScreen = [];
    web.sent.length = 0;
    setReminderPushSender({ send: async (message) => void plain.push(message), sendDatos: async (message) => void fullScreen.push(message) });
    await Promise.all([ChatModel.deleteMany({}), EventModel.deleteMany({}), ReminderModel.deleteMany({}), DeviceModel.deleteMany({})]);
    await DeviceModel.create([
      { deviceId: 'old-phone', userId: me, platform: 'android', pushToken: 'tok-old' },
      { deviceId: 'old-phone-again', userId: me, platform: 'android', pushToken: 'tok-old' },
      { deviceId: 'new-phone', userId: me, platform: 'android', pushToken: 'tok-new', capacidades: ['recordatorio-nativo'] },
      { deviceId: 'browser', userId: me, platform: 'web', pushToken: subscription },
      { deviceId: 'browser-linked-twice', userId: me, platform: 'web', pushToken: subscription },
    ], { ordered: true });
  });

  it('a reminder: the browser by Web Push, each phone as before, and never a subscription to Firebase', async () => {
    await ReminderModel.create({ userId: me, title: 'Pagar luz', note: 'Vence hoy', startsAt: inMinutes(0) });
    await runReminderTick();
    expect(web.sent).toEqual([{ endpoints: ['https://push.test/me'], payload: { title: 'Pagar luz', body: 'Vence hoy', data: { chatId: '', seq: 0, tipo: 'agenda' } }, ttl: 600 }]);
    expect(plain.map((one) => one.tokens)).toEqual([['tok-old']]);
    expect(fullScreen.map((one) => one.tokens)).toEqual([['tok-new']]);
  });

  it('an event about to start', async () => {
    await EventModel.create({ chatId, createdBy: me, title: 'Reunión', startsAt: inMinutes(9), remindMinutesBefore: 10, attendees: [{ userId: me, rsvp: 'yes' }] });
    await runReminderTick();
    expect(web.sent).toEqual([expect.objectContaining({ endpoints: ['https://push.test/me'], payload: { title: 'Reunión', body: 'Empieza en 10 minutos', data: { chatId: String(chatId), seq: 0, tipo: 'agenda' } } })]);
    expect(plain.map((one) => one.tokens)).toEqual([['tok-old', 'tok-new']]);
  });

  it('what birthdays and assigned tasks send, also to who only uses the web', async () => {
    await DeviceModel.deleteMany({ platform: 'android' });
    await pushTo([String(me)], 'Familia', 'Mañana cumple Ana', { chatId: String(chatId), seq: 0 });
    expect(web.sent.map((one) => one.payload.body)).toEqual(['Mañana cumple Ana']);
    expect(plain).toEqual([]);
  });
});
