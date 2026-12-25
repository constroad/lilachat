import type { CardTone } from './bots.js';

/**
 * A bot's status mark on ANY message of a chat it is in (José 25/12): in #flujo-caja Lila registers each bank
 * voucher in Portal and the photo says «Registrado en Portal», «Sin registrar» or «Borrado en Portal». Each bot
 * has its own keys: the message keeps them in `botMarks`, by `<botId>:<key>`. PURE: the server validates with
 * this, and the APK and the web draw the pill with `botMarkPills`.
 */
export const BOT_MARK_STATUSES = ['ok', 'pending', 'removed', 'error'] as const;
export type BotMarkStatus = (typeof BOT_MARK_STATUSES)[number];
export const BOT_MARK_LIMITS = { key: 40, label: 80, url: 500, /** Slots of all bots on one message. */ perMessage: 8 } as const;
/** The socket frame `{ chatId, seq, botMarks }`: the message's whole map, or null when none is left. */
export const BOT_MARKS_EVENT = 'msg.botMarks';

/** What a bot asks (`PUT /api/bots/messages/:chatId/:seq/mark`). */
export type BotMarkInput = { key: string; status: BotMarkStatus; label: string; url?: string };
/** What the message keeps. */
export type BotMark = BotMarkInput & { botId: string; at: string };
export type BotMarks = Record<string, BotMark>;
type Invalid = { ok: false; message: string };

// No dot nor dollar (a Mongo path) and no colon (the slot's separator).
const MARK_KEY = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;
// Only our hosts: the pill opens it with one tap. No user, no port, nothing glued after the domain.
const CONSTROAD_URL = /^https:\/\/(?:[a-z0-9-]+\.)*constroad\.com(?:[/?#][^\s]*)?$/i;

export const botMarkSlot = (botId: string, key: string): string => `${botId}:${key}`;

/** A mark's key, from the body or from `?key=`. */
export function botMarkKeyOf(raw: unknown): { ok: true; key: string } | Invalid {
  const key = typeof raw === 'string' ? raw.trim() : '';
  if (!key || key.length > BOT_MARK_LIMITS.key || !MARK_KEY.test(key)) return { ok: false, message: `key: letras, números, - o _, hasta ${BOT_MARK_LIMITS.key}.` };
  return { ok: true, key };
}

const isStatus = (raw: unknown): raw is BotMarkStatus => BOT_MARK_STATUSES.includes(raw as BotMarkStatus);
const oneLine = (raw: string) => raw.replace(/\s+/g, ' ').trim();
export const isConstroadUrl = (raw: unknown): raw is string => typeof raw === 'string' && raw.length <= BOT_MARK_LIMITS.url && CONSTROAD_URL.test(raw);

function labelOf(raw: unknown): { ok: true; label: string } | Invalid {
  const label = typeof raw === 'string' ? oneLine(raw) : '';
  if (!label || label.length > BOT_MARK_LIMITS.label) return { ok: false, message: `label: un texto de 1 a ${BOT_MARK_LIMITS.label} caracteres.` };
  return { ok: true, label };
}

export function validateBotMark(raw: unknown): { ok: true; mark: BotMarkInput } | Invalid {
  const body = (raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null) as Record<string, unknown> | null;
  if (!body) return { ok: false, message: 'Manda key, status y label.' };
  const key = botMarkKeyOf(body.key);
  if (!key.ok) return key;
  if (!isStatus(body.status)) return { ok: false, message: `status: ${BOT_MARK_STATUSES.join(', ')}.` };
  const label = labelOf(body.label);
  if (!label.ok) return label;
  if (body.url !== undefined && !isConstroadUrl(body.url)) return { ok: false, message: 'url: un enlace https de constroad.com.' };
  return { ok: true, mark: { key: key.key, status: body.status, label: label.label, ...(body.url !== undefined ? { url: body.url as string } : {}) } };
}

/** The same mark again (a retry): nothing to write nor to tell. */
export function sameBotMark(a: BotMarkInput, b: BotMarkInput | undefined): boolean {
  return Boolean(b) && a.status === b!.status && a.label === b!.label && (a.url ?? '') === (b!.url ?? '');
}

function markOf(raw: unknown): BotMark | null {
  const one = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof BotMark, unknown>>;
  if (typeof one.botId !== 'string' || typeof one.at !== 'string' || !botMarkKeyOf(one.key).ok || !isStatus(one.status)) return null;
  const label = labelOf(one.label);
  if (!label.ok) return null;
  return { botId: one.botId, key: one.key as string, status: one.status, label: label.label, at: one.at, ...(isConstroadUrl(one.url) ? { url: one.url } : {}) };
}

/** A message's marks as the wire brought them: the valid ones, oldest first, never more than the cap. */
export function botMarksOf(raw: unknown): BotMark[] {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return [];
  const marks = Object.values(raw).map(markOf).filter((one): one is BotMark => one !== null);
  // ISO times sort as plain strings: no collator (Hermes builds one per `localeCompare`).
  return marks.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0)).slice(0, BOT_MARK_LIMITS.perMessage);
}

/** Its tone among the cards' (theme colors, never a hex). */
const TONE: Record<BotMarkStatus, CardTone> = { ok: 'ok', pending: 'warn', removed: 'neutral', error: 'error' };
export type BotMarkIcon = 'check' | 'clock' | 'removed' | 'alert';
const ICON: Record<BotMarkStatus, BotMarkIcon> = { ok: 'check', pending: 'clock', removed: 'removed', error: 'alert' };

export type BotMarkPill = { id: string; status: BotMarkStatus; tone: CardTone; icon: BotMarkIcon; label: string; url?: string; a11y: string };

/** The pills under a bubble, photo, file or text alike. */
export function botMarkPills(raw: unknown): BotMarkPill[] {
  return botMarksOf(raw).map((mark) => ({
    id: botMarkSlot(mark.botId, mark.key),
    status: mark.status,
    tone: TONE[mark.status],
    icon: ICON[mark.status],
    label: mark.label,
    ...(mark.url ? { url: mark.url } : {}),
    a11y: mark.url ? `${mark.label}. Abrir` : mark.label,
  }));
}
