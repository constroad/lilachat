import { useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { categoriesAllowedIn, categoryActionAllowed, leaveLabel, memberMay, mutedUntilText, NOTIFICATION_LEVEL_TEXT, type NotificationLevel } from '@lilachat/shared';
import { BlockContactRow } from '../../privacy/BlockContactRow';
import { RoutinesRow } from '../../routines/RoutinesRow';
import { useMySpaces } from '../../spaces/currentSpace';
import { ShareChannelRow } from '../../spaces/SharedChannelsWeb';
import { ListCard } from '../../ui/ListCard';
import { SETTINGS_DANGER, SettingsCard, SettingsRow, SettingsSwitchRow } from '../../ui/SettingsRow';
import type { ChatAction } from '../menuDelChat';
import type { ChatSummary } from '../types';
import type { DetalleDelChat } from '../useDetalleDelChat';
import { BirthdaysRow } from './BirthdaysRow';
import { ChannelVisibilityRow } from './ChannelVisibilityRow';
import { DeleteChannelRow, useChannelDeletable } from './DeleteChannelRow';
import { DisappearingRow } from './DisappearingRow';
import { ExportChatRow } from './ExportChatRow';
import { GroupFunRow } from './GroupFunRow';
import { GroupPermissionsRow } from './GroupPermissionsRow';
import { LinkSortingRow } from './LinkSortingRow';
import { NotificationLevelDialog } from './NotificationLevelDialog';

type Shared = { chat: ChatSummary; detalle: DetalleDelChat | null; jwt: string; onNotice: (text: string) => void };

export const isSecretChat = (chat: ChatSummary, detalle: DetalleDelChat | null): boolean => chat.encrypted === true || detalle?.secreto === true;
const isAdminOf = (detalle: DetalleDelChat | null): boolean => Boolean(detalle?.soyAdmin);
const roleOf = (detalle: DetalleDelChat | null) => (isAdminOf(detalle) ? 'admin' : 'member');
const isChannelChat = (chat: ChatSummary, detalle: DetalleDelChat | null): boolean => Boolean(chat.channel || detalle?.channel);
/** A list stamps the space it is looked from on the chat; a shared channel's owner comes with it or with the detail (local E2E 11/11). */
const ownerSpaceOf = (chat: ChatSummary, detalle: DetalleDelChat | null): string | undefined => chat.sharedFrom?.workspaceId ?? detalle?.channel?.ownerSpaceId ?? chat.workspaceId;

/** «Ajustes» of a chat's info: its notices, its options, what its members may do, and leaving it. */
export function ChatSettingsTab(props: Shared & {
  canLeave: boolean;
  canDelete: boolean;
  onLevel: (chat: ChatSummary, level: NotificationLevel) => void;
  onChatAction: (chat: ChatSummary, action: ChatAction) => void;
  /** Leaving and deleting are asked first. */
  onAsk: (action: ChatAction) => void;
  onDeleted: () => void;
}) {
  const { chat, detalle, jwt, onNotice } = props;
  const shared: Shared = { chat, detalle, jwt, onNotice };
  return (
    <>
      <NoticesCard chat={chat} muted={Boolean(chat.muted ?? detalle?.silenciado)} onLevel={props.onLevel} onChatAction={props.onChatAction} />
      <Routines {...shared} />
      {chat.kind === 'group' ? <GroupPermissionsRow chatId={chat.id} jwt={jwt} permissions={detalle?.memberPermissions} isAdmin={isAdminOf(detalle)} onAviso={onNotice} /> : null}
      <SettingsCard>
        {isChannelChat(chat, detalle) ? <ChannelRows {...shared} /> : null}
        {chat.kind === 'notas' ? null : <PeopleRows {...shared} />}
        <ContentRows {...shared} />
      </SettingsCard>
      <ListCard kind="plain">
        {props.canLeave ? <button type="button" data-testid="btn-salir-del-grupo" onClick={() => props.onAsk('salir')} className={SETTINGS_DANGER}>{leaveLabel(isChannelChat(chat, detalle))}</button> : null}
        <BlockOther {...shared} />
        {props.canDelete ? <button type="button" data-testid="btn-eliminar-desde-info" onClick={() => props.onAsk('eliminar')} className={SETTINGS_DANGER}>Eliminar chat</button> : null}
        <DeleteChannel {...shared} onDeleted={props.onDeleted} />
      </ListCard>
    </>
  );
}

function NoticesCard(props: { chat: ChatSummary; muted: boolean; onLevel: (chat: ChatSummary, level: NotificationLevel) => void; onChatAction: (chat: ChatSummary, action: ChatAction) => void }) {
  if (props.chat.kind === 'group') return <NoticeLevelCard {...props} />;
  return props.chat.kind === 'direct' ? <MuteCard {...props} /> : null;
}

/** The other person of a 1:1. */
const otherOf = (chat: ChatSummary, detalle: DetalleDelChat | null) => (chat.kind === 'direct' && detalle ? [...detalle.miembros.values()].find((member) => !member.esYo) : undefined);

function Routines({ chat, detalle, jwt, onNotice }: Shared) {
  if (chat.kind === 'notas') return null;
  const routines = detalle?.routines;
  return <RoutinesRow chatId={chat.id} jwt={jwt} isDirect={chat.kind === 'direct'} name={otherOf(chat, detalle)?.nombre ?? chat.name ?? ''} quietHours={routines?.quietHours} contactNote={routines?.contactNote} onNotice={onNotice} />;
}

function BlockOther({ chat, detalle, jwt, onNotice }: Shared) {
  const other = otherOf(chat, detalle);
  return other ? <BlockContactRow jwt={jwt} personId={other.id} name={other.nombre} blockedByMe={detalle?.blockedByMe === true} onNotice={onNotice} /> : null;
}

/** E3b: a group's notification level. */
function NoticeLevelCard(props: { chat: ChatSummary; muted: boolean; onLevel: (chat: ChatSummary, level: NotificationLevel) => void }) {
  const [choosing, setChoosing] = useState(false);
  const level: NotificationLevel = props.chat.avisos ?? (props.muted ? 'menciones' : 'todo');
  return (
    <>
      <SettingsCard>
        <SettingsRow testId="btn-avisos" Icon={level === 'todo' ? Bell : BellOff} title="Avisos" value={NOTIFICATION_LEVEL_TEXT[level].title} onClick={() => setChoosing(true)} />
      </SettingsCard>
      {choosing ? (
        <NotificationLevelDialog
          level={level}
          onChoose={(next) => {
            setChoosing(false);
            props.onLevel(props.chat, next);
          }}
          onClose={() => setChoosing(false)}
        />
      ) : null}
    </>
  );
}

function MuteCard({ chat, muted, onChatAction }: { chat: ChatSummary; muted: boolean; onChatAction: (chat: ChatSummary, action: ChatAction) => void }) {
  const until = muted && chat.mutedUntil ? <span data-testid="silenciado-hasta">{mutedUntilText(chat.mutedUntil, new Date())}</span> : undefined;
  return (
    <SettingsCard>
      <SettingsSwitchRow switchId="interruptor-silenciar" Icon={muted ? BellOff : Bell} title="Silenciar notificaciones" detail={until} checked={muted} onChange={() => onChatAction(chat, muted ? 'reactivar' : 'silenciar')} />
    </SettingsCard>
  );
}

/** Who sees the channel: the other spaces and, in its own, everyone or only its members. */
function ChannelRows({ chat, detalle, jwt, onNotice }: Shared) {
  const { spaces } = useMySpaces(jwt);
  const isGeneral = Boolean(detalle?.channel?.general);
  const isPrivate = detalle?.channel ? detalle.channel.isPrivate : chat.channel?.visibility === 'private';
  return (
    <>
      {chat.channel && chat.workspaceId ? <ShareChannelRow jwt={jwt} chatId={chat.id} channelName={chat.name ?? ''} ownerSpaceId={ownerSpaceOf(chat, detalle) ?? chat.workspaceId} spaces={spaces} isGeneral={isGeneral} /> : null}
      <ChannelVisibilityRow chatId={chat.id} jwt={jwt} isPrivate={isPrivate} isAdmin={isAdminOf(detalle)} isGeneral={isGeneral} onNotice={onNotice} />
    </>
  );
}

function PeopleRows({ chat, detalle, jwt, onNotice }: Shared) {
  const isGroup = chat.kind === 'group';
  const isAdmin = isAdminOf(detalle);
  return (
    <>
      {isGroup ? <GroupFunRow chatId={chat.id} jwt={jwt} allowed={Boolean(chat.funAllowed ?? detalle?.funAllowed)} isAdmin={isAdmin} onAviso={onNotice} /> : null}
      {isChannelChat(chat, detalle) || detalle?.secreto ? null : <DisappearingRow chatId={chat.id} jwt={jwt} seconds={detalle?.disappearSeconds ?? 0} canChange={!isGroup || memberMay({ permission: 'editInfo', role: roleOf(detalle), permissions: detalle?.memberPermissions })} onAviso={onNotice} />}
      <BirthdaysRow chatId={chat.id} jwt={jwt} on={Boolean(chat.birthdaysOn ?? detalle?.birthdaysOn)} canChange={!isGroup || isAdmin} isGroup={isGroup} onAviso={onNotice} />
    </>
  );
}

function ContentRows({ chat, detalle, jwt, onNotice }: Shared) {
  // José 30/11: «Categorías» in any notes chat, 1:1 or channel; in a channel only its admins switch it.
  const categoriesChat = { kind: chat.kind, channel: chat.channel ?? detalle?.channel, encrypted: isSecretChat(chat, detalle) };
  return (
    <>
      {categoriesAllowedIn(categoriesChat) ? <LinkSortingRow chatId={chat.id} jwt={jwt} on={Boolean(chat.linksSorted)} canChange={categoryActionAllowed({ chat: categoriesChat, role: roleOf(detalle), action: 'toggle' })} onNotice={onNotice} /> : null}
      {detalle?.secreto ? null : <ExportChatRow chatId={chat.id} jwt={jwt} onNotice={onNotice} />}
    </>
  );
}

function DeleteChannel({ chat, detalle, jwt, onNotice, onDeleted }: Shared & { onDeleted: () => void }) {
  const canDelete = useChannelDeletable({ jwt, chatId: chat.id, workspaceId: ownerSpaceOf(chat, detalle), isChannel: isChannelChat(chat, detalle), isGeneral: Boolean(detalle?.channel?.general) });
  return <DeleteChannelRow chatId={chat.id} workspaceId={chat.workspaceId ?? ''} name={chat.name ?? 'canal'} jwt={jwt} canDelete={canDelete} onNotice={onNotice} onDeleted={onDeleted} />;
}
