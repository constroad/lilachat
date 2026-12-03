import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RTCView, type MediaStream } from 'react-native-webrtc';

/**
 * The call in Android's small window (José 13/11: «debería minimizarse como WhatsApp»): no
 * buttons (the window is too small to tap). Drawn in the app's own view, not in the call's Modal,
 * which is a dialog Android does not carry into the small window. A video call shows the other's
 * video (my own until theirs arrives); a voice call, who it is with and its clock (José 02/12).
 */
export function PipCallView(props: { video: boolean; remote: MediaStream | null; local: MediaStream | null; peerName: string; caption: ReactNode }) {
  const stream = props.video ? (props.remote ?? props.local) : null;
  return (
    <View testID="llamada-ventana-chica" style={StyleSheet.absoluteFill} className="items-center justify-center bg-black px-2">
      {stream ? <RTCView streamURL={stream.toURL()} objectFit="cover" mirror={!props.remote} zOrder={0} style={StyleSheet.absoluteFill} /> : null}
      {props.video ? null : (
        <>
          <Text className="text-center text-[15px] font-bold text-white" numberOfLines={2}>{props.peerName}</Text>
          <Text className="mt-1 text-center text-[12px] text-white/80" numberOfLines={1}>{props.caption}</Text>
        </>
      )}
    </View>
  );
}
