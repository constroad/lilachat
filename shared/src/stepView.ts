import { liveSelfieFieldOf, visibleFields, type FormField } from './appForms.js';
import { isBlankAnswer } from './appFormSections.js';
import { chipLabelOf, signerFieldOf } from './signingForm.js';
import type { ChoiceOption } from './appFormOptions.js';
import { dayLine, openShiftNote, dayStatusFor, withDayStatus } from './dayStatus.js';
import { formKeyOf, type EphemeralAnswer } from './botCommands.js';
import { createHold } from './heldForms.js';
import { answerText } from './stepAnswers.js';
import { stepErrorsOf, type FormStep } from './stepForms.js';
import { StepSession, type StepSessionState } from './stepSession.js';

/** What the screens of a form by steps draw, worked out once for the app and the web. PURE, but for the sessions it keeps. */
type ChoiceField = Extract<FormField, { kind: 'choice' }>;

/** Outside the screens: turning the phone mounts the form again, and it finds itself as it was (José 16/12). */
const sessions = createHold<StepSession>();
export const releaseSession = (answer: EphemeralAnswer): void => sessions.release(formKeyOf(answer));
export function keptSession(answer: EphemeralAnswer): StepSession {
  const key = formKeyOf(answer);
  const session = sessions.read(key) ?? new StepSession(answer.response!.form!);
  sessions.keep(key, session);
  return session;
}

/** Before a form that came back to be fixed is drawn. */
export const restoreSession = (answer: EphemeralAnswer, ...kept: Parameters<StepSession['restore']>): void => keptSession(answer).restore(...kept);

/** «Continuar» where the answer is typed or taken; `null` where a choice moves on by itself. */
export function continueButtonOf(step: FormStep, state: StepSessionState): { label: string; busy: boolean; disabled: boolean } | null {
  const movesAlone = step.look === 'voucher' || step.look === 'target' || step.fields[0]?.kind === 'choice';
  if (step.waiting || movesAlone || state.reading === 'reading') return null;
  const photo = step.fields.find((field) => field.kind === 'photo');
  const shots = photo ? (state.shots[photo.name] ?? []) : [];
  if (photo && !shots.length) return null;
  const busy = shots.some((shot) => shot.fileId === null);
  // Off while there is nothing to keep; what is written wrong is told at the tap, as the card does with what is missing.
  const disabled = step.look !== 'card' && Object.keys(stepErrorsOf(step, state.values)).some((name) => isBlankAnswer(state.values[name]));
  return { label: busy ? 'Subiendo la foto…' : continueLabel(step, state), busy, disabled };
}

function continueLabel(step: FormStep, state: StepSessionState): string {
  if (step.look === 'card') return 'Está bien';
  const level = step.look === 'gauge' ? answerText(step, state.values, { now: new Date(), files: {} }) : '';
  return level ? `Sí, ${level}` : 'Continuar';
}

export type SigningView = { live: FormField; location: FormField; mark?: ChoiceField; /** A shift open since yesterday, told before signing. */ note: string; person?: ChoiceOption; /** What else the app asks: the activities, a PIN. */ rest: FormField[]; /** The state of the day is on its way: nothing is offered that could be refused. */ looking: boolean; busy: boolean; label: string; disabled: boolean; errors: string[]; /** The values that give the place to another person. */ cleared: Record<string, unknown> | null };

const markFieldOf = (fields: readonly FormField[], signer: ChoiceField | null): ChoiceField | undefined =>
  fields.find((field): field is ChoiceField => field.kind === 'choice' && field.name !== signer?.name);

/** A name picked: what they sign next comes picked too, when the app says how their day goes. */
export function pickSigner(session: StepSession, person: string): void {
  const signer = signerFieldOf(session.fields);
  if (!signer) return;
  const mark = markFieldOf(session.fields, signer);
  const next = mark && withDayStatus(mark, dayStatusFor(signer, person)).initial;
  session.type({ [signer.name]: person, ...(mark && next !== undefined ? { [mark.name]: next } : {}) });
}

/** What goes under a name in the list: the app's own line, or how their day goes. */
export const signerLine = (signer: ChoiceField, option: ChoiceOption): string => option.sub ?? dayLine(dayStatusFor(signer, option.value));

/** The page of a signing: who, which mark, and what its one button says. */
export function signingView(session: StepSession, state: StepSessionState, on: { waiting: boolean; phase: string }): SigningView {
  const { fields } = session;
  const signer = signerFieldOf(fields);
  const live = liveSelfieFieldOf(fields)!;
  const location = fields.find((field) => field.kind === 'location')!;
  const own = markFieldOf(fields, signer);
  const status = signer && state.trustsDay ? dayStatusFor(signer, state.values[signer.name]) : undefined;
  const mark = own && withDayStatus(own, status);
  const picked = mark?.options.find((option) => option.value === state.values[mark.name]);
  const placed = new Set<FormField | null | undefined>([signer, own, live, location]);
  const looking = state.lists === 'loading';
  const busy = state.sending || on.waiting;
  const refused = [live, location, mark, signer].map((field) => field && state.errors[field.name]);
  return {
    live, location, mark, looking, busy,
    note: openShiftNote(status),
    person: signer?.options.find((option) => option.value === state.values[signer.name]),
    rest: visibleFields([...fields], state.values).filter((field) => !placed.has(field)),
    label: busy ? (on.waiting ? 'Enviando…' : on.phase) : signLabel(mark, picked),
    disabled: looking || (mark !== undefined && !picked),
    errors: [...refused, state.message].filter((error): error is string => Boolean(error)),
    cleared: signer ? { [signer.name]: undefined, ...(mark ? { [mark.name]: own?.initial } : {}) } : null,
  };
}

const signLabel = (mark: ChoiceField | undefined, picked: ChoiceOption | undefined): string =>
  picked ? `Firmar ${chipLabelOf(picked).toLocaleLowerCase('es')}` : mark ? 'Elige qué firmas' : 'Firmar';
