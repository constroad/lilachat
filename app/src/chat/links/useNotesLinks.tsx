import { useCallback, useEffect, useMemo, useState, type ReactElement } from 'react';
import { Keyboard } from 'react-native';
import type { LinkNoteItem } from '@lilachat/shared';
import { CategoryMenuSheet, type CategoryMenuTarget } from './CategoryMenuSheet';
import { LinksHeaderButton } from './LinksHeaderButton';
import { LinksPage } from './LinksPage';
import { categoryNameOf } from './linkView';
import { putLinkSorting } from './linksApi';
import { MoveLinkSheet } from './MoveLinkSheet';
import type { NoteLinksBubble } from './NoteLinkBubble';
import { useChatLinks } from './useChatLinks';
import { useLinkOpener } from './useLinkOpener';
import { Alert } from '../../ui/ask/alert';

/** The sheet's exit (`Sheet`, 240 ms) and a frame or two. */
const SHEET_GONE_MS = 300;

type Params = {
  chatId: string;
  jwt: string;
  userId: string;
  /** How the page says where the links are saved. */
  kind: 'direct' | 'group' | 'notas';
  name: string;
  /** The chat list's `linksSorted`, which the server only sends where categories exist. */
  sorted?: boolean;
  onError: (text: string) => void;
};

export type NotesLinks = {
  /** The switch; the ⋮ offers it only in a notes chat (`chatMenuOptions`), the settings in any chat with categories. */
  enabled: boolean;
  toggleSorting: () => void;
  /** The bookmarks icon of the header. */
  button: ReactElement | null;
  /** The page over the chat while it is open, its sheets and the player. */
  screen: ReactElement | null;
  bubble: NoteLinksBubble | null;
};

/** Asks before turning it on: Lila reads every saved link, and that takes a minute or two. */
function confirmSorting(turnOn: boolean, onYes: () => void) {
  Alert.alert(
    turnOn ? 'Ordenar enlaces por categoría' : 'Dejar de ordenar enlaces',
    turnOn ? 'Obrix lee tus enlaces y los ordena. Tarda uno o dos minutos.' : 'Los enlaces nuevos ya no se ordenan. Tus categorías se guardan por si lo vuelves a encender.',
    [{ text: 'Cancelar', style: 'cancel' }, { text: turnOn ? 'Ordenar' : 'Dejar de ordenar', onPress: onYes }],
    { cancelable: true }
  );
}

/**
 * A chat's links by category (José 18/11; any notes chat, 1:1 or channel since 30/11), all that the chat screen
 * mounts. Since 16/12 (prototype out_o9/v8, option B) the chat stays clean: an icon in the header opens the page
 * «Enlaces» over it. Off by default, per chat. A channel member (`canEdit` false) moves links but does not
 * create, rename or merge.
 */
export function useNotesLinks({ chatId, jwt, userId, kind, name, sorted, onError }: Params): NotesLinks {
  const [enabled, setEnabled] = useState(Boolean(sorted));
  const state = useChatLinks({ chatId, jwt, active: enabled });
  const serverEnabled = state.links?.enabled;
  useEffect(() => {
    if (serverEnabled !== undefined) setEnabled(serverEnabled);
  }, [serverEnabled]);
  // «Categorías» switched in the chat's settings: the list brings it back.
  useEffect(() => {
    setEnabled(Boolean(sorted));
  }, [sorted]);
  const canEdit = state.links?.canEdit !== false;
  const opener = useLinkOpener();
  const [open, setOpen] = useState(false);
  const [movingSeq, setMovingSeq] = useState<number | null>(null);
  const [menu, setMenu] = useState<CategoryMenuTarget | null>(null);

  const toggleSorting = useCallback(() => {
    const turnOn = !enabled;
    confirmSorting(turnOn, () => {
      void putLinkSorting(jwt, chatId, turnOn).then((answer) => {
        if (!answer.ok) return onError(answer.message ?? 'No se pudo cambiar. Revisa tu conexión.');
        setEnabled(turnOn);
        setOpen(turnOn);
      });
    });
  }, [enabled, jwt, chatId, onError]);

  const { reload, retry, links } = state;
  const openMove = useCallback((seq: number) => {
    setMovingSeq(seq);
    // A link Lila just read may not be in the list yet: the sheet opens when it arrives.
    if (!links?.items.some((one) => one.seq === seq)) reload();
  }, [links, reload]);
  const bubble = useMemo<NoteLinksBubble | null>(() => {
    if (!enabled) return null;
    const categories = links?.categories ?? [];
    return {
      categoryName: (categoryId) => categoryNameOf(categories, categoryId),
      onMove: openMove,
      onRetry: (seq) => void retry(seq).then((failure) => failure && onError(failure)),
      onOpen: opener.open,
    };
  }, [enabled, links, openMove, retry, onError, opener.open]);

  const openItem = useCallback((item: LinkNoteItem) => opener.open(item.link.url), [opener.open]);
  const moreOf = useCallback((item: LinkNoteItem) => setMovingSeq(item.seq), []);
  const close = useCallback(() => setOpen(false), []);
  const closeSheets = useCallback(() => {
    Keyboard.dismiss();
    setMovingSeq(null);
    setMenu(null);
  }, []);
  // E2E 16/12: a name field that leaves with the keyboard up hands its focus to the chat's composer, under the
  // page, once the sheet has slid out: that one closes too.
  const sheetOpen = movingSeq !== null || menu !== null;
  useEffect(() => {
    if (sheetOpen || !open) return undefined;
    const timer = setTimeout(() => Keyboard.dismiss(), SHEET_GONE_MS);
    return () => clearTimeout(timer);
  }, [sheetOpen, open]);
  if (!enabled) return { enabled, toggleSorting, button: null, screen: null, bubble };

  const movingItem = links?.items.find((one) => one.seq === movingSeq) ?? null;
  const categories = links?.categories ?? [];
  const button = <LinksHeaderButton userId={userId} links={links?.items.length ?? 0} onOpen={() => setOpen(true)} />;
  const screen = (
    <>
      {open ? <LinksPage state={state} chat={{ kind, name }} onOpen={openItem} onMore={moreOf} onCategory={canEdit ? setMenu : undefined} onMenu={canEdit ? () => setMenu('menu') : undefined} onClose={close} /> : null}
      <MoveLinkSheet item={movingItem} categories={categories} onClose={closeSheets} onMove={state.move} onCreate={canEdit ? state.create : undefined} onRetry={retry} />
      <CategoryMenuSheet target={menu} categories={categories} onClose={closeSheets} onCreate={state.create} onRename={state.rename} onMerge={state.merge} onStopSorting={toggleSorting} />
      {opener.player}
    </>
  );
  return { enabled, toggleSorting, button, screen, bubble };
}
