import { useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { CATEGORIES_SETTING_TITLE, categoriesSettingHint } from '@lilachat/shared';
import { SettingsSwitchRow } from '../../ui/SettingsRow';
import { saveLinkSorting } from '../links/linkNotesApi';

/**
 * «Categorías» in a chat's settings (José 18/11 for notes chats; any 1:1 or
 * channel since 30/11): off by default. Turning it on, Lila reads the links
 * already in the chat and sorts them; the chat list then says `linksSorted`
 * and the header shows the icon of the page «Enlaces». In a channel only its admins
 * move it (`canChange`); the server checks it too.
 */
export function LinkSortingRow(props: { chatId: string; jwt: string; on: boolean; canChange?: boolean; onNotice: (text: string) => void }) {
  const canChange = props.canChange !== false;
  const [on, setOn] = useState(props.on);
  const [saving, setSaving] = useState(false);
  const [justTurnedOn, setJustTurnedOn] = useState(false);
  useEffect(() => {
    setOn(props.on);
  }, [props.on]);
  const change = async (next: boolean) => {
    setOn(next);
    setSaving(true);
    const response = await saveLinkSorting(props.jwt, props.chatId, next);
    setSaving(false);
    if (response.ok) return setJustTurnedOn(next);
    setOn(!next);
    props.onNotice(response.message);
  };
  return (
    <SettingsSwitchRow testId="fila-ordenar-enlaces" switchId="interruptor-ordenar-enlaces" Icon={FolderOpen} title={CATEGORIES_SETTING_TITLE} detail={categoriesSettingHint({ canChange, justTurnedOn })} checked={on} disabled={saving || !canChange} onChange={() => void change(!on)} />
  );
}
