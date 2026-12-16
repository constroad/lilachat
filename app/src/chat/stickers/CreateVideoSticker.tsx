import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, ToastAndroid, useWindowDimensions, View } from 'react-native';
import { VideoView, type VideoPlayer } from 'expo-video';
import { Image } from 'expo-image';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { AudioLines, Ban, Mic, Music, Pause, Play, Send, Volume2, X } from 'lucide-react-native';
import type { LibrarySticker } from '@lilachat/shared';
import { Modal } from '../../ui/Modal';
import { useMargenes } from '../../ui/useMargenes';
import { useColores } from '../../ui/tema';
import { StickerSoundSheet } from './StickerSoundSheet';
import type { StickerVoiceDoor } from './stickerVoiceDoor';
import { VideoTrimStrip } from './VideoTrimStrip';
import { useClipPreview } from './useClipPreview';
import { previewPreset, stopSoundPreview, toggleClipPreview, useClipPreviewPlaying } from './soundPreview';
import { formatClipClock, formatClipLength, initialTrim, trimSummary, type TrimWindow } from './videoStickerTrim';
import { audioClipOf, savedVideoStickerNotice, soundSummary, videoStickerBlocker, videoStickerUploadOf, type PickedVideo, type SoundChoice } from './videoStickerSound';
import { initialSoundOf, initialTrimOf, isGifClip } from './stickerSource';
import type { ApiOutcome, VideoStickerUpload } from './stickersApi';
import { sheetEntering } from './panelEntering';
import { Alert } from '../../ui/ask/alert';

type Phase = { kind: 'editing' } | { kind: 'uploading'; ratio: number } | { kind: 'converting' };
const PERCENT = 100;
/** The preview never takes more than this share of the screen's height: the trim and the buttons fit under it. */
const PREVIEW_HEIGHT_SHARE = 0.36;
const SIDE_ROOM = 64;

type Props = {
  visible: boolean;
  video: PickedVideo & { durationMs?: number };
  onClose: () => void;
  onSave: (upload: VideoStickerUpload, onProgress: (ratio: number) => void) => Promise<ApiOutcome<LibrarySticker>>;
  onSend: (sticker: LibrarySticker) => Promise<boolean>;
  /** «Voz» for an admin of the open space (José 27/11). */
  voiceDoor?: StickerVoiceDoor | null;
  /** A link's clip already cut in «Recortar» (José 06/12, sl-07): no second trim. */
  clipReady?: boolean;
};

/**
 * «Crear sticker» from a video (José 26/11, design ss-01), like WhatsApp's
 * stickers with sound: up to 6 seconds of a gallery video, a live preview of
 * that window, and the sound chosen in its sheet (ss-02). Saved in «Mis
 * stickers», or saved and sent to this chat. A GIF (José 26/11) has no trim
 * strip and no sound of its own: it goes whole, from its start, and expo-image
 * plays it (expo-video cannot).
 */
export function CreateVideoSticker(props: Props) {
  const margins = useMargenes();
  const reducedMotion = useReducedMotion();
  const { width, height } = useWindowDimensions();
  const gif = isGifClip(props.video);
  const [trimState, setTrim] = useState<TrimWindow | null>(() => initialTrimOf(props.video));
  const [choice, setChoice] = useState<SoundChoice>(() => initialSoundOf(props.video.mime));
  const [soundOpen, setSoundOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>({ kind: 'editing' });
  const [notice, setNotice] = useState('');
  const preview = useClipPreview(gif ? null : props.video.uri, trimState);
  const videoMs = props.video.durationMs || preview.loadedMs;
  const trim = trimState;
  // The picker may not say how long the video is: the player does once it loads.
  useEffect(() => {
    if (trimState || !preview.loadedMs) return;
    const first = initialTrim(preview.loadedMs);
    if (first) setTrim(first);
    else setNotice('Ese video es muy corto: elige uno de medio segundo o más.');
  }, [trimState, preview.loadedMs]);
  const busy = phase.kind !== 'editing';
  const side = Math.min(width - SIDE_ROOM, height * PREVIEW_HEIGHT_SHARE);

  const leave = () => {
    stopSoundPreview();
    preview.pause();
    props.onClose();
  };
  // Android's back never throws the work away by itself (José 26/11).
  const askToLeave = () => {
    if (busy) return ToastAndroid.show('Espera: se está guardando el sticker.', ToastAndroid.SHORT);
    Alert.alert('¿Descartar el sticker?', 'Se pierden el tramo y el sonido que elegiste.', [
      { text: 'Seguir editando', style: 'cancel' },
      { text: 'Descartar', style: 'destructive', onPress: leave },
    ]);
  };

  const finish = async (send: boolean) => {
    if (!trim || busy) return;
    const blocker = videoStickerBlocker({ video: props.video, trim, choice });
    const upload = videoStickerUploadOf({ video: props.video, trim, choice });
    if (blocker || !upload) return setNotice(blocker ?? 'Elige el sonido del sticker.');
    setNotice('');
    stopSoundPreview();
    preview.quiet();
    setPhase({ kind: 'uploading', ratio: 0 });
    const made = await props.onSave(upload, (ratio) => setPhase(ratio >= 1 ? { kind: 'converting' } : { kind: 'uploading', ratio }));
    if (!made.ok) {
      setPhase({ kind: 'editing' });
      return setNotice(made.reason);
    }
    const sent = send ? await props.onSend(made.data) : true;
    ToastAndroid.show(sent ? savedVideoStickerNotice(choice, made.data) : 'Se guardó en Mis stickers, pero no se pudo mandar.', ToastAndroid.LONG);
    leave();
  };

  const clipPlaying = useClipPreviewPlaying(audioClipOf(choice)?.uri ?? null);
  const listen = () => (choice.kind === 'original' ? (preview.listening ? preview.quiet() : preview.listen()) : listenToChoice(choice));

  return (
    <Modal visible={props.visible} animationType="fade" onRequestClose={askToLeave} statusBarTranslucent>
      {/* One UI (José 15/12, prototype `editor()`): the black editor that comes up 40 px. */}
      <Animated.View entering={sheetEntering(reducedMotion)} testID="crear-sticker-video" className="flex-1 bg-black" style={{ paddingTop: margins.cabecera, paddingBottom: margins.pie }}>
        <Header onBack={askToLeave} hint={gif ? 'GIF · va completo, hasta 6 segundos' : 'Video · elige hasta 6 segundos'} />
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
          <ClipPreview side={side} gifUri={gif ? props.video.uri : null} player={preview.player} />
          <SoundPill onPress={() => setSoundOpen(true)} disabled={busy} />
          <SoundRow choice={choice} clipLength={formatClipClock(trim ? trim.endMs - trim.startMs : 0)} listening={choice.kind === 'original' ? preview.listening : clipPlaying} onOpen={() => setSoundOpen(true)} onListen={listen} disabled={busy} />
          {props.clipReady ? <ClipReadyNote length={formatClipLength(trim ? trim.endMs - trim.startMs : 0)} /> : gif ? <GifWindowNote /> : <TrimCard videoMs={videoMs} trim={trim} frames={preview.frames} onChange={setTrim} onCommit={(next) => { setTrim(next); preview.restart(next); }} />}
          {notice ? <Text testID="aviso-sticker-video" className="rounded-2xl bg-error/15 px-3 py-2 text-[13px] text-error">{notice}</Text> : null}
        </ScrollView>
        <Footer phase={phase} source={gif ? 'el GIF' : 'el video'} ready={Boolean(trim)} onSave={() => void finish(false)} onSend={() => void finish(true)} />
      </Animated.View>
      <StickerSoundSheet visible={soundOpen} offerOriginal={!gif} choice={choice} clipLength={formatClipClock(trim ? trim.endMs - trim.startMs : 0)} onChoose={(next) => { setNotice(''); setChoice(next); }} onPreviewOriginal={preview.listen} onClose={() => setSoundOpen(false)} voiceDoor={props.voiceDoor} />
    </Modal>
  );
}

/** The sticker moving in a loop: the video's window, or the whole GIF (animated by expo-image). */
function ClipPreview(props: { side: number; gifUri: string | null; player: VideoPlayer }) {
  const box = { width: props.side, height: props.side };
  return (
    // The dashed outline 6 outside the clip, like the photo editor (prototype `.chk`).
    <View className="self-center rounded-[28px] border-2 border-dashed border-white/25 p-1">
    <View className="items-center overflow-hidden rounded-[22px] bg-white/10" style={box}>
      {props.gifUri ? (
        <Image testID="vista-sticker-gif" source={{ uri: props.gifUri }} style={box} contentFit="contain" autoplay />
      ) : (
        <VideoView testID="vista-sticker-video" player={props.player} style={box} contentFit="contain" nativeControls={false} />
      )}
    </View>
    </View>
  );
}

/** A GIF has no trim strip: it goes whole from its start, up to 6 seconds. */
function GifWindowNote() {
  return (
    <View testID="sticker-gif-entero" className="gap-1 rounded-[22px] bg-white/10 px-4 py-3">
      <Text className="text-[12px] font-extrabold uppercase tracking-wider text-white/70">GIF completo</Text>
      <Text className="text-[13px] text-white/80">Se usa desde el inicio, hasta 6 segundos. Un GIF no trae sonido: elige uno si quieres.</Text>
    </View>
  );
}

/** A link's clip was trimmed in «Recortar»: it goes whole, with its own sound. */
function ClipReadyNote(props: { length: string }) {
  return (
    <View testID="sticker-enlace-recortado" className="gap-1 rounded-[22px] bg-white/10 px-4 py-3">
      <Text className="text-[12px] font-extrabold uppercase tracking-wider text-white/70">Fragmento del enlace · {props.length}</Text>
      <Text className="text-[13px] text-white/80">Ya está recortado. Si quieres otro tramo, vuelve y pega el enlace de nuevo.</Text>
    </View>
  );
}

/** The sound row's play (or stop) for a voice, an audio or one of ours (the video's own plays in the preview). */
function listenToChoice(choice: SoundChoice): void {
  const clip = audioClipOf(choice);
  if (clip) toggleClipPreview(clip.uri);
  if (choice.kind === 'preset') previewPreset(choice.presetId);
}

/** The bar of the viewers (prototype `vTop`): close, «Crear sticker» and its hint. */
function Header(props: { onBack: () => void; hint: string }) {
  return (
    <View className="flex-row items-center gap-1.5 px-2 pb-2.5 pt-1">
      <Pressable testID="cerrar-sticker-video" accessibilityLabel="Volver" onPress={props.onBack} className="h-10 w-10 items-center justify-center rounded-full active:bg-white/10">
        <X size={22} color="white" />
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text className="text-[15px] font-bold text-white">Crear sticker</Text>
        <Text numberOfLines={1} className="text-[12px] text-white/75">{props.hint}</Text>
      </View>
    </View>
  );
}

/** «Sonido» as a pill of the editor's second row (prototype `.tools.sub`): it opens the sheet. */
function SoundPill(props: { onPress: () => void; disabled: boolean }) {
  return (
    <View className="flex-row justify-center">
      <Pressable testID="abrir-sonido-sticker" disabled={props.disabled} onPress={props.onPress} className={`h-9 flex-row items-center gap-1.5 rounded-full bg-white/10 px-3 active:bg-white/20 ${props.disabled ? 'opacity-50' : ''}`}>
        <Music size={18} color="white" />
        <Text className="text-[12px] font-bold text-white">Sonido</Text>
      </Pressable>
    </View>
  );
}

const SOUND_ICONS = { original: Volume2, voice: Mic, upload: Music, preset: Music, none: Ban, spoken: AudioLines } as const;

/** What the sticker will sound like (design ss-01): a tap opens the sheet, the round button listens. */
function SoundRow(props: { choice: SoundChoice; clipLength: string; listening: boolean; onOpen: () => void; onListen: () => void; disabled: boolean }) {
  const colors = useColores();
  const summary = soundSummary(props.choice);
  const Icon = SOUND_ICONS[props.choice.kind];
  const canListen = props.choice.kind === 'original' || props.choice.kind === 'preset' || audioClipOf(props.choice) !== null;
  return (
    <Pressable testID="fila-sonido-sticker" disabled={props.disabled} onPress={props.onOpen} className="min-h-[60px] flex-row items-center gap-3.5 rounded-[22px] bg-white/10 px-4 py-2.5 active:bg-white/15">
      <Icon size={22} color="white" />
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-2">
          <Text className="text-[15px] font-semibold text-white">{summary.title}</Text>
          {props.choice.kind === 'original' ? <Text className="rounded-full bg-white/15 px-2 text-[12px] text-white/80">{props.clipLength}</Text> : null}
        </View>
        <Text numberOfLines={1} className="text-[12px] text-white/70">{summary.detail}</Text>
      </View>
      {canListen ? (
        <Pressable testID="escuchar-sonido-sticker" accessibilityLabel={props.listening ? 'Detener' : 'Escuchar el sonido'} disabled={props.disabled} onPress={props.onListen} className="h-11 w-11 items-center justify-center rounded-full bg-primary">
          {props.listening ? <Pause size={18} color={colors['on-primary']} /> : <Play size={18} color={colors['on-primary']} />}
        </Pressable>
      ) : null}
    </Pressable>
  );
}

/** «Recorte del video» (design ss-01): the strip, how long and from where to where. */
function TrimCard(props: { videoMs: number; trim: TrimWindow | null; frames: Parameters<typeof VideoTrimStrip>[0]['frames']; onChange: (trim: TrimWindow) => void; onCommit: (trim: TrimWindow) => void }) {
  const summary = props.trim ? trimSummary(props.trim) : null;
  return (
    <View className="gap-3 rounded-[22px] bg-white/10 px-4 py-3">
      <View className="flex-row items-center justify-between">
        <Text className="text-[12px] font-extrabold uppercase tracking-wider text-white/70">Recorte del video</Text>
        {summary ? <Text testID="sticker-video-duracion" className="rounded-full bg-primary px-2 py-0.5 text-[12px] font-bold text-on-primary">{summary.length}</Text> : null}
      </View>
      {props.trim && summary ? (
        <>
          <VideoTrimStrip videoMs={props.videoMs} trim={props.trim} frames={props.frames} onChange={props.onChange} onCommit={props.onCommit} />
          <View className="flex-row items-center justify-between">
            <Text className="text-[13px] text-white/70">Elige hasta 6 segundos</Text>
            <Text testID="sticker-video-rango" className="text-[13px] font-semibold text-white" style={{ fontVariant: ['tabular-nums'] }}>{summary.range}</Text>
          </View>
        </>
      ) : (
        <View className="h-14 items-center justify-center"><ActivityIndicator color="white" /></View>
      )}
    </View>
  );
}

/** Save, or save and send (prototype `.edf`): «Guardar en Mis stickers» in white and the round send; while it uploads, how far it is. */
function Footer(props: { phase: Phase; source: string; ready: boolean; onSave: () => void; onSend: () => void }) {
  const colors = useColores();
  const busy = props.phase.kind !== 'editing';
  const progress = props.phase.kind === 'uploading' ? `Subiendo ${props.source}… ${Math.round(props.phase.ratio * PERCENT)} %` : props.phase.kind === 'converting' ? 'Convirtiendo en sticker…' : null;
  const off = busy || !props.ready;
  return (
    <View className="gap-2 px-4 pb-3 pt-3">
      {progress ? (
        <View testID="progreso-sticker-video" className="flex-row items-center justify-center gap-2">
          <ActivityIndicator size="small" color="white" />
          <Text className="text-[13px] text-white/75">{progress}</Text>
        </View>
      ) : (
        <Text className="text-[12px] text-white/75">Sticker personal · se guarda en Mis stickers</Text>
      )}
      <View className="flex-row items-center gap-2">
        <Pressable testID="guardar-sticker-video" disabled={off} onPress={props.onSave} className={`h-12 flex-1 items-center justify-center rounded-full bg-white active:opacity-80 ${off ? 'opacity-50' : ''}`}>
          <Text className="text-[14px] font-bold text-black">Guardar en Mis stickers</Text>
        </Pressable>
        <Pressable testID="enviar-sticker-video" accessibilityLabel="Guardar y enviar el sticker" disabled={off} onPress={props.onSend} className={`h-12 w-12 items-center justify-center rounded-full bg-primary active:opacity-80 ${off ? 'opacity-50' : ''}`}>
          {busy ? <ActivityIndicator color={colors['on-primary']} /> : <Send size={20} color={colors['on-primary']} />}
        </Pressable>
      </View>
    </View>
  );
}
