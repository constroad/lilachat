/**
 * Cómo se reparte la pantalla (FL10, auditoría §46.3: la app estaba fija en
 * vertical). PURO: recibe el tamaño en dp de `useWindowDimensions`, nunca un
 * `Dimensions.get` al montar, que no se entera del giro.
 *
 * - `apaisada`: más ancha que alta.
 * - `tablet`: el lado corto llega a 600 dp.
 * - `amplia`: tablet o teléfono girado. Las pestañas pasan a un riel a la
 *   izquierda (girado, la altura no alcanza para cabecera y barra abajo) y el
 *   contenido se centra con un ancho máximo.
 * - `dosPaneles`: la lista y el chat lado a lado, como WhatsApp en tablet.
 *   Hace falta tablet Y ancho para los dos.
 *
 * One UI, batch 3 (prototype `out_o9/v5`): the rail runs top to bottom, the
 * list sits beside it and the chat beside the list, on a tablet and on a
 * turned phone whenever the chat still fits. `listWidth` is the list's column.
 * `railLogo`: the rail shows Obrix's logo, so the list's header does not repeat
 * it (José 16/12).
 */
export type Disposicion = { apaisada: boolean; tablet: boolean; amplia: boolean; dosPaneles: boolean; railLogo: boolean } & WideLayout;
type WideLayout = { listWidth: number };

/** El lado corto desde el que un aparato es tablet (dp). */
const LADO_CORTO_DE_TABLET = 600;
/** The rail on the left (prototype: 84 px on a tablet). */
export const RAIL_WIDTH = 84;
/** Under this window height (a turned phone) the rail goes without the logo and with its tabs close together. */
const RAIL_LOGO_MIN_HEIGHT = 480;

/**
 * A turned phone: what stays fixed over and under a form would leave no room for the field once the
 * keyboard is up (E2E 16/12: only the main button was in sight). There the whole page scrolls.
 */
export const isLowWindow = (height: number): boolean => height < RAIL_LOGO_MIN_HEIGHT;
/** The list beside the chat: 400 on a tablet (prototype), never under 300 (dp). */
export const LIST_WIDTH = 400;
export const LIST_MIN_WIDTH = 300;
/** The share of what the rail leaves that the list takes before reaching its cap. */
const LIST_SHARE = 0.42;
/** The least the chat needs beside the list (dp). */
const CHAT_MIN_WIDTH = 340;
/** Más ancho que esto, una lista o un formulario se lee mal: se centra (dp). */
export const ANCHO_MAXIMO_DE_CONTENIDO = 720;
/** La entrada (teléfono y código) en tablet: seis casillas no se reparten en 1280 dp. */
export const ANCHO_MAXIMO_DE_FORMULARIO = 480;

/** The list's column and whether the chat fits beside it, past the rail. */
function wideLayout(width: number, wide: boolean): WideLayout & { twoPanes: boolean } {
  const pastRail = width - RAIL_WIDTH;
  const listWidth = Math.min(LIST_WIDTH, Math.max(LIST_MIN_WIDTH, Math.round(pastRail * LIST_SHARE)));
  return { listWidth, twoPanes: wide && pastRail - listWidth >= CHAT_MIN_WIDTH };
}

export function disposicion(tamano: { ancho: number; alto: number }): Disposicion {
  const apaisada = tamano.ancho > tamano.alto;
  const tablet = Math.min(tamano.ancho, tamano.alto) >= LADO_CORTO_DE_TABLET;
  const wide = tablet || apaisada;
  const { listWidth, twoPanes } = wideLayout(tamano.ancho, wide);
  return { apaisada, tablet, amplia: wide, dosPaneles: twoPanes, railLogo: wide && tamano.alto >= RAIL_LOGO_MIN_HEIGHT, listWidth };
}
