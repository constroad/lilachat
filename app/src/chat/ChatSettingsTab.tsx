import { View } from 'react-native';
import { categoriesAllowedIn } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { ShareChannelCard } from '../spaces/SharedChannelsApp';
import { GrupoDeAjustes } from '../ui/FilaDeAjuste';
import { SectionLabel } from '../ui/SectionLabel';
import { AjustesDelChat, chatToolsOf } from './AjustesDelChat';
import { BlockContactCard } from './BlockContactCard';
import type { ChatDetail } from './chatDetail';
import { BirthdaysRow, CategoriesRow, ChannelVisibilityRow, GroupFunRow } from './GroupFunCard';
import { GroupPermissionsCard } from './GroupPermissionsCard';
import { RecordatoriosDelGrupo } from './RecordatoriosDelGrupo';
import { RoutinesCard } from './RoutinesCard';
import type { MuteSetting } from './useMuteSetting';

type Props = { chatId: string; name: string; detail: ChatDetail; credential: Credential; mute: MuteSetting; busy: boolean; onNotice: (text: string) => void; onLeave: () => Promise<void> };

/** «Ajustes» of the chat info (One UI, José 16/12): what each kind of chat has, in cards of rows; what is not undone goes last. */
export function ChatSettingsTab(props: Props) {
  const { chatId, detail, credential, name } = props;
  const { jwt } = credential;
  const isGroup = detail.kind === 'group';
  const isDraft = detail.kind === 'notas';
  const isAdmin = detail.members.some((member) => member.esYo && member.role === 'admin');
  const other = detail.kind === 'direct' ? detail.members.find((member) => !member.esYo) : undefined;
  return (
    <>
      <ForEveryone {...props} isGroup={isGroup} isAdmin={isAdmin} />
      {isGroup ? <GroupPermissionsCard chatId={chatId} jwt={jwt} permissions={detail.memberPermissions} isAdmin={isAdmin} /> : null}
      {isDraft ? null : <RoutinesCard chatId={chatId} jwt={jwt} isDirect={detail.kind === 'direct'} name={name} quietHours={detail.routines?.quietHours} contactNote={detail.routines?.contactNote} />}
      {/* 20/10: también en un 1:1 y en un borrador (ahí cualquiera los administra); no en un chat secreto. */}
      {detail.encrypted ? null : <RecordatoriosDelGrupo chatId={chatId} nombreDelGrupo={name} credential={credential} esGrupo={isGroup} soyAdmin={!isGroup || isAdmin} />}
      {/* Un borrador no tiene avisos que silenciar ni cifrado que explicar. */}
      {isDraft ? null : <AjustesDelChat esGrupo={isGroup} canal={Boolean(detail.channel)} cifrado={detail.encrypted} tools={chatToolsOf(detail, chatId, jwt, props.onNotice)} mute={props.mute} accionando={props.busy} onSalir={props.onLeave} />}
      {other ? <BlockContactCard jwt={jwt} personId={other.id} name={name} blockedByMe={detail.blockedByMe === true} /> : null}
    </>
  );
}

/** The switches that change the chat for everyone in it, in one card, and sharing a channel with other spaces. */
function ForEveryone({ chatId, detail, credential: { jwt }, isGroup, isAdmin }: Props & { isGroup: boolean; isAdmin: boolean }) {
  const { channel } = detail;
  const rows = [
    channel ? <ChannelVisibilityRow key="visibility" chatId={chatId} jwt={jwt} isPrivate={channel.visibility === 'private'} isAdmin={isAdmin} isGeneral={channel.general} /> : null,
    isGroup ? <GroupFunRow key="fun" chatId={chatId} jwt={jwt} allowed={detail.funAllowed === true} isAdmin={isAdmin} /> : null,
    categoriesAllowedIn(detail) ? <CategoriesRow key="categories" chatId={chatId} jwt={jwt} on={detail.linksSorted === true} chat={detail} isAdmin={isAdmin} /> : null,
    detail.kind === 'notas' ? null : <BirthdaysRow key="birthdays" chatId={chatId} jwt={jwt} on={detail.birthdaysOn === true} isGroup={isGroup} isAdmin={isAdmin} />,
  ].filter((row) => row !== null);
  return (
    <>
      {channel ? <ShareChannelCard jwt={jwt} chatId={chatId} channelName={detail.name ?? ''} ownerSpaceId={channel.workspaceId} isGeneral={channel.general} /> : null}
      {rows.length ? (
        <>
          <SectionLabel title={isGroup ? 'Para todos' : 'En este chat'} />
          <View className="mx-3">
            <GrupoDeAjustes>{rows}</GrupoDeAjustes>
          </View>
        </>
      ) : null}
    </>
  );
}
