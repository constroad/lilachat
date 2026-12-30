import { useEffect, useMemo, useRef } from 'react';
import { ChevronLeft, ChevronRight, Footprints, Plus } from 'lucide-react';
import { CARD_ACTIONS, carouselHeader, carouselNext, workCarouselOf, type ByApproveList, type WorkCard, type WorkMap, type WorkMapFilter } from '@lilachat/shared';

function CardBody(props: { card: WorkCard; framed: boolean }) {
  const { card } = props;
  return (
    <span className={`block space-y-1.5 rounded-[20px] border-2 bg-surface-variant/70 px-4 py-3 text-left ${props.framed && card.selected ? 'border-primary' : 'border-transparent'}`}>
      <span className="flex items-center gap-2 text-[15px] font-bold text-on-surface">
        <span aria-hidden className="size-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: card.color }} />
        <span className="min-w-0 truncate">{card.name}</span>
      </span>
      <span className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 truncate text-[14px] font-semibold tabular-nums text-on-surface-variant">{card.headline}</span>
        <span className="text-[26px] font-extrabold tabular-nums text-on-surface">{card.percentText}</span>
      </span>
      <span className="relative block h-1.5 overflow-hidden rounded-full bg-surface">
        <span className="absolute inset-y-0 left-0" style={{ width: `${card.donePct}%`, backgroundColor: card.color }} />
      </span>
    </span>
  );
}

function Arrow(props: { next: string | null; left?: boolean; onPick: (id: string) => void }) {
  const Icon = props.left ? ChevronLeft : ChevronRight;
  return (
    <button type="button" data-testid={props.left ? 'mapa-carrusel-anterior' : 'mapa-carrusel-siguiente'} aria-label={props.left ? 'Trabajo anterior' : 'Trabajo siguiente'} disabled={!props.next} onClick={() => props.next && props.onPick(props.next)} className="grid size-8 place-items-center rounded-full bg-surface-variant text-on-surface disabled:opacity-40">
      <Icon size={17} />
    </button>
  );
}

/** A phone: the cards slide sideways and snap; landing on one picks it (it paints the map). */
function Strip(props: { cards: WorkCard[]; index: number; onPick: (id: string) => void }) {
  const strip = useRef<HTMLDivElement>(null);
  const settle = useRef(0);
  useEffect(() => {
    const element = strip.current;
    const card = element?.children[props.index] as HTMLElement | undefined;
    const first = element?.children[0] as HTMLElement | undefined;
    if (element && card && first && Math.abs(element.scrollLeft - (card.offsetLeft - first.offsetLeft)) > 4) element.scrollTo({ left: card.offsetLeft - first.offsetLeft, behavior: 'smooth' });
  }, [props.index]);
  const landed = () => {
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => {
      const element = strip.current;
      const width = (element?.children[0] as HTMLElement | undefined)?.offsetWidth ?? 0;
      if (!element || !width) return;
      const card = props.cards[Math.round(element.scrollLeft / (width + 8))];
      if (card && !card.selected) props.onPick(card.workId);
    }, 120);
  };
  return (
    <div>
      <div ref={strip} data-testid="mapa-carrusel-tira" onScroll={landed} className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto scroll-px-4 px-4 [scrollbar-width:none] after:w-10 after:shrink-0 after:content-['']">
        {props.cards.map((card) => (
          <button key={card.workId} type="button" data-testid={`mapa-tarjeta-${card.workId}`} aria-pressed={card.selected} onClick={() => props.onPick(card.workId)} className="w-[calc(100%-26px)] shrink-0 snap-start">
            <CardBody card={card} framed={false} />
          </button>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex justify-center gap-1.5">
        {props.cards.map((card) => <span key={card.workId} className={`h-1.5 rounded-full transition-all ${card.selected ? 'w-4 bg-on-surface' : 'w-1.5 bg-outline/30'}`} />)}
      </div>
    </div>
  );
}

/**
 * The works under the map (José 30/12: «no es intuitivo cambiar entre partidas»): on a phone a strip of cards that
 * slides, with ‹ › and dots; in the wide panel, a list where one click picks. The card in sight paints the map.
 */
export function WorkCarousel(props: { cards: WorkCard[]; onPick: (id: string) => void; wide: boolean }) {
  const index = props.cards.findIndex((card) => card.selected);
  const picked = props.cards[index]?.workId ?? null;
  return (
    <div data-testid="mapa-carrusel" className="space-y-2">
      <div className="flex items-center gap-2">
        <p data-testid="mapa-carrusel-titulo" className="min-w-0 flex-1 text-[12px] font-bold text-on-surface-variant">{carouselHeader(Math.max(0, index), props.cards.length, props.wide)}</p>
        {!props.wide && props.cards.length > 1 ? <><Arrow left next={carouselNext(props.cards, picked, -1)} onPick={props.onPick} /><Arrow next={carouselNext(props.cards, picked, 1)} onPick={props.onPick} /></> : null}
      </div>
      {props.wide ? (
        <div className="space-y-2">
          {props.cards.map((card) => (
            <button key={card.workId} type="button" data-testid={`mapa-tarjeta-${card.workId}`} aria-pressed={card.selected} onClick={() => props.onPick(card.workId)} className="block w-full">
              <CardBody card={card} framed />
            </button>
          ))}
        </div>
      ) : (
        <Strip cards={props.cards} index={index} onPick={props.onPick} />
      )}
    </div>
  );
}

/** The card's two actions of the day: «Recorrer obra» and «Registrar avance» (the one «⋯» no longer repeats). */
export function CardActions(props: { onField: () => void; onRecord?: () => void }) {
  return (
    <div className="flex gap-2">
      <button type="button" data-testid="mapa-recorrer" onClick={props.onField} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-surface-variant text-[15px] font-bold text-on-surface">
        <Footprints size={17} />{CARD_ACTIONS.field}
      </button>
      {props.onRecord ? (
        <button type="button" data-testid="capa-registrar" onClick={props.onRecord} className="flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-on-surface text-[15px] font-bold text-surface">
          <Plus size={17} />{CARD_ACTIONS.record}
        </button>
      ) : null}
    </div>
  );
}

/** The cards of the works under the map, recomputed only when the map, what waits, the pick or the filter change. */
export function useWorkCards(map: WorkMap, list: ByApproveList | null, workId: string | null, filter: WorkMapFilter): WorkCard[] {
  return useMemo(() => workCarouselOf(map, list, workId, filter), [map, list, workId, filter]);
}
