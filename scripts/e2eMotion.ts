/**
 * The local E2E of what moves live in a chat (José 17/12): someone writing, a card whose m³ bar and tanks change, and a
 * wait long enough to count seconds. Doors of the harness's hook (`e2e-dali.ts`), all in #cotizaciones-qa:
 *
 *   /motion/typing?who=rosa,marco&on=1   Rosa (and Marco) write there, as from their phones; `on=0` stops
 *   /motion/card?m3=5&t1=0.8&t2=0.4      Dali posts the card the first time, then edits it with these values
 *
 * `E2E_LILA_DELAY_MS=25000` makes Lila answer /lila that late (`e2eVoice.ts`). Nobody here is real.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { io, type Socket } from 'socket.io-client';
import { ChatModel } from '../server/src/chatModels.js';

type Person = { _id: import('mongoose').Types.ObjectId };
type Context = { api: string; token: string; quotesChatId: string; people: Record<string, Person> };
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
  const body = { card: cardOf(search) };
  if (cardId) return call(`/bots/messages/${cardId}`, { method: 'PATCH', body, auth: context!.token });
  const answer = (await call('/bots/messages', { body: { ...body, channel_id: context!.quotesChatId, idempotency_key: `qa-motion-${Date.now()}` }, auth: context!.token })) as { message: { id: string } };
  cardId = answer.message.id;
  return answer;
}

/** True when it answered. */
export function motionDoor(req: IncomingMessage, res: ServerResponse, call: Call): boolean {
  const asked = new URL(req.url ?? '/', 'http://stub');
  if (!asked.pathname.startsWith('/motion/') || !context) return false;
  const done = (work: Promise<unknown>) => void work.then((answer) => res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(answer ?? {})), (error: unknown) => res.writeHead(502).end(String(error)));
  if (asked.pathname === '/motion/typing') done(typing((asked.searchParams.get('who') ?? 'rosa').split(','), asked.searchParams.get('on') !== '0'));
  else if (asked.pathname === '/motion/card') done(card(asked.searchParams, call));
  else res.writeHead(404).end();
  return true;
}
