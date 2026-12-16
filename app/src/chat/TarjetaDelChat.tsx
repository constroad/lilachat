import { Pressable, Text, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { checklistMembers, formatClock, type CardAuthor } from '@lilachat/shared';
import type { ChatMessage } from './useChat';
import { EncuestaEnElChat } from './EncuestaEnElChat';
import { EventoEnElChat } from './EventoEnElChat';
import { RecordatorioEnElChat } from './RecordatorioEnElChat';
import { ChecklistEnElChat } from './ChecklistEnElChat';
import { DebtMovementCard, useCardOnMySide } from './debts/DebtMovementCard';
import { AVATAR_DE_AUTOR, colorDeAutor } from './burbuja';
import { DeslizarParaResponder } from './DeslizarParaResponder';
import { Avatar } from '../ui/Avatar';
import { useColores } from '../ui/tema';

/** Prototype `.bc`. A movement of a debt keeps the width of its own design (du-03). */
const CARD_WIDTH = 290;
const DEBT_CARD_WIDTH = 320;
/** El `gap-2` entre el avatar y la tarjeta (dp): la hora arranca donde la tarjeta. */
const SEPARACION_DEL_AVATAR = 8;

/**
 * La fila de una encuesta o un evento publicados en el chat (José, 18/10): la
 * tarjeta alineada como un mensaje de quien la creó, con la hora abajo.
 *
 * En un grupo va como cualquier mensaje ajeno (FL13d): el avatar a la
 * izquierda y el nombre en el color de esa persona. Antes la tarjeta quedaba
 * fuera de la columna de las burbujas y el autor salía dos veces.
 *
 * Y se trata como un mensaje (José, 20/10: «a un recordatorio no puedo
 * deslizar para responder, reaccionar ni crear hilos»): deslizar la responde,
 * mantenerla la elige (reacciones, responder en hilo, fijar…) y, con
 * mensajes elegidos, un toque la suma o la saca en vez de votar o editar.
 */
export function TarjetaDelChat(props: {
  item: ChatMessage;
  mia: boolean;
  jwt: string;
  yo: string;
  /** Solo en grupos: quién la publicó. */
  autor?: { nombre: string; foto?: string };
  /** Everyone's name: who ticked each task of a checklist. */
  everyName?: ReadonlyMap<string, string>;
  onSeleccionar?: (seq: number) => void;
  enSeleccion?: boolean;
  seleccionado?: boolean;
  onResponder?: (seq: number, textoPreview: string, mio: boolean) => void;
}) {
  const { item, mia } = props;
  const colores = useColores();
  // A debt's movement is always my message; its card goes on the side of whoever gave the money.
  const onMySide = useCardOnMySide(item, props.jwt, mia);
  const autor = mia ? undefined : props.autor;
  // A poll's own label says who asked: the name over it would say it twice.
  const nameOver = item.ref!.tipo === 'encuesta' ? undefined : autor?.nombre;
  const colorAutor = colores[`autor-${colorDeAutor(String(item.senderId))}` as keyof typeof colores] as string;
  return (
    <DeslizarParaResponder habilitado={!props.enSeleccion && Boolean(props.onResponder)} onResponder={() => props.onResponder?.(item.seq, item.body ?? 'Tarjeta', mia)}>
    <View className={`-mx-3 px-3 pt-3 ${onMySide ? 'items-end' : 'items-start'} ${props.seleccionado ? 'bg-primary/15' : ''}`} testID={`tarjeta-${item.ref!.tipo}-${item.seq}`}>
      {/* El avatar va al pie de la TARJETA, como en las burbujas; la hora, debajo de la fila. */}
      <View className={`flex-row items-end gap-2 ${onMySide ? 'justify-end' : ''}`}>
        {autor ? <Avatar nombre={autor.nombre} foto={autor.foto} tamano={AVATAR_DE_AUTOR} /> : null}
        <View className={`max-w-[88%] ${onMySide ? 'items-end' : 'items-start'}`} style={{ width: item.ref!.tipo === 'deuda' ? DEBT_CARD_WIDTH : CARD_WIDTH }}>
          {nameOver ? (
            <Text className="mb-1 px-1 text-[13px] font-semibold" style={{ color: colorAutor }} numberOfLines={1}>
              {nameOver}
            </Text>
          ) : null}
          <CardBody item={item} jwt={props.jwt} yo={props.yo} everyName={props.everyName} author={mia ? { mine: true } : autor ? { mine: false, name: autor.nombre } : undefined} selecting={props.enSeleccion} onSelect={props.onSeleccionar} />
        </View>
      </View>
      {/* Con reacciones, aire bajo la hora: la pastilla sube sobre lo de arriba y la tapaba. */}
      <Text className={`mt-1 px-1 text-[11px] text-on-surface-variant ${item.reacciones?.length ? 'mb-3' : ''}`} style={autor ? { marginLeft: AVATAR_DE_AUTOR + SEPARACION_DEL_AVATAR } : undefined}>
        {formatClock(item.at)}
      </Text>
    </View>
    </DeslizarParaResponder>
  );
}

/**
 * What a card shows (a poll, checklist, reminder, event or movement of a debt), with its long
 * press to select; with messages selected, a tap selects instead of voting or
 * ticking. Shared by the bubble layout and the flat row (Slack format).
 */
export function CardBody(props: { item: ChatMessage; jwt: string; yo: string; everyName?: ReadonlyMap<string, string>; /** The poll's label names who asked: nothing over the card does. */ author?: CardAuthor; selecting?: boolean; onSelect?: (seq: number) => void }) {
  const { item } = props;
  const select = () => {
    void Haptics.selectionAsync();
    props.onSelect?.(item.seq);
  };
  const { id } = item.ref!;
  return (
    // Each card by its id: a recycled cell must not keep what was being typed, nor slide its bars from another poll's.
    <Pressable testID={`mantener-tarjeta-${item.seq}`} onLongPress={select} delayLongPress={350} className="w-full">
      {item.ref!.tipo === 'encuesta' ? (
        <EncuestaEnElChat key={id} pollId={id} jwt={props.jwt} yo={props.yo} author={props.author} onLongPress={select} />
      ) : item.ref!.tipo === 'checklist' ? (
        <ChecklistEnElChat key={id} checklistId={id} jwt={props.jwt} yo={props.yo} nameOf={(userId) => props.everyName?.get(userId) ?? 'Alguien'} members={checklistMembers(props.everyName, props.yo)} />
      ) : item.ref!.tipo === 'recordatorio' ? (
        <RecordatorioEnElChat key={id} reminderId={id} jwt={props.jwt} onLongPress={select} />
      ) : item.ref!.tipo === 'deuda' ? (
        <DebtMovementCard debtId={id} seq={item.seq} jwt={props.jwt} onLongPress={select} />
      ) : (
        <EventoEnElChat key={id} eventId={id} jwt={props.jwt} yo={props.yo} />
      )}
      {props.selecting ? <Pressable testID={`elegir-tarjeta-${item.seq}`} onPress={() => props.onSelect?.(item.seq)} className="absolute inset-0" /> : null}
    </Pressable>
  );
}

