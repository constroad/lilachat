/**
 * Buscar y filtrar la lista de chats. PURO.
 *
 * José, 30/08/2026: «la lista de chats no tiene el buscador ni los filtros de no
 * leído, favoritos, etc.». El ícono de lupa estaba en la cabecera desde el
 * primer día **apagado**, esperando a «F6» — y un ícono inerte se ve igual que
 * uno roto.
 *
 * **No hay chip de «Favoritos» a propósito.** En esta app no existe marcar un
 * chat como favorito ni fijarlo; poner el chip para que no filtre nada sería
 * repetir el error de la lupa apagada. Cuando exista la marca, existe el chip.
 */
import { listIdOf } from './chatLists.js';

/** `borradores` (19/10): los chats contigo mismo, con nombre. `deudas` (10/12): the notes chats that are a debt. `lista:<id>`: a list of my own (pending 45). */
export type FiltroDeChats = 'todos' | 'no-leidos' | 'grupos' | 'deudas' | 'borradores' | `lista:${string}`;
/** The chips that show how many there are. */
export type CountedFilter = 'no-leidos' | 'grupos' | 'deudas' | 'borradores';

export type ChatFiltrable = {
  /** Needed only to filter by a list of my own. */
  id?: string;
  /** El nombre YA resuelto contra la agenda: el que la persona ve y busca. */
  titulo: string;
  /** Lo último que se dijo, para poder buscar «el chat donde hablamos de X». */
  ultimo?: string;
  esGrupo: boolean;
  /** Un chat contigo mismo (`notas`): va en «Borradores», no en «Grupos». */
  esBorrador?: boolean;
  /** A notes chat that is a debt: it goes in «Deudas», not in «Borradores» (José 10/12). */
  isDebt?: boolean;
  sinLeer: number;
  /** Marcado a mano como no leído (FL9): cuenta como no leído. */
  marcadoNoLeido?: boolean;
  /** Archivado por mí (FL9): fuera de la lista principal. */
  archivado?: boolean;
};

/** What a chat of mine is, for the chips: the same on the phone and on the web. */
export const chatKindFlags = (chat: { kind: string; debtId?: string }): { esGrupo: boolean; esBorrador: boolean; isDebt: boolean } => ({
  esGrupo: chat.kind === 'group',
  esBorrador: chat.kind === 'notas' && !chat.debtId,
  isDebt: Boolean(chat.debtId),
});

/** Which chats of the list are debts: it changes when one appears or goes away. */
export const debtChatsOf = (chats: readonly { id: string; debtId?: string }[]): string =>
  chats.filter((chat) => chat.debtId).map((chat) => chat.id).sort().join(' ');

const estaSinLeer = (chat: ChatFiltrable): boolean => chat.sinLeer > 0 || chat.marcadoNoLeido === true;

/** The chats as the server lists them: «Leer todo» only shows with something to read. */
/** How many chats wait to be read: the «N sin leer» under the Chats title (One UI, 15/12). */
export const unreadChatCount = (chats: readonly { unread: number; markedUnread?: boolean | undefined }[] | null | undefined): number =>
  (chats ?? []).filter((chat) => chat.unread > 0 || chat.markedUnread === true).length;

export const anyChatUnread = (chats: readonly { unread: number; markedUnread?: boolean | undefined }[]): boolean =>
  chats.some((chat) => chat.unread > 0 || chat.markedUnread === true);

/**
 * Sin tildes y en minúsculas.
 *
 * Nadie escribe la tilde en un buscador, y no encontrar a «José» escribiendo
 * «jose» es la clase de detalle que hace sentir rota una app. Misma regla que el
 * buscador de contactos.
 */
const clave = (texto: string): string =>
  texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export function filtrarChats<T extends ChatFiltrable>(params: {
  chats: T[];
  filtro: FiltroDeChats;
  texto: string;
  /** The chats of the list the chip filters by; missing (a list that is gone) shows none. */
  lista?: ReadonlySet<string>;
}): T[] {
  const aguja = clave(params.texto.trim());

  // La MISMA referencia si no hay nada que filtrar: devolver una copia obliga a
  // la lista a redibujarse entera sin que haya cambiado nada.
  if (!aguja && params.filtro === 'todos') return params.chats;

  return params.chats.filter((chat) => {
    if (params.filtro === 'no-leidos' && !estaSinLeer(chat)) return false;
    if (params.filtro === 'grupos' && !chat.esGrupo) return false;
    if (params.filtro === 'deudas' && !chat.isDebt) return false;
    if (params.filtro === 'borradores' && !chat.esBorrador) return false;
    if (listIdOf(params.filtro) !== null && !(chat.id && params.lista?.has(chat.id))) return false;
    if (!aguja) return true;
    return clave(`${chat.titulo} ${chat.ultimo ?? ''}`).includes(aguja);
  });
}

/** Lo que cada chip muestra al lado, como en WhatsApp. */
export function countChats(chats: readonly ChatFiltrable[]): Record<CountedFilter, number> {
  return {
    'no-leidos': chats.filter(estaSinLeer).length,
    grupos: chats.filter((chat) => chat.esGrupo).length,
    deudas: chats.filter((chat) => chat.isDebt).length,
    borradores: chats.filter((chat) => chat.esBorrador).length,
  };
}

/**
 * La lista principal y «Archivados» (FL9), cada una en el orden de entrada.
 * Como WhatsApp: un mensaje nuevo NO desarchiva el chat; se saca a mano.
 */
export function separarArchivados<T extends { archivado?: boolean }>(chats: readonly T[]): { principales: T[]; archivados: T[] } {
  const principales: T[] = [];
  const archivados: T[] = [];
  for (const chat of chats) (chat.archivado === true ? archivados : principales).push(chat);
  return { principales, archivados };
}
