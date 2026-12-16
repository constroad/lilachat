import { describe, expect, it } from 'vitest';
import {
  CHAT_BACKGROUNDS,
  CHAT_BACKGROUND_GROUPS,
  DEFAULT_CHAT_BACKGROUND,
  chatBackgroundCss,
  chatBackgroundSvg,
  chatBackgroundsByGroup,
  isChatBackgroundId,
  resolveChatBackground,
} from './chatBackgrounds.js';
import { topographyPath, TOPOGRAPHY_TILE } from './chatBackgroundTextures.js';
import { paletaDe } from './tema.js';

const HEX = /^#[0-9a-f]{6}$/;
const MODES = ['light', 'dark'] as const;
const countOf = (text: string, part: string) => text.split(part).length - 1;

describe('the chat background catalog (José 15/12: each person picks, «como un market»)', () => {
  it('has unique ids and «Degradado» as the default, first of «Básicos»', () => {
    // Arrange
    const ids = CHAT_BACKGROUNDS.map((background) => background.id);
    // Act
    const basics = chatBackgroundsByGroup()[0]!;
    // Assert
    expect(new Set(ids).size).toBe(ids.length);
    expect(DEFAULT_CHAT_BACKGROUND).toBe('degradado');
    expect(basics.name).toBe('Básicos');
    expect(basics.backgrounds.map((background) => background.name)).toEqual(['Degradado', 'Puntos', 'Liso']);
  });

  it('lays the gallery in its six groups, each with the agreed amount', () => {
    // Arrange
    const sizes = Object.fromEntries(chatBackgroundsByGroup().map((group) => [group.id, group.backgrounds.length]));
    // Act
    const names = CHAT_BACKGROUND_GROUPS.map((group) => group.name);
    // Assert
    expect(names).toEqual(['Básicos', 'Degradados', 'Auroras', 'Texturas', 'Colores', 'Dibujos de obra']);
    expect(sizes.auroras).toBe(6);
    expect(sizes.degradados).toBeGreaterThanOrEqual(4);
    expect(sizes.degradados).toBeLessThanOrEqual(6);
    expect(sizes.texturas).toBeGreaterThanOrEqual(4);
    expect(sizes.colores).toBeGreaterThanOrEqual(8);
    expect(sizes.colores).toBeLessThanOrEqual(10);
    expect(sizes.dibujos).toBe(1);
  });

  it('keeps every look quiet: valid colors, faint glows and textures, no drawings outside «Dibujos de obra»', () => {
    for (const background of CHAT_BACKGROUNDS) {
      for (const mode of MODES) {
        const look = background[mode];
        expect(look.base, `${background.id} ${mode}`).toMatch(HEX);
        for (const glow of look.glows) {
          expect(glow.color).toMatch(HEX);
          expect(glow.opacity).toBeLessThanOrEqual(background.group === 'auroras' ? 0.5 : 0.25);
        }
        if (look.texture) expect(look.texture.opacity).toBeLessThanOrEqual(0.13);
        if (look.texture?.kind === 'doodles') expect(background.group).toBe('dibujos');
      }
    }
  });

  it('draws the basics, textures and doodles over the theme\'s own chat color', () => {
    // Arrange
    const chatColor = { light: paletaDe('light')['fondo-chat'], dark: paletaDe('dark')['fondo-chat'] };
    // Act
    const onChatColor = CHAT_BACKGROUNDS.filter((background) => ['basicos', 'texturas', 'dibujos'].includes(background.group));
    // Assert
    for (const background of onChatColor) for (const mode of MODES) expect(background[mode].base).toBe(chatColor[mode]);
  });
});

describe('«Auroras» (José 15/12: premium wallpapers, like a phone\'s, without an image file)', () => {
  it('mixes at least three soft colors over a tinted base, in both modes', () => {
    const auroras = CHAT_BACKGROUNDS.filter((background) => background.group === 'auroras');
    for (const aurora of auroras) {
      for (const mode of MODES) {
        const colors = new Set(aurora[mode].glows.map((glow) => glow.color));
        expect(colors.size, `${aurora.id} ${mode}`).toBeGreaterThanOrEqual(3);
        expect(aurora[mode].texture).toBeUndefined();
      }
    }
  });

  it('fades each color all the way out, so no blob has an edge', () => {
    // Act
    const css = chatBackgroundCss('atardecer', 'light');
    const svg = chatBackgroundSvg('atardecer', 'light');
    // Assert
    expect(css.backgroundImage).toContain(', 0) 100%)');
    expect(svg).toContain('<stop offset="1" stop-color=');
  });
});

describe('isChatBackgroundId / resolveChatBackground (old clients and removed ids)', () => {
  it('knows the catalog ids and nothing else', () => {
    expect(isChatBackgroundId('puntos')).toBe(true);
    expect(isChatBackgroundId('nope')).toBe(false);
    expect(isChatBackgroundId(undefined)).toBe(false);
    expect(isChatBackgroundId(7)).toBe(false);
    expect(isChatBackgroundId('')).toBe(false);
  });

  it('falls back to the default for a missing, unknown or malformed choice', () => {
    expect(resolveChatBackground(undefined).id).toBe('degradado');
    expect(resolveChatBackground(null).id).toBe('degradado');
    expect(resolveChatBackground('dibujos-viejos').id).toBe('degradado');
    expect(resolveChatBackground({ id: 'liso' }).id).toBe('degradado');
    expect(resolveChatBackground('liso').id).toBe('liso');
  });
});

describe('chatBackgroundCss (the web)', () => {
  it('«Degradado» is the prototype\'s: accent light from the top-right, faint shade bottom-left', () => {
    // Act
    const css = chatBackgroundCss('degradado', 'light');
    // Assert
    expect(css.backgroundColor).toBe(paletaDe('light')['fondo-chat']);
    expect(css.backgroundImage).toBe(
      'radial-gradient(120% 70% at 100% 0%, rgba(106, 69, 217, 0.09), rgba(106, 69, 217, 0) 60%), radial-gradient(90% 60% at 0% 100%, rgba(20, 20, 22, 0.05), rgba(20, 20, 22, 0) 60%)',
    );
    expect(css.backgroundSize).toBe('auto, auto');
  });

  it('«Liso» is the chat color alone', () => {
    const css = chatBackgroundCss('liso', 'dark');
    expect(css).toEqual({ backgroundColor: paletaDe('dark')['fondo-chat'], backgroundImage: 'none', backgroundSize: 'auto', backgroundRepeat: 'repeat' });
  });

  it('«Puntos» repeats a 20 px tile as an escaped SVG url, one size per layer', () => {
    // Act
    const css = chatBackgroundCss('puntos', 'dark');
    // Assert
    expect(css.backgroundImage.startsWith('url("data:image/svg+xml,')).toBe(true);
    expect(css.backgroundImage).not.toContain('#');
    expect(css.backgroundSize).toBe('20px 20px');
  });

  it('an unknown id draws the default instead of breaking the chat', () => {
    expect(chatBackgroundCss('borrado', 'light')).toEqual(chatBackgroundCss('degradado', 'light'));
  });

  it('every background gives as many sizes as layers, in both modes', () => {
    for (const background of CHAT_BACKGROUNDS) {
      for (const mode of MODES) {
        const css = chatBackgroundCss(background.id, mode);
        const layers = css.backgroundImage === 'none' ? 1 : countOf(css.backgroundImage, 'radial-gradient(') + countOf(css.backgroundImage, 'url(');
        expect(css.backgroundSize.split(',').length, background.id).toBe(layers);
      }
    }
  });
});

describe('chatBackgroundSvg (the APK: one SVG, no image to decode)', () => {
  it('«Degradado» paints the base and two elliptic glows that match the CSS', () => {
    // Act
    const svg = chatBackgroundSvg('degradado', 'dark');
    // Assert
    expect(svg).toContain(`<rect width="100%" height="100%" fill="${paletaDe('dark')['fondo-chat']}"/>`);
    expect(countOf(svg, '<radialGradient')).toBe(2);
    expect(svg).toContain('gradientTransform="translate(1 0) scale(1.2 0.7)"');
    expect(svg).toContain('<stop offset="0.6" stop-color="#b39dff" stop-opacity="0"/>');
  });

  it('«Liso» is a single rect', () => {
    expect(countOf(chatBackgroundSvg('liso', 'light'), '<rect')).toBe(1);
  });

  it('a texture repeats as a pattern of its tile size', () => {
    const svg = chatBackgroundSvg('cuadricula', 'light');
    expect(svg).toContain('<pattern id="tx" width="24" height="24" patternUnits="userSpaceOnUse">');
    expect(svg).toContain('fill="url(#tx)"');
  });

  it('«Dibujos de obra» keeps the 64 road works doodles of the old wallpaper', () => {
    expect(countOf(chatBackgroundSvg('obra', 'light'), '<g transform=')).toBe(64);
  });

  it('light and dark are different drawings of the same background', () => {
    for (const background of CHAT_BACKGROUNDS) expect(chatBackgroundSvg(background.id, 'light')).not.toBe(chatBackgroundSvg(background.id, 'dark'));
  });
});

describe('topographyPath (contour lines that tile without a seam)', () => {
  it('is the same every time and stays inside its tile', () => {
    // Act
    const path = topographyPath();
    const numbers = (path.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    // Assert
    expect(path).toBe(topographyPath());
    expect(numbers.length).toBeGreaterThan(200);
    expect(Math.min(...numbers)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...numbers)).toBeLessThanOrEqual(TOPOGRAPHY_TILE);
  });

  it('stays light enough to parse once on a phone (under 24 KB)', () => {
    expect(topographyPath().length).toBeLessThan(24_000);
  });
});
