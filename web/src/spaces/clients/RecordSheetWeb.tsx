import { useEffect, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Box, ChevronRight, ExternalLink, FileText, Image as ImageIcon, Link2, Loader2, Play, ReceiptText, Truck, X, type LucideIcon } from 'lucide-react';
import { mimeOf, papersHeldOf, PREVIEW_ASKING, recordBlockDelay, sheetColumnsOf, sheetDocumentsOf, type DetailSheet, type PaperKind, type SheetFact, type SheetMedia, type SheetPaper, type ViewableFile } from '@lilachat/shared';
import { useBackCloses } from '../../pwa/useBackCloses';
import { DETAIL_TONE } from './tones';
import { DriverCardWeb } from './DriverCardWeb';

/** A report with no PDF stored: asked to Portal on click (agentes 30/10); ready, its link replaces the button. */
export type PdfOnDemandWeb = { asking: boolean; message: string | null; readyUrl: string | null; onAsk: () => void };

/**
 * A PDF button's icon and text (José 20/11: «Pidiendo el PDF…» went out of the button): asking,
 * a spinner and the short `PREVIEW_ASKING`; the text truncates before it ever overflows.
 */
export function PdfLabel({ asking, label }: { asking: boolean; label: string }) {
  return (
    <>
      {asking ? <Loader2 size={16} className="shrink-0 animate-spin" /> : <FileText size={16} className="shrink-0" />}
      <span className="truncate">{asking ? PREVIEW_ASKING : label}</span>
    </>
  );
}

/** Opens a file in Lilachat's viewer; `siblings` swipe in the gallery. */
export type OpenSheetFile = (file: ViewableFile, siblings?: readonly ViewableFile[]) => void;
/** A button of the place that opened the sheet, like an order's «Crear enlace del pedido» (José 31/10). */
export type SheetAction = { label: string; onPress: () => void };

/** The prototype's stagger (José 23/12, prototype Planta): each block rises 45 ms after the one before. */
const riseDelay = (index: number) => ({ animationDelay: `${recordBlockDelay(index)}ms` });
const ROW = 'flex min-h-[64px] w-full items-center gap-3 px-4 py-2.5 text-left';
const GROUP = 'overflow-hidden rounded-[26px] bg-surface [&>*+*]:border-t [&>*+*]:border-outline/15';
const ICON = 'grid h-10 w-10 shrink-0 place-items-center rounded-full';
const PAPER_ICON: Record<PaperKind, LucideIcon> = { vale: ReceiptText, guia: Truck, cubicaje: Box, file: FileText };

/** A section's caption over its group (prototype `.cap`): its title and, at the right, its one action. */
function Caption({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-1.5">
      <h3 className="min-w-0 truncate text-[13px] font-extrabold text-on-surface-variant">{title}</h3>
      {action}
    </div>
  );
}

function PaperRow({ paper, testId, onOpen }: { paper: SheetPaper; testId: string; onOpen: (paper: SheetPaper) => void }) {
  const Icon = paper.chip === 'Foto' && paper.kind === 'file' ? ImageIcon : PAPER_ICON[paper.kind];
  const text = (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[15px] font-bold">{paper.title}</span>
      {paper.line ? <span className="block truncate text-[12.5px] text-on-surface-variant">{paper.line}</span> : null}
    </span>
  );
  if (!paper.file) {
    // A paper Portal does not have yet: its row says so and opens nothing (prototype `.it.miss`).
    return (
      <div data-testid={testId} className={ROW}>
        <span aria-hidden className={`${ICON} bg-surface-variant text-on-surface-variant`}><Icon size={20} /></span>
        {text}
        <span className="shrink-0 rounded-full bg-warning/10 px-2.5 py-0.5 text-[11px] font-extrabold text-warning">Falta</span>
      </div>
    );
  }
  return (
    <button type="button" data-testid={testId} onClick={() => onOpen(paper)} className={`${ROW} transition-colors hover:bg-primary/5`}>
      <span aria-hidden className={`${ICON} bg-primary/10 text-primary`}><Icon size={20} /></span>
      {text}
      {paper.chip ? <span className="shrink-0 rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-extrabold text-primary">{paper.chip}</span> : null}
      <ChevronRight size={20} className="shrink-0 text-on-surface-variant" />
    </button>
  );
}

/** «Ver cubicaje» unfolded (prototype `.cub`): the volume, the hopper and each measure as tiles. */
function CubicageTiles({ facts }: { facts: SheetFact[] }) {
  return (
    <div data-testid="cubicaje-ficha" className="obrix-rise grid grid-cols-3 gap-2 px-4 pb-3.5 pt-1">
      {facts.map((fact) => (
        <div key={fact.label} className="min-w-0 rounded-[14px] bg-surface-variant px-2.5 py-2">
          <small className="block truncate text-[11px] font-bold text-on-surface-variant">{fact.label}</small>
          <b className="block truncate text-[15px] tabular-nums">{fact.value}</b>
        </div>
      ))}
    </div>
  );
}

function AskPdf({ pdf }: { pdf: PdfOnDemandWeb }) {
  const icon = <span aria-hidden className={`${ICON} bg-primary/10 text-primary`}><FileText size={20} /></span>;
  if (pdf.readyUrl) return <a href={pdf.readyUrl} target="_blank" rel="noreferrer" data-testid="abrir-pdf-ficha" className={`${ROW} hover:bg-primary/5`}>{icon}<span className="flex-1 text-[15px] font-bold">Abrir el PDF</span><ChevronRight size={20} className="text-on-surface-variant" /></a>;
  return (
    <div>
      <button type="button" data-testid="pedir-pdf-ficha" disabled={pdf.asking} onClick={pdf.onAsk} className={`${ROW} hover:bg-primary/5 disabled:opacity-70`}>
        {icon}
        <span className="flex min-w-0 flex-1 items-center gap-2 text-[15px] font-bold"><PdfLabel asking={pdf.asking} label="Ver el PDF" /></span>
      </button>
      {pdf.message ? <p data-testid="pdf-ficha-fallo" role="alert" className="px-4 pb-3 text-sm text-error">{pdf.message}</p> : null}
    </div>
  );
}

/** «Documentos · 2 de 3»: the unit's papers, an order's guides or a report's PDF, each a row (prototype `.grp`). */
function Documents({ sheet, pdf, onOpen }: { sheet: DetailSheet; pdf?: PdfOnDemandWeb; onOpen: (paper: SheetPaper) => void }) {
  const [cubicageOpen, setCubicageOpen] = useState(false);
  const documents = sheetDocumentsOf(sheet);
  const asks = Boolean(sheet.pdfOnDemand && pdf);
  if (!documents.length && !asks) return null;
  const title = sheet.papers.length ? `Documentos · ${papersHeldOf(sheet)} de ${sheet.papers.length}` : 'Documentos';
  const toggle = sheet.cubicage ? <button type="button" data-testid="ver-cubicaje" onClick={() => setCubicageOpen((open) => !open)} className="shrink-0 text-[13px] font-bold text-primary hover:underline">{cubicageOpen ? 'Ocultar cubicaje' : 'Ver cubicaje'}</button> : undefined;
  const files = documents.filter((paper) => paper.kind === 'file');
  return (
    <section data-testid="ficha-documentos">
      <Caption title={title} action={toggle} />
      <div className={GROUP}>
        {documents.map((paper) => {
          const at = files.indexOf(paper);
          const testId = paper.kind !== 'file' ? `papel-${paper.kind}` : at ? `ver-archivo-ficha-${at}` : 'ver-archivo-ficha';
          return (
            <div key={`${paper.kind}-${paper.file?.url ?? paper.title}`}>
              <PaperRow paper={paper} testId={testId} onOpen={onOpen} />
              {paper.kind === 'cubicaje' && cubicageOpen && sheet.cubicage ? <CubicageTiles facts={sheet.cubicage} /> : null}
            </div>
          );
        })}
        {asks && pdf ? <AskPdf pdf={pdf} /> : null}
      </div>
    </section>
  );
}

/** A photo or video of the gallery, the first one twice as big (prototype `.gal`). */
function GalleryTile({ one, index, onOpen }: { one: SheetMedia; index: number; onOpen: () => void }) {
  const video = mimeOf(one).startsWith('video/');
  const preview = video ? one.thumbUrl : (one.thumbUrl ?? one.url);
  return (
    <button type="button" data-testid={`media-ficha-${index}`} aria-label={one.name} onClick={onOpen} className={`relative aspect-square overflow-hidden rounded-[18px] bg-surface-variant transition-transform active:scale-[0.96] ${index === 0 ? 'col-span-2 row-span-2' : ''}`}>
      {preview ? <img src={preview} alt="" loading="lazy" decoding="async" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 grid place-items-center text-on-surface-variant">{video ? null : <ImageIcon size={22} />}</span>}
      {video ? <span className="absolute inset-0 grid place-items-center bg-black/25 text-white"><Play size={index === 0 ? 30 : 20} fill="currentColor" /></span> : null}
    </button>
  );
}

function Gallery({ media, onOpenFile }: { media: SheetMedia[]; onOpenFile: OpenSheetFile }) {
  return (
    <section data-testid="ficha-fotos">
      <Caption title={`Fotos y videos · ${media.length}`} action={<button type="button" data-testid="ver-todo-ficha" onClick={() => onOpenFile(media[0]!, media)} className="shrink-0 text-[13px] font-bold text-primary hover:underline">Ver todo</button>} />
      <div className="grid grid-cols-3 gap-1.5 rounded-[26px] bg-surface p-2">
        {media.map((one, index) => <GalleryTile key={one.url} one={one} index={index} onOpen={() => onOpenFile(one, media)} />)}
      </div>
    </section>
  );
}

function Facts({ facts }: { facts: SheetFact[] }) {
  return (
    <section data-testid="ficha-datos">
      <Caption title="Datos" />
      <dl className={GROUP}>
        {facts.map((fact) => <div key={fact.label} className="flex justify-between gap-3 px-4 py-3.5 text-[14.5px]"><dt className="shrink-0 text-on-surface-variant">{fact.label}</dt><dd className="min-w-0 break-words text-right font-bold">{fact.value}</dd></div>)}
      </dl>
    </section>
  );
}

function Related({ sheet, onOpenRelated }: { sheet: DetailSheet; onOpenRelated?: (id: string) => void }) {
  return (
    <section>
      <Caption title="Despachos de este pedido" />
      <ul className={GROUP}>
        {sheet.related.map((row) => (
          <li key={row.id}>
            <button type="button" data-testid={`relacionado-${row.id}`} onClick={() => onOpenRelated?.(row.id)} className={`${ROW} hover:bg-primary/5`}>
              <span className="min-w-0 flex-1"><span className="block truncate font-mono text-[14px] font-bold">{row.title}</span>{row.line ? <span className="block truncate text-[12.5px] text-on-surface-variant">{row.line}</span> : null}</span>
              <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${DETAIL_TONE[row.status.tone]}`}>{row.status.label}</span>
              <ChevronRight size={18} className="shrink-0 text-on-surface-variant" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Items({ sheet }: { sheet: DetailSheet }) {
  return (
    <section>
      <Caption title="Partidas" />
      <ul className={GROUP}>
        {sheet.items.map((item, index) => <li key={`${item.name}-${index}`} className="flex items-start gap-3 px-4 py-3"><div className="min-w-0 flex-1"><p className="text-sm font-bold">{item.name}</p>{item.line ? <p className="text-[12.5px] text-on-surface-variant">{item.line}</p> : null}</div>{item.total ? <span className="shrink-0 text-sm font-bold tabular-nums">{item.total}</span> : null}</li>)}
      </ul>
    </section>
  );
}

/** «Salió 02:06 —— Llegó 04:01» and the state (prototype `.tl`); a record without times shows its state alone. */
function Timeline({ sheet }: { sheet: DetailSheet }) {
  const stop = (label: string, hour: string) => <span className="flex items-center gap-1.5 text-[13px] font-bold text-on-surface-variant"><span aria-hidden className="h-2.5 w-2.5 rounded-full bg-en-linea" />{label} <b className="tabular-nums text-on-surface">{hour}</b></span>;
  const { left, arrived } = sheet.timeline ?? {};
  return (
    <div data-testid="ficha-tiempos" className="flex flex-wrap items-center gap-2 px-1.5 pb-3">
      {left ? stop('Salió', left) : null}
      {left && arrived ? <span aria-hidden className="h-0.5 min-w-5 flex-1 rounded-full bg-outline/20" /> : null}
      {arrived ? stop('Llegó', arrived) : null}
      <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wide ${DETAIL_TONE[sheet.status.tone]}`}>{sheet.status.label}</span>
    </div>
  );
}

function Head({ sheet, onClose }: { sheet: DetailSheet; onClose: () => void }) {
  return (
    <div data-testid="ficha-cabecera" className="flex shrink-0 items-start gap-2.5 px-[18px] pb-1.5 pt-3.5">
      <div className="min-w-0 flex-1">
        {sheet.kicker ? <p className="truncate text-[12px] font-extrabold tracking-[0.1em] text-primary">{sheet.kicker}</p> : null}
        <h2 className={`mt-0.5 break-words font-extrabold leading-tight ${sheet.kicker ? 'font-mono text-[26px] tracking-[-0.01em]' : 'text-[22px]'}`}>{sheet.title}</h2>
      </div>
      <button type="button" data-testid="cerrar-ficha" aria-label="Cerrar" onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface hover:bg-surface-variant"><X size={20} /></button>
    </div>
  );
}

/** Two columns from `sm` (prototype `.dcols`): the papers and facts at the left, the photos at the right. */
const SPOT = { main: 'sm:col-start-1', side: 'sm:col-start-2 sm:row-span-2 sm:row-start-1' } as const;

/**
 * An order, dispatch, report or quote inside Obrix (José 30/10: sending him to Portal for every detail was not
 * useful), in One UI as the prototype Planta draws it (José 23/12): a sheet that comes up on a phone, a centered
 * dialog with the papers and facts beside the photos from `sm`, a side panel like the thread's from `xl` with the
 * list behind it undimmed. Its papers open in Obrix's viewer; the certificate, Portal's page, in a new tab.
 */
export function RecordSheetWeb({ sheet, onClose, pdf, onOpenFile, onOpenRelated, action }: { sheet: DetailSheet; onClose: () => void; pdf?: PdfOnDemandWeb; onOpenFile: OpenSheetFile; /** An order's dispatch clicked: its sheet opens on top (José 01/11). */ onOpenRelated?: (id: string) => void; action?: SheetAction }) {
  useBackCloses(true, onClose);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const two = sheetColumnsOf(sheet) === 2;
  const open = (paper: SheetPaper) => {
    if (!paper.file) return;
    if (paper.opens === 'browser') window.open(paper.file.url, '_blank', 'noopener');
    else onOpenFile(paper.file);
  };
  const hasSide = sheet.media.length + sheet.items.length + sheet.related.length > 0;
  const blocks: { spot: keyof typeof SPOT; node: ReactNode }[] = [
    // José 26/12 (pm-02): the driver goes after the times and before the papers, in the same column.
    { spot: 'main', node: <div className="flex flex-col gap-3.5">{sheet.driver ? <DriverCardWeb contact={sheet.driver} portalUrl={sheet.url} /> : null}<Documents sheet={sheet} pdf={pdf} onOpen={open} /></div> },
    ...(hasSide ? [{ spot: 'side' as const, node: <div className="flex flex-col gap-3.5">{sheet.media.length ? <Gallery media={sheet.media} onOpenFile={onOpenFile} /> : null}{sheet.items.length ? <Items sheet={sheet} /> : null}{sheet.related.length ? <Related sheet={sheet} onOpenRelated={onOpenRelated} /> : null}</div> }] : []),
    { spot: 'main', node: <div className="flex flex-col gap-3.5">{sheet.facts.length ? <Facts facts={sheet.facts} /> : null}{sheet.note ? <p data-testid="nota-ficha" className="px-2 text-sm text-on-surface-variant">{sheet.note}</p> : null}</div> },
  ];
  return createPortal(
    <div className="fixed inset-0 z-30 flex items-end sm:items-center sm:justify-center sm:p-4 xl:block xl:p-0">
      <div aria-hidden data-testid="ficha-fondo" onClick={onClose} className="obrix-record-scrim absolute inset-0 bg-black/40 xl:bg-transparent" />
      <div role="dialog" aria-label={sheet.title} data-columns={two ? 2 : 1} className={`obrix-record-panel relative flex h-[92%] w-full flex-col overflow-hidden rounded-t-[28px] bg-background text-on-surface shadow-2xl sm:h-auto sm:max-h-[88%] sm:rounded-[30px] xl:absolute xl:inset-y-0 xl:right-0 xl:h-full xl:max-h-none xl:w-[460px] xl:max-w-none xl:rounded-none xl:border-l xl:border-outline/15 ${two ? 'sm:max-w-[800px]' : 'sm:max-w-[560px]'}`}>
        <span aria-hidden className="mx-auto mt-2.5 block h-1 w-10 shrink-0 rounded-full bg-outline/30 sm:hidden" />
        <Head sheet={sheet} onClose={onClose} />
        <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-6 pt-1">
          <div className="obrix-rise" style={riseDelay(0)}><Timeline sheet={sheet} /></div>
          <div data-testid="ficha-registro" className={`flex flex-col gap-3.5 ${two ? 'sm:grid sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] sm:items-start xl:flex xl:items-stretch' : ''}`}>
            {blocks.map((block, index) => <div key={index} className={`obrix-rise min-w-0 ${two ? SPOT[block.spot] : ''}`} style={riseDelay(index + 1)}>{block.node}</div>)}
          </div>
          {action || sheet.url ? (
            <div className="obrix-rise mt-4 flex flex-col items-stretch gap-2 px-1" style={riseDelay(blocks.length + 1)}>
              {action ? <button type="button" data-testid="accion-ficha" onClick={action.onPress} className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-on-surface px-5 text-[15px] font-extrabold text-surface"><Link2 size={18} /> {action.label}</button> : null}
              {sheet.url ? <a href={sheet.url} target="_blank" rel="noreferrer" data-testid="ficha-en-portal" className="inline-flex min-h-[44px] items-center justify-center gap-1.5 text-[13px] font-semibold text-on-surface-variant hover:underline"><ExternalLink size={14} /> Abrir en el Portal</a> : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
