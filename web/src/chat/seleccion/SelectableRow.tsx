import { Check } from 'lucide-react';
import { useContext, type ReactNode } from 'react';
import { ConversacionContext } from '../contextoDeLaConversacion';
import type { MensajeEnPantalla } from '../types';
import { isSelectable } from './messageSelection';
import { useRowSelection } from './useMessageSelection';

/**
 * A message row while choosing several (José 14/12): a check on the left and the
 * whole row is one button —a click adds or removes it, shift-click takes the
 * range, an album goes whole—. What cannot be forwarded dims and takes no clicks.
 */
export function SelectableRow({ message, group, children }: { message: MensajeEnPantalla; /** An album's seqs: chosen together. */ group?: readonly number[]; children: ReactNode }) {
  const controller = useContext(ConversacionContext)?.selection;
  const { active, chosen } = useRowSelection(controller?.store, message.seq);
  if (!controller || !active) return <>{children}</>;
  if (!isSelectable(message)) return <div className="pointer-events-none pl-8 opacity-50">{children}</div>;
  return (
    <div className={`relative flex items-center gap-2 rounded-lg transition-colors ${chosen ? 'bg-primary/10' : 'hover:bg-background/60'}`}>
      <span aria-hidden className={`ml-1 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 ${chosen ? 'border-primary bg-primary text-on-primary' : 'border-outline/50'}`}>
        {chosen ? <Check size={14} strokeWidth={3} /> : null}
      </span>
      <div className="pointer-events-none min-w-0 flex-1">{children}</div>
      <button
        type="button"
        data-testid={`elegir-${message.seq}`}
        aria-pressed={chosen}
        aria-label={chosen ? 'Quitar de la selección' : 'Seleccionar mensaje'}
        onClick={(event) => (group?.length ? controller.clickGroup(group) : controller.click(message.seq, event.shiftKey))}
        className="absolute inset-0 cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary"
      />
    </div>
  );
}
