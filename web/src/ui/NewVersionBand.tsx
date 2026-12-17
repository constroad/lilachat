import { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { hasUnsavedWork } from '../local/unsavedWork';
import { WEB_VERSION_RECHECK_MS } from './newVersion';
import { useWebUpdate } from './webUpdate';

/**
 * «Hay una versión nueva», the only one on screen (pending 61), over ANY screen (José 17/12: it lived on
 * top of the Personal list, so nobody inside a space saw it). A pill under the header, as the app's
 * (`UpdatePromptHost`): it covers neither the way back nor the field. It never reloads over something
 * half written or not sent yet. Put off, it comes back in half an hour.
 */
export function NewVersionBand() {
  const { available, updating, update } = useWebUpdate();
  const [putOff, setPutOff] = useState(false);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!putOff) return undefined;
    const timer = setTimeout(() => setPutOff(false), WEB_VERSION_RECHECK_MS);
    return () => clearTimeout(timer);
  }, [putOff]);
  if (!available || putOff) return null;
  const reload = () => {
    if (hasUnsavedWork()) return setBlocked(true);
    setBlocked(false);
    update();
  };
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+66px)] z-40 flex justify-center px-3">
      <div data-testid="banda-version-nueva" role="status" className="pointer-events-auto flex max-w-full items-center gap-2 rounded-[22px] bg-surface py-1 pl-4 pr-1 text-on-surface shadow-lg ring-1 ring-outline/15">
        <RefreshCw size={15} className={`shrink-0 text-primary ${updating ? 'animate-spin' : ''}`} aria-hidden />
        <span className="min-w-0 text-[13px] font-semibold leading-[18px]">{blocked ? 'Termina lo que estás llenando o enviando y recarga.' : updating ? 'Instalando la versión nueva…' : 'Hay una versión nueva'}</span>
        <button type="button" data-testid="btn-recargar-version" disabled={updating} onClick={reload} className="h-9 shrink-0 rounded-full bg-on-surface px-4 text-[13px] font-bold text-surface disabled:opacity-70">
          {updating ? 'Actualizando…' : 'Recargar'}
        </button>
        {updating ? null : (
          <button type="button" data-testid="btn-version-ahora-no" aria-label="Ahora no" onClick={() => setPutOff(true)} className="grid h-11 w-9 shrink-0 place-items-center text-on-surface-variant">
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
