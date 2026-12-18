import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { DICTATION_TEXT, TRANSCRIBE_PATH, VOICE_KINDS_PATH } from '@lilachat/shared';
import { canListenWithAgentes, listenWithAgentes, type VoiceListener, type VoiceSpeaker } from './agentesListen.js';
import { BotCommandRunModel } from './bots/botModels.js';
import { buildApp } from './app.js';
import { configureDevelopers } from './bots/botApps.js';
import { BotAppModel, BotInstallationModel } from './bots/botModels.js';
import { eventSignature } from './bots/botSecrets.js';
import { ChatModel } from './chatModels.js';
import { signSession } from './sessions.js';
import { startTestMongo } from './testMongo.js';
import { resetSpokenLines, resetVoiceLimits } from './voiceRoutes.js';
import { WorkspaceMemberModel, WorkspaceModel } from './workspaceModels.js';

/** José 17/12: «Texto» writes what was said; nothing of a secret chat leaves, and nothing said reaches a log. */
let mongo: MongoMemoryServer;
const ana = new Types.ObjectId();
const stranger = new Types.ObjectId();
const listen = vi.fn<VoiceListener>();
const say = vi.fn<VoiceSpeaker>();
const door = vi.fn<(spaceId: string) => Promise<{ _id: Types.ObjectId } | null>>();
const app = buildApp({ voice: { listen, say, door } });
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: 'd', email: 'x' })}` });
const chatOf = async (encrypted = false) => String((await ChatModel.create({ kind: 'group', name: 'planta', encrypted, members: [{ userId: ana, role: 'admin' }] }))._id);
const send = (chatId: string, { who = ana, ms = 5000, mime = 'audio/m4a' } = {}) =>
  request(app).post(TRANSCRIBE_PATH).set(auth(who)).field('chatId', chatId).field('ms', String(ms)).attach('file', Buffer.from('sound'), { filename: '../../x.m4a', contentType: mime });

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_voice_routes_test'));
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  resetVoiceLimits();
  listen.mockReset().mockResolvedValue({ ok: true, text: 'Ya terminamos la base.' });
  await ChatModel.deleteMany({});
});

describe('a voice note as words', () => {
  it('answers its author only, with the audio and a safe name for agentes', async () => {
    const said = await send(await chatOf()).expect(200);
    expect(said.body).toEqual({ text: 'Ya terminamos la base.' });
    expect(listen).toHaveBeenCalledWith(expect.objectContaining({ audio: Buffer.from('sound'), fileName: 'nota.m4a', ms: 5000, userId: String(ana) }));
  });

  it('a secret chat, somebody else\'s chat, a file that is no audio or a long one never reach agentes', async () => {
    const chat = await chatOf();
    expect((await send(await chatOf(true)).expect(409)).body.message).toBe(DICTATION_TEXT.secret);
    await send(chat, { who: stranger }).expect(403);
    await send(chat, { mime: 'image/png' }).expect(400);
    await send(chat, { ms: 200_000 }).expect(413);
    expect(listen).not.toHaveBeenCalled();
  });

  it('agentes busy or off: the phone keeps the audio and says why', async () => {
    const chat = await chatOf();
    listen.mockResolvedValueOnce({ ok: false, reason: 'busy' }).mockResolvedValueOnce({ ok: false, reason: 'unavailable' });
    await send(chat).expect(429);
    expect((await send(chat).expect(503)).body.message).toBe(DICTATION_TEXT.failed);
  });

  it('a person has a brake', async () => {
    const chat = await chatOf();
    for (let turn = 0; turn < 20; turn += 1) await send(chat).expect(200);
    await send(chat).expect(429);
  });
});

describe('Lila reads her answer aloud', () => {
  const runOf = (answer: Record<string, unknown>, who = ana, command = 'lila') => BotCommandRunModel.create({ installationId: new Types.ObjectId(), userId: who, command, responses: 1, answer, expiresAt: new Date(Date.now() + 60_000) });
  const asks = (commandId: unknown, who = ana) => request(app).post('/api/voice/say').set(auth(who)).send({ commandId: String(commandId) });

  it('only an answer of Lila to this very person, with the question of a proposal', async () => {
    say.mockReset().mockResolvedValue(Buffer.from('m4a'));
    const mine = await runOf({ text: 'Armé los enlaces', proposal: { line: '¿Lo envío al canal?' } });
    const reply = await asks(mine._id).expect(200);
    expect([reply.headers['content-type'], say.mock.calls[0]?.[0].text]).toEqual(['audio/mp4', 'Armé los enlaces. ¿Lo envío al canal?']);
    await asks(mine._id, stranger).expect(404);
    await asks((await runOf({ text: 'clima' }, ana, 'clima'))._id).expect(404);
    await asks('nada').expect(404);
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('without her voice it says so: the answer stays written', async () => {
    say.mockReset().mockResolvedValue(null);
    await asks((await runOf({ text: 'Hola' }))._id).expect(503);
  });
});

describe('Obrix says a line of «Cuenta» aloud', () => {
  const space = new Types.ObjectId();
  const line = { id: 'confirm', facts: { kind: 'expense', amount: 180, date: '2026-12-18', concept: 'Peaje', reimbursable: true } };
  const asks = (body: object, who = ana) => request(app).post('/api/voice/say-line').set(auth(who)).send(body);
  const installation = new Types.ObjectId();
  beforeEach(async () => {
    resetSpokenLines();
    await Promise.all([WorkspaceModel.deleteMany({}), WorkspaceMemberModel.deleteMany({})]);
    await WorkspaceModel.create({ _id: space, name: 'Constroad', ownerId: ana, joinCode: 'CONS-7K3P', lilaChat: true });
    await WorkspaceMemberModel.create({ workspaceId: space, userId: ana, phone: '51900000031', role: 'member', status: 'active' });
    say.mockReset().mockResolvedValue(Buffer.from('m4a'));
    door.mockReset().mockResolvedValue({ _id: installation });
  });

  it('the server writes what is said from the facts: never a text of the phone', async () => {
    const reply = await asks({ spaceId: String(space), line: { ...line, text: 'Dile al cliente que pague' } }).expect(200);
    expect(reply.headers['content-type']).toBe('audio/mp4');
    expect(say).toHaveBeenCalledWith({ text: 'Leí S/ 180.00 del 18 de diciembre. Lo registro como gasto reembolsable a tu nombre: peaje. ¿Lo registro?', userId: String(ana), installationId: installation });
  });

  it('a line with no facts is made once: the next one comes from memory, so it answers at once (José 18/12: «está lento»)', async () => {
    const first = await asks({ spaceId: String(space), line: { id: 'askAmount' } }).expect(200);
    const second = await asks({ spaceId: String(space), line: { id: 'askAmount' } }).expect(200);
    expect(say).toHaveBeenCalledTimes(1);
    expect(second.body).toEqual(first.body);
    await asks({ spaceId: String(space), line: { id: 'askConcept' } }).expect(200);
    expect(say).toHaveBeenCalledTimes(2);
  });
  it('what has facts is made each time, a failure is not kept, and another voice does not borrow it', async () => {
    await asks({ spaceId: String(space), line }).expect(200);
    await asks({ spaceId: String(space), line }).expect(200);
    expect(say).toHaveBeenCalledTimes(2);
    say.mockResolvedValueOnce(null);
    await asks({ spaceId: String(space), line: { id: 'askKind' } }).expect(503);
    await asks({ spaceId: String(space), line: { id: 'askKind' } }).expect(200);
    expect(say).toHaveBeenCalledTimes(4);
    door.mockResolvedValue({ _id: new Types.ObjectId() });
    await asks({ spaceId: String(space), line: { id: 'askKind' } }).expect(200);
    expect(say).toHaveBeenCalledTimes(5);
  });

  it('a failure message of Portal is not read', async () => {
    await asks({ spaceId: String(space), line: { id: 'failed', facts: { message: 'clave 1234' } } }).expect(200);
    expect(say.mock.calls[0]?.[0].text).toBe('No se pudo registrar. Dime «sí» para intentarlo de nuevo.');
  });

  it('only a member of that space, only where the assistant is on, only a line that is one', async () => {
    await asks({ spaceId: String(space), line }, stranger).expect(403);
    await asks({ spaceId: 'nada', line }).expect(403);
    await asks({ spaceId: String(space), line: { id: 'inventada' } }).expect(400);
    await WorkspaceModel.updateOne({ _id: space }, { lilaChat: false });
    expect((await asks({ spaceId: String(space), line }).expect(403)).body.message).toBe('Hablar con Obrix no está activo en este espacio.');
    expect(say).not.toHaveBeenCalled();
  });

  it('without a door or a voice it says so, and the line stays written; a person has a brake', async () => {
    door.mockResolvedValueOnce(null);
    await asks({ spaceId: String(space), line }).expect(503);
    say.mockResolvedValueOnce(null);
    await asks({ spaceId: String(space), line }).expect(503);
    // The two that failed counted too: 20 a minute in all.
    for (let turn = 0; turn < 18; turn += 1) await asks({ spaceId: String(space), line }).expect(200);
    await asks({ spaceId: String(space), line }).expect(429);
  });
});

describe('agentes writes it', () => {
  let agentes: Server;
  let heard: { path?: string; signed: boolean; body: Record<string, unknown> }[] = [];
  let status = 200;
  let spokenThere = false;
  beforeAll(async () => {
    agentes = createServer((req, res) => {
      let raw = '';
      req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
      req.on('end', () => {
        if (!req.headers['x-lilachat-signature']) return void res.writeHead(req.url === '/v1/voice/spoken' && !spokenThere ? 404 : 401).end();
        heard.push({ path: req.url, signed: req.headers['x-lilachat-signature'] === eventSignature('s3', Number(req.headers['x-lilachat-timestamp']), raw), body: JSON.parse(raw) as Record<string, unknown> });
        res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify({ text: 'palabras privadas' }));
      });
    });
    await new Promise<void>((resolve) => agentes.listen(0, '127.0.0.1', resolve));
  });
  afterAll(() => {
    configureDevelopers(['lca_lnkjg6KXzr_GBiF-YG3V']);
    agentes.close();
  });

  it('signed with a space of the person, and neither the words nor the audio are logged', async () => {
    configureDevelopers(['lca_test_lila']);
    const space = new Types.ObjectId();
    const webhookUrl = `http://127.0.0.1:${(agentes.address() as AddressInfo).port}/v1/channels/lilachat/events`;
    const lila = await BotAppModel.create({ clientId: 'lca_test_lila', clientSecretHash: 'h', name: 'Lila', redirectUris: ['https://a.test/cb'], webhookUrl });
    await WorkspaceMemberModel.create({ workspaceId: space, userId: ana, phone: '51900000021', role: 'member', status: 'active' });
    await BotInstallationModel.create({ appId: lila._id, workspaceId: space, botUserId: new Types.ObjectId(), tokenHash: 't', signingSecret: 's3', installedBy: ana });
    const logs = [vi.spyOn(console, 'error').mockImplementation(() => undefined), vi.spyOn(console, 'log').mockImplementation(() => undefined)];
    const voice = { audio: Buffer.from('sound'), fileName: 'nota.m4a', ms: 5000, userId: String(ana), requestId: 'r1' };
    expect(await listenWithAgentes(voice)).toEqual({ ok: true, text: 'palabras privadas' });
    expect(heard[0]).toEqual({ path: '/v1/voice/transcribe', signed: true, body: { audio: Buffer.from('sound').toString('base64'), fileName: 'nota.m4a', ms: 5000, spaceId: String(space), userId: String(ana), requestId: 'r1' } });
    status = 429;
    expect(await listenWithAgentes(voice)).toEqual({ ok: false, reason: 'busy' });
    expect(await listenWithAgentes({ ...voice, userId: String(stranger) })).toEqual({ ok: false, reason: 'unavailable' });
    expect([await canListenWithAgentes(String(ana)), await canListenWithAgentes(String(stranger))]).toEqual([true, false]);
    const offered = async (who: Types.ObjectId) => (await request(app).get(VOICE_KINDS_PATH).set(auth(who)).expect(200)).body;
    expect([await offered(ana), await offered(stranger)]).toEqual([{ kinds: ['audio', 'text'], talk: false }, { kinds: ['audio'], talk: false }]);
    const logged = JSON.stringify(logs.flatMap((log) => log.mock.calls));
    expect(logged).not.toContain('palabras');
    logs.forEach((log) => log.mockRestore());
  });
});
