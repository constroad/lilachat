import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { RTCView, type MediaStream } from 'react-native-webrtc';
import type { CallState } from '@lilachat/shared';
import { mirrorsSelfView, type CameraFacing } from '@lilachat/shared';
import type { CallReaction } from '@lilachat/shared';
import type { CallEmoji } from '@lilachat/shared';
import { CallReactionOverlay, CallReactionSheet } from './CallReactions';
import { CallButtons, CallDock, CallMoreSheet, CallNotice, CallVideoTop, HangUpButton, MinimizeButton, QuickReactions, type CallControlProps } from './CallControls';
import { CallBackdrop, CallPerson } from './CallStage';
import { callControls, callVideos, moreOptions } from './callBarLayout';
import { leyendaDeLlamada, type EstadoDeMedios } from './estadoDeMedios';
import { useMargenes } from '../ui/useMargenes';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { StatusBar } from 'expo-status-bar';
import { DeslizarParaContestar } from './DeslizarParaContestar';

/** Lying down there is no room for the face over the buttons: they go side by side. */
const SHORT_WINDOW = 500;
/** Where things sit over the video, from the bottom (prototype): the bar at 30, the effects at 118, my own view at 176. */
const DOCK_BOTTOM = 30;
const REACTIONS_BOTTOM = 118;
const SELF_BOTTOM = 176;

/**
 * The call (prototype `callScreen` of out_o9/v5, José 16/12). By voice: the
 * face and the name on the dark gradient, round buttons with their names, the
 * effects always in sight and hanging up apart. By video: the other fills the
 * screen, with a floating bar, the effects over it and my own view at the
 * bottom right. The same in light and dark.
 *
 * **El estado lo manda la máquina de `shared/call.ts`**, no esta pantalla: acá
 * solo se dibuja. Un botón que decide por su cuenta si la llamada terminó es
 * como se llega a dos aparatos con ideas distintas de lo que está pasando.
 */
export function CallScreen({
  visible,
  state,
  medios,
  peerName,
  video,
  cameraOn = true,
  muted,
  speaker,
  localStream,
  remoteStream,
  onToggleMute,
  noiseSuppression,
  onNoiseSuppression,
  screen,
  onToggleSpeaker,
  onToggleVideo,
  facing,
  onSwitchCamera,
  reaction,
  onSendReaction,
  onReactionDone,
  puedeAlternarVideo,
  onAccept,
  onHangUp,
  onMinimize,
  onSendMessage,
  notice,
  peerPhoto,
}: {
  visible: boolean;
  state: CallState;
  /** Contestada no es conectada: hasta que pasa el audio dice «Conectando…». */
  medios: EstadoDeMedios;
  peerName: string;
  video: boolean;
  /** My camera (José 13/11): off hides only my box, never the other's video. */
  cameraOn?: boolean;
  muted: boolean;
  speaker: boolean;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  onToggleMute: () => void;
  /** «Cancelación de ruido» (design c-03): on by default, remembered. */
  noiseSuppression: boolean;
  /** «Compartir pantalla» (APK 0.1.175): only in a video call. */
  screen: { sharing: boolean; toggle: () => void };
  onNoiseSuppression: (on: boolean) => void;
  onToggleSpeaker: () => void;
  onToggleVideo: () => void;
  /** Front or rear camera (pending 97), with its button on my own view. */
  facing: CameraFacing;
  onSwitchCamera: () => void;
  /** Winks and stickers during the call (pending 98): what plays now, sending one, and when it ends. */
  reaction: { reaction: CallReaction; key: number } | null;
  onSendReaction: (reaction: CallReaction) => void;
  onReactionDone: () => void;
  /**
   * Solo en una videollamada: en una de voz el botón prendía el ícono sin
   * prender ninguna cámara (sumar video a mitad de llamada pide renegociar).
   */
  puedeAlternarVideo: boolean;
  onAccept: () => void;
  onHangUp: () => void;
  /** Pending 106: the call goes to a pill over the app; `onSendMessage` minimizes and opens its chat. */
  onMinimize: () => void;
  onSendMessage?: () => void;
  /** Pending 105b: the other did not get the last reaction. */
  notice: string | null;
  /** The other person's photo (the chat's), for the middle of the screen. */
  peerPhoto?: string;
}) {
  const margins = useMargenes();
  const window = useWindowDimensions();
  const side = window.width > window.height && window.height < SHORT_WINDOW;
  // El reloj se recalcula cada segundo; el ESTADO no cambia por eso.
  const [ahora, setAhora] = useState(() => Date.now());
  useEffect(() => {
    if (state.fase !== 'activa') return;
    const timer = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [state.fase]);

  const leyenda = leyendaDeLlamada({ state, medios, video, ahora });
  const shows = callVideos({ video, cameraOn, remote: Boolean(remoteStream), local: Boolean(localStream) });
  const [reacting, setReacting] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const active = state.fase === 'activa';
  const ringing = state.fase === 'sonando';
  const controls: CallControlProps = {
    controls: callControls({ video: puedeAlternarVideo, cameraOn, active, sharing: screen.sharing }),
    cameraOn,
    muted,
    speaker,
    sharing: screen.sharing,
    frontCamera: facing === 'user',
    onMore: () => setMoreOpen(true),
    onToggleCamera: onToggleVideo,
    onFlip: onSwitchCamera,
    onScreen: screen.toggle,
    onToggleSpeaker,
    onToggleMute,
  };
  const reactions = active ? <QuickReactions overVideo={video} onEmoji={(emoji: CallEmoji) => onSendReaction({ kind: 'emoji', id: emoji })} onMore={() => setReacting(true)} /> : null;
  const said = <CallNotice text={screen.sharing ? 'Estás compartiendo tu pantalla' : notice} />;

  return (
    <Modal visible={visible} animationType="fade" statusBarTranslucent>
      {/* Un Modal de Android necesita su propia raíz de gestos para deslizar. */}
      <GestureHandlerRootView style={{ flex: 1 }}>
        <StatusBar style="light" />
        <View className={`flex-1 ${shows.remote ? 'bg-call-stage' : 'bg-call-bottom'}`} testID="pantalla-llamada">
          {shows.remote && remoteStream ? (
            // Each RTCView is a SurfaceView on Android: without a z-order the one created last wins, and the
            // other's video (it arrives after mine) covered my own box (pending 105, José 28/10).
            <RTCView streamURL={remoteStream.toURL()} objectFit="cover" zOrder={0} style={StyleSheet.absoluteFill} />
          ) : (
            <CallBackdrop />
          )}

          {video && !ringing ? (
            <>
              {shows.remote ? null : (
                <View className={`flex-1 justify-center ${side ? 'pb-24' : 'pb-48'}`}>
                  <CallPerson name={peerName} caption={leyenda} photo={peerPhoto} />
                </View>
              )}
              {shows.remote ? (
                <CallVideoTop name={peerName} caption={leyenda} onMinimize={onMinimize} />
              ) : (
                <View className="absolute left-3.5" style={{ top: margins.cabecera + 8 }}><MinimizeButton onPress={onMinimize} /></View>
              )}
              {shows.local && localStream ? (
                <View style={[styles.self, side ? styles.selfSide : { bottom: margins.pie + SELF_BOTTOM }]}>
                  <RTCView streamURL={localStream.toURL()} objectFit="cover" mirror={mirrorsSelfView(facing)} zOrder={1} style={StyleSheet.absoluteFill} />
                </View>
              ) : null}
              <View pointerEvents="box-none" className="absolute left-3.5 right-3.5 items-start" style={{ bottom: margins.pie + REACTIONS_BOTTOM - DOCK_BOTTOM / 2 }}>
                <View className="self-stretch">{said}</View>
                {reactions}
              </View>
              <View className="absolute left-3.5 right-3.5" style={{ bottom: margins.pie + DOCK_BOTTOM / 2 }}>
                <View className="w-full max-w-[460px] self-center"><CallDock {...controls} onHangUp={onHangUp} /></View>
              </View>
            </>
          ) : (
            <>
              {ringing ? null : <View className="absolute left-3.5 z-10" style={{ top: margins.cabecera + 8 }}><MinimizeButton onPress={onMinimize} /></View>}
              <View className={side ? 'flex-1 flex-row items-center' : 'flex-1'} style={{ paddingTop: margins.cabecera, paddingBottom: margins.pie }}>
                <View className={side ? 'flex-1' : 'flex-1 pt-[12%]'}>
                  <CallPerson name={peerName} caption={active && medios === 'conectada' ? `${leyenda} · Cifrada` : leyenda} photo={peerPhoto} />
                </View>
                {ringing ? (
                  // Incoming: decline and answer, far apart and big, so a ringing phone is answered without
                  // looking. Answering is a SWIPE (FL8.1): a stray touch does not answer.
                  <View className={`flex-row items-end justify-evenly ${side ? 'flex-1' : 'pb-12'}`}>
                    <View className="items-center gap-2">
                      <HangUpButton testID="btn-rechazar" label="Rechazar" size={72} onPress={onHangUp} />
                      <Text className="text-[13px] text-on-call/80">Rechazar</Text>
                    </View>
                    <DeslizarParaContestar onContestar={onAccept} />
                  </View>
                ) : (
                  <View className={`items-center ${side ? 'flex-1 gap-3' : 'gap-[22px] pb-9'}`}>
                    {said}
                    <CallButtons {...controls} />
                    {reactions}
                    <HangUpButton size={side ? 60 : 72} onPress={onHangUp} />
                  </View>
                )}
              </View>
            </>
          )}
          <CallReactionOverlay played={reaction} onDone={onReactionDone} />
        </View>
        {reacting ? <CallReactionSheet peerName={peerName} onSend={onSendReaction} onClose={() => setReacting(false)} /> : null}
        {moreOpen ? (
          <CallMoreSheet options={moreOptions(Boolean(onSendMessage), video)} video={video} speaker={speaker} onToggleSpeaker={onToggleSpeaker} noiseSuppression={noiseSuppression} onNoiseSuppression={onNoiseSuppression} onClose={() => setMoreOpen(false)} onMessage={() => onSendMessage?.()} onReactions={() => setReacting(true)} onEmoji={(emoji) => onSendReaction({ kind: 'emoji', id: emoji })} />
        ) : null}
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // My own view (prototype): 100×140 with a white edge, over the other's video and clear of the bar.
  self: { position: 'absolute', right: 14, width: 100, height: 140, borderRadius: 18, borderWidth: 2, borderColor: 'white', overflow: 'hidden', zIndex: 1 },
  selfSide: { top: 24, bottom: undefined },
});
