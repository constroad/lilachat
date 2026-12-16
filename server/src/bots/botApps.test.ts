import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotInstallationModel, OAuthCodeModel } from './botModels.js';
import { configureDevelopers } from './botApps.js';
import { configureAppsAnnounce } from './botAnnounce.js';
import { forgetBots } from './botRegistry.js';
import { sha256 } from './botSecrets.js';
import { openEveryItem } from './testItems.js';

/** Apps made by a developer app through a manifest (`specs/BOTS-API.spec.md` §0-bis): no secret per app through a person. */
let mongo: MongoMemoryServer;
const app = buildApp({});
const REDIRECT = 'https://agentes.example.com/canales/lilachat/vuelta';
const VERIFIER = 'v'.repeat(64);
const CHALLENGE = createHash('sha256').update(VERIFIER).digest('base64url');
const basic = (clientId: string, secret: string) => ({ Authorization: `Basic ${Buffer.from(`${clientId}:${secret}`).toString('base64')}` });
const asLila = basic('lca_dev_lila', 'lcx_dev_secret');
const asOther = basic('lca_dev_other', 'lcx_other_secret');
let jose: Types.ObjectId;
let spaceId: Types.ObjectId;
let hook: Server;
let hookUrl = '';
const received: { headers: IncomingMessage['headers']; body: string }[] = [];
const manifest = () => ({ key: 'inframaq', name: 'Inframaq', redirect_uri: REDIRECT, webhook_url: hookUrl, install_url: 'https://agentes.example.com/canales/lilachat/instalar?app=inframaq', commands: [{ command: 'clima', description: 'Clima de la planta' }] });
const asJose = { get Authorization() { return `Bearer ${signSession({ userId: String(jose), deviceId: 'd-jose', email: 'x' })}`; } };

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_bot_apps'));
  hook = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received.push({ headers: req.headers, body });
      res.end();
    });
  });
  await new Promise<void>((resolve) => hook.listen(0, '127.0.0.1', resolve));
  hookUrl = `http://127.0.0.1:${(hook.address() as AddressInfo).port}/events`;
  configureDevelopers(['lca_dev_lila', 'lca_dev_other']);
});
afterAll(async () => {
  hook.close();
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  received.length = 0;
  forgetBots();
  await Promise.all([UserModel, ChatModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, OAuthCodeModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  jose = (await UserModel.create({ phone: '902049935', name: 'José' }))._id;
  spaceId = (await WorkspaceModel.create({ name: 'INFRAMAQ', ownerId: jose, joinCode: 'INFR-7K3P' }))._id;
  await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: jose, phone: '902049935', role: 'owner', status: 'active' });
  await BotAppModel.create([
    { clientId: 'lca_dev_lila', clientSecretHash: sha256('lcx_dev_secret'), name: 'Lila', redirectUris: [REDIRECT], webhookUrl: hookUrl },
    { clientId: 'lca_dev_other', clientSecretHash: sha256('lcx_other_secret'), name: 'Otra', redirectUris: [REDIRECT], webhookUrl: hookUrl },
    { clientId: 'lca_plain', clientSecretHash: sha256('lcx_plain_secret'), name: 'Suelta', redirectUris: [REDIRECT], webhookUrl: hookUrl },
  ]);
});

async function installWith(clientId: string, clientSecret: string) {
  const authorized = await request(app).post('/api/oauth/authorize').set(asJose).send({ client_id: clientId, redirect_uri: REDIRECT, state: 'state-0123456789abcdef', code_challenge: CHALLENGE, code_challenge_method: 'S256', space_id: String(spaceId), decision: 'approve' }).expect(200);
  return request(app).post('/api/oauth/token').send({ grant_type: 'authorization_code', code: new URL(authorized.body.redirect).searchParams.get('code'), redirect_uri: REDIRECT, client_id: clientId, client_secret: clientSecret, code_verifier: VERIFIER });
}

describe('who may create apps', () => {
  it('only a developer app, with its right secret', async () => {
    expect((await request(app).post('/api/bots/apps').send(manifest()).expect(401)).body.error).toBe('invalid_client');
    await request(app).post('/api/bots/apps').set(basic('lca_dev_lila', 'lcx_wrong')).send(manifest()).expect(401);
    expect((await request(app).post('/api/bots/apps').set(basic('lca_plain', 'lcx_plain_secret')).send(manifest()).expect(403)).body.error).toBe('not_a_developer');
    expect((await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), key: 'Mal' }).expect(400)).body.error).toBe('invalid_request');
  });
});

describe('the manifest', () => {
  it('201 with the secret the first time, 200 without it after; the fields and commands follow the manifest', async () => {
    const first = await request(app).post('/api/bots/apps').set(asLila).send(manifest()).expect(201);
    expect(first.body.client_id).toMatch(/^lca_/);
    expect(first.body.client_secret).toMatch(/^lcx_/);
    const again = await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), name: 'Inframaq Planta', commands: [{ command: 'tanques', description: 'Nivel' }] }).expect(200);
    expect(again.body).toEqual({ client_id: first.body.client_id });
    const stored = await BotAppModel.findOne({ clientId: first.body.client_id }).lean();
    expect(stored).toMatchObject({ name: 'Inframaq Planta', key: 'inframaq', installUrl: manifest().install_url, commands: [{ command: 'tanques', description: 'Nivel' }] });
  });

  it('the new app installs by OAuth with the secret it got, and its commands reach the space', async () => {
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send(manifest()).expect(201);
    const token = await installWith(body.client_id, body.client_secret);
    expect(token.status).toBe(200);
    expect(token.body.access_token).toMatch(/^lcb_/);
    await openEveryItem();
    const groups = (await request(app).get(`/api/workspaces/${spaceId}/commands`).set(asJose).expect(200)).body.groups;
    expect(groups).toEqual([expect.objectContaining({ appName: 'Inframaq', commands: [{ command: 'clima', description: 'Clima de la planta' }] })]);
  });

  it('the verified email goes only with the accepted scope; a newer manifest asking for it shows «permisos nuevos» until reinstalled (pending 95)', async () => {
    // Arrange: José proved his email; the app is installed without asking for it.
    await UserModel.updateOne({ _id: jose }, { $set: { email: 'jose@constroad.com', emailVerifiedAt: new Date() } });
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send(manifest()).expect(201);
    const first = await installWith(body.client_id, body.client_secret);
    expect(first.body.installed_by).toEqual({ id: String(jose), name: 'José', phone: '51902049935' });
    // Act: the manifest now asks for the email.
    await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), scopes: ['users:read.email'] }).expect(200);
    const before = (await request(app).get(`/api/workspaces/${spaceId}/app-directory`).set(asJose).expect(200)).body.apps.find((one: { name: string }) => one.name === 'Inframaq');
    const again = await installWith(body.client_id, body.client_secret);
    const after = (await request(app).get(`/api/workspaces/${spaceId}/app-directory`).set(asJose).expect(200)).body.apps.find((one: { name: string }) => one.name === 'Inframaq');
    // Assert
    expect(before.installation.newPermissions).toEqual(['Ver el correo de quien la usa, si lo verificó en Obrix']);
    expect(after.installation.newPermissions).toBeUndefined();
    expect(after.asks).toEqual(['Ver el correo de quien la usa, si lo verificó en Obrix']);
    expect(again.body.installed_by).toEqual({ id: String(jose), name: 'José', phone: '51902049935', email: 'jose@constroad.com' });
  });

  it('«Aceptar permisos»: an admin accepts the new scopes with one tap, without reinstalling; a plain member cannot (José, 30/10)', async () => {
    // Arrange: installed without scopes; the manifest now asks for the email.
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send(manifest()).expect(201);
    await installWith(body.client_id, body.client_secret);
    await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), scopes: ['users:read.email'] }).expect(200);
    const directory = async () => (await request(app).get(`/api/workspaces/${spaceId}/app-directory`).set(asJose).expect(200)).body.apps.find((one: { name: string }) => one.name === 'Inframaq');
    const { appId } = await directory();
    const ana = (await UserModel.create({ phone: '51987654321', name: 'Ana' }))._id;
    await WorkspaceMemberModel.create({ workspaceId: spaceId, userId: ana, phone: '51987654321', role: 'member', status: 'active' });
    const asAna = { Authorization: `Bearer ${signSession({ userId: String(ana), deviceId: 'd-ana', email: 'x' })}` };
    // Act
    await request(app).post(`/api/workspaces/${spaceId}/apps/${appId}/scopes`).set(asAna).expect(403);
    const accepted = await request(app).post(`/api/workspaces/${spaceId}/apps/${appId}/scopes`).set(asJose).expect(200);
    // Assert
    expect(accepted.body).toEqual({ grantedScopes: ['users:read.email'] });
    expect((await directory()).installation.newPermissions).toBeUndefined();
    expect((await BotInstallationModel.findOne({}).lean())!.grantedScopes).toEqual(['users:read.email']);
  });

  it('the «+» actions follow the manifest with the app avatar; a manifest without them removes them (agentes, 23/10)', async () => {
    // Arrange
    const attendance = { key: 'marcar_asistencia', name: 'Marcar asistencia', description: 'Ingreso, refrigerio o salida con tu foto y ubicación' };
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), avatar_url: 'https://agentes.example.com/inframaq.png', shortcuts: [attendance, { key: 'cubicar', name: 'Cubicar', kind: 'link' }] }).expect(201);
    await installWith(body.client_id, body.client_secret);
    const groups = () => request(app).get(`/api/workspaces/${spaceId}/commands`).set(asJose).expect(200).then((res) => res.body.groups);
    await openEveryItem();
    // Act
    const offered = await groups();
    await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), commands: [] }).expect(200);
    // Assert
    expect(offered).toEqual([expect.objectContaining({ appName: 'Inframaq', avatarUrl: 'https://agentes.example.com/inframaq.png', shortcuts: [attendance, { key: 'cubicar', name: 'Cubicar', link: true }] })]);
    expect(await groups()).toEqual([]);
  });

  it('a re-sent manifest tells the members of every space with the app, so their «/» list is not stale (José, 23/10)', async () => {
    // Arrange
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send(manifest()).expect(201);
    await installWith(body.client_id, body.client_secret);
    // The install tells them too, on its own time: let it pass first.
    await new Promise((resolve) => setTimeout(resolve, 50));
    const told: { userIds: readonly string[]; workspaceId: string }[] = [];
    configureAppsAnnounce((userIds, workspaceId) => told.push({ userIds, workspaceId }));
    // Act
    await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), commands: [] }).expect(200);
    await new Promise((resolve) => setTimeout(resolve, 50));
    // Assert
    expect(told).toEqual([{ userIds: [String(jose)], workspaceId: String(spaceId) }]);
    expect((await request(app).get(`/api/workspaces/${spaceId}/commands`).set(asJose).expect(200)).body.groups).toEqual([]);
    configureAppsAnnounce(() => undefined);
  });

  it("a re-sent manifest gives the app's bot users its new name and logo: an old SVG no longer shows as a letter (José, 24/10)", async () => {
    // Arrange: installed while the manifest still carried an SVG, which the apps cannot draw.
    const svg = 'https://agentes.example.com/apps/inframaq/avatar.svg';
    const png = 'https://agentes.example.com/apps/inframaq/icon-512.png';
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), avatar_url: svg }).expect(201);
    await installWith(body.client_id, body.client_secret);
    const botUser = () => UserModel.findOne({ 'app.workspaceId': spaceId }).lean();
    expect(await botUser()).toMatchObject({ name: 'Inframaq', avatarUrl: svg });
    // Act
    await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), name: 'Inframaq Planta', avatar_url: png }).expect(200);
    // Assert
    expect(await botUser()).toMatchObject({ name: 'Inframaq Planta', avatarUrl: png });
  });

  it('a manifest without a logo keeps the one the bot user has, and other apps\' bot users are not touched', async () => {
    // Arrange
    const png = 'https://agentes.example.com/apps/inframaq/icon-512.png';
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), avatar_url: png }).expect(201);
    await installWith(body.client_id, body.client_secret);
    const other = await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), key: 'portal', name: 'Portal' }).expect(201);
    await installWith(other.body.client_id, other.body.client_secret);
    // Act
    await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), name: 'Inframaq Planta' }).expect(200);
    // Assert
    const users = await UserModel.find({ 'app.workspaceId': spaceId }).sort({ name: 1 }).lean();
    expect(users.map((user) => [user.name, user.avatarUrl])).toEqual([['Inframaq Planta', png], ['Portal', undefined]]);
  });

  it('rotating gives a new secret and the old one stops working; the installation lives on', async () => {
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send(manifest()).expect(201);
    const token = (await installWith(body.client_id, body.client_secret)).body.access_token;
    const rotated = await request(app).post(`/api/bots/apps/${body.client_id}/secret`).set(asLila).expect(200);
    expect(rotated.body.client_secret).not.toBe(body.client_secret);
    expect((await installWith(body.client_id, body.client_secret)).body.error).toBe('invalid_client');
    expect((await installWith(body.client_id, rotated.body.client_secret)).status).toBe(200);
    await request(app).get('/api/bots/me').set({ Authorization: `Bearer ${token}` }).expect(401); // reinstalling replaced it, as always
  });

  it('lists only its own apps, without secrets, with how many spaces have them', async () => {
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send(manifest()).expect(201);
    await installWith(body.client_id, body.client_secret);
    await request(app).post('/api/bots/apps').set(asOther).send({ ...manifest(), key: 'portal', name: 'Portal' }).expect(201);
    const listed = (await request(app).get('/api/bots/apps').set(asLila).expect(200)).body.apps;
    expect(listed).toEqual([{ client_id: body.client_id, key: 'inframaq', name: 'Inframaq', redirect_uri: REDIRECT, webhook_url: hookUrl, install_url: manifest().install_url, commands: [{ command: 'clima', description: 'Clima de la planta' }], shortcuts: [], installations: 1 }]);
    expect(JSON.stringify(listed)).not.toContain('lcx_');
  });

  it("another developer's app is 404, never 403", async () => {
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send(manifest()).expect(201);
    await request(app).post(`/api/bots/apps/${body.client_id}/secret`).set(asOther).expect(404);
    await request(app).delete(`/api/bots/apps/${body.client_id}`).set(asOther).expect(404);
  });

  it('deleting tells every space (app.uninstalled, by nobody), revokes and removes the app', async () => {
    const { body } = await request(app).post('/api/bots/apps').set(asLila).send(manifest()).expect(201);
    const token = (await installWith(body.client_id, body.client_secret)).body.access_token;
    await request(app).delete(`/api/bots/apps/${body.client_id}`).set(asLila).expect(204);
    const notice = received.find((one) => one.headers['x-lilachat-event'] === 'app.uninstalled');
    expect(JSON.parse(notice!.body).data).toEqual({ by: null });
    await request(app).get('/api/bots/me').set({ Authorization: `Bearer ${token}` }).expect(401);
    expect(await BotAppModel.countDocuments({ clientId: body.client_id })).toBe(0);
    await request(app).delete(`/api/bots/apps/${body.client_id}`).set(asLila).expect(404);
  });

  it('twenty apps per developer at most', async () => {
    for (let index = 0; index < 20; index++) await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), key: `app-${index}` }).expect(201);
    expect((await request(app).post('/api/bots/apps').set(asLila).send({ ...manifest(), key: 'one-more' }).expect(400)).body.error).toBe('too_many_apps');
  });
});
