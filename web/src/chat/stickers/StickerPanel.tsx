import { useRef, useState } from 'react';
import { Plus, Star } from 'lucide-react';
import { stickerSections, type LibrarySticker, type StickerSection, type StickerSectionKey } from '@lilachat/shared';
import { StickerCellMenu, StickerOptionsSheet, type StickerActions } from './StickerCellMenu';
import { useHold } from '../../ui/useHold';
import { riseOf } from './panelMotion';

type Filter = 'all' | 'recent' | 'favorites' | 'mine';
/** «Mis stickers» shows two rows; «Ver todos» opens the rest (design). */
const COLLAPSED_MINE = 7;
const FILTERS: { key: Exclude<Filter, 'all'>; label: string }[] = [
  { key: 'recent', label: 'Recientes' },
  { key: 'favorites', label: 'Favoritos' },
  { key: 'mine', label: 'Mis stickers' },
];
/** One UI (José 15/12, prototype `.stk`): four square cells, 10 apart. */
const GRID = 'grid grid-cols-4 gap-2.5';

type Props = StickerActions & {
  library: LibrarySticker[] | null;
  recents: string[];
  packs: { id: string; title: string; stickers: LibrarySticker[] }[];
  error: string;
  onSend: (sticker: LibrarySticker) => void;
  /** The photo, video or GIF chosen under «Crear» (José 26/11, design sc-01a): the host picks the editor. */
  onCreate: (file: File) => void;
};

/**
 * The web Stickers tab (José, 20/10; design `s1-web-stickers`), the same as
 * the app: Recientes, Favoritos, Mis stickers, the default pack and «Crear»
 * first. A click sends; holding a finger on it or, with a mouse, on hover, «⋯» with its sound, export, favorites and remove (José 27/11, design sa-03).
 */
export function StickerPanel(props: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [allMine, setAllMine] = useState(false);
  const sections = stickerSections({ library: props.library ?? [], recents: props.recents, packs: props.packs });
  const visible = filter === 'all' ? sections : sections.filter((section) => section.key === filter);
  const shown = (section: StickerSection) => (section.key === 'mine' && !allMine && filter === 'all' ? section.stickers.slice(0, COLLAPSED_MINE) : section.stickers);
  return (
    <div data-testid="panel-stickers" className="oneui-stk-fill flex h-[360px] flex-col">
      {/* The filters are One UI chips (prototype `.fc`): the chosen one filled with the ink. */}
      <div className="flex gap-2 pb-2.5">
        {FILTERS.map(({ key, label }) => {
          const active = filter === key;
          return (
            <button key={key} type="button" data-testid={`filtro-stickers-${key}`} aria-pressed={active} onClick={() => setFilter(active ? 'all' : key)} className={`h-[34px] shrink-0 rounded-full border px-[13px] text-[13px] font-bold transition-transform active:scale-[.975] ${active ? 'border-on-surface bg-on-surface text-background' : 'border-outline/25 text-on-surface hover:bg-surface'}`}>
              {label}
            </button>
          );
        })}
      </div>
      {props.library === null ? (
        <div data-testid="stickers-cargando" className={`${GRID} p-1.5`}>
          {Array.from({ length: 8 }, (_, index) => <div key={index} className="aspect-square animate-pulse rounded-[18px] bg-surface" />)}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
          {visible.map((section, index) => (
            <section key={section.key} data-testid={`seccion-stickers-${section.key}`}>
              <div className="flex items-center justify-between px-1 pb-2 pt-1">
                <h4 className="text-[12px] font-extrabold uppercase tracking-wider text-on-surface-variant">{section.title}</h4>
                {section.key === 'mine' && filter === 'all' && section.stickers.length > COLLAPSED_MINE ? (
                  <button type="button" data-testid="btn-ver-todos-stickers" onClick={() => setAllMine((before) => !before)} className="text-[13px] font-bold text-primary">{allMine ? 'Ver menos' : 'Ver todos'}</button>
                ) : null}
              </div>
              <div className={`${GRID} mb-2`}>
                {index === 0 ? <CreateTile onCreate={props.onCreate} /> : null}
                {/* Only the first section's cells rise when the tab opens (35 ms apart, the first ten). */}
                {shown(section).map((sticker, position) => <Cell key={`${section.key}-${sticker.id}`} sectionKey={section.key} sticker={sticker} order={index === 0 ? position + 1 : -1} {...props} />)}
              </div>
              {section.key === 'mine' && section.stickers.length === 0 ? (
                <p className="px-1 pb-2 text-[13px] text-on-surface-variant">Crea tu primer sticker desde una foto, un video o un GIF.</p>
              ) : null}
            </section>
          ))}
        </div>
      )}
      {props.error ? <p role="alert" className="px-1 pb-1 text-[12px] text-error">{props.error}</p> : null}
    </div>
  );
}

/**
 * ONE «Crear» for a photo, a video or a GIF (José 26/11, design sc-01a): the
 * three tiles did the same. It opens the file picker; the file decides the editor.
 */
function CreateTile({ onCreate }: { onCreate: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      {/* Prototype `.stk .crear`: a dashed cell, «+ Crear» in the accent and «Foto, video o GIF» muted. */}
      <button type="button" data-testid="btn-crear-sticker" onClick={() => input.current?.click()} className={`flex aspect-square flex-col items-center justify-center rounded-[18px] border-2 border-dashed border-outline/30 px-1 text-center text-primary transition-transform hover:bg-surface active:scale-[.975] ${riseOf(0).className}`}>
        <Plus size={26} />
        <span className="text-[12px] font-bold">Crear</span>
        <span className="text-[9px] font-semibold leading-tight text-on-surface-variant">Foto, video o GIF</span>
      </button>
      {/* gates-allow: camara the file is only the source of a 512 sticker (cutout or server cut): no stamp, no chat compression */}
      <input ref={input} type="file" accept="image/*,video/*" hidden data-testid="input-crear-sticker" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) onCreate(file); }} />
    </>
  );
}

/** The cell breathes until its picture is there, which then fades in: an empty square looked broken (José 16/12). */
function StickerPicture({ url }: { url: string }) {
  const [ready, setReady] = useState(false);
  return (
    <span className={`block h-full w-full rounded-[14px] ${ready ? '' : 'animate-pulse bg-outline/15'}`}>
      <img src={url} alt="" loading="lazy" onLoad={() => setReady(true)} onError={() => setReady(true)} className={`h-full w-full object-contain transition-opacity duration-200 ${ready ? '' : 'opacity-0'}`} />
    </span>
  );
}

function Cell({ sectionKey, sticker, order, onSend, ...actions }: Props & { sectionKey: StickerSectionKey; sticker: LibrarySticker; order: number }) {
  const key = `${sectionKey}-${sticker.id}`;
  const rise = riseOf(order);
  const [options, setOptions] = useState(false);
  const hold = useHold(() => setOptions(true));
  return (
    <div className={`group/sticker relative aspect-square select-none [-webkit-touch-callout:none] ${rise.className}`} style={rise.style} {...hold}>
      <button type="button" data-testid={`sticker-${key}`} aria-label="Mandar el sticker" onClick={() => onSend(sticker)} className="grid h-full w-full place-items-center rounded-[18px] bg-surface p-1.5 transition-transform hover:bg-primary/10 active:scale-[.975]">
        <StickerPicture url={sticker.url} />
      </button>
      {sticker.favorite ? <Star size={12} aria-label="En favoritos" className="pointer-events-none absolute bottom-1.5 left-1.5 fill-current text-primary" /> : null}
      <StickerCellMenu sticker={sticker} testKey={key} actions={actions} />
      {options ? <StickerOptionsSheet sticker={sticker} testKey={key} actions={actions} onClose={() => setOptions(false)} /> : null}
    </div>
  );
}
