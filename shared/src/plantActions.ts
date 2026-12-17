import type { DeskState, DispatchDesk } from './dispatchDesk.js';
import type { DispatchTruck, PlantDispatch, QueueCompany } from './plantDispatch.js';
import { additiveNotice, productionNotice, tankAdditiveOf, type TankAdditive } from './plantExtras.js';
import { closingArgs, matchTrucks, temperatureToSave, type ClosingDraft, type TemperatureDraft, type ThermometerShot } from './plantUnit.js';

/** What the plant does beside its units (Portal §3.2, second batch). Each one answers whether it was done; the desk says why not. */
const some = (data: unknown): true | null => (data && typeof data === 'object' ? true : null);

/** `photoId`: the photo already in Obrix; our server turns it into the signed address Portal asks for. */
export async function tellProduction(desk: DispatchDesk, companyId: string, action: { start: true; photoId: string } | { start: false }): Promise<boolean> {
  const args = action.start ? { accion: 'comenzar', fotoId: action.photoId } : { accion: 'terminar' };
  const answer = await desk.ask('produccion_de_planta', { empresaId: companyId, ...args }, some);
  if (!answer?.ok) return false;
  await desk.load();
  desk.say({ message: productionNotice('code' in answer ? answer.code : undefined) });
  return true;
}

export async function tankAdditive(desk: DispatchDesk, companyId: string, tankId: string, levelCm: number): Promise<TankAdditive | null> {
  const answer = await desk.ask('aditivo_de_tanque', { empresaId: companyId, tanqueId: tankId, nivelCm: levelCm }, tankAdditiveOf);
  return answer?.ok && 'value' in answer ? answer.value : null;
}
export async function tellAdditive(desk: DispatchDesk, companyId: string, tankId: string, levelCm: number): Promise<boolean> {
  const answer = await desk.ask('avisar_aditivo_de_tanque', { empresaId: companyId, tanqueId: tankId, nivelCm: levelCm }, some);
  if (answer?.ok) desk.say({ message: additiveNotice('code' in answer ? answer.code : undefined) });
  return answer?.ok === true;
}

const NO_REPORT = 'sin_informe';
/** Whether the closing's sheet is over. An order without a plant report has nothing to close: it says so and goes too (Test, 17/12). */
export async function closePlantReport(desk: DispatchDesk, dispatchId: string, draft: ClosingDraft, operator: string): Promise<boolean> {
  const answer = await desk.ask('cerrar_informe_de_planta', { despachoId: dispatchId, ...closingArgs(draft, operator) }, some);
  const without = answer?.ok === false && answer.code === NO_REPORT;
  if (without) desk.say({ message: 'Este pedido no tiene un informe de planta que cerrar. El despacho ya está terminado.' });
  if (answer?.ok) desk.say({ message: 'Informe de planta cerrado.' });
  return answer?.ok === true || without;
}

/** The number first, and its photo only with it: a photo looked at and discarded must not stay in Portal as evidence (E2E 16/12). */
export async function saveTemperature(desk: DispatchDesk, draft: TemperatureDraft, shot: ThermometerShot | null): Promise<boolean> {
  const save = temperatureToSave(draft);
  if (!save || !(await desk.temperature(save.value, save.source))) return false;
  shot?.keep();
  return true;
}

/** From the camera, over the photo: why it was not saved, or null. A number that did not change writes nothing. */
export async function saveMeasured(desk: DispatchDesk, draft: TemperatureDraft, shot: ThermometerShot | null): Promise<string | null> {
  const unit = desk.unit;
  if (!shot && unit && unit.temperature !== null && temperatureToSave(draft)?.value === unit.temperature) return null;
  return (await saveTemperature(desk, draft, shot)) ? null : desk.state.notice?.message ?? 'No se guardó. Inténtalo de nuevo.';
}

/** «Consultar cubicaje»: the plates that match, under the company they belong to. */
export function trucksByCompany({ queue, options }: Pick<DeskState, 'queue' | 'options'>, typed: string): { company: QueueCompany; trucks: DispatchTruck[] }[] {
  return (queue?.companies ?? []).map((company) => ({ company, trucks: matchTrucks(options[company.id]?.trucks ?? [], typed) })).filter((group) => group.trucks.length);
}

/** What opens as a page of its own inside «Despachos». */
export type PlantPage = 'lab' | 'tanks';
export type PlantMenuStep = 'menu' | 'cubication' | 'plant' | 'cancel';
/** «Acciones de planta», the same in the app and the web. */
export type PlantMenuProps = { desk: DispatchDesk; state: DeskState; dispatch: PlantDispatch | null; canWrite: boolean; onPage: (page: PlantPage) => void; onClose: () => void };
