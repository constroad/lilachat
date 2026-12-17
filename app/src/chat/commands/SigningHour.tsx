import { useEffect, useState } from 'react';
import { Text } from 'react-native';

const CLOCK_TICK_MS = 5_000;
/** Built once: Hermes builds a new formatter for every date string with options. */
const CLOCK = new Intl.DateTimeFormat('es-PE', { hour: 'numeric', minute: '2-digit', hour12: false });

/** The hour it is signed at, under the live selfie. */
export function SigningHour() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return <Text className="text-[40px] font-extrabold text-on-surface" style={{ fontVariant: ['tabular-nums'], letterSpacing: -1 }}>{CLOCK.format(now)}</Text>;
}
