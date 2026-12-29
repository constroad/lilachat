import type { ReactNode } from 'react';
import { ArrowLeft, Contrast, Download, FileText, Layers, Loader2, Ruler, Scan, X } from 'lucide-react';
import { OFFICE_PDF_TEXT, type PlanDetail, type PlanHeader, type PlanMeasure } from '@lilachat/shared';

/**
 * The plan viewer's bar, tools and cards (José 29/12, prototype `visor-cad`): the bar with back, the name and its
 * line, «Solo lectura», «Convertir a PDF» and download; the floating pill (Ajustar, Capas, Medir, Fondo); the zoom
 * chip, the hint, the measure's result and the tapped element's card. Tokens only.
 */
const ICON_BUTTON = 'grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-surface-variant active:scale-95';
const SHADOW = 'shadow-[0_10px_30px_rgb(0_0_0/0.25)]';

export function PlanTopBar(props: { header: PlanHeader; converting: boolean; top: number; onClose: () => void; onConvert: () => void; onDownload: () => void }) {
  const { header } = props;
  return (
    <header className="z-[3] flex items-center gap-2 border-b border-surface-variant bg-surface px-2.5 pb-2" style={{ paddingTop: props.top + 8 }}>
      <button type="button" data-testid="plano-volver" aria-label="Volver al chat" onClick={props.onClose} className={ICON_BUTTON}>
        <ArrowLeft size={22} />
      </button>
      <div className="flex min-w-0 flex-1 flex-col leading-tight">
        <b data-testid="plano-nombre" className="truncate text-[16px] font-semibold">{header.name}</b>
        <span data-testid="plano-meta" className="truncate text-[13px] text-on-surface-variant">{header.meta}</span>
      </div>
      <span className="whitespace-nowrap rounded-full border border-surface-variant px-2.5 py-1 text-[13px] font-medium text-on-surface-variant max-[620px]:hidden">Solo lectura</span>
      <button
        type="button"
        data-testid="plano-convertir-pdf"
        aria-label={OFFICE_PDF_TEXT.action}
        disabled={props.converting}
        onClick={props.onConvert}
        className="flex h-10 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-4 font-semibold text-on-primary transition-[transform,filter] hover:brightness-110 active:scale-95 disabled:opacity-70 max-[620px]:w-11 max-[620px]:justify-center max-[620px]:px-0"
      >
        {props.converting ? <Loader2 size={20} className="animate-spin" aria-hidden /> : <FileText size={20} aria-hidden />}
        <span className="max-[620px]:hidden">{OFFICE_PDF_TEXT.action}</span>
      </button>
      <button type="button" data-testid="plano-descargar" aria-label="Descargar el original" onClick={props.onDownload} className={ICON_BUTTON}>
        <Download size={22} />
      </button>
    </header>
  );
}

export type PlanTool = 'layers' | 'measure';

function ToolButton(props: { testId: string; label: string; pressed?: boolean; onClick: () => void; children: ReactNode }) {
  const pressed = props.pressed === true;
  return (
    <button
      type="button"
      data-testid={props.testId}
      aria-pressed={props.pressed === undefined ? undefined : pressed}
      onClick={props.onClick}
      className={`flex h-14 min-w-16 flex-col items-center justify-center gap-0.5 rounded-full text-[12px] font-medium transition-[background-color,color,transform] duration-200 active:scale-95 ${pressed ? 'bg-primary/10 text-primary' : 'text-on-surface-variant'}`}
    >
      {props.children}
      {props.label}
    </button>
  );
}

export function PlanToolbar(props: { layersOpen: boolean; measuring: boolean; bottom: number; onFit: () => void; onLayers: () => void; onMeasure: () => void; onPaper: () => void }) {
  return (
    <nav aria-label="Herramientas del visor" className={`absolute left-1/2 z-[2] flex -translate-x-1/2 gap-1 rounded-full border border-surface-variant bg-surface p-1.5 ${SHADOW}`} style={{ bottom: props.bottom + 16 }}>
      <ToolButton testId="plano-ajustar" label="Ajustar" onClick={props.onFit}><Scan size={22} /></ToolButton>
      <ToolButton testId="plano-capas" label="Capas" pressed={props.layersOpen} onClick={props.onLayers}><Layers size={22} /></ToolButton>
      <ToolButton testId="plano-medir" label="Medir" pressed={props.measuring} onClick={props.onMeasure}><Ruler size={22} /></ToolButton>
      <ToolButton testId="plano-fondo" label="Fondo" onClick={props.onPaper}><Contrast size={22} /></ToolButton>
    </nav>
  );
}

const CARD_MOTION = 'transition-[opacity,transform] duration-300 [transition-timing-function:cubic-bezier(.22,.61,.36,1)]';

export function PlanMeasureCard(props: { measure: PlanMeasure | null; bottom: number; onClear: () => void }) {
  const shown = props.measure !== null;
  return (
    <div data-testid="plano-medida" aria-hidden={!shown} className={`absolute left-1/2 z-[2] flex -translate-x-1/2 items-center gap-2.5 rounded-[14px] bg-primary py-2.5 pl-4 pr-2 font-semibold text-on-primary ${SHADOW} ${CARD_MOTION} ${shown ? 'opacity-100' : 'pointer-events-none translate-y-3 opacity-0'}`} style={{ bottom: props.bottom + 92 }}>
      <div>
        <b data-testid="plano-distancia" className="text-[22px] tabular-nums">{props.measure?.distance ?? ''}</b>
        <small className="block text-[13px] font-medium opacity-80">{props.measure ? `${props.measure.deltas} · toca para medir otra` : ''}</small>
      </div>
      <button type="button" data-testid="plano-borrar-medida" aria-label="Borrar la medida" onClick={props.onClear} className="grid h-10 w-10 place-items-center rounded-full">
        <X size={22} />
      </button>
    </div>
  );
}

export function PlanDetailCard(props: { detail: PlanDetail | null; swatch: string; bottom: number; onClose: () => void }) {
  const { detail } = props;
  return (
    <div
      data-testid="plano-detalle"
      role="dialog"
      aria-label="Detalle del elemento"
      aria-hidden={!detail}
      className={`absolute inset-x-3 z-[2] mx-auto max-w-[380px] rounded-2xl border border-surface-variant bg-surface py-2.5 pl-4 pr-1.5 text-on-surface shadow-[0_12px_36px_rgb(0_0_0/0.3)] min-[900px]:left-4 min-[900px]:right-auto min-[900px]:mx-0 min-[900px]:w-[340px] ${CARD_MOTION} ${detail ? 'opacity-100' : 'pointer-events-none translate-y-4 opacity-0'}`}
      style={{ bottom: props.bottom + 92 }}
    >
      <div className="flex items-center gap-3">
        <span className="h-3.5 w-3.5 shrink-0 rounded ring-1 ring-inset ring-outline/40" style={{ background: props.swatch }} />
        <div className="min-w-0 flex-1">
          <b data-testid="plano-detalle-nombre" className="block truncate text-[17px] font-semibold">{detail?.title ?? ''}</b>
          <small className="text-[13px] text-on-surface-variant">{detail?.subtitle ?? ''}</small>
        </div>
        <button type="button" data-testid="plano-cerrar-detalle" aria-label="Cerrar el detalle" onClick={props.onClose} className="grid h-11 w-11 place-items-center rounded-full">
          <X size={22} />
        </button>
      </div>
      {detail?.rows.length ? (
        <dl className="mr-2.5 mt-2 grid max-h-48 grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 overflow-y-auto text-[15px]">
          {detail.rows.map(([label, value], index) => (
            <div key={`${label}-${index}`} className="contents">
              <dt className="text-on-surface-variant">{label}</dt>
              <dd className="m-0 whitespace-pre-line break-words text-right font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
    </div>
  );
}

/** A floating line at the top of the canvas: the hint, the zoom chip and the mouse's coordinates. */
export function PlanCanvasChips(props: { hint: string; zoom: number | null; coordinates: string }) {
  return (
    <>
      <div data-testid="plano-pista" className={`pointer-events-none absolute left-1/2 top-3 z-[2] whitespace-nowrap rounded-full border border-surface-variant bg-surface px-3.5 py-2 text-[14px] font-medium text-on-surface shadow-[0_6px_24px_rgb(0_0_0/0.2)] transition-[opacity,transform] duration-300 ${props.hint ? '-translate-x-1/2 opacity-100' : '-translate-x-1/2 -translate-y-2 opacity-0'}`}>
        {props.hint}
      </div>
      <div data-testid="plano-zoom" className={`pointer-events-none absolute right-3 top-3 z-[2] rounded-lg bg-black/70 px-2 py-1 text-[13px] font-semibold tabular-nums text-white transition-opacity duration-300 ${props.zoom === null ? 'opacity-0' : 'opacity-100'}`}>
        {props.zoom ?? 100} %
      </div>
      {props.coordinates ? <div className="pointer-events-none absolute left-3 top-3 z-[2] hidden rounded-lg border border-surface-variant bg-surface px-2 py-1 text-[13px] tabular-nums text-on-surface-variant [@media(hover:hover)_and_(min-width:900px)]:block">{props.coordinates}</div> : null}
    </>
  );
}
