import { Check } from 'lucide-react';
import { StepPage } from './StepPage';
import { StepButton, TextLink } from './stepPieces';

type DoneButton = { label: string; onClick: () => void; busy?: boolean };
/** «Asistencia firmada»: what was saved, in the app's words when it says more, and the next one a click away. */
export function DonePage(props: { title: string; lines: readonly string[]; /** The app's own line. */ said?: string; main: DoneButton; other?: DoneButton; onClose: () => void }) {
  const footer = <><StepButton testId="btn-listo-principal" label={props.main.label} busy={props.main.busy} onClick={props.main.onClick} />{props.other ? <TextLink testId="btn-listo-otro" label={props.other.label} disabled={props.other.busy} onClick={props.other.onClick} /> : null}</>;
  return (
    <StepPage testId="formulario-listo" title={props.title} bare onBack={props.onClose} onClose={props.onClose} footer={footer}>
      <div role="status" className="flex flex-1 flex-col items-center justify-center gap-3 py-6 text-center">
        <span className="grid h-[76px] w-[76px] place-items-center rounded-full bg-burbuja-propia text-on-burbuja-propia"><Check size={42} /></span>
        <h2 className="text-balance text-[28px] font-extrabold tracking-[-0.02em]">{props.title}</h2>
        {props.lines.map((line) => <p key={line} className="text-[19px]">{line}</p>)}
        {props.said ? <p data-testid="respuesta-de-la-app" className="px-3 text-[16px] text-on-surface-variant">{props.said}</p> : null}
      </div>
    </StepPage>
  );
}
