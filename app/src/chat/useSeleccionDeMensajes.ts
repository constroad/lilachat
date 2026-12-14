import { useMemo, useState, useSyncExternalStore } from 'react';
import { createSelectionStore } from './selectionStore';

/**
 * Los mensajes elegidos con pulsación larga (FL9; salió de `ChatScreen`). Como
 * WhatsApp: el primero entra en modo selección y después cada toque suma o
 * saca; sin ninguno, se sale del modo.
 *
 * Since 14/12 the selection lives in a store (`selectionStore.ts`): the cells
 * read it one by one, so choosing a message redraws its row, not all of them.
 */
export function useSeleccionDeMensajes<M extends { seq: number }>(mensajes: readonly M[]) {
  const [store] = useState(createSelectionStore);
  const elegidos = useSyncExternalStore(store.subscribe, store.get);

  // Lo que ya no está (lo borró el otro, se ocultó) deja de contar solo.
  const elegidosVivos = useMemo(() => mensajes.filter((mensaje) => elegidos.has(mensaje.seq)), [mensajes, elegidos]);

  return { store, elegidos, mensajes: elegidosVivos, enSeleccion: elegidosVivos.length > 0, alternar: store.toggle, soltar: store.clear };
}
