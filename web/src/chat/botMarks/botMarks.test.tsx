import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BotMark } from '@lilachat/shared';
import { BotMarkPillsWeb } from './BotMarkPillsWeb';
import { receiveBotMarks, subscribeBotMarks } from './botMarksStore';

/** José 25/12: under a voucher of #flujo-caja, whether Portal has it. */
const BOT = 'bot1';
const mark = (over: Partial<BotMark> = {}): BotMark => ({ botId: BOT, key: 'portal-record', status: 'ok', label: 'Registrado en Portal · S/ 120.00', at: '2026-12-25T10:00:00.000Z', ...over });

afterEach(() => vi.restoreAllMocks());

describe('the pill under the bubble', () => {
  it('a mark with a link is a link that opens in a new tab, in the success tone', () => {
    render(<BotMarkPillsWeb seq={4} marks={{ [`${BOT}:portal-record`]: mark({ url: 'https://portal.constroad.com/caja/77' }) }} mine={false} />);
    const pill = screen.getByTestId(`marca-bot-4-${BOT}:portal-record`);
    expect(pill.tagName).toBe('A');
    expect(pill.getAttribute('href')).toBe('https://portal.constroad.com/caja/77');
    expect(pill.getAttribute('target')).toBe('_blank');
    expect(pill.getAttribute('rel')).toContain('noopener');
    expect(pill.className).toContain('text-en-linea');
    expect(pill.textContent).toContain('Registrado en Portal · S/ 120.00');
  });

  it('without a link it is only read; pending warns and removed is neutral', () => {
    render(<BotMarkPillsWeb seq={4} marks={{ a: mark({ key: 'a', status: 'pending', label: 'Sin registrar' }), b: mark({ key: 'b', status: 'removed', label: 'Borrado en Portal', at: '2026-12-25T11:00:00.000Z' }) }} mine />);
    const pending = screen.getByTestId(`marca-bot-4-${BOT}:a`);
    expect(pending.tagName).toBe('SPAN');
    expect(pending.className).toContain('text-warning');
    expect(screen.getByTestId(`marca-bot-4-${BOT}:b`).className).toContain('text-on-surface-variant');
    expect(screen.getByText('Sin registrar')).toBeTruthy();
  });

  it('draws nothing without marks, or with a broken one', () => {
    const { container } = render(<BotMarkPillsWeb seq={4} marks={undefined} mine={false} />);
    render(<BotMarkPillsWeb seq={5} marks={{ a: { key: 'a' } as unknown as BotMark }} mine={false} />);
    expect(container.innerHTML).toBe('');
    expect(screen.queryByTestId(/marca-bot-5/)).toBeNull();
  });
});

describe('the live frame', () => {
  it('passes a valid frame on, the null that takes them away too, and ignores a broken one', () => {
    const listener = vi.fn();
    const stop = subscribeBotMarks(listener);
    receiveBotMarks({ chatId: 'c1', seq: 4, botMarks: { a: mark() } });
    receiveBotMarks({ chatId: 'c1', seq: 4, botMarks: null });
    receiveBotMarks({ chatId: 'c1', seq: 'x' });
    stop();
    receiveBotMarks({ chatId: 'c1', seq: 5, botMarks: null });
    expect(listener.mock.calls.map(([change]) => change)).toEqual([{ chatId: 'c1', seq: 4, botMarks: { a: mark() } }, { chatId: 'c1', seq: 4, botMarks: null }]);
  });
});
