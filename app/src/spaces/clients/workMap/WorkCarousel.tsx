import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { ChevronLeft, ChevronRight, Footprints, Plus } from 'lucide-react-native';
import { CARD_ACTIONS, carouselHeader, carouselNext, workCarouselOf, type ByApproveList, type WorkCard, type WorkMap, type WorkMapFilter } from '@lilachat/shared';
import { useColores } from '../../../ui/tema';

/** The next card peeks at the edge, so the strip reads as one that slides. */
const PEEK = 28;
const GAP = 8;

function CardBody(props: { card: WorkCard; framed: boolean }) {
  const { card } = props;
  return (
    <View className={`gap-1.5 rounded-[20px] bg-surface-variant/70 px-4 py-3 ${props.framed && card.selected ? 'border-2 border-primary' : 'border-2 border-transparent'}`}>
      <View className="flex-row items-center gap-2">
        <View className="h-2.5 w-2.5 rounded-[3px]" style={{ backgroundColor: card.color }} />
        <Text numberOfLines={1} className="min-w-0 flex-1 text-[15px] font-bold text-on-surface">{card.name}</Text>
      </View>
      <View className="flex-row items-baseline justify-between gap-3">
        <Text numberOfLines={1} className="min-w-0 flex-shrink text-[14px] font-semibold text-on-surface-variant">{card.headline}</Text>
        <Text className="text-[26px] font-extrabold text-on-surface">{card.percentText}</Text>
      </View>
      <View className="h-1.5 overflow-hidden rounded-full bg-surface">
        <View className="absolute inset-y-0 left-0" style={{ width: `${card.donePct}%`, backgroundColor: card.color }} />
      </View>
    </View>
  );
}

function Arrow(props: { next: string | null; left?: boolean; onPick: (id: string) => void }) {
  const colors = useColores();
  const Icon = props.left ? ChevronLeft : ChevronRight;
  return (
    <Pressable testID={props.left ? 'mapa-carrusel-anterior' : 'mapa-carrusel-siguiente'} accessibilityRole="button" accessibilityLabel={props.left ? 'Trabajo anterior' : 'Trabajo siguiente'} disabled={!props.next} onPress={() => props.next && props.onPick(props.next)} className={`h-9 w-9 items-center justify-center rounded-full bg-surface-variant ${props.next ? '' : 'opacity-40'}`}>
      <Icon size={18} color={colors['on-surface']} />
    </Pressable>
  );
}

/** A phone: the cards slide sideways, one in sight; landing on one picks it (it paints the map). */
function Strip(props: { cards: WorkCard[]; index: number; onPick: (id: string) => void }) {
  const [width, setWidth] = useState(0);
  const list = useRef<FlatList<WorkCard>>(null);
  const cardWidth = Math.max(0, width - PEEK);
  useEffect(() => {
    if (cardWidth && props.index >= 0) list.current?.scrollToOffset({ offset: props.index * (cardWidth + GAP), animated: true });
  }, [cardWidth, props.index]);
  const landed = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / (cardWidth + GAP));
    const card = props.cards[index];
    if (card && !card.selected) props.onPick(card.workId);
  };
  return (
    <View onLayout={(event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width)}>
      {cardWidth ? (
        <FlatList ref={list} testID="mapa-carrusel-tira" horizontal keyboardShouldPersistTaps="handled" data={props.cards} keyExtractor={(card) => card.workId} showsHorizontalScrollIndicator={false} snapToInterval={cardWidth + GAP} decelerationRate="fast" onMomentumScrollEnd={landed} ItemSeparatorComponent={() => <View style={{ width: GAP }} />} getItemLayout={(_data, index) => ({ length: cardWidth + GAP, offset: (cardWidth + GAP) * index, index })} renderItem={({ item }) => (
          <Pressable testID={`mapa-tarjeta-${item.workId}`} accessibilityRole="button" accessibilityState={{ selected: item.selected }} style={{ width: cardWidth }} onPress={() => props.onPick(item.workId)}>
            <CardBody card={item} framed={false} />
          </Pressable>
        )} />
      ) : null}
      <View className="mt-2 flex-row justify-center gap-1.5">
        {props.cards.map((card) => <View key={card.workId} className={`h-1.5 rounded-full ${card.selected ? 'w-4 bg-on-surface' : 'w-1.5 bg-outline/30'}`} />)}
      </View>
    </View>
  );
}

/**
 * The works under the map (José 30/12: «no es intuitivo cambiar entre partidas»): on a phone a strip of cards that
 * slides, with ‹ › and dots; beside the map, a list where one tap picks. The card in sight paints the map.
 */
export function WorkCarousel(props: { cards: WorkCard[]; onPick: (id: string) => void; wide: boolean }) {
  const index = props.cards.findIndex((card) => card.selected);
  const picked = props.cards[index]?.workId ?? null;
  return (
    <View testID="mapa-carrusel" className="gap-2">
      <View className="flex-row items-center gap-2">
        <Text testID="mapa-carrusel-titulo" className="min-w-0 flex-1 text-[12px] font-bold text-on-surface-variant">{carouselHeader(Math.max(0, index), props.cards.length, props.wide)}</Text>
        {!props.wide && props.cards.length > 1 ? <><Arrow left next={carouselNext(props.cards, picked, -1)} onPick={props.onPick} /><Arrow next={carouselNext(props.cards, picked, 1)} onPick={props.onPick} /></> : null}
      </View>
      {props.wide ? (
        <View className="gap-2">
          {props.cards.map((card) => (
            <Pressable key={card.workId} testID={`mapa-tarjeta-${card.workId}`} accessibilityRole="button" accessibilityState={{ selected: card.selected }} onPress={() => props.onPick(card.workId)}>
              <CardBody card={card} framed />
            </Pressable>
          ))}
        </View>
      ) : (
        <Strip cards={props.cards} index={index} onPick={props.onPick} />
      )}
    </View>
  );
}

/** The card's two actions of the day: «Recorrer obra» and «Registrar avance» (the one «⋯» no longer repeats). */
export function CardActions(props: { onField: () => void; onRecord?: () => void }) {
  const colors = useColores();
  return (
    <View className="flex-row gap-2">
      <Pressable testID="mapa-recorrer" accessibilityRole="button" onPress={props.onField} className="h-[50px] flex-1 flex-row items-center justify-center gap-2 rounded-full bg-surface-variant">
        <Footprints size={18} color={colors['on-surface']} />
        <Text numberOfLines={1} className="text-[15px] font-bold text-on-surface">{CARD_ACTIONS.field}</Text>
      </Pressable>
      {props.onRecord ? (
        <Pressable testID="capa-registrar" accessibilityRole="button" onPress={props.onRecord} className="h-[50px] flex-1 flex-row items-center justify-center gap-2 rounded-full bg-on-surface">
          <Plus size={18} color={colors.surface} />
          <Text numberOfLines={1} className="text-[15px] font-bold text-surface">{CARD_ACTIONS.record}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The cards of the works under the map, recomputed only when the map, what waits, the pick or the filter change. */
export function useWorkCards(map: WorkMap, list: ByApproveList | null, workId: string | null, filter: WorkMapFilter): WorkCard[] {
  return useMemo(() => workCarouselOf(map, list, workId, filter), [map, list, workId, filter]);
}
