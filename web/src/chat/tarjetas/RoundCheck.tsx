import { Check } from 'lucide-react';

/** My vote, a task done: filled in the accent, or an empty ring. */
export const RoundCheck = ({ on }: { on: boolean }) => (
  <span aria-hidden className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full ${on ? 'bg-primary text-on-primary' : 'border-2 border-on-surface-variant/70'}`}>{on ? <Check size={14} strokeWidth={3.5} /> : null}</span>
);
