import { forwardRef, useImperativeHandle, useRef } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Lens, useLensPermission, type LensHandle } from './Lens';

export type SelfieHandle = Pick<LensHandle, 'capture'>;

/** The live front camera of a signing, round as the approved design (José 16/12); the page's button takes the photo. */
export const SelfieRing = forwardRef<SelfieHandle, { size: number; testID: string }>(function SelfieRing({ size, testID }, ref) {
  const permission = useLensPermission();
  const lens = useRef<LensHandle>(null);
  useImperativeHandle(ref, () => ({ capture: async () => (await lens.current?.capture()) ?? null }), []);
  if (permission.denied) {
    return (
      <View testID={testID} className="self-stretch rounded-[26px] bg-surface px-4 py-5">
        <Text className="text-center text-[17px] text-on-surface">Para firmar, la cámara tiene que estar prendida.</Text>
        <Pressable testID="btn-permitir-camara" accessibilityRole="button" onPress={permission.ask} className="min-h-[56px] items-center justify-center px-3">
          <Text className="text-center text-[17px] font-bold text-primary">{permission.blocked ? 'Abrir ajustes' : 'Permitir la cámara'}</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <View testID={testID} className="overflow-hidden bg-surface-variant" style={{ width: size, height: size, borderRadius: size / 2 }}>
      {permission.granted ? <Lens ref={lens} front /> : null}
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
