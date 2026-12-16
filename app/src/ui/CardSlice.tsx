import type { ReactNode } from 'react';
import { View } from 'react-native';
import { ROW_LINE_CLASS } from './oneUi';

/** One row of a card inside a virtualized list: the card is drawn slice by slice, and the ends round its corners (`cardListItems`). */
export function CardSlice({ first, last, children }: { first: boolean; last: boolean; children: ReactNode }) {
  return (
    <View className={`mx-3 overflow-hidden bg-surface ${first ? 'rounded-t-[26px]' : ''} ${last ? 'mb-3 rounded-b-[26px]' : ''}`}>
      {first ? null : <View className={ROW_LINE_CLASS} />}
      {children}
    </View>
  );
}
