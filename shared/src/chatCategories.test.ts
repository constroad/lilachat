import { describe, expect, it } from 'vitest';
import { categoriesAllowedIn, categoriesOn, categoriesSettingHint, categoryActionAllowed, CATEGORY_ACTION_DENIED } from './chatCategories.js';

const notes = { kind: 'notas' as const };
const direct = { kind: 'direct' as const };
const channel = { kind: 'group' as const, channel: { visibility: 'public' } };
const plainGroup = { kind: 'group' as const };

describe('categoriesAllowedIn', () => {
  it('allows a notes chat, a 1:1 and a channel of a space', () => {
    expect(categoriesAllowedIn(notes)).toBe(true);
    expect(categoriesAllowedIn(direct)).toBe(true);
    expect(categoriesAllowedIn(channel)).toBe(true);
  });

  it('refuses a plain group and any secret chat (the server cannot read its links)', () => {
    expect(categoriesAllowedIn(plainGroup)).toBe(false);
    expect(categoriesAllowedIn({ ...direct, encrypted: true })).toBe(false);
    expect(categoriesAllowedIn({ ...channel, channel: null })).toBe(false);
  });
});

describe('categoriesOn', () => {
  it('is off by default', () => {
    expect(categoriesOn(undefined)).toBe(false);
    expect(categoriesOn(null)).toBe(false);
    expect(categoriesOn({ enabled: false })).toBe(false);
    expect(categoriesOn({ enabled: 'yes' })).toBe(false);
  });

  it('keeps IA Links on: its stored switch is the same field', () => {
    expect(categoriesOn({ enabled: true, categories: [{ name: 'Video, voz e imagen' }] })).toBe(true);
  });
});

describe('categoryActionAllowed', () => {
  it('lets the person do everything in a notes chat or a 1:1', () => {
    for (const chat of [notes, direct]) {
      for (const action of ['toggle', 'edit', 'assign'] as const) expect(categoryActionAllowed({ chat, role: 'member', action })).toBe(true);
    }
  });

  it('in a channel, admins configure and members only assign', () => {
    expect(categoryActionAllowed({ chat: channel, role: 'admin', action: 'toggle' })).toBe(true);
    expect(categoryActionAllowed({ chat: channel, role: 'admin', action: 'edit' })).toBe(true);
    expect(categoryActionAllowed({ chat: channel, role: 'member', action: 'toggle' })).toBe(false);
    expect(categoryActionAllowed({ chat: channel, role: 'member', action: 'edit' })).toBe(false);
    expect(categoryActionAllowed({ chat: channel, role: 'member', action: 'assign' })).toBe(true);
    expect(categoryActionAllowed({ chat: channel, role: undefined, action: 'assign' })).toBe(true);
  });

  it('refuses everything where categories do not exist', () => {
    expect(categoryActionAllowed({ chat: plainGroup, role: 'admin', action: 'assign' })).toBe(false);
    expect(categoryActionAllowed({ chat: { ...direct, encrypted: true }, role: 'admin', action: 'toggle' })).toBe(false);
  });

  it('has a reason for each refusal', () => {
    expect(CATEGORY_ACTION_DENIED.toggle).toMatch(/admins/);
    expect(CATEGORY_ACTION_DENIED.edit).toMatch(/admins/);
  });
});

describe('categoriesSettingHint', () => {
  it('says who decides', () => {
    expect(categoriesSettingHint({ canChange: false, justTurnedOn: false })).toMatch(/Solo los admins/);
    expect(categoriesSettingHint({ canChange: true, justTurnedOn: true })).toMatch(/uno o dos minutos/);
    expect(categoriesSettingHint({ canChange: true, justTurnedOn: false })).toMatch(/Obrix/);
  });
});
