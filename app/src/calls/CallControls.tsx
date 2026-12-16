import type { ReactNode } from 'react';
import { Pressable, Switch, Text, View } from 'react-native';
import { AudioLines, ChevronDown, MessageSquare, Mic, MicOff, MonitorUp, MoreHorizontal, Phone, SmilePlus, Sparkles, SwitchCamera, Video, VideoOff, Volume2, type LucideIcon } from 'lucide-react-native';
import { CALL_EMOJIS, QUICK_CALL_EMOJIS, type CallEmoji } from '@lilachat/shared';
import { Sheet } from '../ui/Sheet';
import { CardRows } from '../ui/CardRows';
import { useColores } from '../ui/tema';
import { useMargenes } from '../ui/useMargenes';
import type { CallControl, MoreOption } from './callBarLayout';

/** The call goes to a pill over the app. Over a video it is on a dark disc, or it would vanish on a light picture. */
export function MinimizeButton(props: { onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID="btn-minimizar-llamada" accessibilityLabel="Minimizar la llamada" onPress={props.onPress} className="h-11 w-11 items-center justify-center rounded-full bg-black/40 active:opacity-70">
      <ChevronDown size={24} color={colors['on-call']} />
    </Pressable>
  );
}

/** Over the video (prototype): who and for how long on the left, and what the call adds on the right. */
export function CallVideoTop(props: { name: string; caption: string; onMinimize: () => void; children?: ReactNode }) {
  const margins = useMargenes();
  return (
    <View className="absolute left-3.5 right-3.5 z-10 flex-row items-center gap-2" style={{ top: margins.cabecera + 8 }}>
      <MinimizeButton onPress={props.onMinimize} />
      <View className="min-w-0 flex-1 flex-row">
        <View className="max-w-full shrink flex-row items-center rounded-full bg-black/40 px-3 py-1.5">
          <Text testID="nombre-llamada" className="shrink text-[15px] font-bold text-on-call" numberOfLines={1}>{props.name}</Text>
          <Text testID="estado-llamada" className="text-[15px] font-bold text-on-call" style={TABULAR} numberOfLines={1}>{` · ${props.caption}`}</Text>
        </View>
      </View>
      {props.children}
    </View>
  );
}

const TABULAR = { fontVariant: ['tabular-nums' as const] };

export type CallControlProps = {
  controls: CallControl[];
  cameraOn: boolean;
  muted: boolean;
  speaker: boolean;
  sharing: boolean;
  frontCamera: boolean;
  onMore: () => void;
  onToggleCamera: () => void;
  onFlip: () => void;
  onScreen: () => void;
  onToggleSpeaker: () => void;
  onToggleMute: () => void;
};

type Spec = { Icon: LucideIcon; name: string; label: string; onPress: () => void; on?: boolean; testID: string };

/** `on` is the state that differs from a call as it starts: it goes white, so it is seen at a glance. */
function specOf(props: CallControlProps): Record<CallControl, Spec> {
  return {
    speaker: { Icon: Volume2, name: 'Altavoz', label: 'Altavoz', onPress: props.onToggleSpeaker, on: props.speaker, testID: 'btn-altavoz' },
    mic: { Icon: props.muted ? MicOff : Mic, name: props.muted ? 'Silenciado' : 'Silenciar', label: props.muted ? 'Activar el micrófono' : 'Silenciar', onPress: props.onToggleMute, on: props.muted, testID: 'btn-silenciar' },
    camera: { Icon: props.cameraOn ? Video : VideoOff, name: 'Video', label: props.cameraOn ? 'Apagar la cámara' : 'Prender la cámara', onPress: props.onToggleCamera, on: !props.cameraOn, testID: 'btn-video' },
    flip: { Icon: SwitchCamera, name: 'Girar', label: props.frontCamera ? 'Usar la cámara trasera' : 'Usar la cámara frontal', onPress: props.onFlip, testID: 'btn-girar-camara' },
    screen: { Icon: MonitorUp, name: 'Pantalla', label: props.sharing ? 'Dejar de compartir la pantalla' : 'Compartir pantalla', onPress: props.onScreen, on: props.sharing, testID: 'btn-compartir-pantalla' },
    more: { Icon: MoreHorizontal, name: 'Más', label: 'Más opciones', onPress: props.onMore, testID: 'btn-mas-opciones' },
  };
}

function RoundControl(props: Spec & { size: number }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID} accessibilityLabel={props.label} accessibilityState={{ selected: Boolean(props.on) }} onPress={props.onPress} style={{ width: props.size, height: props.size }} className={`items-center justify-center rounded-full active:opacity-70 ${props.on ? 'bg-on-call' : 'bg-on-call/[0.16]'}`}>
      <props.Icon size={24} color={props.on ? colors['call-bottom'] : colors['on-call']} />
    </Pressable>
  );
}

const VOICE_BUTTON = 64;
const DOCK_BUTTON = 48;

/** A voice call's controls: round, 64, with their names under them. */
export function CallButtons(props: CallControlProps) {
  const specs = specOf(props);
  return (
    <View testID="barra-llamada" className="flex-row justify-center gap-[18px]">
      {props.controls.map((key) => (
        <View key={key} className="w-[72px] items-center gap-1.5">
          <RoundControl {...specs[key]} size={VOICE_BUTTON} />
          <Text className="text-[12px] text-on-call" numberOfLines={1}>{specs[key].name}</Text>
        </View>
      ))}
    </View>
  );
}

/** A video call's bar: it floats over the picture, with hanging up at its end. */
export function CallDock(props: CallControlProps & { onHangUp: () => void }) {
  const specs = specOf(props);
  return (
    <View testID="barra-llamada" className="h-[76px] flex-row items-center justify-evenly rounded-full bg-call-bar/[0.85] px-2">
      {props.controls.map((key) => <RoundControl key={key} {...specs[key]} size={DOCK_BUTTON} />)}
      <HangUpButton size={58} onPress={props.onHangUp} />
    </View>
  );
}

const HANDSET_DOWN = { transform: [{ rotate: '135deg' }] };

export function HangUpButton(props: { size: number; onPress: () => void; label?: string; testID?: string }) {
  const colors = useColores();
  return (
    <Pressable testID={props.testID ?? 'btn-colgar'} accessibilityLabel={props.label ?? 'Colgar'} onPress={props.onPress} style={{ width: props.size, height: props.size }} className="items-center justify-center rounded-full bg-call-end active:opacity-80">
      {/* The handset lying down, whole (prototype `call_end`): lucide's «off» is crossed out. */}
      <View style={HANDSET_DOWN}><Phone size={Math.round(props.size * 0.4)} color={colors['on-call']} fill={colors['on-call']} /></View>
    </Pressable>
  );
}

/** Always in sight during a call (prototype): four effects at a tap, and the winks and stickers. */
export function QuickReactions(props: { overVideo?: boolean; onEmoji: (emoji: CallEmoji) => void; onMore: () => void }) {
  const colors = useColores();
  return (
    <View testID="reacciones-rapidas" className={`flex-row items-center rounded-full px-2 ${props.overVideo ? 'self-start bg-black/45' : 'self-center bg-on-call/[0.12]'}`}>
      {QUICK_CALL_EMOJIS.map((emoji) => (
        <Pressable key={emoji} testID={`efecto-${emoji}`} accessibilityLabel={`Mandar ${emoji}`} onPress={() => props.onEmoji(emoji)} className="h-11 w-10 items-center justify-center active:opacity-60">
          <Text className="text-[24px]" allowFontScaling={false}>{emoji}</Text>
        </Pressable>
      ))}
      <Pressable testID="btn-efectos" accessibilityLabel="Guiños y stickers" onPress={props.onMore} className="h-11 flex-row items-center gap-1 px-2 active:opacity-60">
        <SmilePlus size={20} color={colors['on-call']} />
        <Text className="text-[13px] font-bold text-on-call">Stickers</Text>
      </Pressable>
    </View>
  );
}

type MoreProps = { options: MoreOption[]; video: boolean; speaker: boolean; onToggleSpeaker: () => void; noiseSuppression: boolean; onNoiseSuppression: (on: boolean) => void; onClose: () => void; onMessage: () => void; onReactions: () => void; onEmoji: (emoji: CallEmoji) => void };

/** «Más»: every effect, the speaker of a video call, a message, noise cancellation, and winks and stickers. */
export function CallMoreSheet(props: MoreProps) {
  const pick = (action: () => void) => {
    props.onClose();
    action();
  };
  const has = (option: MoreOption) => props.options.includes(option);
  return (
    <Sheet visible onClose={props.onClose} testID="hoja-mas-opciones" tone="background" className="px-3">
      <Text className="px-2 pb-3 pt-2 text-[18px] font-extrabold text-on-surface">{props.video ? 'Opciones de videollamada' : 'Opciones de llamada'}</Text>
      <View className="mb-3 flex-row justify-between rounded-[26px] bg-surface px-2 py-1.5">
        {CALL_EMOJIS.map((emoji) => (
          <Pressable key={emoji} testID={`hoja-efecto-${emoji}`} accessibilityLabel={`Mandar ${emoji}`} onPress={() => pick(() => props.onEmoji(emoji))} className="h-11 w-11 items-center justify-center rounded-full">
            <Text className="text-[26px]" allowFontScaling={false}>{emoji}</Text>
          </Pressable>
        ))}
      </View>
      <CardRows>
        {has('speaker') ? <SwitchRow key="speaker" testID="opcion-altavoz" Icon={Volume2} label="Altavoz" value={props.speaker} onChange={props.onToggleSpeaker} /> : null}
        <SwitchRow key="noise" testID="opcion-cancelacion-ruido" Icon={AudioLines} label="Cancelación de ruido" hint="Baja el ruido de la obra y del tráfico" value={props.noiseSuppression} onChange={props.onNoiseSuppression} />
        {has('message') ? <MoreRow key="message" testID="opcion-enviar-mensaje" Icon={MessageSquare} label="Enviar mensaje" onPress={() => pick(props.onMessage)} /> : null}
        {has('reactions') ? <MoreRow key="reactions" testID="opcion-guinos" Icon={Sparkles} label="Guiños y stickers" onPress={() => pick(props.onReactions)} /> : null}
      </CardRows>
    </Sheet>
  );
}

function RowIcon(props: { Icon: LucideIcon }) {
  const colors = useColores();
  return <View className="h-10 w-10 items-center justify-center rounded-full bg-primary/10"><props.Icon size={20} color={colors.primary} /></View>;
}

function SwitchRow(props: { testID: string; Icon: LucideIcon; label: string; hint?: string; value: boolean; onChange: (on: boolean) => void }) {
  const colors = useColores();
  return (
    <View testID={props.testID} className="min-h-[64px] flex-row items-center gap-4 px-4">
      <RowIcon Icon={props.Icon} />
      <View className="flex-1">
        <Text className="text-[16px] text-on-surface">{props.label}</Text>
        {props.hint ? <Text className="text-[13px] text-on-surface-variant">{props.hint}</Text> : null}
      </View>
      <Switch testID={`switch-${props.testID.replace('opcion-', '')}`} value={props.value} onValueChange={props.onChange} trackColor={{ true: colors.badge, false: colors.outline }} thumbColor={colors['on-badge']} accessibilityLabel={props.label} />
    </View>
  );
}

function MoreRow(props: { testID: string; Icon: LucideIcon; label: string; onPress: () => void }) {
  return (
    <Pressable testID={props.testID} onPress={props.onPress} className="min-h-[58px] flex-row items-center gap-4 px-4 active:opacity-70">
      <RowIcon Icon={props.Icon} />
      <Text className="flex-1 text-[16px] text-on-surface">{props.label}</Text>
    </Pressable>
  );
}

/** The minimized call (pending 106): a pill over the app; tapping it brings the call back. */
export function CallPill(props: { peerName: string; caption: string; onPress: () => void }) {
  const colors = useColores();
  const margins = useMargenes();
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: margins.cabecera + 4, left: 0, right: 0, alignItems: 'center', zIndex: 50 }}>
      <Pressable testID="pastilla-llamada" accessibilityLabel={`Volver a la llamada con ${props.peerName}`} onPress={props.onPress} className="flex-row items-center gap-2 rounded-full bg-en-linea px-4 py-2.5 shadow-lg">
        <Video size={16} color={colors['on-primary']} />
        <Text className="max-w-[220px] text-[14px] font-semibold text-on-primary" numberOfLines={1}>{props.peerName}</Text>
        <Text className="font-mono text-[13px] text-on-primary/85">{props.caption}</Text>
      </Pressable>
    </View>
  );
}

/** A line over the call that says something went wrong, like a reaction the other did not get (pending 105b). */
export function CallNotice(props: { text: string | null }) {
  if (!props.text) return null;
  return (
    <View pointerEvents="none" className="mx-6 mb-3 rounded-2xl bg-black/60 px-4 py-2.5">
      <Text testID="aviso-llamada" className="text-center text-[14px] text-white">{props.text}</Text>
    </View>
  );
}
