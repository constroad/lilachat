import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { catchInstallPrompt, INSTALL_CHECK_EVERY_MS, INSTALL_CHECKS, INSTALLING_KEY, useInstallPrompt } from './installPrompt';

function browserOffers() {
  const event = new Event('beforeinstallprompt', { cancelable: true });
  const prompt = vi.fn(async () => undefined);
  Object.assign(event, { prompt, userChoice: Promise.resolve({ outcome: 'accepted' }) });
  act(() => {
    window.dispatchEvent(event);
  });
  return { event, prompt };
}

beforeAll(() => catchInstallPrompt());

afterEach(() => {
  act(() => {
    window.dispatchEvent(new Event('appinstalled'));
  });
});

describe('useInstallPrompt', () => {
  it('keeps an offer fired before anyone signed in', () => {
    const { event } = browserOffers();
    const { result } = renderHook(() => useInstallPrompt());

    expect(event.defaultPrevented).toBe(true);
    expect(result.current.canInstall).toBe(true);
  });

  it('asks the browser once, and the offer is gone after', async () => {
    const { prompt } = browserOffers();
    const { result } = renderHook(() => useInstallPrompt());

    await act(() => result.current.install());

    expect(prompt).toHaveBeenCalledTimes(1);
    expect(result.current.canInstall).toBe(false);
  });

  it('drops the offer when the app gets installed another way', () => {
    browserOffers();
    const { result } = renderHook(() => useInstallPrompt());

    act(() => {
      window.dispatchEvent(new Event('appinstalled'));
    });

    expect(result.current.canInstall).toBe(false);
  });

  it('has nothing to offer on Safari, which never fires it', async () => {
    const { result } = renderHook(() => useInstallPrompt());

    await act(() => result.current.install());

    expect(result.current.canInstall).toBe(false);
  });
});

describe('after the person says yes (José 17/12: «no me dijo si lo hizo o si no»)', () => {
  const installed = (answers: () => Promise<unknown[]>) => Object.defineProperty(navigator, 'getInstalledRelatedApps', { value: answers, configurable: true });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(navigator, 'getInstalledRelatedApps');
    const { result } = renderHook(() => useInstallPrompt());
    act(() => result.current.forget());
  });

  it('says it is installing, and installed only once the phone has it', async () => {
    // Arrange
    vi.useFakeTimers();
    let apps: unknown[] = [];
    installed(async () => apps);
    browserOffers();
    const { result } = renderHook(() => useInstallPrompt());
    // Act
    await act(() => result.current.install());
    expect(result.current.progress).toBe('installing');
    await act(() => vi.advanceTimersByTimeAsync(INSTALL_CHECK_EVERY_MS));
    expect(result.current.progress).toBe('installing');
    apps = [{ platform: 'webapp' }];
    await act(() => vi.advanceTimersByTimeAsync(INSTALL_CHECK_EVERY_MS));
    // Assert
    expect(result.current.progress).toBe('installed');
  });

  it('never shows up: it does not say it is installed', async () => {
    vi.useFakeTimers();
    installed(async () => []);
    browserOffers();
    const { result } = renderHook(() => useInstallPrompt());
    await act(() => result.current.install());
    await act(() => vi.advanceTimersByTimeAsync(INSTALL_CHECK_EVERY_MS * INSTALL_CHECKS));
    expect(result.current.progress).toBe('unconfirmed');
  });

  it('a prompt the browser refuses is said too', async () => {
    const { prompt } = browserOffers();
    prompt.mockRejectedValue(new Error('refused'));
    const { result } = renderHook(() => useInstallPrompt());
    await act(async () => expect(await result.current.install()).toBe('failed'));
    expect(result.current.progress).toBe('unconfirmed');
  });

  it('reloaded while the phone builds it, it is followed and not offered again', async () => {
    vi.useFakeTimers();
    installed(async () => []);
    localStorage.setItem(INSTALLING_KEY, String(Date.now() - 60_000));
    browserOffers();
    const { result } = renderHook(() => useInstallPrompt());
    expect(result.current).toMatchObject({ canInstall: false, progress: 'installing' });
    installed(async () => [{ platform: 'webapp' }]);
    await act(() => vi.advanceTimersByTimeAsync(INSTALL_CHECK_EVERY_MS));
    expect(result.current.progress).toBe('installed');
    expect(localStorage.getItem(INSTALLING_KEY)).toBeNull();
  });

  it('a phone that already has it is not offered another', async () => {
    installed(async () => [{ platform: 'webapp' }]);
    browserOffers();
    const { result } = renderHook(() => useInstallPrompt());
    await act(async () => undefined);
    expect(result.current.canInstall).toBe(false);
  });
});
