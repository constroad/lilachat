import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from './testMongo.js';
import { buildApp } from './app.js';
import { DeviceModel, UserModel } from './models.js';
import { WorkspaceMemberModel, WorkspaceModel } from './workspaceModels.js';
import { JoinRequestNoticeModel, REQUEST_NOTICE_GAP_S, notifyJoinRequest } from './joinRequestPush.js';
import { __resetPresence, markOnline } from './presence.js';
import type { PushMessage } from './pushSender.js';
import { setPushSender } from './pushService.js';
import { signSession } from './sessions.js';
import { configureWorkspaceNotices } from './workspaceNotices.js';

const web = vi.hoisted(() => ({ sent: [] as { endpoints: string[]; payload: unknown }[] }));
vi.mock('./webPushSender.js', async (original) => ({
  ...(await original<typeof import('./webPushSender.js')>()),
  sendWebPush: async (subscriptions: { endpoint: string }[], payload: unknown) => void (subscriptions.length && web.sent.push({ endpoints: subscriptions.map((one) => one.endpoint), payload })),
}));

/** José 16/12: «sí, que les llegue la notificación en la app y la web». */
let mongo: MongoMemoryServer;
const app = buildApp();
const sent: PushMessage[] = [];
type Who = 'owner' | 'admin' | 'member' | 'ghost' | 'asks';
const users = {} as Record<Who, Types.ObjectId>;
let spaceId: Types.ObjectId;
let code: string;
const jwt = (who: Who) => `Bearer ${signSession({ userId: String(users[who]), deviceId: `d-${who}`, email: `${who}@qa.local` })}`;
const ask = () => request(app).post('/api/workspaces/join').set('Authorization', jwt('asks')).send({ code });

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri());
});
afterAll(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});
beforeEach(async () => {
  sent.length = 0;
  web.sent.length = 0;
  __resetPresence();
  setPushSender({ send: async (message) => void sent.push(message) });
  await Promise.all([UserModel, DeviceModel, WorkspaceModel, WorkspaceMemberModel, JoinRequestNoticeModel].map((model) => (model as typeof UserModel).deleteMany({})));
  const names: Who[] = ['owner', 'admin', 'member', 'ghost', 'asks'];
  const created = await UserModel.create(names.map((name, index) => ({ phone: `90000080${index}`, name: name === 'asks' ? 'Ana Torres' : name })));
  names.forEach((name, index) => (users[name] = created[index]!._id as Types.ObjectId));
  await DeviceModel.create(names.map((name) => ({ deviceId: `p-${name}`, userId: users[name], platform: 'android' as const, pushToken: `tok-${name}` })));
  await DeviceModel.create({ deviceId: 'w-admin', userId: users.admin, platform: 'web', pushToken: JSON.stringify({ endpoint: 'https://push.test/admin', keys: { p256dh: 'p', auth: 'a' } }) });
  const space = (await request(app).post('/api/workspaces').set('Authorization', jwt('owner')).send({ name: 'Test', joinPolicy: 'approval' }).expect(201)).body.workspace as { id: string; joinCode: string };
  spaceId = new Types.ObjectId(space.id);
  code = space.joinCode;
  await WorkspaceMemberModel.create([
    { workspaceId: spaceId, userId: users.admin, phone: '900000801', role: 'admin', status: 'active' },
    { workspaceId: spaceId, userId: users.member, phone: '900000802', role: 'member', status: 'active' },
    { workspaceId: spaceId, userId: users.ghost, phone: '900000803', role: 'admin', status: 'active', hidden: true },
  ]);
});

describe('someone asks to come into a space', () => {
  it('rings the owner and the admins on phone and web, also with the app open; never a member, a hidden one nor who asks', async () => {
    markOnline(String(users.admin));
    await ask().expect(200);
    await vi.waitFor(() => expect(web.sent).toHaveLength(1));
    const data = { chatId: '', seq: 0, tipo: 'solicitud', workspaceId: String(spaceId) };
    expect(sent.map((one) => ({ ...one, tokens: [...one.tokens].sort() }))).toEqual([{ tokens: ['tok-admin', 'tok-owner'], title: 'Test', body: 'Ana Torres quiere unirse', data, tag: `solicitud:${String(spaceId)}` }]);
    expect(web.sent[0]).toEqual({ endpoints: ['https://push.test/admin'], payload: { title: 'Test', body: 'Ana Torres quiere unirse', data } });
    expect(JSON.stringify([sent, web.sent])).not.toContain('900000804');
  });

  it('asking, withdrawing and asking again rings once; after the gap it rings again', async () => {
    const asked = { workspaceId: spaceId, userId: users.asks };
    const start = new Date();
    await Promise.all([notifyJoinRequest(asked, start), notifyJoinRequest(asked, start)]);
    await notifyJoinRequest(asked, new Date(start.getTime() + 60_000));
    expect(sent).toHaveLength(1);
    await notifyJoinRequest(asked, new Date(start.getTime() + REQUEST_NOTICE_GAP_S * 1000));
    expect(sent).toHaveLength(2);
  });

  it('without a name says «Alguien»; who hides the preview reads no name', async () => {
    await UserModel.updateOne({ _id: users.asks }, { $unset: { name: 1 } });
    await UserModel.updateOne({ _id: users.owner }, { $set: { pushPreviewOff: true } });
    await notifyJoinRequest({ workspaceId: spaceId, userId: users.asks });
    expect(sent.map((one) => [one.tokens, one.body])).toEqual(expect.arrayContaining([[['tok-admin'], 'Alguien quiere unirse'], [['tok-owner'], 'Solicitud nueva']]));
  });

  it('a push that fails does not fail the request', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setPushSender({ send: async () => Promise.reject(new Error('FCM down')) });
    expect((await ask().expect(200)).body).toMatchObject({ status: 'pending' });
  });

  it('answered or withdrawn, every admin reads the list again', async () => {
    const told: string[][] = [];
    configureWorkspaceNotices((ids) => told.push([...ids]));
    const admins = [users.owner, users.admin].map(String);
    const answer = async (act: (memberId: string) => Promise<unknown>) => {
      await ask().expect(200);
      const pending = await WorkspaceMemberModel.findOne({ workspaceId: spaceId, status: 'pending' }).lean();
      told.length = 0;
      await act(String(pending!._id));
      expect(told.flat()).toEqual(expect.arrayContaining(admins));
    };
    const base = `/api/workspaces/${String(spaceId)}/members`;
    await answer((id) => request(app).delete(`${base}/${id}`).set('Authorization', jwt('owner')).expect((res) => expect(res.status).toBeLessThan(300)));
    await answer(() => request(app).post(`/api/workspaces/${String(spaceId)}/leave`).set('Authorization', jwt('asks')).expect((res) => expect(res.status).toBeLessThan(300)));
    await answer((id) => request(app).patch(`${base}/${id}`).set('Authorization', jwt('admin')).send({ status: 'active' }).expect(200));
    configureWorkspaceNotices(() => undefined);
  });
});
