import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Image as NativeImage, StatusBar, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { recordingLabel } from '@lilachat/shared';
import { Modal } from '../../ui/Modal';
import { useMargenes } from '../../ui/useMargenes';
import { CameraChips } from './CameraChips';
import { CameraControls } from './CameraControls';
import { cameraLayoutOf, stampFrameOf, type CameraLayout, type Insets, type Size } from './cameraLayout';
import { CameraPanel, PanelButton, PanelHint } from './CameraPanel';
import { CameraTop } from './CameraTop';
import { isVideo, type Burst, type TakenMedia } from './cameraTypes';
import { NEXT_FLASH, type FlashMode } from './flash';
import { Lens, useLensPermission, type LensHandle } from './Lens';
import type { CameraMode } from './ModeSwitch';
import { StampOverlay } from './StampOverlay';
import { TakenSheet } from './TakenSheet';
import { useBurst } from './useBurst';
import { useCapture, type Capture } from './useCapture';
import { useRecent } from './useRecent';
import { useStampLook, type StampLook } from './useStampLook';
import { VideoPreview } from './VideoPreview';
import { useCameraZoom, type CameraZoom } from './ZoomControls';

export type { TakenMedia } from './cameraTypes';

/** What draws over the shot once taken: where it goes and how to take it again. */
export type TakenStep = { taken: TakenMedia; retake: () => void; layout: CameraLayout; insets: Insets };
export type ByHandStep = Pick<TakenStep, 'layout' | 'insets'> & { back: () => void };
export type CameraProps = {
  testID: string;
  /** The pill at the top: «Para: Planta» in the chat, the report's name in a form. */
  title: string;
  /** «Encuadra el número del termómetro», over the zoom. */
  hint?: string;
  /** Foto / Video; without it, photo only. */
  video?: { maxSeconds?: number; first?: boolean };
  /** The «Sonido» chip in video (the chat's). */
  soundChip?: boolean;
  /** The strip of recent photos over the shutter (the chat's; only if the gallery is already allowed). */
  recent?: boolean;
  /** The shot behind what `renderTaken` draws (a form reviews it); otherwise black. */
  showShot?: boolean;
  /** Neither stamp nor place: a group's or a person's own picture. */
  plain?: boolean;
  /** It stays open and gives each shot at once: nothing is reviewed and `renderTaken` is not called. */
  burst?: Burst<TakenMedia>;
  /** It opens over this one, already taken; taking it again goes to the lens. */
  first?: TakenMedia;
  /** «Escribir a mano»: what takes the controls' place, with the lens still on. */
  byHand?: (step: ByHandStep) => ReactNode;
  onGallery?: () => void;
  onClose: () => void;
  renderTaken: (step: TakenStep) => ReactNode;
  /** Android's «back» inside what `renderTaken` drew (the crop of «Enviar»): true when it took the step. */
  takenBack?: { current: (() => boolean) | null };
};

/** A picture the lens never gives must not keep the person inside. */
const LAST_PICTURE_MS = 4_000;
const CONTROLS_AIR = 8;

/**
 * THE camera of the APK (José 13/11 and 17/12: «solo usamos una»): the chat, every report, form, dispatch, observation
 * and Drive shot open this one. The picture fills the screen and the controls are glass over it: the live Timemark-like
 * stamp that the server burns in once, the zoom and the pinch, flash, photo and video, and a right column when the phone
 * is held sideways. One shot goes to the caller (`renderTaken`); with `burst` it stays open and «Listo» closes it.
 */
export function Camera(props: CameraProps) {
  const back = useRef<(() => void) | null>(null);
  return (
    <Modal visible animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={() => back.current?.()}>
      <StatusBar barStyle="light-content" />
      {/* An Android Modal needs its own gesture root, or the pinch to zoom never arrives. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <CameraBody {...props} backRef={back} />
      </GestureHandlerRootView>
    </Modal>
  );
}

function CameraBody(props: CameraProps & { backRef: { current: (() => void) | null } }) {
  const { screen, layout, insets, measure } = useCameraSpace();
  const lens = useRef<LensHandle>(null);
  const zoom = useCameraZoom();
  const permission = useLensPermission();
  const [mode, setMode] = useState<CameraMode>(props.video?.first ? 'video' : 'picture');
  const [front, setFront] = useState(false);
  const [flash, setFlash] = useState<FlashMode>('auto');
  const [sound, setSound] = useState(true);
  const [panel, setPanel] = useState(0);
  const [writing, setWriting] = useState(false);
  const look = useStampLook(!props.plain);
  const burst = useBurst(props.burst);
  const capture = useCapture({ lens, sound, maxSeconds: props.video?.maxSeconds, look, burst, first: props.first });
  const recent = useRecent(Boolean(props.recent));
  const leaving = useLeaving(capture.saving, props.onClose);
  const sheet = useTakenSheet();
  const { taken } = capture;
  props.backRef.current = () => void (sheet.back() || (writing ? setWriting(false) : backStep(props, capture, leaving.leave)));
  const frame = stampFrameOf(screen, layout, panel, insets);
  const right = layout.landscape && !(taken && !props.showShot) ? frame.rightInset : 0;
  return (
    <View testID={props.testID} className="flex-1 bg-black" onLayout={(event) => measure(event.nativeEvent.layout)}>
      <Viewfinder lens={lens} capture={capture} showShot={Boolean(props.showShot)} single={!burst.on} mode={mode} front={front} flash={flash} sound={sound} zoom={zoom} />
      {look.on && panel > 0 ? <StampLayer taken={taken} showShot={Boolean(props.showShot)} look={look} frame={frame} /> : null}
      {taken && !props.showShot ? null : (
        <CameraTop title={props.title} top={insets.top} right={right} flash={taken ? null : flash} recording={capture.recording ? recordingLabel(capture.elapsedMs, props.video?.maxSeconds) : null} onFlash={() => setFlash((before) => NEXT_FLASH[before])}>
          {look.on && !taken ? <CameraChips logoOn={look.logoOn} logoUrl={look.spaceLogo} precision={look.live.point?.precision ?? null} sound={props.soundChip && mode === 'video' && !capture.recording ? { on: sound, onToggle: () => setSound((before) => !before) } : undefined} /> : null}
        </CameraTop>
      )}
      {taken ? props.renderTaken({ taken, retake: capture.retake, layout, insets }) : permission.denied ? <NoPermission layout={layout} insets={insets} blocked={permission.blocked} onAsk={permission.ask} onClose={props.onClose} /> : writing && props.byHand ? props.byHand({ layout, insets, back: () => setWriting(false) }) : (
        <CameraControls layout={layout} insets={insets} screen={screen} mode={mode} onMode={props.video ? setMode : undefined} zoom={zoom} recent={mode === 'picture' ? recent : []} capture={capture} burst={burst} hint={capture.videoProblem ?? props.hint} leaving={leaving.on} onFlip={() => setFront((before) => !before)} onGallery={props.onGallery} onByHand={props.byHand && (() => setWriting(true))} onSeeTaken={sheet.open} onDone={leaving.leave} onHeight={setPanel} />
      )}
      {sheet.shown ? <TakenSheet burst={burst} screen={screen} bottom={insets.bottom} big={sheet.big} onBig={sheet.setBig} onClose={sheet.close} /> : null}
    </View>
  );
}

/** Its own size, not the window's: on a tablet a chat's camera may be drawn in a pane. */
function useCameraSpace() {
  const window = useWindowDimensions();
  const margins = useMargenes();
  const { right } = useSafeAreaInsets();
  const [own, setOwn] = useState<Size | null>(null);
  const screen = own ?? { width: window.width, height: window.height };
  const measure = ({ width, height }: Size) => setOwn((before) => (before?.width === width && before.height === height ? before : { width, height }));
  const insets: Insets = { top: margins.cabecera, bottom: margins.pie + CONTROLS_AIR, right };
  return { screen, layout: cameraLayoutOf(screen), insets, measure };
}

/** «Listo» with the last picture still being saved waits for it: closing the lens would lose it. */
function useLeaving(saving: number, onClose: () => void) {
  const [on, setOn] = useState(false);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!on) return undefined;
    if (saving === 0) return close.current();
    const timer = setTimeout(() => close.current(), LAST_PICTURE_MS);
    return () => clearTimeout(timer);
  }, [on, saving]);
  return { on, leave: () => (saving > 0 ? setOn(true) : onClose()) };
}

/** «Lo que tomaste» and the one seen big; `back` closes them one at a time. */
function useTakenSheet() {
  const [shown, setShown] = useState(false);
  const [big, setBig] = useState<string | null>(null);
  const close = () => (setBig(null), setShown(false));
  const back = (): boolean => {
    if (big) setBig(null);
    else if (shown) close();
    return shown;
  };
  return { shown, big, setBig, open: () => setShown(true), close, back };
}

/** Android's «back», one step at a time: what the caller drew (the crop), the recording, the shot, and only then the camera. */
function backStep(props: CameraProps, capture: Capture, leave: () => void): void {
  if (props.takenBack?.current?.()) return;
  if (capture.recording) return void capture.stopRecording();
  if (capture.taken) return void capture.retake();
  leave();
}

type ViewfinderProps = { lens: RefObject<LensHandle | null>; capture: Capture; showShot: boolean; single: boolean; mode: CameraMode; front: boolean; flash: FlashMode; sound: boolean; zoom: CameraZoom };

/** The live camera (or the shot to review) from edge to edge, and the shutter's white blink. */
function Viewfinder(props: ViewfinderProps) {
  const { taken, shooting, blinkStyle } = props.capture;
  const reviewing = taken !== null && props.showShot;
  return (
    <>
      {reviewing ? <ShotPreview taken={taken} /> : (
        <GestureDetector gesture={props.zoom.pinch}>
          <View collapsable={false} style={StyleSheet.absoluteFill}>
            <Lens ref={props.lens} quiet mode={props.mode} front={props.front} flash={props.flash} mute={!props.sound} active={!taken} zoom={props.zoom.native} onReady={props.zoom.onReady} />
          </View>
        </GestureDetector>
      )}
      {/* Closing the lens for the review, the preview goes transparent and would show the screen behind it. In a burst it never closes. */}
      {(props.single && shooting) || (taken && !reviewing) ? <View pointerEvents="none" className="absolute inset-0 bg-black" /> : null}
      <Animated.View pointerEvents="none" className="bg-white" style={[StyleSheet.absoluteFill, blinkStyle]} />
    </>
  );
}

/** The photo, or the video playing in a loop (designs cam-03/cam-06). */
function ShotPreview({ taken }: { taken: TakenMedia }) {
  if (isVideo(taken)) return <VideoPreview uri={taken.uri} fit="cover" />;
  return <NativeImage source={{ uri: taken.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />;
}

/** The live stamp; over a shot under review, the one frozen at the shot; nothing behind «Enviar» (it draws its own). */
function StampLayer(props: { taken: TakenMedia | null; showShot: boolean; look: StampLook; frame: ReturnType<typeof stampFrameOf> }) {
  if (!props.taken) return <StampOverlay stamp={props.look.live.stamp} logoUrl={props.look.logoUrl} {...props.frame} />;
  if (!props.showShot || !props.taken.seen) return null;
  return <StampOverlay stamp={props.taken.seen.stamp} logoUrl={props.taken.seen.logoUrl} {...props.frame} />;
}

function NoPermission(props: { layout: CameraLayout; insets: Insets; blocked: boolean; onAsk: () => void; onClose: () => void }) {
  return (
    <CameraPanel layout={props.layout} insets={props.insets}>
      <PanelHint text="Permite la cámara para usarla" />
      <PanelButton testID="btn-permitir-camara" filled label={props.blocked ? 'Abrir ajustes' : 'Permitir la cámara'} onPress={props.onAsk} />
      <PanelButton testID="btn-listo-camara" filled={false} label="Cancelar" onPress={props.onClose} />
    </CameraPanel>
  );
}
