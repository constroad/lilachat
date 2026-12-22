import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ConditionsStore, KeptConditions } from '@lilachat/shared';

/** The last street and weather the server gave, for a site without signal (lilachat 22/12). One reading: never a trail. */
const KEY = 'lilachat:field-reading';

export const keptConditionsStore: ConditionsStore = {
  async read(): Promise<KeptConditions | null> {
    try {
      const raw = await AsyncStorage.getItem(KEY);
      const kept = raw ? (JSON.parse(raw) as KeptConditions) : null;
      return kept && typeof kept.lat === 'number' && typeof kept.lng === 'number' && typeof kept.at === 'number' && kept.conditions ? kept : null;
    } catch {
      return null;
    }
  },
  async write(kept: KeptConditions): Promise<void> {
    await AsyncStorage.setItem(KEY, JSON.stringify(kept)).catch(() => undefined);
  },
};

/** The session closed on this phone: where the person stood does not stay. */
export const forgetKeptConditions = (): Promise<void> => AsyncStorage.removeItem(KEY).catch(() => undefined);
