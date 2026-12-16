import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, ReduceMotion } from 'react-native-reanimated';
import { MOTION_CURVES, MOTION_MS } from '@lilachat/shared';
import { FoldDivider, FoldingPicture, FoldingSubtitle, FoldingTitle } from './HeaderFold';
import { chatHeaderShowsBack, useInSidePanel } from '../ui/sidePanel';
import { ArrowLeft, Building2, CalendarClock, Link, Lock, MoreVertical, NotebookPen, Phone, Video } from 'lucide-react-native';
import { CALL_MENU, GROUP_CALL_MENU } from './chatHeaderMenu';
import { HeaderDropdown } from './HeaderDropdown';
import { HEADER_ICONS_CLASS, HEADER_ICON_CLASS, HEADER_ICON_DP, HEADER_ICON_RIPPLE } from './headerIcon';
import type { ChatHeaderMenu } from './useChatHeaderMenu';
import { useMargenes } from '../ui/useMargenes';
import { Avatar } from '../ui/Avatar';
import { ChannelTile } from '../ui/ChannelTile';
import { useColores } from '../ui/tema';
import { AppChatHeader, useAppOfChat } from '../spaces/apps/AppChatHeader';

/** El avatar de la cabecera (dp): 40, como WhatsApp (antes 36). */
const AVATAR_DE_CABECERA = 40;
const TILE_SIZE = { width: AVATAR_DE_CABECERA, height: AVATAR_DE_CABECERA };
/** The header's round buttons (prototype `.ib`: 42 dp). Literal, so NativeWind sees it. */
const ROUND_BUTTON = 'h-[42px] w-[42px] items-center justify-center rounded-full';
const ROUND_BUTTON_DP = 42;
const ROUND_RIPPLE = (color: string) => ({ color, borderless: true, radius: ROUND_BUTTON_DP / 2 });
/** The row's side padding (dp): the menus hang under the button that opened them. */
const HEADER_PADDING = 8;
/** The call menu hangs under the phone (two buttons from the edge), the ⋮ one under the ⋮ (dp from the right edge). */
const CALL_MENU_RIGHT = HEADER_PADDING + 2 * HEADER_ICON_DP;
const CHAT_MENU_RIGHT = HEADER_PADDING;
/** The menus hang just under the 62 dp row. */
const MENU_BELOW = 58;
const CALL_ICONS = { voice: Phone, video: Video, schedule: CalendarClock, link: Link } as const;
const CALL_OPTIONS = CALL_MENU.map((option) => ({ ...option, Icon: CALL_ICONS[option.id] }));
const GROUP_CALL_OPTIONS = GROUP_CALL_MENU.map((option) => ({ ...option, Icon: CALL_ICONS[option.id] }));
/** A presence line may shrink this much before it is cut (FL13d). */
const MIN_LINE_SCALE = 0.85;

/** A Dali prospect's conversation (dl-02): its circle, «phone · origin» and «Llamar · Ficha» (`useProspectDoor`). */
export type ProspectHeader = { avatar: ReactNode; subtitle: ReactNode; actions: ReactNode };

/**
 * La cabecera del chat (salió de `ChatScreen`, que pasaba de 900 líneas): la
 * flecha, el avatar y el nombre que abren el detalle, el estado de conexión o
 * presencia, las llamadas en un 1:1 y el ⋮.
 */
export function EncabezadoDelChat(props: {
  nombre: string;
  foto?: string;
  secreto: boolean;
  /** Un borrador (chat contigo mismo): la libreta, como en la lista. */
  borrador?: boolean;
  /** A debt's chat (José 10/12): the initials of that person instead of the notebook. */
  debtPerson?: string;
  conectado: boolean;
  subtitulo: string;
  /** A group or channel: its subtitle is cut with «…», never shrunk to fit. */
  grupo?: boolean;
  otroEscribe: boolean;
  /** A 1:1 calls the other; a group or channel opens its group call (pending 56). */
  puedeLlamar: boolean;
  onVolver: () => void;
  onAbrirDetalle: () => void;
  onLlamar: (conVideo: boolean) => void;
  /** Pending 42: a scheduled call and a call link, from the same menu. */
  onProgramarLlamada?: () => void;
  onEnlaceDeLlamada?: () => void;
  /** The ⋮'s options (José, 21/10: it opened the same as the avatar). */
  menu: ChatHeaderMenu;
  /** A 1:1 with an app: its own head (design e-26) once the space's directory knows it. */
  app?: { appId: string; spaceId?: string; jwt: string };
  /** A client's channel (pending 21, design f-03): the building and its name without «#». */
  cliente?: boolean;
  /** A Dali prospect's channel (dl-02): its pieces replace the avatar, the line, the calls and the ⋮; no «#» either. */
  prospectHeader?: ProspectHeader;
  /** The bookmarks of a chat with categories (José 16/12): the first of the icons. */
  links?: ReactNode;
}) {
  const colores = useColores();
  const margenes = useMargenes();
  const [openMenu, setOpenMenu] = useState<'calls' | 'chat' | null>(null);
  const inSidePanel = useInSidePanel();
  const directoryApp = useAppOfChat(props.app ?? { jwt: '' });
  const { foto: fotoVisible } = props;
  // A space's channel comes as «# name» (`NavegacionDeSesion`): its tile already draws the #, so the name goes alone (prototype `chatHeader`).
  const shownName = props.nombre.replace(/^# /, '');
  const channel = !props.cliente && !props.prospectHeader && props.nombre.startsWith('# ');
  const showBack = chatHeaderShowsBack(inSidePanel);
  if (directoryApp) return <AppChatHeader app={directoryApp} spaceId={props.app?.spaceId} jwt={props.app?.jwt} connected={props.conectado} menu={props.menu} links={props.links} onBack={props.onVolver} />;
  // One UI (José 15/12, prototype `.hd`): 62 dp on the screen's background, round 42 dp buttons, the
  // chat's picture (a person's circle, a channel's tile in its tone, a client's tile in ink) and its name.
  return (
    <View className="bg-background" style={{ paddingTop: margenes.cabecera }}>
    <FoldDivider className="bg-outline/30" />
    <View className="h-[62px] flex-row items-center gap-2 px-2">
      {showBack ? (
        <Pressable onPress={props.onVolver} testID="btn-volver" accessibilityLabel="Volver" android_ripple={ROUND_RIPPLE(colores.outline)} className={ROUND_BUTTON}>
          <ArrowLeft size={22} color={colores["on-surface"]} />
        </Pressable>
      ) : null}
      {/* Tocar el avatar Y el nombre abre el detalle, como en WhatsApp: es
          donde la gente lo busca, mucho antes que en el menú de tres puntos.
          Los dos van dentro del MISMO Pressable — que solo responda el avatar
          deja un área táctil chiquita al lado de un nombre que parece tocable. */}
      <Pressable
        testID="btn-abrir-detalle"
        accessibilityLabel="Ver el detalle del chat"
        onPress={props.onAbrirDetalle}
        className="min-w-0 flex-1 flex-row items-center gap-2.5"
      >
      <FoldingPicture>
      {props.prospectHeader ? props.prospectHeader.avatar : props.cliente ? (
        // A client's tile is the ink of the theme, as in the list (One UI, 15/12).
        <View testID="cabecera-mosaico-cliente" style={TILE_SIZE} className="items-center justify-center rounded-[14px] bg-on-surface">
          <Building2 size={20} color={colores.surface} />
        </View>
      ) : channel && !fotoVisible ? (
        // A channel: # on the tone fixed by its name, the same tile as in the list.
        <ChannelTile testID="cabecera-mosaico-canal" name={shownName} size={AVATAR_DE_CABECERA} />
      ) : (
      <Avatar
        nombre={props.debtPerson ?? shownName}
        foto={fotoVisible}
        tamano={AVATAR_DE_CABECERA}
        group={props.grupo}
        icono={props.debtPerson ? undefined : props.borrador ? <NotebookPen size={20} color={colores.primary} /> : undefined}
      />
      )}
      </FoldingPicture>
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          {/* El candado va PEGADO al nombre y no en una banda aparte: es una
              propiedad de con quién se está hablando, y tiene que verse en la
              misma mirada que el nombre. */}
          {props.secreto ? <Lock size={14} color={colores.primary} /> : null}
          {/* José 27/11: one line cut with «…», like WhatsApp (it replaces the 2 lines of 20/11). */}
          {/* The fold wrapper takes the row's room; the name inside keeps its own height (a flex-1 here collapsed it to 0, OTA 38d7e793). */}
          <FoldingTitle keepOpen={Boolean(props.otroEscribe)} alone={props.conectado && !props.subtitulo && !props.prospectHeader?.subtitle}>
            <Text className="text-[17px] font-bold text-on-surface" numberOfLines={1} ellipsizeMode="tail">
              {shownName}
            </Text>
          </FoldingTitle>
        </View>
        <FoldingSubtitle keepOpen={Boolean(props.otroEscribe)}>
          <HeaderSubtitle connected={props.conectado} line={props.subtitulo} typing={props.otroEscribe} group={props.grupo} own={props.prospectHeader?.subtitle} />
        </FoldingSubtitle>
      </View>
      </Pressable>
      {/* Together, with no air between them (José 16/12: they were too far apart). */}
      <View className={HEADER_ICONS_CLASS}>
      {props.links}
      {props.prospectHeader ? props.prospectHeader.actions : (
      <>
      {/* Calls (prototype: call, video): the phone opens voice, video, a scheduled call and a link (José 21/10);
          the camera starts a video call. In a group, the group call (pending 56). */}
      {props.puedeLlamar ? (
        <>
          <Pressable testID="btn-llamadas" accessibilityLabel="Llamar" onPress={() => setOpenMenu('calls')} android_ripple={HEADER_ICON_RIPPLE(colores.outline)} className={HEADER_ICON_CLASS}>
            <Phone size={21} color={colores["on-surface"]} />
          </Pressable>
          <Pressable testID="btn-videollamada" accessibilityLabel="Videollamada" onPress={() => props.onLlamar(true)} android_ripple={HEADER_ICON_RIPPLE(colores.outline)} className={HEADER_ICON_CLASS}>
            <Video size={22} color={colores["on-surface"]} />
          </Pressable>
        </>
      ) : null}
      <Pressable
        testID="btn-menu-chat"
        accessibilityLabel="Más opciones"
        onPress={() => {
          props.menu.refresh();
          setOpenMenu('chat');
        }}
        android_ripple={HEADER_ICON_RIPPLE(colores.outline)}
        className={HEADER_ICON_CLASS}
      >
        <MoreVertical size={21} color={colores["on-surface"]} />
      </Pressable>
      </>
      )}
      </View>
    </View>
      <HeaderDropdown testID="menu-llamadas" visible={openMenu === 'calls'} options={props.grupo ? GROUP_CALL_OPTIONS : CALL_OPTIONS} right={CALL_MENU_RIGHT} below={MENU_BELOW} onSelect={(id) => (id === 'schedule' ? props.onProgramarLlamada?.() : id === 'link' ? props.onEnlaceDeLlamada?.() : props.onLlamar(id === 'video'))} onClose={() => setOpenMenu(null)} />
      <HeaderDropdown testID="menu-del-chat" visible={openMenu === 'chat'} options={props.menu.options} right={CHAT_MENU_RIGHT} below={MENU_BELOW} onSelect={props.menu.select} onClose={() => setOpenMenu(null)} />
    </View>
  );
}

/**
 * The line under the name. The connection state is SAID first: a message that does not go out without an
 * explanation is what makes people distrust a messaging app. Then a prospect's own line (unless someone types),
 * or the presence.
 */
function HeaderSubtitle(props: { connected: boolean; line: string; typing: boolean; group?: boolean; own?: ReactNode }) {
  if (!props.connected) {
    // One line, like WhatsApp (José, 21/10): what does not go out yet keeps its clock in the bubble.
    return (
      <Text className="text-xs text-on-surface-variant" testID="estado-conexion" numberOfLines={1}>
        Conectando…
      </Text>
    );
  }
  if (props.own && !props.typing) return <View testID="estado-prospecto" className="flex-row items-center gap-1.5">{props.own}</View>;
  if (!props.line) return null;
  // The typing line and the presence fade into each other (CHAT-MOTION e): a new key per state replays the fade.
  return (
    <Animated.View key={props.typing ? 'typing' : 'presence'} entering={TYPING_FADE}>
    <Text
      testID="estado-presencia"
      className={`text-xs ${props.typing ? 'text-primary' : 'text-on-surface-variant'}`}
      numberOfLines={1}
      // With video, call and menu the room is short: before cutting «últ. vez» the text shrinks a little (FL13d).
      // A group's line is short now (a few names or a count) and never shrinks.
      adjustsFontSizeToFit={!props.group}
      minimumFontScale={MIN_LINE_SCALE}
    >
      {props.line}
    </Text>
    </Animated.View>
  );
}

const TYPING_FADE = FadeIn.duration(MOTION_MS.typingFade).easing(Easing.bezier(...MOTION_CURVES.standard)).reduceMotion(ReduceMotion.System);
