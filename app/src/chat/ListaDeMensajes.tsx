import { useCallback, useEffect, useMemo, useRef, useState, type ReactElement, type RefObject, type MutableRefObject } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedRef, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { BottomRoom, useScrollConTeclado } from './useScrollConTeclado';
import { useBottomLiftStyle } from './ChatBottom';
import { contentAtEnd, contentDrop, contentLift, roomHeld } from './emojiPanel';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import { ChevronDown } from 'lucide-react-native';
import type { Row } from './MessageRow';
import { claveDeFila } from './filasDelChat';
import { cellKey, cellType, type MessageCell } from './messageCells';
import { isPending } from './rowKinds';
import { FondoDelChat } from './FondoDelChat';
import { useFinalDeLaConversacion } from './useFinalDeLaConversacion';
import { useColores } from '../ui/tema';
import type { OpeningPlace } from './useDivisorNoLeidos';
import { MAX_HIDDEN_MS, RevealWhenSettled, SETTLE_MS } from './revealWhenSettled';
import { useFunPlayback } from './nudge';
import { timed } from '../diagnostico/frameMonitor';
import { notifyListDrag, useAnchorRef } from './messageAnchors';
import { useReportFoldScroll } from './HeaderFold';
import { ArriveLive } from './ArriveLive';
import { liveArrivals } from './liveArrivals';
import { contentMeasured, glide } from './sendGlide';
import { sendFlight } from './sendFlight';

/** The conversation fades in once placed (José 14/12): from 0 to 1 in one frame read as a jump. */
const REVEAL_FADE_MS = 120;
/** The opening is over once the last placement's scroll event is in (they come every 100 ms): a late one showed the «bajar» arrow for an instant. */
const SETTLED_AFTER_REVEAL_MS = 250;

function useRevealFade(revealed: boolean) {
  const opacity = useSharedValue(revealed ? 1 : 0);
  useEffect(() => {
    // Hidden again (another window of the chat): at once, so nothing half-placed shows.
    opacity.value = revealed ? withTiming(1, { duration: REVEAL_FADE_MS, easing: Easing.out(Easing.quad) }) : 0;
  }, [revealed, opacity]);
  return useAnimatedStyle(() => ({ opacity: opacity.value }));
}

/** A mark of zero height at one end of the content: the glide measures the mounted content between two (`sendGlide`). */
const CONTENT_MARK = { height: 0 };
/**
 * The list is shown once it is placed (José, 20/10 and 21/10: on entering it
 * painted, then jumped). It waits for its first layout AND for its content
 * height to stop changing (FlashList measures the rows above in a few frames:
 * 1761 → 3157 px), places itself again with the final sizes, and only then
 * shows. Never for the network, and at most `MAX_HIDDEN_MS`.
 */
function useRevealWhenPlaced(hasRows: boolean, onPlaced: () => OpeningPlace, onAway: () => void, viewId = 0, hold = false) {
  const [revealed, setRevealed] = useState(!hasRows);
  const settle = useRef(new RevealWhenSettled(Date.now()));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const place = useRef(() => undefined as void);
  const holdRef = useRef(hold);
  holdRef.current = hold;
  place.current = () => {
    if (onPlaced() === 'away') onAway();
  };
  const tryReveal = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    const verdict = settle.current.check(Date.now());
    // Waiting for what the chat knows is coming (`openingHold`): it tries again when the hold ends.
    if (verdict === 'done' || holdRef.current) return;
    if (verdict === 'wait') {
      timer.current = setTimeout(tryReveal, SETTLE_MS);
      return;
    }
    settle.current.shown();
    place.current();
    requestAnimationFrame(() => requestAnimationFrame(() => setRevealed(true)));
  }, []);
  useEffect(() => {
    if (!hasRows) return setRevealed(true);
    setRevealed(false);
    settle.current = new RevealWhenSettled(Date.now());
    const cap = setTimeout(tryReveal, MAX_HIDDEN_MS);
    return () => {
      clearTimeout(cap);
      if (timer.current) clearTimeout(timer.current);
    };
    // A new view (a window opened or closed, pending 44) hides and places itself again.
  }, [hasRows, tryReveal, viewId]);
  const wasHeld = useRef(hold);
  const laidOut = useRef(false);
  useEffect(() => {
    const released = wasHeld.current && !hold;
    wasHeld.current = hold;
    if (!released || settle.current.check(Date.now()) === 'done') return;
    // What arrived during the hold is measured from now on; before the first layout, that layout still starts it.
    if (laidOut.current) settle.current.load(Date.now());
    tryReveal();
  }, [hold, tryReveal]);
  const onLoad = () => {
    laidOut.current = true;
    if (settle.current.check(Date.now()) === 'done') return;
    place.current();
    settle.current.load(Date.now());
    tryReveal();
  };
  const onSize = (height: number) => {
    settle.current.size(height, Date.now());
    tryReveal();
  };
  return { revealed, onLoad, onSize };
}

/**
 * La lista de la conversación con su fondo y el botón «bajar» (salió de
 * `ChatScreen`, que pasaba de 780 líneas). Qué dibuja cada fila lo decide la
 * pantalla: acá solo vive cómo se desplaza.
 */
export function ListaDeMensajes(props: {
  listaRef: RefObject<FlashListRef<MessageCell> | null>;
  rows: Row[];
  /** One per row, kept while equal (`messageCells`): what the list draws. */
  cells: readonly MessageCell[];
  /** Para contar los que llegaron mientras se leía arriba. */
  mensajes: readonly { seq: number; senderId: string; kind?: string; wink?: string }[];
  yo: string;
  /** Nudges and winks: whose chat it is and what I had read when it opened (`useFunPlayback`). */
  chatId: string;
  readSeqAtOpen: number;
  dibujarFila: (info: { item: MessageCell }) => ReactElement;
  /** Al terminar de montar: el momento exacto en que la lista ya midió. */
  onListo: () => OpeningPlace;
  /** Grows when the list went to the first unread after opening (they arrived late, 22/10): it stops following the end. */
  placedAwayLate?: number;
  onCargarAnteriores: () => void;
  cargandoAnteriores: boolean;
  hayAnteriores: boolean;
  /** Volvió al final después de haber estado arriba: leyó lo que había. */
  onLlegoAlFinal?: () => void;
  /** Lo que la barra de escribir sube MENOS que el teclado (su margen de la barra de navegación). */
  sinSubir: number;
  /** A window around an old message (pending 44): its own view, paged down too; «bajar» leaves it. */
  ventana?: { viewId: number; inWindow: boolean; onCargarSiguientes: () => void; onIrAlUltimo: () => void };
  /** Searching or a message highlighted: nothing pulls the list to the end (a jump was undone, E2E 22/10). */
  holdPosition?: boolean;
  /** Stay hidden: the unread or the member detail are on their way (`openingHold`, capped). */
  hold?: boolean;
  /** Filled with this list's «stop following the end», for a jump to call before it scrolls. */
  releaseRef?: MutableRefObject<() => void>;
  /** A jump's hold on its message (`useIrAMensaje`): kept when the content changes size, dropped by a finger. */
  anchor?: { keep: () => void; drop: () => void };
  /** Who is writing, at the end where their message will land (`TypingRow`); null when nobody is. */
  pie?: ReactElement | null;
}) {
  const colores = useColores();
  const { listaRef, rows } = props;
  const reportFold = useReportFoldScroll();
  const lastRow = rows.at(-1);
  const lastMineKey = !lastRow ? undefined : isPending(lastRow) || String(lastRow.senderId) === props.yo ? claveDeFila(lastRow) : null;
  const { following, alScrollear, alEmpezarArrastre, alTerminarArrastre, startFling, endFling, alCambiarTamaño, abajoLejos, nuevosAbajo, releaseFromEnd, goToEnd, onSettled } = useFinalDeLaConversacion(
    listaRef,
    props.mensajes,
    props.yo,
    lastMineKey,
    props.readSeqAtOpen
  );
  const estuvoArriba = useRef(false);
  const { onLlegoAlFinal } = props;
  useEffect(() => {
    if (abajoLejos) estuvoArriba.current = true;
    else if (estuvoArriba.current) {
      estuvoArriba.current = false;
      onLlegoAlFinal?.();
    }
  }, [abajoLejos, onLlegoAlFinal]);
  // El scroll sigue al teclado como Telegram (ver `useScrollConTeclado`).
  const { sinSubir } = props;
  const scrollDelChat = useScrollConTeclado(sinSubir);
  const { revealed, onLoad, onSize } = useRevealWhenPlaced(rows.length > 0, props.onListo, releaseFromEnd, props.ventana?.viewId, props.hold);
  const inWindow = props.ventana?.inWindow === true;
  const [settled, setSettled] = useState(false);
  const held = useRef(false);
  held.current = props.holdPosition === true || inWindow;
  useEffect(() => {
    setSettled(false);
    onSettled(null);
    if (!revealed) return;
    const timer = setTimeout(() => {
      onSettled({ held: held.current });
      setSettled(true);
    }, SETTLED_AFTER_REVEAL_MS);
    return () => clearTimeout(timer);
  }, [revealed, onSettled]);
  const { dibujarFila } = props;
  // Rows that arrive live at the end play their arrival once (CHAT-MOTION e); decided here, before the cells draw.
  const reducedMotion = useReducedMotion();
  liveArrivals.update(
    props.cells.filter((cell) => !cell.hidden).map((cell) => ({ key: cellKey(cell), own: cell.mine })),
    { opening: !revealed, atEnd: !abajoLejos, reducedMotion },
    Date.now()
  );
  const renderCell = useCallback(
    (info: { item: MessageCell }) => (
      <ArriveLive cellKey={cellKey(info.item)}>{dibujarFila(info)}</ArriveLive>
    ),
    [dibujarFila]
  );
  // A placement away from the end, a search or a highlighted message: the list stops following the
  // end. Without it, the row measured while jumping «grew the end» and pulled it back (E2E, 22/10).
  useEffect(() => {
    if (props.placedAwayLate || props.holdPosition) releaseFromEnd();
  }, [props.placedAwayLate, props.holdPosition, releaseFromEnd]);
  if (props.releaseRef) props.releaseRef.current = releaseFromEnd;
  const liftStyle = useBottomLiftStyle(sinSubir);
  useFunPlayback({ messages: props.mensajes, me: props.yo, chatId: props.chatId, afterSeq: props.readSeqAtOpen });
  // The long-press menu dims this area, not the header (`MessageMenuOverlay`).
  const listRef = useAnchorRef('list', props.chatId);
  const revealStyle = useRevealFade(revealed);
  // The room at the end the scroll lifts the conversation into, from the tap, before FlashList has the row (`sendGlide`).
  const glideRoomStyle = useAnimatedStyle(() => ({ height: glide.room.value }));
  const contentTop = useAnimatedRef<Animated.View>();
  const contentEnd = useAnimatedRef<Animated.View>();
  // The emoji panel's room under the conversation (`emojiPanel`), and the marks the text in flight measures.
  const room = useMemo(
    () => ({ held: roomHeld, lift: contentLift, drop: contentDrop, atEnd: contentAtEnd, marks: { top: contentTop, end: contentEnd } }),
    [contentTop, contentEnd]
  );
  return (
    <Animated.View ref={listRef} collapsable={false} style={{ flex: 1 }}>
      <FondoDelChat />
      <Animated.View className="flex-1" style={revealStyle}>
      <BottomRoom.Provider value={room}>
      <FlashList
        /**
         * Se vuelve a montar al pasar de vacía a con filas (18/10, emulador). En
         * frío la lista nace vacía y los mensajes llegan del disco después: con
         * `startRenderingFromBottom`, su scroll inicial y la corrección de
         * posición se pisaban y 2 de cada 3 aperturas quedaban ARRIBA de todo.
         * Montada ya con filas —como al reabrir desde la memoria— abre abajo.
         */
        key={`${rows.length > 0 ? 'con-filas' : 'vacia'}-${props.ventana?.viewId ?? 0}`}
        ref={listaRef}
        renderScrollComponent={scrollDelChat}
        data={props.cells}
        onLoad={onLoad}
        testID="lista-mensajes"
        /**
         * `flex-1` NO es cosmético: sin él la lista no está acotada por la
         * columna y su borde inferior queda DEBAJO de la barra de escribir. Con
         * pocos mensajes el contenido se ancla al fondo de la lista, o sea
         * tapado: se vio con un grupo cuyo único contenido era un aviso.
         */
        className="flex-1"
        // El scroll hacia arriba trae los mensajes viejos, como WhatsApp. El
        // umbral es 0.5 pantallas: pedirlos recién al tocar el borde deja un
        // hueco visible mientras viajan.
        onStartReached={props.onCargarAnteriores}
        onStartReachedThreshold={0.5}
        // In a window (pending 44) it pages down too, toward the end of the conversation.
        onEndReached={inWindow ? props.ventana?.onCargarSiguientes : undefined}
        onEndReachedThreshold={0.5}
        // `autoscrollToBottomThreshold`: si se está cerca del final (20 % de la
        // pantalla), lo que llega o se manda baja la lista solo, como
        // WhatsApp. Leyendo arriba, no mueve nada. Off while opening (emulator, 16/12): half built, the list thinks it
        // is at the end, and the next piece of the chat took it from the unread divider to the bottom. Off too while the
        // list does not follow its end (José 18/12): placed at the divider, a picture loading must not take it down.
        maintainVisibleContentPosition={inWindow ? { startRenderingFromBottom: false } : { startRenderingFromBottom: true, ...(props.holdPosition || !settled || !following || sendFlight.glides() ? {} : { autoscrollToBottomThreshold: 0.2 }) }}
        onScroll={(event) => timed('scroll', () => {
          reportFold(event.nativeEvent);
          return alScrollear(event);
        })}
        onScrollBeginDrag={() => {
          notifyListDrag();
          props.anchor?.drop();
          alEmpezarArrastre();
        }}
        onScrollEndDrag={alTerminarArrastre}
        onMomentumScrollBegin={startFling}
        onMomentumScrollEnd={endFling}
        onContentSizeChange={(width, height) =>
          timed('tamano', () => {
            contentMeasured(height);
            onSize(height);
            alCambiarTamaño(width, height);
            props.anchor?.keep();
          })
        }
        scrollEventThrottle={100}
        ListHeaderComponent={
          <>
          <Animated.View ref={contentTop} collapsable={false} style={CONTENT_MARK} />
          {props.cargandoAnteriores ? (
            <View className="items-center py-3" testID="cargando-anteriores">
              <ActivityIndicator color={colores.primary} />
            </View>
          ) : !props.hayAnteriores && rows.length > 0 ? (
            // El final de la conversación se DICE: sin esto, quien scrollea
            // hasta arriba no sabe si ya vio todo o si falta cargar.
            <Text className="py-3 text-center text-[11px] text-on-surface-variant">
              Este es el principio de la conversación
            </Text>
          ) : null}
          </>
        }
        ListFooterComponent={
          <>
            {props.pie ?? null}
            <Animated.View ref={contentEnd} collapsable={false} style={CONTENT_MARK} />
            <Animated.View style={glideRoomStyle} />
          </>
        }
        keyExtractor={cellKey}
        contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 8 }}
        renderItem={renderCell}
        getItemType={cellType}
      />
      </BottomRoom.Provider>
      </Animated.View>
      {abajoLejos || inWindow ? (
        // «Bajar al final» con los que llegaron mientras se leía arriba, como
        // WhatsApp. Aparece solo lejos del final: abajo no hace falta. Sube con el teclado.
        <Animated.View style={liftStyle} className="absolute bottom-3 right-3">
        <Pressable
          testID="btn-bajar"
          accessibilityLabel="Ir al último mensaje"
          onPress={inWindow ? props.ventana?.onIrAlUltimo : goToEnd}
          hitSlop={2}
          className="h-10 w-10 items-center justify-center rounded-full bg-surface shadow-md"
        >
          <ChevronDown size={22} color={colores['on-surface-variant']} />
          {nuevosAbajo > 0 ? (
            <View className="absolute -right-1 -top-1 h-5 min-w-[20px] items-center justify-center rounded-full bg-badge px-1">
              <Text className="text-[11px] font-bold text-on-badge" testID="nuevos-abajo">
                {nuevosAbajo}
              </Text>
            </View>
          ) : null}
        </Pressable>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
}
