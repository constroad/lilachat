import { Pressable, Text, View } from 'react-native';

/**
 * The tabs of an app's detail (pending 99, design c-04): the active one
 * underlined in the brand color. The chat info had them too, until it took the
 * segmented control (One UI, José 16/12).
 */
export function DetailTabBar<K extends string>(props: { tabs: readonly K[]; active: K; onChange: (tab: K) => void; labelOf: (tab: K) => string }) {
  return (
    <View testID="pestanas-detalle" className="mt-6 flex-row border-b border-t border-outline/10 bg-surface">
      {props.tabs.map((tab) => {
        const active = tab === props.active;
        return (
          <Pressable
            key={tab}
            testID={`pestana-detalle-${tab}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => props.onChange(tab)}
            className={`min-h-[52px] flex-1 items-center justify-center border-b-2 ${active ? 'border-primary' : 'border-transparent'}`}
          >
            <Text className={`text-[15px] ${active ? 'font-bold text-primary' : 'font-medium text-on-surface-variant'}`} numberOfLines={1}>{props.labelOf(tab)}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
