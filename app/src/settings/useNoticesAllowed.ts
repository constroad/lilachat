import { useCallback, useEffect, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { useAlVolver } from '../ui/useAlVolver';

/** Whether Android lets the notices through; `null` while it answers. Looked at again on coming back from its settings. */
export function useNoticesAllowed(visible: boolean): boolean | null {
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const look = useCallback(() => void Notifications.getPermissionsAsync().then((answer) => setAllowed(answer.granted)).catch(() => setAllowed(null)), []);
  useEffect(look, [look]);
  useAlVolver(visible, look);
  return allowed;
}
