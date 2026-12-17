import { useSyncExternalStore } from 'react';

/**
 * «Instalar Lilachat en esta computadora» (W4). The browser fires its event ONCE per page load,
 * often before anyone signs in: heard from the Shell it was lost, and Ajustes never offered to
 * install. So `main.tsx` catches it first and this module keeps it for whoever asks, never alone.
 */
type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };

/** `unconfirmed`: the browser refused, or said yes and the app never showed up among the installed ones. */
export type InstallProgress = 'idle' | 'installing' | 'installed' | 'unconfirmed';
export type InstallAnswer = 'accepted' | 'dismissed' | 'failed';

/** Android builds the app after the person says yes: it takes seconds, sometimes a minute, and nothing tells the page how it ended. */
export const INSTALL_CHECK_EVERY_MS = 3000;
export const INSTALL_CHECKS = 30;

/** Chrome offers again while it is still building the app: José tapped «Instalar» after each reload and ended with three (17/12). */
export const INSTALLING_KEY = 'lilachat.installing-since';
const INSTALLING_FOR_MS = 10 * 60 * 1000;

function rememberInstalling(since: number | null): void {
  try {
    if (since === null) localStorage.removeItem(INSTALLING_KEY);
    else localStorage.setItem(INSTALLING_KEY, String(since));
  } catch {
    // A private window: a reload may offer it again, nothing else depends on it.
  }
}

function isBeingInstalled(): boolean {
  try {
    const since = Number(localStorage.getItem(INSTALLING_KEY));
    return since > 0 && Date.now() - since < INSTALLING_FOR_MS;
  } catch {
    return false;
  }
}

let deferredPrompt: InstallPromptEvent | null = null;
let progress: InstallProgress = 'idle';
/** Closing the strip, or a new try, leaves the previous follow-up without a say. */
let followUp = 0;
const listeners = new Set<() => void>();

function keepProgress(next: InstallProgress): void {
  progress = next;
  listeners.forEach((listener) => listener());
}

/** Is this web among the phone's installed apps? Null where the browser cannot say. It needs `related_applications` in the manifest. */
async function isInstalledHere(): Promise<boolean | null> {
  const related = (navigator as { getInstalledRelatedApps?: () => Promise<unknown[]> }).getInstalledRelatedApps;
  if (!related) return null;
  return related.call(navigator).then((apps) => apps.length > 0, () => null);
}

/** José 17/12: «Le di instalar y no me dijo si lo hizo o si no». */
async function followInstall(): Promise<void> {
  followUp += 1;
  const mine = followUp;
  keepProgress('installing');
  for (let check = 0; check < INSTALL_CHECKS; check += 1) {
    await new Promise((resolve) => setTimeout(resolve, INSTALL_CHECK_EVERY_MS));
    const installed = await isInstalledHere();
    if (mine !== followUp) return;
    if (installed) {
      rememberInstalling(null);
      return keepProgress('installed');
    }
    if (installed === null) break;
  }
  keepProgress('unconfirmed');
}

function keepPrompt(next: InstallPromptEvent | null): void {
  deferredPrompt = next;
  listeners.forEach((listener) => listener());
}

export function catchInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    // Being built since before a reload: it is followed, not offered again.
    if (progress === 'idle' && isBeingInstalled()) return void followInstall();
    keepPrompt(event as InstallPromptEvent);
    void isInstalledHere().then((installed) => installed && keepPrompt(null));
    // It offers again only what it does not have installed.
    if (progress === 'unconfirmed') keepProgress('idle');
  });
  window.addEventListener('appinstalled', () => keepPrompt(null));
}

/** Closing the notice; after «no se pudo confirmar» it may be offered again. */
export function forgetInstall(): void {
  rememberInstalling(null);
  followUp += 1;
  keepProgress('idle');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useInstallPrompt(): { canInstall: boolean; progress: InstallProgress; install: () => Promise<InstallAnswer>; forget: () => void } {
  const prompt = useSyncExternalStore(subscribe, () => deferredPrompt);
  const shown = useSyncExternalStore(subscribe, () => progress);
  return {
    canInstall: prompt !== null,
    progress: shown,
    forget: forgetInstall,
    install: async () => {
      if (!prompt) return 'failed';
      const outcome = await prompt.prompt().then(async () => (await prompt.userChoice).outcome, () => 'failed' as const);
      keepPrompt(null);
      if (outcome === 'accepted') {
        rememberInstalling(Date.now());
        void followInstall();
      }
      if (outcome === 'failed') keepProgress('unconfirmed');
      return outcome;
    },
  };
}
