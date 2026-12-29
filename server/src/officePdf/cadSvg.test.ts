import { describe, expect, it } from 'vitest';
import { cadPrintableHtml, readableOnWhite, svgPageOf } from './cadSvg.js';

const SVG_HEAD = `<?xml version='1.0' encoding='utf-8'?>\n<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="297mm" viewBox="0 0 1000 707">`;
const styled = (rules: string) => `${SVG_HEAD}<defs><style>${rules}</style></defs><rect fill="#ffffff" x="0" y="0" width="1000" height="707" /></svg>`;

/** José 29/12: a CAD plan as a PDF, its lines visible on white. */
describe('readableOnWhite', () => {
  it('darkens a light line (the yellow of an axis) and leaves dark ones as they are', () => {
    // Arrange
    const svg = styled('.C1 {stroke: #ffff00; fill: none;} .C2 {stroke: #000000; fill: none;} .C3 {stroke: none; fill: #ff0000;}');
    // Act
    const readable = readableOnWhite(svg);
    // Assert
    expect(readable).not.toContain('#ffff00');
    expect(readable).toContain('stroke: #000000');
    expect(readable).toContain('fill: #ff0000');
  });

  it('never touches the white page behind the drawing', () => {
    // Act
    const readable = readableOnWhite(styled('.C1 {stroke: #ffffff;}'));
    // Assert
    expect(readable).toContain('<rect fill="#ffffff"');
    expect(readable).not.toContain('stroke: #ffffff');
  });

  it('a short color (#ff0) counts too', () => {
    // Act / Assert
    expect(readableOnWhite(styled('.C1 {stroke: #ff0;}'))).not.toContain('#ff0;');
  });
});

describe('svgPageOf', () => {
  it('reads the page the drawing was fitted to, in millimetres', () => {
    // Act / Assert
    expect(svgPageOf(SVG_HEAD)).toEqual({ widthMm: 420, heightMm: 297 });
    expect(svgPageOf('<svg width="297mm" height="420mm">')).toEqual({ widthMm: 297, heightMm: 420 });
  });

  it('without a size it is null: nothing is guessed', () => {
    // Act / Assert
    expect(svgPageOf('<svg viewBox="0 0 10 10">')).toBeNull();
    expect(svgPageOf('not a drawing')).toBeNull();
  });
});

describe('cadPrintableHtml', () => {
  it('one page the size of the drawing, white, and nothing loads from outside', () => {
    // Act
    const html = cadPrintableHtml({ title: 'Planta <1>', svg: styled(''), page: { widthMm: 420, heightMm: 297 } });
    // Assert
    expect(html).toContain('@page { size: 420mm 297mm; margin: 0; }');
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('<title>Planta &lt;1&gt;</title>');
    expect(html).not.toContain('<?xml');
    expect(html).toContain('<svg');
  });
});
