import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { RTCView, type MediaStream } from 'react-native-webrtc';
import { StatusBar } from 'expo-status-bar';
import { gridOf, mirrorsSelfView } from '@lilachat/shared';
import { Modal } from '../../ui/Modal';
import { Avatar } from '../../ui/Avatar';
import { useMargenes } from '../../ui/useMargenes';
import { CallDock, CallNotice, CallPill, CallVideoTop, QuickReactions } from '../CallControls';
import { groupCallControls } from '../callBarLayout';
import { CallReactionOverlay, CallReactionSheet } from '../CallReactions';
import { useGroupReactions } from './useGroupReactions';
import { callStageOf, groupCallClock, groupCallCaption, peopleCount, tilesOf, type Tile } from './groupCallView';
import type { GroupCall } from './useGroupCall';

function useSecondsSince(startedAt: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (startedAt === null) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [startedAt]);
  return startedAt === null ? null : Math.max(0, Math.floor((now - startedAt) / 1000));
}

/** NativeWind only sees literal classes: one per place in the grid (prototype `callScreen`). */
const TILE_GROUND = ['bg-call-tile-1', 'bg-call-tile-2', 'bg-call-tile-3', 'bg-call-tile-4'] as const;
const FACE_SIZE = 70;
/** The floating bar and the effects over it: nothing to read goes under them. */
const CONTROLS_ROOM = 172;

/** One person: their video, or their initials on their own tone while it has not arrived or it is a voice call. */
function GroupTile(props: { tile: Tile<MediaStream>; place: number; video: boolean; cameraOn: boolean; mirrored: boolean; /** The last row's names go above, clear of the bar. */ nameAt: { top: number } | { bottom: number } }) {
  const { tile } = props;
  const showVideo = props.video && tile.stream && (tile.mine ? props.cameraOn : tile.stream.getVideoTracks().length > 0);
  return (
    <View className={`flex-1 items-center justify-center overflow-hidden rounded-[22px] ${TILE_GROUND[props.place % TILE_GROUND.length]}`} testID={`mosaico-${tile.mine ? 'yo' : tile.key}`}>
      {showVideo ? (
        <RTCView streamURL={tile.stream!.toURL()} objectFit="cover" mirror={tile.mine && props.mirrored} zOrder={0} style={StyleSheet.absoluteFill} />
      ) : (
        <Avatar nombre={tile.name} tamano={FACE_SIZE} />
      )}
      <View className="absolute left-2.5 max-w-[85%] rounded-lg bg-black/40 px-2 py-0.5" style={props.nameAt}>
        <Text className="text-[12px] font-bold text-on-call" numberOfLines={1}>{tile.name}</Text>
      </View>
    </View>
  );
}

/** Me, small and over the others (prototype), clear of the bar; alone in the room I am the tile of the screen. */
function SelfTile(props: { stream: MediaStream | null; video: boolean; mirrored: boolean; bottom: number }) {
  return (
    <View testID="mosaico-yo" style={[styles.self, { bottom: props.bottom }]} className="items-center justify-center border-2 border-on-call bg-avatar-3">
      {props.video && props.stream ? <RTCView streamURL={props.stream.toURL()} objectFit="cover" mirror={props.mirrored} zOrder={1} style={StyleSheet.absoluteFill} /> : <Text className="text-[16px] font-extrabold text-on-call">Tú</Text>}
    </View>
  );
}

const styles = StyleSheet.create({ self: { position: 'absolute', right: 14, width: 100, height: 140, borderRadius: 18, overflow: 'hidden', zIndex: 1 } });

/**
 * The group call (pending 56; prototype `callScreen`, José 16/12): the others
 * in a grid that fills the screen, each on their own ground, me in a small
 * view over it, and the same floating bar and effects as the 1:1 video call.
 */
export function GroupCallScreen(props: { group: GroupCall; me: string; onMinimize: () => void }) {
  const { group } = props;
  const margins = useMargenes();
  const { width, height } = useWindowDimensions();
  const seconds = useSecondsSince(group.call?.startedAt ?? null);
  const reactions = useGroupReactions(group.call?.chatId ?? null);
  const [reacting, setReacting] = useState(false);
  if (!group.call) return null;
  const { call } = group;
  const { grid, self } = callStageOf(tilesOf({ me: props.me, myStream: group.localStream, participants: call.participants, streams: group.streams, nameOf: (userId) => group.names[userId] || 'Participante' }));
  // Lying down, two or three fit better side by side than stacked.
  const columns = width > height ? Math.min(grid.length, 4) : gridOf(grid.length).columns;
  const rows: Tile<MediaStream>[][] = [];
  for (let index = 0; index < grid.length; index += columns) rows.push(grid.slice(index, index + columns));
  const mirrored = mirrorsSelfView(group.facing);
  return (
    <Modal visible animationType="fade" statusBarTranslucent onRequestClose={props.onMinimize}>
      <StatusBar style="light" />
      <View className="flex-1 bg-call-stage" testID="pantalla-llamada-grupal">
        <View className="flex-1 gap-1 p-1">
          {rows.map((row, rowIndex) => (
            <View key={row.map((tile) => tile.key).join('-')} className="flex-1 flex-row gap-1">
              {row.map((tile, index) => (
                <GroupTile key={tile.key} tile={tile} place={rowIndex * columns + index} video={call.video} cameraOn={group.cameraOn} mirrored={mirrored} nameAt={rowIndex < rows.length - 1 ? { bottom: 10 } : { top: rowIndex > 0 ? 10 : margins.cabecera + 62 }} />
              ))}
            </View>
          ))}
        </View>
        <CallVideoTop name={call.chatName} caption={groupCallClock(seconds)} onMinimize={props.onMinimize}>
          <View className="rounded-[10px] bg-black/40 px-2.5 py-1"><Text className="text-[12px] text-on-call">{peopleCount(call.participants.length)}</Text></View>
        </CallVideoTop>
        {self ? <SelfTile stream={self.stream} video={call.video && group.cameraOn} mirrored={mirrored} bottom={margins.pie + CONTROLS_ROOM} /> : null}
        <View className="absolute left-3.5 right-3.5 items-start gap-2.5" style={{ bottom: margins.pie + 16 }}>
          <View className="self-stretch"><CallNotice text={reactions.notice} /></View>
          <QuickReactions overVideo onEmoji={(emoji) => reactions.send({ kind: 'emoji', id: emoji })} onMore={() => setReacting(true)} />
          <View className="w-full max-w-[460px] self-center">
            <CallDock
              controls={groupCallControls({ video: call.video, cameraOn: group.cameraOn })}
              cameraOn={group.cameraOn}
              muted={group.muted}
              speaker
              sharing={false}
              frontCamera={group.facing === 'user'}
              onMore={() => undefined}
              onToggleCamera={group.toggleCamera}
              onFlip={group.switchCamera}
              onScreen={() => undefined}
              onToggleSpeaker={() => undefined}
              onToggleMute={group.toggleMute}
              onHangUp={group.leave}
            />
          </View>
        </View>
        <CallReactionOverlay played={reactions.played} onDone={reactions.clear} />
      </View>
      {reacting ? <CallReactionSheet peerName={call.chatName} onSend={reactions.send} onClose={() => setReacting(false)} /> : null}
    </Modal>
  );
}

/** Minimized, the group call goes on under the same pill as the 1:1 one. */
export function GroupCallPill(props: { group: GroupCall; onRestore: () => void }) {
  const seconds = useSecondsSince(props.group.call?.startedAt ?? null);
  if (!props.group.call) return null;
  return <CallPill peerName={props.group.call.chatName} caption={groupCallCaption(props.group.call.participants.length, seconds)} onPress={props.onRestore} />;
}
