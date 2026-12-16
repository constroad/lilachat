import { View } from 'react-native';

const HEIGHT = { row: 'h-[5px]', card: 'h-2' } as const;

/** How much is paid, 0–100: thin in a row of the list, thicker in the summary. */
export function ProgressBar({ percent, size = 'card' }: { percent: number; size?: keyof typeof HEIGHT }) {
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: percent }} className={`${HEIGHT[size]} overflow-hidden rounded-full bg-outline/15`}>
      <View className="h-full rounded-full bg-badge" style={{ width: `${percent}%` }} />
    </View>
  );
}
