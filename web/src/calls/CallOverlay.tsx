import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Mic, MicOff, MonitorUp, MonitorX, Phone, SwitchCamera, Video, VideoOff } from 'lucide-react';
import { callCaption } from '@lilachat/shared';
import { mirrorsSelfView } from '@lilachat/shared';
import { CALL_WINDOW_CLASS, CallDock, HangUpButton, RoundButton } from './callParts';
import { CallMoreMenu } from './CallMoreMenu';
import { CallReactionOverlay, CallReactionPicker, useCallReactions } from './CallReactions';
import { Avatar } from '../ui/Avatar';
import type { WebCall } from './useWebCall';

const CLOCK_TICK_MS = 1_000;

/** The second hand of the call clock, only while it is active. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => window.clearInterval(timer);
  }, [running]);
  return now;
}

/**
 * A stream into a media element: `srcObject` cannot go through JSX. A callback
 * ref, not an effect: the other's video arrives while it rings and its element
 * mounts only on answering; an effect on `[stream]` never saw that element
 * (in the E2E the web got the phone's video and showed black).
 */
function useStreamRef(stream: MediaStream | null) {
  return useCallback((element: HTMLMediaElement | null) => {
    if (element && element.srcObject !== stream) element.srcObject = stream;
  }, [stream]);
}

/**
 * The call over the web (prototype `callScreen`, José 16/12), the same as the
 * phone's: on its own dark ground in both modes, it fills a phone and is a
 * window on a computer. By voice, the face, the buttons with their names, the
 * effects always in sight and hanging up apart; by video, the other fills it,
 * with a floating bar and my own view at the bottom right. Esc does not hang
 * up: a call is not closed by accident.
 */
export function CallOverlay({ call, peerPhoto }: { call: WebCall; /** The chat's photo, for the middle of the window. */ peerPhoto?: string }) {
  const { state, session, media, muted, cameraOn, localStream, remoteStream, error } = call;
  const active = state?.fase === 'activa';
  const now = useNow(active);
  const remoteMedia = useStreamRef(remoteStream);
  const localVideo = useStreamRef(localStream);
  const reactions = useCallReactions(active && session ? session.chatId : null, session?.peerName ?? '');
  if (!state || !session) return null;
  const ringing = state.fase === 'sonando';
  const inVideo = session.videoCall && !ringing && state.fase !== 'terminada';
  const showRemote = inVideo && active && Boolean(remoteStream?.getVideoTracks().length);
  const caption = error ?? callCaption({ state, media, video: session.videoCall, now });
  const encrypted = active && !error && !session.videoCall && media === 'conectada';
  const line = <p data-testid="leyenda-llamada" role="status" className={`tabular-nums ${showRemote ? 'shrink-0 text-[15px] font-bold' : 'mt-1 text-[15px]'} ${error ? 'text-call-end' : showRemote ? '' : 'text-on-call/75'}`}>{showRemote ? `\u00a0· ${caption}` : encrypted ? `${caption} · Cifrada` : caption}</p>;
  const mic = { testId: 'btn-silenciar', label: muted ? 'Activar' : 'Silenciar', pressed: muted, onClick: call.toggleMute, children: muted ? <MicOff size={22} /> : <Mic size={22} /> };
  const more = (named: boolean) => (active ? <CallMoreMenu call={call} button={(props) => <RoundButton testId="btn-mas-opciones" label="Más" named={named} {...props} />} /> : null);
  const notices = (
    <>
      {call.sharingScreen ? <p data-testid="aviso-compartiendo" role="status" className="self-stretch rounded-2xl bg-black/60 px-3 py-2 text-center text-[13px]">Estás compartiendo tu pantalla</p> : null}
      {active && reactions.notice ? <p data-testid="aviso-llamada" role="status" className="self-stretch rounded-2xl bg-black/60 px-3 py-2 text-center text-[13px]">{reactions.notice}</p> : null}
    </>
  );
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 md:p-4" data-testid="pantalla-llamada">
      <div role="dialog" aria-label={`Llamada con ${session.peerName}`} className={`${CALL_WINDOW_CLASS} md:h-[min(680px,calc(100dvh-32px))] md:max-w-[440px] ${showRemote ? 'bg-call-stage' : 'bg-gradient-to-b from-call-top to-call-bottom'}`}>
        <audio ref={remoteMedia} autoPlay />
        <CallReactionOverlay played={reactions.played} onDone={reactions.clear} />
        {inVideo ? (
          <>
            <video ref={remoteMedia} autoPlay playsInline muted className={`absolute inset-0 h-full w-full object-cover ${showRemote ? '' : 'invisible'}`} />
            <video ref={localVideo} autoPlay playsInline muted data-testid="video-propio" className={`absolute bottom-[176px] right-3.5 z-10 h-[140px] w-[100px] rounded-[18px] border-2 border-on-call bg-call-stage object-cover ${mirrorsSelfView(call.facing) ? '[transform:scaleX(-1)]' : ''} ${cameraOn ? '' : 'invisible'}`} />
          </>
        ) : null}
        {showRemote ? (
          <div className="absolute left-3.5 top-4 z-10 flex max-w-[85%] items-center rounded-full bg-black/40 px-3 py-1.5">
            <h2 className="truncate text-[15px] font-bold">{session.peerName}</h2>
            {line}
          </div>
        ) : (
          <div className={`flex flex-col items-center px-6 text-center ${inVideo ? 'flex-1 justify-center pb-44' : 'pt-[14%]'}`}>
            <Avatar name={session.peerName} foto={peerPhoto} size={120} />
            <h2 className="mt-5 max-w-full truncate text-[28px] font-extrabold leading-9">{session.peerName}</h2>
            {line}
          </div>
        )}
        {inVideo ? (
          <div className="absolute inset-x-3.5 bottom-[30px] z-10 flex flex-col items-start gap-3">
            {notices}
            {active ? <CallReactionPicker peerName={session.peerName} onSend={reactions.send} overVideo /> : null}
            <CallDock onHangUp={call.hangUp}>
              <RoundButton {...mic} />
              {localStream?.getVideoTracks().length ? <RoundButton testId="btn-camara" label={cameraOn ? 'Cámara' : 'Sin cámara'} pressed={!cameraOn} onClick={call.toggleCamera}>{cameraOn ? <Video size={22} /> : <VideoOff size={22} />}</RoundButton> : null}
              {call.canSwitch && cameraOn && !call.sharingScreen ? <RoundButton testId="btn-girar-camara" label="Girar" onClick={() => void call.switchCamera()}><SwitchCamera size={22} /></RoundButton> : null}
              {active && call.canShareScreen ? <RoundButton testId="btn-compartir-pantalla" label={call.sharingScreen ? 'Dejar de compartir' : 'Compartir pantalla'} pressed={call.sharingScreen} onClick={() => void call.toggleScreenShare()}>{call.sharingScreen ? <MonitorX size={22} /> : <MonitorUp size={22} />}</RoundButton> : null}
              {more(false)}
            </CallDock>
          </div>
        ) : (
          <div className="mt-auto flex flex-col items-center gap-[22px] px-4 pb-10">
            {notices}
            {ringing ? (
              <div className="flex items-start gap-20">
                <NamedCircle name="Rechazar"><HangUpButton testId="btn-rechazar-llamada" label="Rechazar" size="big" onClick={call.hangUp} /></NamedCircle>
                <NamedCircle name="Contestar">
                  <button type="button" data-testid="btn-contestar-llamada" aria-label="Contestar" title="Contestar" onClick={() => void call.answer()} className="grid h-[72px] w-[72px] place-items-center rounded-full bg-en-linea transition-transform active:scale-95">{session.videoCall ? <Video size={30} /> : <Phone size={30} />}</button>
                </NamedCircle>
              </div>
            ) : state.fase === 'terminada' ? null : (
              <>
                <div className="relative flex items-start justify-center gap-[18px]">
                  <RoundButton {...mic} named />
                  {more(true)}
                </div>
                {active ? <CallReactionPicker peerName={session.peerName} onSend={reactions.send} /> : null}
                <HangUpButton testId="btn-colgar" label="Colgar" size="big" onClick={call.hangUp} />
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function NamedCircle(props: { name: string; children: ReactNode }) {
  return <span className="flex flex-col items-center gap-2 text-[13px] text-on-call/80">{props.children}{props.name}</span>;
}
