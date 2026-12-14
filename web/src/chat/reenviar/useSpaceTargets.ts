import { useEffect, useState } from 'react';
import { fetchSpaceChats, spaceChatsCache } from '../../spaces/spaceCache';
import { targetOfChat, type TargetSource } from './forwardTargetGroups';

export type ForwardSpace = { id: string; name: string };

const keyOf = (spaceId: string) => `${spaceId}:chats`;

/** What the cache already has for a space; `loading` until its list arrives. */
function sourceOf(space: ForwardSpace): TargetSource {
  const entry = spaceChatsCache.get(keyOf(space.id));
  return { id: space.id, title: space.name, chats: (entry.value?.chats ?? []).map(targetOfChat), loading: !entry.value && !entry.error };
}

/**
 * The channels and DMs of each of my spaces, for «Reenviar» (José 14/12). It paints
 * at once from the spaces' cache (the open one is always there) and asks the
 * server for the rest, the same request the space list makes.
 */
export function useSpaceTargets(jwt: string, spaces: readonly ForwardSpace[]): TargetSource[] {
  const [sources, setSources] = useState<TargetSource[]>(() => spaces.map(sourceOf));
  const ids = spaces.map((space) => space.id).join(',');
  useEffect(() => {
    let current = true;
    const refresh = () => current && setSources(spaces.map(sourceOf));
    refresh();
    const unsubscribers = spaces.map((space) => spaceChatsCache.subscribe(keyOf(space.id), refresh));
    for (const space of spaces) {
      if (jwt && spaceChatsCache.isStale(keyOf(space.id))) void spaceChatsCache.revalidate(keyOf(space.id), fetchSpaceChats(jwt, space.id)).then(refresh);
    }
    return () => {
      current = false;
      for (const unsubscribe of unsubscribers) unsubscribe();
    };
    // `ids` stands for `spaces`: a new array with the same spaces asks nothing again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [jwt, ids]);
  return sources;
}
