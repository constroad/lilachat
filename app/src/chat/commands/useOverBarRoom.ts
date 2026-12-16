import { useWindowDimensions } from 'react-native';
import { useKeyboardState } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { overBarRoom } from './overBarRoom';

export function useOverBarRoom(wanted: number): number {
  const { height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  const keyboardHeight = useKeyboardState((state) => (state.isVisible ? state.height : 0));
  return overBarRoom({ windowHeight: height, keyboardHeight, topInset: top }, wanted);
}
