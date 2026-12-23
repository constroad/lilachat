import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { CloudOff, FolderUp, MapPin, X } from 'lucide-react-native';
import {
  DRIVE_MOVE_ACTION,
  DRIVE_SAVE_ACTION,
  driveChildFolders,
  driveExtensionOf,
  drivePlaceLabel,
  driveSaveButton,
  driveSaveNames,
  driveSaveTargetOf,
  driveSaveTitle,
  originalDriveName,
  sameDrivePlace,
  type DriveCopy,
  type DrivePlace,
  type DriveSaveMemory,
  type SpaceClient,
} from '@lilachat/shared';
import { Sheet } from '../../ui/Sheet';
import { useColores } from '../../ui/tema';
import { useServiceAsk, type ServiceAskTarget } from '../../spaces/clients/useServiceAsk';
import type { ChatMessage } from '../useChat';
import { Crumbs, FolderList, Label, NameBox, ServiceChips, ThumbStack } from './DriveSaveParts';

/**
 * «Guardar en el Drive» / «Cambiar en el Drive» (José 22/12, prototype «Obrix guardar en el Drive»): the service in
 * chips (the one in progress or the last used first), its folders level by level with «Nueva carpeta aquí», the name
 * and one button. Without signal it works from the kept copy of the Drive and the request waits in the queue.
 */
type Props = { items: readonly ChatMessage[] | null; client: SpaceClient; target: ServiceAskTarget; online: boolean; memory: DriveSaveMemory | null; onClose: () => void; onSave: (place: DrivePlace, names: string[]) => void };

export function DriveSaveSheet(props: Props) {
  return (
    <Sheet visible={Boolean(props.items?.length)} onClose={props.onClose} dragArea="handle" keyboard="avoid" maxHeight="90%" tone="background" testID="hoja-guardar-drive">
      {props.items?.length ? <SaveBody key={props.items.map((one) => one.seq).join('-')} {...props} items={props.items} /> : null}
    </Sheet>
  );
}

const currentOf = (items: readonly ChatMessage[]): DriveCopy | undefined => {
  const copy = items[0]?.driveCopy;
  return copy?.status === 'done' && items.every((one) => one.driveCopy && sameDrivePlace(one.driveCopy, copy)) ? copy : undefined;
};

function useFolders(target: ServiceAskTarget, serviceId: string, path: readonly string[], made: readonly string[][]) {
  const answer = useServiceAsk('files', target, serviceId);
  if (!answer) return { folders: null, failure: null, offline: false };
  if (!answer.ok) return { folders: driveChildFolders([], [], made, path), failure: 'offline' in answer && answer.offline ? null : answer.message, offline: Boolean('offline' in answer && answer.offline) };
  return { folders: driveChildFolders(answer.value.files, answer.value.folders ?? [], made, path), failure: null, offline: Boolean('offline' in answer && answer.offline) };
}

function useSaveForm(items: readonly ChatMessage[], services: SpaceClient['services'], memory: DriveSaveMemory | null) {
  const current = currentOf(items);
  const start = driveSaveTargetOf(services, memory, current) ?? { serviceId: services[0]?.id ?? '', folder: [] };
  const [serviceId, setServiceId] = useState(start.serviceId);
  const [path, setPath] = useState<string[]>(start.folder);
  const [made, setMade] = useState<string[][]>([]);
  const [naming, setNaming] = useState(false);
  const [direction, setDirection] = useState<1 | -1>(1);
  const originals = items.map((one) => one.driveCopy?.name || originalDriveName(one.media ?? {}, one.at));
  const single = items.length === 1;
  const [text, setText] = useState(single ? originals[0]! : '');
  const names = single ? [text.trim() || originals[0]!] : driveSaveNames(originals, text);
  const place: DrivePlace = { serviceId, folder: path };
  const go = (next: string[], towards: 1 | -1) => {
    setDirection(towards);
    setNaming(false);
    setPath(next);
  };
  return {
    current, serviceId, path, made, naming, direction, single, text, names, place,
    unchanged: Boolean(current && sameDrivePlace(current, place) && names.every((name, index) => name === items[index]?.driveCopy?.name)),
    setText, setNaming, go,
    chooseService: (id: string) => {
      setServiceId(id);
      go([...(memory?.folders[id] ?? [])], 1);
    },
    create: (name: string) => {
      const next = [...path, name.trim()];
      setMade((all) => [...all, next]);
      go(next, 1);
      return null;
    },
  };
}

type Form = ReturnType<typeof useSaveForm>;

function SaveHeader({ items, moving, onClose }: { items: readonly ChatMessage[]; moving: boolean; onClose: () => void }) {
  const colors = useColores();
  return (
    <View className="flex-row items-center gap-3.5 px-2 pb-1">
      <ThumbStack items={items} />
      <View className="min-w-0 flex-1">
        <Text className="text-[17px] font-bold text-on-surface">{moving ? DRIVE_MOVE_ACTION : DRIVE_SAVE_ACTION}</Text>
        <Text numberOfLines={1} className="text-[13px] text-on-surface-variant">{driveSaveTitle(items.map((one) => one.media?.mime ?? ''))}</Text>
      </View>
      <Pressable testID="drive-cerrar" accessibilityLabel="Cerrar" onPress={onClose} className="h-11 w-11 items-center justify-center rounded-full">
        <X size={22} color={colors['on-surface']} />
      </Pressable>
    </View>
  );
}

function OfflineNote() {
  const colors = useColores();
  return (
    <View testID="drive-sin-senal" className="flex-row gap-2.5 rounded-2xl bg-surface p-3">
      <CloudOff size={18} color={colors.warning} />
      <Text className="min-w-0 flex-1 text-[13.5px] text-on-surface">Sin señal. Las carpetas son las guardadas en el teléfono; lo que elijas sale solo al volver la señal.</Text>
    </View>
  );
}

function SaveFooter({ form, onSave }: { form: Form; onSave: Props['onSave'] }) {
  const colors = useColores();
  return (
    <>
      <View className="flex-row gap-2.5 px-2.5 pt-1">
        <MapPin size={17} color={colors['en-linea']} />
        <Text className="min-w-0 flex-1 text-[13px] text-on-surface-variant">{form.single ? 'Va' : 'Van'} con su ubicación GPS, su hora y su sello. El mensaje sigue en el chat.</Text>
      </View>
      <Pressable testID="btn-guardar-drive" accessibilityRole="button" disabled={form.unchanged || !form.serviceId} onPress={() => onSave(form.place, form.names)} className={`mt-1.5 min-h-[52px] flex-row items-center justify-center gap-2 rounded-full bg-primary px-4 ${form.unchanged ? 'opacity-45' : ''}`}>
        <FolderUp size={20} color={colors['on-primary']} />
        <Text numberOfLines={1} className="text-[16px] font-bold text-on-primary">{form.unchanged ? 'Ya está aquí' : driveSaveButton(form.place, Boolean(form.current))}</Text>
      </Pressable>
    </>
  );
}

const namesPreview = (form: Form): string => {
  if (form.single) return '';
  return form.text.trim() ? `Quedan como «${form.names[0]}» … «${form.names[form.names.length - 1]}»` : 'Sin nombre, quedan con el de la cámara.';
};

const lastUsedTag = (form: Form, memory: DriveSaveMemory | null): string | undefined =>
  !form.current && form.path.length && memory?.serviceId === form.serviceId && memory.folders[form.serviceId]?.join('/') === form.path.join('/') ? 'La última que usaste' : undefined;

function SaveBody({ items, client, target, online, memory, onClose, onSave }: Props & { items: readonly ChatMessage[] }) {
  const services = useMemo(() => client.services.filter((one) => one.status !== 'rejected'), [client.services]);
  const form = useSaveForm(items, services, memory);
  const listed = useFolders(target, form.serviceId, form.path, form.made);
  return (
    <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 18, gap: 8 }} keyboardShouldPersistTaps="handled">
      <SaveHeader items={items} moving={Boolean(form.current)} onClose={onClose} />
      {!online || listed.offline ? <OfflineNote /> : null}
      {form.current ? <Text testID="drive-esta-en" className="px-2 text-[14px] font-semibold text-on-surface">{`Está en ${drivePlaceLabel(form.current, services)}`}</Text> : null}
      <Label text="Servicio" />
      <ServiceChips services={services} chosen={form.serviceId} onChoose={form.chooseService} />
      <Label text="Carpeta" aside={lastUsedTag(form, memory)} />
      <Crumbs path={form.path} onGo={(depth) => form.go(form.path.slice(0, depth), -1)} />
      <FolderList folders={listed.folders} failure={listed.failure} naming={form.naming} direction={form.direction} listKey={`${form.serviceId}/${form.path.join('/')}`} onEnter={(name) => form.go([...form.path, name], 1)} onName={() => form.setNaming(true)} onCreate={form.create} />
      <Label text={form.single ? 'Nombre' : 'Nombre de los archivos'} />
      <NameBox single={form.single} value={form.text} onChange={form.setText} extension={driveExtensionOf(items[0]?.media ?? {})} preview={namesPreview(form)} />
      <SaveFooter form={form} onSave={onSave} />
    </ScrollView>
  );
}
