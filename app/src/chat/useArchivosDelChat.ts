import { useEffect, useState } from 'react';
import { archivosDelChat, suscribirArchivos } from './colaDeArchivos';

/** What this chat has in the file queue, live (FL8). */
export function useArchivosDelChat(chatId: string) {
  const [archivos, setArchivos] = useState(() => archivosDelChat(chatId));
  useEffect(() => {
    setArchivos(archivosDelChat(chatId));
    return suscribirArchivos(() => setArchivos(archivosDelChat(chatId)));
  }, [chatId]);
  return archivos;
}
