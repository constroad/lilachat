import { FormCamera } from './FormCamera';
import { useCameraAsk } from './cameraRequests';

/** Mounted once at the root: the camera that `openCamera` asks for, over whatever screen is open. */
export function CameraHost() {
  const pending = useCameraAsk();
  return pending ? <FormCamera key={pending.id} ask={pending.ask} onFinish={pending.finish} /> : null;
}
