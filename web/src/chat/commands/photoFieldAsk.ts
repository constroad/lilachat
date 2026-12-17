import type { BurstReceipt, FormField } from '@lilachat/shared';
import type { WebCameraAsk } from '../camera/cameraRequests';

type PhotoDefinition = Extract<FormField, { kind: 'photo' }>;

/** What a form's photo asks of the camera: open until the last one that fits (José 17/12), and its gallery only where the form takes it. */
export const photoFieldAsk = (field: PhotoDefinition, room = 1, onShot?: (file: File) => BurstReceipt): WebCameraAsk => ({
  title: field.label,
  gallery: field.gallery === true,
  ...(room > 1 && onShot ? { burst: { max: room, onShot } } : {}),
});
