import { DRIVE_VIDEO_SECONDS, saveMeasured, type DispatchDesk, type DispatchPlace, type ShotMoment, type ThermometerShot } from '@lilachat/shared';
import { openWebCamera, shootOrPick } from '../../chat/camera/cameraRequests';
import { cameraEnvironment, liveCameraFits } from '../../chat/camera/shotStamp';
import { readTemperature, uploadOf } from './dispatchApi';

/** The browser's own file dialog, for the gallery and for a computer. */
export function pickFiles(options: { accept: string; multiple?: boolean }, onFiles: (files: File[]) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = options.accept;
  input.multiple = options.multiple === true;
  input.onchange = () => onFiles([...(input.files ?? [])]);
  input.click();
}

const VIDEO = { video: { maxSeconds: DRIVE_VIDEO_SECONDS } };
const ASKS = {
  thermometer: { title: 'Temperatura de salida', hint: 'Encuadra el número', gallery: false },
  laboratory: { title: 'Fotos de laboratorio', ...VIDEO },
  production: { title: 'Foto del inicio de producción' },
} as const;
const MOMENT_TITLE: Record<ShotMoment, string> = { arrival: 'Ingreso', exit: 'Salida', other: 'Otras fotos' };

/** Obrix's camera on a phone, the file dialog on a computer. */
export function shoot(what: 'laboratory' | 'production', onFile: (file: File) => void): void {
  const ask = ASKS[what];
  shootOrPick(ask, {}, () => pickFiles({ accept: 'video' in ask ? 'image/*,video/*' : 'image/*' }, (files) => files.slice(0, 'video' in ask ? undefined : 1).forEach(onFile)), onFile);
}
/** The camera stays open and each shot goes up by itself (José 17/12); a computer picks as many files as it wants. */
export const shootEvidence = (desk: DispatchDesk, place: DispatchPlace, moment: ShotMoment): void =>
  shootOrPick({ title: MOMENT_TITLE[moment], ...VIDEO, burst: { onShot: (file) => desk.uploadForBurst(uploadOf(place, file, false, moment)) } }, {}, () => pickEvidence(desk, place, moment), () => undefined);
export const pickEvidence = (desk: DispatchDesk, place: DispatchPlace, moment: ShotMoment): void =>
  pickFiles({ accept: 'image/*,video/*', multiple: true }, (picked) => picked.forEach((file) => void desk.upload(uploadOf(place, file, false, moment))));

/** The photo counts as evidence too, but only the one whose number is confirmed. */
function readingOf(desk: DispatchDesk, place: DispatchPlace, file: File): ThermometerShot {
  const asked = uploadOf(place, file, true);
  return { preview: asked.preview, reading: readTemperature(place, file), keep: () => void desk.upload(asked) };
}
/** On a phone it is read, corrected and saved inside the camera (José 17/12); a computer has a sheet with the same number. */
export function measureTemperature(desk: DispatchDesk, place: DispatchPlace, now: { saved: number | null; picture?: string }, onSheet: () => void): void {
  if (!liveCameraFits(cameraEnvironment(), {})) return onSheet();
  void openWebCamera({ ...ASKS.thermometer, measure: { ...now, read: (file) => readingOf(desk, place, file), save: (draft, shot) => saveMeasured(desk, draft, shot) } });
}
export const pickThermometer = (desk: DispatchDesk, place: DispatchPlace, onShot: (shot: ThermometerShot) => void): void =>
  pickFiles({ accept: 'image/*' }, ([file]) => file && onShot(readingOf(desk, place, file)));
