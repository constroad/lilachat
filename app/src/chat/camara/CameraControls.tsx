import { FlatList, Pressable, View } from 'react-native';
import type { Asset } from 'expo-media-library/legacy';
import { Image } from 'expo-image';
import { Image as GalleryIcon, RefreshCcw } from 'lucide-react-native';
import { burstHint, doneLabel } from '@lilachat/shared';
import { ROW, type CameraLayout, type Insets, type Size } from './cameraLayout';
import { CameraPanel, DoneMark, PanelButton, PanelHint } from './CameraPanel';
import { GLASS, RECORD_RED } from './glass';
import { ModeSwitch, type CameraMode } from './ModeSwitch';
import { TakenThumb } from './TakenThumb';
import type { BurstSession } from './useBurst';
import type { Capture } from './useCapture';
import { ZoomRow, type CameraZoom } from './ZoomControls';

const SHUTTER = 84;
const SHUTTER_INNER = 68;
const SIDE_BUTTON = 52;
/** The thumbnail with its ring. */
const SIDE_SLOT = 76;
const LEAVING = 'Guardando…';

type Props = {
  layout: CameraLayout;
  insets: Insets;
  screen: Size;
  mode: CameraMode;
  onMode?: (mode: CameraMode) => void;
  zoom: CameraZoom;
  recent: Asset[];
  capture: Capture;
  burst: BurstSession;
  /** What to aim at («Encuadra el número del termómetro»). */
  hint?: string;
  /** It closes as soon as the last picture is saved. */
  leaving: boolean;
  onFlip: () => void;
  onGallery?: () => void;
  onByHand?: () => void;
  onSeeTaken: () => void;
  onDone: () => void;
  onHeight: (height: number) => void;
};

/** From top to bottom: what there is to say, the recent photos, the zoom, the shutter, Foto | Video and the button that closes. */
export function CameraControls(props: Props) {
  const { layout, capture, burst } = props;
  const { recording } = capture;
  const hint = burstHint(burst.shots, burst.max) ?? props.hint ?? null;
  return (
    <CameraPanel testID={layout.landscape ? 'columna-de-camara' : undefined} layout={layout} insets={props.insets} onHeight={props.onHeight}>
      {burst.on || props.hint ? <PanelHint text={recording ? null : hint} /> : null}
      {props.recent.length && !recording && !layout.landscape ? <RecentStrip recent={props.recent} onPick={capture.pick} /> : null}
      <ZoomRow zoom={props.zoom} chipWidth={layout.chipWidth} width={layout.panelWidth} />
      <ShutterRow {...props} />
      {props.onMode ? <View pointerEvents={recording ? 'none' : 'auto'} style={{ opacity: recording ? 0 : 1 }}><ModeSwitch mode={props.mode} onMode={props.onMode} /></View> : null}
      <WayOut {...props} />
    </CameraPanel>
  );
}

/** «Escribir a mano», for a number, and the button that closes. */
function WayOut({ burst, capture, leaving, onByHand, onDone }: Props) {
  const taken = burst.shots.length > 0;
  return (
    <>
      {onByHand ? <PanelButton testID="temperatura-a-mano" label="Escribir a mano" filled={false} onPress={onByHand} /> : null}
      <PanelButton testID="btn-listo-camara" label={leaving ? LEAVING : doneLabel(burst.shots)} icon={taken ? <DoneMark /> : undefined} filled={taken} busy={leaving} hidden={capture.recording} onPress={onDone} />
    </>
  );
}

/** The gallery, or what was taken; the shutter; and the other lens. */
function ShutterRow(props: Props) {
  const { capture, burst } = props;
  const side = (testID: string, label: string, icon: typeof GalleryIcon, onPress: () => void) => {
    const Icon = icon;
    return (
      <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} disabled={capture.shooting} onPress={onPress} className={`items-center justify-center rounded-full ${GLASS}`} style={{ width: SIDE_BUTTON, height: SIDE_BUTTON }}>
        <Icon size={22} color="white" />
      </Pressable>
    );
  };
  const taken = burst.shots.length > 0;
  return (
    <View className="flex-row items-center justify-evenly" style={{ height: ROW.shutter }}>
      {/* Over the rest of the row: the shot flies out of the middle of the screen into it. */}
      <View className="items-center justify-center" style={{ width: SIDE_SLOT, height: SIDE_SLOT, zIndex: 1 }}>
        {taken ? <TakenThumb shots={burst.shots} screen={props.screen} onPress={props.onSeeTaken} /> : null}
        {!taken && props.onGallery && !capture.recording ? side('btn-galeria-camara', 'Elegir de la galería', GalleryIcon, props.onGallery) : null}
      </View>
      <Shutter mode={props.mode} capture={capture} disabled={capture.shooting || props.leaving || (capture.full && !capture.recording)} />
      <View className="items-center justify-center" style={{ width: SIDE_SLOT, height: SIDE_SLOT }}>
        {capture.recording ? null : side('btn-girar-camara', 'Girar la cámara', RefreshCcw, props.onFlip)}
      </View>
    </View>
  );
}

function Shutter({ mode, capture, disabled }: { mode: CameraMode; capture: Capture; disabled: boolean }) {
  const label = mode === 'video' ? (capture.recording ? 'Detener el video' : 'Grabar video') : 'Tomar la foto';
  return (
    <Pressable testID="btn-disparar" accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={() => void (mode === 'video' ? capture.record() : capture.shoot())} className="items-center justify-center rounded-full border-4 border-white active:scale-95" style={{ width: SHUTTER, height: SHUTTER, opacity: capture.full && !capture.recording ? 0.4 : 1 }}>
      {capture.recording ? (
        <View className="rounded-md" style={{ width: SHUTTER_INNER / 2, height: SHUTTER_INNER / 2, backgroundColor: RECORD_RED }} />
      ) : (
        <View className="rounded-full" style={{ width: SHUTTER_INNER, height: SHUTTER_INNER, backgroundColor: mode === 'video' ? RECORD_RED : 'white' }} />
      )}
    </Pressable>
  );
}

function RecentStrip(props: { recent: Asset[]; onPick: (asset: Asset) => void }) {
  return (
    <FlatList
      horizontal
      data={props.recent}
      keyExtractor={(asset) => asset.id}
      showsHorizontalScrollIndicator={false}
      style={{ height: ROW.recent, flexGrow: 0 }}
      contentContainerStyle={{ gap: 8 }}
      renderItem={({ item }) => (
        <Pressable testID={`reciente-${item.id}`} accessibilityLabel="Enviar esta foto reciente" onPress={() => props.onPick(item)}>
          <Image source={{ uri: item.uri }} style={{ width: ROW.recent, height: ROW.recent, borderRadius: 14 }} contentFit="cover" />
        </Pressable>
      )}
    />
  );
}
