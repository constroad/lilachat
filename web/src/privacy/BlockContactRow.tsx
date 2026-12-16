import { useEffect, useState } from 'react';
import { BLOCK_CONFIRM_DETAIL, blockActionLabel, blockConfirmTitle } from '@lilachat/shared';
import { SETTINGS_DANGER } from '../ui/SettingsRow';
import { useConfirm } from '../ui/useConfirm';
import { blockPerson, unblockPerson } from './blockedApi';

/** «Bloquear a …» in a 1:1's info (pending 9): blocking asks first, unblocking does not. */
export function BlockContactRow(props: { jwt: string; personId: string; name: string; blockedByMe: boolean; onNotice: (text: string) => void }) {
  const [blocked, setBlocked] = useState(props.blockedByMe);
  const [busy, setBusy] = useState(false);
  const confirm = useConfirm();
  useEffect(() => {
    setBlocked(props.blockedByMe);
  }, [props.blockedByMe]);
  const toggle = async () => {
    if (!blocked && !(await confirm.ask({ title: blockConfirmTitle(props.name), text: BLOCK_CONFIRM_DETAIL, confirmLabel: 'Bloquear' }))) return;
    setBusy(true);
    const outcome = blocked ? await unblockPerson(props.jwt, props.personId) : await blockPerson(props.jwt, props.personId);
    setBusy(false);
    if (outcome.ok) setBlocked(!blocked);
    else props.onNotice(outcome.message);
  };
  return (
    <>
      {confirm.dialog}
      <button type="button" data-testid="btn-bloquear-contacto" disabled={busy} onClick={() => void toggle()} className={`${SETTINGS_DANGER} ${blocked ? '!text-primary' : ''}`}>
        {blockActionLabel(blocked, props.name)}
      </button>
    </>
  );
}
