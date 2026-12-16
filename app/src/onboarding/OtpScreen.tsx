import { useState } from 'react';
import { COUNTRY_PREFIX, countdownLabel, formatPhoneDisplay } from '@lilachat/shared';
import { requestOtp, verifyOtp } from '../api/client';
import type { Credential } from '../auth/credentialStore';
import { TextLink } from '../ui/form/FormActions';
import { CodeStep } from './CodeStep';
import { useCountdown } from './useCountdown';
import { useHardwareBack } from './useHardwareBack';
import { useSignInCode } from './useSignInCode';

/** Without it «Reenviar» can be tapped without end: each tap spends a message and the limit of that number. */
const RESEND_SECONDS = 60;

/** The code of the phone, by WhatsApp (José 16/12, prototype `codigo`). */
export function OtpScreen({ phone, onDone, onBack }: { phone: string; onDone: (credential: Credential) => void; onBack: () => void }) {
  const { secondsLeft, restart } = useCountdown(RESEND_SECONDS);
  const [sentByEmail, setSentByEmail] = useState(false);
  const entry = useSignInCode({ verify: (code, deviceId) => verifyOtp({ phone, code, deviceId }), onDone });
  useHardwareBack(onBack);
  const resend = (byEmail: boolean) => {
    if (byEmail) setSentByEmail(true);
    restart();
    void requestOtp(phone, byEmail);
  };
  return (
    <CodeStep testID="pantalla-otp" backTestID="btn-atras-codigo" title="Escribe el código" text="Si tu número tiene acceso, te llegó un código al" sentTo={`${COUNTRY_PREFIX} ${formatPhoneDisplay(phone)}`} entry={entry} onBack={onBack}>
      <TextLink testID="btn-reenviar" disabled={secondsLeft > 0} tone={secondsLeft > 0 ? 'muted' : 'accent'} label={secondsLeft > 0 ? `Reenviar en ${countdownLabel(secondsLeft)}` : 'Reenviar el código'} onPress={() => resend(false)} />
      {/* Offered to everyone and always: WhatsApp can say «ok» and the message not arrive, and to say who has a backup email would give away who is invited. */}
      <TextLink testID="btn-por-correo" disabled={sentByEmail} tone={sentByEmail ? 'muted' : 'accent'} label={sentByEmail ? 'Te lo mandamos por correo' : 'Enviar a mi correo'} onPress={() => resend(true)} />
      <TextLink testID="btn-atras" label="Cambiar el número" onPress={onBack} />
    </CodeStep>
  );
}
