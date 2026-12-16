import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { NATIVE_SUMMARY_NOTICE_ID, nativeNoticeIdOf, READ_NOTICE_CAPABILITY } from '@lilachat/shared';
import { DeviceModel } from './models.js';
import { markRead } from './acusesDelChat.js';
import { setPushSender } from './pushService.js';
import type { PushDeDatos } from './pushSender.js';
import { startTestMongo } from './testMongo.js';
import { buildApp } from './app.js';
import { ChatModel, ReceiptModel } from './chatModels.js';
import { signSession } from './sessions.js';

/**
 * José 15/12: the launcher said 25 unread and it was not true. Chats read on
 * the web while the phone's app slept kept their native notices; back in the
 * app, the phone asks which of the notices it shows are of chats already read.
 */
let mongo: MongoMemoryServer;
const app = buildApp();
const jose = new Types.ObjectId();
const aracely = new Types.ObjectId();
const jwt = signSession({ userId: String(jose), deviceId: 'phone-jose', email: '+51900000000' });

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([ChatModel.deleteMany({}), ReceiptModel.deleteMany({}), DeviceModel.deleteMany({})]);
});

const directChat = async (lastSeq: number, readSeq: number, members = [jose, aracely]) => {
  const chat = await ChatModel.create({ kind: 'direct', members: members.map((userId) => ({ userId })), lastSeq });
  await ReceiptModel.create({ chatId: chat._id, userId: jose, readSeq, deliveredSeq: lastSeq });
  return String(chat._id);
};

const ask = (ids: unknown) => request(app).post('/api/push/avisos-leidos').set('Authorization', `Bearer ${jwt}`).send({ ids });

describe('POST /api/push/avisos-leidos', () => {
  it('names the chats whose notice is on the phone and that were read elsewhere, not the ones still unread', async () => {
    // Arrange: one chat read on the web, one with a message still waiting.
    const readOnWeb = await directChat(7, 7);
    const stillUnread = await directChat(9, 8);
    // Act
    const response = await ask([nativeNoticeIdOf(readOnWeb), nativeNoticeIdOf(stillUnread), NATIVE_SUMMARY_NOTICE_ID]);
    // Assert
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ chatIds: [readOnWeb] });
  });

  it('never answers about a chat I am not in, even if its notice id is sent', async () => {
    const othersChat = await directChat(3, 3, [aracely, new Types.ObjectId()]);
    const response = await ask([nativeNoticeIdOf(othersChat)]);
    expect(response.body).toEqual({ chatIds: [] });
  });

  it('answers nothing to junk and needs a session', async () => {
    expect((await ask('nope')).body).toEqual({ chatIds: [] });
    expect((await request(app).post('/api/push/avisos-leidos').send({ ids: [1] })).status).toBe(401);
  });
});

describe('a chat read elsewhere clears the phone\'s notice with the app closed', () => {
  it('sends a NORMAL-priority «leido» push only to the phones that understand it', async () => {
    // Arrange: José's new APK, an old APK and his browser.
    const sent: PushDeDatos[] = [];
    setPushSender({ send: async () => undefined, sendDatos: async (message) => void sent.push(message) });
    await DeviceModel.create([
      { deviceId: 'new-apk', userId: jose, platform: 'android', pushToken: 'tok-new', capacidades: ['mensaje-nativo', READ_NOTICE_CAPABILITY] },
      { deviceId: 'old-apk', userId: jose, platform: 'android', pushToken: 'tok-old', capacidades: ['mensaje-nativo'] },
      { deviceId: 'web', userId: jose, platform: 'web', pushToken: '{"endpoint":"x"}' },
    ]);
    const chatId = await directChat(4, 1);
    // Act: read on the web.
    await markRead({ chatId, userId: jose, seq: 4 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    // Assert
    expect(sent).toEqual([{ tokens: ['tok-new'], ttlSegundos: 24 * 3600, priority: 'NORMAL', data: { tipo: 'leido', chatId, seq: '4' } }]);
  });

  it('sends nothing when the cursor did not move', async () => {
    const sent: PushDeDatos[] = [];
    setPushSender({ send: async () => undefined, sendDatos: async (message) => void sent.push(message) });
    await DeviceModel.create({ deviceId: 'new-apk', userId: jose, platform: 'android', pushToken: 'tok-new', capacidades: [READ_NOTICE_CAPABILITY] });
    const chatId = await directChat(4, 4);
    await markRead({ chatId, userId: jose, seq: 4 });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent).toEqual([]);
  });
});
