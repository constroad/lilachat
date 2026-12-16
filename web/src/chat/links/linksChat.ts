import { useEffect, useState } from 'react';
import { categoriesAllowedIn } from '@lilachat/shared';
import type { ChatSummary } from '../types';

/** Which chats have the page «Enlaces» (José 18/11; any notes chat, 1:1 or channel since 30/11). */
/** `lg` of Tailwind: from here the page has its categories column and the grid. */
const WIDE_SCREEN_QUERY = '(min-width: 1024px)';

/** What a chat says about its categories. */
export type SortableChat = Pick<ChatSummary, 'kind' | 'linksSorted' | 'channel' | 'encrypted'>;

export const showsLinkSorting = (chat: SortableChat): boolean => chat.linksSorted === true && categoriesAllowedIn(chat);

const matchesWide = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia(WIDE_SCREEN_QUERY).matches;

export function useWideScreen(): boolean {
  const [wide, setWide] = useState(matchesWide);
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(WIDE_SCREEN_QUERY);
    const onChange = () => setWide(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return wide;
}
