import { FileText, Receipt } from 'lucide-react';
import { billingSummary, dayOf, dueStatus, expenseLine, expensesTotal, longDayOf, moneyOf, type BillingExpense, type BillingItem, type BillingPayment, type InvoiceRow, type ServiceBilling } from '@lilachat/shared';
import type { OpenSheetFile } from './RecordSheetWeb';
import { DETAIL_TONE } from './tones';

const Kicker = ({ children }: { children: string }) => <p className="font-mono text-[11px] font-bold uppercase tracking-[0.18em] text-on-surface-variant">{children}</p>;
const Pill = ({ label, tone }: { label: string; tone: keyof typeof DETAIL_TONE }) => <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${DETAIL_TONE[tone]}`}>{label}</span>;

function PaymentCondition({ billing, paidOff }: { billing: ServiceBilling; paidOff: boolean }) {
  const due = billing.isCredit && billing.dueAt && !paidOff ? dueStatus(billing.dueAt, new Date()) : null;
  return (
    <section data-testid="condicion-de-pago" className={`flex items-center gap-3 rounded-xl border border-outline/15 bg-surface p-4 ${billing.isCredit ? 'border-l-[3px] border-l-warning' : ''}`}>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2"><Kicker>Condición de pago</Kicker><Pill label={billing.isCredit ? 'Crédito' : 'Contado'} tone={billing.isCredit ? 'warn' : 'neutral'} /></div>
        <p className="mt-1.5 font-semibold">{billing.isCredit ? (billing.dueAt ? `Vence el ${longDayOf(billing.dueAt)}` : 'Sin fecha de vencimiento') : 'Al contado'}</p>
      </div>
      {due ? <span data-testid="vencimiento" className={`rounded-lg border px-2.5 py-1 text-[13px] font-bold ${DETAIL_TONE[due.tone]}`}>{due.label}</span> : null}
    </section>
  );
}

const Figure = (props: { label: string; value?: number; tone: string }) => (
  <div className="min-w-0">
    <p className={`text-[12px] ${props.tone}`}>{props.label}</p>
    <p className={`truncate text-base font-bold tabular-nums md:text-lg ${props.tone}`}>{props.value === undefined ? '—' : moneyOf(props.value)}</p>
  </div>
);

function CollectionState({ billing }: { billing: ServiceBilling }) {
  const summary = billingSummary(billing);
  return (
    <section data-testid="estado-de-cobranza" className="rounded-xl border border-outline/15 bg-surface p-4">
      <div className="flex items-center justify-between"><Kicker>Estado de cobranza</Kicker>{summary.progress !== undefined ? <span className="font-mono text-[13px] font-bold text-primary">{`${summary.progress} % cobrado`}</span> : null}</div>
      <div className="mt-3 grid grid-cols-3 gap-3 divide-x divide-outline/10">
        <Figure label="Total" value={billing.total} tone="text-on-surface" />
        <div className="pl-3"><Figure label="Cobrado" value={billing.collected} tone="text-en-linea" /></div>
        <div className="pl-3"><Figure label="Por cobrar" value={summary.pending} tone="text-warning" /></div>
      </div>
      {summary.progress !== undefined ? <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-background"><div className="h-full rounded-full bg-primary" style={{ width: `${summary.progress}%` }} /></div> : null}
      {summary.detraction !== undefined ? <p className="mt-3 flex justify-between border-t border-outline/10 pt-3 text-sm"><span className="text-on-surface-variant">{`Detracción ${summary.detractionPercent} %`}</span><span className="font-semibold tabular-nums">{moneyOf(summary.detraction)}</span></p> : null}
    </section>
  );
}

function Items({ items }: { items: BillingItem[] }) {
  if (!items.length) return null;
  return (
    <section data-testid="partidas" className="rounded-xl border border-outline/15 bg-surface p-4">
      <div className="flex justify-between"><Kicker>Partidas del servicio</Kicker><span className="text-[12px] text-on-surface-variant">{`${items.length} ${items.length === 1 ? 'partida' : 'partidas'}`}</span></div>
      <ul className="mt-2 divide-y divide-outline/10">
        {items.map((item, index) => (
          <li key={`${item.name}-${index}`} className="flex items-start gap-3 py-2.5">
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{item.name}</p>{item.total !== undefined ? <p className="text-[13px] tabular-nums text-on-surface-variant">{moneyOf(item.total)}</p> : null}</div>
            <Pill label={item.invoiced ? 'Facturada' : 'Por facturar'} tone={item.invoiced ? 'ok' : 'neutral'} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Payments({ payments }: { payments: BillingPayment[] }) {
  return (
    <section data-testid="pagos" className="rounded-xl border border-outline/15 bg-surface p-4">
      <Kicker>Pagos</Kicker>
      {payments.length ? (
        <ul className="mt-2 divide-y divide-outline/10">
          {payments.map((payment, index) => (
            <li key={`${payment.date}-${index}`} className="flex items-center gap-3 py-2.5">
              <div className="min-w-0 flex-1"><p className="font-bold tabular-nums">{moneyOf(payment.amount)}</p><p className="truncate text-[12px] text-on-surface-variant">{[dayOf(payment.date), payment.method, payment.reference].filter(Boolean).join(' · ')}</p></div>
              {payment.voucherUrl ? <a href={payment.voucherUrl} target="_blank" rel="noreferrer" data-testid={`comprobante-${index}`} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"><Receipt size={14} /> Comprobante</a> : null}
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-on-surface-variant">Todavía no hay pagos registrados.</p>}
    </section>
  );
}

/** One expense of the service (José 18/12, prototype `.mrow`): its tile, what it was, the day and who paid it, and the amount, marked when it is to be returned. */
function ExpenseRow({ expense, index, now }: { expense: BillingExpense; index: number; now: Date }) {
  return (
    <li data-testid="gasto" className="flex items-center gap-3 py-2.5">
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-[14px] bg-surface-variant"><Receipt size={19} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-bold leading-tight">{expense.description}</p>
        <p className="truncate text-[12.5px] text-on-surface-variant">{expenseLine(expense, now)}</p>
        {expense.voucherUrl ? <a href={expense.voucherUrl} target="_blank" rel="noreferrer" data-testid={`comprobante-gasto-${index}`} className="mt-0.5 inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"><Receipt size={14} /> Comprobante</a> : null}
      </div>
      <p className="flex shrink-0 flex-col items-end text-[15px] font-extrabold tabular-nums">
        {moneyOf(expense.amount)}
        {expense.reimbursable ? <em data-testid="gasto-por-devolver" className="text-[11.5px] font-bold not-italic text-warning">Por devolver</em> : null}
      </p>
    </li>
  );
}

/** What the service spent, under its payments. Not drawn when Portal does not send the expenses. */
function Expenses({ billing }: { billing: ServiceBilling }) {
  const { expenses } = billing;
  if (!expenses) return null;
  const now = new Date();
  return (
    <section data-testid="gastos" className="rounded-xl border border-outline/15 bg-surface p-4">
      <Kicker>{`Gastos · ${moneyOf(expensesTotal(billing))}`}</Kicker>
      {expenses.length ? (
        <ul className="mt-2 divide-y divide-outline/10">
          {expenses.map((expense, index) => <ExpenseRow key={`${expense.date}-${index}`} expense={expense} index={index} now={now} />)}
        </ul>
      ) : <p className="mt-2 text-sm text-on-surface-variant">Todavía no hay gastos registrados.</p>}
    </section>
  );
}

/** José 30/10 night: «¿las facturas van en cobranza?» — yes, each order's invoice, opened in the viewer. */
function Invoices({ invoices, onOpenFile }: { invoices: InvoiceRow[]; onOpenFile?: OpenSheetFile }) {
  if (!invoices.length) return null;
  return (
    <section data-testid="facturas" className="rounded-xl border border-outline/15 bg-surface p-4">
      <div className="flex justify-between"><Kicker>Facturas</Kicker><span className="text-[12px] text-on-surface-variant">{invoices.length}</span></div>
      <ul className="mt-2 divide-y divide-outline/10">
        {invoices.map((invoice) => (
          <li key={invoice.id} className="flex items-center gap-3 py-2.5">
            <div className="min-w-0 flex-1"><p className="text-sm font-semibold">{invoice.label}</p>{invoice.line ? <p className="truncate text-[12px] text-on-surface-variant">{invoice.line}</p> : null}</div>
            {invoice.url && onOpenFile ? <button type="button" data-testid={`factura-${invoice.id}`} onClick={() => onOpenFile({ url: invoice.url!, name: invoice.label })} className="inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"><FileText size={14} /> Ver</button> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** «Cobranza» of a service (design f-05): only reaches whoever may see it (admins, or marked in the channel). */
export function ServiceBillingWeb({ billing, invoices = [], onOpenFile }: { billing: ServiceBilling; invoices?: InvoiceRow[]; onOpenFile?: OpenSheetFile }) {
  return (
    <div data-testid="cobranza" className="flex flex-col gap-3">
      <PaymentCondition billing={billing} paidOff={billingSummary(billing).paidOff} />
      <CollectionState billing={billing} />
      <Invoices invoices={invoices} onOpenFile={onOpenFile} />
      <Items items={billing.items} />
      <Payments payments={billing.payments} />
      <Expenses billing={billing} />
    </div>
  );
}
