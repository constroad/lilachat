import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { FlashList } from '@shopify/flash-list';
import { ArrowLeft, MessageCircle, Phone, Search, UserPlus, type LucideIcon } from 'lucide-react-native';
import { directoryAreas, directorySections, filterMembers, formatPhoneDisplay, membersLabel, peopleInSpace, type ClientWorkspace, type ClientWorkspaceMember } from '@lilachat/shared';
import { Modal } from '../ui/Modal';
import { CardSlice } from '../ui/CardSlice';
import { cardListItems } from '../ui/cardList';
import { ANCHO_MAXIMO_DE_CONTENIDO } from '../ui/disposicion';
import { CARD_CLASS, SECTION_CLASS } from '../ui/oneUi';
import { SectionLabel } from '../ui/SectionLabel';
import { useColores } from '../ui/tema';
import { useMargenes } from '../ui/useMargenes';
import { useOnlineIds } from '../chat/presenceStore';
import { SpaceLogo } from './SpaceSwitcherSheet';
import { MemberAvatar, memberName } from './memberUi';
import { fetchMembers, membersCache, useCached } from './spaceCache';

/** The round button of a header or a row (prototype `.ib`), at 44. Literal, so NativeWind sees it. */
const ROUND_BUTTON = 'h-11 w-11 items-center justify-center rounded-full';
const PERSON_AVATAR_DP = 48;
/** On a wide screen the window covers everything: its list keeps a readable width. */
const CENTERED = { flex: 1, width: '100%', maxWidth: ANCHO_MAXIMO_DE_CONTENIDO, alignSelf: 'center' } as const;

type DirectoryProps = {
  space: ClientWorkspace;
  jwt: string;
  myUserId: string;
  picking?: boolean;
  /** As a tab of the bar (22/10): no window that slides in, and the shell's header says «Directorio», how many and «Invitar». */
  embedded?: boolean;
  onOpenMember: (member: ClientWorkspaceMember) => void;
  onMessage: (member: ClientWorkspaceMember) => void;
  /** Calls them in this space's 1:1; not offered while picking who to write to. */
  onCall: (member: ClientWorkspaceMember) => void;
  onInvite?: () => void;
  onClose: () => void;
};

/**
 * «Directorio» of a space (One UI, José 16/12, prototype `directorio`): its
 * active people by area, or by role where no areas are used, searched by name,
 * title, area or phone, each with a button to write to them and to call them.
 * As a picker («Nuevo mensaje directo») a tap writes at once.
 */
export function DirectoryScreen(props: DirectoryProps) {
  const { space, picking, myUserId } = props;
  const margins = useMargenes();
  const online = useOnlineIds();
  // What this space's directory already showed paints at once and refreshes behind (22/10).
  const directory = useCached(membersCache, `${space.id}:members`, fetchMembers(props.jwt, space.id));
  const members = directory.value ?? null;
  const error = members ? '' : (directory.error ?? '');
  const [query, setQuery] = useState('');
  const [area, setArea] = useState<string | null>(null);
  const people = useMemo(() => (members ?? []).filter((member) => !picking || member.userId !== myUserId), [members, picking, myUserId]);
  const items = useMemo(() => cardListItems(directorySections(filterMembers(people, { query, area })), (member) => member.id), [people, query, area]);

  const empty = error ? (
    <Text className="mx-6 mt-3 text-[13px] text-error">{error}</Text>
  ) : members === null ? (
    <View testID="directorio-cargando" className="mx-3 mt-3 h-[272px] rounded-[26px] bg-surface" />
  ) : (
    <Text className="mt-6 px-6 text-center text-[14px] text-on-surface-variant">{query || area ? 'Nadie coincide con la búsqueda.' : 'Todavía no hay nadie más en el espacio.'}</Text>
  );
  const body = (
    <View testID="pantalla-directorio" className="flex-1 bg-background" style={{ paddingTop: props.embedded ? 4 : margins.cabecera }}>
      {props.embedded ? null : <DirectoryHeader space={space} picking={picking} onInvite={props.onInvite} onClose={props.onClose} />}
      <FlashList
        testID="lista-directorio"
        // A filter changes the rows: it starts at its top, not where the last one was.
        maintainVisibleContentPosition={{ disabled: true }}
        data={items}
        extraData={online}
        keyExtractor={(item) => item.key}
        getItemType={(item) => item.kind}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: margins.pie + 24 }}
        ListHeaderComponent={<DirectorySearch query={query} onQuery={setQuery} people={people} area={area} onArea={setArea} />}
        ListEmptyComponent={empty}
        ListFooterComponent={picking ? null : <SpaceCard space={space} />}
        renderItem={({ item }) =>
          item.kind === 'label' ? (
            <SectionLabel title={item.title} />
          ) : (
            <CardSlice first={item.first} last={item.last}>
              <PersonRow
                member={item.row}
                isMe={item.row.userId === myUserId}
                online={Boolean(item.row.userId && online.has(item.row.userId))}
                onOpen={() => (picking ? props.onMessage(item.row) : props.onOpenMember(item.row))}
                onMessage={() => props.onMessage(item.row)}
                onCall={picking ? undefined : () => props.onCall(item.row)}
              />
            </CardSlice>
          )
        }
      />
    </View>
  );
  if (props.embedded) return body;
  return (
    <Modal visible animationType="slide" onRequestClose={props.onClose}>
      <View className="flex-1 bg-background">
        <View style={CENTERED}>{body}</View>
      </View>
    </Modal>
  );
}

function DirectoryHeader({ space, picking, onInvite, onClose }: Pick<DirectoryProps, 'space' | 'picking' | 'onInvite' | 'onClose'>) {
  const colors = useColores();
  return (
    <View className="min-h-[62px] flex-row items-center gap-2 px-2 pb-2">
      <Pressable testID="directorio-volver" onPress={onClose} accessibilityLabel="Volver" className={ROUND_BUTTON}>
        <ArrowLeft size={22} color={colors['on-surface']} />
      </Pressable>
      <View className="min-w-0 flex-1">
        <Text accessibilityRole="header" numberOfLines={1} className="text-[20px] font-extrabold text-on-surface">{picking ? 'Nuevo mensaje directo' : 'Directorio'}</Text>
        <Text numberOfLines={1} className="text-[14px] text-on-surface-variant">{peopleInSpace(space.members, space.name)}</Text>
      </View>
      {onInvite ? (
        <Pressable testID="directorio-invitar" accessibilityRole="button" accessibilityLabel="Invitar al espacio" onPress={onInvite} className={ROUND_BUTTON}>
          <UserPlus size={22} color={colors['on-surface']} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The search pill and a chip per area, as on the chats list. */
function DirectorySearch(props: { query: string; onQuery: (query: string) => void; people: readonly ClientWorkspaceMember[]; area: string | null; onArea: (area: string | null) => void }) {
  const colors = useColores();
  const chips = directoryAreas(props.people);
  return (
    <>
      <View className="mx-3 min-h-[48px] flex-row items-center gap-2.5 rounded-full bg-surface px-4">
        <Search size={20} color={colors['on-surface-variant']} />
        <TextInput testID="buscar-directorio" value={props.query} onChangeText={props.onQuery} placeholder="Buscar por nombre, cargo o área" placeholderTextColor={colors['on-surface-variant']} className="min-h-[48px] min-w-0 flex-1 text-[15px] text-on-surface" />
      </View>
      {chips.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingTop: 10, alignItems: 'center' }}>
          {chips.map((chip) => {
            const active = props.area === chip.area;
            return (
              <Pressable key={chip.label} testID={`area-${chip.label}`} accessibilityRole="button" accessibilityState={{ selected: active }} hitSlop={{ top: 5, bottom: 5 }} onPress={() => props.onArea(chip.area)} className={`min-h-[34px] flex-row items-center gap-1.5 rounded-full border px-[13px] ${active ? 'border-on-surface bg-on-surface' : 'border-outline/25'}`}>
                <Text className={`text-[13px] font-bold ${active ? 'text-background' : 'text-on-surface'}`}>{chip.label}</Text>
                <Text className={`text-[12px] font-extrabold ${active ? 'text-background' : 'text-primary'}`}>{chip.count}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}
    </>
  );
}

function PersonRow({ member, isMe, online, onOpen, onMessage, onCall }: { member: ClientWorkspaceMember; isMe: boolean; online: boolean; onOpen: () => void; onMessage: () => void; onCall?: () => void }) {
  const colors = useColores();
  const name = `${memberName(member)}${isMe ? ' (Tú)' : ''}`;
  const phone = formatPhoneDisplay(member.phone);
  // Whoever was invited and has not entered yet has no account to write to or call.
  const reachable = Boolean(member.userId) && !isMe;
  return (
    <Pressable testID={`miembro-${member.phone}`} accessibilityLabel={[name, online ? 'en línea' : '', member.title, phone].filter(Boolean).join(', ')} onPress={onOpen} android_ripple={{ color: colors.outline }} className="min-h-[68px] flex-row items-center gap-3 py-2.5 pl-4 pr-3">
      <MemberAvatar member={member} size={PERSON_AVATAR_DP} online={online} />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[16px] font-bold text-on-surface">{name}</Text>
        {member.title ? <Text numberOfLines={1} className="text-[14px] text-on-surface-variant">{member.title}</Text> : null}
        {phone ? <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{phone}</Text> : null}
      </View>
      {reachable ? <RowButton testID={`escribir-${member.phone}`} label={`Escribir a ${name}`} Icon={MessageCircle} onPress={onMessage} /> : null}
      {reachable && onCall ? <RowButton testID={`llamar-${member.phone}`} label={`Llamar a ${name}`} Icon={Phone} onPress={onCall} /> : null}
    </Pressable>
  );
}

function RowButton({ testID, label, Icon, onPress }: { testID: string; label: string; Icon: LucideIcon; onPress: () => void }) {
  const colors = useColores();
  return (
    <Pressable testID={testID} accessibilityRole="button" accessibilityLabel={label} onPress={onPress} android_ripple={{ color: colors.outline, borderless: true }} className={ROUND_BUTTON}>
      <Icon size={22} color={colors.primary} />
    </Pressable>
  );
}

/** The space itself, with the code to join it. */
function SpaceCard({ space }: { space: ClientWorkspace }) {
  return (
    <View className={`${SECTION_CLASS} mt-3`}>
      <View className={`${CARD_CLASS} min-h-[68px] flex-row items-center gap-3 px-4 py-2.5`}>
        <SpaceLogo space={space} size={44} />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[16px] font-bold text-on-surface">{`Espacio ${space.name}`}</Text>
          <Text className="text-[14px] text-on-surface-variant">{`${membersLabel(space.members)} activos`}</Text>
        </View>
        {space.joinCode ? <Text selectable className="rounded-full bg-primary/10 px-3 py-1.5 text-[13px] font-bold text-primary">{space.joinCode}</Text> : null}
      </View>
    </View>
  );
}
