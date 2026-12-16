import { describe, expect, it } from 'vitest';
import { LOGO, svgDelLogo } from './marca.js';
import { vividPulse } from './tokens.js';

/**
 * FL6: the mark in ONE geometry. Android, store and web icons and `<Logo>`
 * come from here. Since 15/12/2026 it is the Obrix one.
 */
describe('LOGO', () => {
  it('sus colores salen de los tokens: ningún hex nuevo', () => {
    const allowed = new Set([...Object.values(vividPulse.colors.light), ...Object.values(vividPulse.colors.dark)]);
    for (const tone of Object.values(LOGO.tonos)) {
      for (const color of [tone.tile, tone.block, tone.accent]) expect(allowed).toContain(color);
    }
  });

  it('is the prototype mark: a 32-unit tile with radius 10 and 6-unit blocks at 9 and 17', () => {
    expect(LOGO.tileRadius / LOGO.viewBox).toBe(10 / 32);
    expect(LOGO.block / LOGO.viewBox).toBe(6 / 32);
    expect(LOGO.blocks.map(([x, y]) => [x / 32, y / 32])).toEqual([
      [9, 9],
      [17, 9],
      [9, 17],
    ]);
    expect(LOGO.accentBlock.map((v) => v / 32)).toEqual([17, 17]);
  });

  it('the blocks stay inside the adaptive icon safe zone (66 %)', () => {
    const margin = (LOGO.viewBox * (1 - 0.66)) / 2;
    const far = LOGO.accentBlock[0] + LOGO.block;
    expect(LOGO.blocks[0][0]).toBeGreaterThan(margin);
    expect(far).toBeLessThan(LOGO.viewBox - margin);
  });
});

describe('svgDelLogo', () => {
  it('draws the three blocks and the accent one in the requested tone', () => {
    const svg = svgDelLogo({ tamano: 64, tono: 'oscuro' });

    expect(svg).toContain(`width="64"`);
    expect(svg.match(new RegExp(`fill="${LOGO.tonos.oscuro.block}"`, 'g'))).toHaveLength(3);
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

  it('mono: every block is white, ready for Android to tint', () => {
    const svg = svgDelLogo({ tamano: 64, tono: 'mono' });
    expect(svg.match(new RegExp(`fill="${LOGO.tonos.mono.block}"`, 'g'))).toHaveLength(4);
  });
});
