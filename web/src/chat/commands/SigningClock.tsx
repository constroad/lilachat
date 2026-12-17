import { useEffect, useState, type ReactNode } from 'react';
import { MapPin } from 'lucide-react';
import { signingPlaceLine, type GeoPoint } from '@lilachat/shared';
import { usePlaceName, type PlaceLookup } from './usePlaceName';

const CLOCK_TICK_MS = 5_000;
const CLOCK = new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit', hour12: false });

/** Under the selfie of a signing: the hour and where it is being signed. `children` takes the place's line when it cannot be read. */
export function SigningClock({ point, onPlace, children }: { point: GeoPoint | null; onPlace?: PlaceLookup; children?: ReactNode }) {
  const [now, setNow] = useState(() => new Date());
  const place = usePlaceName(point, onPlace);
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="flex max-w-full flex-col items-center">
      <p className="text-[40px] font-extrabold leading-tight tabular-nums tracking-[-0.03em]">{CLOCK.format(now)}</p>
      {children ?? <p data-testid="lugar-de-la-firma" className="flex items-center gap-1.5 px-3 text-center text-[15px] text-on-surface-variant"><MapPin size={18} className="shrink-0" />{signingPlaceLine(point, place)}</p>}
    </div>
  );
}
