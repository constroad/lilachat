import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Mic, MicOff, Phone, SwitchCamera, Users, Video, VideoOff } from 'lucide-react';
import { groupCallBanner, gridOf, mirrorsSelfView, type GroupCallRoom } from '@lilachat/shared';
import { Avatar } from '../../ui/Avatar';
import { CALL_WINDOW_CLASS, CallDock, HangUpButton, RoundButton } from '../callParts';
import { CallReactionOverlay, CallReactionPicker, useCallReactions } from '../CallReactions';
import type { WebGroupCall } from './useWebGroupCall';

const peopleCount = (count: number): string => `${count} ${count === 1 ? 'persona' : 'personas'}`;

/** «04:12», or that it is still connecting, like the phone's (`groupCallView.ts`). */
export function groupClock(seconds: number | null): string {
  if (seconds === null) return 'Conectando…';
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function useSecondsSince(startedAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [startedAt]);
  return startedAt === null ? null : Math.max(0, Math.floor((now - startedAt) / 1000));
}

/** One ground per place in the grid, the same as the phone's (prototype `callScreen`). */
const TILE_GROUND = ['bg-call-tile-1', 'bg-call-tile-2', 'bg-call-tile-3', 'bg-call-tile-4'] as const;

type TileProps = { name: string; stream: MediaStream | null; mine: boolean; mirrored: boolean; video: boolean };

function TilePicture(props: TileProps & { face: ReactNode }) {
  // A callback ref, like `CallOverlay`: `srcObject` does not go through JSX.
  const attach = useCallback((element: HTMLMediaElement | null) => {
    if (element && element.srcObject !== props.stream) element.srcObject = props.stream;
  }, [props.stream]);
  const hasVideo = props.video && Boolean(props.stream?.getVideoTracks().some((track) => track.enabled));
  return (
    <>
      {props.mine ? null : <audio ref={attach} autoPlay />}
      {hasVideo ? <video ref={attach} autoPlay playsInline muted className={`absolute inset-0 h-full w-full object-cover ${props.mirrored ? '[transform:scaleX(-1)]' : ''}`} /> : props.face}
    </>
  );
}

function Tile(props: TileProps & { place: number; nameAt: string }) {
  return (
    <div data-testid={props.mine ? 'mosaico-yo' : 'mosaico'} className={`relative grid min-h-0 place-items-center overflow-hidden rounded-[22px] ${TILE_GROUND[props.place % TILE_GROUND.length]}`}>
      <TilePicture {...props} face={<Avatar name={props.name} size={70} />} />
      <span className={`absolute left-2.5 max-w-[80%] truncate rounded-lg bg-black/40 px-2 py-0.5 text-[12px] font-bold ${props.nameAt}`}>{props.name}</span>
    </div>
  );
}

/** The group call (prototype, José 16/12): the others fill the window, I go small over them, with the 1:1 call's bar and effects. */
export function GroupCallOverlay(props: { group: WebGroupCall; me: string }) {
  const { group } = props;
  const seconds = useSecondsSince(group.call?.startedAt ?? null);
  const reactions = useCallReactions(group.call?.chatId ?? null, group.call?.chatName ?? '', 'groupcall');
  if (!group.call) return null;
  const { call } = group;
  const others = call.participants.filter((userId) => userId !== props.me);
  const mine = { key: props.me, name: 'Tú', stream: group.localStream, mine: true };
  const grid = others.length ? others.map((userId) => ({ key: userId, name: group.names[userId] || 'Participante', stream: group.streams.get(userId) ?? null, mine: false })) : [mine];
  const { columns } = gridOf(grid.length);
  const lastRow = Math.ceil(grid.length / columns) - 1;
  const nameAt = (index: number) => (Math.floor(index / columns) < lastRow ? 'bottom-2.5' : lastRow > 0 ? 'top-2.5' : 'top-16');
  const mirrored = mirrorsSelfView(group.facing);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 md:p-4" data-testid="pantalla-llamada-grupal">
      <div role="dialog" aria-label={`Llamada grupal en ${call.chatName}`} className={`${CALL_WINDOW_CLASS} bg-call-stage md:h-[min(720px,calc(100dvh-32px))] md:max-w-[720px]`}>
        <CallReactionOverlay played={reactions.played} onDone={reactions.clear} />
        <div className="grid min-h-0 flex-1 gap-1 p-1" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
          {grid.map((tile, index) => <Tile key={tile.key} place={index} nameAt={nameAt(index)} name={tile.name} stream={tile.stream} mine={tile.mine} mirrored={tile.mine && mirrored} video={call.video && (!tile.mine || group.cameraOn)} />)}
        </div>
        <div className="absolute inset-x-3.5 top-4 z-10 flex items-center gap-2">
          <span className="flex min-w-0 flex-1">
            <span className="flex min-w-0 items-center rounded-full bg-black/40 px-3 py-1.5 text-[15px] font-bold">
              <h2 className="truncate">{call.chatName}</h2>
              <span data-testid="leyenda-llamada-grupal" role="status" className="shrink-0 tabular-nums">{`\u00a0· ${groupClock(seconds)}`}</span>
            </span>
          </span>
          <span data-testid="personas-llamada-grupal" className="shrink-0 rounded-[10px] bg-black/40 px-2.5 py-1 text-[12px]">{peopleCount(call.participants.length)}</span>
        </div>
        {others.length ? (
          <div data-testid="mosaico-yo" className="absolute bottom-[176px] right-3.5 z-10 grid h-[140px] w-[100px] place-items-center overflow-hidden rounded-[18px] border-2 border-on-call bg-avatar-3">
            <TilePicture name={mine.name} stream={mine.stream} mine mirrored={mirrored} video={call.video && group.cameraOn} face={<span className="text-[16px] font-extrabold">Tú</span>} />
          </div>
        ) : null}
        <div className="absolute inset-x-3.5 bottom-[30px] z-10 flex flex-col items-start gap-3">
          {reactions.notice ? <p data-testid="aviso-llamada-grupal-reaccion" role="status" className="self-stretch rounded-2xl bg-black/60 px-3 py-2 text-center text-[13px]">{reactions.notice}</p> : null}
          <CallReactionPicker peerName={call.chatName} onSend={reactions.send} overVideo />
          <CallDock hangUpTestId="btn-colgar-grupal" hangUpLabel="Salir de la llamada" onHangUp={group.leave}>
            <RoundButton testId="btn-silenciar-grupal" label={group.muted ? 'Activar el micrófono' : 'Silenciar'} pressed={group.muted} onClick={group.toggleMute}>{group.muted ? <MicOff size={22} /> : <Mic size={22} />}</RoundButton>
            {call.video ? <RoundButton testId="btn-camara-grupal" label={group.cameraOn ? 'Apagar la cámara' : 'Prender la cámara'} pressed={!group.cameraOn} onClick={group.toggleCamera}>{group.cameraOn ? <Video size={22} /> : <VideoOff size={22} />}</RoundButton> : null}
            {call.video && group.canSwitch && group.cameraOn ? <RoundButton testId="btn-girar-camara-grupal" label="Girar la cámara" onClick={() => void group.switchCamera()}><SwitchCamera size={22} /></RoundButton> : null}
          </CallDock>
        </div>
      </div>
    </div>
  );
}

/** Someone started a call in one of my groups: join or ignore, in a corner, without covering the chat. */
export function GroupRingCard(props: { title: string; subtitle: string; video: boolean; onJoin: () => void; onIgnore: () => void }) {
  return (
    <div data-testid="aviso-llamada-grupal" role="alertdialog" aria-label={props.title} className="fixed right-4 top-4 z-50 flex w-[min(380px,calc(100vw-32px))] items-center gap-3 rounded-[26px] bg-call-top px-4 py-3 text-on-call shadow-2xl">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-on-call/[0.16]"><Users size={22} /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-bold">{props.title}</span>
        <span className="block text-[13px] text-on-call/80">{props.subtitle}</span>
      </span>
      <HangUpButton testId="btn-ignorar-llamada-grupal" label="Ignorar" size="dock" onClick={props.onIgnore} />
      <button type="button" data-testid="btn-unirse-llamada-grupal" aria-label="Unirse" title="Unirse" onClick={props.onJoin} className="grid h-[58px] w-[58px] shrink-0 place-items-center rounded-full bg-en-linea">{props.video ? <Video size={20} /> : <Phone size={20} />}</button>
    </div>
  );
}

/** Over a group chat while its call goes on: who is in it, and «Unirse». */
export function GroupCallStrip(props: { room: GroupCallRoom | null; me: string; busy: boolean; onJoin: () => void }) {
  const banner = groupCallBanner(props.room, props.me);
  if (!banner) return null;
  return (
    <div data-testid="franja-llamada-grupal" className="flex items-center gap-3 border-b border-outline/15 bg-en-linea/10 px-4 py-2">
      <Users size={18} className="text-en-linea" />
      <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{banner.text}</span>
      {banner.canJoin && !props.busy ? (
        <button type="button" data-testid="btn-unirse-franja" onClick={props.onJoin} className="rounded-full bg-en-linea px-4 py-1.5 text-[14px] font-bold text-background">Unirse</button>
      ) : null}
    </div>
  );
}
