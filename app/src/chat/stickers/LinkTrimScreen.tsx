import { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { VideoView } from 'expo-video';
import { ArrowLeft, Pause, Play, Repeat, Volume2, VolumeX } from 'lucide-react-native';
import { absoluteTenths, clipLengthChip, cropXAfterDrag, initialLinkTrim, pictureRect, squareOnScreen, type ScreenRect, nudgeTrim, STICKER_LINK_NUDGE_MS, zoomWindowOf, type LinkTrim, type StickerLinkFrame, type StickerLinkPreview } from '@lilachat/shared';
import { BASE_URL } from '../../api/client';
import { Modal } from '../../ui/Modal';
import { Segmentado } from '../../ui/Segmentado';
import { useColores } from '../../ui/tema';
import { useMargenes } from '../../ui/useMargenes';
import { LinkTrimTimeline } from './LinkTrimTimeline';
import { useLinkPreview, type LinkPreview } from './useLinkPreview';
import { Alert } from '../../ui/ask/alert';

/** The preview is 16:9 as in the design; on a tablet or turned, it never takes more than this share of the height. */
const PREVIEW_ASPECT = 16 / 9;
const PREVIEW_HEIGHT_SHARE = 0.42;
const CONTENT_MAX_WIDTH = 720;
const FRAMING = [
  { key: 'square', etiqueta: 'Encuadre: Cuadrado', testID: 'encuadre-cuadrado' },
  { key: 'full', etiqueta: 'Completo', testID: 'encuadre-completo' },
] as const;

type Props = { preview: StickerLinkPreview; startHintMs: number | null; onBack: () => void; onNext: (trim: LinkTrim, frame: StickerLinkFrame, cropX: number) => Promise<string | null> };

/**
 * «Recortar» (José 06/12, design sl-07): the light preview in a loop with
 * play, loop and sound; «Cuadrado» or «Completo»; the whole video's bar and
 * 20 s of filmstrip with two handles; INICIO and FIN with ±0,1 s; and
 * «4,5 s · máx. 6 s». «Siguiente» asks the server for the clip and opens the
 * sticker editor that already exists.
 */
export function LinkTrimScreen(props: Props) {
  const margins = useMargenes();
  const { width, height } = useWindowDimensions();
  const first = useMemo(() => initialLinkTrim(props.preview, props.startHintMs), [props.preview, props.startHintMs]);
  const [trim, setTrim] = useState<LinkTrim>(first ?? { startMs: 0, endMs: props.preview.durationMs });
  const [zoom, setZoom] = useState(() => zoomWindowOf(trim, props.preview.durationMs));
  const [frame, setFrame] = useState<StickerLinkFrame>('square');
  const [cropX, setCropX] = useState(0.5);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(first ? '' : 'Ese video es muy corto para un sticker.');
  const preview = useLinkPreview(`${BASE_URL}${props.preview.videoUrl}`, trim);
  const boxWidth = Math.min(width, CONTENT_MAX_WIDTH);
  const box = { width: boxWidth, height: Math.min(boxWidth / PREVIEW_ASPECT, height * PREVIEW_HEIGHT_SHARE) };

  // The filmstrip's 20 s follow the trim only when the finger lets go: while it drags, the strip stays still.
  const commit = (next: LinkTrim) => {
    setTrim(next);
    setZoom(zoomWindowOf(next, props.preview.durationMs));
    preview.restart(next);
  };
  const nudge = (edge: 'start' | 'end', delta: number) => commit(nudgeTrim(trim, edge, delta, props.preview.durationMs));
  const askToLeave = () => {
    if (busy) return;
    Alert.alert('¿Salir del recorte?', 'Se pierde el tramo que elegiste.', [
      { text: 'Seguir recortando', style: 'cancel' },
      { text: 'Salir', style: 'destructive', onPress: () => { preview.stop(); props.onBack(); } },
    ]);
  };
  const next = async () => {
    if (busy || !first) return;
    setBusy(true);
    setNotice('');
    preview.stop();
    const refusal = await props.onNext(trim, frame, cropX);
    setBusy(false);
    if (refusal) setNotice(refusal);
  };

  return (
    <Modal visible animationType="slide" onRequestClose={askToLeave} statusBarTranslucent>
      <View testID="recortar-sticker-enlace" className="flex-1 bg-background" style={{ paddingTop: margins.cabecera, paddingBottom: margins.pie }}>
        <Header busy={busy} ready={Boolean(first)} onBack={askToLeave} onNext={() => void next()} />
        <ScrollView contentContainerStyle={{ paddingBottom: 24, alignItems: 'center' }}>
          <PreviewBox box={box} preview={props.preview} frame={frame} cropX={cropX} onCropX={setCropX} player={preview} />
          <View className="w-full gap-5 px-4 pt-4" style={{ maxWidth: CONTENT_MAX_WIDTH }}>
            <Segmentado opciones={FRAMING} valor={frame} onCambiar={setFrame} />
            <LinkTrimTimeline preview={props.preview} trim={trim} zoom={zoom} player={preview.player} onChange={setTrim} onCommit={commit} />
            <View className="flex-row gap-3">
              <EdgeCard testID="inicio" label="Inicio" time={absoluteTenths(trim.startMs, props.preview.offsetMs)} onNudge={(delta) => nudge('start', delta)} />
              <EdgeCard testID="fin" label="Fin" time={absoluteTenths(trim.endMs, props.preview.offsetMs)} onNudge={(delta) => nudge('end', delta)} />
            </View>
            <View className="items-center gap-2.5">
              <View className="rounded-full border-[1.5px] border-outline/30 bg-surface px-3.5 py-1.5">
                <Text testID="largo-sticker-enlace" className="text-[14px] font-bold text-on-surface" style={{ fontVariant: ['tabular-nums'] }}>{clipLengthChip(trim)}</Text>
              </View>
              <Text className="text-center text-[14px] text-on-surface-variant">Arrastra las asas o toca ±0,1 s para afinar.</Text>
              {!props.preview.hasAudio ? <Text className="text-center text-[14px] text-on-surface-variant">Este video no tiene sonido: el sticker saldrá mudo.</Text> : null}
              {notice ? <Text testID="aviso-sticker-enlace" className="w-full rounded-xl bg-error/10 px-3 py-2 text-[14px] text-error">{notice}</Text> : null}
            </View>
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}

function Header(props: { busy: boolean; ready: boolean; onBack: () => void; onNext: () => void }) {
  const colors = useColores();
  return (
    <View className="h-14 flex-row items-center justify-between px-2">
      <View className="flex-row items-center gap-1">
        <Pressable testID="volver-recortar-enlace" accessibilityLabel="Volver" onPress={props.onBack} className="h-11 w-11 items-center justify-center rounded-full">
          <ArrowLeft size={24} color={colors['on-surface']} />
        </Pressable>
        <Text className="text-[20px] font-bold text-on-surface">Recortar</Text>
      </View>
      <Pressable testID="siguiente-sticker-enlace" disabled={props.busy || !props.ready} onPress={props.onNext} className={`mr-2 min-h-[44px] min-w-[112px] items-center justify-center rounded-lg bg-primary px-4 ${props.ready ? '' : 'opacity-50'}`}>
        {props.busy ? <ActivityIndicator color={colors['on-primary']} /> : <Text className="text-[16px] font-bold text-on-primary">Siguiente</Text>}
      </Pressable>
    </View>
  );
}

/** The preview with the square the sticker keeps (dimmed outside, dragged sideways) and its three round buttons. */
function PreviewBox(props: { box: { width: number; height: number }; preview: StickerLinkPreview; frame: StickerLinkFrame; cropX: number; onCropX: (cropX: number) => void; player: LinkPreview }) {
  const colors = useColores();
  const picture = pictureRect(props.box, props.preview);
  const square = squareOnScreen(picture, props.cropX);
  const drag = useSquareDrag(props.cropX, picture, props.onCropX);
  const { player } = props;
  return (
    <View testID="vista-sticker-enlace" className="overflow-hidden bg-surface-variant" style={props.box}>
      <VideoView player={player.player} style={props.box} contentFit="contain" nativeControls={false} />
      {props.frame === 'square' ? <SquareOverlay box={props.box} square={square} handlers={drag} /> : null}
      <Pressable testID="reproducir-sticker-enlace" accessibilityLabel={player.playing ? 'Pausar' : 'Reproducir'} onPress={player.togglePlay} className="absolute bottom-3 h-12 w-12 items-center justify-center rounded-full bg-surface/90" style={{ left: props.box.width / 2 - 24 }}>
        {player.playing ? <Pause size={24} color={colors['on-surface']} fill={colors['on-surface']} /> : <Play size={24} color={colors['on-surface']} fill={colors['on-surface']} />}
      </Pressable>
      <View className="absolute bottom-3 right-3 flex-row gap-2">
        <Pressable testID="bucle-sticker-enlace" accessibilityLabel={player.loop ? 'Quitar el bucle' : 'Repetir en bucle'} accessibilityState={{ selected: player.loop }} onPress={player.toggleLoop} className="h-11 w-11 items-center justify-center rounded-full bg-surface/90">
          <Repeat size={20} color={player.loop ? colors.primary : colors['on-surface-variant']} />
        </Pressable>
        <Pressable testID="sonido-sticker-enlace" accessibilityLabel={player.muted ? 'Activar el sonido' : 'Silenciar'} onPress={player.toggleSound} className="h-11 w-11 items-center justify-center rounded-full bg-surface/90">
          {player.muted ? <VolumeX size={20} color={colors['on-surface']} /> : <Volume2 size={20} color={colors['on-surface']} />}
        </Pressable>
      </View>
    </View>
  );
}

function useSquareDrag(cropX: number, picture: ScreenRect, onCropX: (cropX: number) => void) {
  const latest = useRef({ cropX, picture, onCropX });
  latest.current = { cropX, picture, onCropX };
  return useMemo(() => {
    let origin = 0.5;
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        origin = latest.current.cropX;
      },
      onPanResponderMove: (_event, gesture) => latest.current.onCropX(cropXAfterDrag(origin, gesture.dx, latest.current.picture)),
    }).panHandlers;
  }, []);
}

/** Outside the square, half dark; the square has a white frame with marked corners (design sl-07). */
function SquareOverlay(props: { box: { width: number; height: number }; square: ScreenRect; handlers: ReturnType<typeof useSquareDrag> }) {
  const { square, box } = props;
  return (
    <View className="absolute inset-0">
      <View pointerEvents="none" className="absolute left-0 top-0 bg-black/50" style={{ width: square.left, height: box.height }} />
      <View pointerEvents="none" className="absolute right-0 top-0 bg-black/50" style={{ width: box.width - square.left - square.width, height: box.height }} />
      <View pointerEvents="none" className="absolute bg-black/50" style={{ left: square.left, width: square.width, top: 0, height: square.top }} />
      <View pointerEvents="none" className="absolute bg-black/50" style={{ left: square.left, width: square.width, top: square.top + square.height, bottom: 0 }} />
      <View {...props.handlers} testID="cuadro-sticker-enlace" accessibilityLabel="Mover el encuadre" className="absolute border-2 border-white" style={square} />
    </View>
  );
}

/** INICIO or FIN: the time with its tenth and the ±0,1 buttons. */
function EdgeCard(props: { testID: string; label: string; time: string; onNudge: (delta: number) => void }) {
  return (
    <View className="flex-1 rounded-xl border-[1.5px] border-outline/30 bg-surface p-3.5">
      <Text className="text-[11px] font-bold uppercase tracking-wider text-on-surface-variant">{props.label}</Text>
      <Text testID={`tiempo-${props.testID}-sticker-enlace`} className="mb-3 mt-1 text-[22px] font-extrabold text-on-surface" style={{ fontVariant: ['tabular-nums'] }}>{props.time}</Text>
      <View className="flex-row gap-2">
        {[-STICKER_LINK_NUDGE_MS, STICKER_LINK_NUDGE_MS].map((delta) => (
          <Pressable key={delta} testID={`${props.testID}-${delta < 0 ? 'menos' : 'mas'}-sticker-enlace`} accessibilityLabel={`${props.label} ${delta < 0 ? 'menos' : 'más'} una décima`} onPress={() => props.onNudge(delta)} className="h-11 flex-1 items-center justify-center rounded-lg bg-surface-variant">
            <Text className="text-[15px] font-bold text-on-surface" style={{ fontVariant: ['tabular-nums'] }}>{delta < 0 ? '−0,1' : '+0,1'}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
