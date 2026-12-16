import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { frameOf, type LiveSelfieHandle } from '../LiveSelfie';
import { TextLink } from './stepPieces';

/** The live front camera, round as the approved design; the page's button takes the frame. */
export const RoundSelfie = forwardRef<LiveSelfieHandle, { testId: string }>(function RoundSelfie({ testId }, ref) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'asking' | 'live' | 'denied'>('asking');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let stream: MediaStream | null = null;
    let alive = true;
    if (!navigator.mediaDevices) return setState('denied');
    setState('asking');
    void navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }).then((opened) => {
      if (!alive) return opened.getTracks().forEach((track) => track.stop());
      stream = opened;
      if (video.current) video.current.srcObject = opened;
      setState('live');
    }).catch(() => alive && setState('denied'));
    return () => {
      alive = false;
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [attempt]);
  useImperativeHandle(ref, () => ({
    capture: async () => (state === 'live' ? frameOf(video.current) : null),
  }), [state]);
  if (state === 'denied') {
    return (
      <div data-testid={testId} className="w-full rounded-[26px] bg-surface px-4 py-5 text-center">
        <p className="text-[17px]">Para firmar, la cámara tiene que estar prendida. Permite la cámara en el navegador.</p>
        <TextLink testId="btn-permitir-camara" label="Intentar de nuevo" onClick={() => setAttempt((count) => count + 1)} />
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
