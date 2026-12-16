import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandOutcome, EphemeralAnswer } from './botCommands.js';
import { PENDING_GIVE_UP_MS, WRITE_GIVE_UP_MS } from './botCommands.js';
import { answersAfterSubmit, clearAnswerTimers, openedFormAfter, refreshedForm, syncAnswerTimers, type AnswerTimers } from './appAnswerSteps.js';

const form = { responseType: 'form', form: { id: 'f2', title: 'Código', schema: { type: 'object', properties: {} } } } as unknown as NonNullable<EphemeralAnswer['response']>;
const asked: EphemeralAnswer = { commandId: 'c1', appName: 'Portal', command: '', action: 'Registrar pago', avatarUrl: 'logo.png', context: { title: 'Voucher', fields: [] }, state: 'form', response: form };

describe('after sending a form', () => {
  it('answered: the answer takes its place, with the action and the card it came from', () => {
    const list = answersAfterSubmit([asked], asked, { done: true, answer: { commandId: 'c1', appName: 'Portal', command: '', state: 'answered' } });
    expect(list).toMatchObject([{ state: 'answered', action: 'Registrar pago', context: { title: 'Voucher' } }]);
  });

  it('answered with nothing to show, it goes away; waiting, it stays marked; refused, it stays as it was', () => {
    expect(answersAfterSubmit([asked], asked, { done: true, answer: null })).toEqual([]);
    expect(answersAfterSubmit([asked], asked, { done: false, errors: {}, waiting: true })).toMatchObject([{ waiting: true }]);
    expect(answersAfterSubmit([asked], asked, { done: false, errors: { nivel: 'Falta' } })).toEqual([asked]);
  });

  it('the next form opens by itself; any other answer opens none', () => {
    expect(openedFormAfter({ done: true, answer: { ...asked, commandId: 'c9' } })).toBe('c9');
    expect(openedFormAfter({ done: true, answer: null })).toBeNull();
  });
});

describe('refreshedForm', () => {
  const outcome = { commandId: 'c1', appId: 'a', appName: 'Portal', outcome: 'form', response: form } as CommandOutcome;
  it('the new form keeps the action and the logo; an answer that is no form changes nothing', () => {
    expect(refreshedForm(asked, outcome)).toMatchObject({ state: 'form', action: 'Registrar pago', avatarUrl: 'logo.png' });
    expect(refreshedForm(asked, { ...outcome, outcome: 'pending' })).toBeNull();
  });
});

describe('syncAnswerTimers: «working…» never stays forever (pending 103)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const setup = (first: EphemeralAnswer[]) => {
    const timers: AnswerTimers = new Map();
    const state = { list: first };
    const sync = () => syncAnswerTimers(timers, state.list, (change) => { state.list = change(state.list); });
    sync();
    return { timers, state, sync };
  };

  it('an app that does not answer is given up once; one still being sent has no clock', () => {
    const { timers, state } = setup([{ ...asked, commandId: 'p', state: 'pending' }, { ...asked, commandId: 'sending-1', state: 'pending' }]);
    expect(timers.size).toBe(1);
    vi.advanceTimersByTime(PENDING_GIVE_UP_MS);
    expect(state.list.map((entry) => entry.state)).toEqual(['failed', 'pending']);
  });

  it('a form refused before its time loses its clock, and sent again gets a fresh one', () => {
    const { timers, state, sync } = setup([{ ...asked, waiting: true }]);
    vi.advanceTimersByTime(WRITE_GIVE_UP_MS - 1);
    state.list = [asked];
    sync();
    expect(timers.size).toBe(0);
    state.list = [{ ...asked, waiting: true }];
    sync();
    vi.advanceTimersByTime(WRITE_GIVE_UP_MS - 1);
    expect(state.list[0]!.state).toBe('form');
    clearAnswerTimers(timers);
    vi.advanceTimersByTime(WRITE_GIVE_UP_MS);
    expect(state.list[0]!.state).toBe('form');
  });
});
