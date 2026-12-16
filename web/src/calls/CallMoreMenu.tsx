import { useRef, useState, type ReactNode } from 'react';
import { AudioLines, Ellipsis } from 'lucide-react';
import { useDismiss } from '../ui/useDismiss';
import type { WebCall } from './useWebCall';

/**
 * «Más opciones» of the call (pending 3): the noise filter, in a panel over
 * the controls. Sharing the screen has its own button in the bar (José 16/12).
 */
export function CallMoreMenu({ call, button }: { call: WebCall; button: (props: { pressed: boolean; onClick: () => void; children: ReactNode }) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  useDismiss(open, panel, () => setOpen(false), { ignore: '[data-testid="btn-mas-opciones"]' });
  return (
    <>
      {button({ pressed: open, onClick: () => setOpen((was) => !was), children: <Ellipsis size={22} /> })}
      {open ? (
        <div ref={panel} role="menu" data-testid="menu-mas-opciones" className="absolute bottom-full left-1/2 z-20 mb-2 w-[min(330px,calc(100vw-32px))] -translate-x-1/2 rounded-[26px] bg-surface p-2 text-on-surface shadow-xl">
          <label className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl px-3 hover:bg-surface-variant">
            <AudioLines size={20} className="text-on-surface-variant" />
            <span className="flex-1">
              <span className="block text-[15px]">Cancelación de ruido</span>
              <span className="block text-[12px] text-on-surface-variant">Quita el ruido de fondo de tu micrófono</span>
            </span>
            <input type="checkbox" role="switch" data-testid="interruptor-cancelacion-ruido" checked={call.noiseSuppression} onChange={() => void call.setNoiseSuppression(!call.noiseSuppression)} className="h-5 w-5 accent-primary" />
          </label>
        </div>
      ) : null}
    </>
  );
}
