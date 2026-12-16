import type { ShortcutRow } from './appActions.js';

/**
 * How the ⚡ lays its actions (José 16/12/2026, prototype `rayo`): the four used
 * most on this device are big, with their drawing; the rest, and the commands,
 * are rows below. PURE: the app and the web draw with it.
 */
export const TILE_COUNT = 4;
const TILES_PER_ROW = 2;

/** How many times each action was used on this device. */
export type ActionUses = Readonly<Record<string, number>>;

export const actionUseKey = (row: Pick<ShortcutRow, 'appId' | 'kind' | 'key'>): string => `${row.appId}:${row.kind}:${row.key}`;

export const countActionUse = (uses: ActionUses, row: ShortcutRow): ActionUses => ({ ...uses, [actionUseKey(row)]: (uses[actionUseKey(row)] ?? 0) + 1 });

/** What the device kept; anything broken starts from zero. */
export function parseActionUses(stored: string | null): ActionUses {
  if (!stored) return {};
  try {
    const parsed: unknown = JSON.parse(stored);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter(([, count]) => Number.isInteger(count) && count > 0)) as ActionUses;
  } catch {
    return {};
  }
}

export function quickActionLayout(rows: readonly ShortcutRow[], uses: ActionUses): { tiles: ShortcutRow[]; list: ShortcutRow[] } {
  const usesOf = (row: ShortcutRow) => uses[actionUseKey(row)] ?? 0;
  // `sort` is stable: what was used the same keeps the app's order.
  const actions = rows.filter((row) => row.kind === 'shortcut').sort((a, b) => usesOf(b) - usesOf(a));
  const fit = Math.min(TILE_COUNT, actions.length);
  const tileCount = fit - (fit % TILES_PER_ROW);
  return { tiles: actions.slice(0, tileCount), list: [...actions.slice(tileCount), ...rows.filter((row) => row.kind === 'command')] };
}

/** Two apps may call an action the same («Cubicar»): only then the row says whose it is. */
export const sharesItsName = (rows: readonly ShortcutRow[], row: ShortcutRow): boolean => rows.some((other) => other.name === row.name && other.appId !== row.appId);

export type ActionIcon = 'truck' | 'fingerprint' | 'tank' | 'material' | 'ruler' | 'fuel' | 'money' | 'receipt' | 'gauge' | 'place' | 'link' | 'person' | 'order' | 'document' | 'weather' | 'sparkle' | 'bolt' | 'command';

/** By what the action is about; the first that matches wins, so «cubicar_volquete» is a measure, not a truck. */
const ICON_RULES: readonly (readonly [RegExp, ActionIcon])[] = [
  [/^lila$/, 'sparkle'],
  [/cubic/, 'ruler'],
  [/despacho|volquete|unidad|flota|transporte/, 'truck'],
  [/asistencia/, 'fingerprint'],
  [/tanque/, 'tank'],
  [/material|kardex|stock/, 'material'],
  [/consumo|combustible|petroleo/, 'fuel'],
  [/gasto/, 'receipt'],
  [/pago|deuda|planilla/, 'money'],
  [/horometro|maquina|mantenimiento/, 'gauge'],
  [/visita|mapa/, 'place'],
  [/enlace/, 'link'],
  [/cliente|empleado/, 'person'],
  [/pedido/, 'order'],
  [/cotizacion|informe|reporte/, 'document'],
  [/clima/, 'weather'],
];

export function actionIconOf(row: Pick<ShortcutRow, 'kind' | 'key'>): ActionIcon {
  return ICON_RULES.find(([about]) => about.test(row.key))?.[1] ?? (row.kind === 'command' ? 'command' : 'bolt');
}
