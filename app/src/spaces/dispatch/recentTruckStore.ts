import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';
import { withRecentTruck } from '@lilachat/shared';

const keyOf = (companyId: string) => `lilachat:dispatch-recent:${companyId}`;

/** The plates used last on this phone, by company. */
export function useRecentTrucks(companyId: string): { recent: string[]; remember: (truckId: string) => void } {
  const [recent, setRecent] = useState<string[]>([]);
  useEffect(() => {
    let here = true;
    AsyncStorage.getItem(keyOf(companyId)).then((raw) => {
      const kept: unknown = raw ? JSON.parse(raw) : [];
      if (here && Array.isArray(kept)) setRecent(kept.filter((id): id is string => typeof id === 'string'));
    }).catch(() => undefined);
    return () => { here = false; };
  }, [companyId]);
  const remember = useCallback((truckId: string) => setRecent((before) => {
    const next = withRecentTruck(before, truckId);
    AsyncStorage.setItem(keyOf(companyId), JSON.stringify(next)).catch(() => undefined);
    return next;
  }), [companyId]);
  return { recent, remember };
}
