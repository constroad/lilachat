import { countdownLabel } from '@lilachat/shared';
import { requestEmailSignIn, verifyEmailSignIn } from '../api/client';
import type { Credential } from '../auth/credentialStore';
import { TextLink } from '../ui/form/FormActions';
import { CodeStep } from './CodeStep';
import { useCountdown } from './useCountdown';
import { useHardwareBack } from './useHardwareBack';
import { useSignInCode } from './useSignInCode';

const RESEND_SECONDS = 60;

/** «Revisa tu correo» (José 16/12, prototype `codigo`). */
export function EmailCodeScreen({ email, onDone, onBack }: { email: string; onDone: (credential: Credential) => void; onBack: () => void }) {
  const { secondsLeft, restart } = useCountdown(RESEND_SECONDS);
  const entry = useSignInCode({ verify: (code, deviceId) => verifyEmailSignIn({ email, code, deviceId }), onDone });
  useHardwareBack(onBack);
  const resend = () => {
    restart();
    void requestEmailSignIn(email);
  };
  return (
    <CodeStep testID="pantalla-codigo-correo" backTestID="btn-atras-correo" title="Revisa tu correo" text="Enviamos un código de 6 dígitos a" sentTo={email} entry={entry} onBack={onBack}>
      <TextLink testID="btn-reenviar" disabled={secondsLeft > 0} tone={secondsLeft > 0 ? 'muted' : 'accent'} label={secondsLeft > 0 ? `Reenviar en ${countdownLabel(secondsLeft)}` : 'Reenviar el código'} onPress={resend} />
      <TextLink testID="btn-cambiar-correo" tone="accent" label="Cambiar de correo" onPress={onBack} />
    </CodeStep>
  );
}
