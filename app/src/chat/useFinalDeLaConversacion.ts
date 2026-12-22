import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Keyboard, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import type { FlashListRef } from '@shopify/flash-list';
import { downButtonCount, followsMyNewRow, unreadBelow } from '@lilachat/shared';
import { PosicionEnLaLista } from './finalDeLaConversacion';
import { liveArrivals } from './liveArrivals';
import { sendFlight } from './sendFlight';
import { contentAtEnd, isEmojiPanelOpen, PANEL_MOVE_MS, subscribeEmojiPanel } from './emojiPanel';

/**
 * Dónde está la conversación respecto de su final (FL2/FL3).
 *
 * - Con el teclado que se abre la lista se achica y el último mensaje quedaba
 *   debajo del campo: si se estaba abajo, se vuelve abajo; leyendo arriba, no
 *   se toca.
 * - Lejos del final aparece el botón «bajar», con cuántos mensajes de otros
 *   llegaron mientras tanto (por `seq`: el historial viejo que se carga ARRIBA
 *   también alarga la lista y no es «nuevo»).
 * - Cuánto falta para el final lo decide `PosicionEnLaLista`: el alto del
 *   contenido sale de la medición, no del evento de scroll (que llega atrasado).
 */
/** After the panel's slide, one beat for the list to take its room off. */
const PANEL_SETTLE_MS = 50;
/** A new row of mine: one beat for the list to lay it out before going down (photos come from a closing sheet). */
const FOLLOW_MINE_MS = 120;

export function useFinalDeLaConversacion<T>(
  listaRef: RefObject<FlashListRef<T> | null>,
  mensajes: readonly { seq: number; senderId: string; kind?: string }[],
  yo: string,
  /** The key of the last row when it is mine (`null` if it is not; `undefined` while the list is empty). */
  lastMineKey?: string | null,
  /** What I had read when the chat opened: the unread below count in the «bajar» button (22/10). */
  readSeqAtOpen = 0
) {
  const cercaDelFinal = useRef(true);
  const [posicion] = useState(() => new PosicionEnLaLista());
  /** Lejos del final: muestra el botón «bajar». Estado solo al CAMBIAR. */
  const [abajoLejos, setAbajoLejos] = useState(false);
  /** Placed and on screen. Before that the list's own events go up and down, and the arrow (and its count) waits. */
  const onScreen = useRef(false);
  const showArrow = useCallback(() => {
    if (onScreen.current) setAbajoLejos(posicion.awayFromEnd());
  }, [posicion]);
  /** Whether the list follows its end, as state: FlashList's own autoscroll is on only then. */
  const [following, setFollowing] = useState(true);
  const fijarCerca = useCallback((cerca: boolean) => {
    cercaDelFinal.current = cerca;
    setFollowing(cerca);
    // The UI thread needs it too: closing the emoji panel at the end, the content comes down with it.
    if (contentAtEnd.value !== cerca) contentAtEnd.value = cerca;
    showArrow();
  }, [showArrow]);
  /** The opening is over (or a new view opens, `null`). `held`: a searched or highlighted message keeps its place. */
  const onSettled = useCallback(
    (settled: { held: boolean } | null) => {
      onScreen.current = settled !== null;
      if (settled && !settled.held) posicion.settle();
      if (settled) fijarCerca(posicion.followsEnd());
    },
    [fijarCerca, posicion]
  );
  const alScrollear = useCallback(
    (evento: EventoDeScroll) => fijarCerca(posicion.alScrollear(medidasDe(evento))),
    [fijarCerca, posicion]
  );
  /** Solo el dedo despega la lista del final (19/10): estos dicen cuándo es el dedo. */
  const alEmpezarArrastre = useCallback(() => posicion.alEmpezarArrastre(), [posicion]);
  const alTerminarArrastre = useCallback(
    (evento: EventoDeScroll) => fijarCerca(posicion.alTerminarArrastre(medidasDe(evento))),
    [fijarCerca, posicion]
  );
  const startFling = useCallback(() => posicion.startFling(), [posicion]);
  const endFling = useCallback((event: EventoDeScroll) => fijarCerca(posicion.endFling(medidasDe(event))), [fijarCerca, posicion]);
  const alCambiarTamaño = useCallback(
    (_ancho: number, alto: number) => {
      const decision = posicion.alCambiarTamaño(alto);
      // Lo de abajo creció estando abajo: se sigue al final, como WhatsApp. Un
      // cuadro DESPUÉS: en el mismo evento la lista todavía no acomodó el alto
      // nuevo y el salto no hacía nada (emulador, 19/10: quedaba en 8 dp).
      // A message that arrives live glides in (CHAT-MOTION e): the ones above go up with it instead of jumping.
      // The text in flight glides the list itself, on the UI thread: a second scroll would pull against it.
      if (decision === 'seguir' && !sendFlight.glides()) {
        const glide = liveArrivals.justArrived(Date.now());
        requestAnimationFrame(() => listaRef.current?.scrollToEnd({ animated: glide }));
      }
      if (decision) fijarCerca(true);
      // Let go but at the end, the size alone says whether something is left below (José, 16/12).
      else showArrow();
    },
    [fijarCerca, showArrow, posicion, listaRef]
  );

  // Placed at the first unread (José, 22/10: the button showed no number): until the end is reached once, it counts the unread since entering.
  const [reachedEnd, setReachedEnd] = useState(true);
  const wasAway = useRef(false);
  useEffect(() => {
    if (abajoLejos) wasAway.current = true;
    else if (wasAway.current) {
      wasAway.current = false;
      setReachedEnd(true);
    }
  }, [abajoLejos]);
  const [nuevosAbajo, setNuevosAbajo] = useState(0);
  const ultimoSeqVisto = useRef(0);
  useEffect(() => {
    const desde = ultimoSeqVisto.current;
    const llegaron = desde === 0 ? 0 : mensajes.filter((m) => m.seq > desde && m.senderId !== yo).length;
    ultimoSeqVisto.current = mensajes.reduce((max, m) => Math.max(max, m.seq), desde);
    if (!abajoLejos) setNuevosAbajo(0);
    else if (llegaron > 0) setNuevosAbajo((antes) => antes + llegaron);
  }, [mensajes, abajoLejos, yo]);

  useEffect(() => {
    const sub = Keyboard.addListener('keyboardDidShow', () => {
      if (cercaDelFinal.current) listaRef.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, [listaRef]);

  // The emoji panel closed: its room is gone and, at the end, the end comes down with it. With a
  // message added while it was open (José, 21/10: a sticker), the list stayed up with a gap below.
  // Subscribed without a render: closing the panel redrew the whole list in the wink's commit (F4, 02/11).
  useEffect(() => {
    let follow: ReturnType<typeof setTimeout> | undefined;
    const leave = subscribeEmojiPanel(() => {
      if (isEmojiPanelOpen() || !cercaDelFinal.current) return;
      clearTimeout(follow);
      follow = setTimeout(() => listaRef.current?.scrollToEnd({ animated: true }), PANEL_MOVE_MS + PANEL_SETTLE_MS);
    });
    return () => {
      leave();
      clearTimeout(follow);
    };
  }, [listaRef]);

  // What I send is always seen (22/10): a new last row of mine takes the list down, wherever it was.
  const lastMine = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (lastMineKey === undefined) return;
    const follow = followsMyNewRow(lastMine.current, lastMineKey);
    lastMine.current = lastMineKey;
    if (!follow) return;
    posicion.stickToEnd();
    fijarCerca(true);
    if (sendFlight.glides()) return;
    const timer = setTimeout(() => listaRef.current?.scrollToEnd({ animated: true }), FOLLOW_MINE_MS);
    return () => clearTimeout(timer);
  }, [lastMineKey, listaRef, fijarCerca, posicion]);

  // A flight that glided the list is over: if its row came out taller than the bubble said, the end is
  // still a few px below. One glide to it (nothing moves if it is already there).
  useEffect(() => {
    let glided = false;
    return sendFlight.subscribe(() => {
      const now = sendFlight.glides();
      if (glided && !now && cercaDelFinal.current) requestAnimationFrame(() => listaRef.current?.scrollToEnd({ animated: true }));
      glided = now;
    });
  }, [listaRef]);

  /** Placed away from the end by the program (the unread divider): do not follow the end until the person gets there. */
  const releaseFromEnd = useCallback(() => {
    posicion.releaseFromEnd();
    cercaDelFinal.current = false;
    setFollowing(false);
    contentAtEnd.value = false;
    setReachedEnd(false);
  }, [posicion]);

  /** «Bajar»: to the end, and following it again. */
  const goToEnd = useCallback(() => {
    posicion.stickToEnd();
    // Already at the end nothing scrolls and no event would come to take the arrow away.
    fijarCerca(true);
    listaRef.current?.scrollToEnd({ animated: true });
  }, [posicion, listaRef, fijarCerca]);
  const shownBelow = downButtonCount({ away: abajoLejos, reachedEnd, unreadSinceOpen: unreadBelow(mensajes, yo, readSeqAtOpen), arrivedWhileAway: nuevosAbajo });
  return { following, alScrollear, alEmpezarArrastre, alTerminarArrastre, startFling, endFling, alCambiarTamaño, abajoLejos, nuevosAbajo: shownBelow, releaseFromEnd, goToEnd, onSettled };
}

type EventoDeScroll = NativeSyntheticEvent<NativeScrollEvent>;

function medidasDe(evento: EventoDeScroll) {
  const { contentOffset, contentSize, layoutMeasurement } = evento.nativeEvent;
  return { offset: contentOffset.y, alto: layoutMeasurement.height, contenido: contentSize.height };
}
