import { useEffect, type ReactNode } from 'react';
import { Image } from 'expo-image';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Check, Keyboard, Plus } from 'lucide-react-native';
import { requestsFor, requestsLabel, spaceInitials, spaceSubtitle, type ClientWorkspace } from '@lilachat/shared';
import { CardRows } from '../ui/CardRows';
import { ObrixMark } from '../ui/ObrixMark';
import { Sheet } from '../ui/Sheet';
import { SheetRow, SheetRowSkeleton, SheetTitle } from '../ui/SheetMenu';
import { useColores } from '../ui/tema';

const ROW_LOGO_DP = 40;

/** The square logo of a space: its picture, or its initials on the theme's ink (prototype `spLogo`); `quiet`, on grey: a space of the switcher that is not the open one. */
export function SpaceLogo({ space, size, quiet }: { space: Pick<ClientWorkspace, 'name' | 'logoUrl'>; size: number; quiet?: boolean }) {
  if (space.logoUrl) return <Image source={{ uri: space.logoUrl }} style={{ width: size, height: size, borderRadius: size * 0.31 }} contentFit="cover" />;
  return (
    <View className={`items-center justify-center ${quiet ? 'bg-surface-variant' : 'bg-on-surface'}`} style={{ width: size, height: size, borderRadius: size * 0.31 }}>
      <Text className={`font-extrabold ${quiet ? 'text-on-surface' : 'text-surface'}`} style={{ fontSize: size * 0.33 }}>{spaceInitials(space.name)}</Text>
    </View>
  );
}

const STATUS_PILL: Partial<Record<ClientWorkspace['status'], string>> = { pending: 'PENDIENTE', deactivated: 'SIN ACCESO' };

/**
 * «Espacios» (E1; José 16/12, prototype `espacio`): the personal account and
 * each company space in one card, the open one with its check, how many chats
 * have something new, and the ways in: a code or a new space. A space still
 * waiting for approval, or one where access was removed, cannot be opened.
 */
export function SpaceSwitcherSheet(props: {
  visible: boolean;
  spaces: ClientWorkspace[] | null;
  currentId: string | null;
  me: { name: string; phone: string };
  personalUnread: number;
  onPick: (spaceId: string | null) => void;
  onJoin: () => void;
  onCreate: () => void;
  onClose: () => void;
  onOpen: () => void;
}) {
  const { visible, onOpen } = props;
  // Asked again each time it opens: a request approved meanwhile, new chats.
  useEffect(() => {
    if (visible) onOpen();
  }, [visible, onOpen]);
  return (
    <Sheet visible={visible} onClose={props.onClose} testID="hoja-espacios" tone="background" className="max-h-[85%] px-3" dragArea="handle" bottomRoom={12}>
      <SheetTitle onClose={props.onClose} closeTestID="espacios-cerrar">Espacios</SheetTitle>
      <ScrollView>
        <CardRows>
          <SpaceRow
            testID="espacio-personal"
            logo={<ObrixMark tamano={ROW_LOGO_DP} />}
            title="Obrix · Personal"
            subtitle={`${props.me.name} · ${props.me.phone}`}
            unread={props.personalUnread}
            active={props.currentId === null}
            onPress={() => props.onPick(null)}
          />
          {props.spaces === null ? <SheetRowSkeleton /> : null}
          {(props.spaces ?? []).map((space) => (
            <SpaceRow
              key={space.id}
              testID={`espacio-${space.id}`}
              logo={<SpaceLogo space={space} size={ROW_LOGO_DP} quiet={props.currentId !== space.id} />}
              title={space.name}
              subtitle={spaceSubtitle(space)}
              requests={requestsFor(space)}
              pill={STATUS_PILL[space.status]}
              unread={space.unreadChats}
              active={props.currentId === space.id}
              disabled={space.status !== 'active'}
              onPress={() => props.onPick(space.id)}
            />
          ))}
          <SheetRow testID="espacios-unirme" Icon={Keyboard} label="Unirme con un código" onPress={props.onJoin} />
          <SheetRow testID="espacios-crear" Icon={Plus} label="Crear un espacio" onPress={props.onCreate} />
        </CardRows>
      </ScrollView>
    </Sheet>
  );
}

function SpaceRow(props: { testID: string; logo: ReactNode; title: string; subtitle: string; /** Waiting to come in, for its admins (José 16/12). */ requests?: number; pill?: string; unread: number; active: boolean; disabled?: boolean; onPress: () => void }) {
  const colors = useColores();
  const { active, disabled = false } = props;
  return (
    <Pressable testID={props.testID} disabled={disabled} onPress={props.onPress} accessibilityState={{ selected: active, disabled }} android_ripple={{ color: colors.outline }} className={`min-h-[64px] flex-row items-center gap-4 px-4 py-2 ${disabled ? 'opacity-60' : ''}`}>
      {props.logo}
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[16px] font-bold text-on-surface">{props.title}</Text>
        <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{props.subtitle}</Text>
        {props.requests ? <Text testID={`${props.testID}-solicitudes`} numberOfLines={1} className="text-[13px] font-bold text-primary">{requestsLabel(props.requests)}</Text> : null}
      </View>
      {props.pill ? <Text className="rounded-full bg-surface-variant px-2 py-0.5 text-[11px] font-bold text-on-surface-variant">{props.pill}</Text> : null}
      {props.unread > 0 ? (
        <View className="h-6 min-w-[24px] items-center justify-center rounded-full bg-badge px-1.5">
          <Text className="text-[12px] font-bold text-on-badge">{props.unread}</Text>
        </View>
      ) : null}
      {active ? (
        <View className="h-5 w-5 items-center justify-center rounded-full bg-on-surface">
          <Check size={13} strokeWidth={3} color={colors.surface} />
        </View>
      ) : null}
    </Pressable>
  );
}
