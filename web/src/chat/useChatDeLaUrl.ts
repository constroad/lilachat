import { useCallback, useEffect, useRef, useState } from 'react';
import { goToChat, goToList, isPassing, putListUnder } from '../pwa/backLayers';
import { moveScreen, screenMoveOf } from './motion/screenMove';
import { chatDeLaRuta, rutaDelChat } from './rutaDelChat';

/**
 * El chat abierto, en la URL (`/c/<id>`): atrás y adelante del navegador
 * cambian de chat, y recargar deja el mismo abierto.
 */
export function useChatDeLaUrl(): [string | null, (chatId: string | null) => void] {
  const [chatId, setChatId] = useState<string | null>(() => chatDeLaRuta(location.pathname, location.search));

  const shown = useRef(chatId);
  const show = useCallback((next: string | null, alreadyMoved = false) => {
    const move = alreadyMoved ? null : screenMoveOf(shown.current, next, window.innerWidth);
    shown.current = next;
    moveScreen(move, () => setChatId(next));
  }, []);

  useEffect(() => {
    if (shown.current) putListUnder(rutaDelChat(null));
  }, []);

  useEffect(() => {
    // An iPhone's swipe back already slid the page: a second movement would repeat it.
    const alNavegar = (event: PopStateEvent) => {
      if (!isPassing()) show(chatDeLaRuta(location.pathname, location.search), (event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true);
    };
    window.addEventListener('popstate', alNavegar);
    return () => window.removeEventListener('popstate', alNavegar);
  }, [show]);

  const abrir = useCallback((siguiente: string | null) => {
    const ruta = rutaDelChat(siguiente);
    if (location.pathname + location.search !== ruta) (siguiente ? goToChat(ruta, shown.current === null) : goToList(ruta));
    show(siguiente);
  }, [show]);

  return [chatId, abrir];
}
