import { useMemo, useState } from 'react';
import { ChevronRight, CloudOff, Folder, FolderPlus, FolderUp, MapPin, Play, X } from 'lucide-react';
import {
  DRIVE_FOLDER_SEGMENT_MAX,
  DRIVE_MOVE_ACTION,
  DRIVE_NAME_MAX,
  DRIVE_SAVE_ACTION,
  driveChildFolders,
  driveExtensionOf,
  drivePlaceLabel,
  driveSaveButton,
  driveSaveNames,
  driveSaveTargetOf,
  driveSaveTitle,
  folderNameProblem,
  originalDriveName,
  sameDrivePlace,
  type DriveCopy,
  type DrivePlace,
  type DriveSaveMemory,
  type SpaceClient,
  type SpaceClientService,
} from '@lilachat/shared';
import { LinkSheet, NameRow, SheetCard, SheetRow } from '../links/LinkSheet';
import { useServiceAsk, type ServiceAskTarget } from '../../spaces/clients/useServiceAsk';
import type { MensajeEnPantalla } from '../types';

/**
 * «Guardar en el Drive» / «Cambiar en el Drive» on the web (José 22/12, prototype «Obrix guardar en el Drive»):
 * a sheet at the foot on a phone and a dialog on a computer, as «Mover a» of IA Links.
 */
type Props = { items: readonly MensajeEnPantalla[]; client: SpaceClient; target: ServiceAskTarget; online: boolean; memory: DriveSaveMemory | null; onClose: () => void; onSave: (place: DrivePlace, names: string[]) => void };

const STATUS_LABEL: Record<string, string> = { in_progress: 'En curso', pending: 'Por iniciar', completed: 'Terminado' };

const currentOf = (items: readonly MensajeEnPantalla[]): DriveCopy | undefined => {
  const copy = items[0]?.driveCopy;
  return copy?.status === 'done' && items.every((one) => one.driveCopy && sameDrivePlace(one.driveCopy, copy)) ? copy : undefined;
};

function useSaveForm(items: readonly MensajeEnPantalla[], services: readonly SpaceClientService[], memory: DriveSaveMemory | null) {
  const current = currentOf(items);
  const start = driveSaveTargetOf(services, memory, current) ?? { serviceId: services[0]?.id ?? '', folder: [] };
  const [serviceId, setServiceId] = useState(start.serviceId);
  const [path, setPath] = useState<string[]>(start.folder);
  const [made, setMade] = useState<string[][]>([]);
  const [naming, setNaming] = useState(false);
  const originals = items.map((one) => one.driveCopy?.name || originalDriveName(one.media ?? {}, one.at));
  const single = items.length === 1;
  const [text, setText] = useState(single ? originals[0]! : '');
  const names = single ? [text.trim() || originals[0]!] : driveSaveNames(originals, text);
  const place: DrivePlace = { serviceId, folder: path };
  const go = (next: string[]) => {
    setNaming(false);
    setPath(next);
  };
  return {
    current, serviceId, path, made, naming, single, text, names, place, setText, setNaming, go,
    unchanged: Boolean(current && sameDrivePlace(current, place) && names.every((name, index) => name === items[index]?.driveCopy?.name)),
    chooseService: (id: string) => {
      setServiceId(id);
      go([...(memory?.folders[id] ?? [])]);
    },
    create: (name: string) => {
      const next = [...path, name.trim()];
      setMade((all) => [...all, next]);
      go(next);
    },
  };
}

type Form = ReturnType<typeof useSaveForm>;

export function Thumbs({ items }: { items: readonly MensajeEnPantalla[] }) {
  return (
    <div className="relative h-[60px] w-[60px] shrink-0">
      {items.slice(0, 3).map((item, index, shown) => (
        <span key={item.seq} className="absolute bottom-0 right-0 grid h-[52px] w-[52px] place-items-center overflow-hidden rounded-[14px] border-2 border-sheet bg-surface" style={{ transform: `rotate(${(index - shown.length + 1) * 8}deg)`, zIndex: index }}>
          {item.media?.thumbUrl || item.media?.mime?.startsWith('image/') ? <img src={item.media.thumbUrl || item.media.url} alt="" className="h-full w-full object-cover" /> : null}
          {item.media?.mime?.startsWith('video/') ? <Play size={18} aria-hidden className="absolute fill-white text-white" /> : null}
        </span>
      ))}
    </div>
  );
}

function Services({ services, form }: { services: readonly SpaceClientService[]; form: Form }) {
  return (
    <div className="flex snap-x snap-mandatory gap-2 overflow-x-auto pb-1">
      {services.map((service) => (
        <button key={service.id} type="button" data-testid={`drive-servicio-${service.id}`} aria-pressed={service.id === form.serviceId} onClick={() => form.chooseService(service.id)} className={`w-[210px] shrink-0 snap-start rounded-[18px] border-2 bg-surface px-3.5 py-2.5 text-left transition-colors ${service.id === form.serviceId ? 'border-primary' : 'border-transparent'}`}>
          <span className="flex items-center gap-1.5 text-[14.5px] font-bold"><i className={`h-[7px] w-[7px] shrink-0 rounded-full ${service.status === 'in_progress' ? 'bg-en-linea' : 'bg-on-surface-variant'}`} /><span className="truncate">{service.name}</span></span>
          <span className="block truncate text-[13px] text-on-surface-variant">{STATUS_LABEL[service.status] ?? service.stage_label}</span>
        </button>
      ))}
    </div>
  );
}

function Folders({ form, target }: { form: Form; target: ServiceAskTarget }) {
  const answer = useServiceAsk('files', target, form.serviceId);
  const folders = answer?.ok ? driveChildFolders(answer.value.files, answer.value.folders ?? [], form.made, form.path) : answer ? driveChildFolders([], [], form.made, form.path) : null;
  const failure = answer && !answer.ok && !('offline' in answer && answer.offline) ? answer.message : null;
  const names = folders?.map((one) => one.name) ?? [];
  return (
    <>
      <nav aria-label="Carpeta" className="flex min-h-9 flex-wrap items-center px-1.5 text-[14px] font-bold">
        {['Drive', ...form.path].map((level, depth, levels) => (
          <span key={`${depth}-${level}`} className="flex items-center">
            {depth > 0 ? <ChevronRight size={15} aria-hidden className="text-on-surface-variant" /> : null}
            {depth === levels.length - 1 ? <span className="px-1.5 py-1.5">{level}</span> : <button type="button" data-testid={`drive-miga-${depth}`} onClick={() => form.go(form.path.slice(0, depth))} className="rounded-lg px-1.5 py-1.5 text-primary hover:bg-on-surface/5">{level}</button>}
          </span>
        ))}
      </nav>
      <div key={`${form.serviceId}/${form.path.join('/')}`} className="motion-safe:animate-[obrix-drive-in_.24s_cubic-bezier(.2,.8,.2,1)]">
        <SheetCard>
          {folders === null ? <p className="px-[18px] py-3 text-[14px] text-on-surface-variant">Cargando carpetas…</p> : null}
          {failure ? <p className="px-[18px] py-3 text-[14px] text-on-surface-variant">{failure}</p> : null}
          {folders?.length === 0 && !failure ? <p className="px-[18px] py-3 text-[14px] text-on-surface-variant">Sin subcarpetas. Se guarda aquí mismo.</p> : null}
          {(folders ?? []).map((folder) => (
            <SheetRow key={folder.name} testId={`drive-carpeta-${folder.name}`} label={folder.name} icon={Folder} onClick={() => form.go([...form.path, folder.name])} trailing={<span className="flex items-center gap-1 text-[13px] font-normal text-on-surface-variant">{folder.count === 1 ? '1 archivo' : `${folder.count} archivos`}<ChevronRight size={18} aria-hidden /></span>} />
          ))}
          {form.naming ? (
            <NameRow testId="drive-nueva-carpeta-nombre" action="Crear" placeholder="Nombre de la carpeta" maxLength={DRIVE_FOLDER_SEGMENT_MAX} onSave={async (name) => folderNameProblem(name, names) ?? (form.create(name), null)} />
          ) : (
            <SheetRow testId="drive-nueva-carpeta" label="Nueva carpeta aquí" icon={FolderPlus} accent onClick={() => form.setNaming(true)} />
          )}
        </SheetCard>
      </div>
    </>
  );
}

function NameBox({ form, extension }: { form: Form; extension: string }) {
  const preview = form.single ? '' : form.text.trim() ? `Quedan como «${form.names[0]}» … «${form.names[form.names.length - 1]}»` : 'Sin nombre, quedan con el de la cámara.';
  return (
    <div className="space-y-2 rounded-[22px] bg-surface p-3">
      <label className="flex min-h-[46px] items-center rounded-[14px] border-2 border-transparent bg-background px-3 focus-within:border-primary">
        <input data-testid="drive-nombre" value={form.text} onFocus={(event) => event.currentTarget.select()} maxLength={DRIVE_NAME_MAX} onChange={(event) => form.setText(event.target.value)} placeholder={form.single ? 'Nombre del archivo' : 'Un nombre para todos (opcional)'} aria-label={form.single ? 'Nombre del archivo' : 'Nombre para todos'} className="min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-on-surface-variant" />
        {form.single ? <span className="text-[15px] font-semibold text-on-surface-variant">.{extension}</span> : null}
      </label>
      {preview ? <p data-testid="drive-nombres-vista" className="px-1 text-[13px] text-on-surface-variant">{preview}</p> : null}
    </div>
  );
}

const lastUsed = (form: Form, memory: DriveSaveMemory | null) =>
  !form.current && form.path.length > 0 && memory?.serviceId === form.serviceId && memory.folders[form.serviceId]?.join('/') === form.path.join('/');

export function DriveSaveSheetWeb({ items, client, target, online, memory, onClose, onSave }: Props) {
  const services = useMemo(() => client.services.filter((one) => one.status !== 'rejected'), [client.services]);
  const form = useSaveForm(items, services, memory);
  const title = form.current ? DRIVE_MOVE_ACTION : DRIVE_SAVE_ACTION;
  return (
    <LinkSheet title={title} onClose={onClose} testId="hoja-guardar-drive">
      <header className="flex items-center gap-3.5 px-2">
        <Thumbs items={items} />
        <div className="min-w-0 flex-1">
          <h2 className="text-[17px] font-bold">{title}</h2>
          <p className="truncate text-[13px] text-on-surface-variant">{driveSaveTitle(items.map((one) => one.media?.mime ?? ''))}</p>
        </div>
        <button type="button" data-testid="drive-cerrar" aria-label="Cerrar" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full hover:bg-on-surface/5"><X size={22} aria-hidden /></button>
      </header>
      {online ? null : <p data-testid="drive-sin-senal" className="flex gap-2.5 rounded-2xl bg-surface p-3 text-[13.5px]"><CloudOff size={18} aria-hidden className="shrink-0 text-warning" />Sin señal. Lo que elijas sale solo al volver la señal.</p>}
      {form.current ? <p data-testid="drive-esta-en" className="px-2 text-[14px] font-semibold">Está en {drivePlaceLabel(form.current, services)}</p> : null}
      <p className="px-2 pt-1 text-[13px] font-bold text-on-surface-variant">Servicio</p>
      <Services services={services} form={form} />
      <p className="flex justify-between px-2 pt-1 text-[13px] font-bold text-on-surface-variant">Carpeta{lastUsed(form, memory) ? <span className="font-semibold">La última que usaste</span> : null}</p>
      <Folders form={form} target={target} />
      <p className="px-2 pt-1 text-[13px] font-bold text-on-surface-variant">{form.single ? 'Nombre' : 'Nombre de los archivos'}</p>
      <NameBox form={form} extension={driveExtensionOf(items[0]?.media ?? {})} />
      <p className="flex gap-2.5 px-2.5 text-[13px] text-on-surface-variant"><MapPin size={17} aria-hidden className="shrink-0 text-en-linea" />{form.single ? 'Va' : 'Van'} con su ubicación GPS, su hora y su sello. El mensaje sigue en el chat.</p>
      <button type="button" data-testid="btn-guardar-drive" disabled={form.unchanged || !form.serviceId} onClick={() => onSave(form.place, form.names)} className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-[16px] font-bold text-on-primary transition-transform active:scale-[.98] disabled:opacity-45">
        <FolderUp size={20} aria-hidden />
        <span className="truncate">{form.unchanged ? 'Ya está aquí' : driveSaveButton(form.place, Boolean(form.current))}</span>
      </button>
    </LinkSheet>
  );
}
