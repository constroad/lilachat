import { useState } from 'react';
import { View } from 'react-native';
import { Mail, Smartphone } from 'lucide-react-native';
import { requestEmailSignIn } from '../api/client';
import { Cta, TextLink } from '../ui/form/FormActions';
import { FormCard, FormError, FormText } from '../ui/form/FormCard';
import { FormPage } from '../ui/form/FormPage';
import { EntryHero } from './EntryHero';
import { LegalLinks } from './LegalLinks';
import { normalizeEmailInput } from './machine';

const MARK = 88;

/**
 * «Entra a tu espacio de trabajo» (José 16/12, prototype `correo`): the first screen, like Slack's. The
 * email and its code first; the phone stays one tap away, and a discreet link keeps the personal use. It
 * always moves on with the generic answer: this screen cannot know who has an account.
 */
export function WorkspaceEntryScreen(props: { onCodeRequested: (email: string) => void; onUsePhone: () => void; onUsePersonal: () => void }) {
  const [rawEmail, setRawEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const email = normalizeEmailInput(rawEmail);

  const submit = async () => {
    if (!email || sending) return;
    setSending(true);
    setError('');
    const result = await requestEmailSignIn(email);
    setSending(false);
    if (!result.ok) return setError(result.status === 'network' ? 'Sin conexión. Revisa tu internet e inténtalo de nuevo.' : 'No se pudo enviar el código. Inténtalo de nuevo.');
    props.onCodeRequested(email);
  };

  return (
    <FormPage testID="pantalla-entrar">
      <View className="flex-[0.7]" />
      <EntryHero size={MARK} title="Entra a tu espacio de trabajo" text="Escribe tu correo de trabajo. Te enviamos un código para entrar." answer={{ busy: sending }} />
      <FormCard>
        <FormText
          testID="input-correo"
          Icon={Mail}
          accessibilityLabel="Correo"
          placeholder="nombre@empresa.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="email"
          returnKeyType="go"
          value={rawEmail}
          onChangeText={(text) => {
            setRawEmail(text);
            setError('');
          }}
          onSubmitEditing={() => void submit()}
        />
      </FormCard>
      <FormError testID="error-correo" centered text={error} />
      <Cta testID="btn-continuar-correo" label={sending ? 'Enviando…' : 'Continuar'} disabled={!email} busy={sending} spinner={false} onPress={() => void submit()} />
      <Cta testID="btn-entrar-telefono" tone="card" Icon={Smartphone} label="Entrar con mi número" onPress={props.onUsePhone} />
      <View className="min-h-4 flex-1" />
      <TextLink testID="btn-sin-espacio" label="Usar sin espacio de trabajo" onPress={props.onUsePersonal} />
      <LegalLinks />
    </FormPage>
  );
}
