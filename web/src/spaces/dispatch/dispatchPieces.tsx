import { useState, type ReactNode } from 'react';
import { Check, CheckCircle2, Circle } from 'lucide-react';
import { letterOn, unitChecks, type PlantCompany, type PlantDispatch } from '@lilachat/shared';

/** The shapes the dispatches' screens share (prototype `out_o9/v13`). */
export const CARD = 'overflow-hidden rounded-[26px] bg-surface';
export const MAIN_BUTTON = 'flex min-h-[60px] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-[17px] font-bold text-on-primary disabled:opacity-40';
export const SOFT_BUTTON = 'flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-surface-variant px-4 text-[15px] font-bold disabled:opacity-40';
export const FIELD = 'min-h-[60px] w-full rounded-[26px] bg-surface px-5 text-[17px] font-semibold outline-none placeholder:font-normal placeholder:text-on-surface-variant focus:ring-2 focus:ring-primary';
export const BADGE = 'shrink-0 rounded-full px-3 py-1 text-[13px] font-bold';

/** Whose dispatch it is: its initials on its brand's color, and its name (José 16/12: also while a unit is being dispatched). */
export function CompanyMark({ company }: { company: PlantCompany }) {
  const tile = company.color ? { backgroundColor: company.color } : undefined;
  const letters = company.color && letterOn(company.color) === 'dark' ? 'text-black' : 'text-white';
  return (
    <span data-testid="empresa-del-despacho" className="inline-flex min-w-0 shrink-0 items-center gap-1.5 text-[13px] font-bold">
      <i aria-hidden style={tile} className={`grid h-6 min-w-6 place-items-center rounded-lg px-1 text-[11px] font-extrabold not-italic ring-1 ring-outline/20 ${company.color ? letters : 'bg-surface-variant text-on-surface'}`}>{company.short}</i>
      <span className="truncate">{company.name}</span>
    </span>
  );
}

/** Fixed under the header in every step, on the finish sheet's side and once it left. */
export const CompanyBand = ({ dispatch }: { dispatch: PlantDispatch }) => (
  <div data-testid="franja-empresa" className="mx-4 mb-2.5 flex min-h-[46px] shrink-0 items-center gap-2.5 rounded-full bg-surface px-3.5 py-2">
    <CompanyMark company={dispatch.company} />
    <span className="min-w-0 flex-1 truncate text-right text-sm text-on-surface-variant">{dispatch.client}</span>
  </div>
);

export const InfoRow = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex min-h-[54px] items-center gap-3 border-t border-outline/15 px-[18px] py-2 first:border-t-0">
    <span className="flex-1 text-[15px] text-on-surface-variant">{label}</span>
    <b className="text-right text-[15px]">{children}</b>
  </div>
);

export function Checks({ dispatch }: { dispatch: PlantDispatch }) {
  return (
    <div className={CARD} data-testid="revision-de-la-unidad">
      {unitChecks(dispatch).map((row) => (
        <div key={row.label} className="flex min-h-[54px] items-center gap-3 border-t border-outline/15 px-[18px] py-2 first:border-t-0">
          {row.done ? <CheckCircle2 size={22} className="shrink-0 text-primary" /> : <Circle size={22} className="shrink-0 text-on-surface-variant" />}
          <b className="flex-1 text-[15px]">{row.label}</b>
          <span className="text-right text-sm text-on-surface-variant">{row.value}</span>
        </div>
      ))}
    </div>
  );
}

const SITE_SHOWN = 34;
export function SiteLine({ site }: { site: string }) {
  const [whole, setWhole] = useState(false);
  if (!site) return null;
  const long = site.length > SITE_SHOWN;
  return (
    <p className="text-sm leading-5 text-on-surface-variant">
      Obra: {whole || !long ? site : `${site.slice(0, SITE_SHOWN)}…`}{' '}
      {long ? <button type="button" onClick={() => setWhole(!whole)} className="min-h-[28px] font-bold text-primary">{whole ? 'ver menos' : 'ver más'}</button> : null}
    </p>
  );
}

/** Which photos are left: a notice, never a stop. */
export const MomentsLeft = ({ text }: { text: string }) => <p data-testid="fotos-que-faltan" className="rounded-[20px] bg-warning/15 px-4 py-3 text-sm font-semibold leading-5">{text}</p>;

export const PickedCheck = () => <Check size={22} className="shrink-0 text-primary" />;
