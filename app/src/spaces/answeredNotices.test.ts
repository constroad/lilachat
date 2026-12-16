import { describe, expect, it } from 'vitest';
import { answeredNotices } from './answeredNotices';

const SPACE = '6adccc2c5a210fa4025f6b5d';
const OTHER = '6adccc2c5a210fa4025f6b5e';
const notice = (identifier: string, data?: Record<string, unknown>) => ({ request: { identifier, content: { data } } });

describe('answeredNotices', () => {
  it('takes the ones of the answered spaces, drawn by the app or by Android, and no other', () => {
    const byAndroid = `expo-notifications://foreign_notifications?tag=${encodeURIComponent(`solicitud:${SPACE}`)}&id=0`;
    const shown = [notice('a', { tipo: 'solicitud', workspaceId: SPACE }), notice(byAndroid), notice('b', { tipo: 'solicitud', workspaceId: OTHER }), notice('c', { chatId: SPACE }), notice('bad%')];
    expect(answeredNotices(shown, [SPACE])).toEqual(['a', byAndroid]);
    expect(answeredNotices(shown, [])).toEqual([]);
  });
});
