import { Pressable, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { formatPhoneDisplay } from '@lilachat/shared';
import type { Credential } from '../auth/credentialStore';
import { Avatar } from '../ui/Avatar';
import { useColores } from '../ui/tema';
import { usePerfilPropio } from './perfilPropio';

/** Who I am, on top of «Ajustes» (José 16/12, option B): the photo, the name and the state are edited inside. */
export function ProfileCard(props: { credential: Credential; onPress: () => void }) {
  const colors = useColores();
  const profile = usePerfilPropio(props.credential);
  const name = profile.name?.trim() ?? '';
  return (
    <Pressable testID="ajustes-perfil" accessibilityRole="button" accessibilityLabel={`${name || 'Tu perfil'}. Editar tu perfil`} onPress={props.onPress} android_ripple={{ color: colors.outline }} className="min-h-[86px] flex-row items-center gap-3 overflow-hidden rounded-[26px] bg-surface px-4 py-2.5">
      <Avatar nombre={name} foto={profile.avatarUrl} tamano={60} />
      <View className="min-w-0 flex-1">
        <Text numberOfLines={1} className="text-[18px] font-bold text-on-surface">{name || 'Ponte un nombre'}</Text>
        <Text className="text-[14px] text-on-surface-variant">{formatPhoneDisplay(props.credential.phone)}</Text>
      </View>
      <ChevronRight size={20} color={colors['on-surface-variant']} />
    </Pressable>
  );
}
