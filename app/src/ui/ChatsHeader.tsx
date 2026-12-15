import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown, PenSquare } from 'lucide-react-native';
import type { ClientWorkspace } from '@lilachat/shared';
import { SpaceLogo } from '../spaces/SpaceSwitcherSheet';
import { Logo } from './Logo';
import { useColores } from './tema';
import { nextCompactHeader, unreadLine } from './compactHeader';
import { Avatar } from './Avatar';

/**
 * The Chats header of the One UI redesign (José 15/12, prototype `out_o9/v5`,
 * «Elegir espacio: Arriba a la izquierda»). The app keeps its name and logo:
 * the prototype's «Obrix» is not decided.
 */
const SWITCHER_LOGO_DP = 34;
const SWITCHER_BADGE_DP = 20;
const SWITCHER_BADGE_LOGO_DP = 13;
const MAX_BADGE_COUNT = 99;
const OWN_AVATAR_DP = 32;

/**
 * Top left, like Slack: the space's logo with the app's in its corner, its
 * name and ▾. In Personal, the app's logo and name: never «Personal» beside a
 * logo. It is the only space switcher on the screen.
 */
export function SpaceSwitcherButton(props: { space: Pick<ClientWorkspace, 'name' | 'logoUrl'> | null; elsewhere: number; onPress: () => void }) {
  const colors = useColores();
  const { space, elsewhere } = props;
  return (
    <Pressable testID="titulo-espacio" accessibilityLabel="Cambiar de espacio" onPress={props.onPress} className="min-h-[44px] min-w-0 flex-1 flex-row items-center gap-2.5">
      {space ? (
        <View>
          <SpaceLogo space={space} size={SWITCHER_LOGO_DP} />
          <View testID="insignia-de-la-app" style={{ width: SWITCHER_BADGE_DP, height: SWITCHER_BADGE_DP }} className="absolute -bottom-1.5 -right-1.5 items-center justify-center rounded-[6px] border-2 border-background bg-surface">
            <Logo tamano={SWITCHER_BADGE_LOGO_DP} />
          </View>
        </View>
      ) : (
        <Logo tamano={SWITCHER_LOGO_DP} />
      )}
      {/* A long name shrinks with «…»: «Constructora Andes» ran under the ⚡ (29/10). */}
      <View className="min-w-0 flex-shrink flex-row items-center gap-0.5">
        <Text numberOfLines={1} className="flex-shrink text-[18px] font-extrabold tracking-tight text-on-surface">{space ? space.name : 'Lilachat'}</Text>
        <ChevronDown size={20} color={colors['on-surface']} />
        {elsewhere > 0 ? (
          <View testID="badge-otros-espacios" accessibilityLabel={`${elsewhere} ${elsewhere === 1 ? 'chat' : 'chats'} con algo nuevo en otro espacio`} className="ml-1 h-5 min-w-[20px] items-center justify-center rounded-full bg-primary px-1.5">
            <Text className="text-[11px] font-bold text-on-primary">{elsewhere > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : elsewhere}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** What the folded bar says once the list scrolls under it. */
export function CompactChatsTitle() {
  return (
    <Text testID="titulo-chats-compacto" accessibilityRole="header" numberOfLines={1} className="flex-1 text-[18px] font-bold text-on-surface">
      Chats
    </Text>
  );
}

/**
 * «Chats» (32 dp, 800) and one muted line with how many chats wait (prototype
 * `chatsHead`): ≈20 dp under the brand row, ≈8 to the line, ≈18 under it.
 * `unread` null (a list that does not count, like Dali's) shows the title alone.
 */
export function ChatsLargeTitle(props: { unread: number | null }) {
  return (
    <View testID="titulo-chats" className="px-4 pb-[18px] pt-3">
      <Text accessibilityRole="header" className="text-[32px] font-extrabold leading-[34px] tracking-tight text-on-surface">Chats</Text>
      {props.unread === null ? null : (
        <Text testID="chats-sin-leer" className="mt-2 text-[14px] font-bold text-on-surface-variant">{unreadLine(props.unread)}</Text>
      )}
    </View>
  );
}

/**
 * Your avatar, top right (or at the foot of the rail): the ONE way into
 * Ajustes since it left the bottom bar (One UI, José 15/12). It never logs out:
 * until 27/08/2026 this circle closed the session with one silent tap.
 */
export function OwnAvatarButton(props: { name: string; photo?: string | null; onPress: () => void }) {
  return (
    <Pressable testID="btn-perfil" accessibilityLabel="Tu perfil y ajustes" onPress={props.onPress} className="h-11 w-11 items-center justify-center">
      {/* Without a name goes the icon, not the phone's first digit: a lone «9» means nothing. */}
      <Avatar testID="saludo-usuario" nombre={props.name} foto={props.photo} tamano={OWN_AVATAR_DP} />
    </Pressable>
  );
}

/** The list's «new chat», round beside the floating bar (prototype `.round`): the only one. */
export function NewChatRoundButton(props: { onPress: () => void; /** On the rail, where the height is short when turned. */ small?: boolean }) {
  const colors = useColores();
  return (
    <Pressable testID="btn-nuevo-chat" accessibilityLabel="Nueva conversación" onPress={props.onPress} className={`items-center justify-center rounded-full bg-primary shadow-lg ${props.small ? 'h-12 w-12' : 'h-[62px] w-[62px]'}`}>
      <PenSquare size={24} color={colors['on-primary']} />
    </Pressable>
  );
}

/** The folded state of the Chats header, fed by the list's scroll; it opens again on every new space. */
export function useCompactHeader(resetKey: string) {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    setCompact(false);
  }, [resetKey]);
  const onListScroll = useCallback((offsetY: number) => setCompact((before) => nextCompactHeader(before, offsetY)), []);
  return { compact, onListScroll };
}

/** The list's scroll reaches the header without threading a prop through every list (One UI, 15/12). */
export const ListScrollContext = createContext<((offsetY: number) => void) | null>(null);
export const useListScroll = () => useContext(ListScrollContext);
