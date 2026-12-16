import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { runOnJS, useAnimatedReaction, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { ChevronDown, PenSquare } from 'lucide-react-native';
import type { ClientWorkspace } from '@lilachat/shared';
import { SpaceLogo } from '../spaces/SpaceSwitcherSheet';
import { ObrixMark } from './ObrixMark';
import { useColores } from './tema';
import { useDisposicion } from './useDisposicion';
import { BAR_TITLE_RISE_DP, barTitleOpacity, collapseProgress, LARGE_TITLE_FALLBACK_DP, largeTitleLook, SWITCHER_TAPPABLE_BELOW, switcherOpacity, unreadLine } from './compactHeader';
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
 * logo. It is the only space switcher on the screen. Beside the rail's logo it
 * is only the name and ▾, in a space too (José 16/12, as on the web).
 */
export function SpaceSwitcherButton(props: { space: Pick<ClientWorkspace, 'name' | 'logoUrl'> | null; elsewhere: number; onPress: () => void }) {
  const colors = useColores();
  const { space, elsewhere } = props;
  const { railLogo } = useDisposicion();
  return (
    <Pressable testID="titulo-espacio" accessibilityLabel="Cambiar de espacio" onPress={props.onPress} className="min-h-[44px] min-w-0 flex-1 flex-row items-center gap-2.5">
      {railLogo ? null : space ? (
        <View>
          <SpaceLogo space={space} size={SWITCHER_LOGO_DP} />
          <View testID="insignia-de-la-app" style={{ width: SWITCHER_BADGE_DP, height: SWITCHER_BADGE_DP }} className="absolute -bottom-1.5 -right-1.5 items-center justify-center rounded-[6px] border-2 border-background bg-surface">
            <ObrixMark tamano={SWITCHER_BADGE_LOGO_DP} motion="opening" />
          </View>
        </View>
      ) : (
        <ObrixMark tamano={SWITCHER_LOGO_DP} motion="opening" />
      )}
      {/* A long name shrinks with «…»: «Constructora Andes» ran under the ⚡ (29/10). */}
      <View className="min-w-0 flex-shrink flex-row items-center gap-0.5">
        <Text numberOfLines={1} className="flex-shrink text-[18px] font-extrabold tracking-tight text-on-surface">{space ? space.name : 'Obrix'}</Text>
        <ChevronDown size={20} color={colors['on-surface']} />
        {elsewhere > 0 ? (
          <View testID="badge-otros-espacios" accessibilityLabel={`${elsewhere} ${elsewhere === 1 ? 'chat' : 'chats'} con algo nuevo en otro espacio`} className="ml-1 h-5 min-w-[20px] items-center justify-center rounded-full bg-badge px-1.5">
            <Text className="text-[11px] font-bold text-on-badge">{elsewhere > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : elsewhere}</Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The scroll of the Chats list and the large title's height, both on the UI thread. */
export type ChatsHeaderMotion = { scrollY: SharedValue<number>; titleHeight: SharedValue<number> };

/**
 * The bar's left side in Chats: the space switcher, and «Chats» over it that
 * fades in as the large title scrolls under the bar. Both stay mounted and
 * the row keeps its height: the switcher only stops taking taps once hidden.
 */
export function ChatsBarTitle(props: { switcher: ReactNode; motion: ChatsHeaderMotion }) {
  const { scrollY, titleHeight } = props.motion;
  const [tappable, setTappable] = useState(true);
  useAnimatedReaction(
    () => collapseProgress(scrollY.value, titleHeight.value) < SWITCHER_TAPPABLE_BELOW,
    (now, before) => {
      if (now !== before) runOnJS(setTappable)(now);
    }
  );
  const switcherStyle = useAnimatedStyle(() => ({ opacity: switcherOpacity(collapseProgress(scrollY.value, titleHeight.value)) }));
  const titleStyle = useAnimatedStyle(() => {
    const opacity = barTitleOpacity(collapseProgress(scrollY.value, titleHeight.value));
    return { opacity, transform: [{ translateY: (1 - opacity) * BAR_TITLE_RISE_DP }] };
  });
  return (
    <View className="min-w-0 flex-1 justify-center">
      <Animated.View style={switcherStyle} pointerEvents={tappable ? 'auto' : 'none'} className="flex-row">
        {props.switcher}
      </Animated.View>
      <Animated.View style={titleStyle} pointerEvents="none" className="absolute inset-0 justify-center">
        <Text testID="titulo-chats-compacto" accessibilityRole="header" accessibilityElementsHidden={tappable} numberOfLines={1} className="text-[18px] font-bold text-on-surface">
          Chats
        </Text>
      </Animated.View>
    </View>
  );
}

/**
 * «Chats» (32 dp, 800) and one muted line with how many chats wait (prototype
 * `chatsHead`). It is the FIRST thing inside the list's scroll, so it moves
 * with the finger; it fades and shrinks toward its left edge as it goes under
 * the bar. `unread` null (a list that does not count, like Dali's) shows the
 * title alone. Without `motion` (Dali) it stays still above the list.
 */
export function ChatsLargeTitle(props: { unread: number | null; motion?: ChatsHeaderMotion }) {
  const fallbackY = useSharedValue(0);
  const fallbackHeight = useSharedValue(LARGE_TITLE_FALLBACK_DP);
  const scrollY = props.motion?.scrollY ?? fallbackY;
  const titleHeight = props.motion?.titleHeight ?? fallbackHeight;
  const look = useAnimatedStyle(() => {
    const { opacity, scale } = largeTitleLook(collapseProgress(scrollY.value, titleHeight.value));
    return { opacity, transform: [{ scale }] };
  });
  return (
    <View testID="titulo-chats" className="px-4 pb-[18px] pt-3" onLayout={(event) => { titleHeight.value = event.nativeEvent.layout.height; }}>
      <Animated.View style={[look, { transformOrigin: 'left center' }]}>
        <Text accessibilityRole="header" className="text-[32px] font-extrabold leading-[34px] tracking-tight text-on-surface">Chats</Text>
        {props.unread === null ? null : (
          <Text testID="chats-sin-leer" className="mt-2 text-[14px] font-bold text-on-surface-variant">{unreadLine(props.unread)}</Text>
        )}
      </Animated.View>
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
    <Pressable testID="btn-nuevo-chat" accessibilityLabel="Nueva conversación" onPress={props.onPress} className={`items-center justify-center rounded-full bg-badge shadow-lg ${props.small ? 'h-[54px] w-[54px]' : 'h-[62px] w-[62px]'}`}>
      <PenSquare size={24} color={colors['on-badge']} />
    </Pressable>
  );
}

/** The Chats header's motion: one scroll value per shell, back to the top on every new space or list. */
export function useChatsHeaderMotion(resetKey: string): ChatsHeaderMotion {
  const scrollY = useSharedValue(0);
  const titleHeight = useSharedValue(LARGE_TITLE_FALLBACK_DP);
  useEffect(() => {
    scrollY.value = 0;
  }, [resetKey, scrollY]);
  return useMemo(() => ({ scrollY, titleHeight }), [scrollY, titleHeight]);
}

/**
 * What a Chats list needs from the shell (One UI, 15/12): the large title to
 * put at the top of its scroll, and where to write its scroll offset. Through
 * context, so no prop threads through every list.
 */
export type ChatsListTop = { title: ReactNode; motion: ChatsHeaderMotion };
export const ChatsListTopContext = createContext<ChatsListTop | null>(null);
export const useChatsListTop = () => useContext(ChatsListTopContext);

/** The list's scroll handler, on the UI thread: it writes the offset the header reads, nothing else. */
export function useChatsListScroll() {
  const top = useChatsListTop();
  const unused = useSharedValue(0);
  const target = top?.motion.scrollY ?? unused;
  return useAnimatedScrollHandler({
    onScroll: (event) => {
      target.value = event.contentOffset.y;
    },
  });
}
