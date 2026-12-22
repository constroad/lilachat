import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { baseDe, usableBase, type BaseLocal } from './baseLocal';
import { mensajesDelChat } from './mensajesLocales';
import { juntarConPendientes } from './enPantalla';
import { ocultosDe } from './ocultos';
import { justQueued, withJustQueued } from './justQueued';
import type { ChatSummary, MensajeEnPantalla } from '../chat/types';

/** The base of who signed in, `null` without a session; one in memory if the browser does not open it (`usableBase`). */
export function useBaseLocal(userId: string | null): BaseLocal | null {
  const own = useMemo(() => (userId ? baseDe(userId) : null), [userId]);
  const [instead, setInstead] = useState<{ of: BaseLocal; base: BaseLocal } | null>(null);
  useEffect(() => {
    if (!own) return;
    let current = true;
    void usableBase(own).then((base) => {
      if (current && base !== own) setInstead({ of: own, base });
    });
    return () => {
      current = false;
    };
  }, [own]);
  return instead?.of === own ? instead.base : own;
}

/** La lista de chats, viva: cambia sola cuando la sincronización escribe. `null` = cargando. */
export function useChatsLocales(base: BaseLocal | null): ChatSummary[] | null {
  return useLiveQuery(async () => (base ? base.chats.toArray() : []), [base], null);
}

/**
 * Lo que se dibuja de un chat: los últimos `limite` confirmados MÁS lo que está
 * en la cola (enviando o fallido), en orden. `null` = todavía leyendo.
 */
export function useMensajesEnPantalla(
  base: BaseLocal | null,
  chatId: string | null,
  limite: number,
  yo: string
): MensajeEnPantalla[] | null {
  const read = useLiveQuery(
    async () => {
      if (!base || !chatId) return { visibles: [], cola: [] };
      const [confirmados, cola, ocultos] = await Promise.all([
        mensajesDelChat(base, chatId, limite),
        base.cola.where('chatId').equals(chatId).toArray(),
        ocultosDe(base, chatId),
      ]);
      // «Eliminar para mí» (W2): se oculta en este navegador.
      const visibles = ocultos.size ? confirmados.filter((uno) => !ocultos.has(uno.seq)) : confirmados;
      return { visibles, cola };
    },
    [base, chatId, limite, yo],
    null
  );
  // A text sent a moment ago shows from the tap, before the base answers (`justQueued`).
  const fresh = useSyncExternalStore(justQueued.subscribe, justQueued.snapshot);
  useEffect(() => {
    if (read) justQueued.settle(read.cola.map((uno) => uno.clientKey), read.visibles.map((uno) => uno.clientKey));
  }, [read]);
  return useMemo(() => (read ? juntarConPendientes(read.visibles, chatId ? withJustQueued(read.cola, fresh, chatId) : read.cola, yo) : null), [read, fresh, chatId, yo]);
}
