import { useState } from 'react';
import { Mail, Smartphone } from 'lucide-react';
import { normalizeEmail } from '@lilachat/shared';
import { api, deviceId, type Credential } from '../api';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormText } from '../ui/form/FormCard';
import { CodeStep, useCodeEntry, useResendWait, type SignedIn } from './CodeStep';
import type { EmailLink } from './emailLink';
import { EntryHero, EntryPage } from './EntryPage';

const MARK = 88;
const REFUSED = 'El código no es correcto o ya venció. Escríbelo otra vez o toca «Reenviar el código».';

type Doors = { onUsePhone: () => void; onUsePersonal: () => void; onUseQr: () => void };

/**
 * «Entra a tu espacio de trabajo» and «Revisa tu correo» (José 16/12, prototype `correo` and `codigo`):
 * the email and its code first, like Slack; the phone and the QR stay one click away, and a discreet link
 * keeps the personal use.
 */
export function EmailSignIn(props: Doors & { onVerified: (credential: Credential, email: string) => void; link?: EmailLink | null; initialEmail?: string }) {
  const [rawEmail, setRawEmail] = useState(props.link?.email ?? props.initialEmail ?? '');
  const [openLink, setOpenLink] = useState(props.link ?? null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const wait = useResendWait();
  const email = normalizeEmail(rawEmail);
  const entry = useCodeEntry({
    // `cliente: 'web'` (W0): the device secret comes back in an HttpOnly cookie, not in the body.
    verify: (code) => api<SignedIn>('/auth/email/verify', { body: { email, code, deviceId: deviceId(), cliente: 'web' } }),
    refusedText: REFUSED,
    onVerified: (credential) => props.onVerified(credential, email),
  });

  const request = async () => {
    if (busy) return;
    if (!email) return setError('Escribe un correo válido.');
    setBusy(true);
    setError('');
    const result = await api('/auth/email/request', { body: { email } });
    setBusy(false);
    if (!result.ok) return setError(result.message);
    entry.reset();
    setSent(true);
    wait.restart();
  };
  const back = () => {
    entry.reset();
    setError('');
    setSent(false);
  };

  /** Spent only here, on a tap: the scanners of a mailbox open every link they find. */
  const enterByLink = (link: EmailLink) => {
    setOpenLink(null);
    setSent(true);
    void entry.verify(link.code);
  };

  if (openLink) return <LinkStep link={openLink} onEnter={() => enterByLink(openLink)} onOtherEmail={() => setOpenLink(null)} />;
  if (sent) {
    return (
      <CodeStep testId="pantalla-codigo-correo" backTestId="btn-atras-correo" title="Revisa tu correo" text="Enviamos un código de 6 dígitos a" sentTo={email} entry={entry} seconds={wait.seconds} requesting={busy} requestError={error} onResend={() => void request()} onBack={back}>
        <TextLink testId="btn-cambiar-correo" tone="accent" onClick={back}>Cambiar de correo</TextLink>
      </CodeStep>
    );
  }
  return <EmailStep rawEmail={rawEmail} error={error} busy={busy} onEmail={(text) => { setRawEmail(text); setError(''); }} onSubmit={() => void request()} doors={props} />;
}

/** Where the button of the email lands. It shows the code first: who asked for it in the app types it there. */
function LinkStep(props: { link: EmailLink; onEnter: () => void; onOtherEmail: () => void }) {
  return (
    <EntryPage testId="pantalla-enlace-correo">
      <EntryHero size={MARK} title="Tu código de acceso" strong={props.link.email}>Si lo pediste en la app, escríbelo allá.</EntryHero>
      <p data-testid="codigo-del-enlace" className="rounded-[26px] bg-surface py-5 pl-[0.2em] text-center text-4xl font-extrabold tabular-nums tracking-[0.2em]">{props.link.code}</p>
      <Cta testId="btn-entrar-enlace" onClick={props.onEnter}>Entrar aquí</Cta>
      <TextLink testId="btn-otro-correo" tone="accent" onClick={props.onOtherEmail}>Usar otro correo</TextLink>
    </EntryPage>
  );
}

function EmailStep(props: { rawEmail: string; error: string; busy: boolean; onEmail: (text: string) => void; onSubmit: () => void; doors: Doors }) {
  const { rawEmail, busy, doors } = props;
  return (
    <EntryPage testId="pantalla-entrar">
      <EntryHero size={MARK} title="Entra a tu espacio de trabajo" answer={{ busy }}>Escribe tu correo de trabajo. Te enviamos un código para entrar.</EntryHero>
      <FormCard>
        <FormText testId="input-correo" Icon={Mail} type="email" aria-label="Correo" autoFocus autoComplete="email" placeholder="nombre@empresa.com" value={rawEmail} onChange={(event) => props.onEmail(event.target.value)} onKeyDown={(event) => event.key === 'Enter' && props.onSubmit()} />
      </FormCard>
      <FormError testId="error-acceso" centered text={props.error} />
      <Cta testId="btn-continuar-correo" disabled={!rawEmail.trim()} busy={busy} onClick={props.onSubmit}>{busy ? 'Enviando…' : 'Continuar'}</Cta>
      <Cta testId="btn-entrar-telefono" tone="card" Icon={Smartphone} onClick={doors.onUsePhone}>Entrar con mi número</Cta>
      <div className="mt-4 flex flex-col">
        <TextLink testId="btn-usar-qr" tone="accent" onClick={doors.onUseQr}>Vincular con el código QR del teléfono</TextLink>
        <TextLink testId="btn-sin-espacio" onClick={doors.onUsePersonal}>Usar sin espacio de trabajo</TextLink>
      </div>
    </EntryPage>
  );
}
