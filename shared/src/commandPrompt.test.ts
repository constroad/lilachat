import { describe, expect, it } from 'vitest';
import type { CommandGroup, EphemeralAnswer } from './botCommands.js';
import { answerTitleOf, commandPromptOf, isAsking, promptWhileAsking, LILA_QUESTIONS, writtenCommand } from './commandPrompt.js';

const groups: CommandGroup[] = [{ appId: 'a1', appName: 'Inframaq', commands: [
  { command: 'lila', description: 'Pregúntale por pedidos, tanques o material' },
  { command: 'clima', description: 'Clima de la planta', usageHint: '[mañana]' },
  { command: 'tanques', description: 'Nivel de los tanques' },
] }];

describe('writtenCommand: the command already chosen, while its text is being written', () => {
  it.each([
    ['/lila ', 'lila'],
    ['/lila ¿Qué sale hoy?', 'lila'],
    ['/LILA hola', 'lila'],
    ['/lila', null],
    ['/', null],
    ['', null],
    ['hola /lila ', null],
  ])('«%s» → %s', (text, command) => {
    expect(writtenCommand(text)).toBe(command);
  });
});

describe('commandPromptOf: the card over the bar for that command', () => {
  it('Lila invites to ask and offers questions', () => {
    expect(commandPromptOf(groups, 'lila')).toEqual({ command: 'lila', title: 'Obrix', line: 'Pregunta lo que quieras · solo tú lo ves', questions: LILA_QUESTIONS });
    // José 18/12: `/obrix` on an app that only declares `/lila` gets the same card, and writes `/obrix`.
    expect(commandPromptOf(groups, 'obrix')).toMatchObject({ command: 'obrix', title: 'Obrix' });
  });

  it('a command that takes a text shows how it is written', () => {
    expect(commandPromptOf(groups, 'clima')).toEqual({ command: 'clima', title: 'Clima de la planta', line: 'Ejemplo: /clima [mañana]', questions: [] });
  });

  it('one that needs nothing more, one no app has, or none: no card', () => {
    expect(commandPromptOf(groups, 'tanques')).toBeNull();
    expect(commandPromptOf(groups, 'otro')).toBeNull();
    expect(commandPromptOf(groups, null)).toBeNull();
  });
});

describe('answerTitleOf: who answers', () => {
  const answer = (command: string, action?: string): EphemeralAnswer => ({ commandId: 'c', appName: 'Inframaq', command, state: 'answered', ...(action ? { action } : {}) });

  it('Lila signs her own answers; the rest, their app and what was asked', () => {
    expect(answerTitleOf(answer('lila'))).toEqual({ name: 'Obrix', asked: '', isLila: true });
    expect(answerTitleOf(answer('obrix'))).toEqual({ name: 'Obrix', asked: '', isLila: true });
    expect(answerTitleOf(answer('tanques'))).toEqual({ name: 'Inframaq', asked: '/tanques', isLila: false });
    expect(answerTitleOf(answer('', 'Cubicar'))).toEqual({ name: 'Inframaq', asked: 'Cubicar', isLila: false });
  });
});

describe('promptWhileAsking (José 18/12)', () => {
  it('once something is asked after /obrix, the card only says how to send it', () => {
    const prompt = { command: 'obrix', title: 'Obrix', line: 'Pregunta lo que quieras · solo tú lo ves', questions: ['¿Qué sale hoy?'] };
    expect(isAsking('/obrix ')).toBe(false);
    expect(isAsking('/obrix hola')).toBe(true);
    expect(promptWhileAsking(prompt, true)).toEqual({ ...prompt, line: 'Envía con la flecha · solo tú lo ves', questions: [] });
    expect(promptWhileAsking(prompt, false)).toBe(prompt);
  });
});
