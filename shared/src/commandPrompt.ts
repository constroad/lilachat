import type { CommandGroup, EphemeralAnswer } from './botCommands.js';
import { ephemeralLabel } from './ephemeralStack.js';

/**
 * Around the «/» of a chat (José 16/12/2026, prototype `comandos`): the card
 * over the bar once a command is chosen, and who signs an answer
 * that only I see. PURE.
 */
const LILA_COMMAND = 'lila';

/** What Lila can be asked from a channel, one tap away. */
export const LILA_QUESTIONS: readonly string[] = ['¿Qué sale hoy?', '¿Cómo están los tanques?', 'Resume este canal'];

/** «/lila ¿qué…» → `lila`; null while the name is still being written (that is the list's, `slashQuery`). */
export function writtenCommand(input: string): string | null {
  return /^\/([a-zA-Z][a-zA-Z0-9_-]*)\s/.exec(input)?.[1]?.toLowerCase() ?? null;
}

export type CommandPrompt = { command: string; title: string; line: string; questions: readonly string[] };

/** Null for a command that needs nothing more: there is nothing to say about it. */
export function commandPromptOf(groups: readonly CommandGroup[], command: string | null): CommandPrompt | null {
  const entry = command ? groups.flatMap((group) => group.commands).find((one) => one.command === command) : undefined;
  if (!entry) return null;
  if (entry.command === LILA_COMMAND) return { command: entry.command, title: 'Pregúntale a Lila', line: 'Responde solo para ti', questions: LILA_QUESTIONS };
  return entry.usageHint ? { command: entry.command, title: entry.description, line: `Ejemplo: /${entry.command} ${entry.usageHint}`, questions: [] } : null;
}

export function answerTitleOf(answer: EphemeralAnswer): { name: string; asked: string; isLila: boolean } {
  const isLila = answer.command === LILA_COMMAND && !answer.action;
  return isLila ? { name: 'Lila', asked: '', isLila } : { name: answer.appName, asked: ephemeralLabel(answer), isLila };
}
