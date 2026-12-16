import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import { startTestMongo } from './testMongo.js';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { buildApp } from './app.js';
import { ChatModel, ReceiptModel } from './chatModels.js';
import { UserModel } from './models.js';
import { verifySession } from './sessions.js';
import { configurarEntrega, confirmDeliveryFromNotice, deliveryAckLine, fcmPriorityOf, firmarEntrega, verifyDelivery } from './entregaPorAviso.js';

/**
 * El teléfono confirma la entrega desde el servicio de push, con la app
 * cerrada (FL8.2): no tiene el JWT a mano, así que usa el token que trajo el
 * push. Con eso aparece el doble check gris del otro lado.
 */
let mongo: MongoMemoryServer;
let jose: Types.ObjectId;
let wilson: Types.ObjectId;
let chatId: string;
const emitidos: { a: string; frame: object }[] = [];

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  emitidos.length = 0;
  await Promise.all([UserModel.deleteMany({}), ChatModel.deleteMany({}), ReceiptModel.deleteMany({})]);
  jose = (await UserModel.create({ phone: '902049935', name: 'José' }))._id;
  wilson = (await UserModel.create({ phone: '999999999', name: 'Wilson' }))._id;
  chatId = String((await ChatModel.create({ kind: 'direct', members: [{ userId: jose }, { userId: wilson }], lastSeq: 5 }))._id);
  configurarEntrega((a, frame) => void emitidos.push({ a, frame }));
});

describe('token de entrega', () => {
  it('ida y vuelta, y no sirve como sesión', () => {
    const token = firmarEntrega({ chatId, userId: String(wilson), seq: 5 });

    expect(verifyDelivery(token)).toMatchObject({ chatId, userId: String(wilson), seq: 5 });
    expect(verifySession(token)).toBeNull();
    expect(verifyDelivery('basura')).toBeNull();
  });
});

describe('confirmDeliveryFromNotice', () => {
  it('marca entregado y le avisa a todos los del chat (el doble check gris)', async () => {
    expect(await confirmDeliveryFromNotice(firmarEntrega({ chatId, userId: String(wilson), seq: 5 }))).toBe(true);

    const acuse = await ReceiptModel.findOne({ chatId, userId: wilson }).lean();
    expect(acuse?.deliveredSeq).toBe(5);
    expect(acuse?.readSeq ?? 0).toBe(0);
    expect(emitidos.map((e) => e.a).sort()).toEqual([String(jose), String(wilson)].sort());
    expect(emitidos[0]?.frame).toEqual({ chatId, userId: String(wilson), deliveredSeq: 5 });
  });

  it('un push viejo que llega tarde no baja el acuse', async () => {
    await ReceiptModel.create({ chatId, userId: wilson, deliveredSeq: 9, readSeq: 0 });

    await confirmDeliveryFromNotice(firmarEntrega({ chatId, userId: String(wilson), seq: 5 }));

    expect((await ReceiptModel.findOne({ chatId, userId: wilson }).lean())?.deliveredSeq).toBe(9);
  });

  it('de alguien que ya no es del chat: no hace nada', async () => {
    const extraño = String(new Types.ObjectId());

    expect(await confirmDeliveryFromNotice(firmarEntrega({ chatId, userId: extraño, seq: 5 }))).toBe(false);
    expect(emitidos).toHaveLength(0);
  });
});

describe('POST /api/push/entregado', () => {
  it('sin sesión, con el token del push: 204; con uno roto: 400', async () => {
    const app = buildApp();

    await request(app).post('/api/push/entregado').send({ token: firmarEntrega({ chatId, userId: String(wilson), seq: 5 }) }).expect(204);
    await request(app).post('/api/push/entregado').send({ token: 'x' }).expect(400);
  });
});

/** lila-2 16/11: nothing told whether the phone's ack came back, nor how late. One line per ack. */
describe('deliveryAckLine', () => {
  it('names the chat, seq and person, and how long after sending the phone acknowledged', () => {
    const line = deliveryAckLine({ chatId: 'c1', userId: 'u1', seq: 772, sentAt: 1_000 }, 13_500);
    expect(line).toBe('[push] aviso acusado chat=c1 seq=772 user=u1 a 12.5 s del envío');
  });

  it('says how FCM handed the push over, so a held HIGH push shows in the log (José 15/12)', () => {
    const line = deliveryAckLine({ chatId: 'c1', userId: 'u1', seq: 9, sentAt: 0 }, 3_780_000, fcmPriorityOf('normal/high'));
    expect(line).toBe('[push] aviso acusado chat=c1 seq=9 user=u1 a 3780.0 s del envío fcm=normal/high');
  });

  it('drops a priority that is not in the APK\'s shape', () => {
    expect(fcmPriorityOf('high/high')).toBe('high/high');
    expect(fcmPriorityOf('high/high\n[push] fake')).toBeUndefined();
    expect(fcmPriorityOf(42)).toBeUndefined();
  });

  it('a token without its sending time still logs, saying so', () => {
    expect(deliveryAckLine({ chatId: 'c1', userId: 'u1', seq: 1 }, 5_000)).toBe('[push] aviso acusado chat=c1 seq=1 user=u1 sin hora de envío');
  });

  it('the verified token carries when it was signed', () => {
    const before = Date.now() - 1_000;
    const entrega = verifyDelivery(firmarEntrega({ chatId: 'c1', userId: 'u1', seq: 3 }));
    expect(entrega?.sentAt).toBeGreaterThanOrEqual(before);
  });
});
