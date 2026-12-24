import { ClipboardPlus, FolderUp, Forward, X } from 'lucide-react';
import { REPORT_PHOTO_ACTION } from '@lilachat/shared';
import type { ReportOffer } from '../reportPhotoSave/useReportPhotoSaveWeb';
import { createPortal } from 'react-dom';

/**
 * While choosing messages (José 14/12): how many, «Reenviar» and close. It
 * floats over the composer, like WhatsApp Web; Esc also closes it.
 */
export function SelectionBar(props: { count: number; onForward: () => void; onClose: () => void; /** «Guardar en el Drive» (José 22/12): only when every chosen one can go. */ onSaveToDrive?: () => void; /** «Agregar al informe» (José 23/12): shown on photos, videos and documents; it adds, and pulses, only when all are photos. */ report?: ReportOffer }) {
  const label = props.count === 1 ? '1 seleccionado' : `${props.count} seleccionados`;
  return createPortal(
    <div role="toolbar" aria-label="Mensajes seleccionados" data-testid="barra-seleccion" className="fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-2xl border border-outline/15 bg-surface px-2 py-1.5 shadow-lg">
      <button type="button" data-testid="cerrar-seleccion" onClick={props.onClose} aria-label="Cancelar selección" className="flex h-10 w-10 items-center justify-center rounded-xl text-on-surface-variant hover:bg-background">
        <X size={18} />
      </button>
      <span className="min-w-[110px] text-sm font-medium">{label}</span>
      <button type="button" data-testid="reenviar-seleccion" disabled={props.count === 0} onClick={props.onForward} className="flex min-h-[40px] items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary disabled:opacity-50">
        <Forward size={16} /> Reenviar
      </button>
      {props.report?.onAdd ? (
        <button type="button" data-testid="informe-seleccion" aria-label={props.report.addable ? REPORT_PHOTO_ACTION : props.report.reason} title={props.report.addable ? REPORT_PHOTO_ACTION : props.report.reason} onClick={props.report.onAdd} className={`flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-background ${props.report.addable ? 'text-primary' : 'text-on-surface-variant opacity-60'}`}>
          <span data-testid={props.report.addable ? 'pulso-informe' : undefined} className={`grid h-7 w-7 place-items-center rounded-full ${props.report.addable ? 'motion-safe:animate-[obrix-report-pulse_1.6s_ease-out_infinite]' : ''}`}><ClipboardPlus size={16} aria-hidden /></span>
          {REPORT_PHOTO_ACTION}
        </button>
      ) : null}
      {props.onSaveToDrive ? (
        <button type="button" data-testid="drive-seleccion" onClick={props.onSaveToDrive} className="flex min-h-[40px] items-center gap-2 rounded-xl px-3 text-sm font-semibold text-primary hover:bg-background">
          <FolderUp size={16} /> Guardar en el Drive
        </button>
      ) : null}
    </div>,
    document.body
  );
}
