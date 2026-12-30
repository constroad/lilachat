import { useRef, type ReactNode } from 'react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import { DraftingCompass, Eye, FileText, Info, Loader2, MoreHorizontal } from 'lucide-react';
import { CAD_CARD_TEXT, cadCardMeta, type CadThumbState } from '@lilachat/shared';
import { MenuRoot } from '../../ui/MenuRoot';
import { MENU_PANEL, MENU_ROW } from '../../ui/menuStyle';
import { useDarkClass } from '../../ui/useDarkClass';
import { useCadThumbWeb } from './useCadThumbWeb';

/**
 * A DWG or DXF in a chat or in the WhatsApp tab (José 29/12, prototype `cad-card`: «se ve feo… con imagen rota»): a
 * 16:10 picture of the real plan, the file's line with its AutoCAD, «Ver plano», the PDF button and «⋯». At most
 * 360 px wide; on a phone «Ver plano» takes the whole row.
 */
export type CadCardAction = { id: string; label: string; icon: ReactNode; onSelect: () => void };
export type CadCardPdf = { label: string; busy: boolean; note?: string; onPress: () => void };

/**
 * The bubble's inks, as the APK's card (`CadFileCard.tsx › INKS`, One UI, José 30/12): in my bubble (graphite in light,
 * white in dark) the soft buttons and the file's tile take my bubble's ink; the accent tile only reads on someone else's.
 */
const INKS = {
  mine: { soft: 'bg-on-burbuja-propia/15 text-on-burbuja-propia', tile: 'bg-on-burbuja-propia/15 text-on-burbuja-propia' },
  other: { soft: 'bg-on-burbuja-ajena/[0.08] text-on-burbuja-ajena', tile: 'bg-primary/10 text-primary' },
} as const;

const BUTTON = 'flex h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[14px] font-semibold transition-transform duration-150 active:scale-[.96]';

function Preview({ state, extension }: { state: CadThumbState; extension: string }) {
  const dark = useDarkClass();
  const badge = <span className="absolute bottom-2 left-2 rounded-md bg-black/70 px-1.5 py-0.5 text-[11px] font-bold tracking-wide text-white">{extension.toUpperCase()}</span>;
  if (state.state === 'loading') {
    return (
      <span data-testid="plano-tarjeta-preparando" className="absolute inset-0 grid animate-pulse place-items-center bg-surface-variant text-[13px] font-medium text-on-surface-variant">{CAD_CARD_TEXT.preparing}</span>
    );
  }
  if (state.state === 'none') {
    return (
      <span data-testid="plano-tarjeta-sin-vista" className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-surface-variant text-[13px] text-on-surface-variant">
        <DraftingCompass size={36} strokeWidth={1.5} aria-hidden />
        {CAD_CARD_TEXT.none}
        {badge}
      </span>
    );
  }
  const picture = (dark ? state.thumb.dark : state.thumb.light) ?? state.thumb.dark ?? state.thumb.light ?? '';
  return (
    <>
      <img data-testid="plano-tarjeta-vista" src={picture} alt="" className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]" />
      {badge}
      <span className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-full bg-primary px-2.5 py-1.5 text-[13px] font-semibold text-on-primary transition-[opacity,transform] duration-300 [@media(hover:hover)]:translate-y-1.5 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100">
        <Eye size={15} aria-hidden />
        {CAD_CARD_TEXT.view}
      </span>
    </>
  );
}

function MoreMenu({ testId, actions, ink }: { testId: string; actions: CadCardAction[]; ink: string }) {
  return (
    <MenuRoot>
      <DropdownMenu.Trigger asChild>
        <button type="button" data-testid={`plano-tarjeta-mas-${testId}`} aria-label={CAD_CARD_TEXT.more} className={`${BUTTON} w-10 shrink-0 px-0 ${ink}`}>
          <MoreHorizontal size={18} />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} className={`${MENU_PANEL} min-w-[230px]`}>
          {actions.map((action) => (
            <DropdownMenu.Item key={action.id} data-testid={`plano-tarjeta-${action.id}`} onSelect={action.onSelect} className={MENU_ROW}>
              {action.icon}
              {action.label}
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </MenuRoot>
  );
}

export function CadFileCardWeb(props: { testId: string; name: string; extension: string; sizeBytes?: number; thumbPath: string | null; jwt: string; pdf: CadCardPdf | null; actions: CadCardAction[]; onView: () => void; /** In my own bubble: its ink, not someone else's. */ mine?: boolean }) {
  const inks = INKS[props.mine ? 'mine' : 'other'];
  const card = useRef<HTMLDivElement>(null);
  const state = useCadThumbWeb(props.thumbPath, props.jwt, card);
  const version = state.state === 'ready' ? state.thumb.version : state.state === 'none' ? state.version : null;
  return (
    <div ref={card} data-testid={`plano-tarjeta-${props.testId}`} className="-mx-1 mb-1 w-[min(360px,calc(100vw-96px))] max-w-full">
      <button type="button" data-testid={`plano-tarjeta-abrir-${props.testId}`} aria-label={`${CAD_CARD_TEXT.view} ${props.name}`} onClick={props.onView} className="group relative block aspect-[16/10] w-full overflow-hidden rounded-xl border border-outline/15 bg-surface-variant">
        <Preview state={state} extension={props.extension} />
      </button>
      <div className="flex items-center gap-2.5 px-1 pb-1.5 pt-2.5">
        <span data-testid={`plano-tarjeta-extension-${props.testId}`} className={`grid h-[38px] w-[38px] shrink-0 place-items-center rounded-[10px] text-[11px] font-extrabold ${inks.tile}`}>{props.extension.toUpperCase()}</span>
        <span className="min-w-0">
          <b className="block truncate text-[14px] font-semibold leading-tight">{props.name}</b>
          <small data-testid={`plano-tarjeta-meta-${props.testId}`} className="block truncate text-[12px] opacity-70">{cadCardMeta(props.sizeBytes, version)}</small>
        </span>
      </div>
      <div className="flex gap-1.5 max-[479px]:flex-wrap">
        <button type="button" data-testid={`plano-tarjeta-ver-${props.testId}`} onClick={props.onView} className={`${BUTTON} flex-1 bg-primary text-on-primary max-[479px]:basis-full`}>
          <Eye size={17} aria-hidden />
          {CAD_CARD_TEXT.view}
        </button>
        {props.pdf ? (
          <button type="button" data-testid={`plano-tarjeta-pdf-${props.testId}`} disabled={props.pdf.busy} onClick={props.pdf.onPress} className={`${BUTTON} flex-1 ${inks.soft} disabled:opacity-70`}>
            {props.pdf.busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <FileText size={16} aria-hidden />}
            {props.pdf.busy ? CAD_CARD_TEXT.converting : props.pdf.label}
          </button>
        ) : null}
        {props.actions.length ? <MoreMenu testId={props.testId} actions={props.actions} ink={inks.soft} /> : null}
      </div>
      {props.pdf?.note ? (
        <p className="mt-2 flex items-start gap-1.5 px-1 text-[12px] opacity-70">
          <Info size={14} className="mt-px shrink-0" aria-hidden />
          {props.pdf.note}
        </p>
      ) : null}
    </div>
  );
}
