import { Types } from 'mongoose';
import { FormFileModel, keepSignedPhoto } from './botForms.js';
import { signedFormFileUrl } from './botFiles.js';
import { askPhotoRead } from './botPhotoRead.js';
import type { CommandError } from './botCommands.js';
import { dispatchDoorOf } from './dispatchDoor.js';
import type { ItemDoor } from './itemDoor.js';
import { stampAskedOf } from './stampAsked.js';

/**
 * The dispatches' photos that are not a unit's evidence (those go straight to Portal with its permission): the one
 * that starts the production, which Portal takes as a signed Obrix address, and the thermometer's while it is read.
 * Kept a day like a form's, under the installation it was taken for.
 */
const SIGNED_FOR_MS = 14 * 60_000;
const PRODUCTION = 'produccion_de_planta';
const UNAVAILABLE = { temperature_c: null, reason: 'unavailable' };

const refused = (status: CommandError['status'], error: string, message: string): CommandError => ({ status, error, message });
const field = (body: unknown, key: string): unknown => (body && typeof body === 'object' ? (body as Record<string, unknown>)[key] : undefined);

export async function keepDispatchPhoto(workspaceId: string, userId: Types.ObjectId, body: unknown, file: Parameters<typeof keepSignedPhoto>[2]) {
  const door = await dispatchDoorOf(workspaceId, field(body, 'chat_id'), userId);
  if (!door) return refused(404, 'not_found', 'Los despachos no están encendidos aquí.');
  const stamp = stampAskedOf(body);
  const { _id: owner, workspaceId: space } = door.installation;
  return keepSignedPhoto(userId, { owner, folder: String(door.chatId ?? space), spaceOf: async () => space }, file, stamp ? { burn: stamp, taken: stamp } : {});
}

/** Only what this same person took for this same installation. */
const ownPhoto = async (id: unknown, door: ItemDoor, userId: Types.ObjectId) =>
  typeof id === 'string' && Types.ObjectId.isValid(id) ? FormFileModel.findOne({ _id: id, runId: door.installation._id, userId }).select('_id mime createdAt').lean() : null;

/**
 * The production's photo by its id: an address never comes from the phone. Signed from the instant it was taken, so a
 * resend carries the same arguments and agentes knows it is the same request.
 */
export async function withProductionPhoto(asked: { tool: string; args: Record<string, unknown> }, door: ItemDoor, userId: Types.ObjectId): Promise<Record<string, unknown> | CommandError> {
  if (asked.tool !== PRODUCTION) return asked.args;
  const { fotoId, fotoUrl: _never, ...args } = asked.args;
  if (fotoId === undefined) return args;
  const photo = await ownPhoto(fotoId, door, userId);
  if (!photo || photo.createdAt.getTime() + SIGNED_FOR_MS < Date.now()) return refused(400, 'photo_expired', 'La foto venció. Tómala otra vez.');
  return { ...args, fotoUrl: signedFormFileUrl(String(photo._id), photo.createdAt.getTime()) };
}

/** Agentes' own words (`temperature_c`, `reason`); off, slow or not allowed is one same «write it». */
export async function readThermometer(workspaceId: string, userId: Types.ObjectId, body: unknown): Promise<unknown> {
  const door = await dispatchDoorOf(workspaceId, field(body, 'chat_id'), userId);
  const photo = door && (await ownPhoto(field(body, 'photo_id'), door, userId));
  if (!door || !photo) return UNAVAILABLE;
  const said = await askPhotoRead({ ...door.installation, webhookUrl: door.app.webhookUrl }, { kind: 'thermometer', file: { url: signedFormFileUrl(String(photo._id)), mime: photo.mime }, user: { id: String(userId) } });
  return said && typeof said === 'object' && 'temperature_c' in said ? said : UNAVAILABLE;
}
