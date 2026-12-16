import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Avatar } from '../ui/Avatar';
import { useColores } from '../ui/tema';

/** A voice call's ground: the prototype's deep violet fading to near-black, the same in both modes. */
export const CallBackdrop = memo(function CallBackdrop() {
  const colors = useColores();
  return (
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" pointerEvents="none">
      <Defs>
        <LinearGradient id="call" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors['call-top']} />
          <Stop offset="1" stopColor={colors['call-bottom']} />
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="100" height="100" fill="url(#call)" />
    </Svg>
  );
});

const FACE_SIZE = 120;

/** Who the call is with and how it goes: their photo or initials on their own tone, the name at 28 and the line under it. */
export function CallPerson(props: { name: string; caption: string; photo?: string; /** Their video is coming up behind: only the words. */ faceless?: boolean }) {
  return (
    <View className="items-center px-6">
      {props.faceless ? null : <Avatar nombre={props.name} foto={props.photo} tamano={FACE_SIZE} testID="foto-llamada" />}
      <Text className="mt-5 text-center text-[28px] font-extrabold leading-9 text-on-call" numberOfLines={2} testID="nombre-llamada">{props.name}</Text>
      <Text className="mt-1 text-center text-[15px] text-on-call/75" style={styles.clock} testID="estado-llamada">{props.caption}</Text>
    </View>
  );
}

const styles = StyleSheet.create({ clock: { fontVariant: ['tabular-nums'] } });
