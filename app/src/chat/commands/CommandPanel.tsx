import { Pressable, ScrollView, Text, View } from 'react-native';
import type { CommandGroup } from '@lilachat/shared';
import { useOverBarRoom } from './useOverBarRoom';

/** Five rows and their padding; more than that scrolls. */
const PANEL_MAX_HEIGHT = 302;

/**
 * The commands over the bar (prototype `comandos`, José 16/12): one clean
 * floating card, no code letters nor capitals; the first match is tinted.
 * Tapping one writes «/command » and leaves the keyboard open for its text.
 */
export function CommandPanel(props: { groups: readonly CommandGroup[]; onPick: (command: string) => void }) {
  const maxHeight = useOverBarRoom(PANEL_MAX_HEIGHT);
  if (props.groups.length === 0 || maxHeight === 0) return null;
  const entries = props.groups.flatMap((group) => group.commands.map((entry) => ({ ...entry, appId: group.appId })));
  return (
    <View testID="panel-comandos" className="mx-2.5 mb-2 overflow-hidden rounded-[26px] bg-surface" style={{ elevation: 4 }}>
      <ScrollView style={{ maxHeight }} contentContainerStyle={{ padding: 6 }} keyboardShouldPersistTaps="always">
        {entries.map((entry, index) => (
          <Pressable
            key={`${entry.appId}:${entry.command}`}
            testID={`comando-${entry.command}`}
            accessibilityRole="button"
            accessibilityLabel={`/${entry.command}: ${entry.description}`}
            onPress={() => props.onPick(entry.command)}
            className={`min-h-[58px] justify-center rounded-[20px] px-3.5 py-2 ${index === 0 ? 'bg-background' : 'active:bg-background'}`}
          >
            <Text numberOfLines={1} className="text-[16px] font-bold text-on-surface">
              {`/${entry.command}`}
              {entry.usageHint ? <Text className="font-medium text-on-surface-variant">{` ${entry.usageHint}`}</Text> : null}
            </Text>
            <Text numberOfLines={1} className="mt-0.5 text-[13px] text-on-surface-variant">{entry.description}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
