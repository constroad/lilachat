import { useState } from 'react';
import { Delete } from 'lucide-react';
import type { GifResult, LibrarySticker, WinkId } from '@lilachat/shared';
import { WinkPanel } from '../WinkPanel';
import { GifPanel } from '../gifs/GifPanel';
import { useGifsAvailable } from '../gifs/gifsApi';
import PanelDeEmojis from '../PanelDeEmojis';
import { StickerPanel } from './StickerPanel';
import { CreateStickerWeb } from './CreateStickerWeb';
import { CreateStickerFromVideo } from './CreateStickerFromVideo';
import { useStickers } from './useStickers';
import { StickerSoundDialog } from './StickerSoundDialog';
import { StickerExportDialog } from './StickerExportDialog';
import { stickerSourceOf, type StickerSource } from './videoSticker';
import { giphyGifFile, stickerVideoFile, type StickerThread } from './stickersApi';
import { hasTouchKeyboard } from '../../ui/touchKeyboard';
import { lastPanelTab, type PanelTab } from '@lilachat/shared';

/** `thread`: from a thread (20/10) the sticker goes to it; `onSent` lets the thread close its picker. */
export type StickerChat = { jwt: string; me: string; chatId: string; chatName: string; thread?: StickerThread; onSent?: () => void; replyToSeq?: number };

/**
 * The emoji button panel on the web (design `s1-web-stickers`; One UI 15/12, prototype `stickersSheet()`): a sheet
 * with its grab and Emoji · Stickers · GIF · Guiños pills, like the app. Without `chat` (a secret chat)
 * only Emoji is left. Loaded when opened (`lazy` in the Composer).
 */
export default function EmojiStickerPanel({ onPickEmoji, onBackspace, chat, winks }: { onPickEmoji: (emoji: string) => void; /** The ⌫ of a phone, where the panel hides the keyboard that had one. */ onBackspace?: () => void; chat?: StickerChat; winks?: { recipient: string; onSend: (wink: WinkId) => void; onNudge?: () => void } }) {
  // GIPHY only when the server has its key (backlog 37); never in a secret chat (no `chat`).
  const gifs = useGifsAvailable(chat?.jwt) && Boolean(chat);
  const tabs: { key: PanelTab; label: string }[] = [
    { key: 'emoji', label: 'Emoji' },
    ...(chat ? [{ key: 'stickers' as const, label: 'Stickers' }] : []),
    ...(gifs ? [{ key: 'gifs' as const, label: 'GIF' }] : []),
    ...(winks ? [{ key: 'winks' as const, label: 'Guiños' }] : []),
  ];
  // It opens on the tab used last (José, 21/10), if this chat offers it.
  const [tab, setTabState] = useState<PanelTab>(() => lastPanelTab(readStoredTab(), tabs.map((one) => one.key)));
  const setTab = (next: PanelTab) => {
    setTabState(next);
    storeTab(next);
  };
  return (
    <div data-testid="hoja-panel-stickers" className="oneui-stk-sheet rounded-[30px] bg-sheet px-3 pb-3.5 pt-2.5 shadow-lg">
      <div aria-hidden className="mx-auto mb-3 h-1 w-9 rounded-full bg-outline/25" />
      <div className="flex items-center">
      {tabs.length > 1 ? (
        // One UI pills (prototype `.ptabs`): the current one filled with the own bubble's color.
        <div role="tablist" className="mb-3 flex min-w-0 flex-1 items-center gap-1">
          {tabs.map(({ key, label }) => (
            <button key={key} type="button" role="tab" aria-label={label} data-testid={`pestana-panel-${key}`} aria-selected={tab === key} onClick={() => setTab(key)} className={`h-[34px] rounded-full px-3.5 text-[14px] font-bold transition-colors ${tab === key ? 'bg-on-surface text-background' : 'text-on-surface-variant hover:bg-surface'}`}>
              {label}
            </button>
          ))}
        </div>
      ) : null}
      {onBackspace && hasTouchKeyboard() ? (
        <button type="button" data-testid="btn-borrar-emoji" aria-label="Borrar" onClick={onBackspace} className="mb-3 ml-auto grid h-10 w-10 shrink-0 place-items-center rounded-full text-on-surface active:bg-outline/15">
          <Delete size={20} />
        </button>
      ) : null}
      </div>
      {tab === 'stickers' && chat ? <Stickers chat={chat} /> : tab === 'gifs' && chat ? <Gifs chat={chat} /> : tab === 'winks' && winks ? <WinkPanel recipient={winks.recipient} onSend={winks.onSend} onNudge={winks.onNudge} /> : <PanelDeEmojis onElegir={onPickEmoji} />}
    </div>
  );
}

/** What «Crear» opened: the photo editor or the clip one (video or GIF), with the chosen file. */
type Creating = { source: StickerSource; file: File };

function Stickers({ chat }: { chat: StickerChat }) {
  const stickers = useStickers(chat.jwt, chat.me);
  const [creating, setCreating] = useState<Creating | null>(null);
  const [notice, setNotice] = useState('');
  const [soundFor, setSoundFor] = useState<LibrarySticker | null>(null);
  const [exportFor, setExportFor] = useState<LibrarySticker | null>(null);
  const target = { ...chat.thread, replyToSeq: chat.replyToSeq };
  const create = (file: File) => {
    const source = stickerSourceOf(file);
    setNotice(source ? '' : 'Elige una foto, un video o un GIF.');
    if (source) setCreating({ source, file });
  };
  const close = () => setCreating(null);
  return (
    <>
      <StickerPanel
        library={stickers.library}
        recents={stickers.recents}
        packs={stickers.packs}
        error={notice || stickers.error}
        onSend={(sticker) => void stickers.send(chat.chatId, sticker, target).then((sent) => sent && chat.onSent?.())}
        onCreate={create}
        onToggleFavorite={(sticker) => void stickers.toggleFavorite(sticker)}
        onRemove={(sticker) => void stickers.remove(sticker)}
        onSound={setSoundFor}
        onRemoveSound={(sticker) => void stickers.setSound(sticker, { sound: { kind: 'none' }, audio: null }).then((done) => !done.ok && setNotice(done.message))}
        onExport={setExportFor}
      />
      {soundFor ? <StickerSoundDialog sticker={soundFor} onSave={stickers.setSound} voiceDoor={stickers.voiceDoor} onClose={() => setSoundFor(null)} /> : null}
      {exportFor ? <StickerExportDialog sticker={exportFor} makeVideo={() => stickerVideoFile(chat.jwt, exportFor.id)} onClose={() => setExportFor(null)} /> : null}
      {creating?.source === 'clip' ? <CreateStickerFromVideo chatName={chat.chatName} initialClip={creating.file} onClose={close} onSave={stickers.saveVideo} voiceDoor={stickers.voiceDoor} onSend={(sticker) => stickers.send(chat.chatId, sticker, target)} /> : null}
      {creating?.source === 'photo' ? <CreateStickerWeb chatName={chat.chatName} initialPhoto={creating.file} onClose={close} onSave={stickers.save} onSend={(sticker) => stickers.send(chat.chatId, sticker, target)} onRemove={stickers.remove} /> : null}
    </>
  );
}

/**
 * The GIF tab (José 27/11, design sa-04): a click sends the GIF as always; its «Sticker con sonido» opens the clip
 * editor with that GIF, without sending it first.
 */
function Gifs({ chat }: { chat: StickerChat }) {
  const stickers = useStickers(chat.jwt, chat.me);
  const [clip, setClip] = useState<File | null>(null);
  const [notice, setNotice] = useState('');
  const target = { ...chat.thread, replyToSeq: chat.replyToSeq };
  const openEditor = async (gif: GifResult) => {
    setNotice('');
    const fetched = await giphyGifFile(chat.jwt, gif.id);
    if (fetched.ok) setClip(fetched.file);
    else setNotice(fetched.message);
  };
  return (
    <div className="oneui-stk-fill h-80">
      <GifPanel jwt={chat.jwt} chatId={chat.chatId} target={target} onSent={chat.onSent} onSoundSticker={(gif) => void openEditor(gif)} notice={notice} />
      {clip ? <CreateStickerFromVideo chatName={chat.chatName} initialClip={clip} onClose={() => setClip(null)} onSave={stickers.saveVideo} voiceDoor={stickers.voiceDoor} onSend={(sticker) => stickers.send(chat.chatId, sticker, target)} /> : null}
    </div>
  );
}

const PANEL_TAB_KEY = 'lilachat.panel.pestana';

function readStoredTab(): string | null {
  try {
    return window.localStorage.getItem(PANEL_TAB_KEY);
  } catch {
    return null;
  }
}

function storeTab(tab: PanelTab): void {
  try {
    window.localStorage.setItem(PANEL_TAB_KEY, tab);
  } catch (error) {
    console.warn('[panel] no se pudo recordar la pestaña:', error instanceof Error ? error.message : error);
  }
}

