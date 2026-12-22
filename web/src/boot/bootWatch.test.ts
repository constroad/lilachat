// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// The page's own watch over the opening (Test 22/12: a first load stayed on the mark for over 15 s and never asked the server).
const source = readFileSync(join(__dirname, '../../public/arranque.js'), 'utf8');
const SPLASH = '<div id="root"><div class="obrix-boot" role="status" aria-label="Cargando Obrix"></div></div>';

const load = () => new Function(source)();
const retry = () => document.querySelector<HTMLButtonElement>('#root button');

beforeEach(() => {
  vi.useFakeTimers();
  document.body.innerHTML = SPLASH;
});
afterEach(() => vi.useRealTimers());

describe('an opening that never starts', () => {
  it('after 15 s on the mark it says so and offers to try again', () => {
    load();
    vi.advanceTimersByTime(14_000);
    expect(retry()).toBeNull();
    vi.advanceTimersByTime(2_000);
    expect(document.body.textContent).toContain('Obrix está tardando en abrir');
    expect(retry()?.textContent).toBe('Reintentar');
  });

  it('a script of the app that does not load says it at once', () => {
    load();
    const script = document.createElement('script');
    script.src = '/assets/index-abc.js';
    document.head.appendChild(script);
    script.dispatchEvent(new Event('error'));
    expect(retry()?.textContent).toBe('Reintentar');
  });

  it('an app that opened is left alone', () => {
    load();
    document.getElementById('root')!.innerHTML = '<main>Chats</main>';
    vi.advanceTimersByTime(20_000);
    expect(retry()).toBeNull();
    expect(document.body.textContent).toBe('Chats');
  });

  it('a script of someone else (the CDN\'s) that fails does not count', () => {
    load();
    const script = document.createElement('script');
    script.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    document.head.appendChild(script);
    script.dispatchEvent(new Event('error'));
    expect(retry()).toBeNull();
  });
});
