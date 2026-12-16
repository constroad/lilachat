import { afterEach, describe, expect, it, vi } from 'vitest';
import { foldHeaderTo, foldVariables, openHeader } from './headerFold';
import { LAUNCH_CAP_MS, claimLaunch, flightSteps, flyTo, launchText } from './sendFlight';

const plain = { quoting: false, withPhotos: false };
const fieldAt = (left: number, top: number) => {
  const field = document.createElement('textarea');
  field.getBoundingClientRect = () => ({ left, top, width: 200, height: 40 }) as DOMRect;
  return field;
};

describe('the header folds with the scroll (CHAT-MOTION b)', () => {
  const list = (gap: number) => {
    const element = document.createElement('div');
    Object.defineProperties(element, { scrollHeight: { value: 1000 }, clientHeight: { value: 400 }, scrollTop: { value: 600 - gap, configurable: true, writable: true } });
    return element;
  };

  it('open at the newest message, whole again when the list leaves', () => {
    const root = document.createElement('section');
    root.setAttribute('data-chat-fold', '');
    const far = list(300);
    root.append(far);
    foldHeaderTo(far);
    expect(root.style.getPropertyValue('--fold-line-opacity')).toBe('0');
    expect(root.style.getPropertyValue('--fold-divider')).toBe('1');
    openHeader(root);
    expect(root.style.getPropertyValue('--fold-line-opacity')).toBe('1');
    expect(root.style.getPropertyValue('--fold-divider')).toBe('0');
  });

  it('a list outside a conversation folds nothing, and open is the plain look', () => {
    expect(() => foldHeaderTo(list(300))).not.toThrow();
    expect(foldVariables(0)).toMatchObject({ '--fold-title-scale': '1', '--fold-picture-scale': '1', '--fold-title-shift': '0px' });
  });
});

describe('the sent text flies (CHAT-MOTION e)', () => {
  afterEach(() => void vi.restoreAllMocks());

  it('the row with that text claims the flight once, starting over the text of the field', () => {
    launchText(fieldAt(100, 500), { text: ' hola ', ...plain });
    expect(claimLaunch('otra cosa')).toBeNull();
    expect(claimLaunch('hola')?.from).toEqual({ left: 94, top: 502 });
    expect(claimLaunch('hola')).toBeNull();
  });

  it('a link, a quote or a row that came late does not fly', () => {
    launchText(fieldAt(0, 0), { text: 'https://obrix.pe', ...plain });
    expect(claimLaunch('https://obrix.pe')).toBeNull();
    launchText(fieldAt(0, 0), { text: 'hola', quoting: true, withPhotos: false });
    expect(claimLaunch('hola')).toBeNull();
    const start = performance.now();
    launchText(fieldAt(0, 0), { text: 'hola', ...plain });
    vi.spyOn(performance, 'now').mockReturnValue(start + LAUNCH_CAP_MS + 100);
    expect(claimLaunch('hola')).toBeNull();
  });

  it('it leaves from the field, reaches its column first and ends in its place', () => {
    const steps = flightSteps({ left: 0, top: 500 }, { left: 300, top: 400 }).map((step) => step.translate.split(' ').map(parseFloat));
    expect(steps[0]).toEqual([-300, 100]);
    expect(steps.at(-1)).toEqual([0, 0]);
    const inColumn = steps.findIndex(([x]) => x === 0);
    expect(inColumn).toBeGreaterThan(0);
    expect(steps[inColumn]![1]).toBeGreaterThan(0);
  });

  it('the copy is seen while the row waits unseen, and leaves when it lands', () => {
    const layer = document.createElement('div');
    const bubble = document.createElement('div');
    bubble.dataset.testid = 'burbuja';
    bubble.style.visibility = 'hidden';
    layer.append(bubble);
    const flight = { cancel: vi.fn(), onfinish: null as null | (() => void), oncancel: null };
    Element.prototype.animate = vi.fn(() => flight) as unknown as typeof Element.prototype.animate;
    flyTo(bubble, layer, { left: 0, top: 0 });
    const copy = layer.querySelector<HTMLElement>('[data-vuelo]')!;
    expect(copy.style.visibility).toBe('visible');
    expect(copy.dataset.testid).toBeUndefined();
    expect(bubble.style.visibility).toBe('hidden');
    flight.onfinish?.();
    expect(layer.querySelector('[data-vuelo]')).toBeNull();
    expect(bubble.style.visibility).toBe('');
  });
});
