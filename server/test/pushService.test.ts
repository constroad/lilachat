import type { MongoMemoryServer } from 'mongodb-memory-server';
import { startTestMongo } from '../src/testMongo.js';
import mongoose, { Types } from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ChatModel, MessageModel, type Message } from '../src/chatModels.js';
import { DeviceModel, UserModel } from '../src/models.js';
import { __resetPresence, markOnline } from '../src/presence.js';
import { buildPushText, type PushDeDatos, type PushMessage } from '../src/pushSender.js';
import { CAPACIDAD_MENSAJE_NATIVO } from '@lilachat/shared';
import { verifyDelivery } from '../src/entregaPorAviso.js';
import { avisarReaccion, notifyOffline, notifyTasksDone, setPushSender } from '../src/pushService.js';
import { ProspectChannelModel } from '../src/bots/botProspects.js';

let mongo: MongoMemoryServer;
let jose: Types.ObjectId;
let maria: Types.ObjectId;
let chatId: Types.ObjectId;
let sent: PushMessage[];
let datos: PushDeDatos[];

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_push_test'));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  __resetPresence();
  sent = [];
  datos = [];
  setPushSender({
    send: async (message) => {
      sent.push(message);
    },
    sendDatos: async (message) => {
      datos.push(message);
    },
  });
  await Promise.all([
    ChatModel.deleteMany({}),
    MessageModel.deleteMany({}),
    UserModel.deleteMany({}),
    DeviceModel.deleteMany({}),
  ]);
  const users = await UserModel.create([
    { phone: '900000001', name: 'José' },
    { phone: '900000002', name: 'María' },
  ]);
  [jose, maria] = users.map((user) => user._id) as [Types.ObjectId, Types.ObjectId];
  const chat = await ChatModel.create({
    kind: 'direct',
    members: [
      { userId: jose, role: 'admin' },
      { userId: maria, role: 'member' },
    ],
    lastSeq: 0,
  });
  chatId = chat._id;
  await DeviceModel.create([
    { deviceId: 'd-jose', userId: jose, pushToken: 'tok-jose' },
    { deviceId: 'd-maria', userId: maria, pushToken: 'tok-maria' },
  ]);
});

const message = (overrides: Partial<Message> = {}): Message =>
  ({
    _id: new Types.ObjectId(),
    chatId,
    seq: 1,
    senderId: jose,
    clientKey: 'ck',
    kind: 'text',
    body: 'hola',
    at: new Date(),
    ...overrides,
  }) as Message;

const members = () => [String(jose), String(maria)];

describe('notifyOffline', () => {
  it('notifica a quien está fuera de línea', async () => {
    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(sent).toHaveLength(1);
    expect(sent[0]?.tokens).toEqual(['tok-maria']);
    expect(sent[0]?.data).toMatchObject({ seq: 1 });
  });

  /** Empujarle una notificación a quien está mirando el chat es ruido. */
  it('a web browser of someone with a live socket gets nothing (they are looking at it)', async () => {
    await DeviceModel.updateOne({ deviceId: 'd-maria' }, { $set: { platform: 'web' } });
    markOnline(String(maria));

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(sent).toHaveLength(0);
  });

  /**
   * José, 20/10: «no suena cuando recibo un mensaje». «Conectado» es por
   * persona: con la web abierta (o la app dormida con el socket colgado) el
   * teléfono quedaba mudo. El teléfono nativo lo recibe SIEMPRE: con la app
   * adelante solo acusa la entrega y no dibuja nada.
   */
  it('the native phone gets it even with a live socket; the web browser does not', async () => {
    await DeviceModel.updateOne({ deviceId: 'd-maria' }, { $set: { platform: 'web' } });
    await DeviceModel.create({ deviceId: 'd-maria-tel', userId: maria, platform: 'android', pushToken: 'tok-maria-tel', capacidades: [CAPACIDAD_MENSAJE_NATIVO] });
    markOnline(String(maria));

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(datos.map((d) => d.tokens)).toEqual([['tok-maria-tel']]);
    expect(sent).toHaveLength(0);
  });

  /** Ni al autor ni a sus otros dispositivos: ya recibieron `msg.new`. */
  it('nunca notifica al autor', async () => {
    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(sent[0]?.tokens).not.toContain('tok-jose');
  });

  it('sin token registrado no se manda nada', async () => {
    await DeviceModel.deleteMany({ userId: maria });

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(sent).toHaveLength(0);
  });
});

describe('buildPushText', () => {
  /**
   * Es lo ÚNICO que se ve con la pantalla bloqueada: dice quién y qué, no
   * «tienes un mensaje nuevo» —que obliga a abrir la app para saber si vale la
   * pena abrirla.
   */
  it('en 1:1 va el nombre de quien escribió', () => {
    expect(buildPushText({ senderName: 'María', body: 'nos vemos', kind: 'text' })).toEqual({
      title: 'María',
      body: 'nos vemos',
    });
  });

  it('en grupo van los dos: el grupo y quién habló', () => {
    const text = buildPushText({
      senderName: 'María',
      chatName: 'Familia',
      body: 'llego tarde',
      kind: 'text',
    });

    expect(text.title).toBe('Familia · María');
  });

  it('sin texto dice QUÉ llegó', () => {
    expect(buildPushText({ senderName: 'María', kind: 'image' }).body).toContain('Foto');
    expect(buildPushText({ senderName: 'María', kind: 'video' }).body).toContain('Video');
  });
});

/**
 * EL DOBLE CHECK SIN ABRIR LA APP (FL8.2; José, 17/10: «en el chat de Wilson
 * solo hay 1 check, deberían ser 2: Wilson tiene internet, solo que no abrió la
 * app»). La notificación común la dibuja Android sin ejecutar nada de la app,
 * así que el server nunca se enteraba de que el mensaje llegó. Al teléfono que
 * sabe dibujarla le llega SOLO-DATOS, con un token corto para confirmar la
 * entrega sin el JWT.
 */
describe('notifyOffline — doble check sin abrir la app (FL8.2)', () => {
  it('con la capacidad: solo-datos con lo que hace falta para dibujarla y el token de entrega', async () => {
    await DeviceModel.updateOne({ deviceId: 'd-maria' }, { $set: { platform: 'android', capacidades: [CAPACIDAD_MENSAJE_NATIVO] } });

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(sent).toHaveLength(0);
    expect(datos).toHaveLength(1);
    expect(datos[0]).toMatchObject({ tokens: ['tok-maria'] });
    expect(datos[0]!.data).toMatchObject({ tipo: 'mensaje', chatId: String(chatId), seq: '1', autor: 'José', chat: '', cuerpo: 'hola', silencioso: '0' });
    expect(verifyDelivery(String(datos[0]!.data.entrega))).toMatchObject({ chatId: String(chatId), userId: String(maria), seq: 1 });
  });

  /**
   * Silenciado NO es «no le llegó»: WhatsApp pone el doble check igual. Le va
   * el push solo para confirmar la entrega, marcado silencioso (no se dibuja).
   * El teléfono viejo silenciado sigue sin recibir nada.
   */
  it('silenciado: al nativo le llega silencioso; al viejo, nada', async () => {
    await ChatModel.updateOne({ _id: chatId, 'members.userId': maria }, { $set: { 'members.$.muted': true } });
    await DeviceModel.create({ deviceId: 'd-maria-2', userId: maria, platform: 'android', pushToken: 'tok-maria-2', capacidades: [CAPACIDAD_MENSAJE_NATIVO] });

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(sent).toHaveLength(0);
    expect(datos.map((d) => [d.tokens, d.data.silencioso])).toEqual([[['tok-maria-2'], '1']]);
  });

  /**
   * José 15/12 (a notice an hour late): the log showed one phone acking pushes 842-3504 s after
   * sending while the other members acked in 2-10 s. Android demotes the HIGH pushes of an app whose
   * HIGH pushes draw nothing, so the silent one (it only acknowledges) goes NORMAL; the one that
   * rings stays HIGH.
   */
  it('the silent push goes at NORMAL priority, the one that rings at HIGH', async () => {
    await ChatModel.updateOne({ _id: chatId, 'members.userId': maria }, { $set: { 'members.$.muted': true } });
    await DeviceModel.create({ deviceId: 'd-maria-2', userId: maria, platform: 'android', pushToken: 'tok-maria-2', capacidades: [CAPACIDAD_MENSAJE_NATIVO] });
    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });
    await ChatModel.updateOne({ _id: chatId, 'members.userId': maria }, { $set: { 'members.$.muted': false } });
    await notifyOffline({ message: message({ seq: 2 }), members: members(), senderId: String(jose) });

    expect(datos.map((d) => [d.data.silencioso, d.priority ?? 'HIGH'])).toEqual([['1', 'NORMAL'], ['0', 'HIGH']]);
  });

  /**
   * José, 18/10: «taggear con @». Como WhatsApp, a quien MENCIONAN le suena
   * aunque haya silenciado el grupo: es justo para lo que sirve mencionar.
   */
  it('mencionado en un chat silenciado: le suena igual', async () => {
    await ChatModel.updateOne({ _id: chatId, 'members.userId': maria }, { $set: { 'members.$.muted': true } });
    await DeviceModel.create({ deviceId: 'd-maria-2', userId: maria, platform: 'android', pushToken: 'tok-maria-2', capacidades: [CAPACIDAD_MENSAJE_NATIVO] });

    await notifyOffline({
      message: message({ body: '@María ven', menciones: [{ userId: String(maria), desde: 0, largo: 6 }] }),
      members: members(),
      senderId: String(jose),
    });

    expect(sent.map((s) => s.tokens)).toEqual([['tok-maria']]);
    expect(datos.map((d) => [d.tokens, d.data.silencioso])).toEqual([[['tok-maria-2'], '0']]);
  });

  it('en un grupo dice de qué grupo', async () => {
    await ChatModel.updateOne({ _id: chatId }, { $set: { kind: 'group', name: 'Los originales' } });
    await DeviceModel.updateOne({ deviceId: 'd-maria' }, { $set: { platform: 'android', capacidades: [CAPACIDAD_MENSAJE_NATIVO] } });

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(datos[0]!.data).toMatchObject({ chat: 'Los originales', autor: 'José' });
  });
});

/**
 * FL11 (José, 18/10, teléfono real): avisos duplicados en dos formatos. Su
 * teléfono figuraba en dos devices con el MISMO token: uno nativo y uno viejo.
 */
describe('notifyOffline — un token, un envío (FL11)', () => {
  it('el mismo teléfono en un device nativo y en uno viejo recibe SOLO el push de datos', async () => {
    await DeviceModel.updateOne({ deviceId: 'd-maria' }, { $set: { platform: 'android', capacidades: [CAPACIDAD_MENSAJE_NATIVO] } });
    await DeviceModel.create({ deviceId: 'd-maria-viejo', userId: maria, pushToken: 'tok-maria' });

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(sent).toHaveLength(0);
    expect(datos.map((d) => d.tokens)).toEqual([['tok-maria']]);
  });

  it('un token repetido en varios devices viejos recibe un solo push común', async () => {
    await DeviceModel.create([
      { deviceId: 'd-maria-b', userId: maria, pushToken: 'tok-maria' },
      { deviceId: 'd-maria-c', userId: maria, pushToken: 'tok-maria' },
    ]);

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(sent.flatMap((m) => m.tokens)).toEqual(['tok-maria']);
  });

  it('el push de datos lleva el teléfono de quien escribe, para buscarlo en la agenda', async () => {
    await DeviceModel.updateOne({ deviceId: 'd-maria' }, { $set: { platform: 'android', capacidades: [CAPACIDAD_MENSAJE_NATIVO] } });

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });

    expect(datos[0]!.data).toMatchObject({ telefono: '900000001' });
  });
});

describe('notifyOffline — responder desde el aviso (FL11)', () => {
  it('trae el token para responder; en un chat secreto, no', async () => {
    await DeviceModel.updateOne({ deviceId: 'd-maria' }, { $set: { platform: 'android', capacidades: [CAPACIDAD_MENSAJE_NATIVO] } });

    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });
    await ChatModel.updateOne({ _id: chatId }, { $set: { encrypted: true } });
    await notifyOffline({ message: message({ seq: 2 }), members: members(), senderId: String(jose) });

    expect(typeof datos[0]!.data.respuesta).toBe('string');
    expect(datos[0]!.data.respuesta).not.toBe('');
    expect(datos[1]!.data.respuesta).toBe('');
  });
});

/**
 * E3 (20/10): una respuesta en un hilo le suena a quien escribió la raíz, a
 * quien ya respondió y a los mencionados; a los demás, no. Con «También enviar
 * al chat», a todos.
 */
describe('notifyOffline — respuestas en un hilo', () => {
  const tercero = async () => {
    const carla = (await UserModel.create({ phone: '900000003', name: 'Carla' }))._id;
    await ChatModel.updateOne({ _id: chatId }, { $push: { members: { userId: carla, role: 'member' } } });
    await DeviceModel.create({ deviceId: 'd-carla', userId: carla, pushToken: 'tok-carla' });
    return carla;
  };

  it('solo a quien escribió la raíz (y a quien ya respondió), no al resto del grupo', async () => {
    const carla = await tercero();
    await MessageModel.create({ chatId, seq: 1, senderId: maria, clientKey: 'raiz', kind: 'text', body: 'raíz', at: new Date() });

    await notifyOffline({ message: message({ seq: 2, hiloDe: 1, body: 'respuesta' }), members: [...members(), String(carla)], senderId: String(jose) });

    expect(sent).toHaveLength(1);
    expect(sent[0]?.tokens).toEqual(['tok-maria']);
    expect(sent[0]?.body).toContain('En un hilo');
  });

  it('al mencionado le suena aunque no esté en el hilo; con «también al chat», a todos', async () => {
    const carla = await tercero();
    await MessageModel.create({ chatId, seq: 1, senderId: maria, clientKey: 'raiz', kind: 'text', body: 'raíz', at: new Date() });

    await notifyOffline({ message: message({ seq: 2, hiloDe: 1, menciones: [{ userId: String(carla), desde: 0, largo: 6 }] }), members: [...members(), String(carla)], senderId: String(jose) });
    expect(sent.flatMap((envio) => envio.tokens).sort()).toEqual(['tok-carla', 'tok-maria']);

    sent = [];
    await notifyOffline({ message: message({ seq: 3, hiloDe: 1, enElChat: true }), members: [...members(), String(carla)], senderId: String(jose) });
    expect(sent.flatMap((envio) => envio.tokens).sort()).toEqual(['tok-carla', 'tok-maria']);
  });
});

describe('avisarReaccion', () => {
  it('le suena al autor del mensaje con el emoji y el extracto', async () => {
    await avisarReaccion({ chatId: String(chatId), seq: 4, autor: String(maria), quien: String(jose), emoji: '👍', cuerpo: 'Ya llegó la tolva' });

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ tokens: ['tok-maria'], title: 'José', body: 'Reaccionó 👍 a «Ya llegó la tolva»' });
  });

  it('nada si reacciono a lo mío, si el autor está conectado o si silenció el chat', async () => {
    await avisarReaccion({ chatId: String(chatId), seq: 4, autor: String(jose), quien: String(jose), emoji: '👍' });
    markOnline(String(maria));
    await avisarReaccion({ chatId: String(chatId), seq: 4, autor: String(maria), quien: String(jose), emoji: '👍' });
    __resetPresence();
    await ChatModel.updateOne({ _id: chatId, 'members.userId': maria }, { $set: { 'members.$.muted': true } });
    await avisarReaccion({ chatId: String(chatId), seq: 4, autor: String(maria), quien: String(jose), emoji: '👍' });

    expect(sent).toHaveLength(0);
  });
});

/**
 * Tapping a notice must land where the message is (agentes 25/10/2026): in its SPACE, and inside its THREAD when
 * it is a reply. The push carries both, as text; the phone validates them before using them.
 */
describe('the notice says where its message lives (space and thread)', () => {
  let spaceId: Types.ObjectId;

  beforeEach(async () => {
    spaceId = new Types.ObjectId();
    await DeviceModel.create({ deviceId: 'd-maria-tel', userId: maria, platform: 'android', pushToken: 'tok-maria-tel', capacidades: [CAPACIDAD_MENSAJE_NATIVO] });
  });

  it('a message in a channel of a space carries the space, in the common push and in the data-only one', async () => {
    // Arrange
    await ChatModel.updateOne({ _id: chatId }, { $set: { kind: 'group', name: 'obra', workspaceId: spaceId } });
    // Act
    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });
    // Assert
    expect(sent[0]?.data).toMatchObject({ workspaceId: String(spaceId) });
    expect(datos[0]?.data).toMatchObject({ workspaceId: String(spaceId), hiloDe: '' });
  });

  it('a reply in a thread carries the root message of the thread, as text', async () => {
    await ChatModel.updateOne({ _id: chatId }, { $set: { kind: 'group', name: 'obra', workspaceId: spaceId } });
    await notifyOffline({ message: message({ seq: 7, hiloDe: 5, enElChat: true }), members: members(), senderId: String(jose) });
    expect(sent[0]?.data).toMatchObject({ seq: 7, hiloDe: '5', workspaceId: String(spaceId) });
    expect(datos[0]?.data).toMatchObject({ seq: '7', hiloDe: '5', workspaceId: String(spaceId) });
  });

  it('a personal 1:1 has no space and no thread: both go empty, never undefined', async () => {
    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });
    expect(sent[0]?.data).toMatchObject({ workspaceId: '', hiloDe: '' });
    expect(datos[0]?.data).toMatchObject({ workspaceId: '', hiloDe: '' });
  });

  it('a reaction opens the right space too', async () => {
    await ChatModel.updateOne({ _id: chatId }, { $set: { workspaceId: spaceId } });
    await avisarReaccion({ chatId: String(chatId), seq: 4, autor: String(maria), quien: String(jose), emoji: '👍' });
    expect(sent[0]?.data).toMatchObject({ chatId: String(chatId), seq: 4, workspaceId: String(spaceId) });
  });

  it('a ticked task opens the right space too', async () => {
    await ChatModel.updateOne({ _id: chatId }, { $set: { workspaceId: spaceId } });
    await notifyTasksDone({ chatId: String(chatId), seq: 3, title: 'Lista', notices: [{ to: String(maria), body: 'Ana marcó una tarea' }] });
    expect(sent[0]?.data).toMatchObject({ chatId: String(chatId), seq: 3, workspaceId: String(spaceId) });
  });

  it('a reaction in a personal chat carries an empty space', async () => {
    await avisarReaccion({ chatId: String(chatId), seq: 4, autor: String(maria), quien: String(jose), emoji: '👍' });
    expect(sent[0]?.data).toMatchObject({ workspaceId: '' });
  });
});

/**
 * Which Dali tab a tapped notice opens (José 20/11, via agentes): a sales prospect goes to Bandeja, a direct
 * 1:1 (`listing: 'chat'`) goes to Chats. Empty outside a Dali prospect channel.
 */
describe('the notice says which Dali tab to open', () => {
  const asProspectChat = (prospectId: string, listing?: 'prospect' | 'chat') =>
    Promise.all([
      ChatModel.updateOne({ _id: chatId }, { $set: { prospectId } }),
      ProspectChannelModel.create({ workspaceId: new Types.ObjectId(), appId: new Types.ObjectId(), prospectId, chatId, phone: '51900000002', lastActivityAt: new Date().toISOString(), ...(listing ? { listing } : {}) }),
    ]);

  it('a plain chat (no prospect) carries an empty tab', async () => {
    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });
    expect(sent[0]?.data).toMatchObject({ daliTab: '' });
  });

  it('a sales prospect (no listing, or listing «prospect») opens Bandeja', async () => {
    await asProspectChat('p-1');
    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });
    expect(sent[0]?.data).toMatchObject({ daliTab: 'inbox' });
  });

  it('a direct chat (`listing: \'chat\'`) opens Chats, in the common push and in the data-only one', async () => {
    await DeviceModel.create({ deviceId: 'd-maria-tel', userId: maria, platform: 'android', pushToken: 'tok-maria-tel', capacidades: [CAPACIDAD_MENSAJE_NATIVO] });
    await asProspectChat('p-2', 'chat');
    await notifyOffline({ message: message(), members: members(), senderId: String(jose) });
    expect(sent[0]?.data).toMatchObject({ daliTab: 'chats' });
    expect(datos[0]?.data).toMatchObject({ daliTab: 'chats' });
  });
});
