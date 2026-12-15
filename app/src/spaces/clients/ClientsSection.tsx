import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Archive, Building2, ChevronDown, ChevronRight } from 'lucide-react-native';
import { CLIENTS_PAGE, CLIENTS_PREVIEW, clientRowSubtitle, formatChatTimestamp, pageLiveClients, type ClientEntry } from '@lilachat/shared';
import type { ChatSummary } from '../../api/client';
import { CARD_CLASS, SECTION_CLASS, SECTION_HEADER_CLASS, SECTION_LABEL_CLASS } from '../../ui/oneUi';
import { useColores } from '../../ui/tema';
import { ClientPicker } from './ClientPicker';

type Entry = ClientEntry<ChatSummary>;

/**
 * «CLIENTES · N» in the space list (design f-01): one row per live client
 * with its open services and last order, and the row «Archivados · N
 * clientes · X sin leer». Hidden for someone in no client channel. It starts
 * with the newest four (José 29/10) and «Ver más» opens ten more. On top, the
 * picker searches all of them and creates a client (José 30/10).
 */
export function ClientsSection(props: { jwt: string; spaceId: string; live: Entry[]; query: string; archived: Entry[]; archivedUnread: number; folded: boolean; onToggle: () => void; openChatId: string | null; onOpen: (chat: ChatSummary) => void; onArchived: () => void }) {
  const colors = useColores();
  const [shown, setShown] = useState(CLIENTS_PREVIEW);
  if (props.live.length === 0 && props.archived.length === 0) return null;
  const now = new Date();
  const page = pageLiveClients(props.live, { query: props.query, shown, archived: props.archived });
  return (
    <View testID="seccion-clientes" className={SECTION_CLASS}>
      <Pressable testID="plegar-clientes" onPress={props.onToggle} className={SECTION_HEADER_CLASS}>
        <Building2 size={16} color={colors['on-surface-variant']} />
        <Text className={`ml-1 flex-1 ${SECTION_LABEL_CLASS}`}>{`Clientes · ${props.live.length}`}</Text>
        {props.folded ? <ChevronRight size={18} color={colors['on-surface-variant']} /> : <ChevronDown size={18} color={colors['on-surface-variant']} />}
      </Pressable>
      {props.folded ? null : (
        <View className={CARD_CLASS}>
          {props.query ? null : <ClientPicker jwt={props.jwt} spaceId={props.spaceId} live={props.live} archived={props.archived} onOpen={props.onOpen} onArchived={props.onArchived} />}
          {page.entries.map((entry) => <ClientRow key={entry.client.id} entry={entry} now={now} open={entry.client.chat_id === props.openChatId} onOpen={props.onOpen} />)}
          {props.query && page.entries.length === 0 ? <Text className="px-4 py-2 text-[13px] text-on-surface-variant">Ningún cliente con ese nombre.</Text> : null}
          {page.hidden > 0 ? (
            <Pressable testID="clientes-ver-mas" onPress={() => setShown((before) => before + CLIENTS_PAGE)} className="min-h-[48px] justify-center px-4">
              <Text className="text-[15px] font-bold text-primary">{`Ver más · ${page.hidden}`}</Text>
            </Pressable>
          ) : null}
          {props.archived.length > 0 ? (
            <Pressable testID="clientes-archivados" onPress={props.onArchived} android_ripple={{ color: colors.outline }} className="min-h-[52px] flex-row items-center gap-3 px-4">
              <Archive size={20} color={colors['on-surface-variant']} />
              <Text numberOfLines={1} className="flex-1 text-[15px] text-on-surface">{`Archivados · ${props.archived.length} ${props.archived.length === 1 ? 'cliente' : 'clientes'}`}</Text>
              {props.archivedUnread > 0 ? <Text className="text-[14px] font-semibold text-primary">{`${props.archivedUnread} sin leer`}</Text> : null}
              <ChevronRight size={18} color={colors['on-surface-variant']} />
            </Pressable>
          ) : null}
        </View>
      )}
    </View>
  );
}

export function ClientRow(props: { entry: Entry; now: Date; open: boolean; onOpen: (chat: ChatSummary) => void }) {
  const colors = useColores();
  const { client, chat } = props.entry;
  const unread = (chat?.unread ?? 0) > 0;
  return (
    <Pressable testID={`cliente-fila-${client.id}`} disabled={!chat} onPress={() => chat && props.onOpen(chat)} android_ripple={{ color: colors.outline }} className={`min-h-[66px] flex-row items-center gap-3 px-4 py-2 ${props.open ? 'bg-primary/10' : ''}`}>
      {/* A client's tile is the ink of the theme (One UI, 15/12): black in light, light in dark. */}
      <View className="h-11 w-11 items-center justify-center rounded-[15px] bg-on-surface">
        <Building2 size={20} color={colors.surface} />
      </View>
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className={`text-[16px] text-on-surface ${unread ? 'font-bold' : 'font-semibold'}`}>{client.name}</Text>
        <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{clientRowSubtitle(client, props.now)}</Text>
      </View>
      <View className="items-end gap-1">
        {chat?.lastMessage ? <Text className={`text-[12px] ${unread ? 'font-semibold text-primary' : 'text-on-surface-variant'}`}>{formatChatTimestamp(chat.lastMessage.at)}</Text> : null}
        {unread ? <View className="h-6 min-w-[24px] items-center justify-center rounded-full bg-primary px-1.5"><Text className="text-[12px] font-bold text-on-primary">{chat?.unread}</Text></View> : null}
      </View>
    </Pressable>
  );
}
