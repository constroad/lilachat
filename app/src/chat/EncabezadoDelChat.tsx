import { useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ArrowLeft, Building2, CalendarClock, ChevronDown, Link, Lock, MoreVertical, NotebookPen, Phone, Video } from 'lucide-react-native';
import { CALL_MENU, GROUP_CALL_MENU } from './chatHeaderMenu';
import { HeaderDropdown } from './HeaderDropdown';
import type { ChatHeaderMenu } from './useChatHeaderMenu';
import { useMargenes } from '../ui/useMargenes';
import { Avatar } from '../ui/Avatar';
import { useColores } from '../ui/tema';
import { AppChatHeader, useAppOfChat } from '../spaces/apps/AppChatHeader';

/** El avatar de la cabecera (dp): 40, como WhatsApp (antes 36). */
const AVATAR_DE_CABECERA = 40;
/** The call menu hangs under the camera, the ⋮ one under the ⋮ (dp from the right edge). */
const CALL_MENU_RIGHT = 52;
const CHAT_MENU_RIGHT = 8;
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
}) {
  const colores = useColores();
  const margenes = useMargenes();
  const [openMenu, setOpenMenu] = useState<'calls' | 'chat' | null>(null);
  const directoryApp = useAppOfChat(props.app ?? { jwt: '' });
  const { foto: fotoVisible } = props;
  const shownName = props.cliente || props.prospectHeader ? props.nombre.replace(/^# /, '') : props.nombre;
  if (directoryApp) return <AppChatHeader app={directoryApp} spaceId={props.app?.spaceId} jwt={props.app?.jwt} connected={props.conectado} menu={props.menu} onBack={props.onVolver} />;
  // Como el diseño: FLECHA (no la palabra «Atrás»), avatar del chat junto al
  // nombre, y el menú al final.
  return (
    <View className="flex-row items-center gap-2 border-b border-outline/10 bg-surface px-3 pb-3" style={{ paddingTop: margenes.cabecera }}>
      <Pressable onPress={props.onVolver} testID="btn-volver" className="h-11 w-11 items-center justify-center">
        <ArrowLeft size={22} color={colores["on-surface"]} />
      </Pressable>
      {/* Tocar el avatar Y el nombre abre el detalle, como en WhatsApp: es
          donde la gente lo busca, mucho antes que en el menú de tres puntos.
          Los dos van dentro del MISMO Pressable — que solo responda el avatar
          deja un área táctil chiquita al lado de un nombre que parece tocable. */}
      <Pressable
        testID="btn-abrir-detalle"
        accessibilityLabel="Ver el detalle del chat"
        onPress={props.onAbrirDetalle}
        className="min-w-0 flex-1 flex-row items-center gap-2"
      >
      {props.prospectHeader ? props.prospectHeader.avatar : (
      <Avatar
        nombre={props.debtPerson ?? shownName}
        foto={fotoVisible}
        tamano={AVATAR_DE_CABECERA}
        icono={props.debtPerson ? undefined : props.borrador ? <NotebookPen size={20} color={colores.primary} /> : props.cliente ? <Building2 size={20} color={colores['on-surface-variant']} /> : undefined}
      />
      )}
      <View className="min-w-0 flex-1">
        <View className="flex-row items-center gap-1.5">
          {/* El candado va PEGADO al nombre y no en una banda aparte: es una
              propiedad de con quién se está hablando, y tiene que verse en la
              misma mirada que el nombre. */}
          {props.secreto ? <Lock size={13} color={colores.primary} /> : null}
          {/* José 27/11: one line cut with «…», like WhatsApp (it replaces the 2 lines of 20/11). */}
          <Text className="min-w-0 flex-1 text-base font-bold text-on-surface" numberOfLines={1} ellipsizeMode="tail">
            {shownName}
          </Text>
        </View>
        <HeaderSubtitle connected={props.conectado} line={props.subtitulo} typing={props.otroEscribe} group={props.grupo} own={props.prospectHeader?.subtitle} />
      </View>
      </Pressable>
      {props.prospectHeader ? props.prospectHeader.actions : (
      <>
      {/* Calls like WhatsApp (José, 21/10): the camera with its arrow opens voice or video; in a group, the group call (pending 56). */}
      {props.puedeLlamar ? (
        <Pressable testID="btn-llamadas" accessibilityLabel="Llamar" onPress={() => setOpenMenu('calls')} className="h-11 flex-row items-center justify-center gap-0.5 px-1.5">
          <Video size={21} color={colores["on-surface-variant"]} />
          <ChevronDown size={14} color={colores["on-surface-variant"]} />
        </Pressable>
      ) : null}
      <Pressable
        testID="btn-menu-chat"
        accessibilityLabel="Más opciones"
        onPress={() => {
          props.menu.refresh();
          setOpenMenu('chat');
        }}
        android_ripple={{ color: colores.outline, borderless: true, radius: 22 }}
        className="h-11 w-11 items-center justify-center"
      >
        <MoreVertical size={20} color={colores["on-surface-variant"]} />
      </Pressable>
      </>
      )}
      <HeaderDropdown testID="menu-llamadas" visible={openMenu === 'calls'} options={props.grupo ? GROUP_CALL_OPTIONS : CALL_OPTIONS} right={CALL_MENU_RIGHT} onSelect={(id) => (id === 'schedule' ? props.onProgramarLlamada?.() : id === 'link' ? props.onEnlaceDeLlamada?.() : props.onLlamar(id === 'video'))} onClose={() => setOpenMenu(null)} />
      <HeaderDropdown testID="menu-del-chat" visible={openMenu === 'chat'} options={props.menu.options} right={CHAT_MENU_RIGHT} onSelect={props.menu.select} onClose={() => setOpenMenu(null)} />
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
  return (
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
  );
}
