import { destinosDeReenvio, type ChatParaReenviar, type Frecuencias } from '@lilachat/shared';
import type { ChatSummary } from '../types';

/**
 * Where «Reenviar» can send, grouped by where each chat lives (José 14/12: the
 * web only listed personal chats, so a card could not go from one channel to
 * another). The open space first, then the personal chats, then the other
 * spaces; «Chats frecuentes» on top across all of them. Searching filters every
 * group and keeps the grouping. PURE.
 */

/** The «Tú» that does not exist yet: it is created when sending (`kind: 'yo'`). */
export const NEW_SELF_TARGET = 'tu-nuevo';
export const OWN_CHATS_SOURCE_ID = 'personal';
const FREQUENT_TITLE = 'Chats frecuentes';
const OWN_CHATS_TITLE = 'Chats personales';

export type TargetSource = { id: string; title: string; chats: readonly ChatParaReenviar[]; loading?: boolean };
export type TargetGroup = { key: string; title: string; chats: ChatParaReenviar[]; loading?: boolean };

/** A chat as the picker shows it: a channel with its `#`. */
export function targetOfChat(chat: ChatSummary): ChatParaReenviar {
  const name = chat.propio ? 'Tú' : chat.channel ? `#${chat.name ?? 'canal'}` : (chat.name ?? chat.phone ?? 'Conversación');
  return {
    id: chat.id,
    nombre: name,
    subtitulo: chat.propio ? 'Envíate un mensaje' : chat.kind === 'notas' ? 'Solo tú lo ves' : chat.lastMessage?.body?.split('\n')[0],
    esGrupo: chat.kind === 'group',
    esBorrador: chat.kind === 'notas' && !chat.propio,
    propio: chat.propio,
    cifrado: chat.encrypted,
    ultimoEn: chat.lastMessage?.at,
    avatarUrl: chat.avatarUrl,
  };
}

/** My own chats, with a «Tú» to create when there is none yet. */
export function ownChatTargets(chats: readonly ChatSummary[]): ChatParaReenviar[] {
  const targets = chats.map(targetOfChat);
  return targets.some((chat) => chat.propio) ? targets : [...targets, { id: NEW_SELF_TARGET, nombre: 'Tú', subtitulo: 'Envíate un mensaje', propio: true }];
}

/** Spaces in picker order: the open one, the personal chats, the rest as they come. */
export function orderSources(params: { ownChats: TargetSource; spaces: readonly TargetSource[]; currentSpaceId: string | null }): TargetSource[] {
  const current = params.spaces.find((space) => space.id === params.currentSpaceId);
  const others = params.spaces.filter((space) => space !== current);
  return [...(current ? [current] : []), { ...params.ownChats, id: OWN_CHATS_SOURCE_ID, title: OWN_CHATS_TITLE }, ...others];
}

/** A shared channel lists in several spaces: it shows once, in the first group. */
function withoutRepeats(sources: readonly TargetSource[]): TargetSource[] {
  const seen = new Set<string>();
  return sources.map((source) => ({
    ...source,
    chats: source.chats.filter((chat) => (seen.has(chat.id) ? false : (seen.add(chat.id), true))),
  }));
}

export function groupTargets(params: { sources: readonly TargetSource[]; frequencies: Frecuencias; query: string; now: number }): TargetGroup[] {
  const sources = withoutRepeats(params.sources);
  const all = sources.flatMap((source) => source.chats);
  const { frecuentes } = destinosDeReenvio({ chats: all, frecuencias: params.frequencies, busqueda: params.query, ahora: params.now });
  const frequentIds = new Set(frecuentes.map((chat) => chat.id));
  const groups = sources.map((source): TargetGroup => {
    const rest = source.chats.filter((chat) => !frequentIds.has(chat.id));
    const { recientes } = destinosDeReenvio({ chats: rest, frecuencias: {}, busqueda: params.query, ahora: params.now });
    return { key: source.id, title: source.title, chats: recientes, loading: source.loading };
  });
  const shown = groups.filter((group) => group.chats.length > 0 || (group.loading && !params.query));
  return frecuentes.length ? [{ key: 'frecuentes', title: FREQUENT_TITLE, chats: frecuentes }, ...shown] : shown;
}

/** A chosen target's name, wherever it is listed. */
export function targetName(sources: readonly TargetSource[], id: string): string {
  for (const source of sources) {
    const found = source.chats.find((chat) => chat.id === id);
    if (found) return found.nombre;
  }
  return '';
}
