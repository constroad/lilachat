import { useEffect, useRef, useState } from 'react';
import { Keyboard, View, type ScrollView } from 'react-native';
import { answerText, KEPT_TITLE, chipLabelOf, continueButtonOf, doneLines, isSigningForm, releaseSession, signerFieldOf, stepFormOf, stepIsReady, stepLabel, stepProgress, stepQuestion, type EphemeralAnswer, type FormStep, type FormSubmitOutcome, type FormValues, type PhotoProposal, type StepFormPreset, type StepSession, type StepSessionState } from '@lilachat/shared';
import { Alert } from '../../../ui/ask/alert';
import type { PhotoUpload } from '../AppFormFields';
import type { PlaceLookup } from '../usePlaceName';
import type { useLiveSigning } from '../useLiveSigning';
import { DonePage } from './DonePage';
import { ReviewStep } from './ReviewStep';
import { SigningPage } from './SigningPage';
import { StepBody } from './StepBody';
import { StepPage } from './StepPage';
import { AnsweredPills, Hint, Question, StepButton, StepError } from './stepPieces';
import { useRecentPicks, useStepSession } from './stepStore';

export type StepFormProps = {
  answer: EphemeralAnswer;
  onSubmit: (values: FormValues) => Promise<FormSubmitOutcome>;
  onUpload: PhotoUpload;
  onPlace?: PlaceLookup;
  onRefresh?: (draft: FormValues) => Promise<void>;
  /** What a photo says, to propose it; without it everything is typed. */
  onReadPhoto?: (fileId: string) => Promise<PhotoProposal>;
  /** The same action again: «Firma otra persona». */
  onRepeat?: () => Promise<unknown>;
  onClose: () => void;
};

const SIGNING_TITLE = 'Firmar asistencia';

/** A form asked one question per screen (José 16/12, prototype v13): the four he approved. The web's twin is `StepFormDialog`. */
export function StepFormSheet(props: StepFormProps) {
  const { answer } = props;
  const { session, state } = useStepSession(answer);
  const recents = useRecentPicks(answer);
  const waiting = answer.waiting === true;
  const preset = stepFormOf(session.form);
  // The lists of the company picked: asked again on their own when the answer changes.
  const asksFor = JSON.stringify(session.fields.filter((field) => field.refresh).map((field) => state.values[field.name] ?? null));
  const loadLists = () => void session.refreshIfStale(props.onRefresh);
  useEffect(loadLists, [session, asksFor]);
  const leave = () => {
    releaseSession(answer);
    props.onClose();
  };
  const close = () => {
    if (!session.isTouched()) return leave();
    Alert.alert('¿Descartar el formulario?', 'Lo que llenaste no se envía.', [{ text: 'Seguir llenando', style: 'cancel' }, { text: 'Descartar', style: 'destructive', onPress: leave }]);
  };
  const send = async (signing?: ReturnType<typeof useLiveSigning>) => {
    // With the keyboard up, Android hands it to the first input behind the page when it closes (E2E 05/11).
    Keyboard.dismiss();
    await session.send({ submit: props.onSubmit, ...(signing ? { placeholders: signing.placeholders, prepare: signing.prepare } : {}) });
  };
  const signs = isSigningForm(session.form);
  if (answer.finished) return <Finished {...props} session={session} state={state} preset={signs ? null : preset} said={answer.finished.kept ? answer.finished.text?.replace(`${KEPT_TITLE}. `, '') : answer.finished.text} kept={answer.finished.kept} onRemember={() => recents.remember(session)} onLeave={leave} />;
  if (signs || !preset) return <SigningPage testID={`formulario-${session.form.id}`} title={SIGNING_TITLE} session={session} state={state} waiting={waiting} note={answer.response?.text} onUpload={props.onUpload} onPlace={props.onPlace} onSend={(signing) => void send(signing)} onClose={close} />;
  return <StepsPage {...props} preset={preset} session={session} state={state} waiting={waiting} recentsOf={recents.of} onRetryLists={loadLists} onSend={() => void send()} onClose={close} />;
}

function StepsPage(props: StepFormProps & { preset: StepFormPreset; session: StepSession; state: StepSessionState; waiting: boolean; recentsOf: (field: string) => string[]; onRetryLists: () => void; onSend: () => void }) {
  const { preset, session, state } = props;
  const step = session.current();
  const scroll = useRef<ScrollView>(null);
  const key = step?.key ?? 'review';
  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [key]);
  const words = { now: new Date(), files: session.files() };
  const answered = step ? session.steps.filter((one) => one !== step && stepIsReady(one, state)).map((one) => ({ key: one.key, label: stepLabel(one, state.values), text: answerText(one, state.values, words) })) : [];
  const busy = state.sending || props.waiting;
  const back = () => {
    if (!busy && !session.back()) props.onClose();
  };
  const footer = step ? <StepFooter step={step} session={session} state={state} /> : (
    <View className="gap-2">
      <StepError text={state.message} />
      <StepButton testID="btn-enviar-formulario" label={busy ? 'Enviando…' : preset.submit} busy={busy} onPress={props.onSend} />
      <Hint>{preset.note}</Hint>
    </View>
  );
  return (
    <StepPage testID={`formulario-${session.form.id}`} title={preset.title} progress={stepProgress(session.steps, state)} scroll={scroll} onBack={back} onClose={props.onClose} footer={footer}>
      {step ? (
        <View key={step.key} testID={`paso-${step.key}`} className="gap-3">
          <AnsweredPills answers={answered} onOpen={(open) => session.open(open)} />
          <Question>{stepQuestion(step, state.values, state.reading)}</Question>
          {/* What the app says about its lists («No hay canteras para elegir»). */}
          {props.answer.response?.text ? <Hint>{props.answer.response.text}</Hint> : null}
          <StepBody step={step} session={session} state={state} deps={{ session, upload: props.onUpload, read: props.onReadPhoto ?? (async () => null) }} recents={step.recent ? props.recentsOf(step.key) : []} onRetryLists={props.onRetryLists} />
        </View>
      ) : <ReviewStep preset={preset} session={session} state={state} />}
    </StepPage>
  );
}

function StepFooter({ step, session, state }: { step: FormStep; session: StepSession; state: StepSessionState }) {
  const button = continueButtonOf(step, state);
  return button && <StepButton testID="btn-continuar" {...button} onPress={() => (Keyboard.dismiss(), session.confirm(step))} />;
}

function Finished(props: StepFormProps & { session: StepSession; state: StepSessionState; preset: StepFormPreset | null; said?: string; kept?: boolean; onRemember: () => void; onLeave: () => void }) {
  const { preset, session, state } = props;
  const [repeating, setRepeating] = useState(false);
  useEffect(props.onRemember, []);
  const repeat = async () => {
    setRepeating(true);
    await props.onRepeat?.();
    props.onLeave();
  };
  const again = props.onRepeat ? { label: preset?.again ?? 'Firma otra persona', onPress: () => void repeat(), busy: repeating } : undefined;
  if (preset) return <DonePage title={props.kept ? KEPT_TITLE : preset.done} lines={doneLines(session.form, session.steps, state.values, { now: new Date(), files: session.files(), known: session.form.known })} said={props.said} main={{ label: 'Listo', onPress: props.onLeave }} other={again} onClose={props.onLeave} />;
  const signer = signerFieldOf(session.fields);
  const person = signer?.options.find((option) => option.value === state.values[signer.name])?.label;
  const mark = session.fields.flatMap((field) => (field.kind === 'choice' && field.name !== signer?.name ? field.options.filter((option) => option.value === state.values[field.name]) : []))[0];
  const lines = [person, mark && chipLabelOf(mark)].filter((line): line is string => Boolean(line));
  // A phone passed from hand to hand: the next person first.
  return again && signer
    ? <DonePage title={props.kept ? KEPT_TITLE : 'Asistencia firmada'} lines={lines} said={props.said} main={again} other={{ label: 'Terminar', onPress: props.onLeave }} onClose={props.onLeave} />
    : <DonePage title={props.kept ? KEPT_TITLE : 'Asistencia firmada'} lines={lines} said={props.said} main={{ label: 'Listo', onPress: props.onLeave }} onClose={props.onLeave} />;
}
