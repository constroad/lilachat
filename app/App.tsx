// PRIMERO: enchufa `crypto.getRandomValues` en Hermes, antes de que algo cifre.
import { CompleteProfileScreen } from './src/onboarding/CompleteProfileScreen';
import { useProfileGate } from './src/onboarding/useProfileGate';
import './src/crypto/polyfill';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { FunScreen } from './src/chat/FunScreen';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { ErrorBoundary } from './src/ui/ErrorBoundary';
import { FrameMonitorHost } from './src/diagnostico/FrameMonitorHost';
import { CameraHost } from './src/chat/camara/CameraHost';
import { GifStickerEditorHost } from './src/chat/stickers/GifStickerEditorHost';
import { StickerLinkHost } from './src/chat/stickers/StickerLinkHost';
import { AskHost } from './src/ui/ask/AskHost';
import { FileOpeningHost } from './src/chat/FileOpeningHost';
import './global.css';
import { listChats, olvidarPushDeEsteTelefono, refreshSession } from './src/api/client';
import { olvidarCola } from './src/chat/outboxStore';
import { olvidarArchivos } from './src/chat/colaDeArchivos';
import { olvidarBorradores } from './src/chat/borradores';
import { forgetReportQueue } from './src/spaces/clients/reports/reportQueueStore';
import { forgetKeptConditions } from './src/chat/commands/keptConditions';
import {
  clearCredential,
  loadCredential,
  saveCredential,
  type Credential,
} from './src/auth/credentialStore';
import { CreateUserScreen } from './src/onboarding/CreateUserScreen';
import { SignInFlow } from './src/onboarding/SignInFlow';
import { NavegacionDeSesion } from './src/ui/NavegacionDeSesion';
import { conCredencialNueva, entraSinEsperar, withRefreshedSession } from './src/auth/arranque';
import { useSessionRenewal } from './src/auth/useSessionRenewal';
import { connectSocket, disconnectSocket, pauseSocket, resumeSocket } from './src/chat/socketClient';
import { dictations, lilaChats, recordingKinds } from './src/chat/voice/dictate';
import { useReconnectWhenNetworkReturns, useRehydrateOnConnect } from './src/chat/useConnectionRecovery';
import { useUploadHold } from './src/chat/useUploadHold';
import { leerChatsGuardados, olvidarChats } from './src/chat/chatsGuardados';
import { forgetAllSpaces } from './src/spaces/spaceCache';
import { forgetDebts } from './src/chat/debts/debtStore';
import { forgetClientsOfChats } from './src/spaces/clients/useSpaceClients';
import { forgetFormCopies } from './src/chat/commands/offline/formVault';
import { forgetFieldQueue } from './src/spaces/clients/fieldQueueStore';
// The field queue's senders register on import: a queue left from before the app closed needs them at the first connect.
import './src/spaces/clients/useDriveUpload';
import './src/spaces/visits/visitJobs';
import './src/chat/workPlan/evidenceUpload';
import './src/spaces/clients/fieldWriteJobs';
import './src/spaces/clients/workMap/manualProgressJobs';
import './src/spaces/clients/stages/stageJobs';
import { forgetMySpaces } from './src/spaces/currentSpace';
import { forgetPendingInChats } from './src/chat/pendingInChats';
import { avisarMensaje } from './src/chat/avisoLocal';
import { sonarPorMensaje } from './src/chat/sonarPorMensaje';
import { guardarMensajes, olvidarMensajes } from './src/chat/mensajesGuardados';
import { hidratarTodo } from './src/chat/hidratador';
import { resumeLiveSharing } from './src/chat/location/liveLocationTask';
import { desregistrarTareaDeFondo, registrarTareaDeFondo } from './src/respaldo/tareaDeFondo';
import { registerQueueDrain, unregisterQueueDrain } from './src/sync/drainInBackground';
import { leerPassphrase, olvidarPassphrase } from './src/respaldo/passphraseDeRespaldo';
import { olvidarLibro } from './src/respaldo/libroDeRespaldos';
import { olvidarEstadoDeRespaldo } from './src/respaldo/estadoDeRespaldo';
import { marcarOfrecido, respaldoAOfrecer, type RespaldoEnLaMini } from './src/respaldo/restaurar';
import { RestaurarRespaldo } from './src/settings/RestaurarRespaldo';
import type { ChatMessage } from './src/chat/useChat';
import { decidirServicio } from './src/chat/servicioDeConexion';
import { agendaPorTelefono, olvidarAgenda, precargarAgenda } from './src/contacts/agendaEnMemoria';
import { firstPushAskSettled } from './src/chat/pushRegistration';
import { nombreDeContacto, profileGateScreen } from '@lilachat/shared';
import { ProveedorTema, useTema } from './src/ui/tema';
import { ObrixMark, SPLASH_MARK_DP } from './src/ui/ObrixMark';
import {
  guardarSegundoPlano,
  leerSegundoPlano,
  SEGUNDO_PLANO_POR_DEFECTO,
} from './src/settings/preferencias';
import { foregroundService } from './src/chat/foregroundService';
import { forgetEvidence } from './src/spaces/dispatch/uploadShelf';
import type { ChatSummary } from './src/api/client';
import { ANCHO_MAXIMO_DE_FORMULARIO } from './src/ui/disposicion';

/** Revoked for real: back to sign-up with no keys that open nothing. The chats go with the credential: who someone talks to is not inherited by the next person on this phone. */
async function forgetRevokedSession(): Promise<void> {
  disconnectSocket();
  olvidarAgenda();
  await Promise.all([
    clearCredential(),
    olvidarCola(),
    olvidarArchivos(),
    forgetReportQueue(), Promise.resolve(dictations.forget()), Promise.resolve(recordingKinds.forget()), Promise.resolve(lilaChats.forget()),
    olvidarChats(),
    forgetAllSpaces(),
    Promise.resolve(forgetClientsOfChats()),
    forgetFieldQueue(),
    forgetFormCopies(),
    forgetEvidence(),
    forgetMySpaces(),
    Promise.resolve(forgetPendingInChats()),
    Promise.resolve(forgetDebts()),
    olvidarMensajes(),
    forgetKeptConditions(),
    olvidarBorradores(),
    olvidarPassphrase(),
    olvidarLibro(),
    olvidarEstadoDeRespaldo(),
    desregistrarTareaDeFondo(),
    unregisterQueueDrain(),
  ]);
}

/**
 * Boot (F1): credencial guardada → refrescar sesión → adentro.
 *
 * La regla que ordena el arranque: **la ausencia de respuesta NO revoca**.
 * Solo un 401 REAL del server borra la credencial; un 503 o falta de red dejan
 * pasar con la sesión anterior — quedarse sin chat porque la red está mal es
 * exactamente lo que esta app existe para evitar.
 */
/**
 * Cuánto espera el hidratador (F12.0b) después de ganar la sesión: la lista de
 * chats y la agenda cargan primero; completar el historial es trabajo de fondo.
 */
const ESPERA_ANTES_DE_HIDRATAR_MS = 4_000;
/** La entrada en tablet: centrada, con ancho de formulario (FL10). */
const FORMULARIO_CENTRADO = { flex: 1, width: '100%' as const, maxWidth: ANCHO_MAXIMO_DE_FORMULARIO, alignSelf: 'center' as const };

/**
 * Los chats que el hidratador recorre: la lista guardada, y si todavía no hay
 * (instalación nueva, o un teléfono lento que no la cargó en 4 s), la del
 * server. Con la guardada vacía el hidratador no hacía nada en toda la sesión.
 */
async function chatsParaHidratar(jwt: string): Promise<ChatSummary[]> {
  const guardados = await leerChatsGuardados();
  if (guardados && guardados.length > 0) return guardados;
  const delServer = await listChats(jwt);
  return delServer.ok ? delServer.data.chats : [];
}

type Boot =
  | { phase: 'loading' }
  | { phase: 'email' }
  | { phase: 'home'; credential: Credential };

/**
 * La raíz: solo monta los proveedores.
 *
 * `Contenido` se separó al agregar el modo oscuro (27/08/2026) por una razón
 * mecánica — `useColores()` necesita el proveedor POR ENCIMA, y un componente no
 * puede consumir un contexto que él mismo monta. Sin el corte, el `StatusBar` y
 * el indicador de carga de esta pantalla se quedaban en claro para siempre.
 */
export default function App() {
  return (
    // El proveedor es lo que hace que `useSafeAreaInsets` devuelva algo distinto
    // de cero. Sin él, todas las pantallas creen que no hay barras y el botón
    // del pie termina debajo de la de Android.
    // Gestos y teclado en el hilo nativo (FL2b): sin estos proveedores el
    // deslizar-para-responder y el teclado sincronizado no funcionan.
    <GestureHandlerRootView style={{ flex: 1 }}>
    <KeyboardProvider>
    <FrameMonitorHost />
    <SafeAreaProvider>
      <ProveedorTema>
        {/* Envuelve TODO: un error de render dejaba la pantalla en blanco sin
            explicación para nadie, ni siquiera para nosotros. */}
        <ErrorBoundary pantalla="app">
          <FunScreen>
            <Contenido />
          </FunScreen>
          {/* José 12/11: the new camera, asked from any screen (observations, avance, Drive). */}
          <CameraHost />
          {/* José 06/12: a sticker from a pasted link: «Preparando» and «Recortar», then the editor below. */}
          <StickerLinkHost />
          {/* José 26/11: a chat's GIF opens the sticker editor, from any chat, thread or channel. */}
          <GifStickerEditorHost />
          {/* José 25/12: what «Abrir» is downloading, with its progress, over any screen. */}
          <FileOpeningHost />
          {/* José 16/12: every question and notice of the app, in its own card and over everything. */}
          <AskHost />
        </ErrorBoundary>
      </ProveedorTema>
    </SafeAreaProvider>
    </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

function Contenido() {
  const { oscuro } = useTema();
  const [boot, setBoot] = useState<Boot>({ phase: 'loading' });
  const bootRef = useRef(boot);
  bootRef.current = boot;

  /**
   * El servicio en primer plano que sostiene el socket.
   *
   * Con la app atrás, Android suspende el proceso y el socket se cae: los
   * mensajes entran recién al volver a abrir. WhatsApp lo evita con FCM, que es
   * un canal del sistema; sin Firebase, la única forma de que un socket propio
   * sobreviva es este servicio — y su precio es la notificación permanente que
   * Android exige a cambio.
   *
   * Se enciende con la sesión, no al pasar a segundo plano: esperar deja una
   * ventana en la transición —el momento más frágil— donde el proceso puede
   * morir antes de que el servicio arranque.
   */
  const haySesion = boot.phase === 'home';
  // Name, birthday and a verified email are required (backlog 17): a session without them completes them first.
  const profileGate = useProfileGate(boot.phase === 'home' ? boot.credential.jwt : null, boot.phase === 'home' ? boot.credential.userId : null);
  /**
   * El chat que está arriba del stack (FL1). Antes era una fase del arranque;
   * con navegación nativa la lista sigue montada debajo y esto lo dice el
   * navegador.
   */
  const [chatAbierto, setChatAbierto] = useState<string | null>(null);

  /**
   * `null` mientras se lee la preferencia del disco.
   *
   * Se espera a saberla antes de decidir: arrancar el servicio y apagarlo medio
   * segundo después publica la notificación permanente y la borra, y ese
   * parpadeo en la bandeja es justo lo que se está tratando de sacar.
   */
  const [segundoPlano, setSegundoPlano] = useState<boolean | null>(null);
  const sessionRenewer = useSessionRenewal({
    hasSession: haySesion,
    alwaysConnected: segundoPlano === true,
    onRenewed: (credential) => {
      setBoot((actual) => conCredencialNueva(actual, credential));
      connectSocket(credential.jwt);
    },
    onRevoked: () => {
      setChatAbierto(null);
      void forgetRevokedSession().then(() => setBoot({ phase: 'email' }));
    },
  });

  useEffect(() => {
    void leerSegundoPlano().then(setSegundoPlano);
  }, []);

  /**
   * La agenda se lee APENAS hay sesión, no al tocar el lápiz.
   *
   * Reclamo de José (27/08/2026): «al lápiz ya me debería aparecer precargado
   * los contactos y no recién allí ponerme a cargar». Leerlos acá es leerlos
   * mientras mira la lista de chats — un rato en el que no está esperando nada.
   */
  // After the notifications answer (22/12): asked together, theirs queued behind contacts and showed up later over the
  // profile form, or never. A work chat without notices is worse than a list without names.
  useEffect(() => {
    if (haySesion) void firstPushAskSettled.then(() => precargarAgenda());
  }, [haySesion]);

  /**
   * El socket sigue el foreground de la app, salvo con «Conexión permanente».
   *
   * En background y sin servicio en primer plano, se PAUSA el socket: así el
   * server marca al usuario offline y el próximo mensaje llega por push (FCM).
   * Sin esto, la app en background quedaba «en línea» y no se notificaba nada
   * (José, 30/08/2026). Con «Conexión permanente» encendida se queda conectado
   * a propósito, para recibir por socket sin depender del push.
   */
  // With uploads pending, the back does not pause the socket until they went up (José 26/11).
  const uploadHold = useUploadHold(haySesion, segundoPlano === true);
  useEffect(() => {
    if (!haySesion) return;
    const permanente = segundoPlano === true;
    const sub = AppState.addEventListener('change', (estado) => {
      if (estado === 'active') resumeSocket();
      else if (!permanente && uploadHold.shouldPause()) pauseSocket();
    });
    // Y aplicar el estado ACTUAL al montar/cambiar la preferencia.
    if (AppState.currentState === 'active') resumeSocket();
    // A live location the system killed starts again, only in the foreground (Android refuses it from the back).
    if (AppState.currentState === 'active') void resumeLiveSharing();
    else if (!permanente && uploadHold.shouldPause()) pauseSocket();
    return () => sub.remove();
  }, [haySesion, segundoPlano, uploadHold]);

  useReconnectWhenNetworkReturns(haySesion);

  useEffect(() => {
    if (segundoPlano === null) return;
    const decision = decidirServicio({
      haySesion,
      estado: AppState.currentState,
      enSegundoPlano: segundoPlano,
    });
    if (decision === 'encender') foregroundService.hold('connection');
    else foregroundService.release('connection');
  }, [haySesion, segundoPlano]);

  /**
   * El TONO de un mensaje mientras estás DENTRO de un chat (paridad WhatsApp).
   *
   * El aviso de la lista lo dispara `TabsShell`, pero esa pantalla se desmonta al
   * abrir un chat, así que sin esto no sonaba nada estando adentro de uno. Este
   * listener vive acá —siempre montado— y actúa SOLO con un chat abierto, así no
   * se pisa con el de la lista (fases excluyentes, cero doble aviso). Omite el
   * chat que estás mirando: `sonarPorMensaje`. El nombre sale del cache guardado;
   * la burbuja va sin banner (la suprime el handler), así solo suena/vibra.
   */
  useEffect(() => {
    if (boot.phase !== 'home' || !chatAbierto) return;
    const yo = boot.credential.userId;
    const abierto = chatAbierto;
    const socket = connectSocket(boot.credential.jwt);
    const onNew = async (mensaje: {
      chatId: string;
      senderId: string;
      kind: 'text' | 'image' | 'video' | 'audio' | 'file';
      body?: string;
      envelope?: unknown;
    }) => {
      if (!sonarPorMensaje({ senderId: mensaje.senderId, chatId: mensaje.chatId, yo, chatAbierto: abierto }))
        return;
      const cache = (await leerChatsGuardados()) ?? [];
      const chat = cache.find((uno) => uno.id === mensaje.chatId);
      await avisarMensaje({
        chatId: mensaje.chatId,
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
        cifrado: Boolean(mensaje.envelope),
      });
    };
    socket.on('msg.new', onNew);
    // Named off: NO `socket.off('msg.new')` a secas — borraría también el de
    // `useChat` que muestra los mensajes del chat abierto.
    return () => {
      socket.off('msg.new', onNew);
    };
  }, [boot, chatAbierto]);

  /**
   * El almacén del teléfono se llena SIEMPRE, no solo con el chat abierto (F12.0).
   *
   * Un mensaje de un chat cerrado antes solo existía en el server hasta que se
   * abría ese chat. Con el historial viviendo en el teléfono —de ahí sale el
   * respaldo—, se guarda al llegar, esté abierto o no. El chat ABIERTO ya lo
   * guarda `useChat` por el mismo camino: se saltea para no escribir dos veces.
   */
  useEffect(() => {
    if (boot.phase !== 'home') return;
    const abierto = chatAbierto;
    const socket = connectSocket(boot.credential.jwt);
    const guardar = (mensaje: ChatMessage) => {
      if (mensaje.chatId === abierto) return;
      void guardarMensajes(mensaje.chatId, [mensaje]);
    };
    socket.on('msg.new', guardar);
    return () => {
      socket.off('msg.new', guardar);
    };
  }, [boot, chatAbierto]);

  /**
   * Y lo que falta se pide (F12.0b): al arrancar con sesión, el hidratador
   * completa cada chat hasta su primer mensaje, del más nuevo al más viejo, con
   * los `lastSeq` de la lista guardada. Corre una vez por sesión y de a un chat;
   * si el historial ya está entero, no gasta ni un pedido.
   */
  useRehydrateOnConnect(
    haySesion,
    () => (bootRef.current.phase === 'home' ? bootRef.current.credential.jwt : null),
    async (jwt, alive) => {
      const chats = await chatsParaHidratar(jwt);
      if (alive()) await hidratarTodo(chats, jwt, alive);
    },
    ESPERA_ANTES_DE_HIDRATAR_MS,
  );

  /**
   * Restaurar en un teléfono nuevo (F12.2): con sesión y el almacén vacío, se
   * pregunta a la mini si hay un respaldo de este número y se ofrece UNA vez.
   * Con historial en el teléfono no se ofrece sola (Ajustes → Respaldo).
   */
  const [oferta, setOferta] = useState<RespaldoEnLaMini | null>(null);
  useEffect(() => {
    if (boot.phase !== 'home') return;
    let vigente = true;
    void respaldoAOfrecer(boot.credential.jwt).then((respaldo) => {
      if (vigente && respaldo) setOferta(respaldo);
    });
    return () => {
      vigente = false;
    };
    // Solo al ganar la sesión, no en cada cambio de pantalla.
  }, [haySesion]);

  /**
   * El respaldo de fondo (F12.1) se registra con la sesión, solo si ya hay
   * passphrase: sin ella la tarea no tendría qué hacer y despertaría el
   * teléfono cada hora para nada. Al crearla, la pantalla lo registra ella.
   */
  // The queues leave with the app closed too (José 26/11): the system wakes the drain when there is network.
  useEffect(() => {
    if (haySesion) void registerQueueDrain();
  }, [haySesion]);

  useEffect(() => {
    if (!haySesion) return;
    void leerPassphrase().then((passphrase) => {
      if (passphrase) void registrarTareaDeFondo();
    });
  }, [haySesion]);

  const start = useCallback(async () => {
    const stored = await loadCredential();
    if (!stored) {
      setBoot({ phase: 'email' });
      return;
    }
    // Se entra YA con lo guardado: la lista pinta desde el disco y el refresh
    // concilia por detrás. Antes se esperaba al server —hasta 15 s con mala
    // señal— con un spinner en pantalla.
    const sinEsperar = entraSinEsperar(stored);
    if (sinEsperar) setBoot({ phase: 'home', credential: stored });

    sessionRenewer.bootStarted();
    const session = await refreshSession({
      deviceId: stored.deviceId,
      deviceSecret: stored.deviceSecret,
    });
    sessionRenewer.bootFinished(session.ok);
    if (session.ok) {
      const refreshed = withRefreshedSession(stored, session.data);
      await saveCredential(refreshed);
      if (sinEsperar) setBoot((actual) => conCredencialNueva(actual, refreshed));
      else setBoot({ phase: 'home', credential: refreshed });
      return;
    }
    if (session.status === 401) {
      await forgetRevokedSession();
      setBoot({ phase: 'email' });
      return;
    }
    // 503 / sin red: se sigue con lo que hay.
    if (!sinEsperar) setBoot({ phase: 'home', credential: stored });
  }, [sessionRenewer]);

  useEffect(() => {
    void start();
  }, [start]);

  return (
      <View className="flex-1 bg-background">
      {/* La hora y la batería: con fondo navy tienen que ser CLARAS o
          desaparecen contra la barra. Es lo único del chrome del sistema que no
          se resuelve con una clase de Tailwind. */}
      <StatusBar style={oscuro ? 'light' : 'dark'} />
      {/* Also while the profile answer is pending: not the chats for an instant and then the form (22/10). */}
      {boot.phase === 'loading' || (boot.phase === 'home' && profileGate.checking) ? (
        <View className="flex-1 items-center justify-center" testID="pantalla-cargando">
          {/* Android's splash shows the round icon; this one starts round and becomes the tile (José 15/12). */}
          <ObrixMark tamano={SPLASH_MARK_DP} motion="fromSplash" waits />
        </View>
      ) : boot.phase === 'email' ? (
        // En tablet, la entrada centrada con ancho de formulario (FL10).
        <View style={FORMULARIO_CENTRADO}>
          <SignInFlow onDone={(credential) => setBoot({ phase: 'home', credential })} />
        </View>
      ) : boot.phase === 'home' && profileGate.incomplete ? (
        <View style={FORMULARIO_CENTRADO}>
          {profileGateScreen(profileGate.incomplete) === 'complete' ? (
            <CompleteProfileScreen credential={boot.credential} profile={profileGate.incomplete} onDone={profileGate.done} />
          ) : (
            <CreateUserScreen credential={boot.credential} email={profileGate.incomplete.email} onDone={profileGate.done} />
          )}
        </View>
      ) : boot.phase === 'home' ? (
        <>
        <NavegacionDeSesion
          credential={boot.credential}
          // Mientras se lee la preferencia se asume el defecto: el interruptor
          // no puede mostrarse apagado un instante y saltar a encendido.
          segundoPlano={segundoPlano ?? SEGUNDO_PLANO_POR_DEFECTO}
          onSegundoPlano={(activo) => {
            setSegundoPlano(activo);
            void guardarSegundoPlano(activo);
          }}
          chatAbierto={chatAbierto}
          onChatAbierto={setChatAbierto}
          onLogout={() => {
            // El socket se cierra ANTES de borrar la credencial: si no, queda
            // vivo con un JWT que ya no vale y reconecta en bucle.
            // El server deja de empujar a este teléfono ANTES de soltar el JWT.
            void olvidarPushDeEsteTelefono(boot.credential.jwt);
            sessionRenewer.forget();
            disconnectSocket();
            setChatAbierto(null);
            void olvidarCola();
            void olvidarArchivos();
            void olvidarChats();
            void forgetAllSpaces();
            forgetClientsOfChats();
            void forgetFieldQueue();
            void forgetFormCopies();
            void forgetMySpaces();
            forgetPendingInChats();
            forgetDebts();
            void olvidarMensajes();
            void olvidarBorradores();
            void olvidarPassphrase();
            void olvidarLibro();
            void olvidarEstadoDeRespaldo();
            void desregistrarTareaDeFondo();
            void unregisterQueueDrain();
            // La agenda también: otro teléfono, otra persona. Dejarla cargada
            // le mostraría a quien entre después los contactos del anterior.
            olvidarAgenda();
            void clearCredential().then(() => setBoot({ phase: 'email' }));
          }}
        />
        {oferta ? (
          <RestaurarRespaldo
            jwt={boot.credential.jwt}
            respaldo={oferta}
            onCerrar={() => {
              setOferta(null);
              void marcarOfrecido();
            }}
            onRestaurado={() => void marcarOfrecido()}
          />
        ) : null}
        </>
      ) : null}
      </View>
  );
}
