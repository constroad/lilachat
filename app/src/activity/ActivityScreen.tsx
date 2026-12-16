import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { ArrowLeft, MessagesSquare } from 'lucide-react-native';
import { ACTIVITY_TABS, activityDaySections, formatChatTimestamp, formatPhoneDisplay, textoDelChipDeHilo, type ActivityItem, type ActivityType, type ClientWorkspace } from '@lilachat/shared';
import { Avatar } from '../ui/Avatar';
import { CardSlice } from '../ui/CardSlice';
import { cardListItems } from '../ui/cardList';
import { ANCHO_MAXIMO_DE_CONTENIDO } from '../ui/disposicion';
import { Modal } from '../ui/Modal';
import { SectionLabel } from '../ui/SectionLabel';
import { Segmentado } from '../ui/Segmentado';
import { useColores } from '../ui/tema';
import { useMargenes } from '../ui/useMargenes';
import { TextoDelMensaje } from '../chat/TextoDelMensaje';
import { activityCache, fetchActivity, useCached } from '../spaces/spaceCache';

const EMPTY: Record<ActivityType, string> = { mentions: 'Nadie te mencionó todavía.', threads: 'Todavía no estás en ningún hilo.', reactions: 'Todavía nadie reaccionó a tus mensajes.' };
const nameOf = (person: { name?: string; phone?: string }) => person.name?.trim() || (person.phone ? formatPhoneDisplay(person.phone) : 'Alguien');
const chatLabel = (item: ActivityItem) => (item.chat.channel ? `#${item.chat.name ?? ''}` : (item.chat.name ?? (item.chat.phone ? formatPhoneDisplay(item.chat.phone) : 'Conversación')));
const itemKey = (item: ActivityItem) => `${item.chatId}:${item.seq}`;
const PERSON_AVATAR_DP = 48;
const THREAD_AVATAR_DP = 28;
/** The whole screen puts the list's end over the system bar; as a tab, the app's bar is already under it. */
const LIST_END_ROOM = 24;
/** On a wide screen the window covers everything: its list keeps a readable width. */
const CENTERED = { flex: 1, width: '100%', maxWidth: ANCHO_MAXIMO_DE_CONTENIDO, alignSelf: 'center' } as const;

type ActivityProps = { /** As a tab of the bar (22/10): no window that slides in. */ embedded?: boolean; visible: boolean; space: ClientWorkspace; jwt: string; myUserId: string; initialTab: ActivityType; onOpen: (item: ActivityItem, tab: ActivityType) => void; onClose: () => void };

/**
 * «Hilos» and «Menciones» of a space (One UI, José 16/12, prototype `hilos`
 * and `menciones`), and «Reacciones»: what is new by day, the rows of a day in
 * one card; a tap opens the chat on the message, or the thread.
 */
export function ActivityScreen(props: ActivityProps) {
  const [tab, setTab] = useState<ActivityType>(props.initialTab);
  useEffect(() => {
    if (props.visible) setTab(props.initialTab);
  }, [props.visible, props.initialTab]);
  const list = <ActivityList {...props} tab={tab} onTab={setTab} />;
  // As a tab, the bar's header already says «Menciones»: no title, no back arrow, no window.
  if (props.embedded) return <View testID="pantalla-actividad" className="flex-1 bg-background pt-1">{list}</View>;
  return (
    <Modal visible={props.visible} animationType="slide" onRequestClose={props.onClose}>
      <ActivityWindow title={ACTIVITY_TABS.find((option) => option.type === tab)?.label ?? ''} onClose={props.onClose}>{list}</ActivityWindow>
    </Modal>
  );
}

function ActivityWindow(props: { title: string; onClose: () => void; children: ReactNode }) {
  const colors = useColores();
  const margins = useMargenes();
  return (
    <View className="flex-1 bg-background">
      <View className="min-h-[62px] flex-row items-center gap-2 px-2" style={{ paddingTop: margins.cabecera }}>
        <Pressable testID="actividad-volver" accessibilityLabel="Volver" onPress={props.onClose} className="h-11 w-11 items-center justify-center rounded-full">
          <ArrowLeft size={22} color={colors['on-surface']} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} className="flex-1 text-[20px] font-extrabold text-on-surface">{props.title}</Text>
      </View>
      <View style={CENTERED}>{props.children}</View>
    </View>
  );
}

function ActivityList(props: ActivityProps & { tab: ActivityType; onTab: (tab: ActivityType) => void }) {
  const { tab } = props;
  const margins = useMargenes();
  // Each tab keeps what it showed: Menciones → Hilos → Menciones no longer goes grey three times (22/10).
  const page = useCached(activityCache, `${props.space.id}:activity:${tab}`, fetchActivity(props.jwt, props.space.id, tab), props.visible);
  const items = page.value?.items ?? null;
  const unread = page.value?.unread ?? { mentions: 0, threads: 0 };
  const error = items ? '' : (page.error ?? '');
  const counts: Partial<Record<ActivityType, number>> = { mentions: unread.mentions, threads: unread.threads };
  const rows = useMemo(
    () =>
      cardListItems(
        activityDaySections(items ?? [], new Date()).map((section) => {
          const fresh = section.items.filter((item) => item.unread).length;
          return { key: section.title, title: section.title, aside: fresh ? `${fresh} ${fresh === 1 ? 'nueva' : 'nuevas'}` : undefined, rows: section.items };
        }),
        itemKey
      ),
    [items]
  );
  const empty = error ? (
    <Text className="mx-6 mt-3 text-[13px] text-error">{error}</Text>
  ) : items === null ? (
    <View className="mx-3 mt-3 h-[348px] rounded-[26px] bg-surface" />
  ) : (
    <Text className="mt-10 px-6 text-center text-[14px] text-on-surface-variant">{EMPTY[tab]}</Text>
  );
  return (
    <>
      <View className="px-3">
        <Segmentado<ActivityType> opciones={ACTIVITY_TABS.map((option) => ({ key: option.type, etiqueta: option.label, testID: `actividad-${option.type}`, cuenta: counts[option.type] }))} valor={tab} onCambiar={props.onTab} />
      </View>
      <FlashList
        // A new list per tab: each starts at its top.
        key={tab}
        testID="lista-actividad"
        data={rows}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.kind}
        contentContainerStyle={{ paddingBottom: (props.embedded ? 0 : margins.pie) + LIST_END_ROOM }}
        ListEmptyComponent={empty}
        renderItem={({ item }) =>
          item.kind === 'label' ? (
            <SectionLabel title={item.title} aside={item.aside} />
          ) : (
            <CardSlice first={item.first} last={item.last}>
              <ActivityRow item={item.row} tab={tab} myUserId={props.myUserId} onOpen={() => props.onOpen(item.row, tab)} />
            </CardSlice>
          )
        }
      />
    </>
  );
}

type RowProps = { item: ActivityItem; myUserId: string };

/** Who, where and when, and the message with its mentions; a thread puts its channel on top and its replies below (prototype). */
function ActivityRow({ item, tab, myUserId, onOpen }: RowProps & { tab: ActivityType; onOpen: () => void }) {
  const colors = useColores();
  const thread = tab === 'threads';
  return (
    <Pressable testID={`actividad-item-${item.seq}`} onPress={onOpen} android_ripple={{ color: colors.outline }} className={`flex-row gap-3 px-4 ${thread ? 'py-3.5' : 'min-h-[68px] py-2.5'}`}>
      <Avatar nombre={nameOf(item.author)} tamano={thread ? THREAD_AVATAR_DP : PERSON_AVATAR_DP} />
      <View className="min-w-0 flex-1">
        {thread ? <ThreadText item={item} myUserId={myUserId} /> : <MentionText item={item} myUserId={myUserId} />}
      </View>
      {thread ? <UnreadDot show={item.unread} /> : null}
    </Pressable>
  );
}

function ThreadText({ item, myUserId }: RowProps) {
  const colors = useColores();
  return (
    <>
      <Text numberOfLines={1} className="text-[12px] font-bold text-on-surface-variant">{chatLabel(item)}</Text>
      <Text numberOfLines={1} className="text-[16px] font-bold text-on-surface">{nameOf(item.author)}</Text>
      <MessageBody item={item} myUserId={myUserId} />
      <View className="mt-1 flex-row items-center gap-1">
        <MessagesSquare size={15} color={colors.primary} />
        <Text numberOfLines={1} className="min-w-0 flex-1 text-[13px] font-bold text-primary">{`${textoDelChipDeHilo({ respuestas: item.thread?.replies ?? 0 })} · ${formatChatTimestamp(item.thread?.lastAt ?? item.at)}`}</Text>
      </View>
    </>
  );
}

function MentionText({ item, myUserId }: RowProps) {
  return (
    <>
      <View className="flex-row items-center gap-2">
        <Text numberOfLines={1} className="min-w-0 flex-1 text-[16px] font-bold text-on-surface">
          {nameOf(item.author)}
          <Text className="text-[13px] font-semibold text-on-surface-variant">{` en ${chatLabel(item)}`}</Text>
        </Text>
        <Text className="text-[12px] text-on-surface-variant">{formatChatTimestamp(item.at)}</Text>
        <UnreadDot show={item.unread} />
      </View>
      <MessageBody item={item} myUserId={myUserId} />
      {item.reactions?.length ? (
        <View className="mt-1.5 flex-row flex-wrap gap-1.5">
          {item.reactions.map((reaction) => <Text key={reaction.emoji} className="rounded-full bg-background px-2.5 py-1 text-[13px] text-on-surface">{`${reaction.emoji} ${reaction.count}`}</Text>)}
        </View>
      ) : null}
    </>
  );
}

const UnreadDot = ({ show }: { show: boolean }) => (show ? <View accessibilityLabel="Sin leer" className="mt-1 h-2.5 w-2.5 rounded-full bg-badge" /> : null);

function MessageBody({ item, myUserId }: RowProps) {
  if (!item.body) return null;
  // Its spans are nested texts: outside a <Text> the words after a mention are dropped.
  return (
    <Text className="mt-0.5 text-[14px] leading-[20px] text-on-surface-variant">
      <TextoDelMensaje texto={item.body} menciones={item.menciones} yo={myUserId} enBurbujaPropia={false} id={`actividad-${item.chatId}-${item.seq}`} />
    </Text>
  );
}
