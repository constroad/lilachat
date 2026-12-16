import { useEffect, useState } from 'react';
import { Text } from 'react-native';
import { blockActionLabel, blockConfirmText } from '@lilachat/shared';
import { blockPerson, unblockPerson } from '../settings/blockedApi';
import { ActionCard } from './ActionCard';
import { Alert } from '../ui/ask/alert';

/**
 * «Bloquear a …» in a 1:1's info (pending 9), like WhatsApp: blocking asks
 * first; unblocking does not. The server closes the chat both ways.
 */
export function BlockContactCard(props: { jwt: string; personId: string; name: string; blockedByMe: boolean }) {
  const [blocked, setBlocked] = useState(props.blockedByMe);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setBlocked(props.blockedByMe);
  }, [props.blockedByMe]);

  const apply = async (next: boolean) => {
    setBusy(true);
    setError('');
    const outcome = next ? await blockPerson(props.jwt, props.personId) : await unblockPerson(props.jwt, props.personId);
    setBusy(false);
    if (outcome.ok) setBlocked(next);
    else setError(outcome.message);
  };
  const onPress = () => {
    if (blocked) return void apply(false);
    Alert.alert(blockActionLabel(false, props.name), blockConfirmText(props.name), [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Bloquear', style: 'destructive', onPress: () => void apply(true) },
    ]);
  };

  return (
    <>
      <ActionCard testID="btn-bloquear-contacto" label={blockActionLabel(blocked, props.name)} danger={!blocked} disabled={busy} onPress={onPress} />
      {error ? <Text className="mx-6 mt-1 text-[13px] text-error">{error}</Text> : null}
    </>
  );
}
