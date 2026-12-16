import { createContext, useContext, useState, type ReactNode } from 'react';
import { View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

/**
 * The width a column really has (One UI batch 3): beside the rail, or in the
 * side panel next to the list, the window lies. A column measures itself with
 * `onLayout` and what is drawn inside sizes its grids and cards from that.
 */
const AvailableWidthContext = createContext<number | null>(null);

export function MeasuredWidth({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const [width, setWidth] = useState<number | null>(null);
  return (
    <View style={[{ flex: 1 }, style]} onLayout={(event) => setWidth(Math.round(event.nativeEvent.layout.width))}>
      <AvailableWidthContext.Provider value={width}>{children}</AvailableWidthContext.Provider>
    </View>
  );
}

/** For a card narrower than the window that knows its width: a floating sheet. */
export function KnownWidth({ width, children }: { width: number; children: ReactNode }) {
  return <AvailableWidthContext.Provider value={width}>{children}</AvailableWidthContext.Provider>;
}

/** The measured column's width, or the window's outside one (a phone held upright, a full-screen modal). */
export function useAvailableWidth(): number {
  const measured = useContext(AvailableWidthContext);
  const { width } = useWindowDimensions();
  return measured ?? width;
}
