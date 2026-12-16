/**
 * The chats with saved links of the local E2E (José 16/12, prototype out_o9/v8): a notes chat, two 1:1 and a
 * channel with categories on, their cards already read, so nothing depends on the networks. Covers are drawn here
 * and served by the server's own media disk.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { Types } from 'mongoose';
import sharp from 'sharp';
import type { LinkCard } from '@lilachat/shared';
import { ChatModel, MessageModel, ReceiptModel } from '../server/src/chatModels.js';
import { UserModel } from '../server/src/models.js';
import { WorkspaceMemberModel } from '../server/src/workspaceModels.js';

const DAY = 24 * 3_600_000;
const COVER_SIDE = 640;
const FILLER_MESSAGES = 14;
const COVERS = {
  lamp: '<rect width="120" height="120" fill="#e9c46a"/><circle cx="60" cy="52" r="22" fill="#fff3d6"/><rect x="50" y="72" width="20" height="30" fill="#6d597a"/>',
  road: '<rect width="120" height="120" fill="#9db4c0"/><path d="M0 80 L120 66 V120 H0z" fill="#4a4e57"/><path d="M0 102 L120 88" stroke="#f4d35e" stroke-width="4" stroke-dasharray="14 10"/><circle cx="44" cy="70" r="14" fill="#22262c"/>',
  food: '<rect width="120" height="120" fill="#84a59d"/><ellipse cx="58" cy="66" rx="36" ry="30" fill="#2b2d33"/><ellipse cx="58" cy="64" rx="28" ry="22" fill="#f6bd60"/>',
  hills: '<rect width="120" height="120" fill="#f2cc8f"/><circle cx="88" cy="30" r="13" fill="#fff6e0"/><path d="M0 92 L38 42 L66 78 L84 58 L120 96 V120 H0z" fill="#3d5a50"/>',
  screen: '<rect width="120" height="120" fill="#1d2433"/><rect x="18" y="24" width="84" height="72" rx="8" fill="#2c3650"/><path d="M30 46h26M30 58h44M30 70h18" stroke="#8ecae6" stroke-width="5" stroke-linecap="round"/>',
} as const;
type Cover = keyof typeof COVERS;
type SeedLink = { category: string | null; cover: Cover | null; platform: LinkCard['platform']; format: LinkCard['format']; url: string; author?: string; text?: string; daysAgo: number; bait?: string; unreadable?: true; /** What the person wrote with it. */ said?: string; fromOther?: true };
type SeedChat = { name: string; categories: string[]; links: SeedLink[]; /** How many of the last ones wait unread (José 16/12, the «bajar» arrow); without it, nothing was read yet. */ unread?: number };

const IA: SeedChat = {
  name: 'IA links',
  categories: ['Videos con IA', 'Diseño web', 'Automatizar', 'Publicidad'],
  links: [
    { category: null, cover: null, platform: 'instagram', format: 'reel', url: 'https://www.instagram.com/reel/qa-11/', daysAgo: 13, unreadable: true },
    { category: 'Publicidad', cover: 'lamp', platform: 'facebook', format: 'post', url: 'https://www.facebook.com/qa/posts/10', author: 'Marca con calle', text: 'Qué decir en los primeros dos segundos de un anuncio', daysAgo: 12 },
    { category: 'Diseño web', cover: 'screen', platform: 'instagram', format: 'reel', url: 'https://www.instagram.com/reel/qa-07/', author: 'ui.tranquila', text: 'Antes y después de una pantalla de pagos', daysAgo: 11 },
    { category: 'Videos con IA', cover: 'road', platform: 'instagram', format: 'reel', url: 'https://www.instagram.com/reel/qa-04/', author: 'cuadro.a.cuadro', text: 'Transiciones limpias sin programas de edición', daysAgo: 10 },
    { category: 'Automatizar', cover: 'screen', platform: 'instagram', format: 'reel', url: 'https://www.instagram.com/reel/qa-09/', author: 'flujo.facil', text: 'Comenta GUIA y te la envío', bait: 'GUIA', daysAgo: 9 },
    { category: 'Diseño web', cover: null, platform: 'web', format: 'page', url: 'https://guiadeformas.example.com/cortos', author: 'guiadeformas.pe', text: 'Formularios cortos: qué preguntar y qué no', daysAgo: 8 },
    { category: 'Videos con IA', cover: 'hills', platform: 'youtube', format: 'video', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', author: 'Taller Norte', text: 'De una foto a un video de diez segundos, paso a paso', daysAgo: 7 },
    { category: 'Videos con IA', cover: 'food', platform: 'tiktok', format: 'video', url: 'https://www.tiktok.com/@qa/video/2', author: 'hazlo.simple', text: 'Tres tomas con el celular que sirven para cualquier anuncio', daysAgo: 5 },
    { category: 'Diseño web', cover: 'screen', platform: 'instagram', format: 'post', url: 'https://www.instagram.com/p/qa-05/', author: 'pixel.sobrio', text: 'Cinco portadas que cargan rápido y se entienden en tres segundos', daysAgo: 4 },
    { category: 'Videos con IA', cover: 'lamp', platform: 'instagram', format: 'reel', url: 'https://www.instagram.com/reel/qa-01/', author: 'estudio.motor', text: 'Cómo iluminar un producto con una sola lámpara y que parezca de estudio', daysAgo: 1, said: 'Este sirve para el video del landing' },
  ],
};
const WILSON: SeedChat = {
  name: 'Wilson',
  unread: 0,
  categories: ['Equipos', 'Normas'],
  links: [
    { category: null, cover: 'hills', platform: 'instagram', format: 'reel', url: 'https://www.instagram.com/reel/qa-25/', author: 'ruta.andina', text: 'Así quedó el tramo después de la lluvia', daysAgo: 13, fromOther: true },
    { category: 'Equipos', cover: 'road', platform: 'facebook', format: 'video', url: 'https://www.facebook.com/watch/?v=23', author: 'Maquinaria al día', text: 'Revisión del rodillo tándem en diez minutos', daysAgo: 6, fromOther: true },
    { category: 'Equipos', cover: 'road', platform: 'youtube', format: 'video', url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', author: 'Pista Sur', text: 'Cómo calibrar la vibración del rodillo antes de compactar', daysAgo: 1 },
  ],
};
const LONG_NAME: SeedChat = { ...WILSON, name: 'Aracely Fernández de Córdova Villavicencio', categories: ['Casa'], links: WILSON.links.map((link) => ({ ...link, category: link.category ? 'Casa' : null, fromOther: true as const })), unread: 1 };
/** More unread than a screen: it opens at the divider, near the top. */
const MANY_UNREAD: SeedChat = { ...LONG_NAME, name: 'Nelly Ramos', unread: 14 };
const CHANNEL: SeedChat = { ...WILSON, name: 'equipos-y-repuestos' };

async function drawCovers(mediaRoot: string): Promise<void> {
  const folder = path.join(mediaRoot, 'qa');
  mkdirSync(folder, { recursive: true });
  for (const [name, shapes] of Object.entries(COVERS)) {
    const drawing = `<svg xmlns="http://www.w3.org/2000/svg" width="${COVER_SIDE}" height="${COVER_SIDE}" viewBox="0 0 120 120">${shapes}</svg>`;
    writeFileSync(path.join(folder, `${name}.png`), await sharp(Buffer.from(drawing)).png().toBuffer());
  }
}

async function fillChat(seed: SeedChat, members: Types.ObjectId[], mediaUrl: string, extra: object): Promise<void> {
  const [me, other] = members as [Types.ObjectId, Types.ObjectId | undefined];
  const total = FILLER_MESSAGES + seed.links.length;
  const chat = await ChatModel.create({ members: members.map((userId, index) => ({ userId, role: index === 0 ? 'admin' : 'member', lastReadSeq: total, lastDeliveredSeq: total })), encrypted: false, lastSeq: total, linkSorting: { enabled: true, categories: seed.categories.map((name) => ({ name, by: 'lila' })) }, ...extra });
  if (seed.unread !== undefined) await ReceiptModel.create({ chatId: chat._id, userId: me, readSeq: total - seed.unread, deliveredSeq: total });
  const idOf = new Map((chat.linkSorting?.categories ?? []).map((one) => [one.name, String(one._id)]));
  const words = Array.from({ length: FILLER_MESSAGES }, (_, index) => ({ body: `Mensaje de prueba ${index + 1}`, senderId: index % 2 && other ? other : me, at: new Date(Date.now() - 20 * DAY + index * 60_000), link: undefined }));
  const links = seed.links.map((link) => ({
    body: link.said ? `${link.said} ${link.url}` : link.url,
    senderId: link.fromOther && other ? other : me,
    at: new Date(Date.now() - link.daysAgo * DAY),
    link: { url: link.url, platform: link.platform, format: link.format, status: link.unreadable ? 'unreadable' : 'ready', author: link.author, text: link.text, commentBait: link.bait, categoryBy: 'lila', ...(link.cover ? { imageUrl: `${mediaUrl}/media/qa/${link.cover}.png` } : {}), ...(link.category ? { categoryId: idOf.get(link.category) } : {}) },
  }));
  await MessageModel.insertMany([...words, ...links].map((message, index) => ({ ...message, chatId: chat._id, seq: index + 1, clientKey: `qa-links-${String(chat._id)}-${index}`, kind: 'text' })));
}

export async function seedLinkChats(ids: { jose: { _id: Types.ObjectId }; space: { _id: Types.ObjectId } }, where: { mediaRoot: string; mediaUrl: string }): Promise<void> {
  await drawCovers(where.mediaRoot);
  const me = ids.jose._id;
  const [wilson, aracely, nelly] = await UserModel.create([{ phone: '900000021', name: WILSON.name }, { phone: '900000022', name: LONG_NAME.name }, { phone: '900000023', name: MANY_UNREAD.name }]);
  await WorkspaceMemberModel.create({ workspaceId: ids.space._id, userId: wilson!._id, phone: '900000021', role: 'member', status: 'active' });
  await fillChat(IA, [me], where.mediaUrl, { kind: 'notas', name: IA.name });
  await fillChat(WILSON, [me, wilson!._id], where.mediaUrl, { kind: 'direct' });
  await fillChat(LONG_NAME, [me, aracely!._id], where.mediaUrl, { kind: 'direct' });
  await fillChat(MANY_UNREAD, [me, nelly!._id], where.mediaUrl, { kind: 'direct' });
  await fillChat(CHANNEL, [me, wilson!._id], where.mediaUrl, { kind: 'group', name: CHANNEL.name, workspaceId: ids.space._id, channel: { visibility: 'private' } });
}
