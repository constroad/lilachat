import { X } from 'lucide-react';
import { offlineAreaLabel, offlinePackText, type OfflineBounds, type OfflinePackState } from '@lilachat/shared';

const BUTTON = 'flex min-h-[48px] w-full items-center justify-center rounded-xl px-4 text-[15px] font-semibold';

/**
 * «Bajar mapa para usar sin señal» on the web (José 30/12, same panel as the APK's sheet): the zone's base map kept in
 * the browser, its progress and size, and «Borrar». The tramos and drawings are kept on their own when the map opens.
 */
export function OfflineMapPanel(props: { area: OfflineBounds | null; state: OfflinePackState; onDownload: () => void; onRemove: () => void; onClose: () => void }) {
  const { state, area } = props;
  const text = offlinePackText(state);
  const percent = state.kind === 'downloading' ? Math.max(2, Math.min(100, state.percent)) : 0;
  return (
    <section data-testid="mapa-sin-senal-hoja" className="space-y-3 p-4">
      <header className="flex items-center justify-between">
        <h2 className="text-[17px] font-bold text-on-surface">Mapa sin señal</h2>
        <button type="button" data-testid="mapa-sin-senal-cerrar" aria-label="Cerrar" onClick={props.onClose} className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-background"><X size={20} /></button>
      </header>
      <div>
        <p data-testid="mapa-sin-senal-estado" className="text-[16px] font-bold text-on-surface">{text.title}</p>
        <p data-testid="mapa-sin-senal-detalle" className="text-[14px] text-on-surface-variant">{text.detail}</p>
      </div>
      {state.kind === 'downloading' ? (
        <div className="h-2 overflow-hidden rounded-full bg-surface-variant"><div className="h-2 rounded-full bg-primary transition-[width]" style={{ width: `${percent}%` }} /></div>
      ) : null}
      <p className="text-[13px] text-on-surface-variant">
        {area ? `Zona de ${offlineAreaLabel(area)} alrededor de la obra. Los tramos, las progresivas y los dibujos se guardan solos cada vez que abres el mapa.` : 'Primero dibuja los tramos de la obra: el mapa se baja alrededor de ellos.'}
      </p>
      {area && (state.kind === 'none' || state.kind === 'failed') ? (
        <button type="button" data-testid="mapa-sin-senal-bajar" onClick={props.onDownload} className={`${BUTTON} bg-primary text-on-primary`}>{state.kind === 'failed' ? 'Reintentar' : 'Bajar mapa'}</button>
      ) : null}
      {state.kind === 'ready' ? (
        <button type="button" data-testid="mapa-sin-senal-borrar" onClick={props.onRemove} className={`${BUTTON} border border-error/40 text-error`}>Borrar mapa guardado</button>
      ) : null}
    </section>
  );
}
