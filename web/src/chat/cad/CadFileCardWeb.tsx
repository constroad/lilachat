import { useRef, useState, type MouseEvent, type ReactNode } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { ChevronDown, Eye, File, FileText, Loader2 } from 'lucide-react';
import { CAD_CARD_TEXT, cadCardMeta, cadMoreTriggersOf, cadPreviewTextOf, type CadThumbState } from '@lilachat/shared';
import { MenuRoot } from '../../ui/MenuRoot';
import { MENU_PANEL, MENU_ROW } from '../../ui/menuStyle';
import { useDarkClass } from '../../ui/useDarkClass';
import { useCadThumbWeb } from './useCadThumbWeb';

/**
 * A DWG or DXF in a chat or in the WhatsApp tab, design A (José 30/12, prototype `cad-card-v2`, «como WhatsApp»): the
 * plan's 16:10 preview, the file's row (glyph, name, size and AutoCAD, the time, the chevron «Más opciones») and two
 * text actions split by hairlines, «Ver plano» and the PDF. A right click opens «Más opciones» too. At most 360 px.
 */
export type CadCardAction = { id: string; label: string; icon: ReactNode; onSelect: () => void };
export type CadCardPdf = { label: string; busy: boolean; onPress: () => void };

/** The bubble's inks, as the APK's card (`cadCardInks.ts`): in mine every piece takes my bubble's ink. */
const INKS = {
  mine: { action: 'text-on-burbuja-propia', text: 'text-on-burbuja-propia', muted: 'text-on-burbuja-propia/70', hairline: 'border-on-burbuja-propia/15', hover: 'hover:bg-on-burbuja-propia/[0.06] active:bg-on-burbuja-propia/10', glyph: 'text-on-burbuja-propia', sheet: 0.14, fold: 0.28 },
  other: { action: 'text-primary', text: 'text-on-burbuja-ajena', muted: 'text-on-surface-variant', hairline: 'border-outline/20', hover: 'hover:bg-on-burbuja-ajena/[0.05] active:bg-on-burbuja-ajena/[0.07]', glyph: 'text-on-burbuja-ajena', sheet: 0.07, fold: 0.16 },
} as const;
type Inks = (typeof INKS)[keyof typeof INKS];

const TRIGGERS = cadMoreTriggersOf({ platform: 'web', selectable: true });
const REVEAL = TRIGGERS.revealOnHover ? '[@media(hover:hover)_and_(pointer:fine)]:opacity-0 group-hover/cad:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100' : '';

function Preview({ state }: { state: CadThumbState }) {
  const dark = useDarkClass();
  if (state.state === 'ready') {
    const picture = (dark ? state.thumb.dark : state.thumb.light) ?? state.thumb.dark ?? state.thumb.light ?? '';
    return <img data-testid="plano-tarjeta-vista" src={picture} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]" />;
  }
  const preparing = state.state === 'loading';
  return (
    <span data-testid={preparing ? 'plano-tarjeta-preparando' : 'plano-tarjeta-sin-vista'} className={`absolute inset-0 flex items-center justify-center text-[13px] font-semibold text-on-surface-variant ${preparing ? 'gap-2' : 'flex-col gap-1.5'}`}>
      {preparing ? <span aria-hidden className="cad-shimmer absolute inset-0 motion-safe:animate-[cad-shim_1.5s_linear_infinite]" /> : null}
      {preparing ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <File size={28} strokeWidth={1.6} aria-hidden />}
      <span className="relative">{cadPreviewTextOf(state.state)}</span>
    </span>
  );
}

/** A document with a folded corner and the file's type inside, as WhatsApp's. */
function DocGlyph({ extension, inks, testId }: { extension: string; inks: Inks; testId: string }) {
  return (
    <span aria-hidden className={`relative block h-10 w-[34px] shrink-0 ${inks.glyph}`}>
      <svg viewBox="0 0 34 40" className="absolute inset-0 h-full w-full fill-current">
        <path d="M6 0h16l12 12v22a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z" fillOpacity={inks.sheet} />
        <path d="M22 0v8a4 4 0 0 0 4 4h8z" fillOpacity={inks.fold} />
      </svg>
      <b data-testid={`plano-tarjeta-extension-${testId}`} className={`absolute inset-x-0 bottom-[7px] text-center text-[9px] font-extrabold tracking-wide ${inks.muted}`}>{extension.toUpperCase()}</b>
    </span>
  );
}

function MoreMenu({ testId, actions, inks, open, onOpenChange }: { testId: string; actions: CadCardAction[]; inks: Inks; open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <MenuRoot open={open} onOpenChange={onOpenChange}>
      <DropdownMenu.Trigger asChild>
        <button type="button" data-testid={`plano-tarjeta-mas-${testId}`} aria-label={CAD_CARD_TEXT.more} className={`grid h-11 w-9 shrink-0 place-items-center rounded-xl transition-[opacity,background-color,transform] duration-150 active:scale-90 ${inks.muted} ${inks.hover} ${REVEAL}`}>
          <ChevronDown size={18} aria-hidden />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className={`${MENU_PANEL} min-w-[240px]`}>
          {actions.map((action) => (
            <DropdownMenu.Item key={action.id} data-testid={`plano-tarjeta-${action.id}`} onSelect={action.onSelect} className={`${MENU_ROW} [&>svg]:text-on-surface-variant`}>
              {action.icon}
              {action.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </MenuRoot>
  );
}

function Actions({ testId, inks, pdf, onView }: { testId: string; inks: Inks; pdf: CadCardPdf | null; onView: () => void }) {
  const button = `flex h-[46px] min-w-0 flex-1 items-center justify-center gap-[7px] whitespace-nowrap px-2 text-[14px] font-semibold transition-colors duration-150 [&>svg]:opacity-85 ${inks.hover}`;
  return (
    <div data-testid={`plano-tarjeta-acciones-${testId}`} className={`-mx-1 mt-0.5 flex border-t ${inks.hairline}`}>
      <button type="button" data-testid={`plano-tarjeta-ver-${testId}`} onClick={onView} className={`${button} ${inks.action}`}>
        <Eye size={17} className="shrink-0" aria-hidden />
        <span className="truncate">{CAD_CARD_TEXT.view}</span>
      </button>
      {pdf ? (
        <button type="button" data-testid={`plano-tarjeta-pdf-${testId}`} aria-busy={pdf.busy} disabled={pdf.busy} onClick={pdf.onPress} className={`${button} border-l ${inks.hairline} ${inks.text} disabled:cursor-default`}>
          {pdf.busy ? <Loader2 size={16} className="shrink-0 animate-spin" aria-hidden /> : <FileText size={17} className="shrink-0" aria-hidden />}
          <span className="truncate">{pdf.label}</span>
        </button>
      ) : null}
    </div>
  );
}

type CardProps = { testId: string; name: string; extension: string; sizeBytes?: number; thumbPath: string | null; jwt: string; pdf: CadCardPdf | null; actions: CadCardAction[]; onView: () => void; /** In my own bubble: its ink, not someone else's. */ mine?: boolean; /** The message's time and ticks, in the file's row; with it the card reaches the bubble's foot. */ time?: ReactNode };

export function CadFileCardWeb(props: CardProps) {
  const inks = INKS[props.mine ? 'mine' : 'other'];
  const card = useRef<HTMLDivElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const state = useCadThumbWeb(props.thumbPath, props.jwt, card);
  const version = state.state === 'ready' ? state.thumb.version : state.state === 'none' ? state.version : null;
  const onContextMenu = TRIGGERS.contextMenu && props.actions.length ? (event: MouseEvent) => (event.preventDefault(), setMenuOpen(true)) : undefined;
  return (
    <div ref={card} data-testid={`plano-tarjeta-${props.testId}`} onContextMenu={onContextMenu} className={`group/cad -mx-2 w-[min(360px,calc(100vw-88px))] max-w-[calc(100%+16px)] ${props.time ? '-mb-1.5' : 'mb-1'}`}>
      <button type="button" data-testid={`plano-tarjeta-abrir-${props.testId}`} aria-label={`${CAD_CARD_TEXT.view} ${props.name}`} onClick={props.onView} className="group relative isolate block aspect-[16/10] w-full cursor-zoom-in overflow-hidden rounded-2xl bg-surface-variant after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_theme(colors.outline/15%)] active:brightness-95">
        <Preview state={state} />
      </button>
      <div data-testid={`plano-tarjeta-fila-${props.testId}`} className="flex min-h-[56px] items-center gap-2.5 pb-1.5 pl-2 pr-0.5 pt-2">
        <DocGlyph extension={props.extension} inks={inks} testId={props.testId} />
        <span className="min-w-0 flex-1">
          <b className={`block truncate text-[14px] font-semibold leading-[19px] ${inks.text}`}>{props.name}</b>
          <small className={`mt-px flex items-center gap-2 text-[12px] leading-[17px] ${inks.muted}`}>
            <span data-testid={`plano-tarjeta-meta-${props.testId}`} className="min-w-0 flex-1 truncate">{cadCardMeta(props.sizeBytes, version)}</span>
            {props.time ? <span className="flex shrink-0 [&>*]:!float-none [&>*]:!m-0">{props.time}</span> : null}
          </small>
        </span>
        {props.actions.length ? <MoreMenu testId={props.testId} actions={props.actions} inks={inks} open={menuOpen} onOpenChange={setMenuOpen} /> : null}
      </div>
      <Actions testId={props.testId} inks={inks} pdf={props.pdf} onView={props.onView} />
    </div>
  );
}
