import { describe, expect, it } from 'vitest';
import { ALL_OFF, allOffSettings, availableTo, needsAdmin, clientChannelButtonOf, enabledAt, itemIsOn, itemPlacesLine, itemKey, itemSettingOf, mayUseItem, placesLineOf, sameItemSetting, spacePlaceOf, validateItemSettings, worksAt } from './appItems.js';

/** Which commands and actions of an app work where, and for whom (José, 23/10 and 28/10: everything starts off). */
const PLANTA = '6ad8b0cb30ce97957f4acc04';
const CAJA = '6ad8b0cb30ce97957f4acc05';
const ANA = '6ad8b0cb30ce97957f4acc06';
const LUIS = '6ad8b0cb30ce97957f4acc07';

describe('a renamed command keeps its setting', () => {
  const lila = { global: false, channels: ['c1'], direct: false, who: { kind: 'everyone' as const } };
  it('/obrix reads what the admin saved for /lila until it has its own', () => {
    expect(itemSettingOf({ 'command:lila': lila }, 'command', 'obrix')).toEqual(lila);
    expect(itemSettingOf({ 'command:lila': lila, 'command:obrix': { who: { kind: 'admins' } } }, 'command', 'obrix').who).toEqual({ kind: 'admins' });
  });
  it('other commands and shortcuts do not borrow', () => {
    expect(itemSettingOf({ 'command:lila': lila }, 'command', 'clima')).toEqual(ALL_OFF);
    expect(itemSettingOf({ 'command:lila': lila }, 'shortcut', 'obrix')).toEqual(ALL_OFF);
  });
});

describe('the audience an app suggests for its shortcut (José, 04/11: attendance for all, tanks for whoever we choose)', () => {
  it('fills «Quién puede usarlo» with everyone, and it still starts off', () => {
    expect(itemSettingOf(undefined, 'shortcut', 'marcar_asistencia', false, 'everyone')).toEqual({ ...ALL_OFF, who: { kind: 'everyone' } });
  });

  it('stays with the admins when the app says so or says nothing', () => {
    expect(itemSettingOf(undefined, 'shortcut', 'medir_tanque', false, 'admins').who).toEqual({ kind: 'admins' });
    expect(itemSettingOf(undefined, 'shortcut', 'medir_tanque').who).toEqual({ kind: 'admins' });
  });

  it('never beats what the space\'s admin chose', () => {
    const stored = { [itemKey('shortcut', 'marcar_asistencia')]: { who: { kind: 'admins' as const } } };
    expect(itemSettingOf(stored, 'shortcut', 'marcar_asistencia', false, 'everyone').who).toEqual({ kind: 'admins' });
  });

  it('does not touch an installation not migrated yet', () => {
    expect(itemSettingOf(undefined, 'shortcut', 'medir_tanque', true, 'admins').who).toEqual({ kind: 'everyone' });
  });
});

describe('the setting of a command or an action', () => {
  it('untouched: off everywhere, and only admins once turned on (José, 28/10)', () => {
    expect(itemSettingOf(undefined, 'shortcut', 'marcar_asistencia')).toEqual(ALL_OFF);
    expect(itemSettingOf({}, 'command', 'clima')).toEqual({ global: false, channels: 'none', direct: false, who: { kind: 'admins' } });
  });

  it('what the admin saved wins, field by field', () => {
    const stored = { [itemKey('command', 'clima')]: { global: true, who: { kind: 'everyone' as const } }, [itemKey('shortcut', 'medir_tanque')]: { channels: [PLANTA], direct: true } };
    expect(itemSettingOf(stored, 'command', 'clima')).toEqual({ global: true, channels: 'none', direct: false, who: { kind: 'everyone' } });
    expect(itemSettingOf(stored, 'shortcut', 'medir_tanque')).toEqual({ global: false, channels: [PLANTA], direct: true, who: { kind: 'admins' } });
  });
});

describe('where it works', () => {
  it('the ⚡ asks for global; a chat for its channel; the 1:1 with the app for direct', () => {
    const on = { ...ALL_OFF, global: true, channels: [PLANTA] };
    expect(enabledAt({ ...ALL_OFF, global: true }, 'space')).toBe(true);
    expect(enabledAt({ ...ALL_OFF, channels: 'all' }, 'space')).toBe(false);
    expect(enabledAt({ ...ALL_OFF, channels: 'all' }, { chatId: CAJA })).toBe(true);
    expect(enabledAt(on, { chatId: PLANTA })).toBe(true);
    expect(enabledAt(on, { chatId: CAJA })).toBe(false);
    expect(enabledAt({ ...ALL_OFF, global: true }, { chatId: PLANTA })).toBe(false);
    expect(enabledAt(on, 'direct')).toBe(false);
    expect(enabledAt({ ...ALL_OFF, direct: true }, 'direct')).toBe(true);
  });

  it('«Todos» leaves out the client channels (José, 30/10: «no deberían aparecer esos»)', () => {
    expect(enabledAt({ ...ALL_OFF, channels: 'all' }, { chatId: CAJA, client: true })).toBe(false);
    expect(enabledAt({ ...ALL_OFF, channels: 'all' }, { chatId: CAJA, client: false })).toBe(true);
  });
});

describe('who may use it', () => {
  const member = { userId: ANA, spaceAdmin: false };
  const admin = { userId: LUIS, spaceAdmin: true };

  it('«admins» only the space admins; «everyone» any member', () => {
    expect(mayUseItem(ALL_OFF, member)).toBe(false);
    expect(mayUseItem(ALL_OFF, admin)).toBe(true);
    expect(mayUseItem({ ...ALL_OFF, who: { kind: 'everyone' } }, member)).toBe(true);
  });

  it('«people» the ones chosen, and the admins always (they turn it on and try it)', () => {
    const chosen = { ...ALL_OFF, who: { kind: 'people' as const, userIds: [ANA] } };
    expect(mayUseItem(chosen, member)).toBe(true);
    expect(mayUseItem(chosen, { userId: CAJA, spaceAdmin: false })).toBe(false);
    expect(mayUseItem(chosen, admin)).toBe(true);
  });
});

describe('the migration to all off', () => {
  it('writes every item explicitly, so a later default cannot turn one on', () => {
    expect(allOffSettings(['command:clima', 'shortcut:marcar_asistencia'])).toEqual({ 'command:clima': ALL_OFF, 'shortcut:marcar_asistencia': ALL_OFF });
    expect(allOffSettings([])).toEqual({});
  });
});

describe('what the admin sends (a partial map)', () => {
  const known = [itemKey('command', 'clima'), itemKey('shortcut', 'marcar_asistencia')];

  it('keeps known items with a boolean global and direct, «all», «none» or channel ids, and who', () => {
    expect(
      validateItemSettings({ 'command:clima': { global: true, channels: 'none', direct: true, who: { kind: 'people', userIds: [ANA, ANA, LUIS] } }, 'shortcut:marcar_asistencia': { channels: [PLANTA, PLANTA], who: { kind: 'everyone' } } }, known)
    ).toEqual({
      ok: true,
      settings: { 'command:clima': { global: true, channels: 'none', direct: true, who: { kind: 'people', userIds: [ANA, LUIS] } }, 'shortcut:marcar_asistencia': { channels: [PLANTA], who: { kind: 'everyone' } } },
    });
  });

  it('refuses an item the app does not have, or a bad value, saying which', () => {
    const unknown = validateItemSettings({ 'command:planilla': { global: true } }, known);
    expect(unknown.ok ? '' : unknown.message).toMatch(/planilla/);
    expect(validateItemSettings({ 'command:clima': { global: 'sí' } }, known).ok).toBe(false);
    expect(validateItemSettings({ 'command:clima': { direct: 1 } }, known).ok).toBe(false);
    expect(validateItemSettings({ 'command:clima': { channels: ['#planta'] } }, known).ok).toBe(false);
    expect(validateItemSettings({ 'command:clima': { who: { kind: 'jefes' } } }, known).ok).toBe(false);
    expect(validateItemSettings({ 'command:clima': { who: { kind: 'people', userIds: [] } } }, known).ok).toBe(false);
    expect(validateItemSettings({ 'command:clima': { who: { kind: 'people', userIds: ['ana'] } } }, known).ok).toBe(false);
    expect(validateItemSettings([], known).ok).toBe(false);
  });
});

describe('«Encendido» or «Apagado» and what changed (design d-01)', () => {
  it('on when it works somewhere: the ⚡, a channel or the 1:1 with the app', () => {
    expect(itemIsOn(ALL_OFF)).toBe(false);
    expect(itemIsOn({ ...ALL_OFF, channels: [] })).toBe(false);
    expect(itemIsOn({ ...ALL_OFF, direct: true })).toBe(true);
    expect(itemIsOn({ ...ALL_OFF, global: true })).toBe(true);
    expect(itemIsOn({ ...ALL_OFF, channels: ['aaaaaaaaaaaaaaaaaaaaaaaa'] })).toBe(true);
    expect(itemIsOn({ ...ALL_OFF, channels: 'all' })).toBe(true);
  });

  it('the same setting in another order is not a change; who and the 1:1 are', () => {
    const before = { ...ALL_OFF, channels: ['a', 'b'], who: { kind: 'people' as const, userIds: ['u1', 'u2'] } };
    expect(sameItemSetting(before, { ...before, channels: ['b', 'a'], who: { kind: 'people', userIds: ['u2', 'u1'] } })).toBe(true);
    expect(sameItemSetting(before, { ...before, direct: true })).toBe(false);
    expect(sameItemSetting(before, { ...before, who: { kind: 'everyone' } })).toBe(false);
  });
});

describe('before the migration to all off', () => {
  it('an installation keeps the old defaults: actions global, every channel, the 1:1, anyone; what was saved still counts', () => {
    expect(itemSettingOf(undefined, 'shortcut', 'marcar', true)).toEqual({ global: true, channels: 'all', direct: true, who: { kind: 'everyone' } });
    expect(itemSettingOf(undefined, 'command', 'clima', true)).toEqual({ global: false, channels: 'all', direct: true, who: { kind: 'everyone' } });
    expect(itemSettingOf({ 'command:clima': { channels: [PLANTA] } }, 'command', 'clima', true)).toEqual({ global: false, channels: [PLANTA], direct: true, who: { kind: 'everyone' } });
    expect(itemSettingOf(undefined, 'command', 'clima')).toEqual(ALL_OFF);
  });
});

describe('itemPlacesLine (José, 30/10: «Encendido» and nothing in «/»)', () => {
  const names = new Map([[PLANTA, 'planta'], [CAJA, 'flujo-caja']]);
  it('says where it works, so «Encendido» is not read as «everywhere»', () => {
    expect(itemPlacesLine({ ...ALL_OFF, channels: [CAJA, PLANTA], direct: true }, names)).toBe('Funciona en #flujo-caja, #planta y el chat con la app');
    expect(itemPlacesLine({ ...ALL_OFF, global: true, direct: true }, names)).toBe('Funciona en ⚡ Acciones rápidas y el chat con la app');
    expect(itemPlacesLine({ ...ALL_OFF, channels: 'all' }, names)).toBe('Funciona en todos los canales');
    expect(itemPlacesLine({ ...ALL_OFF, direct: true }, names)).toBe('Funciona solo en el chat con la app');
    expect(itemPlacesLine(ALL_OFF, names)).toBe('No funciona en ningún lugar');
  });

  it('a channel that no longer exists is not named', () => {
    expect(itemPlacesLine({ ...ALL_OFF, channels: ['gone'] }, names)).toBe('No funciona en ningún lugar');
  });

  it('an action with its own place in the space names that place, not the ⚡ (José 30/10: «Crear un cliente» in the clients\' picker)', () => {
    // Arrange
    const place = spacePlaceOf('shortcut', 'crear_cliente');
    // Act / Assert
    expect(place.label).toBe('Selector de clientes');
    expect(itemPlacesLine({ ...ALL_OFF, global: true }, names, place.line)).toBe('Funciona en el selector de clientes');
    expect(spacePlaceOf('command', 'crear_cliente').label).toBe('Acciones rápidas del espacio');
    expect(spacePlaceOf('shortcut', 'toString').line).toBe('⚡ Acciones rápidas');
  });
});


describe('the buttons of a client\'s channel (José 01/11: «ya lo aprobé» and he saw none of them)', () => {
  const client = { chatId: PLANTA, client: true };
  it('the links, the service report and the payment work at their button with every switch off', () => {
    // Act / Assert
    expect(worksAt('shortcut', 'crear_enlace_cliente', ALL_OFF, client)).toBe(true);
    expect(worksAt('shortcut', 'crear_enlace_de_servicio', ALL_OFF, client)).toBe(true);
    // Portal refuses the payment and the report inside a group (amounts): their buttons run them from the space.
    expect(worksAt('shortcut', 'informe_de_servicio', ALL_OFF, 'space')).toBe(true);
    expect(worksAt('shortcut', 'registrar_pago', ALL_OFF, 'space')).toBe(true);
  });

  it('outside their button they follow the switches like any other item', () => {
    // Act / Assert
    expect(worksAt('shortcut', 'crear_enlace_cliente', ALL_OFF, { chatId: CAJA })).toBe(false);
    expect(worksAt('shortcut', 'crear_enlace_cliente', ALL_OFF, 'space')).toBe(false);
    expect(worksAt('shortcut', 'registrar_pago', ALL_OFF, client)).toBe(false);
    expect(worksAt('shortcut', 'informe_de_servicio', ALL_OFF, client)).toBe(false);
    expect(worksAt('shortcut', 'informe_de_servicio', ALL_OFF, 'direct')).toBe(false);
    expect(worksAt('shortcut', 'informe_de_servicio', { ...ALL_OFF, direct: true }, 'direct')).toBe(true);
  });

  it('a command with the same name, or any other action, has no button', () => {
    // Act / Assert
    expect(worksAt('command', 'registrar_pago', ALL_OFF, 'space')).toBe(false);
    expect(worksAt('shortcut', 'registrar_consumo', ALL_OFF, client)).toBe(false);
    expect(clientChannelButtonOf('shortcut', 'toString')).toBeUndefined();
    expect(clientChannelButtonOf('command', 'informe_de_servicio')).toBeUndefined();
  });

  it('«Comandos y acciones» shows them on, at the client\'s channel, whatever was saved', () => {
    // Arrange
    const names = new Map<string, string>();
    const row = { ...ALL_OFF, kind: 'shortcut' as const, key: 'registrar_pago', name: 'Registrar pago' };
    // Act / Assert
    expect(itemIsOn(row)).toBe(true);
    expect(placesLineOf(row, names)).toBe('Funciona en el canal de cada cliente: «Registrar pago» en Cobranza, y para los administradores en el ⚡ del chat con la app');
    expect(placesLineOf({ ...row, key: 'crear_cliente', global: true }, names)).toBe('Funciona en el selector de clientes');
    expect(itemIsOn({ ...row, key: 'registrar_consumo' })).toBe(false);
  });
});

describe('the chat with the app (José 02/11: «en ese chat siempre se verán todos los comandos»)', () => {
  const off = itemSettingOf(undefined, 'command', 'tanques');
  const admin = { userId: 'a1', spaceAdmin: true };
  const member = { userId: 'm1', spaceAdmin: false };

  it('a space admin has every command and action there, even turned off', () => {
    expect(availableTo('command', 'tanques', off, 'direct', admin)).toBe(true);
    expect(availableTo('shortcut', 'registrar_gasto', off, 'direct', admin)).toBe(true);
  });

  it('a member only what is on for the 1:1 and allowed to them', () => {
    // Arrange
    const onForEveryone = { ...off, direct: true, who: { kind: 'everyone' as const } };
    const onForAdmins = { ...off, direct: true };
    // Act + Assert
    expect(availableTo('command', 'tanques', off, 'direct', member)).toBe(false);
    expect(availableTo('command', 'tanques', onForAdmins, 'direct', member)).toBe(false);
    expect(availableTo('command', 'tanques', onForEveryone, 'direct', member)).toBe(true);
  });

  it('elsewhere the admin follows the switches like anyone', () => {
    expect(availableTo('command', 'tanques', off, { chatId: 'c1', client: false }, admin)).toBe(false);
    expect(availableTo('command', 'tanques', off, 'space', admin)).toBe(false);
  });
});

describe('the plant\'s dispatches are born off (agentes, 16/12)', () => {
  it.each([false, true])('whatever the app suggests, also in an installation not migrated (legacy: %s)', (legacy) => {
    expect(itemSettingOf(undefined, 'shortcut', 'cola_de_despachos', legacy, 'everyone')).toEqual(ALL_OFF);
  });
  it('once on it is for admins, until the admin chooses who', () => {
    const on = itemSettingOf({ [itemKey('shortcut', 'cola_de_despachos')]: { global: true } }, 'shortcut', 'cola_de_despachos', true, 'everyone');
    expect([mayUseItem(on, { userId: 'a', spaceAdmin: true }), mayUseItem(on, { userId: 'b', spaceAdmin: false })]).toEqual([true, false]);
  });
});

describe('the payment in the app\'s own chat (José 16/12: a payment of a project had no place to open)', () => {
  const admin = { userId: 'a1', spaceAdmin: true };
  const member = { userId: 'm1', spaceAdmin: false };
  const open = { ...ALL_OFF, global: true, channels: 'all' as const, direct: true, who: { kind: 'everyone' as const } };

  it('is for space admins only, whatever the switches say', () => {
    expect(availableTo('shortcut', 'registrar_pago', ALL_OFF, 'direct', admin)).toBe(true);
    expect(availableTo('shortcut', 'registrar_pago', open, 'direct', member)).toBe(false);
    expect(availableTo('shortcut', 'registrar_gasto', open, 'direct', member)).toBe(true);
  });
  it('never in a channel: Portal refuses amounts inside a group', () => {
    expect(availableTo('shortcut', 'registrar_pago', open, { chatId: PLANTA }, admin)).toBe(false);
    expect(availableTo('shortcut', 'registrar_pago', { ...ALL_OFF, channels: [PLANTA] }, { chatId: PLANTA, client: true }, admin)).toBe(false);
  });
  it('from a service\'s Cobranza it stays as it was: who the admin chose', () => {
    expect(availableTo('shortcut', 'registrar_pago', open, 'space', member)).toBe(true);
    expect(availableTo('shortcut', 'registrar_pago', ALL_OFF, 'space', member)).toBe(false);
  });
  it('without knowing what is paid, only an admin', () => {
    expect(needsAdmin('registrar_pago', undefined)).toBe(true);
    expect(needsAdmin('registrar_pago', { nota: 'x' })).toBe(true);
    expect(needsAdmin('registrar_pago', { servicioId: PLANTA })).toBe(false);
    expect(needsAdmin('registrar_gasto', undefined)).toBe(false);
  });
});
