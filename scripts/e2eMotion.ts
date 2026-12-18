/**
 * The local E2E of what moves live in a chat (José 17/12): someone writing, a card whose m³ bar and tanks change, and a
 * wait long enough to count seconds. Doors of the harness's hook (`e2e-dali.ts`), all in #cotizaciones-qa:
 *
 *   /motion/typing?who=rosa,marco&on=1   Rosa (and Marco) write there, as from their phones; `on=0` stops
 *   /motion/card?m3=5&t1=0.8&t2=0.4      Dali posts the card the first time, then edits it with these values; `&pin=1` pins it;
 *                                         `&new=1` posts another one (it fills on appearing, José 18/12)
 *   /motion/photos?n=8&dims=0             Rosa posts n photos; without their size the bubble grows when the picture arrives,
 *                                         which this stub sends 1.5 s late (as a slow phone network does), like a site's photos
 *
 * `E2E_LILA_DELAY_MS=25000` makes Lila answer /lila that late (`e2eVoice.ts`). Nobody here is real.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { io, type Socket } from 'socket.io-client';
import { readFileSync } from 'node:fs';
import { ChatModel } from '../server/src/chatModels.js';

type Person = { _id: import('mongoose').Types.ObjectId };
type Context = { api: string; token: string; quotesChatId: string; people: Record<string, Person>; photosDir: string };
type Call = (urlPath: string, init: { method?: string; body?: unknown; auth: string }) => Promise<unknown>;

let context: Context | null = null;
const sockets = new Map<string, Socket>();
const beats = new Map<string, ReturnType<typeof setInterval>>();
let cardId: string | null = null;
/** A writer says so again before the 6 s the apps wait without a key. */
const BEAT_MS = 3000;

export function setMotionContext(next: Context): void {
  context = next;
}

async function socketOf(name: string): Promise<Socket> {
  const open = sockets.get(name);
  if (open) return open;
  const { signSession } = await import('../server/src/sessions.js');
  const person = context!.people[name]!;
  // A writer must be in the channel: the server only passes a member's typing.
  await ChatModel.updateOne({ _id: context!.quotesChatId, 'members.userId': { $ne: person._id } }, { $push: { members: { userId: person._id, role: 'member' } } });
  const token = signSession({ userId: String(person._id), deviceId: `d-${String(person._id)}`, email: 'qa@example.com' });
  const socket = io(context!.api.replace(/\/api$/, ''), { auth: { token }, transports: ['websocket'] });
  sockets.set(name, socket);
  await new Promise<void>((resolve) => socket.once('connect', () => resolve()));
  return socket;
}

async function typing(names: string[], on: boolean): Promise<void> {
  for (const name of names) {
    const socket = await socketOf(name);
    clearInterval(beats.get(name));
    beats.delete(name);
    const say = () => socket.emit('typing', { chatId: context!.quotesChatId, on });
    say();
    if (on) beats.set(name, setInterval(say, BEAT_MS));
  }
}

function cardOf(search: URLSearchParams) {
  const m3 = Number(search.get('m3') ?? 5);
  const tank = (name: string, level: number) => ({ name, value: `${Math.round(level * 100)} %`, level, tone: level < 0.25 ? 'error' : 'info', min: 0.2 });
  return {
    title: 'Pedido QA · MAC-2',
    blocks: [
      { type: 'progress', label: 'm³ despachados', value: m3, max: 20, tone: 'info' },
      { type: 'tank', items: [tank('Tanque 1', Number(search.get('t1') ?? 0.8)), tank('Tanque 2', Number(search.get('t2') ?? 0.4))] },
    ],
  };
}

async function card(search: URLSearchParams, call: Call): Promise<unknown> {
  const body = { card: cardOf(search), ...(search.get('pin') === '1' ? { pin: true } : {}) };
  if (search.get('new') === '1') cardId = null;
  if (cardId) return call(`/bots/messages/${cardId}`, { method: 'PATCH', body, auth: context!.token });
  const answer = (await call('/bots/messages', { body: { card: body.card, channel_id: context!.quotesChatId, idempotency_key: `qa-motion-${Date.now()}` }, auth: context!.token })) as { message: { id: string } };
  cardId = answer.message.id;
  if (body.pin) await call(`/bots/messages/${cardId}`, { method: 'PATCH', body: { pin: { hours: 72 } }, auth: context!.token });
  return answer;
}

const PHOTOS = [{ file: 'foto-alta.jpg', width: 1200, height: 1600 }, { file: 'foto-ancha.jpg', width: 1600, height: 1200 }] as const;
const PHOTO_LATE_MS = 1500;
let photosSent = 0;

async function photos(search: URLSearchParams): Promise<unknown> {
  const { sendMessage } = await import('../server/src/chatService.js');
  const who = context!.people[search.get('who') ?? 'rosa']!;
  await socketOf(search.get('who') ?? 'rosa');
  const withSize = search.get('dims') === '1';
  for (let index = 0; index < Number(search.get('n') ?? 8); index += 1) {
    const photo = PHOTOS[index % PHOTOS.length]!;
    photosSent += 1;
    await sendMessage({ chatId: context!.quotesChatId, senderId: who._id, clientKey: `qa-photo-${photosSent}`, body: `Foto ${photosSent} de la obra`, media: { mediaId: `qa-photo-${photosSent}`, url: `/media/qa/${photo.file}?n=${photosSent}`, mime: 'image/jpeg', ...(withSize ? { width: photo.width, height: photo.height } : {}) } });
  }
  return { sent: photosSent };
}

/** The photos themselves, late. */
function servePhoto(pathname: string, res: ServerResponse): boolean {
  const photo = PHOTOS.find((one) => pathname === `/media/qa/${one.file}`);
  if (!photo) return false;
  const bytes = readFileSync(`${context!.photosDir}/${photo.file}`);
  setTimeout(() => res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' }).end(bytes), PHOTO_LATE_MS);
  return true;
}

/** True when it answered. */
export function motionDoor(req: IncomingMessage, res: ServerResponse, call: Call): boolean {
  const asked = new URL(req.url ?? '/', 'http://stub');
  if (!context) return false;
  if (servePhoto(asked.pathname, res)) return true;
  if (!asked.pathname.startsWith('/motion/')) return false;
  const done = (work: Promise<unknown>) => void work.then((answer) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer ?? {})), (error: unknown) => res.writeHead(502).end(String(error)));
  if (asked.pathname === '/motion/typing') done(typing((asked.searchParams.get('who') ?? 'rosa').split(','), asked.searchParams.get('on') !== '0'));
  else if (asked.pathname === '/motion/card') done(card(asked.searchParams, call));
  else if (asked.pathname === '/motion/photos') done(photos(asked.searchParams));
  else res.writeHead(404).end();
  return true;
}
