import { useState } from 'react';
import { CircleCheck } from 'lucide-react';
import { COUNTRY_PREFIX, formatPhoneDisplay, groupedPhone, normalizePeruPhone, phoneGhost, typedPeruPhone } from '@lilachat/shared';
import { api, deviceId, type Credential } from '../api';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormError } from '../ui/form/FormCard';
import { CodeStep, useCodeEntry, useResendWait, type SignedIn } from './CodeStep';
import { EntryHero, EntryPage } from './EntryPage';

const MARK = 72;

/**
 * The number and its code (José 16/12, prototype `telefono`). The number is the identity, the code comes by
 * WhatsApp and the email is the backup that is ASKED for: it never goes by itself, or the button would mean
 * nothing.
 */
export function PhoneSignIn(props: { onReady: (credential: Credential) => void; onUseQr: () => void; onUseEmail: () => void; emailTestId: string }) {
  const [digits, setDigits] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [byEmail, setByEmail] = useState(false);
  const wait = useResendWait();
  const phone = normalizePeruPhone(digits);
  const entry = useCodeEntry({
    // `cliente: 'web'` (W0): the device secret comes back in an HttpOnly cookie, not in the body.
    verify: (code) => api<SignedIn>('/auth/otp/verify', { body: { phone, code, deviceId: deviceId(), cliente: 'web' } }),
    refusedText: 'El código no es correcto o ya venció. Escríbelo otra vez.',
    onVerified: props.onReady,
  });

  const request = async (preferEmail = false) => {
    if (busy) return;
    if (!phone) return setError('Escribe un celular válido de 9 dígitos.');
    setBusy(true);
    setError('');
    const result = await api('/auth/otp/request', { body: { phone, preferEmail } });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    if (!sent) entry.reset();
    setByEmail(preferEmail);
    setSent(true);
    wait.restart();
  };
  const back = () => {
    entry.reset();
    setError('');
    setByEmail(false);
    setSent(false);
  };

  if (sent) {
    return (
      <CodeStep testId="pantalla-otp" backTestId="btn-atras-codigo" title="Escribe el código" text="Si tu número tiene acceso, te llegó un código al" sentTo={`${COUNTRY_PREFIX} ${formatPhoneDisplay(phone)}`} entry={entry} seconds={wait.seconds} requesting={busy} requestError={error} onResend={() => void request()} onBack={back}>
        <TextLink testId="btn-por-correo" tone={byEmail ? 'muted' : 'accent'} disabled={busy || byEmail} onClick={() => void request(true)}>{byEmail ? 'Te lo mandamos por correo' : 'Enviar a mi correo'}</TextLink>
        <TextLink testId="btn-cambiar-numero" onClick={back}>Cambiar el número</TextLink>
      </CodeStep>
    );
  }
  return (
    <EntryPage testId="pantalla-telefono" backTestId="btn-volver-telefono" onBack={props.onUseEmail}>
      <EntryHero size={MARK} title="¿Cuál es tu número?" answer={{ busy }}>Te enviamos un código para confirmar que es tuyo.</EntryHero>
      <PhoneField digits={digits} valid={Boolean(phone)} onChange={(next) => { setDigits(next); setError(''); }} onSubmit={() => void request()} />
      <FormError testId="error-acceso" centered text={error} />
      <Cta testId="btn-continuar" disabled={!digits} busy={busy} onClick={() => void request()}>{busy ? 'Enviando…' : 'Enviar código'}</Cta>
      <div className="flex flex-col">
        <TextLink testId={props.emailTestId} onClick={props.onUseEmail}>Entrar con mi correo</TextLink>
        <TextLink testId="btn-usar-qr" tone="accent" onClick={props.onUseQr}>Vincular con el código QR del teléfono</TextLink>
      </div>
    </EntryPage>
  );
}

/** The number, big and by threes, with the zeros that are left drawn after it. The prefix is fixed: the service only takes Peruvian mobiles. */
function PhoneField(props: { digits: string; valid: boolean; onChange: (digits: string) => void; onSubmit: () => void }) {
  return (
    <label className="flex min-h-[72px] items-center gap-3.5 rounded-[26px] bg-surface px-[18px] focus-within:ring-2 focus-within:ring-primary">
      <span className="whitespace-nowrap border-r border-outline/20 pr-3.5 text-[17px] font-bold leading-9">🇵🇪 {COUNTRY_PREFIX}</span>
      <span className="relative min-w-0 flex-1 text-[22px] font-bold tabular-nums">
        <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 flex items-center whitespace-pre text-on-surface-variant/40"><span className="invisible">{groupedPhone(props.digits)}</span>{phoneGhost(props.digits)}</span>
        <input data-testid="input-telefono" aria-label="Número de teléfono" inputMode="numeric" autoComplete="tel" autoFocus value={groupedPhone(props.digits)} onChange={(event) => props.onChange(typedPeruPhone(event.target.value))} onKeyDown={(event) => event.key === 'Enter' && props.onSubmit()} className="figure-field relative block min-h-[60px] w-full bg-transparent font-bold tabular-nums outline-none" />
      </span>
      {props.valid ? <CircleCheck size={24} aria-hidden className="shrink-0 fill-primary text-surface" /> : null}
    </label>
  );
}
