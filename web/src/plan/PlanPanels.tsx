import { FileWarning, Loader2, RotateCw, ScanSearch } from 'lucide-react';
import { layersTitle, PLAN_SLOW_TEXT, type PlanLayer } from '@lilachat/shared';

/**
 * The layers (José 29/12, prototype `visor-cad`): a sheet that rises on the phone and a side panel from 900 px, one
 * switch per layer with its color, name and count, and «Mostrar todas». And what the canvas shows before the plan:
 * «Preparando el plano…», the empty plan, or the failure with «Reintentar» and a way out.
 */
export function PlanLayersPanel(props: { layers: readonly PlanLayer[]; shown: readonly boolean[]; swatches: readonly string[]; open: boolean; bottom: number; onToggle: (index: number) => void; onShowAll: () => void; onClose: () => void }) {
  return (
    <>
      <div data-testid="plano-velo" onClick={props.onClose} className={`absolute inset-0 z-[3] bg-black/40 transition-opacity duration-300 min-[900px]:hidden ${props.open ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />
      <aside
        data-testid="plano-panel-capas"
        aria-label="Capas del plano"
        aria-hidden={!props.open}
        className={`z-[4] flex flex-col bg-surface max-[899px]:absolute max-[899px]:inset-x-0 max-[899px]:bottom-0 max-[899px]:max-h-[70%] max-[899px]:rounded-t-[20px] max-[899px]:shadow-[0_-10px_40px_rgb(0_0_0/0.3)] max-[899px]:transition-transform max-[899px]:duration-[380ms] max-[899px]:[transition-timing-function:cubic-bezier(.32,.72,0,1)] min-[900px]:w-[300px] min-[900px]:shrink-0 min-[900px]:border-l min-[900px]:border-surface-variant ${props.open ? '' : 'max-[899px]:translate-y-[105%] min-[900px]:hidden'}`}
        style={{ paddingBottom: props.bottom }}
      >
        <div className="mx-auto mt-2 h-[5px] w-10 rounded-full bg-surface-variant min-[900px]:hidden" />
        <header className="flex items-center justify-between px-4 pb-2 pt-3.5">
          <h2 data-testid="plano-capas-titulo" className="m-0 text-[17px] font-semibold">{layersTitle(props.shown)}</h2>
          <button type="button" data-testid="plano-mostrar-todas" onClick={props.onShowAll} className="px-1 py-2.5 text-[14px] font-semibold text-primary">Mostrar todas</button>
        </header>
        <ul className="m-0 list-none overflow-y-auto px-2 pb-2">
          {props.layers.map((layer, index) => <LayerRow key={`${layer.name}-${index}`} layer={layer} index={index} on={props.shown[index] === true} swatch={props.swatches[index] ?? ''} onToggle={props.onToggle} />)}
        </ul>
        <p className="mx-4 mb-4 mt-auto text-[13px] text-on-surface-variant">Toca una capa para mostrarla u ocultarla. Toca un elemento del plano para ver su detalle.</p>
      </aside>
    </>
  );
}

function LayerRow(props: { layer: PlanLayer; index: number; on: boolean; swatch: string; onToggle: (index: number) => void }) {
  const { layer, index, on } = props;
  return (
    <li
      role="switch"
      tabIndex={0}
      aria-checked={on}
      data-testid={`plano-capa-${index}`}
      onClick={() => props.onToggle(index)}
      onKeyDown={(event) => {
        if (event.key !== ' ' && event.key !== 'Enter') return;
        event.preventDefault();
        props.onToggle(index);
      }}
      className="flex min-h-[52px] cursor-pointer items-center gap-3 rounded-xl px-2 py-1 transition-colors [@media(hover:hover)]:hover:bg-background"
    >
      <span className={`h-3.5 w-3.5 shrink-0 rounded ring-1 ring-inset ring-outline/40 transition-opacity ${on ? '' : 'opacity-40'}`} style={{ background: props.swatch }} />
      <span className={`min-w-0 flex-1 truncate font-medium ${on ? '' : 'opacity-40'}`}>{layer.name}</span>
      <span className="text-[13px] tabular-nums text-on-surface-variant">{layer.count}</span>
      <span className={`relative h-[26px] w-11 shrink-0 rounded-full transition-colors duration-200 ${on ? 'bg-primary' : 'bg-surface-variant'}`}>
        <span className={`absolute left-[3px] top-[3px] h-5 w-5 rounded-full bg-white shadow-[0_1px_3px_rgb(0_0_0/0.25)] transition-transform duration-300 [transition-timing-function:cubic-bezier(.22,.61,.36,1)] ${on ? 'translate-x-[18px]' : ''}`} />
      </span>
    </li>
  );
}

export type PlanStatusView = { state: 'loading'; message: string; slow: boolean } | { state: 'empty'; message: string } | { state: 'failed'; message: string; canRetry: boolean };

/** Over the canvas until the plan is drawn. */
export function PlanStatus(props: { status: PlanStatusView; outsideLabel: string; onRetry: () => void; onOutside: () => void }) {
  const { status } = props;
  if (status.state === 'loading') {
    return (
      <div data-testid="plano-cargando" role="status" className="absolute inset-0 z-[1] grid place-items-center px-8">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="plan-skeleton relative h-28 w-44 rounded-lg border-2 border-dashed border-on-surface-variant/40">
            <span className="absolute left-1/3 top-0 h-full border-l-2 border-dashed border-on-surface-variant/30" />
            <span className="absolute left-0 top-1/2 w-full border-t-2 border-dashed border-on-surface-variant/30" />
          </div>
          <p className="plan-status-text flex items-center gap-2 text-[15px] font-medium"><Loader2 size={18} className="animate-spin text-primary" aria-hidden />{status.message}</p>
          {status.slow ? <p className="plan-status-muted max-w-xs text-[13px]">{PLAN_SLOW_TEXT}</p> : null}
        </div>
      </div>
    );
  }
  const failed = status.state === 'failed';
  return (
    <div data-testid={failed ? 'plano-error' : 'plano-vacio'} role={failed ? 'alert' : 'status'} className="absolute inset-0 z-[1] grid place-items-center px-8">
      <div className="flex max-w-sm flex-col items-center gap-4 text-center">
        <div className="grid h-16 w-16 place-items-center rounded-[20px] bg-surface text-on-surface-variant">{failed ? <FileWarning size={30} /> : <ScanSearch size={30} />}</div>
        <p className="plan-status-text text-[15px]">{status.message}</p>
        <div className="flex flex-wrap justify-center gap-3">
          {failed && status.canRetry ? (
            <button type="button" data-testid="plano-reintentar" onClick={props.onRetry} className="flex min-h-12 items-center gap-2 rounded-full border border-primary px-6 text-sm font-semibold text-primary active:scale-95">
              <RotateCw size={16} aria-hidden />Reintentar
            </button>
          ) : null}
          <button type="button" data-testid="plano-abrir-afuera" onClick={props.onOutside} className="min-h-12 rounded-full bg-primary px-6 text-sm font-semibold text-on-primary active:scale-95">{props.outsideLabel}</button>
        </div>
      </div>
    </div>
  );
}
