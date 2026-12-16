import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Modal } from '../ui/Modal';
import { ArrowLeft, Bell, BellOff, Pencil, Phone, Search, UserPlus, Video } from 'lucide-react-native';
import { getCurrentSpaceId } from '../spaces/currentSpace';
import {
  accionesDeMiembro,
  nombreDeContacto,
  puedeEditarInfo,
  type AccionDeMiembro,
} from '@lilachat/shared';
import { CHAT_DETAIL_TAB_LABEL, chatDetailPath, chatInfoLine, chatDetailTabs, initialChatDetailTab, personOfMember, type ChatDetailTab } from '@lilachat/shared';
import { useMySpaces } from '../spaces/currentSpace';
import { Segmentado } from '../ui/Segmentado';
import { ANCHO_MAXIMO_DE_CONTENIDO } from '../ui/disposicion';
import type { ChatDetail } from './chatDetail';
import { ChatSettingsTab } from './ChatSettingsTab';
import { DetailActions, type DetailAction } from './DetailActions';
import { useMuteSetting, type MuteSetting } from './useMuteSetting';
import { EditarNombreDeGrupo } from './EditarNombreDeGrupo';
import { elegirFotoDeGrupo, subirFotoDeGrupo } from './fotoDeGrupo';
import { IdentidadDelChat } from './IdentidadDelChat';
import { confirmacionDe } from './confirmacionesDeMiembro';
import { AccionesDeMiembro } from './AccionesDeMiembro';
import { ElegirParaSumar } from './ElegirParaSumar';
import type { Credential } from '../auth/credentialStore';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { useColores } from '../ui/tema';
import { ParticipantesDelGrupo, type Miembro } from './ParticipantesDelGrupo';
import { usePersonCard } from './personCard/usePersonCard';
import { VisorDeFoto } from '../ui/VisorDeFoto';
import { EditarDescripcion, TarjetaDeDescripcion } from './descripcion/DescripcionDelGrupo';
import { SeccionCompartido } from './CompartidoEnElChat';
import { useChatShared } from './useChatShared';
import type { SharedMessage } from '@lilachat/shared';
import { useMargenes } from '../ui/useMargenes';
import type { ServerMessage } from './socketClient';
import { Alert } from '../ui/ask/alert';

/**
 * The chat's info (One UI, José 16/12, prototype `info`): who or what it is,
 * the quick actions in one card, and its rows in cards under the tabs.
 *
 * It serves a 1:1 and a group, which are not the same screen: between two
 * there are no members to list and no group to leave, and leaving those rows
 * empty or inert is worse than not having them. `kind` decides.
 */
type Estado =
  | { fase: 'cargando' }
  | { fase: 'error'; mensaje: string }
  | { fase: 'listo'; detalle: ChatDetail };

const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'https://obrix.constroad.com';


export function ChatDetailScreen({
  visible,
  openAt,
  chatId,
  chatName,
  workspaceId,
  credential,
  mensajes,
  onCerrar,
  onSalio,
  onLlamar,
  onVerImagen,
  onBuscar,
  onInfoCambiada,
  tarjetas,
}: {
  visible: boolean;
  /** Opened from the chat's ⋮ (José, 21/10): at the shared media, or adding people. */
  openAt?: 'media' | 'add-members' | null;
  chatId: string;
  chatName: string;
  /** The space of the chat: «Sumar» lists its members instead of the contacts. */
  workspaceId?: string;
  credential: Credential;
  /** Los mensajes ya cargados: de ahí sale la tira de multimedia, sin pedir nada. */
  mensajes: ServerMessage[];
  onCerrar: () => void;
  /**
   * Se salió del grupo: hay que cerrar TAMBIÉN la conversación.
   *
   * Cerrar solo el detalle deja a la persona dentro del chat que acaba de
   * abandonar, con el campo de escribir habilitado sobre algo donde ya no puede
   * escribir. Hay que tocar atrás para enterarse de que funcionó (visto en el
   * emulador, 29/08/2026).
   */
  onSalio?: () => void;
  /** A 1:1 calls the other; a group or channel opens its group call. Absent where neither is possible. */
  onLlamar?: (video: boolean) => void;
  /** By `seq`, so a document without a thumbnail opens too (FL8); `shared`: what the tab brought that the chat had not loaded (12/12). */
  onVerImagen?: (seq: number, shared?: readonly SharedMessage[]) => void;
  /** Buscar dentro del chat (FL9): cierra el detalle y abre la barra. */
  onBuscar?: () => void;
  /**
   * Cambió el nombre o la foto: la cabecera de la conversación de atrás sigue
   * mostrando los viejos hasta que la lista se recargue, y ver el nombre nuevo
   * acá y el viejo al cerrar se lee como que no se guardó.
   */
  onInfoCambiada?: (info: { name?: string; avatarUrl?: string }) => void;
  /** Tarjetas que arma la conversación (20/10: los fijados), bajo las acciones. */
  tarjetas?: ReactNode;
}) {
  const colores = useColores();
  const personCard = usePersonCard({ jwt: credential.jwt, myUserId: credential.userId, spaceId: workspaceId, chatId });
  const margenes = useMargenes();
  const [estado, setEstado] = useState<Estado>({ fase: 'cargando' });
  const [accionando, setAccionando] = useState(false);
  /** La hoja para elegir a quién sumar. */
  const [agregando, setAgregando] = useState(false);
  const [viendoFoto, setViendoFoto] = useState(false);
  /** De qué participante está abierta la hoja de acciones. */
  const [menuDe, setMenuDe] = useState<Miembro | null>(null);
  const [editandoNombre, setEditandoNombre] = useState(false);
  const [editandoDescripcion, setEditandoDescripcion] = useState(false);
  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [aviso, setAviso] = useState('');
  const [tab, setTab] = useState<ChatDetailTab>('media');

  /**
   * Sumar o salir. Las dos recargan el detalle al terminar: es la lista que la
   * persona está mirando, y dejarla vieja después de una acción propia es lo que
   * hace dudar de si funcionó.
   */
  const llamar = useCallback(
    async (
      ruta: string,
      cuerpo?: Record<string, unknown>,
      metodo: 'POST' | 'DELETE' | 'PATCH' = 'POST'
    ) => {
      setAccionando(true);
      setAviso('');
      try {
        const respuesta = await fetch(`${BASE_URL}/api/chats/${chatId}/${ruta}`, {
          method: metodo,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${credential.jwt}`,
          },
          // Sacar a alguien va sin cuerpo: el id viaja en la ruta.
          ...(metodo === 'DELETE' ? {} : { body: JSON.stringify(cuerpo ?? {}) }),
          signal: AbortSignal.timeout(10_000),
        });
        if (!respuesta.ok) {
          const cuerpoError = (await respuesta.json().catch(() => null)) as {
            message?: string;
          } | null;
          // El motivo del server se muestra: son accionables («ya está en el
          // grupo»), no errores técnicos.
          setAviso(cuerpoError?.message ?? 'No se pudo.');
          return false;
        }
        return true;
      } catch {
        setAviso('Sin conexión. Prueba de nuevo.');
        return false;
      } finally {
        setAccionando(false);
      }
    },
    [chatId, credential.jwt]
  );

  const cargar = useCallback(async () => {
    setEstado({ fase: 'cargando' });
    try {
      const respuesta = await fetch(`${BASE_URL}/api${chatDetailPath(chatId, getCurrentSpaceId())}`, {
        headers: { Authorization: `Bearer ${credential.jwt}` },
        signal: AbortSignal.timeout(10_000),
      });
      if (!respuesta.ok) {
        setEstado({ fase: 'error', mensaje: 'No pudimos cargar los datos del chat.' });
        return;
      }
      const detalle = (await respuesta.json()) as ChatDetail;
      setEstado({ fase: 'listo', detalle });
    } catch {
      // **El error se DICE.** Una pantalla que se queda en blanco al fallar la
      // red es indistinguible de una pantalla rota.
      setEstado({ fase: 'error', mensaje: 'Sin conexión. Prueba de nuevo.' });
    }
  }, [chatId, credential.jwt]);

  useEffect(() => {
    if (visible) void cargar();
  }, [visible, cargar]);

  // From the ⋮: «Medios» opens that tab and scrolls to the tabs, again after each relayout until the person scrolls herself.
  const scrollRef = useRef<ScrollView>(null);
  const sharedY = useRef<number | null>(null);
  const followShared = useRef(false);
  const scrollToShared = () => sharedY.current !== null && scrollRef.current?.scrollTo({ y: sharedY.current, animated: true });
  useEffect(() => {
    followShared.current = visible && openAt === 'media';
    if (!visible) return;
    if (openAt === 'add-members') setAgregando(true);
    if (openAt === 'media') scrollToShared();
  }, [visible, openAt]);


  const agenda = agendaPorTelefono();
  const nombreDe = (miembro: Miembro) =>
    miembro.esYo
      ? 'Tú'
      : nombreDeContacto({ delServidor: miembro.name, telefono: miembro.phone, agenda }) ||
        'Sin nombre';

  const detalle = estado.fase === 'listo' ? estado.detalle : null;
  const mute = useMuteSetting({ chatId, jwt: credential.jwt, detail: detalle, onNotice: setAviso });
  const { spaces } = useMySpaces(credential.jwt);
  // Media, docs y links of the WHOLE chat, from the server (José 12/12); a secret chat, from the phone.
  const compartido = useChatShared({ jwt: credential.jwt, chatId, secret: detalle?.encrypted === true, visible: visible && detalle !== null && tab === 'media', messages: mensajes });
  const esGrupo = detalle?.kind === 'group';
  const detailKind = detalle?.kind;
  // Pending 69: each opening starts on the first tab, or on the one the ⋮ asked for; a reload after an edit keeps the tab.
  const tabChosenFor = useRef<string | null>(null);
  useEffect(() => {
    if (!visible) {
      tabChosenFor.current = null;
      return;
    }
    if (!detailKind || tabChosenFor.current === (openAt ?? '')) return;
    tabChosenFor.current = openAt ?? '';
    setTab(initialChatDetailTab(detailKind, openAt));
  }, [visible, openAt, detailKind]);
  /** Un chat solo contigo (19/10): nombre y foto propios, sin participantes ni ajustes de aviso. */
  const esBorrador = detalle?.kind === 'notas';

  /**
   * Los ids de los que ya están. Va memoizado porque el selector lo recibe como
   * dependencia: un array nuevo en cada render lo haría recalcular la lista
   * entera —agenda incluida— por cada tecla del buscador.
   */
  const yaEstan = useMemo(() => detalle?.members.map((uno) => uno.id) ?? [], [detalle]);

  /**
   * Qué se puede hacer con cada participante.
   *
   * Lo decide `accionesDeMiembro`, que le pregunta a las MISMAS reglas que
   * después aplica el server. Armar la lista de botones acá —«mostrar sacar si
   * soy admin»— sería una segunda copia de esas reglas, y las dos copias se
   * separan en el primer cambio.
   */
  const accionesPara = useCallback(
    (miembro: Miembro): AccionDeMiembro[] => {
      const yo = detalle?.members.find((uno) => uno.esYo);
      if (!yo || !detalle) return [];
      return accionesDeMiembro({
        quien: yo.id,
        aQuien: miembro.id,
        esGrupo: detalle.kind === 'group',
        esApp: miembro.app === true,
        miembros: detalle.members.map((uno) => ({ userId: uno.id, role: uno.role })),
      });
    },
    [detalle]
  );

  const puedoEditarInfo =
    detalle !== null &&
    puedeEditarInfo({
      quien: detalle.members.find((uno) => uno.esYo)?.id ?? '',
      esGrupo: detalle.kind !== 'direct',
      miembros: detalle.members.map((uno) => ({ userId: uno.id, role: uno.role })),
    }).ok;

  /** El nombre que se muestra: el del server manda sobre el que llegó por prop. */
  const nombreVisible = (esGrupo || esBorrador ? detalle?.name : undefined) ?? chatName;

  const acciones = detailActions({ onCall: onLlamar, onAdd: esGrupo ? () => setAgregando(true) : undefined, onSearch: onBuscar, mute: esBorrador ? null : mute });
  const channelSpace = detalle?.channel ? spaces?.find((space) => space.id === (detalle.channel?.workspaceId ?? workspaceId))?.name : undefined;

  const guardarNombre = async (nombre: string) => {
    if (await llamar('', { name: nombre }, 'PATCH')) {
      setEditandoNombre(false);
      onInfoCambiada?.({ name: nombre });
      await cargar();
    }
  };

  const guardarDescripcion = async (descripcion: string) => {
    if (await llamar('', { descripcion }, 'PATCH')) {
      setEditandoDescripcion(false);
      await cargar();
    }
  };

  const cambiarFoto = async () => {
    const eleccion = await elegirFotoDeGrupo();
    if (eleccion.tipo === 'sin-permiso') {
      return setAviso('Permite la cámara para sacar la foto.');
    }
    if (eleccion.tipo !== 'foto') return;

    setSubiendoFoto(true);
    setAviso('');
    const r = await subirFotoDeGrupo({
      baseUrl: BASE_URL,
      chatId,
      jwt: credential.jwt,
      foto: eleccion.foto,
    });
    setSubiendoFoto(false);
    if (!r.ok) return setAviso(r.motivo);
    onInfoCambiada?.({ avatarUrl: r.avatarUrl });
    await cargar();
  };

  /**
   * Todas SE PREGUNTAN antes, y el texto dice qué va a pasar de verdad.
   *
   * Son las únicas acciones de esta pantalla que le cambian algo a otra
   * persona, y dos de las tres no las puede deshacer quien las hace: al nombrar
   * admin **ya no se lo podés quitar** —solo esa persona puede dejarlo— y al
   * renunciar hace falta que otro admin te nombre de vuelta. Un «¿estás
   * seguro?» a secas no informa nada de eso.
   */
  const confirmarAccion = (miembro: Miembro, accion: AccionDeMiembro) => {
    const quien = nombreDe(miembro);
    const guion = confirmacionDe(accion, quien, miembro.app === true);
    Alert.alert(guion.titulo, guion.cuerpo, [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: guion.boton,
        style: accion === 'sacar' ? 'destructive' : 'default',
        onPress: () => {
          void (async () => {
            // Se recarga la lista que la persona está mirando: dejarla vieja
            // después de una acción propia es lo que hace dudar de si pasó.
            const hecho = await llamar(
              `members/${miembro.id}`,
              guion.cuerpoHttp,
              guion.metodo
            );
            if (hecho) await cargar();
          })();
        },
      },
    ]);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onCerrar}>
      <View className="flex-1 bg-background" testID="pantalla-detalle-chat">
        <View className="min-h-[62px] flex-row items-center justify-between px-2" style={{ paddingTop: margenes.cabecera }}>
          <Pressable
            testID="btn-cerrar-detalle"
            accessibilityLabel="Volver a la conversación"
            onPress={onCerrar}
            className="h-11 w-11 items-center justify-center rounded-full"
          >
            <ArrowLeft size={22} color={colores['on-surface']} />
          </Pressable>
          {puedoEditarInfo ? (
            <Pressable testID="btn-editar-nombre" accessibilityLabel="Cambiar el nombre del grupo" onPress={() => setEditandoNombre(true)} className="h-11 w-11 items-center justify-center rounded-full">
              <Pencil size={20} color={colores['on-surface']} />
            </Pressable>
          ) : null}
        </View>

        {estado.fase === 'cargando' ? (
          /* Esqueleto con la GEOMETRÍA real: así el contenido no salta al
             llegar, que es la regla del catálogo de UI. */
          <View className="pt-5" testID="detalle-cargando">
            <View className="items-center">
              <View className="h-[92px] w-[92px] rounded-[31px] bg-surface-variant" />
              <View className="mt-3.5 h-6 w-40 rounded-full bg-surface-variant" />
              <View className="mt-1.5 h-4 w-52 rounded-full bg-surface-variant" />
            </View>
            <View className="mx-3 mt-[22px] h-[76px] rounded-[26px] bg-surface" />
            {[0, 1].map((i) => (
              <View key={i} className="mx-3 mt-3 h-[116px] rounded-[26px] bg-surface" />
            ))}
          </View>
        ) : estado.fase === 'error' ? (
          <View className="flex-1 items-center justify-center px-8" testID="detalle-error">
            <Text className="text-center text-base text-on-surface">{estado.mensaje}</Text>
            <Pressable
              testID="btn-reintentar-detalle"
              onPress={() => void cargar()}
              className="mt-5 min-h-[48px] items-center justify-center rounded-full bg-primary px-6"
            >
              <Text className="text-sm font-semibold text-on-primary">Reintentar</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView ref={scrollRef} onScrollBeginDrag={() => (followShared.current = false)} onScroll={tab === 'media' ? compartido.onScroll : undefined} scrollEventThrottle={250} contentContainerStyle={{ paddingBottom: margenes.pie + 24, width: '100%', maxWidth: ANCHO_MAXIMO_DE_CONTENIDO, alignSelf: 'center' }}>
            <IdentidadDelChat
              nombre={nombreVisible}
              picture={chatName.startsWith('# ') ? 'channel' : esGrupo ? 'group' : 'person'}
              avatarUrl={detalle!.avatarUrl}
              isPrivate={detalle!.channel?.visibility === 'private'}
              debajo={chatInfoLine({ kind: detalle!.kind, channel: Boolean(detalle!.channel), members: detalle!.members.length, spaceName: channelSpace, phone: detalle!.members.find((m) => !m.esYo)?.phone })}
              editable={puedoEditarInfo}
              subiendoFoto={subiendoFoto}
              onCambiarFoto={() => void cambiarFoto()}
              onVerFoto={() => setViendoFoto(true)}
            />

            <DetailActions actions={acciones} />

            {esGrupo || esBorrador ? <TarjetaDeDescripcion descripcion={detalle!.descripcion} editable={puedoEditarInfo} onEditar={() => setEditandoDescripcion(true)} /> : null}
            {tarjetas}

            <View testID="pestanas-detalle" className="mx-3 mt-3" onLayout={(event) => ((sharedY.current = event.nativeEvent.layout.y), followShared.current && scrollToShared())}>
              <Segmentado<ChatDetailTab> opciones={chatDetailTabs(detalle!.kind, detalle!.encrypted).map((key) => ({ key, etiqueta: CHAT_DETAIL_TAB_LABEL[key], testID: `pestana-detalle-${key}` }))} valor={tab} onCambiar={setTab} />
            </View>

            {tab === 'media' ? (
              <SeccionCompartido
                clasificado={compartido.section}
                albumFiles={compartido.albumFiles}
                counts={compartido.counts}
                loading={compartido.loading}
                error={compartido.error}
                pestana={compartido.tab}
                onPestana={compartido.setTab}
                onVerMedia={(m) => onVerImagen?.(m.seq, compartido.viewable)}
              />
            ) : null}

            {tab === 'members' && esGrupo ? (
              <ParticipantesDelGrupo
                miembros={detalle!.members}
                nombreDe={nombreDe}
                conAcciones={(miembro) => accionesPara(miembro).length > 0}
                accionando={accionando}
                onMenu={setMenuDe}
                onAnadir={() => setAgregando(true)}
                onShowPerson={(miembro) => personCard.show(personOfMember({ member: miembro, displayName: nombreDe(miembro), pill: { role: miembro.app ? 'app' : miembro.role }, isMe: miembro.esYo }))}
              />
            ) : null}
            {tab === 'settings' ? (
              <ChatSettingsTab
                chatId={chatId}
                name={nombreVisible}
                detail={detalle!}
                credential={credential}
                mute={mute}
                busy={accionando}
                onNotice={setAviso}
                onLeave={async () => {
                  // `onSalio` closes the info AND the conversation: staying inside
                  // the group one has just left makes no sense.
                  if (await llamar('leave')) (onSalio ?? onCerrar)();
                }}
              />
            ) : null}

            {aviso ? (
              <Text
                testID="aviso-detalle"
                className="mx-6 mt-4 text-[14px] text-error"
              >
                {aviso}
              </Text>
            ) : null}
          </ScrollView>
        )}
        <VisorDeFoto foto={viendoFoto ? detalle?.avatarUrl : null} titulo={nombreVisible} onCerrar={() => setViendoFoto(false)} />
        <EditarDescripcion
          visible={editandoDescripcion}
          actual={detalle?.descripcion}
          guardando={accionando}
          onCerrar={() => setEditandoDescripcion(false)}
          onGuardar={(descripcion) => void guardarDescripcion(descripcion)}
        />
        <EditarNombreDeGrupo
          visible={editandoNombre}
          nombreActual={nombreVisible}
          guardando={accionando}
          onCerrar={() => setEditandoNombre(false)}
          onGuardar={(nombre) => void guardarNombre(nombre)}
        />
        <AccionesDeMiembro
          visible={menuDe !== null}
          nombre={menuDe ? nombreDe(menuDe) : ''}
          esApp={menuDe?.app === true}
          acciones={menuDe ? accionesPara(menuDe) : []}
          onCerrar={() => setMenuDe(null)}
          onElegir={(accion) => {
            const miembro = menuDe;
            setMenuDe(null);
            if (miembro) confirmarAccion(miembro, accion);
          }}
        />
        <ElegirParaSumar
          visible={agregando}
          credential={credential}
          yaEstan={yaEstan}
          spaceId={workspaceId} chatId={chatId} sharedChatId={detalle?.channel?.shared ? chatId : undefined}
          onCerrar={() => setAgregando(false)}
          onElegir={async (userId, history, access) => {
            setAgregando(false);
            // Se recarga el detalle: la lista de participantes es justo lo que
            // la persona está mirando, y dejarla vieja hace dudar de si funcionó.
            if (await llamar('members', { userId, history, ...(access ? { access } : {}) })) await cargar();
          }}
        />
        {personCard.element}
      </View>
    </Modal>
  );
}

/** What the card offers: calling, adding people to a group, searching and silencing, each only where it does something. */
function detailActions(params: { onCall?: (video: boolean) => void; onAdd?: () => void; onSearch?: () => void; mute: MuteSetting | null }): DetailAction[] {
  const { onCall, onAdd, onSearch, mute } = params;
  return [
    ...(onCall
      ? [
          { testID: 'btn-detalle-llamar', label: 'Llamar', Icon: Phone, onPress: () => onCall(false) },
          { testID: 'btn-detalle-video', label: 'Video', Icon: Video, onPress: () => onCall(true) },
        ]
      : []),
    ...(onAdd ? [{ testID: 'btn-detalle-agregar', label: 'Añadir', Icon: UserPlus, onPress: onAdd }] : []),
    ...(onSearch ? [{ testID: 'btn-detalle-buscar', label: 'Buscar', Icon: Search, onPress: onSearch }] : []),
    // Like the chat's ⋮: silencing leaves no notice at all.
    ...(mute ? [{ testID: 'btn-detalle-silenciar', label: mute.silenced ? 'Activar' : 'Silenciar', Icon: mute.silenced ? Bell : BellOff, onPress: () => mute.choose(mute.silenced ? 'todo' : 'nada') }] : []),
  ];
}
