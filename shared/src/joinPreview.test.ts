import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { watchJoinPreview } from './joinPreview.js';

const DELAY = 100;
const listen = () => ({ found: vi.fn(), failed: vi.fn() });

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('watchJoinPreview', () => {
  it('asks after the pause and says which space it is', async () => {
    const on = listen();
    const lookUp = vi.fn(async () => ({ ok: true as const, data: 'Lab Vial' }));
    watchJoinPreview(lookUp, on, DELAY);
    expect(lookUp).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(DELAY);
    expect(on.found).toHaveBeenCalledWith('Lab Vial');
  });

  it('tells an unknown code from a failure', async () => {
    const on = listen();
    watchJoinPreview(async () => ({ ok: false, status: 404, message: 'x' }), on, DELAY);
    watchJoinPreview(async () => ({ ok: false, message: 'Sin conexión.' }), on, DELAY);
    watchJoinPreview(async () => ({ ok: false, status: 500 }), on, DELAY);
    await vi.advanceTimersByTimeAsync(DELAY);
    expect(on.failed.mock.calls.flat()).toEqual(['No encontramos un espacio con ese código.', 'Sin conexión.', 'No se pudo revisar el código.']);
  });

  it('a code that changed neither asks nor answers', async () => {
    const on = listen();
    const lookUp = vi.fn(async () => ({ ok: true as const, data: 'Lab Vial' }));
    watchJoinPreview(lookUp, on, DELAY)();
    await vi.advanceTimersByTimeAsync(DELAY);
    expect(lookUp).not.toHaveBeenCalled();
    let answer: (value: { ok: true; data: string }) => void = () => undefined;
    const leave = watchJoinPreview(() => new Promise((resolve) => (answer = resolve)), on, DELAY);
    await vi.advanceTimersByTimeAsync(DELAY);
    leave();
    answer({ ok: true, data: 'Otro' });
    await vi.advanceTimersByTimeAsync(0);
    expect(on.found).not.toHaveBeenCalled();
  });
});
