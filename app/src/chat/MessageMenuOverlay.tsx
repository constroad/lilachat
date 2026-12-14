import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { canOpenThread, isAnimatedImage, miReaccion, puedeReaccionar } from '@lilachat/shared';
import { useOverlayHost } from '../ui/overlay/OverlayHost';
import { OverlayModal } from '../ui/overlay/OverlayModal';
import { BarraDeReacciones } from './reacciones/BarraDeReacciones';
import { convertGifToSticker } from './gifs/gifOptions';
import { dimAround, menuPlacement, type MenuAlign, type Rect } from './menuPlacement';
import { measureList, measureMessage, onListDrag } from './messageAnchors';
import type { ChatMessage } from './useChat';

/** Scale and fade of the menu and the dimming (José 14/12: like WhatsApp and Telegram). */
const OPEN_MS = 140;
const START_SCALE = 0.9;

export type MenuTarget = { message: ChatMessage; align: MenuAlign; inset: number };

type Props = {
  chatId: string;
  target: MenuTarget | null;
  myUserId: string;
  jwt: string;
  encrypted: boolean;
  onReact: (seq: number, emoji: string | null) => void;
  onMore: (seq: number) => void;
  /** «Responder en hilo»: drops the selection and opens the thread. */
  onThread: (seq: number) => void;
  /** Back or a reaction: the selection ends. */
  onClose: () => void;
};

/**
 * The long-press menu (emojis, «+», thread, GIF to sticker) floating over the
 * chosen message, with the rest of the conversation dimmed (José 14/12). It
 * used to be a row inside the list: the conversation moved down when it
 * appeared and up when it went. The dimming lets touches through: tapping
 * another message adds it to the selection, which closes the menu; a drag on
 * the list closes it too, leaving the selection.
 */
export function MessageMenuOverlay(props: Props) {
  const host = useOverlayHost();
  const message = props.target?.message ?? null;
  const [draggedAway, setDraggedAway] = useState<number | null>(null);
  useEffect(() => {
    // A new long press on the same message opens its menu again.
    if (!message) setDraggedAway(null);
    return onListDrag(() => message && setDraggedAway(message.seq));
  }, [message]);
  if (!host || !message) return null;
  const options = menuOptions(message, props.encrypted);
  const visible = options.react && draggedAway !== message.seq;
  const toSticker = (seq: number) => {
    props.onClose();
    void convertGifToSticker({ jwt: props.jwt, chatId: message.chatId, seq, url: message.media?.url ?? '' });
  };
  return (
    <OverlayModal host={host} visible={visible} onRequestClose={props.onClose} testID="menu-del-mensaje">
      <MenuLayer key={message.seq} chatId={props.chatId} seq={message.seq} align={props.target?.align ?? 'start'} inset={props.target?.inset ?? 0} onLost={() => setDraggedAway(message.seq)}>
        <BarraDeReacciones seq={message.seq} mia={false} conAvatar={false} miEmoji={miReaccion(message.reacciones, props.myUserId)} onElegir={props.onReact} onMas={props.onMore} onHilo={options.thread ? props.onThread : undefined} onGifSticker={options.gifSticker ? toSticker : undefined} />
      </MenuLayer>
    </OverlayModal>
  );
}

/** What the menu offers for a message: the same rules the bar had inside the list. */
function menuOptions(message: ChatMessage, encrypted: boolean): { react: boolean; thread: boolean; gifSticker: boolean } {
  const facts = { seq: message.seq, deletedAt: message.deletedAt, kind: message.kind, system: message.system, cifrado: encrypted };
  return {
    react: puedeReaccionar(facts),
    thread: canOpenThread({ ...facts, hiloDe: message.hiloDe }),
    // A GIF (José, 22/10): not in a secret chat, where it is encrypted.
    gifSticker: !encrypted && !message.deletedAt && isAnimatedImage(message.media?.mime),
  };
}

type Frame = { host: Rect; list: Rect | null; bubble: Rect };

/** Measures the host, the list and the message, then places the menu and the dimming with one short animation. */
function MenuLayer(props: { chatId: string; seq: number; align: MenuAlign; inset: number; onLost: () => void; children: React.ReactNode }) {
  const hostRef = useRef<View>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [menuSize, setMenuSize] = useState<{ width: number; height: number } | null>(null);
  const progress = useSharedValue(0);
  const measureAll = () => {
    hostRef.current?.measureInWindow((x, y, width, height) => {
      void Promise.all([measureMessage(props.chatId, props.seq), measureList(props.chatId)]).then(([bubble, list]) => {
        if (!bubble) return props.onLost();
        setFrame({ host: { x, y, width, height }, bubble: props.inset ? { ...bubble, x: bubble.x + props.inset, width: bubble.width - props.inset } : bubble, list });
      });
    });
  };
  const placed = frame && menuSize ? menuPlacement({ bubble: frame.bubble, host: frame.host, menu: menuSize, align: props.align }) : null;
  useEffect(() => {
    if (placed) progress.value = withTiming(1, { duration: OPEN_MS, easing: Easing.out(Easing.cubic) });
  }, [Boolean(placed)]);
  const dimStyle = useAnimatedStyle(() => ({ opacity: progress.value }));
  const menuStyle = useAnimatedStyle(() => ({ opacity: progress.value, transform: [{ scale: START_SCALE + (1 - START_SCALE) * progress.value }] }));
  const onMenuLayout = (event: LayoutChangeEvent) => setMenuSize({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height });
  return (
    <View ref={hostRef} style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={measureAll}>
      {frame?.list ? (
        <Animated.View style={[StyleSheet.absoluteFill, dimStyle]} pointerEvents="none">
          {dimAround({ list: frame.list, bubble: frame.bubble, host: frame.host }).map((part) => (
            <View key={`${part.x}:${part.y}`} className="absolute bg-black/25" style={{ left: part.x, top: part.y, width: part.width, height: part.height }} />
          ))}
        </Animated.View>
      ) : null}
      <Animated.View
        onLayout={onMenuLayout}
        style={[styles.menu, menuStyle, placed ? { left: placed.left, top: placed.top, transformOrigin: placed.above ? 'bottom' : 'top' } : null]}
      >
        {props.children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({ menu: { position: 'absolute', left: 0, top: 0 } });
