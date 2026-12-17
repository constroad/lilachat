import { describe, expect, it } from 'vitest';
import { LOGO, svgDelLogo } from './marca.js';
import { vividPulse } from './tokens.js';

/**
 * FL6: the mark in ONE geometry. Android, store and web icons and `<Logo>`
 * come from here. Since 17/12/2026 it is Obrix's two pieces.
 */
describe('LOGO', () => {
  it('sus colores salen de los tokens: ningún hex nuevo', () => {
    const allowed = new Set([...Object.values(vividPulse.colors.light), ...Object.values(vividPulse.colors.dark)]);
    for (const tone of Object.values(LOGO.tonos)) {
      for (const color of [tone.tile, tone.piece, tone.accent]) expect(allowed).toContain(color);
    }
  });

  it('is two pieces, one the other turned half a turn, and no grid of squares (the Windows logo)', () => {
    const numbers = (piece: string) => [...piece.matchAll(/[MHV]\s*(\d+)(?: (\d+))?/g)].flatMap((found) => found.slice(1).filter(Boolean).map(Number));
    const [plain, accent] = LOGO.pieces.map(numbers);
    expect(accent).toEqual(plain!.map((value) => LOGO.viewBox - value));
  });

  it('fills 74 % of the tile (José 17/12: it still looked small at 66 %), and its corners stay inside a round mask', () => {
    const drawn = (LOGO.viewBox - 2 * LOGO.edge) / LOGO.viewBox;
    expect(drawn).toBeGreaterThan(0.72);
    expect(drawn).toBeLessThan(0.76);
    // The rounded corner is the farthest point from the centre: M and the arc's radius come in the path.
    const outer = Number(/A(\d+) \d+ 0 0 1/.exec(LOGO.pieces[0]!)![1]);
    const reach = (LOGO.viewBox / 2 - LOGO.edge - outer) * Math.SQRT2 + outer;
    expect(reach).toBeLessThan((LOGO.viewBox / 2) * 0.95);
  });
});

describe('svgDelLogo', () => {
  it('draws the plain piece and the accent one in the requested tone', () => {
    const svg = svgDelLogo({ tamano: 64, tono: 'oscuro' });

    expect(svg).toContain(`width="64"`);
    expect(svg.match(new RegExp(`fill="${LOGO.tonos.oscuro.piece}"`, 'g'))).toHaveLength(1);
    expect(svg).toContain(`fill="${LOGO.tonos.oscuro.accent}"`);
  });

  it('sin baldosa por defecto; con fondo, la del tono y esquinas redondeadas', () => {
    expect(svgDelLogo({ tamano: 64 })).not.toContain(LOGO.tonos.claro.tile);
    const tiled = svgDelLogo({ tamano: 64, conFondo: true });
    expect(tiled).toContain(`rx="${LOGO.tileRadius}"`);
    expect(tiled).toContain(`fill="${LOGO.tonos.claro.tile}"`);
  });

  it('full bleed tile for maskable icons: no rounded corners', () => {
    const svg = svgDelLogo({ tamano: 64, fondoCompleto: true });
    expect(svg).toContain(`fill="${LOGO.tonos.claro.tile}"`);
    expect(svg).not.toContain('rx=');
  });

  it('margen: encoge el dibujo al centro (zona segura del adaptativo de Android)', () => {
    expect(svgDelLogo({ tamano: 64, escala: 0.66 })).toContain('scale(0.66)');
    expect(svgDelLogo({ tamano: 64 })).not.toContain('scale(');
  });

  it('mono: both pieces are white, ready for Android to tint', () => {
    const svg = svgDelLogo({ tamano: 64, tono: 'mono' });
    expect(svg.match(new RegExp(`fill="${LOGO.tonos.mono.piece}"`, 'g'))).toHaveLength(2);
  });
});
