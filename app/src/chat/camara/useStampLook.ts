import { getCurrentSpaceId, useStampLogo } from '../../spaces/currentSpace';
import { useCameraLogo } from './cameraLogoPref';
import { useLiveStamp } from './useLiveStamp';

/** The stamp the camera draws now: its clock and GPS, and the space's logo when its chip is on. */
export function useStampLook(on: boolean) {
  const live = useLiveStamp(on);
  const logoOn = useCameraLogo();
  const spaceLogo = useStampLogo(getCurrentSpaceId());
  return { on, live, logoOn, spaceLogo, logoUrl: logoOn && spaceLogo ? spaceLogo : null };
}
export type StampLook = ReturnType<typeof useStampLook>;
