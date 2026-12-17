import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { CALL_TIMEOUT_MS, CAPACIDAD_LLAMADA_NATIVA, GROUP_CALL_NATIVE_CAPABILITY } from '@lilachat/shared';
import { pushGroupRing, stopGroupRing } from './groupCallPush.js';
import { DeviceModel } from './models.js';
import { __resetPresence, markOnline } from './presence.js';
import type { PushDeDatos, PushMessage } from './pushSender.js';
import { setPushSender } from './pushService.js';
import { startTestMongo } from './testMongo.js';

/** José 17/12: a group call rang on the computer and the locked phone stayed dark. */
describe('a group call on the phone', () => {
  let mongo: MongoMemoryServer;
  const common: PushMessage[] = [];
  const data: PushDeDatos[] = [];
  const jose = new Types.ObjectId();
  const wilson = new Types.ObjectId();
  const ring = { chatId: 'g1', chatName: 'Obra km 12', fromName: 'Ana', video: true, members: [String(jose), String(wilson)] };

  beforeAll(async () => {
    mongo = await startTestMongo();
    await mongoose.connect(mongo.getUri());
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  beforeEach(async () => {
    common.length = 0;
    data.length = 0;
    __resetPresence();
    setPushSender({ send: async (message) => void common.push(message), sendDatos: async (message) => void data.push(message) });
    await DeviceModel.deleteMany({});
    await DeviceModel.create([
      { deviceId: 'new', userId: jose, platform: 'android', pushToken: 'tok-new', capacidades: [CAPACIDAD_LLAMADA_NATIVA, GROUP_CALL_NATIVE_CAPABILITY] },
      { deviceId: 'old', userId: wilson, platform: 'android', pushToken: 'tok-old', capacidades: [CAPACIDAD_LLAMADA_NATIVA] },
    ]);
  });

  it('rings full screen even when the person is online elsewhere, and says the group and who called', async () => {
    markOnline(String(jose));
    markOnline(String(wilson));
    await pushGroupRing(ring);
    expect(data).toEqual([{ tokens: ['tok-new'], ttlSegundos: CALL_TIMEOUT_MS / 1000, data: { tipo: 'llamada', chatId: 'group:g1', nombre: 'Obra km 12 · Ana', video: '1', queda: String(CALL_TIMEOUT_MS) } }]);
    expect(common).toEqual([]);
  });

  it('an app that does not route the tap gets the common notice, only when offline', async () => {
    await pushGroupRing(ring);
    expect(common).toHaveLength(1);
    expect(common[0]).toMatchObject({ tokens: ['tok-old'], title: 'Videollamada en Obra km 12', data: { chatId: 'g1', tipo: 'llamada' } });
  });

  it('stops only the phones that drew it', async () => {
    await stopGroupRing('g1', [String(jose), String(wilson)]);
    expect(data.map((push) => [push.tokens, push.data])).toEqual([[['tok-new'], { tipo: 'llamada-fin', chatId: 'group:g1' }]]);
  });

  it('a failing sender never breaks the call', async () => {
    setPushSender({ send: async () => undefined, sendDatos: async () => Promise.reject(new Error('fcm down')) });
    await expect(pushGroupRing(ring)).resolves.toBeUndefined();
    await expect(stopGroupRing('g1', [String(jose)])).resolves.toBeUndefined();
  });
});
