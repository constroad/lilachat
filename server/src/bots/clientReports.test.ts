import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Types } from 'mongoose';
import request from 'supertest';
import { startTestMongo } from '../testMongo.js';
import { buildApp } from '../app.js';
import { UserModel } from '../models.js';
import { ChatModel } from '../chatModels.js';
import { WorkspaceMemberModel, WorkspaceModel } from '../workspaceModels.js';
import { signSession } from '../sessions.js';
import { BotAppModel, BotCommandRunModel, BotInstallationModel } from './botModels.js';
import { ClientChannelModel } from './botClients.js';
import { ReportDraftModel } from './clientReports.js';
import { UnloadOrderModel } from './unloadOrder.js';

/** A field report filled from the channel (José 05/11, spec INFORMES-DESDE-LILACHAT §4.2): the document, then each section as a form. */
let mongo: MongoMemoryServer;
let hook: Server;
let hookUrl = '';
let answers: Record<string, { status: number; body: unknown }> = {};
let received: { type?: string; data?: Record<string, unknown> }[] = [];
let jose: Types.ObjectId;
let ana: Types.ObjectId;
let outsider: Types.ObjectId;
let spaceId: Types.ObjectId;
let chatId: Types.ObjectId;
const app = buildApp();
const auth = (userId: Types.ObjectId) => ({ Authorization: `Bearer ${signSession({ userId: String(userId), deviceId: `d-${userId}`, email: 'x@x.com' })}` });
const base = () => `/api/workspaces/${spaceId}/clients/cli-cvs/services/srv-318/reports`;
const draftOf = (who: Types.ObjectId, body: Record<string, unknown> = { type: 'CTL-IMP' }) => request(app).post(`${base()}/draft`).set(auth(who)).send(body);
const openOf = (who: Types.ObjectId, body: Record<string, unknown>) => request(app).post(`${base()}/forms`).set(auth(who)).send(body);

const generalForm = { type: 'object', properties: { liquido: { type: 'string', title: 'Líquido', oneOf: [{ const: 'MC-30', title: 'MC-30' }, { const: 'EMULSION', title: 'Emulsión' }] }, responsable: { type: 'string', title: 'Responsable' } }, required: ['liquido', 'responsable'] };
const ubicacionForm = { type: 'object', properties: { tramo: { type: 'string', title: 'Tramo' } }, required: ['tramo'] };
const photosForm = { type: 'object', properties: { foto: { type: 'string', title: 'Foto', 'x-input': 'photo' }, descripcion: { type: 'string', title: 'Descripción', maxLength: 200 } }, required: ['foto'] };
const document = {
  id: null, type: 'CTL-IMP', title: 'Control de imprimación', status: 'draft',
  forms: { general: generalForm, ubicacion: ubicacionForm, fotos: photosForm },
  sections: [
    { id: 'general', title: 'Datos generales', required: true, state: 'empty', summary: [], results: [], form: 'general', values: { responsable: 'Ana Torres' } },
    { id: 'tramos', title: 'Tramos', required: true, enabled: false, state: 'empty', summary: [], repeat: { itemTitle: 'Tramo', addLabel: 'Agregar tramo', min: 1, template: [{ id: 'ubicacion', title: 'Ubicación', required: true, form: 'ubicacion' }, { id: 'fotos', title: 'Fotos', required: false, form: 'fotos', tool: 'agregar_foto_de_informe' }] }, items: [] },
  ],
  publish: { label: 'Publicar informe', missing: ['Faltan los datos generales'] },
};

beforeAll(async () => {
  mongo = await startTestMongo();
  await mongoose.connect(mongo.getUri('lilachat_client_reports_test'));
  hook = createServer((req, res) => {
    let raw = '';
    req.on('data', (chunk: Buffer) => (raw += chunk.toString()));
    req.on('end', () => {
      const event = JSON.parse(raw) as { type?: string; data?: Record<string, unknown> };
      received.push({ type: event.type, data: event.data });
      const answer = answers[event.type ?? ''] ?? { status: 200, body: {} };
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
  answers = { 'client.report.draft.requested': { status: 200, body: document }, 'form.submitted': { status: 200, body: { response_type: 'ephemeral', text: 'Guardado.' } } };
  await Promise.all([UserModel, ChatModel, WorkspaceModel, WorkspaceMemberModel, BotAppModel, BotInstallationModel, BotCommandRunModel, ClientChannelModel, ReportDraftModel, UnloadOrderModel].map((model) => (model as unknown as mongoose.Model<unknown>).deleteMany({})));
  [jose, ana, outsider] = (await UserModel.create([{ phone: '51902049935', name: 'José' }, { phone: '51922222222', name: 'Ana' }, { phone: '51911111111', name: 'Otro' }])).map((user) => user._id) as [Types.ObjectId, Types.ObjectId, Types.ObjectId];
  spaceId = (await WorkspaceModel.create({ name: 'Test', ownerId: jose, joinCode: 'TEST-7K3P' }))._id;
  await WorkspaceMemberModel.create([{ workspaceId: spaceId, userId: jose, phone: '51902049935', role: 'owner', status: 'active' }, { workspaceId: spaceId, userId: ana, phone: '51922222222', role: 'member', status: 'active' }, { workspaceId: spaceId, userId: outsider, phone: '51911111111', role: 'member', status: 'active' }]);
  const botUser = (await UserModel.create({ phone: 'bot-portal', name: 'Portal' }))._id;
  const appDoc = await BotAppModel.create({ clientId: 'lca_portal', clientSecretHash: 'x', name: 'Portal', redirectUris: ['https://agentes.example.com/cb'], webhookUrl: hookUrl });
  await BotInstallationModel.create({ appId: appDoc._id, workspaceId: spaceId, botUserId: botUser, tokenHash: 'h1', signingSecret: 'secret', installedBy: jose });
  chatId = (await ChatModel.create({ kind: 'group', name: 'consorcio-vial', workspaceId: spaceId, channel: { visibility: 'private' }, members: [{ userId: botUser, role: 'member' }, { userId: jose, role: 'admin' }, { userId: ana, role: 'member' }] }))._id;
  await ClientChannelModel.create({ workspaceId: spaceId, appId: appDoc._id, clientId: 'cli-cvs', chatId, name: 'Consorcio Vial del Pacífico', services: [{ id: 'srv-318', name: 'Imprimación Av. Los Incas', status: 'in_progress', url: 'https://portal.example.com/s/318' }] });
});

describe('the document', () => {
  it('asks Portal for the draft with client, service, type and who; a plain member may', async () => {
    const response = await draftOf(ana).expect(200);

    expect(response.body.document).toMatchObject({ id: null, type: 'CTL-IMP', sections: [{ id: 'general', kind: 'form' }, { id: 'tramos', kind: 'repeat', enabled: false }] });
    expect(received).toEqual([{ type: 'client.report.draft.requested', data: { client_id: 'cli-cvs', service_id: 'srv-318', type: 'CTL-IMP', user: { id: String(ana), name: 'Ana', phone: '51922222222' } } }]);
    expect(await ReportDraftModel.countDocuments({ userId: ana, serviceId: 'srv-318' })).toBe(1);
  });

  it('asks again with the report id, and keeps the newest document', async () => {
    await draftOf(ana).expect(200);
    answers['client.report.draft.requested'] = { status: 200, body: { ...document, id: '6aed0a1b2c3d4e5f60718293' } };

    await draftOf(ana, { type: 'CTL-IMP', report_id: '6aed0a1b2c3d4e5f60718293' }).expect(200);

    expect(received[1]?.data).toMatchObject({ report_id: '6aed0a1b2c3d4e5f60718293' });
    expect((await ReportDraftModel.findOne({ userId: ana }).lean())?.document.id).toBe('6aed0a1b2c3d4e5f60718293');
  });

  it('«Enviar al grupo» reaches only an admin (José 12/11: «lo de enviar por whatsapp solo admins en lilachat»)', async () => {
    const withSend = { ...photosForm, properties: { ...photosForm.properties, enviarAlGrupo: { type: 'boolean', title: 'Enviar al grupo', default: false } } };
    answers['client.report.draft.requested'] = { status: 200, body: { ...document, forms: { ...document.forms, fotos: withSend } } };

    const member = await draftOf(ana).expect(200);
    const admin = await draftOf(jose).expect(200);

    expect(member.body.document.forms.fotos.properties).not.toHaveProperty('enviarAlGrupo');
    expect((await ReportDraftModel.findOne({ userId: ana }).lean())?.document.forms.fotos?.properties).not.toHaveProperty('enviarAlGrupo');
    expect(admin.body.document.forms.fotos.properties).toHaveProperty('enviarAlGrupo');
  });

  it('a CON-CAP opens here too (Portal 8bc64e18, 12/11)', async () => {
    await draftOf(ana, { type: 'CON-CAP' }).expect(200);
    expect(received[0]?.data).toMatchObject({ type: 'CON-CAP' });
  });

  it('a SOL-IMP opens for any member; an APR-ADI carries amounts and only whoever sees money gets it (José 18/11)', async () => {
    await draftOf(ana, { type: 'SOL-IMP' }).expect(200);
    await draftOf(ana, { type: 'APR-ADI' }).expect(404);
    await draftOf(jose, { type: 'APR-ADI' }).expect(200);
    expect(received.map((event) => event.data?.type)).toEqual(['SOL-IMP', 'APR-ADI']);
  });

  it('is a 404 outside the channel and a 400 for a type that does not open here', async () => {
    await draftOf(outsider).expect(404);
    await draftOf(ana, { type: 'LIQ-SRV' }).expect(400);
    expect(received).toEqual([]);
  });

  it('is a failure with its message when Portal cannot be drawn', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: { ...document, sections: [{ ...document.sections[0], form: 'nope' }] } };

    const response = await draftOf(ana).expect(200);

    expect(response.body).toMatchObject({ error: 'report_draft_failed' });
  });
});

describe('a section as a form', () => {
  it('opens the section with its saved values as defaults, and the report, section and service ride with the answers', async () => {
    await draftOf(ana).expect(200);

    const opened = await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'general', item_id: null, key: 'general' }).expect(200);

    expect(opened.body).toMatchObject({ outcome: 'form', appName: 'Portal', response: { responseType: 'form', form: { id: 'guardar_seccion_de_informe', title: 'Datos generales' } } });
    expect(opened.body.response.form.schema.properties.responsable).toMatchObject({ default: 'Ana Torres' });
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run).toMatchObject({ chatId, userId: ana, command: 'guardar_seccion_de_informe', context: { servicioId: 'srv-318', tipo: 'CTL-IMP', seccion: 'general' }, service: { clientId: 'cli-cvs', serviceId: 'srv-318' } });

    await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(ana)).send({ values: { liquido: 'MC-30', responsable: 'Ana Torres' } }).expect(200);

    const submitted = received.find((event) => event.type === 'form.submitted')!;
    expect(submitted.data).toMatchObject({ form_id: 'guardar_seccion_de_informe', command_id: opened.body.commandId, client_id: 'cli-cvs', service_id: 'srv-318', values: { liquido: 'MC-30', responsable: 'Ana Torres', servicioId: 'srv-318', tipo: 'CTL-IMP', seccion: 'general' } });
  });

  it('the client and the project are not asked: Portal\'s own values ride with the answers, or it would blank them', async () => {
    const general = { ...document.sections[0], values: { responsable: 'Ana Torres', cliente: 'Consorcio Vial', proyecto: 'Corredor Pachacútec' } };
    const known = { ...generalForm, properties: { ...generalForm.properties, cliente: { type: 'string', title: 'Cliente' }, proyecto: { type: 'string', title: 'Proyecto' } }, required: ['liquido', 'cliente', 'proyecto', 'responsable'] };
    answers['client.report.draft.requested'] = { status: 200, body: { ...document, forms: { ...document.forms, general: known }, sections: [general, ...document.sections.slice(1)] } };
    await draftOf(ana).expect(200);

    const opened = await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'general', item_id: null, key: 'general' }).expect(200);

    expect(Object.keys(opened.body.response.form.schema.properties)).not.toContain('cliente');
    await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(ana)).send({ values: { liquido: 'MC-30', responsable: 'Ana Torres' } }).expect(200);
    const submitted = received.find((event) => event.type === 'form.submitted')!;
    expect(submitted.data).toMatchObject({ values: { liquido: 'MC-30', responsable: 'Ana Torres', cliente: 'Consorcio Vial', proyecto: 'Corredor Pachacútec', seccion: 'general' } });
  });

  it('a new tramo opens its first section empty, with the report but no tramo', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: { ...document, id: '6aed0a1b2c3d4e5f60718293' } };
    await draftOf(ana).expect(200);

    const opened = await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: null, key: 'ubicacion' }).expect(200);

    expect(opened.body.response.form.title).toBe('Tramo · Ubicación');
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', tipo: 'CTL-IMP', seccion: 'ubicacion', informeId: '6aed0a1b2c3d4e5f60718293' });
  });

  it('without the document open it asks to open the report again, and a path that is not there too', async () => {
    const closed = await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'general', item_id: null, key: 'general' }).expect(409);
    expect(closed.body.error).toBe('draft_not_open');
    await draftOf(ana).expect(200);
    await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: 't9', key: 'ubicacion' }).expect(409);
  });

  it('is a 404 outside the channel and a 400 for a shape off the contract', async () => {
    await openOf(outsider, { kind: 'section', type: 'CTL-IMP', section_id: 'general', item_id: null, key: 'general' }).expect(404);
    await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'general' }).expect(400);
    await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: 't1', key: 'fotos', lat: 95, lng: -77, at: '2026-11-05T15:00:00Z' }).expect(400);
    await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: 't1', key: 'fotos', lat: -12.1, lng: -77, at: 'ayer' }).expect(400);
    await openOf(ana, { kind: 'publish' }).expect(400);
  });
});

describe('the photo and «Publicar» as forms', () => {
  const filled = { ...document, id: '6aed0a1b2c3d4e5f60718293', sections: [document.sections[0], { ...document.sections[1], enabled: true, items: [{ id: 't1', title: 'Tramo 1', sections: [{ id: 'ubicacion', state: 'done', values: { tramo: 'Km 12' } }, { id: 'fotos', state: 'empty', values: {} }] }] }] };

  it('a photo is the tramo\'s own tool, one at a time; the place, the hour, the report and the tramo ride as context', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: filled };
    await draftOf(ana).expect(200);

    const opened = await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: 't1', key: 'fotos', lat: -12.0464, lng: -77.0428, at: '2026-11-05T15:00:00.000Z' }).expect(200);

    expect(opened.body.response.form).toMatchObject({ id: 'agregar_foto_de_informe', title: 'Tramo 1 · Fotos', schema: { required: ['foto'] } });
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', informeId: '6aed0a1b2c3d4e5f60718293', tramoId: 't1', lat: -12.0464, lng: -77.0428, at: '2026-11-05T15:00:00.000Z' });
  });

  it('the GPS accuracy rides with the point, in whole meters, so Portal draws its margin (lilachat 22/12)', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: filled };
    await draftOf(ana).expect(200);

    const opened = await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: 't1', key: 'fotos', lat: -12.0464, lng: -77.0428, precisionM: 6.4, at: '2026-11-05T15:00:00.000Z' }).expect(200);
    const loose = await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: 't1', key: 'fotos', precisionM: 6, at: '2026-11-05T15:00:00.000Z' }).expect(200);

    expect((await BotCommandRunModel.findById(opened.body.commandId).lean())?.context).toMatchObject({ lat: -12.0464, lng: -77.0428, precisionM: 6 });
    expect((await BotCommandRunModel.findById(loose.body.commandId).lean())?.context).not.toHaveProperty('precisionM');
    await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: 't1', key: 'fotos', lat: -12.0464, lng: -77.0428, precisionM: -3, at: '2026-11-05T15:00:00.000Z' }).expect(400);
  });

  it('a photo without the hour of the capture is refused', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: filled };
    await draftOf(ana).expect(200);

    await openOf(ana, { kind: 'section', type: 'CTL-IMP', section_id: 'tramos', item_id: 't1', key: 'fotos' }).expect(400);
  });

  it('publishing is a form with an optional note; sending it carries the report and the service', async () => {
    const opened = await openOf(ana, { kind: 'publish', report_id: '6aed0a1b2c3d4e5f60718293' }).expect(200);

    expect(opened.body.response.form).toMatchObject({ id: 'publicar_informe', submitLabel: 'Publicar' });
    await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(ana)).send({ values: {} }).expect(200);

    expect(received.find((event) => event.type === 'form.submitted')?.data).toMatchObject({ form_id: 'publicar_informe', service_id: 'srv-318', values: { servicioId: 'srv-318', informeId: '6aed0a1b2c3d4e5f60718293' } });
  });

  it('taking a photo out of a draft is a form with no fields; sending it carries the report, the photo and the service (José 06/11)', async () => {
    const opened = await openOf(ana, { kind: 'remove_photo', report_id: '6aed0a1b2c3d4e5f60718293', photo_id: '6aed0a1b2c3d4e5f60718294' }).expect(200);

    expect(opened.body.response.form).toMatchObject({ id: 'quitar_foto_de_informe', submitLabel: 'Quitar' });
    expect(opened.body.response.form.schema.properties).toEqual({});
    await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(ana)).send({ values: {} }).expect(200);

    expect(received.find((event) => event.type === 'form.submitted')?.data).toMatchObject({ form_id: 'quitar_foto_de_informe', client_id: 'cli-cvs', service_id: 'srv-318', values: { servicioId: 'srv-318', informeId: '6aed0a1b2c3d4e5f60718293', fotoId: '6aed0a1b2c3d4e5f60718294' } });
  });

  it('opening a Drive upload carries the checked service; the ticket reaches the asker and is not kept (José 06/11)', async () => {
    const ticket = { url: 'https://constroad.com/api/public/service-drive-upload/secreto', method: 'POST', fields: {}, fileField: 'file', expiresAt: '2026-11-06T23:00:00.000Z', maxBytes: 52428800, maxSeconds: 60, mimeTypes: ['image/jpeg', 'video/mp4'] };
    answers['form.submitted'] = { status: 200, body: { response_type: 'ephemeral', text: 'Ya puedes enviar el archivo.', shareable: false, upload: ticket } };
    const opened = await openOf(ana, { kind: 'drive_upload' }).expect(200);

    expect(opened.body.response.form).toMatchObject({ id: 'subir_al_drive', schema: { properties: {} } });
    const sent = await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(ana)).send({ values: {} }).expect(200);

    expect(received.find((event) => event.type === 'form.submitted')?.data).toMatchObject({ form_id: 'subir_al_drive', client_id: 'cli-cvs', service_id: 'srv-318', values: { servicioId: 'srv-318' } });
    expect(sent.body.response.upload).toEqual(ticket);
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(JSON.stringify(run)).not.toContain('secreto');
  });

  it('nobody outside the channel opens a Drive upload', async () => {
    await openOf(outsider, { kind: 'drive_upload' }).expect(404);
  });

  it('a photo to take out needs both its report and its id', async () => {
    await openOf(ana, { kind: 'remove_photo', report_id: '6aed0a1b2c3d4e5f60718293' }).expect(400);
    await openOf(ana, { kind: 'remove_photo', photo_id: '6aed0a1b2c3d4e5f60718294' }).expect(400);
  });

  it('nobody outside the channel takes a photo out', async () => {
    await openOf(outsider, { kind: 'remove_photo', report_id: '6aed0a1b2c3d4e5f60718293', photo_id: '6aed0a1b2c3d4e5f60718294' }).expect(404);
  });

  const album = { kind: 'unit_album', report_id: '6aed0a1b2c3d4e5f60718293', tramo_id: 'd1', fotos: ['https://x/a.jpg', 'https://x/b.jpg'] };

  it('«Terminar unidad» sends the reviewed urls, and Portal’s text comes back (José 19/11)', async () => {
    // Arrange
    answers['form.submitted'] = { status: 200, body: { response_type: 'ephemeral', text: 'Se enviaron 2 fotos al grupo.' } };
    const opened = await openOf(jose, album).expect(200);
    // Act
    const sent = await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(jose)).send({ values: {} }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'enviar_fotos_de_unidad', schema: { properties: {} } });
    expect(received.find((event) => event.type === 'form.submitted')?.data).toMatchObject({ form_id: 'enviar_fotos_de_unidad', service_id: 'srv-318', values: { servicioId: 'srv-318', informeId: album.report_id, tramoId: 'd1', fotos: album.fotos } });
    expect(sent.body.response.text).toBe('Se enviaron 2 fotos al grupo.');
  });

  it('a member of the channel who is not an admin opens and sends the album (José 28/11: «Debería estar para todos»)', async () => {
    // Arrange
    answers['form.submitted'] = { status: 200, body: { response_type: 'ephemeral', text: 'Se enviaron 2 fotos al grupo.' } };
    // Act
    const opened = await openOf(ana, album).expect(200);
    const sent = await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(ana)).send({ values: {} }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'enviar_fotos_de_unidad' });
    expect(received.find((event) => event.type === 'form.submitted')?.data).toMatchObject({ form_id: 'enviar_fotos_de_unidad', values: { tramoId: 'd1', fotos: album.fotos } });
    expect(sent.body.response.text).toBe('Se enviaron 2 fotos al grupo.');
  });

  it('nobody outside the channel sends the album, and nothing reaches Portal', async () => {
    await openOf(outsider, album).expect(404);
    expect(received.some((event) => event.type === 'form.submitted')).toBe(false);
    expect(await BotCommandRunModel.countDocuments({})).toBe(0);
  });

  it('an album without urls is refused before the door', async () => {
    await openOf(jose, { ...album, fotos: [] }).expect(400);
  });

  const clip = { kind: 'unit_video', report_id: '6aed0a1b2c3d4e5f60718293', tramo_id: '6aed0a1b2c3d4e5f607182aa', video_id: '6aed0a1b2c3d4e5f607182bb', at: '2026-11-30T14:10:00.000Z' };

  it('a unit video is tied with exactly the args of agregar_video_adicional (José 30/11)', async () => {
    // Arrange
    answers['form.submitted'] = { status: 200, body: { response_type: 'ephemeral', text: 'Video agregado a la unidad.' } };
    const opened = await openOf(ana, clip).expect(200);
    // Act
    const sent = await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(ana)).send({ values: {} }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'agregar_video_adicional', schema: { properties: {} } });
    expect(received.find((event) => event.type === 'form.submitted')?.data).toMatchObject({ form_id: 'agregar_video_adicional', service_id: 'srv-318', values: { servicioId: 'srv-318', informeId: clip.report_id, tramoId: clip.tramo_id, videoId: clip.video_id, at: clip.at } });
    expect(sent.body.response.text).toBe('Video agregado a la unidad.');
  });

  it('nobody outside the channel ties a video, and nothing reaches Portal', async () => {
    await openOf(outsider, clip).expect(404);
    expect(received.some((event) => event.type === 'form.submitted')).toBe(false);
  });

  it('a unit video without its id is refused before the door', async () => {
    await openOf(jose, { ...clip, video_id: '' }).expect(400);
  });
});

describe('the progress of the work from the map (design o-07, agentes 07/11)', () => {
  const ENTRY = '3f0e2c1a-1111-4222-8333-444455556666';
  const point = { kind: 'ingreso', lat: -12.05, lng: -77.03, precision_m: 6, at: '2026-11-07T14:00:00.000Z' };
  const detail = { service: { id: 'srv-318', name: 'Imprimación' }, orders: [], dispatches: [], reports: [], totals: {}, discharges: [{ dispatch_id: 'd1', plate: 'QAP-101', m3: 15, points: [point] }, { dispatch_id: 'd2', plate: '', points: [point] }] };
  const progress = (overrides: Record<string, unknown> = {}) => ({ kind: 'work_progress', street_id: 'st-1', tag_id: 'tg-1', from_m: 10, to_m: 100, dispatch_ids: ['d1', 'd2'], entry_id: ENTRY, device_at: '2026-11-07T15:00:00.000Z', forms: 3, ...overrides });

  beforeEach(() => {
    answers['client.service.requested'] = { status: 200, body: detail };
  });

  it('it opens with the lists as context, the service from the door, and only units the detail brought', async () => {
    // Arrange: the phone also sends a unit the service never had.
    const opened = await openOf(jose, progress({ dispatch_ids: ['d1', 'd2', 'd-otro'] })).expect(200);
    // Act
    await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(jose)).send({ values: { nota: 'Tramo de la mañana' } }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'registrar_avance_de_obra', schema: { properties: { nota: { maxLength: 280 } } } });
    expect(received.find((event) => event.type === 'form.submitted')?.data).toMatchObject({
      form_id: 'registrar_avance_de_obra', client_id: 'cli-cvs', service_id: 'srv-318',
      values: { nota: 'Tramo de la mañana', servicioId: 'srv-318', calleId: 'st-1', etiquetaId: 'tg-1', desdeM: 10, hastaM: 100, despachoIds: ['d1', 'd2'], entradaId: ENTRY, horaDelEquipo: '2026-11-07T15:00:00.000Z' },
    });
  });

  it('a contracted item goes as partidaId', async () => {
    const opened = await openOf(jose, progress({ tag_id: undefined, partida_id: 'pa-1' })).expect(200);
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toMatchObject({ partidaId: 'pa-1' });
    expect(run?.context).not.toHaveProperty('etiquetaId');
  });

  it('any member of the client channel opens it, not only an admin (José 07/11: «todos pueden crear y actualizar»)', async () => {
    const opened = await openOf(ana, progress()).expect(200);
    expect(opened.body.response.form).toMatchObject({ id: 'registrar_avance_de_obra' });
  });

  it('someone outside the client channel does not open it', async () => {
    await openOf(outsider, progress()).expect(404);
    expect(received.some((event) => event.type === 'client.service.requested')).toBe(false);
  });

  it('units that are not in the service are refused before anything reaches Portal', async () => {
    const refused = await openOf(jose, progress({ dispatch_ids: ['d-otro'] })).expect(409);
    expect(refused.body.message).toBe('Esas unidades no salen en el detalle del servicio. Abre el mapa de nuevo.');
  });

  it('when the detail does not come back it says so, and opens nothing', async () => {
    answers['client.service.requested'] = { status: 502, body: {} };
    const refused = await openOf(jose, progress()).expect(409);
    expect(refused.body.message).toBe('No se pudo comprobar el servicio. Prueba de nuevo.');
    expect(await BotCommandRunModel.countDocuments({ command: 'registrar_avance_de_obra' })).toBe(0);
  });

  it('anything off the contract is a 400', async () => {
    await openOf(jose, progress({ tag_id: undefined })).expect(400);
    await openOf(jose, progress({ partida_id: 'pa-1' })).expect(400);
    await openOf(jose, progress({ to_m: 10 })).expect(400);
    await openOf(jose, progress({ entry_id: 'abc' })).expect(400);
    await openOf(jose, progress({ device_at: 'ayer' })).expect(400);
    await openOf(jose, progress({ dispatch_ids: Array.from({ length: 31 }, (_, index) => `d${index}`) })).expect(400);
  });
});

describe('a control de pista (06/11): units from the dispatches, photos with their kind and place', () => {
  const unitsSection = {
    id: 'unidades', kind: 'repeat', title: 'Unidades', required: true, state: 'empty', summary: [], itemTitle: 'Unidad', addLabel: '', min: 1, page: { current: 1, total: 2 },
    template: [{ id: 'datos', title: 'Datos', required: true, form: 'unidad' }, { id: 'foto-ingreso', title: 'Foto de ingreso', required: true, form: 'fotos', tool: 'agregar_foto_de_informe', photoKind: 'ingreso', requireLocation: true }],
    items: [{ id: 'd1', title: 'QAP-103', summary: ['Salió 07:10 · 15 m³'], sections: [] }],
  };
  // The unit's data form is `unidad` while its template entry is `datos`: Portal's `seccion` is the form (06/11).
  const pista = { ...document, id: '6aed0a1b2c3d4e5f60718293', type: 'CTL-PIS', title: 'Control de pista', forms: { ...document.forms, unidad: ubicacionForm }, sections: [document.sections[0], unitsSection] };
  const at = '2026-11-06T15:00:00.000Z';

  it('opens here, and a page of units rides to Portal as given; a page before the first is refused', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: pista };
    await draftOf(ana, { type: 'CTL-PIS', page: 2 }).expect(200);
    expect(received[0]?.data).toMatchObject({ client_id: 'cli-cvs', service_id: 'srv-318', type: 'CTL-PIS', page: 2 });
    await draftOf(ana, { type: 'CTL-PIS' }).expect(200);
    expect(received[1]?.data).not.toHaveProperty('page');
    await draftOf(ana, { type: 'CTL-PIS', page: 0 }).expect(400);
  });

  it('a unit\'s photo says its kind and its own key beside the place, so Portal tells the photos apart', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: pista };
    await draftOf(ana, { type: 'CTL-PIS' }).expect(200);

    const opened = await openOf(ana, { kind: 'section', type: 'CTL-PIS', section_id: 'unidades', item_id: 'd1', key: 'foto-ingreso', lat: -12.0464, lng: -77.0428, at, client_key: 'k-ingreso-1' }).expect(200);

    expect(opened.body.response.form).toMatchObject({ id: 'agregar_foto_de_informe', title: 'QAP-103 · Foto de ingreso' });
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', informeId: '6aed0a1b2c3d4e5f60718293', tramoId: 'd1', tipoFoto: 'ingreso', clientKey: 'k-ingreso-1', lat: -12.0464, lng: -77.0428, at });
  });

  it('a photo stamped by Lilachat\'s camera tells Portal so, and Portal keeps it as it is (José 12/11: one stamp, one encode)', async () => {
    // Arrange
    answers['client.report.draft.requested'] = { status: 200, body: pista };
    await draftOf(ana, { type: 'CTL-PIS' }).expect(200);
    // Act
    const sealed = await openOf(ana, { kind: 'section', type: 'CTL-PIS', section_id: 'unidades', item_id: 'd1', key: 'foto-ingreso', lat: -12.0464, lng: -77.0428, at, client_key: 'k-ingreso-2', sello_lilachat: true }).expect(200);
    const loose = await openOf(ana, { kind: 'section', type: 'CTL-PIS', section_id: 'unidades', item_id: 'd1', key: 'foto-ingreso', lat: -12.0464, lng: -77.0428, at, client_key: 'k-ingreso-3', sello_lilachat: 'si' }).expect(200);
    // Assert
    expect((await BotCommandRunModel.findById(sealed.body.commandId).lean())?.context).toMatchObject({ clientKey: 'k-ingreso-2', selloLilachat: true });
    expect((await BotCommandRunModel.findById(loose.body.commandId).lean())?.context).not.toHaveProperty('selloLilachat');
  });

  it('an extra photo goes through its own tool without `tipoFoto`, which that tool does not declare (José 07/11)', async () => {
    // Arrange
    const extra = { id: 'foto-adicional', title: 'Fotos adicionales', required: false, form: 'fotos', tool: 'agregar_foto_adicional', photoKind: 'adicional', requireLocation: true };
    const withExtra = { ...pista, sections: [document.sections[0], { ...unitsSection, template: [...unitsSection.template, extra] }] };
    answers['client.report.draft.requested'] = { status: 200, body: withExtra };
    await draftOf(ana, { type: 'CTL-PIS' }).expect(200);
    // Act
    const opened = await openOf(ana, { kind: 'section', type: 'CTL-PIS', section_id: 'unidades', item_id: 'd1', key: 'foto-adicional', lat: -12.0464, lng: -77.0428, at, client_key: 'k-extra-1' }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'agregar_foto_adicional' });
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', informeId: '6aed0a1b2c3d4e5f60718293', tramoId: 'd1', clientKey: 'k-extra-1', lat: -12.0464, lng: -77.0428, at });
    // …and it declares `selloLilachat` too (Portal 448d0c04): an extra photo is also stamped and encoded once.
    const sealed = await openOf(ana, { kind: 'section', type: 'CTL-PIS', section_id: 'unidades', item_id: 'd1', key: 'foto-adicional', lat: -12.0464, lng: -77.0428, at, client_key: 'k-extra-2', sello_lilachat: true }).expect(200);
    expect((await BotCommandRunModel.findById(sealed.body.commandId).lean())?.context).toMatchObject({ clientKey: 'k-extra-2', selloLilachat: true });
  });

  it('a unit\'s data section is saved under its form id (`unidad`), the key Portal accepts, with the dispatch as tramo', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: pista };
    await draftOf(ana, { type: 'CTL-PIS' }).expect(200);

    const opened = await openOf(ana, { kind: 'section', type: 'CTL-PIS', section_id: 'unidades', item_id: 'd1', key: 'datos' }).expect(200);

    expect(opened.body.response.form).toMatchObject({ id: 'guardar_seccion_de_informe', title: 'QAP-103 · Datos' });
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', tipo: 'CTL-PIS', seccion: 'unidad', informeId: '6aed0a1b2c3d4e5f60718293', tramoId: 'd1' });
  });

  it('a photo that needs its place is refused without one, before touching Portal', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: pista };
    await draftOf(ana, { type: 'CTL-PIS' }).expect(200);
    const before = received.length;

    await openOf(ana, { kind: 'section', type: 'CTL-PIS', section_id: 'unidades', item_id: 'd1', key: 'foto-ingreso', at }).expect(400);

    expect(received).toHaveLength(before);
  });

  describe('the unloading order (José 20/11)', () => {
    const orderOf = (who: Types.ObjectId, order: unknown, reportId = pista.id) => request(app).put(`${base()}/${reportId}/unload-order`).set(auth(who)).send({ order });

    it('any member of the channel sets it, and every document of the report brings it back', async () => {
      // Arrange
      answers['client.report.draft.requested'] = { status: 200, body: pista };
      // Act
      const saved = await orderOf(ana, ['d2', 'd1', 'd2']).expect(200);
      const read = await draftOf(jose, { type: 'CTL-PIS' }).expect(200);
      // Assert
      expect(saved.body).toEqual({ order: ['d2', 'd1'] });
      expect(read.body.document.unloadOrder).toEqual(['d2', 'd1']);
      expect(received.at(-1)?.data).not.toHaveProperty('unloadOrder');
    });

    it('a report with no order, or of another type, comes as Portal sent it', async () => {
      answers['client.report.draft.requested'] = { status: 200, body: pista };
      expect((await draftOf(ana, { type: 'CTL-PIS' }).expect(200)).body.document).not.toHaveProperty('unloadOrder');
      await orderOf(ana, ['d1']).expect(200);
      answers['client.report.draft.requested'] = { status: 200, body: { ...document, id: pista.id } };
      expect((await draftOf(ana).expect(200)).body.document).not.toHaveProperty('unloadOrder');
    });

    it('is a 404 outside the channel and a 400 for an order off the contract', async () => {
      await orderOf(outsider, ['d1']).expect(404);
      await orderOf(ana, 'd1').expect(400);
      await orderOf(ana, ['d 1']).expect(400);
      await orderOf(ana, ['d1'], 'no-es-un-id!').expect(400);
      expect(await UnloadOrderModel.countDocuments({})).toBe(0);
    });
  });
});

describe('drawing a street of the work from the map (design o-02, José 07/11)', () => {
  const ENTRY = '7a1e2c1a-2222-4333-8444-555566667777';
  const line = [{ lat: -12.05, lng: -77.03 }, { lat: -12.051, lng: -77.031 }];
  const street = (overrides: Record<string, unknown> = {}) => ({ kind: 'work_street', name: 'Jr. Los Pinos', line, width_m: 6, entry_id: ENTRY, forms: 3, ...overrides });

  it('any member of the client channel opens Portal\'s tool with the street as context and the service from the door', async () => {
    // Act
    const opened = await openOf(ana, street()).expect(200);
    await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(ana)).send({ values: {} }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'guardar_calle_de_obra', title: 'Guardar calle' });
    expect(received.find((event) => event.type === 'form.submitted')?.data).toMatchObject({
      form_id: 'guardar_calle_de_obra', service_id: 'srv-318',
      values: { servicioId: 'srv-318', nombre: 'Jr. Los Pinos', trazo: line, anchoM: 6, entradaId: ENTRY },
    });
  });

  it('editing a street sends only what changed, with its id and without an entry', async () => {
    const opened = await openOf(ana, { kind: 'work_street', street_id: 'st-1', name: 'Jr. Las Flores', forms: 3 }).expect(200);
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', calleId: 'st-1', nombre: 'Jr. Las Flores' });
  });

  it('a typed length goes to Portal as largoM (José 27/11: the field\'s measure is not always the work\'s)', async () => {
    const opened = await openOf(ana, street({ length_m: 7.25 })).expect(200);
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toMatchObject({ largoM: 7.25, anchoM: 6 });
    await openOf(ana, street({ length_m: 0 })).expect(400);
    await openOf(ana, street({ length_m: 20_001 })).expect(400);
  });

  it('a new street needs its name, a line of 2 to 500 points and its entry', async () => {
    await openOf(ana, street({ name: '' })).expect(400);
    await openOf(ana, street({ line: [line[0]] })).expect(400);
    await openOf(ana, street({ line: [...line, { lat: 200, lng: 0 }] })).expect(400);
    await openOf(ana, street({ entry_id: 'no-uuid' })).expect(400);
    await openOf(ana, street({ width_m: 61 })).expect(400);
    await openOf(ana, { kind: 'work_street', street_id: 'st-1', forms: 3 }).expect(400);
  });

  it('someone outside the client channel does not open it', async () => {
    await openOf(outsider, street()).expect(404);
  });
});

describe('deleting a street from the map (José 07/11: anyone deletes, an admin restores)', () => {
  it('any member opens Portal\'s logical delete with the street and the service from the door', async () => {
    // Act
    const opened = await openOf(ana, { kind: 'work_street_delete', street_id: 'st-1', forms: 3 }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'borrar_calle_de_obra', title: 'Borrar calle' });
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', calleId: 'st-1' });
  });

  it('needs the street, and someone outside the channel does not open it', async () => {
    await openOf(ana, { kind: 'work_street_delete', forms: 3 }).expect(400);
    await openOf(ana, { kind: 'work_street_delete', street_id: 'x'.repeat(65), forms: 3 }).expect(400);
    await openOf(outsider, { kind: 'work_street_delete', street_id: 'st-1', forms: 3 }).expect(404);
  });
});

describe('a stretch of a street from the map (step 3, José 07/11)', () => {
  it('any member opens Portal\'s stretch tool with the street, the stations and the service from the door', async () => {
    // Act
    const opened = await openOf(ana, { kind: 'work_scope', street_id: 'st-1', from_m: 0, to_m: 160, tag_ids: ['tg-1'], stage_id: 'sg-1', entry_id: '0b7e7d0e-6a8f-4c3b-9d2e-1f2a3b4c5d6e', forms: 3 }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'guardar_tramo_de_obra' });
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', calleId: 'st-1', desdeM: 0, hastaM: 160, etiquetaIds: ['tg-1'], etapaId: 'sg-1', entradaId: '0b7e7d0e-6a8f-4c3b-9d2e-1f2a3b4c5d6e' });
  });

  it('an end before the start is a 400, and someone outside the channel does not open it', async () => {
    await openOf(ana, { kind: 'work_scope', street_id: 'st-1', from_m: 50, to_m: 10, entry_id: '0b7e7d0e-6a8f-4c3b-9d2e-1f2a3b4c5d6e', forms: 3 }).expect(400);
    await openOf(outsider, { kind: 'work_stage', name: 'Etapa 2', forms: 3 }).expect(404);
  });
});

describe('the link of a service from its client channel (José 07/11: «solo el servicio del canal»)', () => {
  const shortcutOf = async (who: Types.ObjectId, values: Record<string, unknown>, status: number) => {
    const portal = await BotAppModel.findOne({ clientId: 'lca_portal' }).lean();
    return request(app).post(`/api/chats/${chatId}/shortcuts`).set(auth(who)).send({ app_id: String(portal!._id), shortcut: 'crear_enlace_de_servicio', values, forms: 3 }).expect(status);
  };

  it('a member without a Portal account gets the form at once, with the service fixed, and the app is not asked to list services', async () => {
    // Act
    const opened = await shortcutOf(ana, { servicioId: 'srv-318' }, 200);
    await request(app).post(`/api/chats/${chatId}/commands/${opened.body.commandId}/form`).set(auth(ana)).send({ values: { dias: 1 } }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'crear_enlace_de_servicio', schema: { properties: { dias: { type: 'number', maximum: 60 }, noExpira: { type: 'boolean' } } } });
    expect(opened.body.response.form.schema.properties).not.toHaveProperty('servicioId');
    expect(received.some((event) => event.type === 'shortcut.invoked')).toBe(false);
    expect(received.find((event) => event.type === 'form.submitted')?.data).toMatchObject({ form_id: 'crear_enlace_de_servicio', client_id: 'cli-cvs', service_id: 'srv-318', values: { dias: 1, servicioId: 'srv-318' } });
  });

  it('a service that is not the channel\'s is not opened', async () => {
    await shortcutOf(ana, { servicioId: 'srv-otro' }, 404);
  });
});

describe('marking a photo «antes» or «después» (José 08/11, Portal 2ef27173: any member of the channel)', () => {
  it('opens Portal\'s tool with the photo, the phase and the stretch, and the service from the door', async () => {
    // Act
    const opened = await openOf(ana, { kind: 'photo_phase', photo_id: 'f-1', phase: 'antes', stretch: 'Jr. Conchucos cdra 1', forms: 3 }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'marcar_foto_antes_despues', title: 'Antes y después' });
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', fotoId: 'f-1', fase: 'antes', tramo: 'Jr. Conchucos cdra 1' });
  });

  it('null takes the mark away, and without a stretch the photo keeps its own', async () => {
    const opened = await openOf(ana, { kind: 'photo_phase', photo_id: 'f-1', phase: null, forms: 3 }).expect(200);
    const run = await BotCommandRunModel.findById(opened.body.commandId).lean();
    expect(run?.context).toEqual({ servicioId: 'srv-318', fotoId: 'f-1', fase: null });
  });

  it('refuses another phase, a long stretch or no photo; someone outside the channel does not open it', async () => {
    await openOf(ana, { kind: 'photo_phase', photo_id: 'f-1', phase: 'durante', forms: 3 }).expect(400);
    await openOf(ana, { kind: 'photo_phase', photo_id: 'f-1', forms: 3 }).expect(400);
    await openOf(ana, { kind: 'photo_phase', photo_id: 'f-1', phase: 'antes', stretch: 'x'.repeat(81), forms: 3 }).expect(400);
    await openOf(ana, { kind: 'photo_phase', phase: 'antes', forms: 3 }).expect(400);
    await openOf(outsider, { kind: 'photo_phase', photo_id: 'f-1', phase: 'antes', forms: 3 }).expect(404);
  });
});

describe('a solicitud de imprimación (Portal 638e666f, José 18/11): its own tool, with the type to be born', () => {
  const general = { type: 'object', properties: { entidad: { type: 'string', title: 'Entidad solicitante' } } };
  const zona = { type: 'object', properties: { zona: { type: 'string', title: 'Zona / calle' }, largo: { type: 'number', title: 'Largo', 'x-unit': 'm' } } };
  const request = {
    ...document, id: null, type: 'SOL-IMP', title: 'Solicitud de imprimación', forms: { general, zona, fotos: photosForm },
    sections: [
      { id: 'general', title: 'Datos generales', required: true, state: 'empty', summary: [], results: [], form: 'general', tool: 'guardar_seccion_de_acta', values: {} },
      {
        id: 'zonas', kind: 'repeat', title: 'Zonas solicitadas', required: true, state: 'empty', summary: [], itemTitle: 'Zona', addLabel: 'Agregar zona', min: 1,
        template: [{ id: 'zona', title: 'Zona', required: true, form: 'zona', tool: 'guardar_seccion_de_acta' }, { id: 'fotos', title: 'Fotos', required: false, form: 'fotos', tool: 'agregar_foto_de_informe' }],
        items: [{ id: 'z1', title: 'Zona 01', summary: [], sections: [] }],
      },
    ],
  };

  it('its general section goes to guardar_seccion_de_acta with the type, so the first save creates the report', async () => {
    // Arrange
    answers['client.report.draft.requested'] = { status: 200, body: request };
    await draftOf(ana, { type: 'SOL-IMP' }).expect(200);
    // Act
    const opened = await openOf(ana, { kind: 'section', type: 'SOL-IMP', section_id: 'general', item_id: null, key: 'general' }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'guardar_seccion_de_acta' });
    expect((await BotCommandRunModel.findById(opened.body.commandId).lean())?.context).toEqual({ servicioId: 'srv-318', tipo: 'SOL-IMP', seccion: 'general' });
  });

  it('a saved zone goes again with its id as tramoId and with the report', async () => {
    // Arrange
    answers['client.report.draft.requested'] = { status: 200, body: { ...request, id: '6aed0a1b2c3d4e5f60718295' } };
    await draftOf(ana, { type: 'SOL-IMP' }).expect(200);
    // Act
    const opened = await openOf(ana, { kind: 'section', type: 'SOL-IMP', section_id: 'zonas', item_id: 'z1', key: 'zona' }).expect(200);
    // Assert
    expect((await BotCommandRunModel.findById(opened.body.commandId).lean())?.context).toEqual({ servicioId: 'srv-318', tipo: 'SOL-IMP', seccion: 'zona', informeId: '6aed0a1b2c3d4e5f60718295', tramoId: 'z1' });
  });
});

describe('a fresado and a recepción de campo (Portal 1af15e55, José 13/11): their own tools, the row as tramoId', () => {
  const generalFresado = { type: 'object', properties: { turno: { type: 'string', title: 'Turno', 'x-input': 'shift', oneOf: [{ const: 'DIURNO', title: 'Diurno' }, { const: 'NOCTURNO', title: 'Nocturno' }] } } };
  const tramoForm = { type: 'object', properties: { calleFresadoId: { type: 'string', title: 'Calle', 'x-input': 'work-street' }, progresivaInicio: { type: 'number', title: 'Inicio', 'x-unit': 'm' } } };
  const fresado = {
    ...document, id: '6aed0a1b2c3d4e5f60718294', type: 'FRE-PAV', title: 'Fresado de pavimento', forms: { general: generalFresado, tramo: tramoForm, fotos: photosForm },
    sections: [
      { id: 'general', title: 'Datos generales', required: true, state: 'empty', summary: [], results: [], form: 'general', tool: 'guardar_seccion_de_fresado', values: {} },
      {
        id: 'tramos', kind: 'repeat', title: 'Tramos', required: true, state: 'empty', summary: [], itemTitle: 'Tramo', addLabel: 'Agregar tramo', min: 1,
        template: [{ id: 'tramo', title: 'Tramo', required: true, form: 'tramo', tool: 'guardar_seccion_de_fresado' }, { id: 'foto-durante', title: 'Foto durante', required: false, form: 'fotos', tool: 'agregar_foto_de_parte', photoKind: 'DURANTE' }],
        items: [{ id: 'tr1', title: 'Av. Los Incas 0+000', summary: [], sections: [] }],
      },
    ],
  };
  const at = '2026-11-13T15:04:00.000Z';

  it('a FRE-PAV opens here and its general section goes to guardar_seccion_de_fresado with the section, without tipo', async () => {
    // Arrange
    answers['client.report.draft.requested'] = { status: 200, body: { ...fresado, id: null } };
    await draftOf(ana, { type: 'FRE-PAV' }).expect(200);
    // Act
    const opened = await openOf(ana, { kind: 'section', type: 'FRE-PAV', section_id: 'general', item_id: null, key: 'general' }).expect(200);
    // Assert
    expect(received[0]?.data).toMatchObject({ type: 'FRE-PAV' });
    expect(opened.body.response.form).toMatchObject({ id: 'guardar_seccion_de_fresado' });
    expect((await BotCommandRunModel.findById(opened.body.commandId).lean())?.context).toEqual({ servicioId: 'srv-318', seccion: 'general' });
  });

  it('a saved tramo goes again with its own id as tramoId, and with the report', async () => {
    answers['client.report.draft.requested'] = { status: 200, body: fresado };
    await draftOf(ana, { type: 'FRE-PAV' }).expect(200);
    const opened = await openOf(ana, { kind: 'section', type: 'FRE-PAV', section_id: 'tramos', item_id: 'tr1', key: 'tramo' }).expect(200);
    expect((await BotCommandRunModel.findById(opened.body.commandId).lean())?.context).toEqual({ servicioId: 'srv-318', seccion: 'tramo', informeId: '6aed0a1b2c3d4e5f60718294', tramoId: 'tr1' });
  });

  it("a tramo's photo goes through agregar_foto_de_parte with its moment, its place and Lilachat's stamp", async () => {
    answers['client.report.draft.requested'] = { status: 200, body: fresado };
    await draftOf(ana, { type: 'FRE-PAV' }).expect(200);
    const opened = await openOf(ana, { kind: 'section', type: 'FRE-PAV', section_id: 'tramos', item_id: 'tr1', key: 'foto-durante', lat: -12.0217, lng: -76.8817, at, client_key: 'k-fresado-1', sello_lilachat: true }).expect(200);
    expect(opened.body.response.form).toMatchObject({ id: 'agregar_foto_de_parte' });
    expect((await BotCommandRunModel.findById(opened.body.commandId).lean())?.context).toEqual({ servicioId: 'srv-318', informeId: '6aed0a1b2c3d4e5f60718294', tramoId: 'tr1', tipoFoto: 'DURANTE', selloLilachat: true, clientKey: 'k-fresado-1', lat: -12.0217, lng: -76.8817, at });
  });

  it("a RCP-CAM's street section goes to guardar_seccion_de_recepcion", async () => {
    // Arrange
    const calleForm = { type: 'object', properties: { calleRecepcionId: { type: 'string', title: 'Calle', 'x-input': 'work-street' }, estado: { type: 'string', title: 'Estado', oneOf: [{ const: 'CONFORME', title: 'Conforme' }, { const: 'NO_CONFORME', title: 'No conforme' }] } } };
    const recepcion = {
      ...document, id: '6aed0a1b2c3d4e5f60718295', type: 'RCP-CAM', title: 'Recepción de campo', forms: { general: generalForm, calle: calleForm, fotos: photosForm },
      sections: [{ id: 'calles', kind: 'repeat', title: 'Calles', required: true, state: 'empty', summary: [], itemTitle: 'Calle', addLabel: 'Agregar calle', min: 1, template: [{ id: 'calle', title: 'Calle', required: true, form: 'calle', tool: 'guardar_seccion_de_recepcion' }], items: [] }],
    };
    answers['client.report.draft.requested'] = { status: 200, body: recepcion };
    await draftOf(ana, { type: 'RCP-CAM' }).expect(200);
    // Act: a new street, no row yet
    const opened = await openOf(ana, { kind: 'section', type: 'RCP-CAM', section_id: 'calles', item_id: null, key: 'calle' }).expect(200);
    // Assert
    expect(opened.body.response.form).toMatchObject({ id: 'guardar_seccion_de_recepcion' });
    expect((await BotCommandRunModel.findById(opened.body.commandId).lean())?.context).toEqual({ servicioId: 'srv-318', seccion: 'calle', informeId: '6aed0a1b2c3d4e5f60718295' });
  });
});
