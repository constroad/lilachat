import type { InputHTMLAttributes, ReactNode } from 'react';
import { CalendarDays, ChevronRight, CircleCheck, Droplet, Droplets, Loader2, Mountain, MountainSnow, Pencil, Ruler, Search, SlidersHorizontal, Truck, type LucideIcon } from 'lucide-react';
import { avatarToneOf, initialsOfName, type StepIcon } from '@lilachat/shared';
import { AVATAR_TONE_BACKGROUND } from '../../../ui/Avatar';

/** The pieces every question is made of (prototype v13): big, one per line. The APK's twin has the same names. */
const ICONS: Partial<Record<StepIcon, LucideIcon>> = { material: Mountain, quarry: MountainSnow, carrier: Truck, tank: Droplet, measure: Ruler, refill: Droplets, adjust: SlidersHorizontal };
export const optionIcon = (icon: StepIcon | undefined): LucideIcon | undefined => (icon ? ICONS[icon] : undefined);

export function Question({ children }: { children: string }) {
  return <h2 data-testid="pregunta" className="text-balance px-2 pb-1 pt-2 text-[29px] font-extrabold leading-[1.15] tracking-[-0.025em]">{children}</h2>;
}

export function IconSquare(props: { icon?: LucideIcon; initials?: string }) {
  if (props.initials) return <span className={`grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[18px] text-[16px] font-extrabold text-on-avatar ${AVATAR_TONE_BACKGROUND[avatarToneOf(props.initials)]}`}>{initialsOfName(props.initials)}</span>;
  const Icon = props.icon;
  return Icon ? <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-[18px] bg-background"><Icon size={26} /></span> : null;
}

/** How full a tank is, drawn when the app sends it. */
export function TankLevel({ level, color }: { level: number; color?: string }) {
  return <span aria-hidden className="flex h-[60px] w-11 shrink-0 items-end overflow-hidden rounded-[14px] bg-background"><span className={`block w-full ${color ? '' : 'bg-primary'}`} style={{ height: `${Math.round(level * 100)}%`, ...(color ? { backgroundColor: color } : {}) }} /></span>;
}

export function BigOption(props: { testId: string; title: string; lines?: readonly string[]; dates?: string; lead?: ReactNode; picked?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" data-testid={props.testId} aria-pressed={props.picked === true} disabled={props.disabled} onClick={props.onClick} className={`flex min-h-[84px] w-full shrink-0 items-center gap-4 rounded-[26px] border-2 bg-surface px-4 py-3 text-left outline-none transition-transform focus-visible:border-primary active:scale-[0.99] disabled:opacity-55 motion-reduce:transition-none ${props.picked ? 'border-primary' : 'border-transparent hover:border-outline/25'}`}>
      {props.lead}
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[19px] font-bold leading-6">{props.title}</span>
        {(props.lines ?? []).map((line) => <span key={line} className="mt-0.5 block break-words text-[15px] text-on-surface-variant">{line}</span>)}
        {props.dates ? <span className="mt-0.5 flex items-center gap-1.5 text-[15px] font-semibold tabular-nums"><CalendarDays size={16} className="shrink-0 text-on-surface-variant" />{props.dates}</span> : null}
      </span>
      {props.picked ? <CircleCheck size={26} className="shrink-0 text-primary" /> : <ChevronRight size={24} className="shrink-0 text-on-surface-variant" />}
    </button>
  );
}

const FIELD_BOX = 'flex shrink-0 items-center gap-3 rounded-[26px] border-2 border-transparent bg-surface px-5 focus-within:border-primary';

export function SearchBox(props: { value: string; placeholder: string; onChange: (text: string) => void }) {
  return (
    <label className={`${FIELD_BOX} min-h-[64px]`}>
      <Search size={24} className="shrink-0" />
      <input data-testid="buscar-opcion" aria-label={props.placeholder} value={props.value} onChange={(event) => props.onChange(event.target.value)} placeholder={props.placeholder} autoComplete="off" className="min-w-0 flex-1 bg-transparent text-[19px] font-semibold outline-none placeholder:font-medium placeholder:text-on-surface-variant" />
    </label>
  );
}

/** What is answered, above the question and always editable. */
export function AnsweredPills(props: { answers: readonly { key: string; label: string; text: string }[]; onOpen: (key: string) => void }) {
  if (!props.answers.length) return null;
  return (
    <div data-testid="respuestas" className="flex flex-wrap gap-2 pt-1">
      {props.answers.map((answer) => (
        <button key={answer.key} type="button" data-testid={`respuesta-${answer.key}`} aria-label={`Cambiar ${answer.label}: ${answer.text}`} onClick={() => props.onOpen(answer.key)} className="flex min-h-[48px] max-w-full items-center gap-2 rounded-full bg-surface px-4 text-[15px] font-bold">
          <span className="truncate">{answer.text}</span>
          <Pencil size={16} className="shrink-0 text-primary" />
        </button>
      ))}
    </div>
  );
}

export function QuickAnswers(props: { options: readonly string[]; value: unknown; onPick: (text: string) => void }) {
  if (!props.options.length) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {props.options.map((option) => {
        const on = String(props.value ?? '') === option;
        return <button key={option} type="button" data-testid={`rapida-${option}`} aria-pressed={on} onClick={() => props.onPick(option)} className={`min-h-[56px] rounded-full px-5 text-[17px] font-bold ${on ? 'bg-burbuja-propia text-on-burbuja-propia' : 'bg-surface'}`}>{option}</button>;
      })}
    </div>
  );
}

type InputProps = Pick<InputHTMLAttributes<HTMLInputElement>, 'placeholder' | 'inputMode' | 'maxLength' | 'type' | 'autoComplete'>;
export function BigInput(props: InputProps & { testId: string; value: unknown; unit?: string; multiline?: boolean; onChange: (text: string) => void; onEnter?: () => void }) {
  const { testId, value, unit, multiline, onChange, onEnter, ...input } = props;
  const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  if (multiline) return <label className={`${FIELD_BOX} py-3.5`}><textarea data-testid={testId} aria-label={props.placeholder} rows={3} maxLength={props.maxLength} value={text} placeholder={props.placeholder} onChange={(event) => onChange(event.target.value)} className="w-full resize-none bg-transparent text-[18px] font-semibold outline-none placeholder:font-medium placeholder:text-on-surface-variant" /></label>;
  return (
    <label className={`${FIELD_BOX} min-h-[84px]`}>
      <input data-testid={testId} aria-label={props.placeholder} {...input} onFocus={(event) => props.inputMode === 'decimal' && event.target.select()} value={text} onChange={(event) => onChange(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && onEnter?.()} className="min-w-0 flex-1 bg-transparent text-[28px] font-extrabold tracking-tight outline-none placeholder:text-[20px] placeholder:font-medium placeholder:tracking-normal placeholder:text-on-surface-variant" />
      {unit ? <span className="text-[22px] font-bold text-on-surface-variant">{unit}</span> : null}
    </label>
  );
}

/** The button of a step: the prototype's ink, 64 px, always with what it does. */
export function StepButton(props: { testId: string; label: string; icon?: LucideIcon; busy?: boolean; disabled?: boolean; onClick: () => void }) {
  const Icon = props.icon;
  return (
    <button type="button" data-testid={props.testId} aria-busy={props.busy === true} disabled={props.disabled || props.busy} onClick={props.onClick} className="flex min-h-[64px] w-full items-center justify-center gap-2.5 rounded-full bg-burbuja-propia px-5 py-2 text-[18px] font-bold text-on-burbuja-propia outline-none ring-primary ring-offset-2 ring-offset-background focus-visible:ring-2 disabled:opacity-50">
      {props.busy ? <Loader2 size={24} className="animate-spin" /> : Icon ? <Icon size={24} /> : null}
      {props.label}
    </button>
  );
}

export function TextLink(props: { testId: string; label: string; disabled?: boolean; onClick: () => void }) {
  return <button type="button" data-testid={props.testId} disabled={props.disabled} onClick={props.onClick} className="min-h-[52px] w-full shrink-0 rounded-full px-4 text-center text-[17px] font-bold text-primary hover:bg-primary/5 disabled:opacity-50">{props.label}</button>;
}

export const Hint = ({ children }: { children: string }) => <p className="px-3 text-center text-[15px] text-on-surface-variant">{children}</p>;
export const StepError = ({ text }: { text?: string }) => (text ? <p role="alert" data-testid="error-del-paso" className="px-3 text-[16px] font-semibold text-error">{text}</p> : null);
