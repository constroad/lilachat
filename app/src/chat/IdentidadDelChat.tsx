import { Pressable, Text, View } from 'react-native';
import { Camera } from 'lucide-react-native';
import { Avatar } from '../ui/Avatar';
import { ChannelTile } from '../ui/ChannelTile';
import { useColores } from '../ui/tema';

/** The prototype's `info` picture. */
const DETAIL_AVATAR_DP = 92;

/**
 * The head of the info: picture, name and the line that places it: how many
 * they are, or the phone of a 1:1 (One UI, José 16/12, prototype `info`).
 * A group's picture is changed by touching it (its name, with the pencil at the
 * top right); a 1:1 has neither of its own: they are the other person's.
 */
export function IdentidadDelChat({
  nombre,
  picture,
  isPrivate,
  avatarUrl,
  debajo,
  editable,
  subiendoFoto,
  onCambiarFoto,
  onVerFoto,
}: {
  nombre: string;
  /** Without a photo: the person's initials, the group's icon or the channel's tile. */
  picture: 'person' | 'group' | 'channel';
  isPrivate?: boolean;
  avatarUrl?: string;
  debajo: string;
  editable: boolean;
  subiendoFoto: boolean;
  onCambiarFoto: () => void;
  /** Tocar la foto la muestra entera (18/10); la cámara es la que la cambia. */
  onVerFoto: () => void;
}) {
  const colores = useColores();

  return (
    <View className="items-center px-6 pt-5">
      <View style={{ width: DETAIL_AVATAR_DP, height: DETAIL_AVATAR_DP }}>
        <Pressable
          testID="btn-ver-foto-chat"
          accessibilityLabel="Ver la foto"
          disabled={!avatarUrl && (!editable || subiendoFoto)}
          onPress={avatarUrl ? onVerFoto : onCambiarFoto}
        >
          {picture === 'channel' && !avatarUrl ? <ChannelTile name={nombre} isPrivate={isPrivate} size={DETAIL_AVATAR_DP} /> : <Avatar nombre={nombre} foto={avatarUrl} tamano={DETAIL_AVATAR_DP} group={picture === 'group'} />}
        </Pressable>
        {/* La cámara ENCIMA de la foto: sin esa marca, un avatar redondo no se
            lee como algo que se puede cambiar. */}
        {editable ? (
          <Pressable
            testID="btn-foto-grupo"
            accessibilityLabel="Cambiar la foto del grupo"
            disabled={subiendoFoto}
            onPress={onCambiarFoto}
            hitSlop={8}
            className="absolute -bottom-1 -right-1 h-8 w-8 items-center justify-center rounded-full border-2 border-background bg-badge"
          >
            <Camera size={15} color={colores['on-badge']} />
          </Pressable>
        ) : null}
      </View>

      {subiendoFoto ? (
        <Text testID="subiendo-foto" className="mt-2 text-[12px] text-on-surface-variant">
          Subiendo la foto…
        </Text>
      ) : null}

      <Text accessibilityRole="header" numberOfLines={2} className="mt-3.5 text-center text-[22px] font-extrabold text-on-surface">
        {nombre}
      </Text>
      {debajo ? <Text className="mt-0.5 text-center text-[14px] text-on-surface-variant">{debajo}</Text> : null}
    </View>
  );
}
