import { useEffect, useState, type ReactNode } from 'react';
import { WifiOff } from 'lucide-react';
import { LIVE_KEEPALIVE_MS, LOCATION_CARD, formatClock, liveStaleCaption, liveState, locationCardWords, locationMapLink, locationWazeLink, type LiveLocation } from '@lilachat/shared';
import { api } from '../api';
import { LiveMapDialog } from './LiveMapDialog';
import { TileMapWeb } from './TileMapWeb';

/**
 * «Now» while a live location lasts: once a keep-alive, so «Sin señal desde»
 * shows when the points stop (pending 12) and «Ya no comparte» when it ends.
 */
function useNowUntil(liveUntil: string | undefined): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!liveUntil || new Date(liveUntil).getTime() <= Date.now()) return undefined;
    const timer = setInterval(() => setNow(new Date()), LIVE_KEEPALIVE_MS);
    return () => clearInterval(timer);
  }, [liveUntil]);
  return now;
}

type Props = { location: LiveLocation; mio: boolean; live?: { jwt: string; chatId: string; seq: number }; /** The time and ticks, at the right of the row: the card has no bubble to carry them. */ time?: ReactNode };

const PILL = 'flex h-[34px] min-w-0 flex-1 items-center justify-center whitespace-nowrap rounded-full border border-outline/20 text-[13px] font-bold hover:bg-background';

/**
 * A location shared in the chat (José 17/12, prototype `out_o9/v5`; the APK's is `LocationCard.tsx`): a
 * card of its own, mine or the other's, with the map from edge to edge, what it is beside the time, and
 * «Maps» and «Waze» in one row. The web shows it; sending one is the phone's. A live one says until when,
 * and its author can stop it from here too; the phone then stops.
 */
export function LocationCardWeb({ location, mio, live, time }: Props) {
  const now = useNowUntil(location.endedAt ? undefined : location.liveUntil);
  const [mapOpen, setMapOpen] = useState(false);
  const stale = liveStaleCaption(location, now, formatClock);
  const words = locationCardWords(location, now, formatClock);
  return (
    <div data-testid="tarjeta-ubicacion" className="max-w-full overflow-hidden bg-surface text-on-surface" style={{ width: LOCATION_CARD.width, borderRadius: LOCATION_CARD.radius }}>
      {mapOpen ? <LiveMapDialog location={location} now={now} clock={formatClock} onClose={() => setMapOpen(false)} /> : null}
      {/* Pending 12: the map opens inside Obrix; «Abrir en Maps» goes to the maps site. */}
      <button type="button" data-testid="btn-ver-mapa" aria-label="Ver la ubicación en el mapa" onClick={() => setMapOpen(true)} className="block w-full">
        <TileMapWeb location={location} width={LOCATION_CARD.width} height={LOCATION_CARD.mapHeight} />
      </button>
      <p className="line-clamp-2 break-words px-3 pt-[9px] text-[14px] font-bold leading-[18px]">{words.title}</p>
      {/* The time beside the second line: at its side, «Ubicación en tiempo real» broke in two. */}
      <div className="flex items-end gap-2.5 px-3 pb-[9px] leading-[18px]">
        <div className="min-w-0 flex-1">
          {words.line ? <p data-testid="detalle-ubicacion" className="line-clamp-2 break-words text-[12px] text-on-surface-variant">{words.line}</p> : null}
          {stale ? <p data-testid="sin-senal" className="flex items-center gap-1 text-[12px] text-error"><WifiOff size={13} /> {stale}</p> : null}
        </div>
        {time}
      </div>
      <div className="flex gap-1.5 px-3 pb-2.5">
        <a data-testid="btn-abrir-mapa" href={locationMapLink(location)} target="_blank" rel="noopener noreferrer" className={PILL}>Abrir en Maps</a>
        <a data-testid="btn-abrir-waze" href={locationWazeLink(location)} target="_blank" rel="noopener noreferrer" className={PILL}>Abrir en Waze</a>
      </div>
      {mio && live && liveState(location, now) === 'live' ? <StopSharing {...live} /> : null}
    </div>
  );
}

function StopSharing({ jwt, chatId, seq }: { jwt: string; chatId: string; seq: number }) {
  const [stopping, setStopping] = useState(false);
  const stop = async () => {
    setStopping(true);
    await api(`/chats/${chatId}/locations/${seq}/stop`, { method: 'POST', jwt });
    setStopping(false);
  };
  return (
    <button type="button" data-testid="btn-dejar-de-compartir" disabled={stopping} onClick={() => void stop()} className="h-11 w-full pb-1 text-[14px] font-bold text-primary disabled:opacity-50">
      Dejar de compartir
    </button>
  );
}
