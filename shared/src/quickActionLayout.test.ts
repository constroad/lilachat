import { describe, expect, it } from 'vitest';
import type { ShortcutRow } from './appActions.js';
import { actionIconOf, actionUseKey, countActionUse, parseActionUses, quickActionLayout, sharesItsName, TILE_COUNT } from './quickActionLayout.js';

const action = (key: string, appId = 'portal'): ShortcutRow => ({ kind: 'shortcut', appId, appName: appId, key, name: key });
const command = (key: string): ShortcutRow => ({ kind: 'command', appId: 'portal', appName: 'Portal', key, name: `/${key}` });
const keys = (rows: readonly ShortcutRow[]) => rows.map((row) => row.key);

describe('quickActionLayout: the four most used are big, the rest is a list (prototype `rayo`)', () => {
  const rows = [command('clima'), action('a'), action('b'), action('c'), action('d'), action('e')];

  it('with nothing used yet, the first four actions; the commands go to the list', () => {
    const { tiles, list } = quickActionLayout(rows, {});
    expect(keys(tiles)).toEqual(['a', 'b', 'c', 'd']);
    expect(keys(list)).toEqual(['e', 'clima']);
  });

  it('what is used more goes first, and a tie keeps the app\'s order', () => {
    const uses = { [actionUseKey(action('e'))]: 5, [actionUseKey(action('c'))]: 2 };
    expect(keys(quickActionLayout(rows, uses).tiles)).toEqual(['e', 'c', 'a', 'b']);
  });

  it('a command never takes the place of an action', () => {
    const uses = { [actionUseKey(command('clima'))]: 99 };
    expect(keys(quickActionLayout(rows, uses).tiles)).not.toContain('clima');
  });

  it('only commands: no tiles, a plain list', () => {
    expect(quickActionLayout([command('clima'), command('tanques')], {})).toEqual({ tiles: [], list: [command('clima'), command('tanques')] });
  });

  it('an odd number of big ones would leave a hole: the last goes to the list', () => {
    const { tiles, list } = quickActionLayout([action('a'), action('b'), action('c')], {});
    expect(keys(tiles)).toEqual(['a', 'b']);
    expect(keys(list)).toEqual(['c']);
    expect(quickActionLayout([action('a')], {}).tiles).toEqual([]);
    expect(TILE_COUNT).toBe(4);
  });
});

describe('the count of uses, kept on the device', () => {
  it('counts one more and reads back what it wrote', () => {
    const once = countActionUse({}, action('a'));
    expect(parseActionUses(JSON.stringify(countActionUse(once, action('a'))))).toEqual({ [actionUseKey(action('a'))]: 2 });
  });

  it.each([null, '', '{', '[]', '"x"', '{"a":"b","c":-1}'])('a broken store (%s) starts empty', (stored) => {
    expect(parseActionUses(stored)).toEqual({});
  });
});

describe('actionIconOf', () => {
  it.each([
    ['cola_de_despachos', 'truck'],
    ['registrar_asistencia', 'fingerprint'],
    ['registrar_medida_tanque', 'tank'],
    ['registrar_recepcion_material', 'material'],
    ['cubicar_volquete', 'ruler'],
    ['registrar_consumo', 'fuel'],
    ['registrar_pago', 'money'],
    ['registrar_horometro', 'gauge'],
    ['visita_tecnica', 'place'],
  ] as const)('%s is drawn as %s', (key, icon) => {
    expect(actionIconOf(action(key))).toBe(icon);
  });

  it('an unknown action and an unknown command still have one', () => {
    expect(actionIconOf(action('algo_nuevo'))).toBe('bolt');
    expect(actionIconOf(command('algo'))).toBe('command');
  });
});

describe('sharesItsName: the app is named only when two offer the same', () => {
  it('«Cubicar» of Portal and of Inframaq', () => {
    const rows = [{ ...action('cubicar', 'portal'), name: 'Cubicar' }, { ...action('cubicar_volquete', 'inframaq'), name: 'Cubicar' }, action('a')];
    expect(rows.map((row) => sharesItsName(rows, row))).toEqual([true, true, false]);
  });
});
