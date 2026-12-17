import { forwardRef, useImperativeHandle } from 'react';
import { TextLink } from '../commands/steps/stepPieces';
import { frameOf, useCameraStream } from './useWebCamera';

const SELFIE_QUALITY = 0.8;

export type SelfieHandle = { capture: () => Promise<File | null> };

/** The one live selfie of Obrix (José 16/12, round as its approved design): the page's button takes the frame. */
export const SelfieRing = forwardRef<SelfieHandle, { testId?: string }>(function SelfieRing({ testId }, ref) {
  const { video, state, retry } = useCameraStream('picture', 'user', 'small');
  useImperativeHandle(ref, () => ({
    capture: async () => {
      const blob = state === 'live' ? await frameOf(video.current, SELFIE_QUALITY) : null;
      return blob && new File([blob], 'selfie.jpg', { type: 'image/jpeg' });
    },
  }), [state, video]);
  if (state === 'denied') {
    return (
      <div data-testid={testId} className="w-full rounded-[26px] bg-surface px-4 py-5 text-center">
        <p className="text-[17px]">Para firmar, la cámara tiene que estar prendida. Permite la cámara en el navegador.</p>
        <TextLink testId="btn-permitir-camara" label="Intentar de nuevo" onClick={retry} />
      </div>
    );
  }
  return (
    <div data-testid={testId} className="relative h-[232px] w-[232px] shrink-0 overflow-hidden rounded-full bg-surface-variant [@media(max-height:480px)]:h-[180px] [@media(max-height:480px)]:w-[180px]">
      <video ref={video} autoPlay playsInline muted className="h-full w-full -scale-x-100 object-cover" />
      <span className="absolute bottom-[16%] left-1/2 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full bg-black/70 px-3.5 py-1.5 text-[15px] font-bold text-white"><span className="h-2.5 w-2.5 rounded-full bg-badge" />Mira a la cámara</span>
    </div>
  );
});
