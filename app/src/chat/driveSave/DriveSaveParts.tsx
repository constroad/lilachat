import { ActivityIndicator, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import Animated, { FadeIn, SlideInLeft, SlideInRight } from 'react-native-reanimated';
import { ChevronRight, Folder, FolderPlus, Play } from 'lucide-react-native';
import { DRIVE_FOLDER_SEGMENT_MAX, DRIVE_NAME_MAX, folderNameProblem, type SpaceClientService } from '@lilachat/shared';
import { useColores } from '../../ui/tema';
import { miniaturaDe } from '../filasDelChat';
import type { ChatMessage } from '../useChat';
import { NameRow, SheetCard, SheetRow } from '../links/SheetRows';

/** The pieces of «Guardar en el Drive» (prototype «Obrix guardar en el Drive», José 22/12). */

const THUMB = 52;
const STATUS_LABEL: Record<string, string> = { in_progress: 'En curso', pending: 'Por iniciar', completed: 'Terminado', rejected: 'Rechazado' };

export function Label({ text, aside }: { text: string; aside?: string }) {
  return (
    <View className="flex-row items-center justify-between px-2 pt-2">
      <Text className="text-[13px] font-bold text-on-surface-variant">{text}</Text>
      {aside ? <Text className="text-[13px] font-semibold text-on-surface-variant">{aside}</Text> : null}
    </View>
  );
}

/** Up to three of the chosen files, stacked like the prototype's `.stack`. */
export function ThumbStack({ items }: { items: readonly ChatMessage[] }) {
  const colors = useColores();
  const shown = items.slice(0, 3);
  return (
    <View style={{ width: THUMB + 8, height: THUMB + 8 }}>
      {shown.map((item, index) => {
        const uri = item.media ? miniaturaDe(item.media) : undefined;
        const turn = shown.length > 1 ? `${(index - shown.length + 1) * 8}deg` : '0deg';
        return (
          <View key={item.seq} className="absolute overflow-hidden rounded-[14px] border-2 border-background bg-surface-variant" style={{ width: THUMB, height: THUMB, right: 0, bottom: 0, transform: [{ rotate: turn }], zIndex: index }}>
            {uri ? <Image source={{ uri }} contentFit="cover" style={{ width: THUMB, height: THUMB }} /> : null}
            {item.media?.mime?.startsWith('video/') ? <View className="absolute inset-0 items-center justify-center"><Play size={18} color={colors['on-avatar']} fill={colors['on-avatar']} /></View> : null}
          </View>
        );
      })}
    </View>
  );
}

export function ServiceChips({ services, chosen, onChoose }: { services: readonly SpaceClientService[]; chosen: string; onChoose: (id: string) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 2 }}>
      {services.map((service) => {
        const on = service.id === chosen;
        return (
          <Pressable key={service.id} testID={`drive-servicio-${service.id}`} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onChoose(service.id)} className={`w-[210px] rounded-[18px] border-2 bg-surface px-3.5 py-2.5 ${on ? 'border-primary' : 'border-transparent'}`}>
            <View className="flex-row items-center gap-1.5">
              <View className={`h-[7px] w-[7px] rounded-full ${service.status === 'in_progress' ? 'bg-en-linea' : 'bg-on-surface-variant'}`} />
              <Text numberOfLines={1} className="min-w-0 flex-1 text-[14.5px] font-bold text-on-surface">{service.name}</Text>
            </View>
            <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{STATUS_LABEL[service.status] ?? service.stage_label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** «Drive › Fotos de obra › 22 dic»: every level but the last goes back to it. */
export function Crumbs({ path, onGo }: { path: readonly string[]; onGo: (depth: number) => void }) {
  const colors = useColores();
  const levels = ['Drive', ...path];
  return (
    <View className="min-h-[36px] flex-row flex-wrap items-center px-1.5">
      {levels.map((level, depth) => {
        const last = depth === levels.length - 1;
        return (
          <View key={`${depth}-${level}`} className="flex-row items-center">
            {depth > 0 ? <ChevronRight size={15} color={colors['on-surface-variant']} /> : null}
            <Pressable testID={`drive-miga-${depth}`} disabled={last} onPress={() => onGo(depth)} className="min-h-[36px] justify-center px-1.5">
              <Text className={`text-[14px] font-bold ${last ? 'text-on-surface' : 'text-primary'}`}>{level}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

type FolderListProps = { folders: { name: string; count: number }[] | null; failure: string | null; naming: boolean; direction: 1 | -1; listKey: string; onEnter: (name: string) => void; onName: () => void; onCreate: (name: string) => string | null };

export function FolderList(props: FolderListProps) {
  const colors = useColores();
  const names = props.folders?.map((one) => one.name) ?? [];
  const entering = props.direction > 0 ? SlideInRight.duration(240) : SlideInLeft.duration(240);
  return (
    <Animated.View key={props.listKey} entering={entering}>
      <SheetCard>
        {props.folders === null ? <View className="min-h-[52px] items-center justify-center"><ActivityIndicator color={colors.primary} /></View> : null}
        {props.failure ? <Text className="px-[18px] py-3 text-[14px] text-on-surface-variant">{props.failure}</Text> : null}
        {props.folders?.length === 0 && !props.failure ? <Text className="px-[18px] py-3 text-[14px] text-on-surface-variant">Sin subcarpetas. Se guarda aquí mismo.</Text> : null}
        {(props.folders ?? []).map((folder) => (
          <SheetRow key={folder.name} testID={`drive-carpeta-${folder.name}`} label={folder.name} Icon={Folder} onPress={() => props.onEnter(folder.name)} trailing={<View className="flex-row items-center gap-1"><Text className="text-[13px] text-on-surface-variant">{folder.count === 1 ? '1 archivo' : `${folder.count} archivos`}</Text><ChevronRight size={18} color={colors['on-surface-variant']} /></View>} />
        ))}
        {props.naming ? (
          <NameRow testID="drive-nueva-carpeta-nombre" action="Crear" placeholder="Nombre de la carpeta" maxLength={DRIVE_FOLDER_SEGMENT_MAX} check={(name) => folderNameProblem(name, names)} onSave={async (name) => props.onCreate(name)} />
        ) : (
          <SheetRow testID="drive-nueva-carpeta" label="Nueva carpeta aquí" Icon={FolderPlus} accent onPress={props.onName} />
        )}
      </SheetCard>
    </Animated.View>
  );
}

/** One name with its extension beside it, or one name for all with how they turn out. */
export function NameBox(props: { single: boolean; value: string; onChange: (value: string) => void; extension: string; preview: string }) {
  const colors = useColores();
  return (
    <Animated.View entering={FadeIn.duration(180)} className="gap-2 rounded-[22px] bg-surface p-3">
      <View className="min-h-[46px] flex-row items-center rounded-[14px] bg-surface-variant px-3">
        <TextInput testID="drive-nombre" selectTextOnFocus value={props.value} onChangeText={props.onChange} maxLength={DRIVE_NAME_MAX} placeholder={props.single ? 'Nombre del archivo' : 'Un nombre para todos (opcional)'} placeholderTextColor={colors['on-surface-variant']} className="min-w-0 flex-1 text-[16px] text-on-surface" />
        {props.single ? <Text className="text-[15px] font-semibold text-on-surface-variant">{`.${props.extension}`}</Text> : null}
      </View>
      {props.preview ? <Text testID="drive-nombres-vista" className="px-1 text-[13px] text-on-surface-variant">{props.preview}</Text> : null}
    </Animated.View>
  );
}
