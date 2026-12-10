import { View } from 'react-native';

/** How much is paid, 0–100. */
export function ProgressBar({ percent }: { percent: number }) {
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} className="h-2 overflow-hidden rounded-full bg-primary/15">
      <View className="h-2 rounded-full bg-primary" style={{ width: `${percent}%` }} />
    </View>
  );
}
