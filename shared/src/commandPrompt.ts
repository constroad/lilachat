import type { CommandGroup, EphemeralAnswer } from './botCommands.js';
import { ephemeralLabel } from './ephemeralStack.js';

/**
 * Around the «/» of a chat (José 16/12/2026, prototype `comandos`): the card
 * over the bar once a command is chosen, and who signs an answer
 * that only I see. PURE.
 */
import { isAssistantCommand } from './talkWithLila.js';

/** What Lila can be asked from a channel, one tap away. */
export const LILA_QUESTIONS: readonly string[] = ['¿Qué sale hoy?', '¿Cómo están los tanques?', 'Resume este canal'];

/** «/lila ¿qué…» → `lila`; null while the name is still being written (that is the list's, `slashQuery`). */
export function writtenCommand(input: string): string | null {
  return /^\/([a-zA-Z][a-zA-Z0-9_-]*)\s/.exec(input)?.[1]?.toLowerCase() ?? null;
}

export type CommandPrompt = { command: string; title: string; line: string; questions: readonly string[] };

/** Null for a command that needs nothing more: there is nothing to say about it. */
export function commandPromptOf(groups: readonly CommandGroup[], command: string | null): CommandPrompt | null {
  const all = groups.flatMap((group) => group.commands);
  const entry = command ? (all.find((one) => one.command === command) ?? (command === 'obrix' ? all.find((one) => one.command === 'lila') : undefined)) : undefined;
  if (!entry) return null;
  if (isAssistantCommand(entry.command)) return { command: command === 'obrix' ? 'obrix' : entry.command, title: 'Obrix', line: 'Pregunta lo que quieras · solo tú lo ves', questions: LILA_QUESTIONS };
  return entry.usageHint ? { command: entry.command, title: entry.description, line: `Ejemplo: /${entry.command} ${entry.usageHint}`, questions: [] } : null;
}

/** «/obrix algo»: something is being asked, so the card only says how to send it (José 18/12, prototype «Panel de /obrix»). */
export const isAsking = (input: string): boolean => /^\/\S+\s+\S/.test(input);

export function promptWhileAsking(prompt: CommandPrompt | null, asking: boolean): CommandPrompt | null {
  return prompt && asking && isAssistantCommand(prompt.command) ? { ...prompt, line: 'Envía con la flecha · solo tú lo ves', questions: [] } : prompt;
}

export function answerTitleOf(answer: EphemeralAnswer): { name: string; asked: string; isLila: boolean } {
  const isLila = isAssistantCommand(answer.command) && !answer.action;
  return isLila ? { name: 'Obrix', asked: '', isLila } : { name: answer.appName, asked: ephemeralLabel(answer), isLila };
}
