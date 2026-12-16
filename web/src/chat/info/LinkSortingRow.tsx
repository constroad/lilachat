import { useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';
import { CATEGORIES_SETTING_TITLE, categoriesSettingHint } from '@lilachat/shared';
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
    <label data-testid="fila-ordenar-enlaces" className={`mt-2 flex min-h-[64px] items-center gap-4 bg-surface px-6 py-2 ${canChange ? 'cursor-pointer' : ''}`}>
      <FolderOpen size={18} className="shrink-0 text-on-surface-variant" />
      <span className="min-w-0 flex-1">
        <span className="block text-[15px]">{CATEGORIES_SETTING_TITLE}</span>
        <span className="block text-[12px] text-on-surface-variant">{categoriesSettingHint({ canChange, justTurnedOn })}</span>
      </span>
      <input type="checkbox" role="switch" data-testid="interruptor-ordenar-enlaces" checked={on} disabled={saving || !canChange} onChange={() => void change(!on)} className="h-5 w-5 accent-primary" />
    </label>
  );
}
