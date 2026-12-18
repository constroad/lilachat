import { useContext, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { TypingRow, type Typist } from './typing/TypingRow';
import { useShowWhenSettled } from './openReveal';
import { useVirtualizer } from '@tanstack/react-virtual';
import { ChevronDown } from 'lucide-react';
import { albumLayout, chatBackgroundCss, followsMyNewRow, formatDayLabel, unreadBelow } from '@lilachat/shared';
import { useChatBackground } from './background/chatBackgroundStore';
import { useDarkClass } from '../ui/useDarkClass';
import { SelectableRow } from './seleccion/SelectableRow';
import { BurbujaDeMensaje } from './BurbujaDeMensaje';
import { seqParaAcusar } from './acuseDeLeido';
import { estaCercaDelFinal, filasDeLaConversacion, gapToEnd } from './filasDeLaConversacion';
import { awayFromEnd, followsTheEnd, keyDirection, ScrollIntent, wheelDirection } from './listFollow';
import type { ChatSummary, MensajeEnPantalla } from './types';
import { ConversacionContext } from './contextoDeLaConversacion';
import { openingRisePlan, riseDelayOf, RISE_WINDOW_MS, type RisePlan } from './conversationMotion';
import { useLiveRise } from './useLiveRise';
import { useArrivalMotion } from './motion/useArrivalMotion';
import { foldHeaderTo, foldRootOf, openHeader } from './motion/headerFold';
import { UnreadDividerPill, useUnreadDivider } from './unreadDividerView';

type Props = {
  chat: ChatSummary;
  mensajes: MensajeEnPantalla[];
  yo: string;
  /** Who is writing now, shown at the end (`TypingRow`); empty when nobody is. */
  escribiendo: readonly Typist[];
  hayAnteriores: boolean;
  onCargarAnteriores: () => void;
  onReintentar: (clientKey: string) => void;
  onDescartar: (clientKey: string) => void;
  /** El último del otro que se vio con la pestaña al frente y abajo. */
  onLeido: (seq: number) => void;
  /** Ir a un mensaje (el fijado, 19/10): `vez` cambia en cada pedido. */
  salto?: { seq: number; vez: number } | null;
  /** El mensaje pedido no está cargado. */
  onNoEsta?: () => void;
  /** A window around an old message (pending 44): it pages down too, and «Ir al último» leaves it. */
  ventana?: { hasNewer: boolean; onCargarSiguientes: () => void; onIrAlUltimo: () => void };
  /** Opening (José 12/12): laid out and kept at the end, but not shown until it is complete. */
  hidden?: boolean;
};

/** Cuánto queda resaltado el mensaje al que se saltó. */
const RESALTADO_MS = 1500;

/** Cerca del borde de arriba se piden los anteriores, antes de tocarlo. */
const UMBRAL_DE_ANTERIORES_PX = 400;

/**
 * La conversación, VIRTUALIZADA (W1): 10 000 mensajes cuestan lo mismo que 30.
 * Pegada al final como WhatsApp: abre abajo, sigue lo que llega o crece, y
 * deja de seguir solo cuando la persona sube a leer.
 */
export function ListaDeMensajes(props: Props) {
  const { mensajes, yo, chat } = props;
  const flat = useContext(ConversacionContext)?.flat ?? false;
  const contenedor = useRef<HTMLDivElement>(null);
  // Shown once, after the hold and after its own layout settles (José 12/12).
  const shown = useShowWhenSettled(contenedor, Boolean(props.hidden));
  // In a window the list does not follow the end: its end is not the conversation's.
  const pegado = useRef(!props.ventana);
  const [intent] = useState(() => new ScrollIntent());
  const [lejos, setLejos] = useState(Boolean(props.ventana));
  const filas = useMemo(() => filasDeLaConversacion(mensajes), [mensajes]);
  const divider = useUnreadDivider(chat.id, mensajes, yo, chat.unread);
  // Photos sent together (pending 12): the first draws the album, the others nothing.
  const albums = useMemo(() => ({ roles: albumLayout(mensajes), bySeq: new Map(mensajes.map((message) => [message.seq, message])) }), [mensajes]);

  const virtualizador = useVirtualizer({
    count: filas.length,
    getScrollElement: () => contenedor.current,
    estimateSize: () => 64,
    overscan: 10,
    getItemKey: (indice) => filas[indice]?.mensaje.clientKey || `seq-${filas[indice]?.mensaje.seq}`,
  });

  const bajar = useCallback(() => {
    const elemento = contenedor.current;
    if (elemento) elemento.scrollTop = elemento.scrollHeight;
  }, []);
  const inWindow = Boolean(props.ventana);
  // What arrived while reading further up (José, 22/10): the «bajar» button says how many since the last time nothing was below.
  const lastSeq = useRef(0);
  lastSeq.current = mensajes.reduce((max, uno) => (uno.estado ? max : Math.max(max, uno.seq)), 0);
  const [seenSeq, setSeenSeq] = useState(lastSeq.current);
  const showArrow = useCallback(() => {
    const list = contenedor.current;
    if (!list) return;
    const away = awayFromEnd({ gap: gapToEnd(list), following: pegado.current, inWindow });
    setLejos(away);
    if (!away) setSeenSeq(lastSeq.current);
  }, [inWindow]);

  // One UI (José 15/12): the first screen's messages rise once, when the chat shows; never a new one or a page above.
  const rowsRef = useRef<HTMLDivElement>(null);
  const risePlan = useOpeningRise(shown, contenedor, rowsRef, () => virtualizador.getVirtualItems());
  const rowKeys = useMemo(() => filas.map(({ mensaje }) => ({ key: mensaje.clientKey || `seq-${mensaje.seq}`, own: mensaje.senderId === yo })), [filas, yo]);
  const liveRise = useLiveRise(rowKeys, { opening: !shown, atEnd: () => pegado.current });
  useConservarAlCargarAnteriores(contenedor, filas[0]?.mensaje.clientKey, virtualizador.getTotalSize());
  const newBelow = lejos ? unreadBelow(mensajes, yo, seenSeq) : 0;
  const lastMessage = mensajes.at(-1);
  const lastMineKey = !lastMessage ? undefined : lastMessage.senderId === yo ? lastMessage.clientKey || `seq-${lastMessage.seq}` : null;
  // Someone writing grows the end too (José 17/12): whoever is at the end follows the row, whoever reads above stays.
  useFollowTheEnd({ pegado, intent, bajar, alto: virtualizador.getTotalSize() + props.escribiendo.length, cantidad: filas.length, chatId: chat.id, lastMineKey });
  const followTyping = () => {
    if (pegado.current && intent.current() !== 'up') bajar();
  };
  const layerRef = useRef<HTMLDivElement>(null);
  const scrolledTo = useRef(0);
  const lastRow = rowKeys.at(-1);
  useArrivalMotion({ list: contenedor, rows: rowsRef, layer: layerRef, last: lastRow && { ...lastRow, index: rowKeys.length - 1, text: lastMessage?.body }, live: Boolean(lastRow && liveRise(lastRow.key)), scrolledTo });
  useOpenHeaderOnLeave(contenedor);
  useFollowOnShrink(contenedor, pegado, intent, bajar, showArrow);
  // What is below can come or go without a scroll event (José 16/12): after following the end, the arrow is looked at again.
  const altoTotal = virtualizador.getTotalSize();
  useLayoutEffect(() => {
    showArrow();
  }, [showArrow, filas.length, altoTotal]);
  useAcuseDeLeido({ mensajes, pegado, lejos, onLeido: props.onLeido });
  const goToRow = (index: number) => {
    const list = contenedor.current;
    pegado.current = false;
    virtualizador.scrollToIndex(index, { align: 'center' });
    // A message of the last screen moves nothing: still at the end, what arrives is followed (José 16/12).
    if (list && !inWindow) pegado.current = followsTheEnd({ gap: gapToEnd(list), following: false, intent: null });
    showArrow();
  };
  const resaltado = useSaltoAMensaje({ salto: props.salto, filas, goToRow, onNoEsta: props.onNoEsta });

  // A short window (many deleted messages) cannot be scrolled to its bottom: it asks for the next page by itself.
  const { ventana } = props;
  useEffect(() => {
    const elemento = contenedor.current;
    if (ventana?.hasNewer && elemento && elemento.scrollHeight - elemento.clientHeight < UMBRAL_DE_ANTERIORES_PX) ventana.onCargarSiguientes();
  }, [ventana, altoTotal]);

  const alScrollear = () => {
    const elemento = contenedor.current;
    if (!elemento) return;
    scrolledTo.current = elemento.scrollTop;
    foldHeaderTo(elemento);
    const cerca = estaCercaDelFinal(elemento);
    pegado.current = props.ventana ? false : followsTheEnd({ gap: gapToEnd(elemento), following: pegado.current, intent: intent.current() });
    showArrow();
    if (elemento.scrollTop < UMBRAL_DE_ANTERIORES_PX && props.hayAnteriores) props.onCargarAnteriores();
    if (props.ventana?.hasNewer && cerca) props.ventana.onCargarSiguientes();
  };

  const goToEnd = () => {
    // A step down for `followsTheEnd`; already at the end nothing scrolls, so the arrow goes from here.
    intent.note('down');
    pegado.current = true;
    bajar();
    showArrow();
  };

  return (
    // The person's background is painted by the conversation behind this list and the bar (`useChatBackgroundStyle`).
    <div ref={layerRef} className="relative min-h-0 flex-1">
      <div
        ref={contenedor}
        onScroll={alScrollear}
        onWheel={(event) => intent.note(wheelDirection(event))}
        onTouchStart={(event) => intent.touchStart(event.touches[0]?.clientY ?? 0)}
        onTouchMove={(event) => intent.touchMove(event.touches[0]?.clientY ?? 0)}
        onKeyDown={(event) => intent.note(keyDirection(event))}
        // Only the scrollbar is the list itself; a click on a message is not a scroll.
        onPointerDown={(event) => { if (event.pointerType === 'mouse' && event.target === event.currentTarget) intent.note('drag'); }}
        data-testid="lista-mensajes"
        aria-busy={!shown || undefined}
        className={`h-full overflow-y-auto px-4 py-4 ${shown ? '' : 'invisible'}`}
      >
        {!props.hayAnteriores && filas.length > 0 ? (
          <p className="pb-2 text-center text-[11px] text-on-surface-variant">Este es el principio de la conversación</p>
        ) : null}
        <div ref={rowsRef} className="relative w-full" style={{ height: virtualizador.getTotalSize() }}>
          {virtualizador.getVirtualItems().map((item) => {
            const fila = filas[item.index]!;
            const albumRole = flat ? undefined : albums.roles.get(fila.mensaje.seq);
            const riseDelay = riseDelayOf(risePlan, item.key);
            return (
              <div
                key={item.key}
                data-index={item.index}
                ref={virtualizador.measureElement}
                data-resaltado={fila.mensaje.seq === resaltado || undefined}
                className={`absolute left-0 top-0 w-full rounded-lg transition-colors duration-500 data-[resaltado]:bg-primary/10 ${riseDelay === null ? '' : 'oneui-chat-rise'}`}
                style={{ transform: `translateY(${item.start}px)`, ...(riseDelay ? { animationDelay: `${riseDelay}ms` } : {}), ...liveRise(String(item.key)) }}
              >
                {fila.nuevoDia && albumRole?.role !== 'member' ? <ChipDeDia at={fila.mensaje.at} /> : null}
                {divider?.beforeId === String(fila.mensaje.seq) && albumRole?.role !== 'member' ? <UnreadDividerPill label={divider.label} /> : null}
                {albumRole?.role === 'member' ? null : (
                  // José 14/12: choosing several to forward; an album goes whole.
                  <SelectableRow message={fila.mensaje} group={albumRole?.role === 'head' ? albumRole.seqs : undefined}>
                    <BurbujaDeMensaje
                      mensaje={fila.mensaje}
                      mio={fila.mensaje.senderId === yo}
                      agrupado={fila.agrupado}
                      ultimoDelGrupo={fila.ultimoDelGrupo}
                      conAutor={chat.kind === 'group' && !fila.agrupado && fila.mensaje.senderId !== yo}
                      chat={chat}
                      flat={flat}
                      onReintentar={props.onReintentar}
                      onDescartar={props.onDescartar}
                      album={albumRole?.role === 'head' ? albumRole.seqs.map((seq) => albums.bySeq.get(seq)).filter((one): one is MensajeEnPantalla => Boolean(one)) : undefined}
                    />
                  </SelectableRow>
                )}
              </div>
            );
          })}
        </div>
        {props.escribiendo.length ? <TypingRow who={props.escribiendo} onOpened={followTyping} /> : null}
      </div>
      {lejos ? (
        <button type="button" data-testid="btn-bajar" aria-label={newBelow ? `Ir al último mensaje, ${newBelow} sin leer` : 'Ir al último mensaje'} onClick={props.ventana ? props.ventana.onIrAlUltimo : goToEnd} className="absolute bottom-3 right-4 grid h-10 w-10 place-items-center rounded-full border border-outline/15 bg-surface text-on-surface-variant shadow-md hover:bg-background">
          {newBelow > 0 ? <span data-testid="nuevos-abajo" className="absolute -right-1 -top-1 grid h-5 min-w-[20px] place-items-center rounded-full bg-badge px-1 text-[11px] font-bold text-on-badge">{newBelow > 99 ? '99+' : newBelow}</span> : null}
          <ChevronDown size={20} />
        </button>
      ) : null}
    </div>
  );
}

/** The chat's wallpaper alone (the conversation paints it), while an opening chat waits for its messages: never a blank panel. */
export function ChatBackdrop() {
  return <div data-testid="conversacion-preparando" aria-busy className="relative min-h-0 flex-1" />;
}

/**
 * The chosen background in the mode on screen (`shared/chatBackgrounds`): CSS layers, no image to decode.
 * One UI (José 15/12): it goes behind the list AND the floating writing bar, so the bar sits on the wallpaper.
 */
export function useChatBackgroundStyle() {
  const oscuro = useDarkClass();
  const id = useChatBackground();
  return useMemo(() => chatBackgroundCss(id, oscuro ? 'dark' : 'light'), [id, oscuro]);
}

function ChipDeDia({ at }: { at: string }) {
  return (
    <div className="my-2.5 flex justify-center">
      <span className="rounded-full bg-surface px-3 py-1 text-[12px] font-bold text-on-surface-variant shadow-sm">{formatDayLabel(at)}</span>
    </div>
  );
}

/** Another chat, or another tab of the client: the header it folded opens whole. */
function useOpenHeaderOnLeave(list: React.RefObject<HTMLDivElement>) {
  useEffect(() => {
    const root = foldRootOf(list.current);
    return () => openHeader(root);
  }, [list]);
}

/**
 * The rise of the first screen (One UI, José 15/12): when the list turns visible it notes the rows the person
 * sees, staggered (`openingRisePlan`), and drops the plan once they are up, so scrolling never replays it.
 */
function useOpeningRise(shown: boolean, container: React.RefObject<HTMLDivElement>, rows: React.RefObject<HTMLDivElement>, items: () => readonly { key: string | number | bigint; start: number; end: number }[]): RisePlan | null {
  const [plan, setPlan] = useState<RisePlan | null>(null);
  const done = useRef(false);
  const itemsOf = useRef(items);
  itemsOf.current = items;
  // Before the paint: the first visible frame already has the rows down and transparent.
  useLayoutEffect(() => {
    const element = container.current;
    if (!shown || done.current || !element) return;
    done.current = true;
    const offset = rows.current?.offsetTop ?? 0;
    setPlan(openingRisePlan(itemsOf.current(), { top: element.scrollTop - offset, bottom: element.scrollTop - offset + element.clientHeight }));
  }, [shown, container, rows]);
  useEffect(() => {
    if (!plan) return;
    const clock = setTimeout(() => setPlan(null), RISE_WINDOW_MS);
    return () => clearTimeout(clock);
  }, [plan]);
  return plan;
}

/** Pegada: bajar cuando llega algo o el contenido crece (fotos, tarjetas). Al cambiar de chat, abre abajo. */
function useFollowTheEnd(p: { pegado: React.MutableRefObject<boolean>; intent: ScrollIntent; bajar: () => void; alto: number; cantidad: number; chatId: string; lastMineKey: string | null | undefined }) {
  const { pegado, intent, bajar, alto, cantidad, chatId, lastMineKey } = p;
  const lastMineSeen = useRef<string | null | undefined>(undefined);
  useLayoutEffect(() => {
    pegado.current = true;
    bajar();
  }, [chatId, pegado, bajar]);
  // What I send is always seen (22/10), even while reading further up.
  useLayoutEffect(() => {
    const follow = followsMyNewRow(lastMineSeen.current, lastMineKey);
    lastMineSeen.current = lastMineKey;
    if (!follow) return;
    pegado.current = true;
    bajar();
  }, [lastMineKey, pegado, bajar]);
  useLayoutEffect(() => {
    // Rows get measured before the scroll is handled: someone going up is not brought back (José 10/12).
    if (pegado.current && intent.current() !== 'up') bajar();
  }, [alto, cantidad, pegado, intent, bajar]);
}

/**
 * Pegada y la lista se achica (se abre el panel de emojis, la franja de
 * responder, la vista previa de un enlace): sigue mostrando el último mensaje,
 * como WhatsApp. Sin esto el último quedaba tapado (E2E, 19/10).
 */
function useFollowOnShrink(container: React.RefObject<HTMLDivElement>, pinned: React.MutableRefObject<boolean>, intent: ScrollIntent, goToEnd: () => void, showArrow: () => void) {
  useEffect(() => {
    const element = container.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (pinned.current && intent.current() !== 'up') goToEnd();
      showArrow();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [container, pinned, intent, goToEnd, showArrow]);
}

/** Al sumar mensajes ARRIBA (los anteriores), la vista no salta: se corre lo que creció. */
function useConservarAlCargarAnteriores(contenedor: React.RefObject<HTMLDivElement>, primeraClave: string | undefined, alto: number) {
  const previo = useRef({ primeraClave, alto });
  useLayoutEffect(() => {
    const antes = previo.current;
    previo.current = { primeraClave, alto };
    const elemento = contenedor.current;
    if (!elemento || !antes.primeraClave || antes.primeraClave === primeraClave) return;
    elemento.scrollTop += alto - antes.alto;
  }, [contenedor, primeraClave, alto]);
}

/**
 * El acuse sale cuando se VIO: pestaña al frente y abajo (`seqParaAcusar`).
 * Volver a la pestaña también cuenta (auditoría 19/10: lo que llegaba con la
 * pestaña oculta quedaba sin leer hasta el próximo mensaje).
 */
function useAcuseDeLeido(p: { mensajes: MensajeEnPantalla[]; pegado: React.MutableRefObject<boolean>; lejos: boolean; onLeido: (seq: number) => void }) {
  const { mensajes, pegado, lejos, onLeido } = p;
  const ultimoAvisado = useRef(0);
  const [vuelta, setVuelta] = useState(0);
  useEffect(() => {
    const alVolver = () => document.visibilityState === 'visible' && setVuelta((antes) => antes + 1);
    document.addEventListener('visibilitychange', alVolver);
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, []);
  useEffect(() => {
    const seq = seqParaAcusar({ mensajes, ultimoAvisado: ultimoAvisado.current, visible: document.visibilityState === 'visible', pegado: pegado.current });
    if (seq === null) return;
    ultimoAvisado.current = seq;
    onLeido(seq);
  }, [mensajes, pegado, lejos, onLeido, vuelta]);
}

/**
 * Ir a un mensaje (el fijado, 19/10): la lista deja de seguir el final, lo
 * centra y lo resalta un momento. Si no está cargado, se dice.
 */
function useSaltoAMensaje(p: {
  salto?: { seq: number; vez: number } | null;
  filas: { mensaje: MensajeEnPantalla }[];
  goToRow: (index: number) => void;
  onNoEsta?: () => void;
}): number | null {
  const [resaltado, setResaltado] = useState<number | null>(null);
  // Lo demás en una ref: el efecto corre por cada pedido (`vez`), no por cada render.
  const datos = useRef(p);
  datos.current = p;
  const vez = p.salto?.vez;
  useEffect(() => {
    const { salto, filas, goToRow, onNoEsta } = datos.current;
    if (!salto) return;
    const indice = filas.findIndex((fila) => fila.mensaje.seq === salto.seq && !fila.mensaje.estado);
    if (indice < 0) return onNoEsta?.();
    goToRow(indice);
    setResaltado(salto.seq);
    const reloj = setTimeout(() => setResaltado(null), RESALTADO_MS);
    return () => clearTimeout(reloj);
  }, [vez]);
  return resaltado;
}
