import { useEffect, useRef, useState, type ReactNode } from 'react';
import { countdownLabel, SIGN_IN_CODE_LENGTH, typedCode } from '@lilachat/shared';
import { deviceId, type ApiResult, type Credential } from '../api';
import { rememberIfDeletionCancelled } from '../account/deletionCancelledNotice';
import { TextLink } from '../ui/form/FormActions';
import { FormError } from '../ui/form/FormCard';
import { CodeCells, EntryHero, EntryPage } from './EntryPage';

const RESEND_SECONDS = 60;
const MARK = 72;

export type SignedIn = { jwt: string; user: { id: string; name: string | null; phone: string }; accountDeletionCancelled?: boolean };

export function credentialOfWeb(signedIn: SignedIn): Credential {
  const { jwt, user } = signedIn;
  return { jwt, userId: user.id, phone: user.phone, name: user.name ?? undefined, deviceId: deviceId() };
}

/** Seconds until a new code may be asked for. */
export function useResendWait() {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (seconds <= 0) return undefined;
    const timer = setTimeout(() => setSeconds((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);
  return { seconds, restart: () => setSeconds(RESEND_SECONDS) };
}

/** Nobody judged the code: no connection, too many tries or the service down. The same one can be sent again. */
const canRetry = (status: number) => status === 0 || status === 429 || status >= 500;

/** The six digits of the email and of the phone: the sixth one sends them. */
export function useCodeEntry(options: { verify: (code: string) => Promise<ApiResult<SignedIn>>; refusedText: string; onVerified: (credential: Credential) => void }) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; retryable: boolean } | null>(null);
  const refused = problem !== null && !problem.retryable;

  const verify = async (value: string) => {
    setCode(value);
    setBusy(true);
    setProblem(null);
    const result = await options.verify(value);
    setBusy(false);
    if (!result.ok) return setProblem(canRetry(result.status) ? { text: 'No pudimos verificar el código. Inténtalo de nuevo.', retryable: true } : { text: options.refusedText, retryable: false });
    rememberIfDeletionCancelled(result.data);
    options.onVerified(credentialOfWeb(result.data));
  };

  const change = (typed: string) => {
    if (busy) return;
    const next = typedCode({ previous: code, typed, refused });
    if (next === code) return;
    setCode(next);
    setProblem(null);
    if (next.length === SIGN_IN_CODE_LENGTH) void verify(next);
  };
  const reset = () => {
    setCode('');
    setProblem(null);
  };
  return { code, busy, problem, refused, change, verify, reset, retry: () => void verify(code) };
}

export type CodeEntry = ReturnType<typeof useCodeEntry>;

type CodeStepProps = {
  testId: string;
  backTestId: string;
  title: string;
  text: string;
  sentTo: string;
  entry: CodeEntry;
  seconds: number;
  /** A request of its own (sending it again) and what it answered. */
  requestError: string;
  requesting: boolean;
  onResend: () => void;
  onBack: () => void;
  /** The other ways: another email, by email. */
  children: ReactNode;
};

/**
 * The code (José 16/12, prototype `codigo`): each digit makes a block of the mark jump, the blocks run
 * while it is checked and the mark shakes when it is wrong; the next key starts it again.
 */
export function CodeStep(props: CodeStepProps) {
  const { entry, seconds } = props;
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);
  return (
    <EntryPage testId={props.testId} backTestId={props.backTestId} onBack={props.onBack}>
      <EntryHero size={MARK} title={entry.busy ? 'Entrando…' : props.title} strong={props.sentTo} answer={{ digits: entry.code.length, busy: entry.busy, failed: entry.refused }}>
        {props.text}
      </EntryHero>
      <CodeCells code={entry.code} refused={entry.refused} accepted={entry.busy} inputRef={inputRef} onChange={entry.change} />
      <FormError testId="error-acceso" centered text={entry.problem?.text || props.requestError} />
      {entry.problem?.retryable ? <TextLink testId="btn-verificar" tone="accent" onClick={entry.retry}>Intentar de nuevo</TextLink> : null}
      <div className={`flex flex-wrap justify-center ${entry.busy ? 'invisible' : ''}`}>
        <TextLink testId="btn-reenviar" tone={seconds > 0 ? 'muted' : 'accent'} disabled={props.requesting || seconds > 0} onClick={props.onResend}>
          {seconds > 0 ? `Reenviar en ${countdownLabel(seconds)}` : 'Reenviar el código'}
        </TextLink>
        {props.children}
      </div>
    </EntryPage>
  );
}
