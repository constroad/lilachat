import { describe, expect, it } from 'vitest';
import { BOT_MARK_LIMITS, botMarkKeyOf, botMarkPills, botMarkSlot, botMarksOf, sameBotMark, validateBotMark, type BotMark } from './botMarks.js';

/** José 25/12: a bot marks a voucher «Registrado en Portal», «Sin registrar» or «Borrado en Portal». */
const BOT = '6760b1c2d3e4f5a6b7c8d9e0';
const mark = (over: Partial<BotMark> = {}): BotMark => ({ botId: BOT, key: 'portal-record', status: 'ok', label: 'Registrado en Portal · S/ 120.00', at: '2026-12-25T10:00:00.000Z', ...over });

describe('validateBotMark', () => {
  it('takes a key, a status, a label and a Constroad https link', () => {
    const valid = validateBotMark({ key: 'portal-record', status: 'ok', label: '  Registrado en Portal  ', url: 'https://portal.constroad.com/admin/caja/123' });
    expect(valid).toEqual({ ok: true, mark: { key: 'portal-record', status: 'ok', label: 'Registrado en Portal', url: 'https://portal.constroad.com/admin/caja/123' } });
  });

  it('leaves the link out when it is not sent, and folds the label to one line', () => {
    expect(validateBotMark({ key: 'k', status: 'pending', label: 'Sin\n  registrar' })).toEqual({ ok: true, mark: { key: 'k', status: 'pending', label: 'Sin registrar' } });
  });

  it.each([
    ['no body', null],
    ['a key with a dot (a Mongo path)', { key: 'portal.record', status: 'ok', label: 'x' }],
    ['a key with a colon', { key: 'a:b', status: 'ok', label: 'x' }],
    ['a key too long', { key: 'k'.repeat(BOT_MARK_LIMITS.key + 1), status: 'ok', label: 'x' }],
    ['an unknown status', { key: 'k', status: 'done', label: 'x' }],
    ['an empty label', { key: 'k', status: 'ok', label: '   ' }],
    ['a label too long', { key: 'k', status: 'ok', label: 'x'.repeat(BOT_MARK_LIMITS.label + 1) }],
    ['an http link', { key: 'k', status: 'ok', label: 'x', url: 'http://portal.constroad.com/a' }],
    ['a foreign host', { key: 'k', status: 'ok', label: 'x', url: 'https://evil.com/constroad.com' }],
    ['a host that only starts like ours', { key: 'k', status: 'ok', label: 'x', url: 'https://constroad.com.evil.com/a' }],
    ['credentials in the link', { key: 'k', status: 'ok', label: 'x', url: 'https://evil.com@constroad.com/a' }],
    ['a link that is not text', { key: 'k', status: 'ok', label: 'x', url: 42 }],
  ])('refuses %s', (_case, raw) => {
    const valid = validateBotMark(raw);
    expect(valid.ok).toBe(false);
    if (!valid.ok) expect(valid.message.length).toBeGreaterThan(0);
  });

  it('accepts the bare domain and a query right after the host', () => {
    expect(validateBotMark({ key: 'k', status: 'removed', label: 'Borrado en Portal', url: 'https://constroad.com?x=1' }).ok).toBe(true);
  });
});

describe('the slot of a mark', () => {
  it('is the bot and its key: each bot has its own names', () => {
    expect(botMarkSlot(BOT, 'portal-record')).toBe(`${BOT}:portal-record`);
  });

  it('reads a key from a query, and refuses a bad one', () => {
    expect(botMarkKeyOf(' portal-record ')).toEqual({ ok: true, key: 'portal-record' });
    expect(botMarkKeyOf(['a', 'b']).ok).toBe(false);
    expect(botMarkKeyOf('').ok).toBe(false);
  });

  it('two marks are the same when status, label and link match, whatever their time', () => {
    expect(sameBotMark(mark(), mark({ at: '2026-12-26T00:00:00.000Z' }))).toBe(true);
    expect(sameBotMark(mark(), mark({ status: 'removed' }))).toBe(false);
    expect(sameBotMark(mark(), mark({ url: 'https://constroad.com/a' }))).toBe(false);
    expect(sameBotMark(mark(), undefined)).toBe(false);
  });
});

describe('botMarksOf: what a client draws from the wire', () => {
  it('keeps the valid ones, oldest first', () => {
    const later = mark({ key: 'b', at: '2026-12-25T11:00:00.000Z' });
    expect(botMarksOf({ [`${BOT}:b`]: later, [`${BOT}:portal-record`]: mark() }).map((one) => one.key)).toEqual(['portal-record', 'b']);
  });

  it('drops what is broken, and a link that is not ours', () => {
    const marks = botMarksOf({ a: { key: 'a' }, b: mark({ key: 'b', status: 'nope' as BotMark['status'] }), c: mark({ key: 'c', url: 'https://evil.com/' }) });
    expect(marks).toEqual([{ ...mark({ key: 'c' }) }]);
  });

  it('draws nothing from nothing', () => {
    expect(botMarksOf(undefined)).toEqual([]);
    expect(botMarksOf(null)).toEqual([]);
    expect(botMarksOf('x')).toEqual([]);
    expect(botMarksOf([mark()])).toEqual([]);
  });

  it('never draws more than the cap', () => {
    const many = Object.fromEntries(Array.from({ length: BOT_MARK_LIMITS.perMessage + 3 }, (_, index) => [`k${index}`, mark({ key: `k${index}` })]));
    expect(botMarksOf(many)).toHaveLength(BOT_MARK_LIMITS.perMessage);
  });
});

describe('botMarkPills: the pill under the bubble', () => {
  it('ok is success, pending is a warning, removed is neutral, error is an error', () => {
    const pills = botMarkPills({
      a: mark({ key: 'a', status: 'ok' }),
      b: mark({ key: 'b', status: 'pending', label: 'Sin registrar', at: '2026-12-25T10:01:00.000Z' }),
      c: mark({ key: 'c', status: 'removed', label: 'Borrado en Portal', at: '2026-12-25T10:02:00.000Z' }),
      d: mark({ key: 'd', status: 'error', label: 'No se pudo registrar', at: '2026-12-25T10:03:00.000Z' }),
    });
    expect(pills.map((pill) => [pill.tone, pill.icon])).toEqual([['ok', 'check'], ['warn', 'clock'], ['neutral', 'removed'], ['error', 'alert']]);
  });

  it('with a link it opens it, and says so to a screen reader', () => {
    const [pill] = botMarkPills({ a: mark({ url: 'https://portal.constroad.com/caja/1' }) });
    expect(pill).toMatchObject({ id: `${BOT}:portal-record`, label: 'Registrado en Portal · S/ 120.00', url: 'https://portal.constroad.com/caja/1', a11y: 'Registrado en Portal · S/ 120.00. Abrir' });
  });

  it('without a link it is only read', () => {
    const [pill] = botMarkPills({ a: mark({ status: 'pending', label: 'Sin registrar' }) });
    expect(pill!.url).toBeUndefined();
    expect(pill!.a11y).toBe('Sin registrar');
  });
});
