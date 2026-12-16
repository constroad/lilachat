import { Pressable, Text, View } from 'react-native';
import type { ShortcutRow } from '@lilachat/shared';
import { CardRows } from '../../ui/CardRows';
import { useColores } from '../../ui/tema';
import { AppLogo } from '../../spaces/apps/AppLogo';

const LOGO = 40;

/** The apps' actions as rows (prototype `rayo`, José 16/12): the app's logo, the action (a command in monospace) and the app. */
export function AppActionRows(props: { rows: readonly ShortcutRow[]; onPick: (row: ShortcutRow) => void; testPrefix: string }) {
  const colors = useColores();
  return (
    <CardRows>
      {props.rows.map((row) => (
        <Pressable key={`${row.appId}:${row.kind}:${row.key}`} testID={`${props.testPrefix}-${row.key}`} onPress={() => props.onPick(row)} android_ripple={{ color: colors.outline }} className="min-h-[60px] flex-row items-center gap-4 px-4 py-2">
          <AppLogo avatarUrl={row.avatarUrl} size={LOGO} />
          <View className="min-w-0 flex-1">
            <Text className={`text-[16px] font-bold text-on-surface ${row.kind === 'command' ? 'font-mono' : ''}`} numberOfLines={1}>{row.name}</Text>
            <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{row.appName}</Text>
          </View>
        </Pressable>
      ))}
    </CardRows>
  );
}
