import type { Request, Response } from 'express';

/**
 * The trace of a slow opening of the web (José 17/12: 40 s to show the chats on his phone, and nothing said
 * where). One line in the log: the user's last 6 characters and the times, never a name, a message or a device.
 */
const KNOWN_MARKS = new Set(['renewal-asked', 'renewal-ok', 'renewal-failed', 'base-disk', 'base-memory', 'socket', 'list-fetched', 'list-failed', 'list-saved', 'rows', 'hidden', 'visible']);
const MAX_MS = 10 * 60_000;

/** Only the known marks with a sane time; anything else is dropped. PURE. */
export function bootTraceLine(userId: string, body: unknown): string | null {
  const raw = (body as { marks?: unknown; standalone?: unknown } | null)?.marks;
  if (!raw || typeof raw !== 'object') return null;
  const marks = Object.entries(raw as Record<string, unknown>)
    .filter(([name, at]) => KNOWN_MARKS.has(name) && typeof at === 'number' && Number.isFinite(at) && at >= 0 && at <= MAX_MS)
    .map(([name, at]) => `${name}:${Math.round(at as number)}`);
  if (!marks.length) return null;
  const installed = (body as { standalone?: unknown }).standalone === true ? 1 : 0;
  return `[web-boot] user=…${userId.slice(-6)} pwa=${installed} ${marks.join(' ')}`;
}

export function postBootTrace(req: Request, res: Response): void {
  const line = bootTraceLine(String(req.session!.userId), req.body);
  if (line) console.info(line);
  res.status(204).end();
}
