/**
 * Personal debts (José 10/12): what someone lent me (or I lent), what is given
 * back month by month, and what is left. Each debt is one of my own notes
 * chats, so its proofs are pasted, attached or shared there like anything else.
 * Money is always whole cents; days are «YYYY-MM-DD» (never a Date: a day has
 * no time zone). PURE: the server, the APK and the web use the same numbers.
 */
export type DebtDirection = 'owe' | 'owed';
export type DebtCurrency = 'PEN' | 'USD';
export type DebtMovementKind = 'loan' | 'payment';
/** A file of the chat that proves a movement: a message of the debt's chat, by seq. */
export type DebtProof = { seq: number; kind: 'image' | 'video' | 'file'; name: string; url: string; thumbUrl?: string };
export type DebtMovement = { id: string; kind: DebtMovementKind; cents: number; day: string; note?: string; /** Its card in the chat. */ seq?: number; proofs?: DebtProof[] };
/**
 * How it is given back: a monthly amount on a day of the month (1–31, the last
 * one in short months). `firstMonth` («2027-01») is the month of the first
 * instalment when the person chose it; without it, the month after the loan.
 */
export type DebtPlan = { monthlyCents: number; dueDay: number; firstMonth?: string };
export type Debt = { id: string; chatId: string; person: string; direction: DebtDirection; currency: DebtCurrency; plan?: DebtPlan; /** It rings on the due day. */ remind: boolean; movements: DebtMovement[] };
export type DebtDue = { day: string; cents: number; overdue: boolean };
export type DebtSummary = { lentCents: number; paidCents: number; leftCents: number; percent: number; settled: boolean; nextDue?: DebtDue; /** The day of the last instalment at this pace. */ endsOn?: string };
export type DebtTimelineRow = DebtMovement & { leftAfterCents: number };
export type DebtCheck = { ok: true } | { ok: false; message: string };

/** 100 million: above it is a typing slip, not a personal debt. */
export const MAX_DEBT_CENTS = 100_000_000_00;
export const MAX_DEBT_PERSON = 60;
export const MAX_DEBT_NOTE = 280;
export const MAX_DEBT_MOVEMENTS = 600;
export const MAX_DEBT_PROOFS = 10;
/** Every reminder of a debt rings at 9:00 in Lima. */
const RING_UTC_HOUR = 14;
/** A hundred years late is still found. */
const MAX_RING_MONTHS = 1200;
const SYMBOL: Record<DebtCurrency, string> = { PEN: 'S/', USD: 'US$' };
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;
const LONG_MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'] as const;
const DAY_SHAPE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_LETTERS = 'YYYY-MM'.length;

const twoDigits = (value: number) => String(value).padStart(2, '0');
const daysIn = (year: number, month: number) => new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

/** «S/ 4,200.00». */
export function debtMoney(cents: number, currency: DebtCurrency = 'PEN'): string {
  const whole = Math.floor(Math.abs(cents) / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${cents < 0 ? '−' : ''}${SYMBOL[currency]} ${whole}.${twoDigits(Math.abs(cents) % 100)}`;
}

/**
 * What a person types as an amount, in cents; `null` when it is not one.
 * «1,200», «1200.5», «1.200,50» and «S/ 600» all work: the last separator is
 * the decimal one unless exactly three digits follow it.
 */
export function parseDebtMoney(text: string): number | null {
  const clean = text.replace(/US\$|S\/\.?|\$|\s/gi, '');
  if (!/^\d[\d.,]*$/.test(clean)) return null;
  const cut = Math.max(clean.lastIndexOf('.'), clean.lastIndexOf(','));
  const tail = cut < 0 ? '' : clean.slice(cut + 1);
  const isDecimal = cut >= 0 && tail.length !== 3;
  if (isDecimal && tail.length > 2) return null;
  const whole = (isDecimal ? clean.slice(0, cut) : clean).replace(/[.,]/g, '');
  const cents = Number(whole || '0') * 100 + (isDecimal ? Number(tail.padEnd(2, '0')) : 0);
  return Number.isSafeInteger(cents) && cents > 0 && cents <= MAX_DEBT_CENTS ? cents : null;
}

export function isDebtDay(value: unknown): value is string {
  const match = typeof value === 'string' ? DAY_SHAPE.exec(value) : null;
  if (!match) return false;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  return year >= 1970 && year <= 2200 && month >= 1 && month <= 12 && day >= 1 && day <= daysIn(year, month - 1);
}

/** «15 ene», with its year when it is not this one. */
export function debtDayLabel(day: string, today: string): string {
  const [year, month, date] = day.split('-');
  const label = `${Number(date)} ${MONTHS[Number(month) - 1]}`;
  return year === today.slice(0, 4) ? label : `${label} ${year}`;
}

/** Earliest first. «YYYY-MM-DD» sorts as plain text, without a collator per call. */
export const compareDebtDays = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** «15 de enero», with its year when it is not this one. */
export function debtLongDay(day: string, today: string): string {
  const [year, month, date] = day.split('-');
  const label = `${Number(date)} de ${LONG_MONTHS[Number(month) - 1]}`;
  return year === today.slice(0, 4) ? label : `${label} de ${year}`;
}

/** The day of a form's row: «Hoy», or the day in words. */
export const debtDayChoice = (day: string, today: string): string => (!day ? 'Elige la fecha' : day === today ? 'Hoy' : debtLongDay(day, today));

/** The due day `months` after the month of `day` (a day or «YYYY-MM»). */
function dueDayIn(day: string, dueDay: number, months: number): string {
  const total = Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1 + months;
  const [year, month] = [Math.floor(total / 12), total % 12];
  return `${year}-${twoDigits(month + 1)}-${twoDigits(Math.min(dueDay, daysIn(year, month)))}`;
}

/** «2027-01-05» → «2027-01». */
export const debtMonthOf = (day: string): string => day.slice(0, MONTH_LETTERS);

/**
 * The day of the first instalment: in the chosen month, or in the one after the
 * loan. José 11/12: a loan of 3 Dec paid each 5th was «overdue» two days later.
 * A chosen month that ends up before the loan no longer counts.
 */
export function debtFirstDue(plan: Pick<DebtPlan, 'dueDay' | 'firstMonth'>, loanDay: string): string {
  const chosen = plan.firstMonth ? dueDayIn(plan.firstMonth, plan.dueDay, 0) : '';
  return chosen >= loanDay ? chosen : dueDayIn(loanDay, plan.dueDay, 1);
}

const sumOf = (movements: readonly DebtMovement[], kind: DebtMovementKind) => movements.reduce((sum, one) => (one.kind === kind ? sum + one.cents : sum), 0);
const firstLoanDay = (movements: readonly DebtMovement[]) => movements.filter((one) => one.kind === 'loan').map((one) => one.day).sort()[0];

export function debtSummary(debt: Pick<Debt, 'movements' | 'plan'>, today: string): DebtSummary {
  const lentCents = sumOf(debt.movements, 'loan');
  const paidCents = sumOf(debt.movements, 'payment');
  const leftCents = Math.max(0, lentCents - paidCents);
  const settled = lentCents > 0 && leftCents === 0;
  // Never «100 %» while something is left.
  const percent = lentCents === 0 ? 0 : settled ? 100 : Math.min(99, Math.floor((paidCents * 100) / lentCents));
  const base = { lentCents, paidCents, leftCents, percent, settled };
  const start = firstLoanDay(debt.movements);
  if (settled || !debt.plan || !start) return base;
  const { monthlyCents, dueDay } = debt.plan;
  // What was paid covers the oldest instalments first: paying early moves the next one, paying half leaves the other half.
  const covered = Math.floor(paidCents / monthlyCents);
  const first = debtFirstDue(debt.plan, start);
  const day = dueDayIn(first, dueDay, covered);
  return {
    ...base,
    nextDue: { day, cents: Math.min(leftCents, monthlyCents - (paidCents % monthlyCents)), overdue: day < today },
    endsOn: dueDayIn(first, dueDay, Math.ceil(lentCents / monthlyCents) - 1),
  };
}

/**
 * By day and, within a day, as they were written. Only a payment bigger than
 * what was owed at that moment waits for the next loan of its day: it was
 * written before the loan it pays.
 */
function inOrder(movements: readonly DebtMovement[]): DebtMovement[] {
  const ordered: DebtMovement[] = [];
  let waiting: DebtMovement[] = [];
  let left = 0;
  const place = (movement: DebtMovement) => {
    ordered.push(movement);
    left += movement.kind === 'loan' ? movement.cents : -movement.cents;
  };
  const placeWaiting = (fits: (movement: DebtMovement) => boolean) => {
    const pending = waiting;
    waiting = [];
    for (const movement of pending) {
      if (fits(movement)) place(movement);
      else waiting.push(movement);
    }
  };
  for (const movement of [...movements].sort((a, b) => compareDebtDays(a.day, b.day))) {
    if (waiting[0] && waiting[0].day !== movement.day) placeWaiting(() => true);
    if (movement.kind === 'payment' && movement.cents > left) waiting.push(movement);
    else place(movement);
    if (movement.kind === 'loan') placeWaiting((one) => one.cents <= left);
  }
  placeWaiting(() => true);
  return ordered;
}

/** The movements newest first, each with what was left after it. */
export function debtTimeline(movements: readonly DebtMovement[]): DebtTimelineRow[] {
  let left = 0;
  return inOrder(movements)
    .map((movement) => {
      left += movement.kind === 'loan' ? movement.cents : -movement.cents;
      return { ...movement, leftAfterCents: Math.max(0, left) };
    })
    .reverse();
}

/** May this movement be written (or replace `replacingId`)? The message is what the person reads. */
export function checkDebtMovement(params: { movements: readonly DebtMovement[]; currency: DebtCurrency; next: Pick<DebtMovement, 'kind' | 'cents' | 'day' | 'note'>; replacingId?: string }): DebtCheck {
  const { next } = params;
  if (!Number.isSafeInteger(next.cents) || next.cents <= 0) return { ok: false, message: 'Escribe cuánto.' };
  if (next.cents > MAX_DEBT_CENTS) return { ok: false, message: 'Ese monto es muy grande.' };
  if (!isDebtDay(next.day)) return { ok: false, message: 'Elige la fecha.' };
  if ((next.note ?? '').length > MAX_DEBT_NOTE) return { ok: false, message: `La nota puede tener hasta ${MAX_DEBT_NOTE} letras.` };
  const others = params.movements.filter((one) => one.id !== params.replacingId);
  if (others.length >= MAX_DEBT_MOVEMENTS) return { ok: false, message: 'Esta deuda ya tiene demasiados movimientos.' };
  return checkBalance([...others, { id: '', ...next }], next, params.currency);
}

function checkBalance(all: readonly DebtMovement[], next: Pick<DebtMovement, 'kind' | 'cents'>, currency: DebtCurrency): DebtCheck {
  const over = sumOf(all, 'payment') - sumOf(all, 'loan');
  if (over <= 0) return { ok: true };
  if (next.kind === 'payment') return { ok: false, message: `Es más de lo que falta: ${debtMoney(next.cents - over, currency)}.` };
  return { ok: false, message: 'Los pagos ya suman más que ese préstamo.' };
}

/** A loan cannot go away while its payments stay. */
export function checkDebtRemoval(movements: readonly DebtMovement[], id: string): DebtCheck {
  const rest = movements.filter((one) => one.id !== id);
  if (!rest.some((one) => one.kind === 'loan')) return { ok: false, message: 'Es el préstamo de esta deuda: corrígelo en vez de borrarlo.' };
  return sumOf(rest, 'payment') > sumOf(rest, 'loan') ? { ok: false, message: 'Los pagos ya suman más que el resto de los préstamos.' } : { ok: true };
}

export function checkDebtPlan(plan: DebtPlan): DebtCheck {
  if (!Number.isSafeInteger(plan.monthlyCents) || plan.monthlyCents <= 0 || plan.monthlyCents > MAX_DEBT_CENTS) return { ok: false, message: 'Escribe la cuota de cada mes.' };
  if (!Number.isInteger(plan.dueDay) || plan.dueDay < 1 || plan.dueDay > 31) return { ok: false, message: 'Elige un día del 1 al 31.' };
  if (plan.firstMonth !== undefined && !isDebtDay(`${plan.firstMonth}-01`)) return { ok: false, message: 'Elige la fecha de la primera cuota.' };
  return { ok: true };
}

/** Under a plan being written: «10 cuotas. Termina el 15 de julio de 2027.», or what is missing to say it. */
export function debtPlanLine(movements: readonly DebtMovement[], plan: DebtPlan, today: string): string {
  const lentCents = sumOf(movements, 'loan');
  const { endsOn } = plan.monthlyCents > 0 && checkDebtPlan(plan).ok ? debtSummary({ movements: movements.filter((one) => one.kind === 'loan'), plan }, today) : { endsOn: undefined };
  if (endsOn) {
    const count = Math.ceil(lentCents / plan.monthlyCents);
    return `${count} ${count === 1 ? 'cuota' : 'cuotas'}. Termina el ${debtLongDay(endsOn, today)}.`;
  }
  if (plan.monthlyCents > 0 && lentCents > 0) return 'Elige el día de pago para ver cuándo termina.';
  return `Escribe ${[lentCents > 0 ? '' : 'el monto', plan.monthlyCents > 0 ? '' : 'la cuota'].filter(Boolean).join(' y ')} para ver cuándo termina.`;
}

/** When the reminder rings next: the pending instalment, or the plan's next day when that one already passed. `null`: it does not ring. */
export function debtRingAt(debt: Pick<Debt, 'movements' | 'plan' | 'remind'>, now: Date, today: string): Date | null {
  const next = debtSummary(debt, today).nextDue;
  if (!debt.remind || !debt.plan || !next) return null;
  const ringOf = (day: string) => new Date(`${day}T${twoDigits(RING_UTC_HOUR)}:00:00.000Z`);
  for (let months = 0; months <= MAX_RING_MONTHS; months += 1) {
    const ring = ringOf(dueDayIn(next.day, debt.plan.dueDay, months));
    if (ring > now) return ring;
  }
  return null;
}

/**
 * Who the debt is with, as it is kept. Writing «Deuda Carin» where the name goes
 * is natural, and left a chat called «Deuda con Deuda Carin» (José 10/12).
 */
export const debtPersonName = (typed: string): string =>
  typed.replace(/\s+/g, ' ').trim().replace(/^(?:deudas? (?:con |de |a )?|me debe )+(?=\S)/i, '');

/** The name of its chat: never the bare person, who may have a chat of their own. */
export const debtChatName = (debt: Pick<Debt, 'person' | 'direction'>): string => (debt.direction === 'owe' ? `Deuda con ${debt.person}` : `Me debe ${debt.person}`);

/** «Luis te prestó» · «Pagaste» · «Le prestaste a Luis» · «Luis te pagó». */
export function debtMovementTitle(debt: Pick<Debt, 'person' | 'direction'>, kind: DebtMovementKind): string {
  if (debt.direction === 'owe') return kind === 'loan' ? `${debt.person} te prestó` : 'Pagaste';
  return kind === 'loan' ? `Le prestaste a ${debt.person}` : `${debt.person} te pagó`;
}

export const debtLeftLabel = (direction: DebtDirection): string => (direction === 'owe' ? 'Me falta pagar' : 'Me falta cobrar');

/** A debt's line in the list: «Próximo pago: 30 de diciembre, S/ 350.00», or «Venció el 10 de diciembre». */
export const debtDueLine = (due: DebtDue, currency: DebtCurrency, today: string): string =>
  due.overdue ? `Venció el ${debtLongDay(due.day, today)}` : `Próximo pago: ${debtLongDay(due.day, today)}, ${debtMoney(due.cents, currency)}`;

/** Under the title of a movement's form: which way the money goes and what is left. «A Luis · me falta S/ 4,200.00». */
export function debtFormSubtitle(debt: Debt, kind: DebtMovementKind): string {
  const owe = debt.direction === 'owe';
  const toThem = owe === (kind === 'payment');
  return `${toThem ? 'A' : 'De'} ${debt.person} · ${owe ? 'me' : 'le'} falta ${debtMoney(debtSummary(debt, '').leftCents, debt.currency)}`;
}

/** What the movement being written will leave: «Después de este pago te faltarán S/ 3,600.00». */
export function debtAfterLine(debt: Pick<Debt, 'direction' | 'currency'>, kind: DebtMovementKind, leftCents: number): string {
  const owe = debt.direction === 'owe';
  if (kind === 'payment' && leftCents === 0) return `Con este pago ${owe ? 'terminas' : 'termina'} la deuda`;
  return `${kind === 'loan' ? 'Con esto' : 'Después de este pago'} ${owe ? 'te' : 'le'} faltarán ${debtMoney(leftCents, debt.currency)}`;
}

/** Under «Recordármelo»: when it rings. */
export const debtReminderHint = (dueDay: number | null): string => (dueDay ? `Un aviso el día ${dueDay} de cada mes, 9:00 a. m.` : 'Un aviso cada mes, 9:00 a. m.');

/** The card's message as plain text: the chat list, the search and an app that does not draw the card yet. */
export const debtMovementText = (debt: Pick<Debt, 'person' | 'direction' | 'currency'>, movement: Pick<DebtMovement, 'kind' | 'cents'>): string =>
  `${debtMovementTitle(debt, movement.kind)} ${debtMoney(movement.cents, debt.currency)}`;

export const debtReminderTitle = (debt: Pick<Debt, 'person' | 'direction' | 'currency'>, cents: number): string =>
  debt.direction === 'owe' ? `Pagar ${debtMoney(cents, debt.currency)} a ${debt.person}` : `Cobrar ${debtMoney(cents, debt.currency)} a ${debt.person}`;

/** «Copiar resumen»: the whole account as text, to paste it to the other person. */
export function debtStatement(debt: Debt, today: string): string {
  const summary = debtSummary(debt, today);
  const money = (cents: number) => debtMoney(cents, debt.currency);
  const rows = debtTimeline(debt.movements).reverse().map((row) => `${debtDayLabel(row.day, today)} · ${row.kind === 'loan' ? 'Préstamo' : 'Pago'} ${money(row.cents)} · queda ${money(row.leftAfterCents)}${row.note ? ` · ${row.note}` : ''}`);
  return [
    debtChatName(debt),
    `Préstamo: ${money(summary.lentCents)}`,
    `Pagado: ${money(summary.paidCents)}`,
    summary.settled ? 'Deuda pagada' : `Falta: ${money(summary.leftCents)}`,
    '',
    ...rows,
  ].join('\n');
}

/** «Debo en total», by currency: soles and dollars are never added up. */
export function debtTotals(debts: readonly Debt[], direction: DebtDirection, today: string): { currency: DebtCurrency; leftCents: number; count: number }[] {
  return (['PEN', 'USD'] as const)
    .map((currency) => {
      const open = debts.filter((debt) => debt.direction === direction && debt.currency === currency).map((debt) => debtSummary(debt, today)).filter((summary) => !summary.settled);
      return { currency, leftCents: open.reduce((sum, summary) => sum + summary.leftCents, 0), count: open.length };
    })
    .filter((total) => total.count > 0);
}

/** What deleting a debt's chat takes with it, said before doing it: on the phone and on the web. */
export const DEBT_DELETE_WARNING = 'Se borra la deuda con sus pagos y comprobantes, y su recordatorio deja de sonar. No se puede deshacer.';
