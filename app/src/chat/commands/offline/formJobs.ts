import * as FileSystem from 'expo-file-system/legacy';
import { sendFormJob, type CommandScope, type FieldJobFile, type FormPhotoUpload, type PhotoFields } from '@lilachat/shared';
import { registerFieldHandler } from '../../../spaces/clients/fieldQueueStore';
import { openQueuedForm, sendFormPhoto, submitAppForm } from '../commandsApi';

/** The queue's sender of the forms filled without signal (José 17/12); the background drain loads it too. */
const NO_FILE = { ok: false as const, status: 400, message: 'El teléfono ya no tiene la foto. Vuelve a tomarla.' };

export async function uploadKept(jwt: string, scope: CommandScope, commandId: string, file: FieldJobFile, fields: PhotoFields): Promise<FormPhotoUpload> {
  const info = await FileSystem.getInfoAsync(file.ref).catch(() => null);
  return info?.exists ? sendFormPhoto(jwt, scope, commandId, { uri: file.ref, name: file.name, mime: file.mime }, fields) : NO_FILE;
}

registerFieldHandler('app_form', (job, jwt) =>
  sendFormJob(job, {
    openQueued: (one) => openQueuedForm(jwt, one),
    upload: (scope, commandId, file, fields) => uploadKept(jwt, scope, commandId, file, fields),
    submit: (scope, commandId, values, doneAt) => submitAppForm(jwt, scope, commandId, values, { doneAt }),
  })
);
