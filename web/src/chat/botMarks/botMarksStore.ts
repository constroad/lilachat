import type { BotMarks } from '@lilachat/shared';

/**
 * `msg.botMarks` (José 25/12): a bot set or cleared its status mark on a message («Registrado en Portal»). The frame
 * reaches the local base through here (`useSincronizacion`), and the bubble redraws from it. null takes them away.
 */
export type BotMarksChange = { chatId: string; seq: number; botMarks: BotMarks | null };

const listeners = new Set<(change: BotMarksChange) => void>();

const isMarkMap = (raw: unknown): raw is BotMarks => Boolean(raw) && typeof raw === 'object' && !Array.isArray(raw);

export function receiveBotMarks(raw: { chatId?: unknown; seq?: unknown; botMarks?: unknown }): void {
  if (typeof raw.chatId !== 'string' || typeof raw.seq !== 'number') return;
  if (raw.botMarks !== null && !isMarkMap(raw.botMarks)) return;
  const change: BotMarksChange = { chatId: raw.chatId, seq: raw.seq, botMarks: raw.botMarks };
  listeners.forEach((listener) => listener(change));
}

export function subscribeBotMarks(listener: (change: BotMarksChange) => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
