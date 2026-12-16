import { Pressable, Text, View } from 'react-native';
import { formatPhoneDisplay, membersHeading, otherSpaceName } from '@lilachat/shared';
import { MoreVertical, UserPlus } from 'lucide-react-native';
import { Avatar } from '../ui/Avatar';
import { CardRows } from '../ui/CardRows';
import { CARD_CLASS } from '../ui/oneUi';
import { SectionLabel } from '../ui/SectionLabel';
import { useColores } from '../ui/tema';

export type Miembro = {
  id: string;
  name: string | null;
  phone: string | null;
  /** Su foto de perfil (FL13d); los servers viejos no la mandan. */
  avatarUrl?: string;
  role: 'admin' | 'member';
  esYo: boolean;
  /** An installed app (pending 91): an admin only takes it out of the channel. */
  app?: boolean;
  /** In a shared channel: their role in the space looked from, and the space they come from. */
  spaceRole?: string;
  space?: { id: string; name: string };
};

/** El avatar de cada participante (dp), el de las filas de contacto. */
const AVATAR_DE_MIEMBRO = 44;

/**
 * Los participantes del grupo (salió de `ChatDetailScreen`, FL13d): UNA
 * tarjeta con líneas finas, como Ajustes (FL13), con la foto de cada uno y
 * «Añadir participante» como primera fila, como el diseño.
 */
export function ParticipantesDelGrupo(props: {
  miembros: readonly Miembro[];
  nombreDe: (miembro: Miembro) => string;
  /** ¿Hay algo que hacer con esa persona? Si no, la fila va sin «⋮». */
  conAcciones: (miembro: Miembro) => boolean;
  accionando: boolean;
  onMenu: (miembro: Miembro) => void;
  onAnadir?: () => void;
  /** Tapping someone else's photo or name opens their card (José, 25/10/2026). */
  onShowPerson?: (miembro: Miembro) => void;
}) {
  const colores = useColores();
  return (
    <>
      {/* Pending 69 (design `r151-detalle-grupo`): «Agregar miembros» first, on its own, then the list. */}
      {props.onAnadir ? (
        <View className={`mx-3 mt-3 ${CARD_CLASS}`}>
          <Pressable
            testID="fila-anadir-participante"
            onPress={props.onAnadir}
            android_ripple={{ color: colores.outline }}
            className="min-h-[66px] flex-row items-center gap-3 px-4 py-2.5"
          >
            <View className="items-center justify-center rounded-full bg-primary/10" style={{ width: AVATAR_DE_MIEMBRO, height: AVATAR_DE_MIEMBRO }}>
              <UserPlus size={20} color={colores.primary} />
            </View>
            <Text className="text-[16px] font-bold text-primary">Agregar miembros</Text>
          </Pressable>
        </View>
      ) : null}
      <SectionLabel title={membersHeading(props.miembros.length)} />
      <View className="mx-3">
        <CardRows>
        {props.miembros.map((miembro) => (
          <View key={miembro.id} testID={`miembro-${miembro.id}`} className="min-h-[66px] flex-row items-center gap-3 px-4 py-2.5">
            <Pressable
              testID={`perfil-${miembro.id}`}
              accessibilityLabel={`Ver a ${props.nombreDe(miembro)}`}
              disabled={!props.onShowPerson || miembro.esYo}
              onPress={() => props.onShowPerson?.(miembro)}
              className="min-w-0 flex-1 flex-row items-center gap-3"
            >
              {/* Tu avatar lleva TU nombre: «Tú» salía como iniciales «TÚ». */}
              <Avatar nombre={miembro.esYo ? (miembro.name ?? '') : props.nombreDe(miembro)} foto={miembro.avatarUrl} tamano={AVATAR_DE_MIEMBRO} bot={miembro.app} />
              <View className="min-w-0 flex-1">
                <Text className="text-[16px] font-bold text-on-surface" numberOfLines={1}>{props.nombreDe(miembro)}</Text>
                {!miembro.esYo && miembro.phone ? <Text className="text-[14px] text-on-surface-variant" numberOfLines={1}>{formatPhoneDisplay(miembro.phone)}</Text> : null}
              </View>
            </Pressable>
            {otherSpaceName(miembro) ? (
              <View testID={`espacio-de-${miembro.id}`} className="max-w-[40%] shrink-0 rounded-full bg-background px-2.5 py-1">
                <Text numberOfLines={1} className="text-[12px] font-bold text-on-surface-variant">{otherSpaceName(miembro)}</Text>
              </View>
            ) : null}
            {miembro.role === 'admin' ? (
              <View className="shrink-0 rounded-full bg-primary/10 px-2.5 py-1">
                <Text className="text-[12px] font-bold text-primary">Admin del grupo</Text>
              </View>
            ) : null}
            {/* El menú aparece solo si hay algo que hacer con esa persona. Una
                fila con «⋮» que abre una hoja vacía enseña que los botones de
                esta app no responden. El server revalida: esconder un botón
                no es un permiso. */}
            {props.conAcciones(miembro) ? (
              <Pressable
                testID={`btn-menu-${miembro.id}`}
                accessibilityLabel={`Opciones de ${props.nombreDe(miembro)}`}
                disabled={props.accionando}
                onPress={() => props.onMenu(miembro)}
                className={`h-11 w-11 shrink-0 items-center justify-center ${props.accionando ? 'opacity-40' : ''}`}
              >
                <MoreVertical size={18} color={colores['on-surface-variant']} />
              </Pressable>
            ) : null}
          </View>
        ))}
        </CardRows>
      </View>
    </>
  );
}
