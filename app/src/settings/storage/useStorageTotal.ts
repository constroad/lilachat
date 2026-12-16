import { useEffect, useState } from 'react';
import { formatBytes } from '@lilachat/shared';
import { measure } from './useLocalStorage';

/** After the tab has painted: it walks the folders of the cache. */
const AFTER_PAINT_MS = 800;

/** «1,2 GB» on the Almacenamiento row. Measured the first time «Ajustes» shows and after each visit to its screen (`visits`). */
export function useStorageTotal(visible: boolean, visits: number): string | undefined {
  const [measured, setMeasured] = useState<{ text: string; visits: number } | null>(null);
  const stale = measured?.visits !== visits;
  useEffect(() => {
    if (!visible || !stale) return;
    const timer = setTimeout(() => {
      void measure()
        .then(({ total }) => setMeasured({ text: formatBytes(total), visits }))
        .catch((error: unknown) => console.warn('[storage] could not measure:', error instanceof Error ? error.message : error));
    }, AFTER_PAINT_MS);
    return () => clearTimeout(timer);
  }, [visible, stale, visits]);
  return measured?.text;
}
