import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import { startTestMongo } from './testMongo.js';
import { UserModel } from './models.js';
import { ChatModel, MessageModel } from './chatModels.js';
import { sendMessage } from './chatService.js';
import { reenviarMensaje } from './reenvio.js';

let mongo: MongoMemoryServer;
let ana: Types.ObjectId;
let beto: Types.ObjectId;
let from: Types.ObjectId;
let to: Types.ObjectId;

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri());
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  await Promise.all([UserModel.deleteMany({}), ChatModel.deleteMany({}), MessageModel.deleteMany({})]);
  [ana, beto] = (await UserModel.create([{ phone: '51900000801', name: 'Ana' }, { phone: '51900000802', name: 'Beto' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId];
  from = (await ChatModel.create({ kind: 'group', name: 'Obra', members: [{ userId: ana }, { userId: beto }] }))._id;
  to = (await ChatModel.create({ kind: 'direct', members: [{ userId: ana }, { userId: beto }] }))._id;
});

describe('forwarding says «Reenviado», like WhatsApp (José 13/11)', () => {
  it('the copy in the other chat is marked; the original is not', async () => {
    // Arrange
    const original = await sendMessage({ chatId: String(from), senderId: beto, clientKey: 'o1', body: 'el vaciado es a las 7' });
    // Act
    const copy = await reenviarMensaje({ quien: ana, desde: String(from), seq: original.message.seq, hacia: String(to), clientKey: 'f1' });
    // Assert
    expect(copy.ok && copy.message).toMatchObject({ body: 'el vaciado es a las 7', forwarded: true });
    expect((await MessageModel.findOne({ chatId: from, seq: original.message.seq }).lean())?.forwarded).toBeUndefined();
  });
});

describe('forwarding keeps the whole content (José 13/12: a card arrived as bare text)', () => {
  it("an app's card arrives as a card, without the buttons of the original chat", async () => {
    // Arrange
    const card = { title: 'Despacho 12', fields: [{ label: 'Placa', value: 'ABC-123' }], actions: [{ id: 'ok', label: 'Ver', style: 'primary' as const, value: 'v' }] };
    const original = await sendMessage({ chatId: String(from), senderId: beto, clientKey: 'c1', body: 'Despacho 12', card, files: [{ url: 'https://x/1.jpg', mime: 'image/jpeg' }] });
    // Act
    const copy = await reenviarMensaje({ quien: ana, desde: String(from), seq: original.message.seq, hacia: String(to), clientKey: 'f2' });
    // Assert
    expect(copy.ok && copy.message).toMatchObject({ body: 'Despacho 12', forwarded: true, card: { title: 'Despacho 12', fields: [{ label: 'Placa', value: 'ABC-123' }] }, files: [{ url: 'https://x/1.jpg' }] });
    expect(copy.ok && copy.message.card?.actions).toBeUndefined();
  });

  it('a location arrives as the same point, a contact as the same contact', async () => {
    const place = await sendMessage({ chatId: String(from), senderId: beto, clientKey: 'l1', kind: 'location', body: 'Ubicación', location: { lat: -12.1, lng: -77, liveUntil: new Date(Date.now() + 60_000) } });
    const person = await sendMessage({ chatId: String(from), senderId: beto, clientKey: 'k1', kind: 'contact', body: 'Ana', contact: { name: 'Ana', phone: '+51900000801', userId: ana } });
    const placeCopy = await reenviarMensaje({ quien: ana, desde: String(from), seq: place.message.seq, hacia: String(to), clientKey: 'f3' });
    const personCopy = await reenviarMensaje({ quien: ana, desde: String(from), seq: person.message.seq, hacia: String(to), clientKey: 'f4' });
    expect(placeCopy.ok && placeCopy.message).toMatchObject({ kind: 'location', location: { lat: -12.1, lng: -77 }, forwarded: true });
    expect(placeCopy.ok && placeCopy.message.location?.liveUntil).toBeUndefined();
    expect(personCopy.ok && personCopy.message).toMatchObject({ kind: 'contact', contact: { name: 'Ana', phone: '+51900000801' }, forwarded: true });
  });

  it('a poll of the original chat arrives as text that says where it is voted', async () => {
    const poll = await sendMessage({ chatId: String(from), senderId: beto, clientKey: 'p1', kind: 'poll', body: 'Encuesta: ¿Almuerzo?', ref: { tipo: 'encuesta', id: String(new Types.ObjectId()) } });
    const copy = await reenviarMensaje({ quien: ana, desde: String(from), seq: poll.message.seq, hacia: String(to), clientKey: 'f5' });
    expect(copy.ok && copy.message).toMatchObject({ kind: 'text', body: 'Encuesta: ¿Almuerzo?\nSe vota en el chat donde se creó.', forwarded: true });
    expect(copy.ok && copy.message.ref).toBeUndefined();
  });

  it('a sticker keeps its kind and its file', async () => {
    const media = { mediaId: 'st-1.webp', url: '/files/st-1.webp', mime: 'image/webp' };
    const sticker = await sendMessage({ chatId: String(from), senderId: beto, clientKey: 's1', kind: 'sticker', media });
    const copy = await reenviarMensaje({ quien: ana, desde: String(from), seq: sticker.message.seq, hacia: String(to), clientKey: 'f6' });
    expect(copy.ok && copy.message).toMatchObject({ kind: 'sticker', media: { mediaId: 'st-1.webp' }, forwarded: true });
  });

  it('a nudge is not forwarded', async () => {
    const nudge = await sendMessage({ chatId: String(from), senderId: beto, clientKey: 'z1', kind: 'zumbido' });
    const copy = await reenviarMensaje({ quien: ana, desde: String(from), seq: nudge.message.seq, hacia: String(to), clientKey: 'f7' });
    expect(copy).toMatchObject({ ok: false, status: 404 });
  });
});
