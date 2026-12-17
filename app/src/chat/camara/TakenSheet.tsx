import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import { Image } from 'expo-image';
import { Check, Play, X } from 'lucide-react-native';
import type { BurstShot, BurstState } from '@lilachat/shared';
import type { Size } from './cameraLayout';
import type { BurstSession } from './useBurst';
import { VideoPreview } from './VideoPreview';

const COLUMNS = 3;
const GAP = 8;
const FLOAT_GAP = 10;
const MAX_WIDTH = 560;
const GRID_SHARE = 0.4;
const STATE_LABEL: Record<BurstState, string> = { sending: 'Subiendo…', sent: 'Lista', kept: 'Sin señal', failed: 'No subió' };
const FILL = { width: '100%' as const, height: '100%' as const };

type Props = { burst: BurstSession; screen: Size; bottom: number; /** The one seen big; the camera's «back» closes it first. */ big: string | null; onBig: (key: string | null) => void; onClose: () => void };

/**
 * «Lo que tomaste»: every shot with how it went, its ✕ and a look at it big. Drawn in the camera's own window: two
 * Android modals do not stack well.
 */
export function TakenSheet({ burst, screen, bottom, big, onBig, onClose }: Props) {
  const [width, setWidth] = useState(0);
  const size = width ? Math.floor((width - GAP * (COLUMNS - 1)) / COLUMNS) : 0;
  const shown = burst.shots.find((shot) => shot.key === big);
  const remove = (key: string) => {
    burst.remove(key);
    if (burst.shots.length === 1) onClose();
  };
  return (
    <View testID="lo-que-tomaste" accessibilityViewIsModal className="absolute inset-0 justify-end">
      <Pressable accessibilityLabel="Cerrar" onPress={onClose} className="bg-black/50" style={StyleSheet.absoluteFill} />
      <View className="self-center rounded-[30px] bg-surface px-4 pb-4 pt-5" style={{ width: Math.min(screen.width - FLOAT_GAP * 2, MAX_WIDTH), marginBottom: bottom }}>
        <Text accessibilityRole="header" className="px-2 pb-3 text-[18px] font-extrabold text-on-surface">Lo que tomaste</Text>
        <ScrollView style={{ maxHeight: screen.height * GRID_SHARE, flexGrow: 0 }} onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
          <View className="flex-row flex-wrap" style={{ gap: GAP }}>
            {size ? burst.shots.map((shot, index) => <ShotTile key={shot.key} shot={shot} at={index + 1} size={size} onOpen={() => onBig(shot.key)} onRemove={burst.canRemove(shot.key) ? () => remove(shot.key) : null} />) : null}
          </View>
        </ScrollView>
        <Pressable testID="seguir-tomando" accessibilityRole="button" onPress={onClose} className="mt-4 min-h-[56px] items-center justify-center rounded-full bg-primary px-4">
          <Text className="text-[17px] font-bold text-on-primary">Seguir tomando</Text>
        </Pressable>
      </View>
      {shown ? <BigShot shot={shown} onClose={() => onBig(null)} /> : null}
    </View>
  );
}

function ShotTile({ shot, at, size, onOpen, onRemove }: { shot: BurstShot; at: number; size: number; onOpen: () => void; onRemove: (() => void) | null }) {
  return (
    <View className="overflow-hidden rounded-[22px] bg-surface-variant" style={{ width: size, height: size }}>
      <Pressable testID={`toma-${at}`} accessibilityRole="button" accessibilityLabel={`Ver ${shot.video ? 'el video' : 'la foto'} ${at}. ${STATE_LABEL[shot.state]}`} onPress={onOpen} style={FILL}>
        <Image source={{ uri: shot.uri }} style={FILL} contentFit="cover" />
        {shot.video ? <View className="absolute inset-0 items-center justify-center"><View className="rounded-full bg-black/55 p-2"><Play size={20} color="white" /></View></View> : null}
        <View className={`absolute inset-x-0 bottom-0 min-h-[24px] flex-row items-center justify-center gap-1 px-1 py-1 ${shot.state === 'failed' ? 'bg-error' : 'bg-black/60'}`}>
          {shot.state === 'sending' ? <ActivityIndicator size="small" color="white" /> : shot.state === 'sent' ? <Check size={14} color="white" /> : null}
          <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="shrink text-[12px] font-bold" style={{ color: 'white' }}>{STATE_LABEL[shot.state]}</Text>
        </View>
      </Pressable>
      {onRemove ? <Pressable testID={`quitar-toma-${at}`} accessibilityRole="button" accessibilityLabel={`Quitar ${shot.video ? 'el video' : 'la foto'} ${at}`} onPress={onRemove} className="absolute right-0 top-0 h-12 w-12 items-center justify-center"><View className="h-7 w-7 items-center justify-center rounded-full bg-black/60"><X size={16} color="white" /></View></Pressable> : null}
    </View>
  );
}

function BigShot({ shot, onClose }: { shot: BurstShot; onClose: () => void }) {
  return (
    <View testID="toma-grande" className="absolute inset-0 bg-black">
      {shot.video ? <VideoPreview uri={shot.uri} fit="contain" controls /> : <Pressable accessibilityLabel="Cerrar la foto" onPress={onClose} style={FILL}><Image source={{ uri: shot.uri }} style={FILL} contentFit="contain" /></Pressable>}
      <Pressable testID="cerrar-toma-grande" accessibilityRole="button" accessibilityLabel="Cerrar" onPress={onClose} className="absolute right-4 top-12 h-12 w-12 items-center justify-center rounded-full bg-black/55"><X size={24} color="white" /></Pressable>
    </View>
  );
}
