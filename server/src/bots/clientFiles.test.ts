import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo, type TestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotInstallationModel } from './botModels.js';
import { ClientChannelModel } from './botClients.js';

/** Pending 121 (agentes c27e939): the service's Drive, asked to the app with `client.files.requested`. */
let mongo: TestMongo;
let hook: Server;
let hookUrl = '';
let answer: { status: number; body: unknown } = { status: 200, body: {} };
let received: { type?: string; data?: Record<string, unknown>; space?: string }[] = [];
let jose: Types.ObjectId;
let outsider: Types.ObjectId;
let ana: Types.ObjectId;
let spaceId: Types.ObjectId;
const app = buildApp();
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' })}` });
const detailOf = (who: Types.ObjectId, service = 'srv-318') => request(app).get(`/api/workspaces/${spaceId}/clients/cli-cvs/services/${service}/detail`).set(auth(who));
const filesOf = (who: Types.ObjectId, service = 'srv-318', client = 'cli-cvs') => request(app).get(`/api/workspaces/${spaceId}/clients/${client}/services/${service}/files`).set(auth(who));

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_client_files_test'));
  hook = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      const event = JSON.parse(raw) as { type?: string; data?: Record<string, unknown>; space_id?: string };
      received.push({ type: event.type, data: event.data, space: event.space_id });
      res.writeHead(answer.status, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer.body));
    });
  });
  await new Promise<void>((resolve) => hook.listen(0, '127.0.0.1', resolve));
  const address = hook.address();
  hookUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}/v1/channels/lilachat/events`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => hook.close(() => resolve()));
  await mongoose.disconnect();
  await mongo.stop();
});

beforeEach(async () => {
  received = [];
  answer = { status: 200, body: { files: [{ name: 'densidades.pdf', mime: 'application/pdf', url: 'https://lila.constroad.com/f/1', folder: 'Informes', size_bytes: 1800000 }], drive_url: 'https://drive.google.com/drive/folders/x' } };
  await Promise.all([UserModel, ChatModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, ClientChannelModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  [jose, outsider, ana] = (await UserModel.create([{ phone: '51902049935', name: 'José' }, { phone: '51911111111', name: 'Otro' }, { phone: '51922222222', name: 'Ana' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId, Types.ObjectId];
  spaceId = (await WorkspaceModel.create({ name: 'Test', ownerId: jose, joinCode: 'TEST-7K3P' }))._id;
  await WorkspaceMemberModel.create([{ workspaceId: spaceId, userId: jose, phone: '51902049935', role: 'owner', status: 'active' }, { workspaceId: spaceId, userId: outsider, phone: '51911111111', role: 'member', status: 'active' }, { workspaceId: spaceId, userId: ana, phone: '51922222222', role: 'member', status: 'active' }]);
  const botUser = (await UserModel.create({ phone: 'bot-portal', name: 'Portal' }))._id;
  const appDoc = await BotAppModel.create({ clientId: 'lca_portal', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://agentes.example.com/cb'], webhookUrl: hookUrl });
  await BotInstallationModel.create({ appId: appDoc._id, workspaceId: spaceId, botUserId: botUser, tokenHash: 'h1', signingSecret: 'secret', installedBy: jose });
  const chat = await ChatModel.create({ kind: 'group', name: 'constructora-via-sur', workspaceId: spaceId, channel: { visibility: 'private' }, members: [{ userId: botUser, role: 'member' }, { userId: jose, role: 'admin' }, { userId: ana, role: 'member' }], lastSeq: 0 });
  await ClientChannelModel.create({ workspaceId: spaceId, appId: appDoc._id, clientId: 'cli-cvs', chatId: chat._id, name: 'Constructora Vía Sur', services: [{ id: 'srv-318', name: 'Pavimentación', status: 'in_progress', url: 'https://portal.example.com/s/318' }] });
});

describe('the service Drive on demand', () => {
  it('asks the app with client, service and who; answers its files', async () => {
    // Act
    const response = await filesOf(jose).expect(200);
    // Assert
    expect(received).toEqual([{ type: 'client.files.requested', space: String(spaceId), data: { client_id: 'cli-cvs', service_id: 'srv-318', user: { id: String(jose), name: 'José', phone: '51902049935', sees_billing: true } } }]);
    expect(response.body.files).toEqual([expect.objectContaining({ name: 'densidades.pdf', folder: 'Informes', sizeBytes: 1800000 })]);
    expect(response.body.drive_url).toBe('https://drive.google.com/drive/folders/x');
  });

  it('a Drive of 200 files (well over 64 KB of JSON) arrives whole (agentes, 30/10: 149 files read as «sin respuesta»)', async () => {
    // Arrange
    const files = Array.from({ length: 200 }, (_, index) => ({ name: `informe-de-densidades-de-campo-km-12-tramo-norte-${index}.pdf`, mime: 'application/pdf', url: `https://lila.constroad.com/f/archivo-largo-${index}`, thumb_url: `https://lila.constroad.com/t/miniatura-${index}`, folder: 'Informes de laboratorio de suelos y asfalto', size_bytes: 1800000, modified_at: '2026-10-30T11:17:22.000Z' }));
    answer = { status: 200, body: { files, drive_url: 'https://drive.google.com/drive/folders/x' } };
    expect(JSON.stringify(answer.body).length).toBeGreaterThan(64_000);
    // Act
    const response = await filesOf(jose).expect(200);
    // Assert
    expect(response.body.files).toHaveLength(200);
  });

  it('a PDF Portal left without a picture (its «thumbnail» is the PDF itself) gets our page-1 preview (José 30/12)', async () => {
    // Arrange
    const pdfUrl = 'https://lila.constroad.com/files/companies/acme/service/srv-318/Formato Control.pdf';
    answer = { status: 200, body: { files: [{ name: 'Formato Control.pdf', mime: 'application/pdf', url: pdfUrl, thumb_url: pdfUrl }], drive_url: null } };
    const before = process.env.CHAT_STORAGE_ROOT;
    process.env.CHAT_STORAGE_ROOT = '/tmp/no-importa';
    try {
      // Act
      const response = await filesOf(jose).expect(200);
      // Assert
      expect(response.body.files[0].thumbUrl).toMatch(/\/media\/drive-preview\/[a-f0-9]{32}\?u=/);
    } finally {
      if (before === undefined) delete process.env.CHAT_STORAGE_ROOT;
      else process.env.CHAT_STORAGE_ROOT = before;
    }
  });

  it('a service the app did not list, another client, or someone outside the channel: 404 and no event', async () => {
    expect((await filesOf(jose, 'srv-999')).status).toBe(404);
    expect((await filesOf(jose, 'srv-318', 'otro')).status).toBe(404);
    expect((await filesOf(outsider)).status).toBe(404);
    expect((await filesOf(jose, 'srv 318')).status).toBe(404);
    expect(received).toHaveLength(0);
  });

  it('the app fails (502, product_failed): «No se pudo traer el Drive» with the service link', async () => {
    answer = { status: 502, body: { error: 'No se pudo traer el Drive', code: 'product_failed' } };
    const response = await filesOf(jose).expect(200);
    expect(response.body).toEqual({ error: 'drive_failed', message: 'No se pudo traer el Drive', drive_url: 'https://portal.example.com/s/318' });
  });
});

describe('the service detail on demand (José, 30/10: pedidos, despachos e informes)', () => {
  it('asks the app with client.service.requested and answers the validated detail', async () => {
    // Arrange
    answer = { status: 200, body: { service: { id: 'srv-318', name: 'Pavimentación', status: 'in_progress', stage_label: 'Ejecución', progress: 40 }, orders: [{ id: 'o1', date: '2026-10-12', product: 'Asfalto', quantity: 24, unit: 'm³', status_label: 'Despachado', tone: 'ok' }], dispatches: [], reports: [], totals: { orders: 148, dispatches: 0, reports: 0 } } };
    // Act
    const response = await detailOf(jose).expect(200);
    // Assert
    expect(received).toEqual([{ type: 'client.service.requested', space: String(spaceId), data: { client_id: 'cli-cvs', service_id: 'srv-318', user: { id: String(jose), name: 'José', phone: '51902049935', sees_billing: true } } }]);
    expect(response.body.detail.orders).toEqual([{ id: 'o1', date: '2026-10-12', product: 'Asfalto', quantity: 24, unit: 'm³', status: { label: 'Despachado', tone: 'ok' } }]);
    expect(response.body.detail.totals.orders).toBe(148);
  });

  it('a detail of ~400 KB arrives whole (Globofast 09/11: 250 photos over many days, agentes reads up to 512 KiB)', async () => {
    // Arrange
    const mapPhotos = Array.from({ length: 300 }, (_, index) => ({ id: `foto-${index}`, lat: -12.07, lng: -76.95, at: '2026-08-31T15:00:00.000Z', kind: 'photo', url: `https://lila.constroad.com/f/control-de-imprimacion-${index}-${'x'.repeat(600)}`, thumbnailUrl: `https://lila.constroad.com/t/${index}-${'y'.repeat(600)}` }));
    answer = { status: 200, body: { service: { id: 'srv-318', name: 'Pavimentación' }, orders: [], dispatches: [], reports: [], mapPhotos, totals: { orders: 0, dispatches: 0, reports: 0 } } };
    expect(JSON.stringify(answer.body).length).toBeGreaterThan(300_000);
    // Act
    const response = await detailOf(jose).expect(200);
    // Assert
    expect(response.body.detail?.mapPhotos).toHaveLength(300);
  });

  it('a service the app did not list or someone outside the channel: 404 and no event; a failure says so with the Portal link', async () => {
    expect((await detailOf(jose, 'srv-999')).status).toBe(404);
    expect((await detailOf(outsider)).status).toBe(404);
    expect(received).toHaveLength(0);
    answer = { status: 503, body: { error: 'Sin lector', code: 'not-configured' } };
    const failed = await detailOf(jose).expect(200);
    expect(failed.body).toEqual({ error: 'detail_failed', message: 'No se pudo traer el detalle del servicio', portal_url: 'https://portal.example.com/s/318' });
  });

  it('Portal no longer has it (agentes 6fc3ca5: 404 not-found): it says so, without a link that would 404 too', async () => {
    // Arrange
    answer = { status: 404, body: { error: 'Esta empresa no tiene ese servicio.', code: 'not-found' } };
    // Act
    const detail = await detailOf(jose).expect(200);
    const files = await filesOf(jose).expect(200);
    // Assert
    expect(detail.body).toEqual({ error: 'detail_failed', message: 'Este servicio ya no está en el Portal.', portal_url: null });
    expect(files.body).toEqual({ error: 'drive_failed', message: 'Este servicio ya no está en el Portal.', drive_url: null });
  });
});


describe('who sees the collection (José 07/11: «todo lo que es plata solo admins»)', () => {
  const viewersOf = (who: Types.ObjectId) => request(app).get(`/api/workspaces/${spaceId}/clients/cli-cvs/billing-viewers`).set(auth(who));
  const mark = (who: Types.ObjectId, target: Types.ObjectId, sees: boolean) => request(app).put(`/api/workspaces/${spaceId}/clients/cli-cvs/billing-viewers/${target}`).set(auth(who)).send({ sees });
  const seesBillingSent = () => (received.at(-1)?.data?.user as { sees_billing?: boolean } | undefined)?.sees_billing;

  it('a channel member who is not an admin does not get sees_billing', async () => {
    // Act
    await detailOf(ana).expect(200);
    // Assert
    expect(seesBillingSent()).toBeUndefined();
  });

  it('nobody is marked: marking is refused, an old mark sends no sees_billing, and unmarking clears it', async () => {
    // Arrange: a mark left from before 07/11.
    await ClientChannelModel.updateOne({ clientId: 'cli-cvs' }, { $addToSet: { billingViewers: ana } });
    // Act
    const refused = await mark(jose, ana, true);
    await detailOf(ana).expect(200);
    const onDetail = seesBillingSent();
    await filesOf(ana);
    const cleared = (await mark(jose, ana, false).expect(200)).body;
    // Assert
    expect(refused.status).toBe(400);
    expect(refused.body.message).toBe('Los montos solo los ven los admins del espacio.');
    expect(onDetail).toBeUndefined();
    expect(seesBillingSent()).toBeUndefined();
    expect(cleared).toEqual({ viewers: [] });
    expect((await ClientChannelModel.findOne({ clientId: 'cli-cvs' }).lean())?.billingViewers ?? []).toEqual([]);
    expect((await viewersOf(jose).expect(200)).body).toEqual({ viewers: [] });
  });

  it('only admins touch or list the marks; only members of the channel; a bad body is a 400', async () => {
    expect((await mark(ana, ana, false)).status).toBe(403);
    expect((await viewersOf(ana)).status).toBe(403);
    expect((await mark(jose, outsider, false)).status).toBe(404);
    expect((await request(app).put(`/api/workspaces/${spaceId}/clients/otro/billing-viewers/${ana}`).set(auth(jose)).send({ sees: false })).status).toBe(404);
    expect((await mark(jose, ana, 'si' as unknown as boolean)).status).toBe(400);
  });
});

describe('the client account on demand (José 30/10: «¿dónde veo las cotizaciones del cliente?», design f-08)', () => {
  const accountOf = (who: Types.ObjectId, client = 'cli-cvs') => request(app).get(`/api/workspaces/${spaceId}/clients/${client}/account`).set(auth(who));

  it('asks with client.account.requested, without a service, and answers the validated account', async () => {
    // Arrange
    answer = { status: 200, body: { client: { id: 'cli-cvs', name: 'Constructora Vía Sur' }, quotes: [{ id: 'q1', code: '313', date: '2026-08-28', total: 1000, status_label: 'Borrador', tone: 'neutral' }], credit_orders: [], pending: 0, totals: { quotes: 1, credit_orders: 0 } } };
    // Act
    const response = await accountOf(jose).expect(200);
    // Assert
    expect(received).toEqual([{ type: 'client.account.requested', space: String(spaceId), data: { client_id: 'cli-cvs', user: { id: String(jose), name: 'José', phone: '51902049935', sees_billing: true } } }]);
    expect(response.body.account.quotes).toEqual([{ id: 'q1', code: '313', date: '2026-08-28', total: 1000, status: { label: 'Borrador', tone: 'neutral' } }]);
    expect(response.body.account.totals).toEqual({ quotes: 1, creditOrders: 0 });
  });

  it('another client or someone outside the channel: 404 and no event; a failure says so', async () => {
    expect((await accountOf(outsider)).status).toBe(404);
    expect((await accountOf(jose, 'otro')).status).toBe(404);
    expect(received).toHaveLength(0);
    answer = { status: 502, body: { error: 'No se pudo traer la cuenta del cliente', code: 'product_failed' } };
    expect((await accountOf(jose).expect(200)).body).toEqual({ error: 'account_failed', message: 'No se pudo traer la cuenta del cliente', portal_url: null });
  });
});

describe('a report\'s PDF on demand (agentes 30/10, Portal 588e3ff9: client.report.requested)', () => {
  const pdfOf = (who: Types.ObjectId, service = 'srv-318', report = 'rep-1') => request(app).get(`/api/workspaces/${spaceId}/clients/cli-cvs/services/${service}/reports/${report}/pdf`).set(auth(who));

  it('asks with client, service and report; answers ready with its link or generating with the wait', async () => {
    // Arrange
    answer = { status: 200, body: { status: 'ready', pdf_url: 'https://lila.example.com/f/rep-1.pdf' } };
    // Act
    const ready = await pdfOf(jose).expect(200);
    // Assert
    expect(received).toEqual([{ type: 'client.report.requested', space: String(spaceId), data: { client_id: 'cli-cvs', service_id: 'srv-318', report_id: 'rep-1', user: { id: String(jose), name: 'José', phone: '51902049935', sees_billing: true } } }]);
    expect(ready.body).toEqual({ pdf: { status: 'ready', pdfUrl: 'https://lila.example.com/f/rep-1.pdf' } });
    answer = { status: 200, body: { status: 'generating', retry_after_s: 5 } };
    expect((await pdfOf(jose).expect(200)).body).toEqual({ pdf: { status: 'generating', retryAfterS: 5 } });
  });

  it('a draft\'s preview asks the same event with `preview` (José 07/11: «Ver PDF» beside «Publicar»)', async () => {
    // Arrange
    answer = { status: 200, body: { status: 'ready', pdf_url: 'https://portal.example.com/preview/rep-1' } };
    // Act
    const ready = await request(app).get(`/api/workspaces/${spaceId}/clients/cli-cvs/services/srv-318/reports/rep-1/pdf?preview=1`).set(auth(jose)).expect(200);
    // Assert
    expect(received[0]?.data).toMatchObject({ report_id: 'rep-1', preview: true });
    expect(ready.body).toEqual({ pdf: { status: 'ready', pdfUrl: 'https://portal.example.com/preview/rep-1' } });
  });

  it('a service the app did not list, a bad report id or someone outside: 404 and no event; a failure says so', async () => {
    expect((await pdfOf(jose, 'srv-999')).status).toBe(404);
    expect((await pdfOf(jose, 'srv-318', 'mal id')).status).toBe(404);
    expect((await pdfOf(outsider)).status).toBe(404);
    expect(received).toHaveLength(0);
    answer = { status: 502, body: { error: 'No se pudo traer el PDF del informe', code: 'product_failed' } };
    expect((await pdfOf(jose).expect(200)).body).toEqual({ error: 'report_pdf_failed', message: 'No se pudo traer el PDF del informe' });
  });
});

describe('Portal\'s canvas editor framed in the web (Portal 11/11: client.report.embed.requested)', () => {
  const embedOf = (who: Types.ObjectId, report = 'rep-1') => request(app).get(`/api/workspaces/${spaceId}/clients/cli-cvs/services/srv-318/reports/${report}/embed`).set(auth(who));
  const link = { url: 'https://www.constroad.com/embed/report/rep-1#t=tok.EN_1', expires_at: '2026-11-12T08:00:00.000Z' };

  it('asks with client, service, report and who (agentes signs the space role itself, 9ec3e8c); answers the link', async () => {
    // Arrange
    answer = { status: 200, body: link };
    // Act
    const admin = await embedOf(jose).expect(200);
    const member = await embedOf(ana).expect(200);
    // Assert
    expect(received[0]).toEqual({ type: 'client.report.embed.requested', space: String(spaceId), data: { client_id: 'cli-cvs', service_id: 'srv-318', report_id: 'rep-1', user: { id: String(jose), name: 'José', phone: '51902049935', sees_billing: true } } });
    expect(received[1]?.data?.user).toEqual({ id: String(ana), name: 'Ana', phone: '51922222222' });
    expect(admin.body).toEqual({ embed: { url: link.url, expiresAt: link.expires_at } });
    expect(member.headers['cache-control']).toBe('no-store');
  });

  it('a link from another origin or without its token is a failure, never framed', async () => {
    answer = { status: 200, body: { ...link, url: 'https://evil.example.com/embed/report/rep-1#t=x' } };
    expect((await embedOf(jose).expect(200)).body).toEqual({ error: 'report_embed_failed', message: 'No se pudo abrir el editor del Portal.' });
    answer = { status: 200, body: { ...link, url: 'https://www.constroad.com/embed/report/rep-1' } };
    expect((await embedOf(jose).expect(200)).body.error).toBe('report_embed_failed');
  });

  it('a bad report id or someone outside the channel: 404 and no event; Portal\'s 404 says the report is gone', async () => {
    expect((await embedOf(jose, 'mal id')).status).toBe(404);
    expect((await embedOf(outsider)).status).toBe(404);
    expect(received).toHaveLength(0);
    answer = { status: 404, body: { code: 'not-found' } };
    expect((await embedOf(jose).expect(200)).body).toEqual({ error: 'report_embed_failed', message: 'Este informe ya no está en el Portal.' });
  });
});

describe('a new report born in Portal\'s editor (José 12/11: no forms on the wide web)', () => {
  const createIn = (who: Types.ObjectId, body: object) => request(app).post(`/api/workspaces/${spaceId}/clients/cli-cvs/services/srv-318/reports/embed`).set(auth(who)).send(body);
  const link = { url: 'https://www.constroad.com/embed/report/6af0000000000000000000a1#t=tok.EN_1', expires_at: '2026-11-13T08:00:00.000Z' };

  it('asks with the type and the responsible, no report id; answers the new report\'s link', async () => {
    answer = { status: 200, body: { ...link, informeId: '6af0000000000000000000a1' } };
    const created = await createIn(ana, { type: 'CTL-IMP', responsible: ' Ana Torres ' }).expect(200);
    expect(received).toEqual([{ type: 'client.report.embed.requested', space: String(spaceId), data: { client_id: 'cli-cvs', service_id: 'srv-318', type: 'CTL-IMP', responsible: 'Ana Torres', user: { id: String(ana), name: 'Ana', phone: '51922222222' } } }]);
    expect(created.body).toEqual({ embed: { url: link.url, expiresAt: link.expires_at } });
  });

  it('a type the editor does not create, or a bad body, is a 400 and no event', async () => {
    expect((await createIn(jose, { type: 'XYZ-NEW' })).status).toBe(400);
    expect((await createIn(jose, { type: 'CTL-IMP', responsible: 'x'.repeat(81) })).status).toBe(400);
    expect((await createIn(jose, {})).status).toBe(400);
    expect(received).toHaveLength(0);
  });

  it('someone outside the channel: 404 and no event', async () => {
    expect((await createIn(outsider, { type: 'CTL-IMP' })).status).toBe(404);
    expect(received).toHaveLength(0);
  });

  it('José 16/11: a space admin creates Portal\'s block sheets in the editor, with sees_billing', async () => {
    // Arrange
    answer = { status: 200, body: { ...link, informeId: '6af0000000000000000000a1' } };
    // Act
    const money = await createIn(jose, { type: 'MET-RES', responsible: 'José' });
    const plain = await createIn(jose, { type: 'PNL-FOT' });
    // Assert
    expect([money.status, plain.status]).toEqual([200, 200]);
    expect(money.body).toEqual({ embed: { url: link.url, expiresAt: link.expires_at } });
    expect(received.map((event) => event.data?.type)).toEqual(['MET-RES', 'PNL-FOT']);
    expect(received[0]?.data).toEqual({ client_id: 'cli-cvs', service_id: 'srv-318', type: 'MET-RES', responsible: 'José', user: { id: String(jose), name: 'José', phone: '51902049935', sees_billing: true } });
  });

  it('a member without money never creates a block sheet, money or not: 404 and no event (José 07/11: «todo lo que es plata solo admins»)', async () => {
    // Arrange
    answer = { status: 200, body: { ...link, informeId: '6af0000000000000000000a1' } };
    // Act
    const statuses = [(await createIn(ana, { type: 'MET-RES' })).status, (await createIn(ana, { type: 'CONT-SRV' })).status, (await createIn(ana, { type: 'PNL-FOT' })).status];
    // Assert
    expect(statuses).toEqual([404, 404, 404]);
    expect(received).toHaveLength(0);
  });
});
