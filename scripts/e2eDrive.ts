/**
 * «Guardar en el Drive» in the local E2E (José 22/12): a client with three services, four photos already in its
 * channel (three of them an album) and a made-up Portal that keeps each service's Drive in memory. It lists files and
 * folders (`client.files.requested`), hands a ticket that carries the folder (`subir_al_drive`), takes the file at
 * `https://qa-portal.constroad.com/api/public/service-drive-upload/…` (sent here by `e2eDispatchFetch.mjs`) and moves one
 * (`mover_archivo_de_servicio`). `E2E_DRIVE=1` turns it on; `E2E_DRIVE_OLD_PORTAL=1` refuses `carpeta` and the move, as
 * Portal does until it ships them. What each Drive holds is written to `<out>/drive.json` after every change.
 * `E2E_WA_OLD=1` (José 24/12, the empty grey squares of COPSAC): the four photos wait in the WhatsApp tab («Ahora no»),
 * the first one's send failed, and 60 texts come after them, so the chat's first page (50) does not hold them.
 * The client's group also has its mirror (as agentes keeps it) in another space of the same owner: two people wrote,
 * one with a photo and one with a video (José 25/12: tapping a group video restarted the APK; it opens in the viewer).
 * `E2E_MEDIA_HOST=127.0.0.1` serves the photos to a browser on this Mac instead of the emulator's 10.0.2.2.
 * With the mirror, what Portal «sends» to the client's group comes back into it from the line itself, as agentes posts the
 * echo of a send it did not make (`as_contact {name: 'Línea de WhatsApp'}`, no phone; José 26/12: each photo showed twice
 * in the tab), and the line also wrote once from its phone (that one must show, once). One message mentions three phones
 * (José 28/12): two known ones read «@Name» in the tab, the unknown one stays.
 * A CAD plan (José 29/12: «si me envían un archivo cad, ¿puedo convertirlo en PDF?»): «Planta típica.dwg» in the channel
 * and «Cortes.dxf» in the group's mirror, both the real fixtures of `server/src/officePdf/fixtures`.
 * A WhatsApp group's channel of Dali's space, «OBRA QA · grupo», made and filled through the bots API exactly as agentes
 * does (José 29/12: an upload, then `files: [{ file_id }]` to `whatsapp`), with «Plano del grupo.dwg» in it.
 * With `E2E_WA_OLD=1` two lines also reached the group with their caption, one photo and an album of two (José 29/12).
 * `E2E_WA_FAIL_ONCE=1` (José 25/12, seq 431): Portal refuses the first file sent to the group, so the tab's line fails
 * and its «Enviar de nuevo» is tried; the next ones go.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import sharp from 'sharp';
import type { Types } from 'mongoose';
import { ChatModel, MessageModel } from '../server/src/chatModels.js';
import { ClientChannelModel } from '../server/src/bots/botClients.js';
import { BotInstallationModel } from '../server/src/bots/botModels.js';
import { BotUploadModel } from '../server/src/bots/botUploads.js';
import { ClientWhatsappEntryModel, tellGroupReaders } from '../server/src/bots/clientWhatsapp.js';
import { WorkspaceModel } from '../server/src/workspaceModels.js';
import { QA_PORTAL } from './e2eDispatch.js';
import { qaPdf } from './e2ePdf.js';

export const DRIVE_ON = process.env.E2E_DRIVE === '1';
const OLD_PORTAL = process.env.E2E_DRIVE_OLD_PORTAL === '1';
export const DRIVE_CLIENT = '64b7f0c2a1b2c3d4e5f60901';
export const DRIVE_UPLOAD_PATH = '/api/public/service-drive-upload/';
/** José 23/12: the client's WhatsApp group, and a service with its own one, so the banner and the tab have somewhere to send. */
const CLIENT_GROUP = { id: '120363400000000001@g.us', name: 'QA-DRIVE · Constroad' };
const SERVICE_GROUP = { id: '120363400000000002@g.us', name: 'Base granular · cliente' };
const SERVICES = [
  { id: '64b7f0c2a1b2c3d4e5f60941', name: 'Imprimación Av. Los Pinos', status: 'in_progress' },
  { id: '64b7f0c2a1b2c3d4e5f60938', name: 'Base granular Jr. Lima', status: 'in_progress', whatsapp_group: SERVICE_GROUP },
  { id: '64b7f0c2a1b2c3d4e5f60935', name: 'Bacheo Calle 8', status: 'completed' },
];
const TICKET_MS = 15 * 60_000;
const CAD_FIXTURES = path.join(path.dirname(fileURLToPath(import.meta.url)), '../server/src/officePdf/fixtures');
/** The plans the harness serves (José 29/12): copied from the server's test fixtures. */
function copyPlans(folder: string): void {
  copyFileSync(path.join(CAD_FIXTURES, 'plano-prueba.dwg'), path.join(folder, 'planta.dwg'));
  // One of each entity the plan viewer's detail card knows (José 29/12).
  copyFileSync(path.join(CAD_FIXTURES, 'visor-entidades.dxf'), path.join(folder, 'cortes.dxf'));
}
const planMedia = (mediaUrl: string, file: string, fileName: string, bytes: number) => ({ mediaId: `qa-${file}`, url: `${mediaUrl}/media/qa/${file}`, mime: 'application/octet-stream', fileName, sizeBytes: bytes });
const DWG_BYTES = 20154;
const DXF_BYTES = 59688;
const MB = 1_048_576;
const PHOTO_SIDE = 480;

/** `thumb`: Portal's `thumb_url` (José 30/12: the PDF itself when it has none); `at`: a fixed `modified_at`. */
type DriveFile = { id: string; name: string; mime: string; folder: string; thumb?: string; at?: string };
type Drive = { files: DriveFile[]; folders: Set<string> };
type Raw = Record<string, unknown>;
type Post = (path: string, body: unknown, method?: string) => Promise<unknown>;

const drives = new Map<string, Drive>(SERVICES.map((one) => [one.id, { files: [], folders: new Set<string>() }]));
/** What reached the client's WhatsApp group: `<out>/whatsapp.json`, and whether each file's address answered. */
const whatsappSent: Raw[] = [];
let failNextFile = process.env.E2E_WA_FAIL_ONCE === '1';
const PORTAL_REFUSED = 'Portal no pudo enviarlo al grupo (QA).';
let outDir = '';
let nextId = 1;
/** Where the echoes of the group's mirror keep their files (`E2E_WA_OLD=1`). */
let echoMedia: { mediaRoot: string; mediaUrl: string } | null = null;
const OWN_LINE = { name: 'Línea de WhatsApp' };

const pathKey = (folder: string) => folder.split('/').map((part) => part.trim()).filter(Boolean).join(' / ');
function keepFolder(drive: Drive, folder: string): void {
  const parts = pathKey(folder).split(' / ').filter(Boolean);
  parts.forEach((_, index) => drive.folders.add(parts.slice(0, index + 1).join(' / ')));
}

function writeOut(): void {
  if (!outDir) return;
  writeFileSync(path.join(outDir, 'whatsapp.json'), JSON.stringify(whatsappSent, null, 2));
  const plain = Object.fromEntries([...drives].map(([id, drive]) => [id, { files: drive.files, folders: [...drive.folders].sort() }]));
  writeFileSync(path.join(outDir, 'drive.json'), JSON.stringify(plain, null, 2));
}

/** Two folders and a file in the main service, so there is something to walk into. */
function seedDrives(): void {
  const main = drives.get(SERVICES[0]!.id)!;
  ['Fotos de obra/20 dic', 'Fotos de obra/21 dic', 'Ensayos de laboratorio', 'Planos'].forEach((folder) => keepFolder(main, folder));
  main.files.push({ id: `f${nextId++}`, name: 'riego-km1.jpg', mime: 'image/jpeg', folder: 'Fotos de obra / 20 dic' });
  seedThumbCases(main);
  keepFolder(drives.get(SERVICES[1]!.id)!, 'Fotos de obra');
  writeOut();
}

/** José 30/12 (Aucallama): what Portal really sends. A report PDF whose «thumbnail» is the PDF itself, a video whose
 * «thumbnail» is the MP4, and a photo whose thumbnail does not answer. `GET /f/<id>` of the PDF gives real bytes. */
const QA_PDF_ID = 'f-pdf-qa';
function seedThumbCases(drive: Drive): void {
  const at = new Date().toISOString();
  const own = (id: string) => `${QA_PORTAL}/f/${id}`;
  drive.files.unshift(
    { id: QA_PDF_ID, name: 'Formato Control QA.pdf', mime: 'application/pdf', folder: '', thumb: own(QA_PDF_ID), at },
    { id: 'f-mp4-qa', name: 'riego-qa.mp4', mime: 'video/mp4', folder: '', thumb: `${own('f-mp4-qa')}.mp4`, at },
    { id: 'f-jpg-qa', name: 'foto-sin-miniatura.jpg', mime: 'image/jpeg', folder: '', thumb: `${QA_PORTAL}/f/.thumbs/no-existe.jpg`, at },
  );
}

/** The made-up Portal's file bytes at `/f/<id>` (only the seeded PDF), or null. */
export function qaDriveFile(pathname: string): Buffer | null {
  return DRIVE_ON && pathname === `/f/${QA_PDF_ID}` ? qaPdf() : null;
}

/** A two-second clip of the field for the group's video (ffmpeg's test pattern). */
function drawVideo(file: string): void {
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi', '-i', `testsrc=duration=2:size=${PHOTO_SIDE}x${PHOTO_SIDE}:rate=15`, '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-movflags', '+faststart', file]);
}

async function drawPhoto(file: string, sky: string, road: string): Promise<void> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PHOTO_SIDE}" height="${PHOTO_SIDE}"><rect width="100%" height="45%" fill="${sky}"/><rect y="45%" width="100%" height="55%" fill="#cdb68f"/><polygon points="220,216 260,216 420,480 60,480" fill="${road}"/></svg>`;
  writeFileSync(file, await sharp(Buffer.from(svg)).jpeg({ quality: 80 }).toBuffer());
}

/** The client and its services through the real bots API, then four photos of the field in its channel. */
export async function seedDriveClient(post: Post, me: Types.ObjectId, where: { mediaRoot: string; mediaUrl: string; outDir: string }): Promise<void> {
  if (!DRIVE_ON) return;
  outDir = where.outDir;
  seedDrives();
  await post(`/bots/clients/${DRIVE_CLIENT}`, { name: 'CONSORCIO QA-DRIVE', last_activity_at: new Date().toISOString(), last_order_at: null, services: SERVICES, whatsapp_group: CLIENT_GROUP }, 'PUT');
  const channel = await ClientChannelModel.findOne({ clientId: DRIVE_CLIENT }).select('chatId').lean();
  if (!channel) throw new Error('El canal del cliente QA-DRIVE no se creó');
  const folder = path.join(where.mediaRoot, 'qa');
  mkdirSync(folder, { recursive: true });
  const tones = [['#8fb8dc', '#55555a'], ['#a9c6df', '#1f1d1b'], ['#9cbcd8', '#4b4b50'], ['#b7cde0', '#2a2724']] as const;
  await Promise.all(tones.map(([sky, road], index) => drawPhoto(path.join(folder, `drive-${index + 1}.jpg`), sky, road)));
  const chat = await ChatModel.findByIdAndUpdate(channel.chatId, { $inc: { lastSeq: 5 } }, { returnDocument: 'after' }).lean();
  const first = (chat?.lastSeq ?? 5) - 4;
  const at = (minutes: number) => new Date(Date.now() - (60 - minutes) * 60_000);
  const media = (index: number, album?: string) => ({ mediaId: `drive-${index}`, url: `${where.mediaUrl}/media/qa/drive-${index}.jpg`, thumbUrl: `${where.mediaUrl}/media/qa/drive-${index}.jpg`, mime: 'image/jpeg', width: PHOTO_SIDE, height: PHOTO_SIDE, ...(album ? { album } : {}) });
  await MessageModel.create([
    { chatId: channel.chatId, seq: first - 1, senderId: me, clientKey: 'qa-drive-0', kind: 'text', body: 'Ya llegó la imprimadora al tramo 2.', at: at(1) },
    { chatId: channel.chatId, seq: first, senderId: me, clientKey: 'qa-drive-1', kind: 'image', media: media(1), at: at(2) },
    { chatId: channel.chatId, seq: first + 1, senderId: me, clientKey: 'qa-drive-2', kind: 'image', media: media(2, 'qa-album'), at: at(3) },
    { chatId: channel.chatId, seq: first + 2, senderId: me, clientKey: 'qa-drive-3', kind: 'image', media: media(3, 'qa-album'), at: at(3) },
    { chatId: channel.chatId, seq: first + 3, senderId: me, clientKey: 'qa-drive-4', kind: 'image', media: media(4, 'qa-album'), at: at(3) },
  ]);
  if (process.env.E2E_WA_OLD === '1') {
    echoMedia = { mediaRoot: where.mediaRoot, mediaUrl: where.mediaUrl };
    await seedOldWhatsapp(channel.chatId, me, first, where);
  }
  // The newest message of the channel (José 29/12), so the chat's first page shows it.
  copyPlans(folder);
  const withPlan = await ChatModel.findByIdAndUpdate(channel.chatId, { $inc: { lastSeq: 1 } }, { returnDocument: 'after' }).lean();
  await MessageModel.create({ chatId: channel.chatId, seq: withPlan!.lastSeq, senderId: me, clientKey: 'qa-drive-plan', kind: 'file', media: planMedia(where.mediaUrl, 'planta.dwg', 'Planta típica.dwg', DWG_BYTES), at: new Date(Date.now() - 5 * 60_000) });
  await seedDaliGroupPlan(post, channel.chatId, where.mediaUrl);
}

const DALI_GROUP = { id: '120363400000000009@g.us', title: 'OBRA QA · grupo' };

/** The group's channel in Dali's space and a plan in it, through the bots API as agentes posts them (José 29/12). */
async function seedDaliGroupPlan(post: Post, clientChatId: Types.ObjectId, mediaUrl: string): Promise<void> {
  await post(`/bots/whatsapp/${encodeURIComponent(DALI_GROUP.id)}`, { title: DALI_GROUP.title, is_group: true }, 'PUT');
  const client = await ClientChannelModel.findOne({ chatId: clientChatId }).select('appId workspaceId').lean();
  const installation = await BotInstallationModel.findOne({ appId: client?.appId, workspaceId: client?.workspaceId }).select('_id').lean();
  if (!installation) throw new Error('Dali is not installed in the QA-DRIVE space');
  const upload = await BotUploadModel.create({ installationId: installation._id, storageName: 'qa-grupo-plano', url: `${mediaUrl}/media/qa/planta.dwg`, mime: 'application/octet-stream', name: 'Plano del grupo.dwg', size: DWG_BYTES, kind: 'file' });
  await post('/bots/messages', { whatsapp: DALI_GROUP.id, files: [{ file_id: String(upload._id) }], as_contact: { name: 'Ing. Pérez QA', phone: '51911000111' }, idempotency_key: 'qa-grupo-plano' });
}

const OLD_TEXTS = 60;

/** The photos wait and one failed, and the chat's first page no longer holds them (`E2E_WA_OLD=1`). */
/** The client group's mirror in another space of the same owner, as agentes keeps it (`Chat.whatsappId`). */
async function seedGroupMirror(spaceId: Types.ObjectId, mediaUrl: string, mediaRoot: string): Promise<void> {
  drawVideo(path.join(mediaRoot, 'qa', 'espejo-video.mp4'));
  const owner = (await WorkspaceModel.findById(spaceId).select('ownerId').lean())?.ownerId;
  const mirrorSpace = await WorkspaceModel.create({ name: 'Dali QA espejo', ownerId: owner, joinCode: 'QA-ESPEJO-1' });
  const mirror = await ChatModel.create({ kind: 'group', name: CLIENT_GROUP.name, workspaceId: mirrorSpace._id, channel: { visibility: 'private' }, whatsappId: CLIENT_GROUP.id, members: [], lastSeq: 7 });
  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000);
  await MessageModel.create([
    { chatId: mirror._id, seq: 1, senderId: owner, clientKey: 'qa-espejo-1', kind: 'text', body: 'Buenos días, ¿a qué hora llega el volquete?', prospect: { name: 'Ing. Pérez QA', phone: '51911000111' }, at: at(55) },
    { chatId: mirror._id, seq: 2, senderId: owner, clientKey: 'qa-espejo-2', kind: 'image', media: { mediaId: 'drive-2', url: `${mediaUrl}/media/qa/drive-2.jpg`, thumbUrl: `${mediaUrl}/media/qa/drive-2.jpg`, mime: 'image/jpeg', width: PHOTO_SIDE, height: PHOTO_SIDE }, prospect: { name: 'Rosa QA' }, at: at(45) },
    { chatId: mirror._id, seq: 4, senderId: owner, clientKey: 'qa-espejo-4', kind: 'video', media: { mediaId: 'espejo-video', url: `${mediaUrl}/media/qa/espejo-video.mp4`, thumbUrl: `${mediaUrl}/media/qa/drive-3.jpg`, mime: 'video/mp4', width: PHOTO_SIDE, height: PHOTO_SIDE, durationMs: 2000 }, prospect: { name: 'Jeremy QA' }, at: at(40) },
    { chatId: mirror._id, seq: 3, senderId: owner, clientKey: 'qa-espejo-3', kind: 'text', body: 'Ya llegó, gracias', prospect: { name: 'Ing. Pérez QA', phone: '51911000111' }, at: at(35) },
    { chatId: mirror._id, seq: 5, senderId: owner, clientKey: 'qa-espejo-5', kind: 'text', body: 'Les escribo desde el celular de la empresa', prospect: OWN_LINE, at: at(58) },
    // José 28/12: a mention reads «@Name» for Ing. Pérez (wrote here) and Rosa (a member); the unknown phone stays.
    { chatId: mirror._id, seq: 6, senderId: owner, clientKey: 'qa-espejo-6', kind: 'text', body: '@+51911000111 porfavor su apoyo a @+51 900 000 011 y a @+51999888777', prospect: { name: 'Jeremy QA' }, at: at(30) },
    // José 29/12: a plan the group sent; the tab shows it as a PDF.
    { chatId: mirror._id, seq: 7, senderId: owner, clientKey: 'qa-espejo-7', kind: 'file', media: planMedia(mediaUrl, 'cortes.dxf', 'Cortes.dxf', DXF_BYTES), prospect: { name: 'Ing. Pérez QA', phone: '51911000111' }, at: at(25) },
  ]);
}

async function seedOldWhatsapp(chatId: Types.ObjectId, me: Types.ObjectId, first: number, where: { mediaUrl: string; mediaRoot: string }): Promise<void> {
  const when = new Date(Date.now() - 50 * 60_000).toISOString();
  const reason = 'No llegó al grupo de WhatsApp. Envíala de nuevo.';
  await MessageModel.updateMany({ chatId, seq: { $in: [first + 1, first + 2, first + 3] } }, { $set: { whatsappForward: { status: 'later', by: String(me), at: when } } });
  await MessageModel.updateOne({ chatId, seq: first }, { $set: { whatsappForward: { status: 'failed', by: String(me), at: when, group: CLIENT_GROUP.name, message: reason } } });
  const space = await ClientChannelModel.findOne({ chatId }).select('workspaceId').lean();
  await ClientWhatsappEntryModel.create({ workspaceId: space!.workspaceId, clientId: DRIVE_CLIENT, kind: 'files', text: 'Fin 2do volquete', files: [{ seq: first, kind: 'image' }], groupKey: CLIENT_GROUP.id, groupName: CLIENT_GROUP.name, byId: me, byName: 'José QA', status: 'failed', message: reason, at: new Date(when) });
  const chat = await ChatModel.findByIdAndUpdate(chatId, { $inc: { lastSeq: OLD_TEXTS } }, { returnDocument: 'after' }).lean();
  const top = chat?.lastSeq ?? first + 4 + OLD_TEXTS;
  await seedGroupMirror(space!.workspaceId, where.mediaUrl, where.mediaRoot);
  await seedSentLines(chatId, me, space!.workspaceId, where.mediaUrl);
  await MessageModel.create(Array.from({ length: OLD_TEXTS }, (_, index) => ({ chatId, seq: top - OLD_TEXTS + 1 + index, senderId: me, clientKey: `qa-wa-old-${index}`, kind: 'text', body: `Avance ${index + 1}`, at: new Date(Date.now() - (40 - index * 0.5) * 60_000) })));
}

/**
 * Two lines that reached the group with their caption (José 29/12, COPSAC: «Unidad 2: Final», «Inicio volquete 3»):
 * one photo and an album of two, three new photos of the channel marked sent, an hour ago: the tab's newest stays the
 * group's plan (client-whatsapp-cad.yaml). The tab draws them as the chat does.
 */
async function seedSentLines(chatId: Types.ObjectId, me: Types.ObjectId, workspaceId: Types.ObjectId, mediaUrl: string): Promise<void> {
  const chat = await ChatModel.findByIdAndUpdate(chatId, { $inc: { lastSeq: 3 } }, { returnDocument: 'after' }).lean();
  const seqs = [chat!.lastSeq - 2, chat!.lastSeq - 1, chat!.lastSeq];
  const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * 60_000);
  const sent = { status: 'sent', by: String(me), at: at(61).toISOString(), group: CLIENT_GROUP.name };
  await MessageModel.create(seqs.map((seq, index) => ({ chatId, seq, senderId: me, clientKey: `qa-wa-sent-${index}`, kind: 'image', body: index === 0 ? 'Unidad 2: Final' : undefined, media: { mediaId: `drive-${index + 2}`, url: `${mediaUrl}/media/qa/drive-${index + 2}.jpg`, thumbUrl: `${mediaUrl}/media/qa/drive-${index + 2}.jpg`, mime: 'image/jpeg', width: PHOTO_SIDE, height: PHOTO_SIDE }, whatsappForward: sent, at: at(62) })));
  const line = { workspaceId, clientId: DRIVE_CLIENT, kind: 'files', groupKey: CLIENT_GROUP.id, groupName: CLIENT_GROUP.name, byId: me, byName: 'J zamora', status: 'sent' };
  await ClientWhatsappEntryModel.create([
    { ...line, text: 'Unidad 2: Final', files: [{ seq: seqs[0], kind: 'image' }], at: at(61) },
    { ...line, text: 'Inicio volquete 3', files: [{ seq: seqs[1], kind: 'image' }, { seq: seqs[2], kind: 'image' }], at: at(60) },
  ]);
}

const ticketToken = (serviceId: string, folder: string) => Buffer.from(JSON.stringify({ s: serviceId, f: folder })).toString('base64url');

function ticketOf(serviceId: string, folder: string): Raw {
  return { url: `${QA_PORTAL}${DRIVE_UPLOAD_PATH}${ticketToken(serviceId, folder)}`, method: 'POST', fields: {}, fileField: 'file', expiresAt: new Date(Date.now() + TICKET_MS).toISOString(), maxBytes: 50 * MB, maxSeconds: 60, mimeTypes: ['image/jpeg', 'image/png', 'video/mp4', 'application/pdf'] };
}

/** A file at the ticket's address: it lands in the ticket's service and folder, with the multipart's file name. */
export function receiveDriveUpload(url: string, body: string): { status: number; body: Raw } {
  try {
    const { s, f } = JSON.parse(Buffer.from(url.slice(DRIVE_UPLOAD_PATH.length), 'base64url').toString()) as { s: string; f: string };
    const drive = drives.get(s);
    const name = /filename="([^"]+)"/.exec(body)?.[1];
    if (!drive || !name) return { status: 400, body: { message: 'Sin archivo' } };
    if (f) keepFolder(drive, f);
    const file = { id: `f${nextId++}`, name, mime: /Content-Type: ([^\r\n]+)/.exec(body.slice(body.indexOf('filename=')))?.[1] ?? 'image/jpeg', folder: pathKey(f) };
    drive.files.unshift(file);
    writeOut();
    return { status: 201, body: { mediaId: file.id, url: `${QA_PORTAL}/f/${file.id}` } };
  } catch {
    return { status: 410, body: { message: 'Ticket vencido' } };
  }
}

function moveFile(values: Raw): Raw {
  if (OLD_PORTAL) return { errors: { _: 'Portal todavía no mueve archivos.' } };
  const from = drives.get(String(values.servicioId));
  const file = from?.files.find((one) => one.id === values.archivoId);
  const to = drives.get(String(values.servicioDestinoId));
  if (!from || !file || !to) return { errors: { _: 'Ese archivo ya no está en el Drive.' } };
  from.files = from.files.filter((one) => one !== file);
  const folder = typeof values.carpeta === 'string' ? values.carpeta : '';
  if (folder) keepFolder(to, folder);
  to.files.unshift({ ...file, name: typeof values.nombre === 'string' ? values.nombre : file.name, folder: pathKey(folder) });
  writeOut();
  return { response_type: 'ephemeral', text: 'Archivo movido.' };
}

/** As Portal: the files are fetched from Obrix's signed address (their bytes are counted here) and «sent». */
function sendToGroup(tool: string, values: Raw): Raw {
  const sent: Raw = { tool, servicioId: values.servicioId, clienteId: values.clienteId, at: new Date().toISOString(), mensaje: values.mensaje, ...(tool === 'enviar_mensaje_al_grupo_del_cliente' ? {} : { archivos: values.archivos }) };
  whatsappSent.push(sent);
  const files = Array.isArray(values.archivos) ? (values.archivos as { url?: string; tipo?: string }[]) : [];
  void Promise.all(files.map(async (one) => (one.url ? (await fetch(one.url).then((reply) => reply.arrayBuffer()).catch(() => new ArrayBuffer(0))).byteLength : 0))).then((sizes) => {
    sent.bytes = sizes;
    writeOut();
  });
  void echoInMirror(values, files).catch((error: unknown) => console.error('[e2e] eco del espejo fallido:', error instanceof Error ? error.message : error));
  writeOut();
  return { response_type: 'ephemeral', text: 'Enviado al grupo.' };
}

const ECHO_KIND: Record<string, { kind: 'image' | 'video' | 'file'; mime: string }> = { foto: { kind: 'image', mime: 'image/jpeg' }, video: { kind: 'video', mime: 'video/mp4' }, archivo: { kind: 'file', mime: 'application/pdf' } };

/** The client group's mirror with a seq taken for the echo; null when the send went to another group or there is no mirror. */
async function mirrorForEcho(values: Raw) {
  const group = SERVICES.find((one) => one.id === values.servicioId)?.whatsapp_group ?? CLIENT_GROUP;
  if (!echoMedia || group.id !== CLIENT_GROUP.id) return null;
  return ChatModel.findOneAndUpdate({ whatsappId: CLIENT_GROUP.id }, { $inc: { lastSeq: 1 } }, { returnDocument: 'after' }).lean();
}

/** The mirror's copy of the sent file: the field photo the harness already serves stands for it. */
function echoMediaOf(seq: number, file: { tipo?: string } | undefined) {
  if (!file || !echoMedia) return undefined;
  const shape = ECHO_KIND[file.tipo ?? 'archivo'] ?? ECHO_KIND.archivo!;
  const url = `${echoMedia.mediaUrl}/media/qa/drive-1.jpg`;
  return { kind: shape.kind, media: { mediaId: `eco-${seq}`, url, thumbUrl: url, mime: shape.mime, width: PHOTO_SIDE, height: PHOTO_SIDE } };
}

/** The send comes back into the client group's mirror from the line itself, as agentes posts it (one message per call), right away. */
async function echoInMirror(values: Raw, files: readonly { tipo?: string }[]): Promise<void> {
  const chat = await mirrorForEcho(values);
  if (!chat?.workspaceId) return;
  const text = typeof values.mensaje === 'string' ? values.mensaje.trim() : '';
  const file = echoMediaOf(chat.lastSeq, files[0]);
  const owner = (await WorkspaceModel.findById(chat.workspaceId).select('ownerId').lean())?.ownerId;
  await MessageModel.create({ chatId: chat._id, seq: chat.lastSeq, senderId: owner, clientKey: `qa-eco-${chat.lastSeq}`, kind: file?.kind ?? 'text', ...(text ? { body: text } : {}), ...(file ? { media: file.media } : {}), prospect: OWN_LINE, at: new Date() });
  console.log(`[e2e] eco de la línea en el espejo: seq ${chat.lastSeq} ${file?.kind ?? 'text'} «${text}»`);
  await tellGroupReaders(chat.workspaceId, CLIENT_GROUP.id);
}

function formAnswer(data: Raw): Raw | null {
  const values = (data.values ?? {}) as Raw;
  if (data.form_id === 'enviar_archivos_al_grupo_del_cliente' && failNextFile) {
    failNextFile = false;
    return { errors: { _: PORTAL_REFUSED } };
  }
  if (data.form_id === 'enviar_archivos_al_grupo_del_cliente' || data.form_id === 'enviar_mensaje_al_grupo_del_cliente') return sendToGroup(String(data.form_id), values);
  if (data.form_id === 'mover_archivo_de_servicio') return moveFile(values);
  if (data.form_id !== 'subir_al_drive' || !drives.has(String(values.servicioId))) return null;
  if (OLD_PORTAL && values.carpeta) return { errors: { _: 'Portal todavía no acepta carpetas.' } };
  return { response_type: 'ephemeral', text: 'Ya puedes enviar el archivo.', upload: ticketOf(String(values.servicioId), typeof values.carpeta === 'string' ? values.carpeta : '') };
}

/** The Drive's answer to an event of agentes' hook, or null when the event is not about it. */
export function driveAnswer(type: string | undefined, data: Raw): Raw | null {
  if (!DRIVE_ON) return null;
  if (type === 'form.submitted') return formAnswer(data);
  // The service's own page, so its «Drive» tab opens on the web too (José 30/12: the thumbnails).
  const main = SERVICES[0]!;
  if (type === 'client.service.requested' && data.client_id === DRIVE_CLIENT && data.service_id === main.id) return { service: main, orders: [], dispatches: [], reports: [] };
  if (type !== 'client.files.requested' || data.client_id !== DRIVE_CLIENT) return null;
  const drive = drives.get(String(data.service_id));
  if (!drive) return null;
  return { files: drive.files.map((one) => ({ id: one.id, name: one.name, mime: one.mime, url: `${QA_PORTAL}/f/${one.id}`, ...(one.thumb ? { thumb_url: one.thumb } : {}), ...(one.folder ? { folder: one.folder } : {}), size_bytes: 1_200_000, modified_at: one.at ?? new Date().toISOString() })), drive_url: null, ...(OLD_PORTAL ? {} : { folders: [...drive.folders] }) };
}
