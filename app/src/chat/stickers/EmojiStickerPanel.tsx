import { memo, useCallback, useEffect, useState } from 'react';
import { Pressable, Text, ToastAndroid, View } from 'react-native';
import { Delete } from 'lucide-react-native';
import { lastPanelTab, type PanelTab, type WinkId } from '@lilachat/shared';
import { storePanelTab, useStoredPanelTab } from '../../ui/panelTabPref';
import { WinkPanel } from '../WinkPanel';
import { GifPanel } from '../gifs/GifPanel';
import { useGifsAvailable } from '../gifs/gifsApi';

import { PanelDeEmojis } from '../PanelDeEmojis';
import { useColores } from '../../ui/tema';
import { reportarError } from '../../ui/reportarError';
import { subjectCutout } from '../../../modules/subject-cutout/src';
import { StickerPanel } from './StickerPanel';
import { CreateSticker } from './CreateSticker';
import { CreateVideoSticker } from './CreateVideoSticker';
import { pickStickerSource, type GalleryVideo, type PickedPhoto } from './pickStickerSource';
import { useStickers } from './useStickers';
import { useSavedStickerSheets } from './useSavedStickerSheets';
import { StickerPhotoContext } from './useStickerCutout';
import type { StickerThread } from './stickersApi';


let modelRequested = false;
/** Opening «Stickers» already asks for the cutout model: by the time a photo is picked it is usually there. */
function prefetchCutoutModel() {
  if (modelRequested || !subjectCutout) return;
  modelRequested = true;
  subjectCutout.prepare().catch((error: unknown) => reportarError('EmojiStickerPanel.prefetch', error));
}

type PanelTabItem = { key: PanelTab; label: string };

/**
 * One UI pills (José 15/12, prototype `.ptabs`): «Emoji · Stickers · GIF · Guiños», the current one filled with the
 * own bubble's color, and the backspace key on the right.
 */
function PanelTabBar(props: { tabs: readonly PanelTabItem[]; active: PanelTab; onTab: (key: PanelTab) => void; onBackspace: () => void }) {
  const colors = useColores();
  return (
    <View className="flex-row items-center gap-1 px-3 pb-2">
      <View accessibilityRole="tablist" className="min-w-0 flex-1 flex-row items-center gap-1">
        {props.tabs.map(({ key, label }) => {
          const active = props.active === key;
          return (
            <Pressable key={key} testID={`pestana-panel-${key}`} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active }} onPress={() => props.onTab(key)} className={`h-[34px] items-center justify-center rounded-full px-3 ${active ? 'bg-on-surface' : ''}`}>
              <Text numberOfLines={1} className={`text-[14px] font-bold ${active ? 'text-background' : 'text-on-surface-variant'}`}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Pressable testID="btn-borrar-emoji" accessibilityLabel="Borrar" onPress={props.onBackspace} className="h-10 w-10 items-center justify-center rounded-full active:bg-outline/15">
        <Delete size={20} color={colors['on-surface']} />
      </Pressable>
    </View>
  );
}

/**
 * The panel that replaces the keyboard (design `s1-app-panel-stickers`; One UI 15/12, prototype `stickersSheet()`):
 * a sheet with its grab, Emoji · Stickers · GIF · Guiños pills and the backspace key. It owns the
 * «Crear sticker» editor: the result goes to «Mis stickers» and to THIS chat.
 */
export const EmojiStickerPanel = memo(function EmojiStickerPanel(props: {
  jwt: string;
  chatId: string;
  chatName: string;
  withStickers: boolean;
  /** Whether the current tab's grid is built: in the chat, only while the panel is on screen. The editors stay either way. */
  bodyMounted?: boolean;
  onPickEmoji: (emoji: string) => void;
  onBackspace: () => void;
  /** From a thread (20/10): the stickers go to it; `onStickerSent` lets the thread close its sheet. */
  thread?: StickerThread;
  onStickerSent?: () => void;
  /** The message being replied to when the sticker is tapped: it quotes it (20/10). */
  replyTo?: () => number | undefined;
  /** Winks (José, 21/10): the «Guiños» tab, where nudges and winks are allowed; the nudge lives on top of it. */
  onWink?: (wink: WinkId, replyToSeq?: number) => void;
  onNudge?: () => void;
}) {
  const { onWink, bodyMounted = true } = props;
  const [creating, setCreating] = useState(false);
  /** A new editor each time (its layers and brushes do not leak into the next sticker); it stays mounted to slide out. */
  const [editorSession, setEditorSession] = useState(0);
  const stickers = useStickers(props.jwt);
  const saved = useSavedStickerSheets(props.jwt, stickers);
  // GIPHY only when the server has its key (backlog 37); never in a secret chat.
  const gifs = useGifsAvailable(props.jwt) && props.withStickers;
  const closeEditor = useCallback(() => setCreating(false), []);
  /** «Crear» (José 26/11, design sc-01a): a photo opens the cutout editor; a video or a GIF, the one with sound. */
  const [photoForSticker, setPhotoForSticker] = useState<PickedPhoto | null>(null);
  const [videoForSticker, setVideoForSticker] = useState<GalleryVideo | null>(null);
  const create = useCallback(async () => {
    const picked = await pickStickerSource();
    if (!picked) return;
    if ('refusal' in picked) return ToastAndroid.show(picked.refusal, ToastAndroid.SHORT);
    if (picked.kind === 'clip') return setVideoForSticker(picked.clip);
    setPhotoForSticker(picked.photo);
    setEditorSession((before) => before + 1);
    setCreating(true);
  }, []);
  const tabs: PanelTabItem[] = [
    { key: 'emoji', label: 'Emoji' },
    ...(props.withStickers ? [{ key: 'stickers' as const, label: 'Stickers' }] : []),
    ...(gifs ? [{ key: 'gifs' as const, label: 'GIF' }] : []),
    ...(onWink ? [{ key: 'winks' as const, label: 'Guiños' }] : []),
  ];
  // It opens on the tab used last (José, 21/10), if this chat offers it.
  const tab = lastPanelTab(useStoredPanelTab(), tabs.map((one) => one.key));
  const setTab = storePanelTab;
  // Opening straight on «Stickers» asks for the cutout model too.
  useEffect(() => {
    if (bodyMounted && tab === 'stickers') prefetchCutoutModel();
  }, [bodyMounted, tab]);
  return (
    <View testID="hoja-panel-stickers" className="flex-1 rounded-t-[30px] bg-background pt-2.5">
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" className="mb-3 h-1 w-9 self-center rounded-full bg-outline/25" />
      <PanelTabBar
        tabs={tabs}
        active={tab}
        onTab={(key) => {
          setTab(key);
          if (key === 'stickers') prefetchCutoutModel();
        }}
        onBackspace={props.onBackspace}
      />
      {!bodyMounted ? null : tab === 'emoji' ? (
        <PanelDeEmojis onElegir={props.onPickEmoji} />
      ) : tab === 'gifs' ? (
        <GifPanel jwt={props.jwt} chatId={props.chatId} target={() => ({ ...props.thread, replyToSeq: props.replyTo?.() })} onSent={props.onStickerSent} />
      ) : tab === 'winks' && onWink ? (
        <WinkPanel recipient={props.chatName} onSend={(wink) => { onWink(wink, props.replyTo?.()); props.onStickerSent?.(); }} onNudge={props.onNudge} />
      ) : (
        <View style={{ flex: 1 }}>
          <StickerPanel stickers={stickers} onSend={(sticker) => void stickers.send(props.chatId, sticker, { ...props.thread, replyToSeq: props.replyTo?.() }).then((sent) => sent && props.onStickerSent?.())} onCreate={() => void create()} onOptions={saved.onOptions} />
        </View>
      )}
      {saved.sheets}
      {videoForSticker ? (
        <CreateVideoSticker key={videoForSticker.uri} visible video={videoForSticker} onClose={() => setVideoForSticker(null)} onSave={stickers.saveFromVideo} voiceDoor={stickers.voiceDoor} onSend={(sticker) => stickers.send(props.chatId, sticker, { ...props.thread, replyToSeq: props.replyTo?.() })} />
      ) : null}
      <StickerPhotoContext.Provider value={photoForSticker}>
        <CreateSticker key={editorSession} visible={creating} chatName={props.chatName} onClose={closeEditor} onSave={stickers.save} onSend={(sticker) => stickers.send(props.chatId, sticker, { ...props.thread, replyToSeq: props.replyTo?.() })} />
      </StickerPhotoContext.Provider>
    </View>
  );
});
