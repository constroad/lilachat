import { useCallback, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { hasLedgerAction, type CollectionRow } from '@lilachat/shared';
import type { ServiceAskTarget } from '../useServiceAsk';
import { LedgerChatWeb } from './LedgerChatWeb';
import { useLedgerRows } from './useLedgerChat';

/**
 * «Registrar con Obrix» at the foot of a service's «Cobranza» (José 18/12, prototype `.fab`): it floats over the lists
 * and opens Obrix's chat as a window. Not drawn for who may run neither the payment nor the expense. The chat is made
 * when the window opens and goes when it closes; the focus comes back here.
 */
export function RegisterWithObrixWeb(props: { target: ServiceAskTarget; chatId?: string; service: CollectionRow; onSaved: () => void }) {
  const rows = useLedgerRows(props.target.jwt, props.target.spaceId);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    button.current?.focus();
  }, []);
  if (!hasLedgerAction(rows)) return null;
  return (
    <>
      <button ref={button} type="button" data-testid="registrar-con-obrix" onClick={() => setOpen(true)} className="sticky bottom-3 z-10 mt-1 flex min-h-[54px] shrink-0 items-center gap-2.5 self-center whitespace-nowrap rounded-full bg-badge px-[22px] text-[16px] font-extrabold text-on-badge shadow-lg shadow-badge/40 transition-transform active:scale-[0.975] motion-reduce:transition-none">
        <Sparkles size={20} />
        Registrar con Obrix
      </button>
      {open ? <LedgerChatWeb target={props.target} chatId={props.chatId} service={props.service} rows={rows} onSaved={props.onSaved} onClose={close} /> : null}
    </>
  );
}
