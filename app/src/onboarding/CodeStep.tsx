import { useRef, type ReactNode } from 'react';
import { type TextInput, View } from 'react-native';
import { FormPage } from '../ui/form/FormPage';
import { TextLink } from '../ui/form/FormActions';
import { FormError } from '../ui/form/FormCard';
import { EntryHero } from './EntryHero';
import { OtpBoxes } from './OtpBoxes';
import type { SignInCode } from './useSignInCode';

const MARK = 72;

/**
 * The six digits, from the email or the phone (José 16/12, prototype `codigo`): each one makes a block of
 * the mark jump, the blocks run while it is checked and the mark shakes when it is wrong. No button: the
 * sixth digit sends it, and «Intentar de nuevo» only shows when nobody could check it.
 */
export function CodeStep(props: { testID: string; backTestID: string; title: string; text: string; sentTo: string; entry: SignInCode; onBack: () => void; /** The other ways: send it again, another email. */ children: ReactNode }) {
  const { entry } = props;
  const inputRef = useRef<TextInput>(null);
  return (
    <FormPage testID={props.testID} backTestID={props.backTestID} onBack={props.onBack}>
      <EntryHero
        size={MARK}
        title={entry.verifying ? 'Entrando…' : props.title}
        text={props.text}
        strong={props.sentTo}
        answer={{ digits: entry.code.length, busy: entry.verifying, failed: entry.refused }}
      />
      <OtpBoxes code={entry.code} inputRef={inputRef} refused={entry.refused} accepted={entry.verifying} onChange={entry.change} />
      <FormError testID="error-otp" centered text={entry.problem?.text} />
      {entry.problem?.retryable ? <TextLink testID="btn-verificar" tone="accent" label="Intentar de nuevo" onPress={entry.retry} /> : null}
      <View className="flex-row flex-wrap items-center justify-center" style={{ opacity: entry.verifying ? 0 : 1 }} pointerEvents={entry.verifying ? 'none' : 'auto'}>
        {props.children}
      </View>
    </FormPage>
  );
}
