import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ENLACE_DE_DESCARGA } from '@lilachat/shared';
import { InstallStrip } from './InstallStrip';
import { InstallRow } from './IphoneInstallGuide';
import { catchInstallPrompt, forgetInstall } from './installPrompt';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1';
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; Pixel 6) Chrome/130.0 Mobile Safari/537.36';

function browsingOn(userAgent: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
}

function serverSays(body: unknown, status = 200) {
  const server = vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
  vi.stubGlobal('fetch', server);
  return server;
}

afterEach(() => {
  // The module keeps the browser's offer: it does not pass to the next test.
  act(() => {
    window.dispatchEvent(new Event('appinstalled'));
    forgetInstall();
  });
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('InstallStrip', () => {
  it('shows an iPhone the steps, and warns that the installed app signs in again', async () => {
    browsingOn(IPHONE);
    const server = serverSays({});
    render(<InstallStrip jwt="jwt" />);

    expect(screen.getByTestId('franja-instalar')).toHaveTextContent('entras de nuevo');
    await userEvent.click(screen.getByTestId('btn-franja-instalar'));
    expect(screen.getByTestId('paso-iphone-2')).toHaveTextContent('Añadir a pantalla de inicio');
    expect(server).not.toHaveBeenCalled();
  });

  it('tells someone in Chrome on an iPhone to open Safari first', async () => {
    browsingOn('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/130.0.6723.90 Mobile/15E148 Safari/604.1');
    serverSays({});
    render(<InstallStrip jwt="jwt" />);

    await userEvent.click(screen.getByTestId('btn-franja-instalar'));
    expect(screen.getByTestId('aviso-abrir-en-safari')).toHaveTextContent('Safari');
  });

  it('adds nothing in Safari itself', async () => {
    browsingOn(IPHONE);
    serverSays({});
    render(<InstallStrip jwt="jwt" />);

    await userEvent.click(screen.getByTestId('btn-franja-instalar'));
    expect(screen.queryByTestId('aviso-abrir-en-safari')).not.toBeInTheDocument();
  });

  it('closing it keeps it away after a reload', async () => {
    browsingOn(IPHONE);
    serverSays({});
    const { unmount } = render(<InstallStrip jwt="jwt" />);

    await userEvent.click(screen.getByTestId('btn-cerrar-franja'));
    expect(screen.queryByTestId('franja-instalar')).not.toBeInTheDocument();
    unmount();
    render(<InstallStrip jwt="jwt" />);
    expect(screen.queryByTestId('franja-instalar')).not.toBeInTheDocument();
  });

  it('sends an Android account without the app to LilaStore, and counts that as answered', async () => {
    browsingOn(ANDROID);
    serverSays({ hasAndroidApp: false });
    render(<InstallStrip jwt="jwt" />);

    const link = await screen.findByTestId('btn-franja-instalar');
    expect(link).toHaveAttribute('href', ENLACE_DE_DESCARGA);
    await userEvent.click(link);
    expect(screen.queryByTestId('franja-instalar')).not.toBeInTheDocument();
  });

  it('offers an Android phone the installed web when Chrome can prompt (José 06/11), even with the APK at hand', async () => {
    browsingOn(ANDROID);
    serverSays({ hasAndroidApp: true });
    catchInstallPrompt();
    const prompt = vi.fn(async () => undefined);
    const event = Object.assign(new Event('beforeinstallprompt'), { prompt, userChoice: Promise.resolve({ outcome: 'accepted' as const }) });
    window.dispatchEvent(event);
    render(<InstallStrip jwt="jwt" />);

    expect(await screen.findByTestId('franja-instalar')).toHaveTextContent('Instala Obrix en este teléfono');
    await userEvent.click(screen.getByTestId('btn-franja-instalar'));
    await waitFor(() => expect(prompt).toHaveBeenCalled());
    expect(await screen.findByTestId('instalacion-installing')).toHaveTextContent('Instalando Obrix');
    expect(screen.queryByTestId('franja-instalar')).toBeNull();
  });

  it('installed and later uninstalled, it is offered again (José 16/12); refused, it waits', async () => {
    browsingOn(ANDROID);
    serverSays({ hasAndroidApp: true });
    catchInstallPrompt();
    const offerWith = (outcome: 'accepted' | 'dismissed') => act(() => void window.dispatchEvent(Object.assign(new Event('beforeinstallprompt'), { prompt: async () => undefined, userChoice: Promise.resolve({ outcome }) })));
    const { unmount } = render(<InstallStrip jwt="jwt" />);
    offerWith('accepted');
    await userEvent.click(await screen.findByTestId('btn-franja-instalar'));
    await waitFor(() => expect(screen.queryByTestId('franja-instalar')).toBeNull());
    unmount();
    act(forgetInstall);
    render(<InstallStrip jwt="jwt" />);
    offerWith('dismissed');
    await userEvent.click(await screen.findByTestId('btn-franja-instalar'));
    await waitFor(() => expect(screen.queryByTestId('franja-instalar')).toBeNull());
    offerWith('accepted');
    expect(screen.queryByTestId('franja-instalar')).toBeNull();
  });

  it('says nothing to an Android account that already has the app', async () => {
    browsingOn(ANDROID);
    const server = serverSays({ hasAndroidApp: true });
    render(<InstallStrip jwt="jwt" />);

    await waitFor(() => expect(server).toHaveBeenCalled());
    expect(screen.queryByTestId('franja-instalar')).not.toBeInTheDocument();
  });

  it('says nothing on Android when the server fails', async () => {
    browsingOn(ANDROID);
    const server = serverSays({ message: 'no' }, 500);
    render(<InstallStrip jwt="jwt" />);

    await waitFor(() => expect(server).toHaveBeenCalled());
    expect(screen.queryByTestId('franja-instalar')).not.toBeInTheDocument();
  });

  it('says nothing on a computer and asks the server nothing', () => {
    const server = serverSays({});
    render(<InstallStrip jwt="jwt" />);

    expect(screen.queryByTestId('franja-instalar')).not.toBeInTheDocument();
    expect(server).not.toHaveBeenCalled();
  });
});

describe('after closing the strip (José 06/11: «si lo cancelo, ¿cómo puedo hacer la instalación?»)', () => {
  it('says where it stays', async () => {
    // Arrange
    browsingOn(IPHONE);
    serverSays({});
    render(<InstallStrip jwt="jwt" />);
    // Act
    await userEvent.click(screen.getByTestId('btn-cerrar-franja'));
    // Assert
    expect(screen.queryByTestId('franja-instalar')).toBeNull();
    expect(screen.getByTestId('aviso-instalar-en-ajustes')).toHaveTextContent('Ajustes');
  });

  it('Ajustes offers the APK to an Android phone without the app, even with the strip closed for good', async () => {
    // Arrange
    browsingOn(ANDROID);
    serverSays({ hasAndroidApp: false });
    localStorage.setItem('lilachat.install-offer.2', JSON.stringify({ dismissals: 2, snoozeUntil: null }));
    // Act
    render(<InstallRow jwt="jwt" onDone={() => undefined} />);
    // Assert
    expect(await screen.findByTestId('btn-descargar-apk')).toHaveAttribute('href', ENLACE_DE_DESCARGA);
  });

  it('Ajustes explains how to install by hand on Android when the browser offers nothing (José 16/12)', async () => {
    browsingOn(ANDROID);
    serverSays({ hasAndroidApp: true });
    act(() => void window.dispatchEvent(new Event('appinstalled')));
    render(<InstallRow jwt="jwt" onDone={() => undefined} />);
    await userEvent.click(screen.getByTestId('btn-instalar-a-mano'));
    expect(screen.getByTestId('paso-android-2')).toHaveTextContent('Instalar app');
  });

  it('Ajustes does not offer the APK to an Android phone that already has it', async () => {
    // Arrange
    browsingOn(ANDROID);
    const server = serverSays({ hasAndroidApp: true });
    render(<InstallRow jwt="jwt" onDone={() => undefined} />);
    // Assert
    await waitFor(() => expect(server).toHaveBeenCalled());
    expect(screen.queryByTestId('btn-descargar-apk')).toBeNull();
  });
});
