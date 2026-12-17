import { FileText, X } from 'lucide-react';
import { canCallOff } from '@lilachat/shared';
import { AnilloDeSubida } from './AnilloDeSubida';
import type { MensajeEnPantalla } from './types';

type Cancel = { clientKey: string; progress?: number; onCancel?: (clientKey: string) => void };

/** The × in the middle of the ring (17/12), like WhatsApp; gone once every byte is up. It lies over the picture, not inside it: a button does not go in another. */
export function CancelUpload({ clientKey, progress, onCancel }: Cancel) {
  if (!onCancel || !canCallOff(progress)) return null;
  return (
    <span className="pointer-events-none absolute inset-0 grid place-items-center">
      <button type="button" data-testid={`cancelar-subida-${clientKey}`} aria-label="Cancelar el envío" title="Cancelar el envío" onClick={() => onCancel(clientKey)} className="pointer-events-auto grid h-11 w-11 place-items-center rounded-full text-white">
        <X size={18} aria-hidden />
      </button>
    </span>
  );
}

/** A document on its way: its name, its ring and the ×. It had nothing to show until it arrived. */
export function FileGoingUp({ message, onCancel }: { message: MensajeEnPantalla; onCancel?: Cancel['onCancel'] }) {
  return (
    <div data-testid={`subiendo-${message.clientKey}`} className="mb-1 flex min-w-[200px] items-center gap-3">
      <span className="relative h-11 w-11 shrink-0">
        <AnilloDeSubida razon={message.progreso} />
        <CancelUpload clientKey={message.clientKey} progress={message.progreso} onCancel={onCancel} />
      </span>
      <span className="flex min-w-0 items-center gap-1.5"><FileText size={16} className="shrink-0" aria-hidden /><span className="truncate">{message.media?.fileName ?? 'Archivo'}</span></span>
    </div>
  );
}
