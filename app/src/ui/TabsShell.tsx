import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState, BackHandler, Pressable, Text, ToastAndroid, View } from 'react-native';
import { Modal } from './Modal';
import { ArrowLeft, Plus, UserPlus } from 'lucide-react-native';
import type { Credential } from '../auth/credentialStore';
import { listChats, type ChatSummary } from '../api/client';
import { connectSocket } from '../chat/socketClient';
import { listenForNoticeSync } from '../chat/noticeSync';
import { avisarMensaje, prepararAvisos } from '../chat/avisoLocal';
import { usePushRegistration } from '../chat/pushRegistration';
import { PushOffBand } from '../chat/PushOffBand';
import { foregroundService } from '../chat/foregroundService';
import { ChatListScreen } from '../chat/ChatListScreen';
import { leerChatsGuardados } from '../chat/chatsGuardados';
import { CoverableSpaceChats } from '../spaces/SpaceChatsScreen';
import { CoverableDaliSpace, DaliKnowledgeButton } from '../spaces/dali/DaliSpace';
import { findSpaceChat } from '../spaces/spacesApi';
import { refreshPendingInChats } from '../chat/pendingInChats';
import { isSpaceChat } from '../spaces/spaceCache';
import { useSpacesUi } from '../spaces/useSpacesUi';
import { CreatePollScreen } from '../agenda/CreatePollScreen';
import { AgendaScreen } from '../agenda/AgendaScreen';
import { PollsScreen } from '../agenda/PollsScreen';
import { CallsScreen } from '../calls/CallsScreen';
import { InviteScreen } from '../contacts/InviteScreen';
import { NewChatScreen } from '../contacts/NewChatScreen';
import { freshChat, type NewChat } from '../contacts/freshChat';
import { ChatListMenu } from '../chat/debts/ChatListMenu';
import { chatOfDebt } from '../chat/debts/debtLabels';
import { publishPublicKey } from '../crypto/deviceKeys';
import { BackupScreen } from '../settings/BackupScreen';
import { BandaDeActualizacion } from '../settings/BandaDeActualizacion';
import { BirthdayReminderBanner } from '../onboarding/BirthdayReminderBanner';
import { NovedadesDeLaVersion } from '../settings/NovedadesDeLaVersion';
import { UpdateLockScreen } from '../settings/UpdateLockScreen';
import { NowPlayingBar } from '../chat/NowPlayingBar';
import { versionActual } from '../settings/versionApi';
import { SettingsScreen } from '../settings/SettingsScreen';
import { usePerfilPropio } from '../settings/perfilPropio';
import { useEsOperador } from '../settings/useEsOperador';
import { useActualizacionesDeLaApp } from '../settings/useActualizacionesDeLaApp';
import { HeaderAction } from './form/FormPage';
import { AppHeader, BottomNav, type Tab } from './BottomNav';
import { barPlaceOf, tabAfterModeChange } from './bottomTabs';
import { useMargenes } from './useMargenes';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ErrorBoundary } from './ErrorBoundary';
import { ANCHO_MAXIMO_DE_CONTENIDO } from './disposicion';
import { MeasuredWidth } from './availableWidth';
import { useDisposicion } from './useDisposicion';
import { SinChatElegido } from './PanelDeChat';
import { visitadasCon } from './pestanas';
import { useAlVolver } from './useAlVolver';
import { usePendientesDeAgenda } from '../agenda/usePendientesDeAgenda';
import { useIsFocused } from '@react-navigation/native';
import { listCovered } from './rutas';
import { decidirAtras } from './botonAtras';
import { aplicarAcuseALista, debeRecargarAlConectar, nombreDeContacto, peopleInSpace, unreadChatCount, type AcuseEnVivo } from '@lilachat/shared';
import { agendaPorTelefono } from '../contacts/agendaEnMemoria';
import { useColores } from './tema';
import { buscarChat } from './buscarChat';
import { ChatsBarTitle, ChatsLargeTitle, ChatsListTopContext, NewChatRoundButton, OwnAvatarButton, useChatsHeaderMotion } from './ChatsHeader';

/**
 * El contenedor de las pestañas: header y barra inferior viven ACÁ y las
 * pantallas solo traen su contenido.
 *
 * Antes cada pantalla dibujaba su propia barra, y eso garantiza que se
 * desincronicen —una pestaña activa distinta, un alto distinto— apenas se
 * agrega la segunda.
 */
export function TabsShell({
  credential,
  onOpenChat,
  onLogout,
  segundoPlano,
  onSegundoPlano,
  chatAbierto,
  pestanaPedida,
  panelDeChat,
  onPestana,
}: {
  credential: Credential;
  onOpenChat: (chat: ChatSummary, irASeq?: number, abrirHilo?: number) => void;
  onLogout: () => void;
  /**
   * Si el servicio en primer plano puede correr. Baja desde `App.tsx` en vez de
   * leerse acá otra vez: dos copias del mismo ajuste se desincronizan, y el
   * síntoma sería el peor posible —el interruptor en una posición y la
   * notificación en la otra—.
   */
  segundoPlano: boolean;
  onSegundoPlano: (activo: boolean) => void;
  /** El chat abierto encima (FL1): la lista sigue montada debajo. */
  chatAbierto: string | null;
  /** Una notificación de la agenda pide esta pestaña (FL8). */
  pestanaPedida?: { tab: 'agenda' | 'chats'; n: number } | null;
  /** Tablet (FL10): el chat abierto, al lado de la lista. */
  panelDeChat?: ReactNode;
  /** La pestaña a la vista: con dos paneles decide si el chat del panel se está viendo. */
  onPestana?: (tab: Tab) => void;
}) {
  // En un ref: el listener del socket no se re-suscribe al abrir y cerrar chats.
  const chatAbiertoRef = useRef(chatAbierto);
  chatAbiertoRef.current = chatAbierto;
  const colores = useColores();
  const perfilPropio = usePerfilPropio(credential);
  usePushRegistration(credential.jwt);
  const margenes = useMargenes();
  const [tab, setTab] = useState<Tab>('chats');
  /** Los contadores de Agenda y Encuestas en la barra (18/10). */
  const { pendientes, refrescar: refrescarPendientes } = usePendientesDeAgenda(credential.jwt);
  // Al cambiar de pestaña (se pudo votar o responder) y al volver de un chat.
  useEffect(() => {
    void refrescarPendientes();
  }, [tab, refrescarPendientes]);
  const enFoco = useIsFocused();
  useAlVolver(enFoco, () => void refrescarPendientes());
  // The list's «something waits for you» markers (José, 22/10): on start, on coming back, and on closing a chat.
  useEffect(() => {
    void refreshPendingInChats(credential.jwt);
  }, [credential.jwt, chatAbierto]);
  useAlVolver(true, () => void refreshPendingInChats(credential.jwt));
  const cuentasDeLaBarra = { agenda: pendientes.eventos, encuestas: pendientes.encuestas };
  /** The tab a notice opened, until the person picks another. */
  const askedTab = useRef<Tab | null>(null);
  useEffect(() => {
    if (!pestanaPedida) return;
    askedTab.current = pestanaPedida.tab;
    setTab(pestanaPedida.tab);
  }, [pestanaPedida]);
  const [creating, setCreating] = useState<'poll' | null>(null);
  const [choosingAgenda, setChoosingAgenda] = useState(false);
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [chatsLoaded, setChatsLoaded] = useState(false);
  // The company spaces (E1/E2): the Chats title switches between personal and each space.
  // A chat opened from Directorio or Menciones (tabs since 22/10) shows in Chats, where the open chat lives on a tablet.
  const openFromSpace = useCallback((chat: ChatSummary, seq?: number, openThread?: number) => {
    setTab('chats');
    onOpenChat(chat, seq, openThread);
  }, [onOpenChat]);
  const espacios = useSpacesUi({ jwt: credential.jwt, myUserId: credential.userId, me: { name: perfilPropio.name?.trim() || 'Tú', phone: credential.phone }, personalUnread: chats.filter((chat) => chat.unread > 0).length, personalChats: chatsLoaded ? chats.length : null, onOpenChat: openFromSpace });
  const inSpace = Boolean(espacios.current);
  const barPlace = barPlaceOf(espacios.current);
  const headerMotion = useChatsHeaderMotion(espacios.current?.id ?? 'personal');
  const listUnread = espacios.current ? (espacios.current.prospects ? null : espacios.unread) : unreadChatCount(chats);
  const listTop = useMemo(() => ({ title: (
      <>
        <ChatsLargeTitle unread={listUnread} motion={headerMotion} />
        {/* José, 14/11: the people invited by email never wrote their birthday. */}
        <BirthdayReminderBanner credential={credential} />
      </>
    ), motion: headerMotion }), [listUnread, headerMotion, credential]);
  const ownAvatar = <OwnAvatarButton name={perfilPropio.name?.trim() ?? ''} photo={perfilPropio.avatarUrl} onPress={() => setTab('ajustes')} />;
  const [createHidden, setCreateHidden] = useState(false);
  /**
   * The title's «elsewhere» counter stays live (José, 22/10): a message from someone else in a
   * personal chat I am not reading counts it; one in a chat of a space reads the spaces again.
   */
  const countElsewhere = useRef((_message: { chatId: string; senderId: string }) => undefined as void);
  countElsewhere.current = (message) => {
    if (String(message.senderId) === credential.userId) return;
    if (!chatsRef.current.some((chat) => chat.id === message.chatId)) return espacios.reloadSoon();
    if (message.chatId === chatAbierto) return;
    setChats((before) => before.map((chat) => (chat.id === message.chatId ? { ...chat, unread: chat.unread + 1 } : chat)));
  };
  // The chat I open is read: its count goes to zero here without waiting for the receipt.
  useEffect(() => {
    if (chatAbierto) setChats((before) => (before.some((chat) => chat.id === chatAbierto && (chat.unread > 0 || chat.markedUnread)) ? before.map((chat) => (chat.id === chatAbierto ? { ...chat, unread: 0, markedUnread: false } : chat)) : before));
  }, [chatAbierto]);
  // Entering or leaving a space changes the bar: a tab the new one does not have goes back to Chats.
  useEffect(() => {
    setTab((current) => tabAfterModeChange(current, barPlace, askedTab.current));
  }, [barPlace]);
  /** In a space, Directorio is a tab of its own (22/10, like Slack): mounted once, no window that slides in. */
  const onTab = (next: Tab) => {
    askedTab.current = null;
    setTab(next);
  };
  /** Mis grupos, para la agenda: un evento con la misma gente va al que ya existe (FL10). */
  const grupos = useMemo(
    () => chats.filter((chat) => chat.kind === 'group' && chat.memberIds.includes(credential.userId)).map((chat) => ({ id: chat.id, memberIds: chat.memberIds })),
    [chats, credential.userId]
  );
  /** La lista al día para el aviso, sin re-suscribir el socket en cada cambio. */
  const chatsRef = useRef<ChatSummary[]>([]);

  useEffect(() => {
    chatsRef.current = chats;
  }, [chats]);
  const [reloadKey, setReloadKey] = useState(0);
  // Encuestas vuelve a pedir al entrar otra vez (votos y encuestas de otros).
  useAlVolver(tab === 'encuestas', () => setReloadKey((key) => key + 1));
  const [visitadas, setVisitadas] = useState<ReadonlySet<Tab>>(() => new Set<Tab>(['chats']));
  useEffect(() => {
    setVisitadas((antes) => visitadasCon(antes, tab));
  }, [tab]);
  /** Una pestaña montada pero no activa se oculta sin desmontarse. */
  const panel = (cual: Tab) => ({ flex: 1, display: cual === tab ? ('flex' as const) : ('none' as const) });
  // Girado o en tablet (FL10): riel a la izquierda y el contenido centrado; en
  // tablet, la lista y el chat lado a lado.
  const { amplia, dosPaneles, listWidth } = useDisposicion();
  const insets = useSafeAreaInsets();
  // Beside the chat the column is already narrow (One UI batch 3): only a wide single column centers its content.
  const centrado = amplia && !dosPaneles ? { width: '100%' as const, maxWidth: ANCHO_MAXIMO_DE_CONTENIDO, alignSelf: 'center' as const } : null;
  useEffect(() => {
    onPestana?.(tab);
  }, [tab, onPestana]);
  const [showBackup, setShowBackup] = useState(false);
  const esOperador = useEsOperador(credential.jwt);
  const [invitando, setInvitando] = useState(false);
  // Who an update is for (José, 24/10): without spaces everyone is a personal user; with spaces, personal only if they chat there too.
  const updateUsage = useMemo(() => (espacios.inSpaces === null ? null : { spaces: espacios.inSpaces, personal: !espacios.inSpaces || chats.length > 0 }), [espacios.inSpaces, chats.length]);
  const actualizaciones = useActualizacionesDeLaApp(updateUsage);
  const [newChat, setNewChat] = useState(false);
  // The personal list's «new chat»: round beside the bar, or under the rail's tabs; hidden while selecting or in Deudas.
  const newChatButton = tab === 'chats' && !inSpace && !createHidden ? <NewChatRoundButton small={amplia} onPress={() => setNewChat(true)} /> : null;

  /**
   * El botón ATRÁS de Android: cierra lo que esté abierto encima, si no vuelve a
   * Chats, y solo desde Chats sale. Sin esto Android cerraba la app desde
   * cualquier pestaña (José, 27/08/2026).
   *
   * Las sobrecapas se cierran de a UNA y en orden de encima hacia abajo: cerrar
   * las cuatro de un saque perdería el formulario que la persona tenga a medio
   * llenar detrás.
   */
  useEffect(() => {
    const suscripcion = BackHandler.addEventListener('hardwareBackPress', () => {
      const haySobreCapa = Boolean(creating) || newChat || showBackup || invitando;
      const accion = decidirAtras({ pantalla: 'tabs', tab, haySobreCapa });

      if (accion === 'cerrar-sobrecapa') {
        if (creating) setCreating(null);
        else if (newChat) setNewChat(false);
        else if (showBackup) setShowBackup(false);
        else setInvitando(false);
        return true;
      }
      if (accion === 'ir-a-chats') {
        setTab('chats');
        return true;
      }
      return false; // desde Chats: que Android cierre, como cualquier app
    });
    return () => suscripcion.remove();
  }, [tab, creating, newChat, showBackup, invitando]);

  // Los chats se cargan acá porque los necesitan TRES pantallas: la lista, y
  // los formularios de evento y encuesta —que preguntan en qué conversación—.
  // Por ref (FL4): renovar el token no vuelve a pedir la lista.
  const jwtRef = useRef(credential.jwt);
  jwtRef.current = credential.jwt;
  const lastLoad = useRef<number | null>(null);
  const loadChats = useCallback(async () => {
    const result = await listChats(jwtRef.current);
    if (!result.ok) {
      // Without signal the pickers and the now-playing bar read the phone's copy (José 26/11).
      const guardados = await leerChatsGuardados();
      if (guardados && lastLoad.current === null) {
        setChats(guardados);
        setChatsLoaded(true);
      }
      return;
    }
    lastLoad.current = Date.now();
    setChats(result.data.chats);
    setChatsLoaded(true);
  }, []);

  /**
   * La burbuja de arriba cuando llega un mensaje, para CUALQUIER chat.
   *
   * Vive acá y no en `useChat` porque ese hook solo existe con un chat abierto:
   * el aviso tiene que salir sobre todo cuando NO se está mirando ese chat.
   *
   * El socket ya está conectado; esto solo escucha. Cuando la app está atrás,
   * Android lo suspende y el mensaje entra al reconectar — sostenerlo es lo que
   * hace el servicio en primer plano.
   */
  /**
   * El permiso se pide ANTES y el servicio se reinicia DESPUÉS.
   *
   * `startForeground` publica su notificación en el momento de arrancar: si en
   * ese instante `POST_NOTIFICATIONS` estaba denegado, Android la suprime y
   * **conceder el permiso después no la hace aparecer**. El servicio queda
   * corriendo e invisible — que es justo lo que se vio en el emulador
   * (27/08/2026): `isForeground=true` y la bandeja vacía. Volver a llamar a
   * Holding it again triggers another `onStartCommand`, which publishes it again.
   *
   * **Vive en su propio efecto y no con el del socket** (27/08/2026): al
   * agregarle el interruptor, tenerlos juntos hacía que tocar el switch
   * desconectara y reconectara el socket. Cambiar una preferencia de avisos no
   * puede cortar la conexión.
   *
   * El permiso se pide igual con el interruptor apagado: las burbujas de mensaje
   * con la app abierta también lo necesitan.
   */
  useEffect(() => {
    void prepararAvisos().then(() => {
      if (segundoPlano) foregroundService.hold('connection');
    });
  }, [segundoPlano]);

  useEffect(() => {
    const socket = connectSocket(credential.jwt);
    const alLlegar = async (mensaje: {
      chatId: string;
      senderId: string;
      kind: 'text' | 'image' | 'video' | 'audio' | 'file' | 'poll' | 'event' | 'checklist' | 'sticker';
      body?: string;
      envelope?: unknown;
    }) => {
      // Lo mío no se avisa: acabo de escribirlo.
      if (mensaje.senderId === credential.userId) return;
      // Con un chat abierto avisa `App` (`sonarPorMensaje`): la lista ya no se
      // desmonta al abrir uno, y sin esto sonaba dos veces.
      if (chatAbiertoRef.current) return;
      // En el fondo (pantalla apagada, otra app) avisa el teléfono con el push
      // nativo, que ahora llega siempre (20/10): este aviso local lo duplicaba.
      if (AppState.currentState !== 'active') return;

      /**
       * Si el chat no está en la lista, se recarga ANTES de avisar.
       *
       * Es el caso del primer mensaje de alguien nuevo: la conversación se creó
       * después de que la app cargó su lista, así que no se conocía el nombre y
       * la burbuja decía «Lilachat». Visto en el emulador (27/08/2026), y es
       * justo cuando el nombre más importa — no sabés quién te escribió.
       */
      let chat = chatsRef.current.find((uno) => uno.id === mensaje.chatId);
      // A chat of a space is not a new personal conversation (22/10: it reloaded the personal list per channel message).
      if (!chat && !isSpaceChat(mensaje.chatId)) {
        await loadChats();
        chat = chatsRef.current.find((uno) => uno.id === mensaje.chatId);
      }
      void avisarMensaje({
        chatId: mensaje.chatId,
        // El nombre de TU agenda, igual que en la lista: la burbuja decia
        // «960397018» y ese numero no le dice nada a nadie de un vistazo.
        chatName:
          nombreDeContacto({
            delServidor: chat?.name,
            telefono: chat?.phone,
            agenda: agendaPorTelefono(),
          }) || 'Obrix',
        senderName: null,
        esGrupo: chat?.kind === 'group',
        kind: mensaje.kind,
        body: mensaje.body ?? '',
        // Un chat secreto no muestra el texto: la burbuja se lee en la pantalla
        // de bloqueo, y el cifrado existe justamente para que nadie lo lea.
        cifrado: Boolean(mensaje.envelope),
      });
    };

    const onNew = (mensaje: Parameters<typeof alLlegar>[0]) => {
      // Una encuesta o un evento nuevos en algún chat: cambian los contadores.
      if (mensaje.kind === 'poll' || mensaje.kind === 'event') void refrescarPendientes();
      if (mensaje.kind === 'poll' || mensaje.kind === 'event' || mensaje.kind === 'checklist') void refreshPendingInChats(credential.jwt);
      void alLlegar(mensaje);
      countElsewhere.current(mensaje);
    };
    // A card deleted, voted, answered or closed (22/10): the list's markers read again.
    const onCardChange = () => void refreshPendingInChats(credential.jwt);
    // My receipt (read here or on the web) lowers this copy too: it only went up, and the spaces badge kept a «1» (José, 23/10).
    const onReceipt = (receipt: AcuseEnVivo) => setChats((before) => aplicarAcuseALista(before, receipt, credential.userId, new Map()));
    socket.on('msg.new', onNew);
    const stopNoticeSync = listenForNoticeSync(socket, credential.userId, () => jwtRef.current);
    socket.on('msg.deleted', onCardChange);
    socket.on('ref.changed', onCardChange);
    // Back from the background the receipts of the paused socket are lost: read again, as the list does.
    const onReconnect = () => {
      if (debeRecargarAlConectar({ ultimaCarga: lastLoad.current, ahora: Date.now() })) void loadChats();
    };
    socket.on('receipt', onReceipt);
    socket.on('connect', onReconnect);
    return () => {
      // Con el handler: a secas borraba los listeners de App y de la lista.
      socket.off('receipt', onReceipt);
      socket.off('connect', onReconnect);
      socket.off('msg.new', onNew);
      stopNoticeSync();
      socket.off('msg.deleted', onCardChange);
      socket.off('ref.changed', onCardChange);
    };
  }, [credential.jwt, credential.userId, loadChats, refrescarPendientes]);

  useEffect(() => {
    void loadChats();
  }, [loadChats]);

  /** One made just now is not in the loaded list yet: it is read again, and the chat opens with the minimum it needs (`freshChat`). */
  const openNewChat = (chat: NewChat) => {
    const listed = chats.find((one) => one.id === chat.id);
    // The copy saved on the phone may be older than the debt it belongs to.
    if (listed) return onOpenChat(chat.debtId ? { ...listed, debtId: chat.debtId } : listed);
    void loadChats();
    onOpenChat(freshChat(chat));
  };

  /**
   * La clave pública se publica al entrar, no al abrir el primer chat secreto.
   *
   * Si se publicara recién ahí, nadie podría INICIAR una conversación cifrada
   * conmigo hasta que yo abriera una — y el otro vería «esta persona no tiene
   * clave» sin entender por qué. Es idempotente: republicar la misma no cambia
   * nada.
   */
  useEffect(() => {
    void publishPublicKey(credential.jwt);
  }, [credential.jwt]);

  /** A call's chat may be personal or of any of my spaces, and not be in the list on screen. */
  const openCallChat = async (chatId: string) => {
    const listed = chatsRef.current.find((chat) => chat.id === chatId) ?? espacios.chatOf(chatId);
    const chat = listed ?? (await buscarChat(chatId, credential.jwt)) ?? (await espacios.findChat(chatId));
    if (chat) onOpenChat(chat);
    else ToastAndroid.show('No se pudo abrir el chat.', ToastAndroid.SHORT);
  };
  const subtitle = tab === 'calls' ? 'Recientes' : tab === 'directory' && espacios.current ? peopleInSpace(espacios.current.members, espacios.current.name) : undefined;

  const header = (
      <AppHeader tab={tab} subtitle={subtitle} chatsTitle={espacios.current?.prospects ? espacios.title : <ChatsBarTitle switcher={espacios.title} motion={headerMotion} />}>
        {tab === 'chats' ? (
          <>
            {espacios.current?.prospects ? <DaliKnowledgeButton spaceId={espacios.current.id} /> : null}
            {espacios.current ? null : <ChatListMenu jwt={credential.jwt} onOpenDebt={(debt) => openNewChat(chatOfDebt(debt, credential.userId))} />}
            {espacios.titleActions}
            {/* No camera and no magnifier up here (FL3): the search lives in the list, always visible. */}
          </>
        ) : null}
        {tab === 'directory' && espacios.current?.joinCode ? (
          <Pressable testID="directorio-invitar" accessibilityRole="button" accessibilityLabel="Invitar al espacio" onPress={espacios.openInvite} android_ripple={{ color: colores.outline, borderless: true }} className="h-11 w-11 items-center justify-center rounded-full">
            <UserPlus size={22} color={colores['on-surface']} />
          </Pressable>
        ) : null}
        {/* «+» at the top right, the same in Deudas, Pendientes and Encuestas (José 16/12): it covers no row. */}
        {tab === 'encuestas' ? <HeaderAction testID="btn-nueva-encuesta" label="Nueva encuesta" Icon={Plus} onPress={() => setCreating('poll')} /> : null}
        {tab === 'agenda' ? <HeaderAction testID="btn-crear-agenda" label="Crear evento o recordatorio" Icon={Plus} onPress={() => setChoosingAgenda(true)} /> : null}
        {/* In Ajustes it would lead where you are; on the rail it sits at its foot (One UI, 15/12). */}
        {tab === 'ajustes' || amplia ? null : ownAvatar}
      </AppHeader>
  );

  return (
    <View className="flex-1 bg-background" style={{ paddingLeft: insets.left, paddingRight: insets.right }}>
      {amplia ? null : header}

      {/* Las pestañas quedan MONTADAS después de la primera visita y solo se
          ocultan (`pestanas.ts`): remontarlas mostraba el esqueleto en cada
          cambio. Al crear algo, la lista vuelve a pedir por la prop `recarga`,
          sin remontarse ni volver al esqueleto. */}
      {/* One UI batch 3 (prototype `out_o9/v5`): wide, the rail runs top to bottom, the header and every tab live in
          the left column, and the chat stays on the right whatever the tab. */}
      <View className={amplia ? 'flex-1 flex-row' : 'flex-1'}>
      {amplia ? <BottomNav vertical active={tab} onChange={onTab} cuentas={cuentasDeLaBarra} place={barPlace} trailing={newChatButton} footer={tab === 'ajustes' ? null : ownAvatar} /> : null}
      <View style={dosPaneles ? { width: listWidth } : { flex: 1 }} className={dosPaneles ? 'border-r border-outline/10' : undefined}>
      <MeasuredWidth>
        {amplia ? header : null}
        {visitadas.has('chats') ? (
          <View style={[panel('chats'), centrado]}>
          {/* La banda va arriba de la lista y SOLO en Chats: es la pantalla de
              entrada, y repetirla en las cuatro pestañas la convierte en ruido. */}
          {/* A voice note that keeps playing outside its chat (backlog 34). */}
          <NowPlayingBar openChatId={chatAbierto} onOpen={(chatId) => { const chat = chats.find((one) => one.id === chatId); if (chat) onOpenChat(chat); }} />
          <BandaDeActualizacion
            aviso={actualizaciones.aviso}
            estado={actualizaciones.estado}
            onActualizar={actualizaciones.requestUpdate}
            onAbrirTienda={actualizaciones.abrirTienda}
            onDescartar={actualizaciones.descartarAviso}
          />
          {/* A mute phone says so (22/12): one «no» to the permission used to leave it without notices for good. */}
          <PushOffBand jwt={credential.jwt} />
          {/* «Chats» and «N sin leer» (One UI, 15/12): inside each list's scroll (`ChatsListTopContext`), so it
              folds with the finger; Dali's list does not scroll with it, so there it stays above. */}
          {espacios.current?.prospects ? <ChatsLargeTitle unread={listUnread} /> : null}
          {espacios.current?.prospects ? <BirthdayReminderBanner credential={credential} /> : null}
          <ErrorBoundary pantalla="lista">
          <ChatsListTopContext.Provider value={listTop}>
          {espacios.current?.prospects ? (
            <CoverableDaliSpace key={espacios.current.id} covered={listCovered({ chatOpen: chatAbierto !== null, focused: enFoco, twoPanes: dosPaneles })} space={espacios.current} jwt={credential.jwt} myUserId={credential.userId} active={tab === 'chats'} openChatId={chatAbierto} onOpenChat={onOpenChat} onRequests={espacios.openRequests} />
          ) : espacios.current ? (
            <CoverableSpaceChats key={espacios.current.id} covered={listCovered({ chatOpen: chatAbierto !== null, focused: enFoco, twoPanes: dosPaneles })} space={espacios.current} jwt={credential.jwt} myUserId={credential.userId} active={tab === 'chats'} openChatId={chatAbierto} onOpenChat={onOpenChat} onChannels={espacios.openChannels} onInvite={espacios.openInvite} {...espacios.listProps} />
          ) : (
          <ChatListScreen
            credential={credential}
            chatAbierto={chatAbierto}
            onOpenChat={onOpenChat}
            onCreateHidden={setCreateHidden}
          />
          )}
          </ChatsListTopContext.Provider>
          </ErrorBoundary>
          </View>
        ) : null}
        {inSpace && visitadas.has('directory') ? <View style={[panel('directory'), centrado]}>{espacios.directoryTab}</View> : null}
        {barPlace === 'prospects' && visitadas.has('mentions') ? <View style={[panel('mentions'), centrado]}>{espacios.mentionsTab(tab === 'mentions')}</View> : null}
        {visitadas.has('calls') ? (
          <View style={[panel('calls'), centrado]}>
            <ErrorBoundary pantalla="llamadas">
              <CallsScreen jwt={credential.jwt} myUserId={credential.userId} active={tab === 'calls' && enFoco} chatOf={(chatId) => chats.find((chat) => chat.id === chatId) ?? espacios.chatOf(chatId)} onOpenChat={(chatId) => void openCallChat(chatId)} />
            </ErrorBoundary>
          </View>
        ) : null}
        {visitadas.has('encuestas') ? (
          <View style={[panel('encuestas'), centrado]}>
            <ErrorBoundary pantalla="encuestas">
              <PollsScreen recarga={reloadKey} credential={credential} onCambio={() => void refrescarPendientes()} />
            </ErrorBoundary>
          </View>
        ) : null}
        {visitadas.has('agenda') ? (
          <View style={[panel('agenda'), centrado]}>
            <ErrorBoundary pantalla="agenda">
              <AgendaScreen
                credential={credential}
                activa={tab === 'agenda'}
                choosing={choosingAgenda}
                onChoosing={setChoosingAgenda}
                grupos={grupos}
                onCambio={() => void refrescarPendientes()}
                chatNameOf={(chatId) => {
                  const chat = chatsRef.current.find((one) => one.id === chatId);
                  return (chat && nombreDeContacto({ delServidor: chat.name, telefono: chat.phone, agenda: agendaPorTelefono() })) || 'Conversación';
                }}
                onOpenTask={(chatId, seq) => void buscarChat(chatId, credential.jwt).then((chat) => chat && onOpenChat(chat, seq))}
              />
            </ErrorBoundary>
          </View>
        ) : null}
        {visitadas.has('ajustes') ? (
          <View style={[panel('ajustes'), centrado]}>
          <ErrorBoundary pantalla="ajustes">
          <SettingsScreen
            credential={credential}
            visible={tab === 'ajustes'}
            esOperador={esOperador}
            segundoPlano={segundoPlano}
            onSegundoPlano={onSegundoPlano}
            actualizaciones={actualizaciones}
            onInvitar={() => setInvitando(true)}
            onRespaldoDelServidor={() => setShowBackup(true)}
            onLogout={onLogout}
            onAbrirDestacado={(chatId, seq) => void buscarChat(chatId, credential.jwt).then((chat) => chat && onOpenChat(chat, seq))}
            onEnterIncognito={(spaceId) => { espacios.enter(spaceId); setTab('chats'); }}
            space={espacios.settingsSection}
            media={{ spaceId: espacios.current?.id ?? null, spaceName: espacios.current?.name, onOpen: (item) => void (espacios.current ? findSpaceChat(credential.jwt, espacios.current.id, item.chatId) : buscarChat(item.chatId, credential.jwt)).then((chat) => chat && onOpenChat(chat, item.seq)) }}
          />
          </ErrorBoundary>
          </View>
        ) : null}
      </MeasuredWidth>
      </View>
      {dosPaneles ? <MeasuredWidth>{panelDeChat ?? <SinChatElegido />}</MeasuredWidth> : null}
      </View>

      {amplia ? null : <BottomNav active={tab} onChange={onTab} cuentas={cuentasDeLaBarra} place={barPlace} trailing={newChatButton} />}

      {/* El lápiz de la lista, que no hacía nada. */}
      {espacios.layer}
      <NewChatScreen
        visible={newChat}
        credential={credential}
        onClose={() => setNewChat(false)}
        onOpenChat={openNewChat}
      />

      <InviteScreen
        visible={invitando}
        credential={credential}
        onClose={() => setInvitando(false)}
      />

      {/* Under the minimum version nothing else can be used (backlog 32). */}
      <UpdateLockScreen
        visible={actualizaciones.aviso.tipo === 'obligatoria'}
        installed={versionActual()}
        latest={actualizaciones.aviso.tipo === 'ninguno' ? '' : actualizaciones.aviso.version}
        novedades={actualizaciones.novedades}
        size={actualizaciones.size}
        state={actualizaciones.estado}
        onUpdate={actualizaciones.actualizarDesdeBanda}
        onOpenStore={actualizaciones.abrirTienda}
      />

      <NovedadesDeLaVersion
        novedades={actualizaciones.novedades}
        visible={actualizaciones.viendoNovedades}
        onCerrar={actualizaciones.cerrarNovedades}
        onDescargar={actualizaciones.descargarDesdeNovedades}
      />

      {/* Pantalla completa y no una pestaña: el respaldo se visita de vez en
          cuando, y una sexta pestaña permanente le daría un peso que no tiene. */}
      <Modal visible={showBackup} animationType="slide" onRequestClose={() => setShowBackup(false)}>
        <View className="flex-1 bg-background">
          <View className="flex-row items-center gap-2 border-b border-outline/10 bg-surface px-4 pb-3" style={{ paddingTop: margenes.cabecera }}>
            <Pressable
              testID="btn-cerrar-respaldo"
              onPress={() => setShowBackup(false)}
              className="h-11 w-11 items-center justify-center"
            >
              <ArrowLeft size={22} color={colores["on-surface"]} />
            </Pressable>
            <Text className="flex-1 text-lg font-bold text-on-surface">Respaldo del servidor</Text>
          </View>
          <BackupScreen credential={credential} />
        </View>
      </Modal>

      {/* Crear encuesta. Eventos y avisos se crean y editan dentro de la
          Agenda (17/10/2026). Al crear sube `reloadKey` y la lista vuelve a
          pedir sin remontarse. */}
      {creating === 'poll' ? (
        <CreatePollScreen
          visible
          credential={credential}
          onClose={() => setCreating(null)}
          onCreated={() => setReloadKey((key) => key + 1)}
        />
      ) : null}
    </View>
  );
}
