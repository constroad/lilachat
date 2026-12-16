import { Send, Trash2 } from 'lucide-react';
import { duracionDeVoz } from '@lilachat/shared';

/**
 * While recording: the red dot, the time, discard and send, like WhatsApp Web.
 * One UI (José 15/12): the bar's same glass pill, and send round 50 in the accent.
 */
export function BarraDeGrabacion(props: { ms: number; onCancelar: () => void; onEnviar: () => void }) {
  return (
    <div data-testid="barra-grabacion" className="flex items-end gap-2">
      <span className="flex min-h-[50px] min-w-0 flex-1 items-center gap-2 rounded-[25px] bg-surface/85 px-[5px] text-sm text-on-surface shadow-md backdrop-blur-xl">
        <button type="button" data-testid="btn-cancelar-grabacion" aria-label="Descartar la nota de voz" onClick={props.onCancelar} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-error hover:bg-error/5">
          <Trash2 size={20} />
        </button>
        <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-error" />
        <span className="tabular-nums" aria-live="polite">{duracionDeVoz(props.ms)}</span>
        <span className="truncate text-on-surface-variant">Grabando…</span>
      </span>
      <button type="button" data-testid="btn-enviar-grabacion" aria-label="Enviar la nota de voz" onClick={props.onEnviar} className="grid h-[50px] w-[50px] shrink-0 place-items-center rounded-full bg-primary text-on-primary shadow-md transition-transform active:scale-90">
        <Send size={20} />
      </button>
    </div>
  );
}
