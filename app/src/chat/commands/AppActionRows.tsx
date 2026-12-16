import { useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { quickActionLayout, sharesItsName, type ShortcutRow } from '@lilachat/shared';
import { CardRows } from '../../ui/CardRows';
import { useColores } from '../../ui/tema';
import { ActionGlyph } from './ActionGlyph';
import { rememberActionUse, useActionUses } from './actionUses';

type Props = { rows: readonly ShortcutRow[]; onPick: (row: ShortcutRow) => void; testPrefix: string };
const keyOf = (row: ShortcutRow) => `${row.appId}:${row.kind}:${row.key}`;

function inPairs(rows: readonly ShortcutRow[]): ShortcutRow[][] {
  return rows.reduce<ShortcutRow[][]>((pairs, row, index) => (index % 2 ? [...pairs.slice(0, -1), [...pairs[pairs.length - 1]!, row]] : [...pairs, [row]]), []);
}

/** The actions of a ⚡ (prototype `rayo`, José 16/12): the four used most, big; the rest, and the commands, in rows. */
export function AppActionRows(props: Props) {
  const colors = useColores();
  const uses = useActionUses();
  // Picking one counts it and the store announces it: the order must not move under the finger.
  const picked = useRef(false);
  const usesShown = useRef(uses);
  if (!picked.current) usesShown.current = uses;
  const { tiles, list } = quickActionLayout(props.rows, usesShown.current);
  const pick = (row: ShortcutRow) => {
    picked.current = true;
    rememberActionUse(row);
    props.onPick(row);
  };
  const appLine = (row: ShortcutRow) => (sharesItsName(props.rows, row) ? <Text className="text-[13px] text-on-surface-variant" numberOfLines={1}>{row.appName}</Text> : null);
  return (
    <View style={{ gap: 12 }}>
      {tiles.length ? (
        <View style={{ gap: 10 }}>
          {inPairs(tiles).map((pair) => (
            <View key={keyOf(pair[0]!)} className="flex-row" style={{ gap: 10 }}>
              {pair.map((row) => (
                <Pressable key={keyOf(row)} testID={`${props.testPrefix}-${row.key}`} accessibilityRole="button" onPress={() => pick(row)} android_ripple={{ color: colors.outline }} className="min-h-[104px] flex-1 justify-between overflow-hidden rounded-[26px] bg-surface p-4" style={{ gap: 8 }}>
                  <ActionGlyph row={row} size="tile" />
                  <View>
                    <Text className="text-[16px] font-extrabold leading-5 text-on-surface">{row.name}</Text>
                    {appLine(row)}
                  </View>
                </Pressable>
              ))}
            </View>
          ))}
        </View>
      ) : null}
      {list.length ? (
        <CardRows>
          {list.map((row) => (
            <Pressable key={keyOf(row)} testID={`${props.testPrefix}-${row.key}`} accessibilityRole="button" onPress={() => pick(row)} android_ripple={{ color: colors.outline }} className="min-h-[62px] flex-row items-center gap-4 px-4 py-2">
              <ActionGlyph row={row} size="row" />
              <View className="min-w-0 flex-1">
                <Text className="text-[16px] font-bold text-on-surface" numberOfLines={1}>{row.name}</Text>
                {appLine(row)}
              </View>
              <ChevronRight size={20} color={colors['on-surface-variant']} />
            </Pressable>
          ))}
        </CardRows>
      ) : null}
    </View>
  );
}
