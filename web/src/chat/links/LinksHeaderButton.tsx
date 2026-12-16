import { useEffect, useRef, useState } from 'react';
import { BOOKMARKS_ICON_PATHS, linksHintKey, linksHintOpened, linksHintShown, parseLinksHint, serializeLinksHint, showsLinksHint, type LinksHint } from '@lilachat/shared';
import { HEADER_ICON } from '../headerIcon';
import { useLinkNotes } from './linkNotesStore';

function readHint(userId: string): LinksHint {
  try {
    return parseLinksHint(localStorage.getItem(linksHintKey(userId)));
  } catch {
    return parseLinksHint(null);
  }
}

function saveHint(userId: string, hint: LinksHint): void {
  try {
    localStorage.setItem(linksHintKey(userId), serializeLinksHint(hint));
  } catch {
    // Private mode: the ring may come back on the next visit.
  }
}

const prefersReducedMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

/**
 * The header's bookmarks (José 16/12, prototype out_o9/v8): the page «Enlaces» of this chat. Its ring is a help
 * for whoever has not found it yet (`showsLinksHint`): decided once per opened chat, when its links are known.
 */
export function LinksHeaderButton({ jwt, chatId, userId, onOpen }: { jwt: string; chatId: string; userId: string; onOpen: () => void }) {
  const links = useLinkNotes(jwt, chatId, true).state.notes?.items.length ?? 0;
  const [ring, setRing] = useState(false);
  const decidedFor = useRef('');
  useEffect(() => {
    setRing(false);
  }, [chatId]);
  useEffect(() => {
    if (links < 1 || decidedFor.current === chatId) return;
    decidedFor.current = chatId;
    const hint = readHint(userId);
    if (!showsLinksHint(hint, { links, reducedMotion: prefersReducedMotion() })) return;
    saveHint(userId, linksHintShown(hint));
    setRing(true);
  }, [links, chatId, userId]);
  const open = () => {
    saveHint(userId, linksHintOpened(readHint(userId)));
    setRing(false);
    onOpen();
  };
  return (
    <button type="button" data-testid="btn-enlaces" aria-label="Enlaces guardados" title="Enlaces guardados" onClick={open} className={HEADER_ICON}>
      {ring ? <span data-testid="aro-enlaces" aria-hidden className="oneui-ring pointer-events-none absolute inset-0 rounded-full" /> : null}
      <svg width={21} height={21} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {BOOKMARKS_ICON_PATHS.map((path) => <path key={path} d={path} />)}
      </svg>
    </button>
  );
}
