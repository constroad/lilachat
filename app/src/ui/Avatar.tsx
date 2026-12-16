import { memo, type ReactNode } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { User, Users, Bot } from 'lucide-react-native';
import { inicialesDe, tonoDeAvatar, type TonoDeAvatar } from './avatarMotor';
import { useColores } from './tema';

/** NativeWind solo ve clases literales: una por tono. */
const FONDO_DEL_TONO: Record<TonoDeAvatar, string> = {
  'avatar-1': 'bg-avatar-1',
  'avatar-2': 'bg-avatar-2',
  'avatar-3': 'bg-avatar-3',
  'avatar-4': 'bg-avatar-4',
  'avatar-5': 'bg-avatar-5',
  'avatar-6': 'bg-avatar-6',
};

/** The tone classes, for anything else that wears a person's tone (a channel's tile, 15/12). */
export const AVATAR_TONE_CLASS: Readonly<Record<TonoDeAvatar, string>> = FONDO_DEL_TONO;

/** A group without a photo: one tone for all of them, with the people icon (`chatPic` of the prototype). */
const GROUP_TONE = 'bg-avatar-3';
/** Something that is not a person (a draft, a number still without a name): tinted, its own icon in the accent. */
const ICON_TONE = 'bg-primary/[0.14]';

/** Las iniciales y el ícono, en proporción al círculo (FL6): 52 dp → 19 / 24. */
const ESCALA_DE_INICIALES = 0.36;
const ESCALA_DEL_ICONO = 0.46;

/**
 * El avatar de toda la app (FL13, auditoría §48). Antes había 14 versiones:
 * cada pantalla con su tamaño de letra, su fondo y UNA inicial. Ahora: la
 * foto, o dos iniciales sobre el tono de esa persona, o el ícono si el nombre
 * es un teléfono.
 */
export const Avatar = memo(function Avatar(props: {
  /** También fija el tono: la misma persona, el mismo color en toda la app. */
  nombre: string;
  foto?: string | null;
  tamano: number;
  testID?: string;
  /** En vez de las iniciales, cuando no hay foto (un borrador, 19/10). */
  icono?: ReactNode;
  /** An installed app (Lila): a sober robot on the accent instead of the initials (§118.2, point 8). */
  bot?: boolean;
  group?: boolean;
}) {
  const colores = useColores();
  const iniciales = inicialesDe(props.nombre);
  const lado = { width: props.tamano, height: props.tamano };
  return (
    <View
      testID={props.testID}
      style={[lado, { borderRadius: props.tamano / 2 }]}
      className={`items-center justify-center overflow-hidden ${props.bot ? 'bg-badge' : props.icono ? ICON_TONE : props.group ? GROUP_TONE : FONDO_DEL_TONO[tonoDeAvatar(props.nombre)]}`}
    >
      {props.foto ? (
        <Image recyclingKey={props.foto} source={{ uri: props.foto }} style={lado} contentFit="cover" />
      ) : props.bot ? (
        <Bot testID="avatar-bot" size={Math.round(props.tamano * 0.55)} strokeWidth={1.75} color={colores['on-badge']} />
      ) : props.icono ? (
        props.icono
      ) : props.group ? (
        <Users size={Math.round(props.tamano * ESCALA_DEL_ICONO)} color={colores['on-avatar']} />
      ) : iniciales ? (
        <Text
          style={{ fontSize: Math.round(props.tamano * ESCALA_DE_INICIALES) }}
          className="font-bold text-on-avatar"
          allowFontScaling={false}
        >
          {iniciales}
        </Text>
      ) : (
        <User size={Math.round(props.tamano * ESCALA_DEL_ICONO)} color={colores['on-avatar']} />
      )}
    </View>
  );
});
