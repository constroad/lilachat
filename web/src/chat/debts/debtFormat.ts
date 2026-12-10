import { debtDayLabel, debtMoney, limaDayKey, type DebtCurrency } from '@lilachat/shared';

export const todayKey = (): string => limaDayKey(new Date());

/** The currency's symbol as the engine writes it: «S/» or «US$». */
export const currencySymbol = (currency: DebtCurrency): string => debtMoney(0, currency).split(' ')[0]!;

/** An amount as it sits in its field, next to the symbol: «4,200.00». */
export const amountText = (cents: number): string => debtMoney(cents).split(' ')[1]!;

/** «Hoy, 10 dic» or «15 nov». */
export function dayFieldLabel(day: string, today: string): string {
  if (!day) return 'Elige la fecha';
  return day === today ? `Hoy, ${debtDayLabel(day, today)}` : debtDayLabel(day, today);
}
