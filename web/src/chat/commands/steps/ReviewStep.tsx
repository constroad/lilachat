import { reviewFieldsOf, reviewRows, type FormField, type StepFormPreset, type StepSession, type StepSessionState } from '@lilachat/shared';
import { StepDateInput } from './StepBody';
import { BigInput, Question, StepError } from './stepPieces';

/** «Revisa y guarda»: every answer with its «Cambiar», the date, and the note if there is one to write. */
export function ReviewStep({ preset, session, state }: { preset: StepFormPreset; session: StepSession; state: StepSessionState }) {
  const rows = reviewRows(preset, session.steps, session.fields, state.values, { now: new Date(), files: session.files(), known: session.form.known });
  const notes = reviewFieldsOf(session.steps, session.fields).filter((field): field is Extract<FormField, { kind: 'text' }> => field.kind === 'text');
  return (
    <>
      <Question>Revisa y guarda</Question>
      <div data-testid="revision" className="shrink-0 divide-y divide-outline/15 overflow-hidden rounded-[26px] bg-surface">
        {rows.map((row) => {
          const date = session.fields.find((field): field is Extract<FormField, { kind: 'date' }> => field.name === row.field && field.kind === 'date');
          if (date) {
            return (
              <label key={`${row.key}-${row.label}`} className="block min-h-[68px] px-[18px] py-2.5">
                <span className="block text-[15px] text-on-surface-variant">{row.label}</span>
                <StepDateInput field={date} value={state.values[date.name]} onChange={(value) => session.type({ [date.name]: value })} />
                <StepError text={state.errors[date.name]} />
              </label>
            );
          }
          if (row.fixed) {
            return (
              <div key={row.key} data-testid={`fijo-${row.key}`} className="min-h-[68px] px-[18px] py-2.5">
                <span className="block text-[15px] text-on-surface-variant">{row.label}</span>
                <span className="block break-words text-[18px] font-bold">{row.text}</span>
                {row.sub ? <span className="block break-words text-[15px] text-on-surface-variant">{row.sub}</span> : null}
              </div>
            );
          }
          return (
            <button key={`${row.key}-${row.label}`} type="button" data-testid={`cambiar-${row.key}${row.label.includes(',') ? '-datos' : ''}`} aria-label={`${row.label}: ${row.text}. Cambiar`} onClick={() => session.open(row.key)} className="flex min-h-[68px] w-full items-center gap-3 px-[18px] py-2.5 text-left hover:bg-background/50">
              <span className="min-w-0 flex-1"><span className="block text-[15px] text-on-surface-variant">{row.label}</span><span className="block break-words text-[18px] font-bold">{row.text}</span></span>
              <span className="shrink-0 text-[16px] font-bold text-primary">Cambiar</span>
            </button>
          );
        })}
      </div>
      {notes.map((field) => (
        <div key={field.name} className="shrink-0 space-y-2">
          <p className="flex items-baseline justify-between gap-2 px-2 pt-1 text-[16px] font-bold">{preset.review?.[field.name]?.label ?? field.label}{field.required ? null : <span className="text-[15px] font-normal text-on-surface-variant">opcional</span>}</p>
          <BigInput testId={`campo-${field.name}`} value={state.values[field.name]} placeholder="Escríbelo aquí" maxLength={field.maxLength} multiline onChange={(text) => session.type({ [field.name]: text === '' ? undefined : text })} />
          <StepError text={state.errors[field.name]} />
        </div>
      ))}
    </>
  );
}
