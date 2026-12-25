import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown, FileText, ImageOff } from 'lucide-react';
import { duracionDeVoz, whatsappFileTag, type WhatsappChoice } from '@lilachat/shared';
import { useDismiss } from '../../../ui/useDismiss';
import type { MensajeEnPantalla } from '../../../chat/types';
import { WhatsappIcon } from './WhatsappIcon';

/**
 * The pieces the client's WhatsApp banner, pill and tab are drawn with (José 23/12, prototype `.th`, `.gchip`,
 * `.sheet .opt`, `.bwrap`): a thumbnail of a chat's photo, video or document, the group chip with its chooser, and the height
 * that opens and closes. They only draw.
 */
/** The «WhatsApp green» filled button (prototype `.bsi`): the online token, its ink dark in dark mode. */
export const WA_FILLED = 'bg-en-linea text-on-avatar dark:text-background';

/** The same picture the bubble draws (`PictureInBubble`): the thumbnail, else the photo itself; a video without one is dark. */
/** Only what a thumbnail draws: a bot photo that went has no chat message of its own (José 25/12). */
export type ThumbMessage = Pick<MensajeEnPantalla, 'kind' | 'media'>;

export function thumbOf(message: ThumbMessage | undefined): string | null {
  const media = message?.media;
  if (!media) return null;
  return media.thumbUrl || (media.mime?.startsWith('image/') ? (media.url ?? null) : null);
}

type ThumbProps = { message: ThumbMessage | undefined; /** What it is when the chat has not loaded it. */ kind?: string; className: string; /** The banner's: a check that toggles. */ picked?: boolean; onToggle?: () => void; testId?: string; label?: string };

/** A document without a page to show: its icon over its type. */
const FileTile = ({ tag }: { tag: string }) => (
  <span className="flex h-full w-full flex-col items-center justify-center gap-0.5 bg-primary/10 text-primary">
    <FileText size={18} aria-hidden />
    <span className="max-w-full truncate px-0.5 text-[9.5px] font-extrabold leading-none">{tag}</span>
  </span>
);
const BADGE = 'absolute bottom-1 left-1 rounded-md bg-black/60 px-1.5 text-[10.5px] font-extrabold text-white';

export function WhatsappThumb({ message, kind, className, picked, onToggle, testId, label }: ThumbProps) {
  const source = thumbOf(message);
  const shown = message?.kind ?? kind;
  const video = shown === 'video';
  const tag = shown === 'file' ? whatsappFileTag(message?.media) : null;
  const off = picked === false;
  const body = (
    <>
      {source ? <img src={source} alt="" loading="lazy" className="h-full w-full object-cover" /> : tag ? <FileTile tag={tag} /> : <span className="grid h-full w-full place-items-center bg-on-surface/80 text-surface">{video ? null : <ImageOff size={16} aria-hidden />}</span>}
      {source && tag ? <span className={BADGE}>{tag}</span> : null}
      {video ? <span className={BADGE}>{message?.media?.durationMs ? duracionDeVoz(message.media.durationMs) : 'Video'}</span> : null}
      {picked !== undefined ? (
        <span className={`absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full border-2 border-white transition-colors ${off ? 'bg-black/40' : WA_FILLED}`}>
          <Check size={11} strokeWidth={3.4} aria-hidden className={off ? 'opacity-0' : ''} />
        </span>
      ) : null}
    </>
  );
  const frame = `wa-thumb relative block shrink-0 overflow-hidden bg-on-surface/10 ${className} ${off ? 'scale-[0.92] opacity-40' : ''}`;
  if (!onToggle) return <span data-testid={testId} className={frame}>{body}</span>;
  return (
    <button type="button" data-testid={testId} aria-pressed={!off} aria-label={label} onClick={onToggle} className={`${frame} focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}>
      {body}
    </button>
  );
}

type ChooserProps = { choices: readonly WhatsappChoice[]; choice: WhatsappChoice; onChange: (key: string) => void; testId: string; /** The tab's composer: a short chip, not the full width. */ compact?: boolean };

/** The group as a chip; with two or more groups it opens the list «¿A qué grupo?» above it (the web's sheet). */
export function GroupChooser({ choices, choice, onChange, testId, compact = false }: ChooserProps) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  useDismiss(open, box, () => setOpen(false));
  const many = choices.length > 1;
  const chip = `flex items-center gap-1.5 rounded-full bg-on-surface/5 text-left font-bold text-on-surface ${compact ? 'h-7 max-w-[220px] px-2.5 text-[12.5px]' : 'h-9 w-full px-3 text-[13px]'}`;
  const inside = (
    <>
      <WhatsappIcon size={16} className="shrink-0 text-en-linea" />
      <span className="min-w-0 flex-1 truncate">{choice.group.name}</span>
      {many ? <ChevronDown size={16} aria-hidden className="shrink-0 text-on-surface-variant" /> : null}
    </>
  );
  if (!many) return <span data-testid={testId} className={chip}>{inside}</span>;
  return (
    <div ref={box} className={`relative ${compact ? 'min-w-0' : 'w-full'}`}>
      <button type="button" data-testid={testId} aria-haspopup="listbox" aria-expanded={open} aria-label={`Grupo de WhatsApp: ${choice.group.name}`} onClick={() => setOpen((was) => !was)} className={`${chip} hover:bg-on-surface/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary`}>
        {inside}
      </button>
      {open ? (
        <div role="listbox" aria-label="¿A qué grupo?" className="obrix-card-pop absolute bottom-full left-0 z-30 mb-2 w-[min(320px,calc(100vw-2rem))] rounded-[22px] border border-outline/15 bg-sheet p-2 shadow-lg">
          <p className="px-2 pb-2 pt-1 text-[15px] font-bold text-on-surface">¿A qué grupo?</p>
          {choices.map((one) => {
            const on = one.key === choice.key;
            return (
              <button key={one.key} type="button" role="option" aria-selected={on} data-testid={`${testId}-${one.key}`} onClick={() => { onChange(one.key); setOpen(false); }} className="mb-1 flex w-full items-center gap-3 rounded-[18px] bg-surface px-3 py-2.5 text-left last:mb-0 hover:bg-on-surface/5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-en-linea/15 text-en-linea"><WhatsappIcon size={18} /></span>
                <span className="min-w-0 flex-1">
                  <b className="block truncate text-[14.5px] text-on-surface">{one.group.name}</b>
                  <small className="block truncate text-[12.5px] text-on-surface-variant">{one.label}</small>
                </span>
                <span className={`grid h-[22px] w-[22px] shrink-0 place-items-center rounded-full border-2 ${on ? `border-en-linea ${WA_FILLED}` : 'border-on-surface-variant'}`}>{on ? <Check size={12} strokeWidth={3.4} aria-hidden /> : null}</span>
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

const CLOSE_MS = 400;

/** Opens its height from the composer and closes it the same way (prototype `.bwrap`), keeping the last look while it closes. */
export function OpensFromComposer({ open, children }: { open: boolean; children: ReactNode }) {
  const last = useRef<ReactNode>(children);
  if (open) last.current = children;
  const [present, setPresent] = useState(open);
  const [grown, setGrown] = useState(open);
  useEffect(() => {
    if (open) {
      setPresent(true);
      const frame = requestAnimationFrame(() => setGrown(true));
      return () => cancelAnimationFrame(frame);
    }
    setGrown(false);
    const timer = setTimeout(() => setPresent(false), CLOSE_MS);
    return () => clearTimeout(timer);
  }, [open]);
  if (!open && !present) return null;
  return (
    <div className={`wa-collapse grid px-3 ${grown && open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
      <div className="min-h-0 overflow-hidden" {...(open ? {} : { inert: '', 'aria-hidden': true })}>
        {open ? children : last.current}
      </div>
    </div>
  );
}
