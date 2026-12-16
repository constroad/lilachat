import { describe, expect, it } from 'vitest';
import { breadcrumbOf, BREAKPOINT_TWO_PANELS, clampListWidth, CONVERSATION_MIN_WIDTH, DESK_MAX_WIDTH, DESK_RAIL_WIDTH, LIST_DEFAULT_WIDTH, LIST_MAX_WIDTH, LIST_MIN_WIDTH, resolveVisiblePanel } from './layout';

/**
 * Los dos paneles del diseño web, y qué pasa cuando no caben.
 *
 * En una ventana angosta —un celular, o el navegador a media pantalla— dos
 * paneles de 25/75 dejan una lista ilegible y una conversación estrecha. Ahí se
 * muestra UNO solo, y cuál depende de si hay conversación abierta.
 */
describe('resolveVisiblePanel', () => {
  it('en escritorio muestra los dos, con o sin chat abierto', () => {
    expect(resolveVisiblePanel({ width: 1280, selectedChatId: null })).toBe('both');
    expect(resolveVisiblePanel({ width: 1280, selectedChatId: 'c1' })).toBe('both');
  });

  it('angosto y sin chat abierto: la lista', () => {
    expect(resolveVisiblePanel({ width: 420, selectedChatId: null })).toBe('list');
  });

  it('angosto con un chat abierto: la conversación', () => {
    expect(resolveVisiblePanel({ width: 420, selectedChatId: 'c1' })).toBe('conversation');
  });

  /**
   * El límite se prueba en su valor exacto: un `>` en vez de `>=` deja la
   * ventana justo en el breakpoint con los dos paneles apretados, y es el error
   * que nadie ve porque casi nadie mide exactamente ahí.
   */
  it('el límite entra en dos paneles', () => {
    expect(resolveVisiblePanel({ width: BREAKPOINT_TWO_PANELS, selectedChatId: null })).toBe('both');
    expect(resolveVisiblePanel({ width: BREAKPOINT_TWO_PANELS - 1, selectedChatId: null })).toBe(
      'list'
    );
  });
});

/** José, 21/10: the chat list is dragged wider or narrower, and folds away. */
describe('clampListWidth', () => {
  it('stays between its minimum and maximum', () => {
    expect(clampListWidth(100, 1600)).toBe(LIST_MIN_WIDTH);
    expect(clampListWidth(900, 1600)).toBe(LIST_MAX_WIDTH);
    expect(clampListWidth(420, 1600)).toBe(420);
  });
  it('always leaves room for the conversation', () => {
    expect(clampListWidth(560, 900)).toBe(Math.max(LIST_MIN_WIDTH, 900 - DESK_RAIL_WIDTH - CONVERSATION_MIN_WIDTH));
    expect(clampListWidth(560, 1024)).toBe(1024 - DESK_RAIL_WIDTH - CONVERSATION_MIN_WIDTH);
  });
  it('a broken saved value falls back to the default', () => {
    expect(clampListWidth(Number.NaN, 1600)).toBe(LIST_DEFAULT_WIDTH);
  });
});

/** One UI batch 3 (prototype `out_o9/v5` › Escritorio). */
describe('the desk', () => {
  it('a 370 list by default, a 72 rail, and a maximum width past which it centers', () => {
    expect(LIST_DEFAULT_WIDTH).toBe(370);
    expect(DESK_RAIL_WIDTH).toBe(72);
    expect(DESK_MAX_WIDTH).toBe(1600);
  });
  it('on a very wide window the list may still grow to its maximum', () => {
    expect(clampListWidth(560, 2560)).toBe(LIST_MAX_WIDTH);
  });
});

describe('breadcrumbOf', () => {
  it('a space channel: the space, Canales and its name, as the prototype', () => {
    expect(breadcrumbOf({ spaceName: 'CONSTROAD', chat: { kind: 'group', name: 'obra-miraflores', channel: { visibility: 'public' } } })).toEqual(['CONSTROAD', 'Canales', 'obra-miraflores']);
  });
  it('a client channel goes under Clientes; a prospect under Prospectos; an app under Apps', () => {
    expect(breadcrumbOf({ spaceName: 'CONSTROAD', chat: { kind: 'group', name: 'Municipalidad de Surco', channel: {} }, isClient: true })[1]).toBe('Clientes');
    expect(breadcrumbOf({ spaceName: 'CONSTROAD', chat: { kind: 'group', name: 'Rosa Quispe', prospect: true } })[1]).toBe('Prospectos');
    expect(breadcrumbOf({ spaceName: 'CONSTROAD', chat: { kind: 'direct', name: 'Clima', appId: 'clima' } })[1]).toBe('Apps');
  });
  it('personal starts at Obrix; a direct chat with no name shows its phone; mine is «Tú»', () => {
    expect(breadcrumbOf({ chat: { kind: 'direct', phone: '902049935' } })).toEqual(['Obrix', 'Directos', '902049935']);
    expect(breadcrumbOf({ spaceName: null, chat: { kind: 'group', name: 'Familia' } })).toEqual(['Obrix', 'Grupos', 'Familia']);
    expect(breadcrumbOf({ chat: { kind: 'notas', propio: true, name: 'x' } })).toEqual(['Obrix', 'Notas', 'Tú']);
  });
});
