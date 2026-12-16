import { Rows3 } from 'lucide-react';
import { RowIcon, RowText, SETTINGS_ROW, SETTINGS_SWITCH } from './SettingsRow';
import { saveGroupsAsList, useGroupsAsList } from './groupsAsList';

/** «Grupos como lista», like Slack (design `s-01`): in this browser; a company space's chats are always a list. */
export function GroupsAsListChoice() {
  const on = useGroupsAsList();
  return (
    <label className={`${SETTINGS_ROW} cursor-pointer`}>
      <RowIcon Icon={Rows3} />
      <RowText title="Grupos como lista" detail={on ? 'Nombre, cargo y hora sobre cada mensaje' : 'Burbujas, como WhatsApp'} />
      <input type="checkbox" role="switch" data-testid="sw-grupos-como-lista" checked={on} onChange={(event) => saveGroupsAsList(event.target.checked)} className={SETTINGS_SWITCH} />
    </label>
  );
}
