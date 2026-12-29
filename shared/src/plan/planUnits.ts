/**
 * How the plan viewer writes a length, an area or a coordinate (José 29/12): in the file's units, in meters when
 * the file is in millimeters, centimeters or meters, and as the plain number when it says no units. PURE.
 */
type UnitInfo = { symbol: string; toMeters?: number };

/** AutoCAD's drawing units codes the viewer names; any other is written as a plain number. */
const UNITS: Record<number, UnitInfo> = {
  1: { symbol: 'in' },
  2: { symbol: 'ft' },
  3: { symbol: 'mi' },
  4: { symbol: 'm', toMeters: 0.001 },
  5: { symbol: 'm', toMeters: 0.01 },
  6: { symbol: 'm', toMeters: 1 },
  7: { symbol: 'km' },
  10: { symbol: 'yd' },
};
const DECIMALS = 2;
const SMALL_DECIMALS = 3;
const GROUP_FROM = 10_000;
const THIN_SPACE = '\u2009';

/** A number with dot decimals and thin spaces between thousands from 10 000 up. */
export function formatPlanNumber(value: number, decimals = DECIMALS): string {
  const fixed = Math.abs(value).toFixed(decimals);
  const [whole = '0', fraction] = fixed.split('.');
  const grouped = Math.abs(value) >= GROUP_FROM ? whole.replace(/\B(?=(\d{3})+(?!\d))/g, THIN_SPACE) : whole;
  const sign = value < 0 && Number(fixed) !== 0 ? '−' : '';
  return `${sign}${grouped}${fraction ? `.${fraction}` : ''}`;
}

const decimalsFor = (value: number) => (Math.abs(value) > 0 && Math.abs(value) < 1 ? SMALL_DECIMALS : DECIMALS);

/** A length in drawing units, as the person reads it. */
export function formatPlanLength(value: number, units: number): string {
  const unit = UNITS[units];
  if (!unit) return formatPlanNumber(value, decimalsFor(value));
  const shown = value * (unit.toMeters ?? 1);
  return `${formatPlanNumber(shown, decimalsFor(shown))} ${unit.symbol}`;
}

/** An area in square drawing units. */
export function formatPlanArea(value: number, units: number): string {
  const unit = UNITS[units];
  if (!unit) return formatPlanNumber(value, decimalsFor(value));
  const shown = value * (unit.toMeters ?? 1) ** 2;
  return `${formatPlanNumber(shown, decimalsFor(shown))} ${unit.symbol}²`;
}

/** An angle in degrees: whole degrees without decimals. */
export function formatPlanAngle(degrees: number): string {
  const rounded = Math.round(degrees * 10) / 10;
  return `${Number.isInteger(rounded) ? String(rounded) : formatPlanNumber(rounded, 1)}°`;
}

/** The unit's symbol after a list of numbers (the coordinates line); empty when the file has none. */
export const planUnitSymbol = (units: number): string => UNITS[units]?.symbol ?? '';

/** A drawing coordinate in the unit the lengths use (meters for a metric file). */
export const planCoordinateValue = (value: number, units: number): number => value * (UNITS[units]?.toMeters ?? 1);
