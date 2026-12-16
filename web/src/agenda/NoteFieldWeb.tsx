import { primerEnlace } from '@lilachat/shared';
import { VistaPreviaAlEscribir } from '../chat/VistaPreviaAlEscribir';
import { FormArea } from '../ui/form/FormCard';

/** What it is about, with the preview of its link as in the chat (pending 65a). */
export function NoteFieldWeb(props: { testId: string; placeholder: string; value: string; onChange: (text: string) => void; jwt: string }) {
  return (
    <div data-flush="">
      <FormArea testId={props.testId} placeholder={props.placeholder} value={props.value} onChange={(event) => props.onChange(event.target.value)} />
      {primerEnlace(props.value) ? (
        <div data-testid="vista-previa-formulario" className="px-4 pb-2">
          <VistaPreviaAlEscribir texto={props.value} jwt={props.jwt} />
        </div>
      ) : null}
    </div>
  );
}
