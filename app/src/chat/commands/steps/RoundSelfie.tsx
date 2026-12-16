import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Linking, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import type { LiveSelfieHandle } from '../LiveSelfie';
import { TextLink } from './stepPieces';

/** Native and untouched: `uploadFormPhoto` makes it lighter once (Portal's standard, 28/10). */
const PHOTO_QUALITY = 1;

/** The live front camera of a signing, round as the approved design (José 16/12); the page's button takes the photo. */
export const RoundSelfie = forwardRef<LiveSelfieHandle, { size: number; testID: string }>(function RoundSelfie({ size, testID }, ref) {
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);
  useImperativeHandle(ref, () => ({
    capture: async () => {
      const shot = await camera.current?.takePictureAsync({ quality: PHOTO_QUALITY }).catch(() => undefined);
      return shot?.uri ? { uri: shot.uri, mime: 'image/jpeg' } : null;
    },
  }), []);
  if (permission && !permission.granted) {
    const blocked = permission.canAskAgain === false;
    return (
      <View testID={testID} className="self-stretch rounded-[26px] bg-surface px-4 py-5">
        <Text className="text-center text-[17px] text-on-surface">Para firmar, la cámara tiene que estar prendida.</Text>
        <TextLink testID="btn-permitir-camara" label={blocked ? 'Abrir ajustes' : 'Permitir la cámara'} onPress={() => void (blocked ? Linking.openSettings() : requestPermission())} />
      </View>
    );
  }
  return (
    <View testID={testID} className="overflow-hidden bg-surface-variant" style={{ width: size, height: size, borderRadius: size / 2 }}>
      {permission?.granted ? <CameraView ref={camera} style={{ flex: 1 }} facing="front" /> : null}
      <View pointerEvents="none" className="absolute left-0 right-0 items-center" style={{ bottom: size * 0.16 }}>
        <View className="flex-row items-center gap-2 rounded-full bg-black/70 px-3.5 py-1.5">
          <View className="h-2.5 w-2.5 rounded-full bg-badge" />
          {/* Android measured it a hair short and dropped the last word (E2E 16/12). */}
          <Text numberOfLines={1} textBreakStrategy="simple" maxFontSizeMultiplier={1.2} className="pr-1 text-[15px] font-bold" style={{ color: 'white', flexShrink: 0 }}>Mira a la cámara</Text>
        </View>
      </View>
    </View>
  );
});
