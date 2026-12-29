import { Minus, Plus } from 'lucide-react';
import { nextPdfZoom, pdfZoomLabel, PDF_MAX_ZOOM, PDF_MIN_ZOOM } from '@lilachat/shared';

const STEP_BUTTON = 'grid h-8 w-8 place-items-center rounded-full text-on-surface transition-transform hover:bg-outline/15 active:scale-90 disabled:opacity-40';

/** «− 100 % +» in one pill, as the APK's bar (prototype `.zoom`), from 100 % to 1600 % (José 29/12). */
export function PdfZoomPill(props: { zoom: number; onZoom: (target: number) => void }) {
  const { zoom } = props;
  return (
    <div className="flex shrink-0 items-center rounded-full bg-surface px-1">
      <button type="button" data-testid="pdf-reducir" aria-label="Reducir" title="Reducir" disabled={zoom <= PDF_MIN_ZOOM} onClick={() => props.onZoom(nextPdfZoom(zoom, -1))} className={STEP_BUTTON}>
        <Minus size={18} aria-hidden />
      </button>
      <span data-testid="pdf-zoom" aria-live="polite" className="min-w-[48px] text-center text-[12px] font-bold text-on-surface">{pdfZoomLabel(zoom)}</span>
      <button type="button" data-testid="pdf-ampliar" aria-label="Ampliar" title="Ampliar" disabled={zoom >= PDF_MAX_ZOOM} onClick={() => props.onZoom(nextPdfZoom(zoom, 1))} className={STEP_BUTTON}>
        <Plus size={18} aria-hidden />
      </button>
    </div>
  );
}
