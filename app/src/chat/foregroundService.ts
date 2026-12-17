import { detenerServicio, iniciarServicio } from '../../modules/servicio-socket/src';
import { createServiceKeeper } from './serviceKeeper';

/** The only door to the phone's foreground service: starting and stopping it on its own closes the app (`serviceKeeper.ts`). */
export const foregroundService = createServiceKeeper({ start: iniciarServicio, stop: detenerServicio, after: (ms, run) => void setTimeout(run, ms), now: Date.now });
