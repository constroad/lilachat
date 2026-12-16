import { Pressable, Text, View } from 'react-native';
import { ArrowLeftRight, ChevronRight, Hash, Images, LayoutGrid, Settings2, UserPlus, Users, type LucideIcon } from 'lucide-react-native';
import { spaceCardLine, spaceSettingsRows, spaceShortcuts, type ClientWorkspace, type SpaceSettingsRow } from '@lilachat/shared';
import { FilaDeAjuste, GrupoDeAjustes } from '../ui/FilaDeAjuste';
import { useColores } from '../ui/tema';
import { SpaceLogo } from './SpaceSwitcherSheet';

const ICONS: Record<SpaceSettingsRow['key'], LucideIcon> = { settings: Settings2, members: Users, channels: Hash, apps: LayoutGrid, invite: UserPlus, media: Images };

export type SpaceSettingsLink = SpaceSettingsRow['key'] | 'switch';

/**
 * The space open, in «Ajustes» under my profile (José 16/12, option B of
 * `out_o9/v7`; from 24/10 until then it went first, in six rows): its card opens
 * its page, and what is used most is one tap away.
 */
export function SpaceCard(props: { space: ClientWorkspace; onOpenPage: () => void; onOpen: (link: SpaceSettingsLink) => void }) {
  const colors = useColores();
  const { space } = props;
  return (
    <View testID="ajustes-del-espacio" className="overflow-hidden rounded-[26px] bg-surface">
      <Pressable testID="ajustes-espacio-cabecera" accessibilityRole="button" accessibilityLabel={`${space.name}. Todo lo del espacio`} onPress={props.onOpenPage} android_ripple={{ color: colors.outline }} className="min-h-[76px] flex-row items-center gap-3 px-4 py-2.5">
        <SpaceLogo space={space} size={48} />
        <View className="min-w-0 flex-1">
          <Text numberOfLines={1} className="text-[17px] font-bold text-on-surface">{space.name}</Text>
          <Text numberOfLines={1} className="text-[14px] text-on-surface-variant">{spaceCardLine(space)}</Text>
        </View>
        <ChevronRight size={20} color={colors['on-surface-variant']} />
      </Pressable>
      <View className="flex-row px-1 pb-3 pt-1">
        {spaceShortcuts(space).map((one) => {
          const Icon = ICONS[one.key];
          return (
            <Pressable key={one.key} testID={`atajo-espacio-${one.key}`} accessibilityRole="button" onPress={() => props.onOpen(one.key)} android_ripple={{ color: colors.outline, borderless: true, radius: 36 }} className="min-h-[56px] flex-1 items-center justify-center gap-1">
              <Icon size={24} color={colors.primary} />
              <Text numberOfLines={1} className="text-[12px] font-bold text-on-surface">{one.title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** The space's page: everything that can be done in it, and the way to another one. */
export function SpacePageRows(props: { space: ClientWorkspace; apps: readonly string[]; onOpen: (link: SpaceSettingsLink) => void }) {
  return (
    <>
      <GrupoDeAjustes testID="filas-del-espacio">
        {spaceSettingsRows(props.space, props.apps).map((row) => (
          <FilaDeAjuste key={row.key} testID={`ajustes-espacio-${row.key}`} icono={ICONS[row.key]} titulo={row.title} valor={row.value} detalle={row.detail} onPress={() => props.onOpen(row.key)} />
        ))}
      </GrupoDeAjustes>
      <GrupoDeAjustes>
        <FilaDeAjuste testID="ajustes-espacio-switch" icono={ArrowLeftRight} titulo="Cambiar de espacio" onPress={() => props.onOpen('switch')} />
      </GrupoDeAjustes>
    </>
  );
}
