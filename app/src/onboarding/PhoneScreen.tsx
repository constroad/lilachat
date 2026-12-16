import { useState } from 'react';
import { normalizePeruPhone } from '@lilachat/shared';
import { requestOtp } from '../api/client';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormError } from '../ui/form/FormCard';
import { FormPage } from '../ui/form/FormPage';
import { EntryHero } from './EntryHero';
import { PhoneField } from './PhoneField';
import { useHardwareBack } from './useHardwareBack';

const MARK = 72;

/**
 * «¿Cuál es tu número?» (José 16/12, prototype `telefono`). It ALWAYS goes on to the code with the
 * generic answer: this screen does not know, and cannot know, who is invited.
 */
export function PhoneScreen({ onCodeRequested, onBack }: { onCodeRequested: (phone: string) => void; onBack: () => void }) {
  const [digits, setDigits] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const phone = normalizePeruPhone(digits);
  useHardwareBack(onBack);

  const submit = async () => {
    if (!phone || sending) return;
    setSending(true);
    setError('');
    const result = await requestOtp(phone);
    setSending(false);
    if (!result.ok && result.status === 'network') return setError('Sin conexión. Revisa tu internet e inténtalo de nuevo.');
    onCodeRequested(phone);
  };

  const footer = (
    <>
      <Cta testID="btn-continuar" label={sending ? 'Enviando…' : 'Enviar código'} disabled={!phone} busy={sending} spinner={false} onPress={() => void submit()} />
      <TextLink testID="btn-entrar-correo" label="Entrar con mi correo" onPress={onBack} />
    </>
  );
  return (
    <FormPage testID="pantalla-telefono" backTestID="btn-atras-telefono" onBack={onBack} footer={footer}>
      <EntryHero size={MARK} title="¿Cuál es tu número?" text="Te enviamos un código para confirmar que es tuyo." answer={{ busy: sending }} />
      <PhoneField
        digits={digits}
        valid={Boolean(phone)}
        onChange={(next) => {
          setDigits(next);
          setError('');
        }}
        onSubmit={() => void submit()}
      />
      <FormError testID="error-telefono" centered text={error} />
    </FormPage>
  );
}
