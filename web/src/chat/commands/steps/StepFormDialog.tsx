import { useCallback, useEffect, useState } from 'react';
import { answerText, KEPT_TITLE, chipLabelOf, continueButtonOf, doneLines, isSigningForm, releaseSession, signerFieldOf, stepFormOf, stepIsReady, stepLabel, stepProgress, stepQuestion, type EphemeralAnswer, type FormStep, type FormSubmitOutcome, type FormValues, type PhotoProposal, type StepFormPreset, type StepSession, type StepSessionState } from '@lilachat/shared';
import { ConfirmDialog } from '../../../ui/ConfirmDialog';
import type { PlaceLookup } from '../usePlaceName';
import type { useLiveSigning } from '../useLiveSigning';
import { DonePage } from './DonePage';
import type { StepUpload } from './PhotoStep';
import { ReviewStep } from './ReviewStep';
import { SigningPage } from './SigningPage';
import { StepBody } from './StepBody';
import { StepPage } from './StepPage';
import { AnsweredPills, Hint, Question, StepButton, StepError } from './stepPieces';
import { useRecentPicks, useStepSession } from './stepStore';

export type StepFormProps = {
  answer: EphemeralAnswer;
  onSubmit: (values: FormValues) => Promise<FormSubmitOutcome>;
  onUpload: StepUpload;
  onPlace?: PlaceLookup;
  onRefresh?: (draft: FormValues) => Promise<void>;
  /** What a photo says, to propose it; without it everything is typed. */
  onReadPhoto?: (fileId: string) => Promise<PhotoProposal>;
  /** The same action again: «Firma otra persona». */
  onRepeat?: () => Promise<unknown>;
  onClose: () => void;
};

const SIGNING_TITLE = 'Firmar asistencia';

/** A form asked one question per screen (José 16/12, prototype v13): the four he approved. The APK's twin is `StepFormSheet`. */
export function StepFormDialog(props: StepFormProps) {
  const { answer, onClose } = props;
  const { session, state } = useStepSession(answer);
  const recents = useRecentPicks(answer);
  const [leaving, setLeaving] = useState(false);
  const waiting = answer.waiting === true;
  const preset = stepFormOf(session.form);
  // The lists of the company picked: asked again on their own when the answer changes.
  const asksFor = JSON.stringify(session.fields.filter((field) => field.refresh).map((field) => state.values[field.name] ?? null));
  const loadLists = () => void session.refreshIfStale(props.onRefresh);
  useEffect(loadLists, [session, asksFor]);
  const leave = () => {
    releaseSession(answer);
    onClose();
  };
  const close = useCallback(() => (session.isTouched() ? setLeaving(true) : leave()), [session, answer, onClose]);
  const send = (signing?: ReturnType<typeof useLiveSigning>) => void session.send({ submit: props.onSubmit, ...(signing ? { placeholders: signing.placeholders, prepare: signing.prepare } : {}) });
  const signs = isSigningForm(session.form);
  if (answer.finished) return <Finished {...props} session={session} state={state} preset={signs ? null : preset} said={answer.finished.kept ? answer.finished.text?.replace(`${KEPT_TITLE}. `, '') : answer.finished.text} kept={answer.finished.kept} onRemember={() => recents.remember(session)} onLeave={leave} />;
  return (
    <>
      {signs || !preset
        ? <SigningPage testId={`formulario-${session.form.id}`} title={SIGNING_TITLE} session={session} state={state} waiting={waiting} note={answer.response?.text} onUpload={props.onUpload} onPlace={props.onPlace} onSend={send} onClose={close} />
        : <StepsPage {...props} preset={preset} session={session} state={state} waiting={waiting} recentsOf={recents.of} onRetryLists={loadLists} onSend={() => send()} onClose={close} />}
      {leaving ? <ConfirmDialog title="¿Descartar el formulario?" text="Lo que llenaste no se envía." confirmLabel="Descartar" onConfirm={leave} onCancel={() => setLeaving(false)} /> : null}
    </>
  );
}

function StepsPage(props: StepFormProps & { preset: StepFormPreset; session: StepSession; state: StepSessionState; waiting: boolean; recentsOf: (field: string) => string[]; onRetryLists: () => void; onSend: () => void }) {
  const { preset, session, state } = props;
  const step = session.current();
  const words = { now: new Date(), files: session.files() };
  const answered = step ? session.steps.filter((one) => one !== step && stepIsReady(one, state)).map((one) => ({ key: one.key, label: stepLabel(one, state.values), text: answerText(one, state.values, words) })) : [];
  const busy = state.sending || props.waiting;
  const back = () => {
    if (!busy && !session.back()) props.onClose();
  };
  const footer = step ? <StepFooter step={step} session={session} state={state} /> : (
    <div className="space-y-2">
      <StepError text={state.message} />
      <StepButton testId="btn-enviar-formulario" label={busy ? 'Enviando…' : preset.submit} busy={busy} onClick={props.onSend} />
      <Hint>{preset.note}</Hint>
    </div>
  );
  return (
    <StepPage testId={`formulario-${session.form.id}`} title={preset.title} progress={stepProgress(session.steps, state)} at={step?.key ?? 'review'} depth={1 + (step ? session.steps.indexOf(step) : session.steps.length)} onBack={back} onClose={props.onClose} footer={footer}>
      {step ? (
        <div key={step.key} data-testid={`paso-${step.key}`} className="flex flex-col gap-3">
          <AnsweredPills answers={answered} onOpen={(open) => session.open(open)} />
          <Question>{stepQuestion(step, state.values, state.reading)}</Question>
          {/* What the app says about its lists («No hay canteras para elegir»). */}
          {props.answer.response?.text ? <Hint>{props.answer.response.text}</Hint> : null}
          <StepBody step={step} session={session} state={state} deps={{ session, upload: props.onUpload, read: props.onReadPhoto ?? (async () => null) }} recents={step.recent ? props.recentsOf(step.key) : []} onRetryLists={props.onRetryLists} />
        </div>
      ) : <ReviewStep preset={preset} session={session} state={state} />}
    </StepPage>
  );
}

function StepFooter({ step, session, state }: { step: FormStep; session: StepSession; state: StepSessionState }) {
  const button = continueButtonOf(step, state);
  return button && <StepButton testId="btn-continuar" {...button} onClick={() => session.confirm(step)} />;
}

function Finished(props: StepFormProps & { session: StepSession; state: StepSessionState; preset: StepFormPreset | null; said?: string; kept?: boolean; onRemember: () => void; onLeave: () => void }) {
  const { preset, session, state, kept } = props;
  const [repeating, setRepeating] = useState(false);
  useEffect(props.onRemember, []);
  const repeat = async () => {
    setRepeating(true);
    await props.onRepeat?.();
    props.onLeave();
  };
  const again = props.onRepeat ? { label: preset?.again ?? 'Firma otra persona', onClick: () => void repeat(), busy: repeating } : undefined;
  if (preset) return <DonePage title={kept ? KEPT_TITLE : preset.done} lines={doneLines(session.form, session.steps, state.values, { now: new Date(), files: session.files(), known: session.form.known })} said={props.said} main={{ label: 'Listo', onClick: props.onLeave }} other={again} onClose={props.onLeave} />;
  const signer = signerFieldOf(session.fields);
  const person = signer?.options.find((option) => option.value === state.values[signer.name])?.label;
  const mark = session.fields.flatMap((field) => (field.kind === 'choice' && field.name !== signer?.name ? field.options.filter((option) => option.value === state.values[field.name]) : []))[0];
  const lines = [person, mark && chipLabelOf(mark)].filter((line): line is string => Boolean(line));
  // A device passed from hand to hand: the next person first.
  return again && signer
    ? <DonePage title={kept ? KEPT_TITLE : 'Asistencia firmada'} lines={lines} said={props.said} main={again} other={{ label: 'Terminar', onClick: props.onLeave }} onClose={props.onLeave} />
    : <DonePage title={kept ? KEPT_TITLE : 'Asistencia firmada'} lines={lines} said={props.said} main={{ label: 'Listo', onClick: props.onLeave }} onClose={props.onLeave} />;
}
