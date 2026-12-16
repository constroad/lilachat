import { describe, expect, it } from 'vitest';
import { ANCHO_MAXIMO_DE_CONTENIDO, ANCHO_MAXIMO_DE_FORMULARIO, LIST_MIN_WIDTH, LIST_WIDTH, RAIL_WIDTH, disposicion, isLowWindow } from './disposicion';

/**
 * La app gira y tiene versión tablet (FL10, auditoría §46.3; regla de toda app
 * RN del workspace). Medidas en dp, como `useWindowDimensions`.
 * One UI batch 3 (prototype `out_o9/v5`): rail, list and chat on a tablet and on a turned phone.
 */
describe('disposicion', () => {
  it('teléfono parado: nada cambia', () => {
    expect(disposicion({ ancho: 411, alto: 866 })).toMatchObject({ apaisada: false, tablet: false, amplia: false, dosPaneles: false });
  });

  it('teléfono girado: riel, lista y chat al lado, con la lista angosta', () => {
    const turned = disposicion({ ancho: 866, alto: 411 });
    expect(turned).toMatchObject({ apaisada: true, tablet: false, amplia: true, dosPaneles: true, listWidth: 328 });
    expect(866 - RAIL_WIDTH - turned.listWidth).toBeGreaterThanOrEqual(340);
  });

  it('teléfono chico girado: el chat no cabe al lado, un solo panel con el riel', () => {
    expect(disposicion({ ancho: 640, alto: 360 })).toMatchObject({ amplia: true, dosPaneles: false });
  });

  it('tablet apaisada: la lista de 400, como el prototipo', () => {
    expect(disposicion({ ancho: 1280, alto: 800 })).toMatchObject({ tablet: true, dosPaneles: true, listWidth: LIST_WIDTH });
  });

  it('tablet parada: dos paneles, con la lista cerca de su mínimo', () => {
    expect(disposicion({ ancho: 800, alto: 1280 })).toMatchObject({ tablet: true, dosPaneles: true, apaisada: false, listWidth: 301 });
  });

  it('tablet chica parada: no entran la lista y el chat, un solo panel', () => {
    expect(disposicion({ ancho: 600, alto: 960 })).toMatchObject({ tablet: true, amplia: true, dosPaneles: false, listWidth: LIST_MIN_WIDTH });
  });

  it('one Obrix icon (José 16/12): the rail shows the logo on a tablet; turned, a phone has no room and the header keeps it', () => {
    expect(disposicion({ ancho: 1280, alto: 800 }).railLogo).toBe(true);
    expect(disposicion({ ancho: 800, alto: 1280 }).railLogo).toBe(true);
    expect(disposicion({ ancho: 866, alto: 411 }).railLogo).toBe(false);
    expect(disposicion({ ancho: 411, alto: 866 }).railLogo).toBe(false);
  });

  it('las medidas del riel, la lista y el contenido', () => {
    expect(RAIL_WIDTH).toBe(84);
    expect(LIST_WIDTH).toBe(400);
    expect(LIST_MIN_WIDTH).toBe(300);
    expect(ANCHO_MAXIMO_DE_CONTENIDO).toBe(720);
    expect(ANCHO_MAXIMO_DE_FORMULARIO).toBe(480);
  });
});

describe('isLowWindow', () => {
  it('is a turned phone, never an upright one nor a tablet', () => {
    expect(isLowWindow(411)).toBe(true);
    expect(isLowWindow(640)).toBe(false);
    expect(isLowWindow(800)).toBe(false);
  });
});
