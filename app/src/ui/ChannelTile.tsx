import { View } from 'react-native';
import { Hash, Lock } from 'lucide-react-native';
import { channelToneOf } from '@lilachat/shared';
import { AVATAR_TONE_CLASS } from './Avatar';
import { useColores } from './tema';

/** The prototype's tile: 44 with 15 of corner and a 20 icon (`.ico`); larger ones keep the proportion. */
const CORNER_RATIO = 0.34;
const ICON_RATIO = 0.46;
const SMALLEST_ICON = 20;

/** A channel's picture wherever it shows: a rounded square with # (or the lock of a private one) in white on the solid tone of its name. */
export function ChannelTile(props: { name: string | null | undefined; isPrivate?: boolean; size: number; testID?: string }) {
  const colors = useColores();
  const Icon = props.isPrivate ? Lock : Hash;
  return (
    <View testID={props.testID ?? 'canal-mosaico'} style={{ width: props.size, height: props.size, borderRadius: Math.round(props.size * CORNER_RATIO) }} className={`items-center justify-center ${AVATAR_TONE_CLASS[channelToneOf(props.name)]}`}>
      <Icon size={Math.max(SMALLEST_ICON, Math.round(props.size * ICON_RATIO) - 1)} color={colors['on-avatar']} />
    </View>
  );
}
